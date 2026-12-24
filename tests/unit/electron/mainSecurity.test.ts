// @vitest-environment node

/**
 * Tests for electron/main.ts security handlers.
 * Since electron/main.ts imports the native 'electron' package which isn't
 * available in the vitest environment, we mock all dependencies and test
 * the security handler logic by extracting and invoking the callbacks
 * registered on the mock app/webContents objects.
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { assertDefined } from "@tests/helpers/assertions";

const mockContents = {
  on: vi.fn(),
  setWindowOpenHandler: vi.fn(),
};

const mockApp = {
  on: vi.fn(),
  whenReady: vi.fn().mockResolvedValue(undefined),
  getPath: vi.fn().mockReturnValue("/tmp"),
  getAppPath: vi.fn().mockReturnValue(process.cwd()),
  getName: vi.fn().mockReturnValue("test-app"),
  getVersion: vi.fn().mockReturnValue("0.0.0"),
  quit: vi.fn(),
};

// Direct handle to the shell mock — assertions reference it instead of
// extracting shell.openExternal unbound.
const openExternalMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

const onHeadersReceived = vi.fn();
// ipcMain.handle registrations happen once during module init, but
// beforeEach's clearAllMocks wipes mock.calls — capture them through the
// mock implementation instead, which survives clearing.
const ipcHandlers = new Map<string, (...args: unknown[]) => unknown>();
const ipcHandle = vi
  .fn()
  .mockImplementation((channel: string, handler: (...args: unknown[]) => unknown) => {
    ipcHandlers.set(channel, handler);
  });
// The file:// protocol handler is registered once during module init, but
// beforeEach's clearAllMocks wipes mock.calls — capture the handler through
// the mock implementation instead, which survives clearing.
let fileProtocolHandler: ((req: { url: string }) => Promise<Response>) | undefined;
const protocolHandle = vi
  .fn()
  .mockImplementation((scheme: string, handler: (req: { url: string }) => Promise<Response>) => {
    if (scheme === "file") fileProtocolHandler = handler;
  });
const netFetch = vi.fn();

const mockWindow = {
  on: vi.fn(),
  setPosition: vi.fn(),
  setSize: vi.fn(),
  loadFile: vi.fn(),
  loadURL: vi.fn(),
  getBounds: vi.fn().mockReturnValue({ x: 0, y: 0, width: 1280, height: 800 }),
  show: vi.fn(),
  hide: vi.fn(),
  focus: vi.fn(),
  isVisible: vi.fn().mockReturnValue(true),
  isFullScreen: vi.fn().mockReturnValue(false),
  webContents: { send: vi.fn() },
};

// Constructor + statics in one honest value: `new BrowserWindow(...)` in
// electron/main yields the shared mockWindow (constructor return-override),
// and the static getAllWindows rides along via Object.assign. No test
// asserts constructor invocation counts, so no vi.fn() wrapping is needed —
// the double-cast that used to bridge vi.fn() into a constructor type was
// erasure with no consumer.
const MockBrowserWindow = Object.assign(
  function () {
    return mockWindow;
  },
  { getAllWindows: vi.fn().mockReturnValue([]) }
);


// Capture the real web-contents-created handler when electron/main registers
// it at module-import time — same implementation-capture idiom as ipcHandlers
// (beforeEach clearAllMocks wipes mock.calls but not implementations).
type ContentsHandler = (event: { preventDefault: () => void }, url: string) => void;
let webContentsCreatedHandler:
  | ((event: unknown, contents: {
      on: (channel: string, handler: ContentsHandler) => void;
      setWindowOpenHandler: (handler: (a: { url: string }) => { action: string }) => void;
    }) => void)
  | undefined;
mockApp.on.mockImplementation(
  (channel: string, handler: typeof webContentsCreatedHandler) => {
    if (channel === "web-contents-created") webContentsCreatedHandler = handler;
    return mockApp;
  }
);

vi.mock("electron", () => ({
  app: mockApp,
  BrowserWindow: MockBrowserWindow,
  session: {
    defaultSession: {
      setPermissionRequestHandler: vi.fn(),
      webRequest: { onHeadersReceived },
    },
  },
  shell: { openExternal: openExternalMock },
  net: { fetch: netFetch },
  protocol: { handle: protocolHandle },
  ipcMain: {
    handle: ipcHandle,
    on: vi.fn(),
  },
  dialog: {
    showMessageBox: vi.fn(),
    showErrorBox: vi.fn(),
    showSaveDialog: vi.fn().mockResolvedValue({ canceled: true }),
    showOpenDialog: vi.fn().mockResolvedValue({ canceled: true, filePaths: [] }),
  },
  Menu: { buildFromTemplate: vi.fn(), setApplicationMenu: vi.fn() },
  Tray: vi.fn().mockImplementation(function () {
    return {
      setToolTip: vi.fn(),
      setContextMenu: vi.fn(),
      on: vi.fn(),
      destroy: vi.fn(),
    };
  }),
  nativeImage: {
    createFromPath: vi.fn().mockReturnValue({ isEmpty: () => true }),
    createEmpty: vi.fn().mockReturnValue({}),
  },
}));

vi.mock("@electron-toolkit/utils", () => ({
  is: { dev: false, prod: true },
}));

vi.mock("electron-store", () => ({
  default: class MockStore {
    get = vi.fn();
    set = vi.fn();
    delete = vi.fn();
    clear = vi.fn();
    store = {};
  },
}));

vi.mock("@/lib/validatePath", () => ({
  validatePath: vi.fn(() => true),
}));

vi.mock("@/lib/storageKeyValidation", () => ({
  isValidStorageKey: vi.fn(() => true),
}));

// Shrink the shared cap so the size-limit tests stay allocation-cheap.
vi.mock("@/engine/persistence/collectionCodec", () => ({
  MAX_SAVE_BYTES: 64,
}));

describe("Electron main security handlers", () => {
  beforeAll(async () => {
    // Module side effect: registers web-contents-created + IPC + protocol handlers.
    await import("../../../electron/main");
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function extractContentsHandlers() {
    if (!webContentsCreatedHandler) {
      throw new Error("electron/main did not register a web-contents-created handler");
    }
    const captured: {
      willNavigate?: ContentsHandler;
      willAttachWebview?: (event: { preventDefault: () => void }) => void;
      windowOpen?: (a: { url: string }) => { action: string };
    } = {};
    const contents = {
      on: vi.fn((channel: string, handler: ContentsHandler) => {
        if (channel === "will-navigate") captured.willNavigate = handler;
        if (channel === "will-attach-webview")
          captured.willAttachWebview = handler as typeof captured.willAttachWebview;
      }),
      setWindowOpenHandler: vi.fn((handler: (a: { url: string }) => { action: string }) => {
        captured.windowOpen = handler;
      }),
    };
    webContentsCreatedHandler({}, contents);
    if (!captured.willNavigate || !captured.willAttachWebview || !captured.windowOpen) {
      throw new Error("electron/main no longer registers the full navigation-hardening set");
    }
    return captured as {
      willNavigate: ContentsHandler;
      willAttachWebview: (event: { preventDefault: () => void }) => void;
      windowOpen: (a: { url: string }) => { action: string };
    };
  }

  it("registers navigation hardening on every created web-contents", () => {
    const contents = extractContentsHandlers();
    expect(contents.willNavigate).toBeTypeOf("function");
    expect(contents.windowOpen).toBeTypeOf("function");
    expect(contents.willAttachWebview).toBeTypeOf("function");
  });

  it("will-navigate blocks navigation to foreign origins", () => {
    delete process.env["ELECTRON_RENDERER_URL"];
    const { willNavigate } = extractContentsHandlers();
    const event = { preventDefault: vi.fn() };

    willNavigate(event, "http://evil.com/page");

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("will-navigate allows the dev-server origin but still blocks lookalikes", () => {
    process.env["ELECTRON_RENDERER_URL"] = "http://localhost:5173";
    try {
      const { willNavigate } = extractContentsHandlers();
      const allowed = { preventDefault: vi.fn() };
      willNavigate(allowed, "http://localhost:5173/hmr-update");
      expect(allowed.preventDefault).not.toHaveBeenCalled();

      // A lookalike host that merely contains the dev origin as a substring
      // must still be blocked — origin comparison, not string matching.
      const lookalike = { preventDefault: vi.fn() };
      willNavigate(lookalike, "http://localhost:5173.evil.com/page");
      expect(lookalike.preventDefault).toHaveBeenCalledTimes(1);
    } finally {
      delete process.env["ELECTRON_RENDERER_URL"];
    }
  });

  it("will-navigate blocks unparseable URLs (fail-closed)", () => {
    delete process.env["ELECTRON_RENDERER_URL"];
    const { willNavigate } = extractContentsHandlers();
    const event = { preventDefault: vi.fn() };

    willNavigate(event, "not-a-url");

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("setWindowOpenHandler always denies the in-app window", () => {
    const { windowOpen } = extractContentsHandlers();

    expect(windowOpen({ url: "https://example.com" })).toEqual({ action: "deny" });
    expect(windowOpen({ url: "file:///etc/passwd" })).toEqual({ action: "deny" });
  });

  it("setWindowOpenHandler opens HTTPS URLs in the external browser", async () => {
    const { shell } = await import("electron");
    const { windowOpen } = extractContentsHandlers();

    windowOpen({ url: "https://example.com/docs" });

    expect(openExternalMock).toHaveBeenCalledTimes(1);
    // pinned to the normalized href — the exact string the browser receives
    expect(openExternalMock).toHaveBeenCalledWith("https://example.com/docs");
  });

  it("setWindowOpenHandler does not open non-HTTPS URLs anywhere", async () => {
    const { shell } = await import("electron");
    const { windowOpen } = extractContentsHandlers();

    const result = windowOpen({ url: "file:///etc/passwd" });

    expect(openExternalMock).not.toHaveBeenCalled();
    expect(result).toEqual({ action: "deny" });
  });

  it("will-attach-webview prevents attachment", () => {
    const { willAttachWebview } = extractContentsHandlers();
    const event = { preventDefault: vi.fn() };

    willAttachWebview(event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });
});

describe("Content-Security-Policy", () => {
  it("omits 'unsafe-inline' and uses a nonce for style-src", async () => {
    onHeadersReceived.mockClear();
    await import("../../../electron/main");
    // The whenReady().then(...) callback registers onHeadersReceived async.
    await vi.waitFor(() => expect(onHeadersReceived).toHaveBeenCalledTimes(1));

    const handler = onHeadersReceived.mock.calls[0][0] as (
      details: { responseHeaders: Record<string, string[]> },
      callback: (res: { responseHeaders: Record<string, string[]> }) => void
    ) => void;

    let captured: Record<string, string[]> | undefined;
    handler({ responseHeaders: {} }, (res) => {
      captured = res.responseHeaders;
    });

    const csp = captured?.["Content-Security-Policy"]?.[0];
    expect(typeof csp).toBe("string");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).toContain("style-src 'self' 'nonce-");
    // The nonce embedded in the CSP must match what the preload will expose.
    expect(csp).toContain(`'nonce-${process.env.__CSP_NONCE__}'`);
    // sonner injects a fixed stylesheet via <style> at module load; the CSP must
    // whitelist that block by hash so toast styling survives strict style-src.
    expect(csp).toMatch(/'sha256-[A-Za-z0-9+/=]+'/);

    delete process.env.__CSP_NONCE__;
  });

  it("stamps the CSP on file:// HTML responses (production path)", async () => {
    netFetch.mockResolvedValue(
      new Response("<html><head></head><body></body></html>", {
        headers: { "Content-Type": "text/html" },
      })
    );
    await import("../../../electron/main");
    await vi.waitFor(() => expect(fileProtocolHandler).toBeDefined());

    const handler = assertDefined(fileProtocolHandler);
    const response = await handler({ url: "file:///app/renderer/index.html" });

    const cspHeader = response.headers.get("Content-Security-Policy");
    expect(cspHeader).not.toBeNull();
    expect(cspHeader).not.toContain("unsafe-inline");
    const body = await response.text();
    expect(body).toContain('http-equiv="Content-Security-Policy"');
    expect(body).toContain("nonce-");
  });

  it("file:// handler passes non-HTML responses through untouched", async () => {
    const assetResponse = new Response("body{}", {
      headers: { "Content-Type": "text/javascript" },
    });
    netFetch.mockResolvedValue(assetResponse);
    await import("../../../electron/main");
    await vi.waitFor(() => expect(fileProtocolHandler).toBeDefined());

    const handler = assertDefined(fileProtocolHandler);
    const response = await handler({ url: "file:///app/renderer/assets/index.js" });
    expect(response).toBe(assetResponse);
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });
});

describe("IPC payload size limits", () => {
  // ipcMain.handle registrations run at module top-level on first import and
  // are captured into ipcHandlers via the mock implementation above. This
  // describe must run after Content-Security-Policy: that suite's first test
  // performs the module's initial import (it mockClears onHeadersReceived
  // then waits for re-registration), and a second import is a cached no-op.
  const handlers = ipcHandlers;

  beforeAll(async () => {
    await import("../../../electron/main");
    // store is initialized inside the async whenReady→createWindow chain;
    // storage:keys dereferences it, so poll until it stops throwing.
    const keysHandler = handlers.get("storage:keys")!;
    await vi.waitFor(() => expect(() => keysHandler(undefined)).not.toThrow());
  });

  it("storage:set rejects a string payload over the cap", () => {
    const set = handlers.get("storage:set")!;
    expect(set).toBeDefined();
    // isValidStorageKey is mocked true — a throw here can only be the size gate.
    expect(() => set(undefined, "basho_save_test", "x".repeat(65))).toThrow(/maximum size/i);
  });

  it("storage:set accepts a payload under the cap", () => {
    const set = handlers.get("storage:set")!;
    expect(set(undefined, "basho_save_test", "x".repeat(64))).toBe(true);
  });

  it("storage:set rejects an unserializable (circular) value", () => {
    const set = handlers.get("storage:set")!;
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => set(undefined, "basho_save_test", circular)).toThrow(/maximum size/i);
  });

  it("fs:writeFile rejects over-cap content before touching the filesystem", async () => {
    const write = handlers.get("fs:writeFile")!;
    expect(write).toBeDefined();
    await expect(write(undefined, "/tmp/blocked-write", "x".repeat(65))).resolves.toBe(false);
  });
});
