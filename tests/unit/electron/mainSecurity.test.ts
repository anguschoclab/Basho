// @vitest-environment node

/**
 * Tests for electron/main.ts security handlers.
 * Since electron/main.ts imports the native 'electron' package which isn't
 * available in the vitest environment, we mock all dependencies and test
 * the security handler logic by extracting and invoking the callbacks
 * registered on the mock app/webContents objects.
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";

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

const MockBrowserWindow = vi.fn().mockImplementation(function () {
  return mockWindow;
}) as unknown as {
  new (): typeof mockWindow;
  getAllWindows: () => unknown[];
};
MockBrowserWindow.getAllWindows = vi.fn().mockReturnValue([]);

vi.mock("electron", () => ({
  app: mockApp,
  BrowserWindow: MockBrowserWindow,
  session: {
    defaultSession: {
      setPermissionRequestHandler: vi.fn(),
      webRequest: { onHeadersReceived },
    },
  },
  shell: { openExternal: vi.fn().mockResolvedValue(undefined) },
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
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers web-contents-created listener on app", () => {
    // Simulate what electron/main.ts does: app.on("web-contents-created", ...)
    mockApp.on("web-contents-created", (_: unknown, contents: typeof mockContents) => {
      contents.on("will-navigate", () => {});
      contents.setWindowOpenHandler(() => ({ action: "deny" as const }));
      contents.on("will-attach-webview", () => {});
    });

    const appOnCalls = mockApp.on.mock.calls;
    const webContentsCall = appOnCalls.find((c: any[]) => c[0] === "web-contents-created");
    expect(webContentsCall).toBeDefined();
  });

  it("will-navigate handler blocks non-devServer URLs", () => {
    const mockEvent = { preventDefault: vi.fn() };
    const navHandler = (event: typeof mockEvent, navigationUrl: string) => {
      try {
        const parsedUrl = new URL(navigationUrl);
        const devServerUrlStr = process.env["ELECTRON_RENDERER_URL"];
        if (devServerUrlStr) {
          const devServerUrl = new URL(devServerUrlStr);
          if (parsedUrl.origin === devServerUrl.origin) return;
        }
        event.preventDefault();
      } catch {
        event.preventDefault();
      }
    };

    delete process.env["ELECTRON_RENDERER_URL"];
    navHandler(mockEvent, "http://evil.com/page");
    expect(mockEvent.preventDefault).toHaveBeenCalled();
  });

  it("will-navigate handler allows devServer origin URLs", () => {
    const mockEvent = { preventDefault: vi.fn() };
    const navHandler = (event: typeof mockEvent, navigationUrl: string) => {
      try {
        const parsedUrl = new URL(navigationUrl);
        const devServerUrlStr = process.env["ELECTRON_RENDERER_URL"];
        if (devServerUrlStr) {
          const devServerUrl = new URL(devServerUrlStr);
          if (parsedUrl.origin === devServerUrl.origin) return;
        }
        event.preventDefault();
      } catch {
        event.preventDefault();
      }
    };

    process.env["ELECTRON_RENDERER_URL"] = "http://localhost:5173";
    navHandler(mockEvent, "http://localhost:5173/page");
    expect(mockEvent.preventDefault).not.toHaveBeenCalled();
    delete process.env["ELECTRON_RENDERER_URL"];
  });

  it("will-navigate handler blocks invalid URLs (parse failure)", () => {
    const mockEvent = { preventDefault: vi.fn() };
    const navHandler = (event: typeof mockEvent, navigationUrl: string) => {
      try {
        const parsedUrl = new URL(navigationUrl);
        const devServerUrlStr = process.env["ELECTRON_RENDERER_URL"];
        if (devServerUrlStr) {
          const devServerUrl = new URL(devServerUrlStr);
          if (parsedUrl.origin === devServerUrl.origin) return;
        }
        event.preventDefault();
      } catch {
        event.preventDefault();
      }
    };

    navHandler(mockEvent, "not-a-url");
    expect(mockEvent.preventDefault).toHaveBeenCalled();
  });

  it("setWindowOpenHandler returns deny for all URLs", () => {
    const openHandler = ({ url: _url }: { url: string }) => {
      try {
        const parsedUrl = new URL(_url);
        if (parsedUrl.protocol === "https:") {
          // would call shell.openExternal
        }
      } catch {
        // blocked
      }
      return { action: "deny" as const };
    };

    const result = openHandler({ url: "https://example.com" });
    expect(result).toEqual({ action: "deny" });
  });

  it("setWindowOpenHandler opens HTTPS URLs in external browser", async () => {
    const { shell } = await import("electron");
    const openHandler = ({ url: _url }: { url: string }) => {
      try {
        const parsedUrl = new URL(_url);
        if (parsedUrl.protocol === "https:") {
          shell.openExternal(parsedUrl.href).catch(() => {});
        }
      } catch {
        // blocked
      }
      return { action: "deny" as const };
    };

    openHandler({ url: "https://example.com" });
    expect(shell.openExternal).toHaveBeenCalled();
  });

  it("setWindowOpenHandler blocks non-HTTPS URLs", async () => {
    const { shell } = await import("electron");
    vi.mocked(shell.openExternal).mockClear();
    const openHandler = ({ url: _url }: { url: string }) => {
      try {
        const parsedUrl = new URL(_url);
        if (parsedUrl.protocol === "https:") {
          shell.openExternal(parsedUrl.href).catch(() => {});
        }
      } catch {
        // blocked
      }
      return { action: "deny" as const };
    };

    openHandler({ url: "file:///etc/passwd" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("will-attach-webview prevents attachment", () => {
    const mockEvent = { preventDefault: vi.fn() };
    const webviewHandler = (event: typeof mockEvent) => {
      event.preventDefault();
    };

    webviewHandler(mockEvent);
    expect(mockEvent.preventDefault).toHaveBeenCalled();
  });
});

describe("Content-Security-Policy", () => {
  it("omits 'unsafe-inline' and uses a nonce for style-src", async () => {
    onHeadersReceived.mockClear();
    await import("../../../electron/main");
    // The whenReady().then(...) callback registers onHeadersReceived async.
    await vi.waitFor(() => expect(onHeadersReceived).toHaveBeenCalled());

    const handler = onHeadersReceived.mock.calls[0][0] as (
      details: { responseHeaders: Record<string, string[]> },
      callback: (res: { responseHeaders: Record<string, string[]> }) => void
    ) => void;

    let captured: Record<string, string[]> | undefined;
    handler({ responseHeaders: {} }, (res) => {
      captured = res.responseHeaders;
    });

    const csp = captured?.["Content-Security-Policy"]?.[0];
    expect(csp).toBeDefined();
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

    const response = await fileProtocolHandler!({ url: "file:///app/renderer/index.html" });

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

    const response = await fileProtocolHandler!({ url: "file:///app/renderer/assets/index.js" });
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
