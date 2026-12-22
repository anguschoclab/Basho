/**
 * boutReplayShell.characterization.test.tsx
 * =========================================
 * Composition-shell characterization for BoutReplayViewer (2D) and
 * BoutReplay3D — written BEFORE the BoutReplayShell extraction
 * (messiness-audit dedup, Step 2). The replay hooks are mocked so jsdom
 * never touches canvas/WebGL/RAF; what is pinned is the shared chrome:
 * ReplayHeader, narration feed, controls wiring, and seek-handle passthrough.
 * Must pass unchanged before AND after the extraction.
 */
import { mockBoutResult } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";

const hookReturn = vi.hoisted(() => ({
  canvasRef: { current: null },
  refs: {
    eastRef: { current: {} },
    westRef: { current: {} },
    particlesRef: { current: [] },
    flashRef: { current: 0 },
    shakeRef: { current: 0 },
    phaseRef: { current: "tachiai" },
  },
  isPlaying: false,
  setIsPlaying: vi.fn(),
  speed: 1,
  setSpeed: vi.fn(),
  uiPhase: "tachiai",
  narIndex: 0,
  pbpLines: [
    { text: "test-narration-line", phase: "tachiai", tags: [], voice: "announcer" },
  ],
  progress: { globalProgress: 0.42, phaseProgress: 0.5, phase: "tachiai", clock: 1 },
  seekTo: vi.fn(),
  reset: vi.fn(),
}));

vi.mock("@/components/basho/boutReplay/useBoutReplay", () => ({
  useBoutReplay: () => hookReturn,
}));
vi.mock("@/components/basho/boutReplay3d/useBoutReplay3D", () => ({
  useBoutReplay3D: () => hookReturn,
}));
vi.mock("@/components/basho/boutReplay3d/scene3d", () => ({
  createBoutScene: () => ({
    canvas: document.createElement("canvas"),
    apply: vi.fn(),
    dispose: vi.fn(),
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

import { BoutReplayViewer } from "@/components/basho/BoutReplayViewer";
import { BoutReplay3D } from "@/components/basho/boutReplay3d/BoutReplay3D";
import { mockUIRikishi } from "@tests/helpers/uiTestHelpers";
import type { BoutResult } from "@/engine/types/basho";

const result = mockBoutResult({
  boutId: "b1",
  winnerRikishiId: "r-east",
  kimarite: "yorikiri",
  pbpLines: [],
});

function fixture() {
  return {
    result,
    eastRikishi: mockUIRikishi("r-east", "Eastashi"),
    westRikishi: mockUIRikishi("r-west", "Westyama"),
  };
}

describe("replay viewer composition chrome — characterization", () => {
  it("2D viewer renders header, narration feed, and controls", () => {
    const { container } = render(<BoutReplayViewer {...fixture()} />);
    expect(screen.getByText("Eastashi")).toBeTruthy();
    expect(screen.getByText("Westyama")).toBeTruthy();
    expect(screen.getByText("test-narration-line")).toBeTruthy();
    // Canvas surface present in 2D
    expect(container.querySelector("canvas")).not.toBeNull();
  });

  it("3D viewer renders the same chrome around its mount surface", () => {
    render(<BoutReplay3D {...fixture()} />);
    expect(screen.getByText("Eastashi")).toBeTruthy();
    expect(screen.getByText("Westyama")).toBeTruthy();
    expect(screen.getByText("test-narration-line")).toBeTruthy();
  });

  it("2D viewer exposes seekTo through its imperative handle", () => {
    const ref = React.createRef<{ seekTo: (p: number) => void }>();
    render(<BoutReplayViewer {...fixture()} ref={ref} />);
    expect(typeof ref.current?.seekTo).toBe("function");
    ref.current?.seekTo(0.5);
    expect(hookReturn.seekTo).toHaveBeenCalledWith(0.5);
  });

  it("3D viewer exposes seekTo through its imperative handle", () => {
    const ref = React.createRef<{ seekTo: (p: number) => void }>();
    render(<BoutReplay3D {...fixture()} ref={ref} />);
    expect(typeof ref.current?.seekTo).toBe("function");
  });
});
