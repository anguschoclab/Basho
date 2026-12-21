import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRender = vi.fn();
const mockCreateRoot = vi.fn((_el: HTMLElement) => ({ render: mockRender }));
vi.mock("react-dom/client", () => ({
  createRoot: (el: HTMLElement) => mockCreateRoot(el),
}));

const mockLoadDomains = vi.fn(() => Promise.resolve({}));
vi.mock("@/engine/bard/BardEngine", () => ({
  BardEngine: {
    loadDomains: () => mockLoadDomains(),
  },
}));

const mockError = vi.fn();
vi.mock("@/engine/utils/Logger", () => ({
  error: (msg: string, ctx?: string) => mockError(msg, ctx),
}));

import { initializeApp } from "@/app/bootstrap";
import App from "@/app/App";
import { SplashScreen } from "@/components/app-shell/SplashScreen";

function makeRootElement(): HTMLElement {
  const el = document.createElement("div");
  el.id = "root";
  return el;
}

describe("initializeApp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLoadDomains.mockResolvedValue({});
  });

  it("renders splash synchronously before loadDomains() resolves", async () => {
    let resolveLoad: () => void = () => {};
    mockLoadDomains.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLoad = resolve as () => void;
      })
    );

    const root = makeRootElement();
    document.body.appendChild(root);

    const initPromise = initializeApp(root);
    // Flush microtasks for the synchronous splash render
    await Promise.resolve();

    // createRoot should have been called exactly once (for splash) before
    // loadDomains resolves — the same root renders splash then App.
    expect(mockCreateRoot).toHaveBeenCalledTimes(1);
    expect(mockCreateRoot).toHaveBeenCalledWith(root);
    // exactly one render so far: the splash
    expect(mockRender).toHaveBeenCalledTimes(1);

    resolveLoad();
    await initPromise;
    document.body.removeChild(root);
  });

  it("renders <App/> after loadDomains() resolves", async () => {
    const root = makeRootElement();
    document.body.appendChild(root);

    await initializeApp(root);

    // Exact content + ordering evidence: the splash tree renders first, the
    // App tree second — cardinality alone would pass on any two renders.
    expect(mockRender).toHaveBeenCalledTimes(2);
    const renderedTypes = mockRender.mock.calls.map((call) => (call[0] as { type: unknown }).type);
    expect(renderedTypes).toEqual([SplashScreen, App]);

    document.body.removeChild(root);
  });

  it("still renders <App/> when loadDomains() rejects, and logs via error()", async () => {
    mockLoadDomains.mockRejectedValueOnce(new Error("domain load failed"));

    const root = makeRootElement();
    document.body.appendChild(root);

    await initializeApp(root);

    expect(mockError).toHaveBeenCalledWith(
      expect.stringContaining("Failed to load narrative domains"),
      "Main"
    );
    // App should still be rendered despite the failure — one root, two renders
    expect(mockCreateRoot).toHaveBeenCalledTimes(1);
    expect(mockRender).toHaveBeenCalledTimes(2);

    document.body.removeChild(root);
  });

  it("logs via error() and does not throw when root element is null", async () => {
    await expect(initializeApp(null)).resolves.not.toThrow();
    expect(mockError).toHaveBeenCalledWith("Root element not found", "Main");
    // early return — no root is ever created for a null element
    expect(mockCreateRoot).not.toHaveBeenCalled();
  });
});
