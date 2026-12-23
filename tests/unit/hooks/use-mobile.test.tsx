/**
 * Characterization tests for useIsMobile — pinned against the unmodified hook
 * before the React Compiler lint refactor (set-state-in-effect). Must pass
 * WITHOUT modification after the refactor.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useIsMobile } from "@/hooks/use-mobile";

type ChangeListener = () => void;

interface MockMql {
  matches: boolean;
  media: string;
  listeners: Set<ChangeListener>;
  addEventListener: (type: string, cb: ChangeListener) => void;
  removeEventListener: (type: string, cb: ChangeListener) => void;
}

let mqlInstances: MockMql[] = [];
const originalMatchMedia = window.matchMedia;
const originalInnerWidth = window.innerWidth;

function installMatchMedia() {
  mqlInstances = [];
  window.matchMedia = ((query: string): MediaQueryList => {
    const listeners = new Set<ChangeListener>();
    const mql: MockMql = {
      matches: window.innerWidth < 768,
      media: query,
      listeners,
      addEventListener: (_type, cb) => listeners.add(cb),
      removeEventListener: (_type, cb) => listeners.delete(cb),
    };
    mqlInstances.push(mql);
    return mql as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
}

function fireChange() {
  for (const mql of mqlInstances) {
    for (const cb of [...mql.listeners]) cb();
  }
}

describe("useIsMobile characterization", () => {
  beforeEach(() => {
    installMatchMedia();
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
  });

  it("returns true when the viewport is narrower than the mobile breakpoint", () => {
    setViewportWidth(500);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it("returns false when the viewport is at or above the breakpoint", () => {
    setViewportWidth(1024);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it("returns false exactly at the breakpoint boundary (768)", () => {
    setViewportWidth(768);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it("returns true one pixel below the breakpoint (767)", () => {
    setViewportWidth(767);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it("updates when the media query change event fires", () => {
    setViewportWidth(1024);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
    act(() => {
      setViewportWidth(500);
      fireChange();
    });
    expect(result.current).toBe(true);
    act(() => {
      setViewportWidth(1200);
      fireChange();
    });
    expect(result.current).toBe(false);
  });

  it("removes the change listener on unmount", () => {
    setViewportWidth(1024);
    const { unmount } = renderHook(() => useIsMobile());
    const listeners = mqlInstances[0].listeners;
    expect(listeners.size).toBe(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});
