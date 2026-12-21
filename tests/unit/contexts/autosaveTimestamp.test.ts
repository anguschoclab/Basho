/**
 * autosaveTimestamp.test.ts
 *
 * Regression test for the epoch-timestamp bug (audit WS5-05), UI side.
 * `autosaveWithSignal` must hand the engine a real wall-clock timestamp —
 * engine code cannot call `new Date()` (dateArithmeticGuard).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { autosaveWithSignal } from "@/state/game/gameHelpers";
import { autosave } from "@/engine/persistence/saveload";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

vi.mock("@/engine/persistence/saveload", () => ({
  autosave: vi.fn(() => true),
}));

vi.mock("@/hooks/useAutosaveIndicator", () => ({
  signalAutosave: vi.fn(),
}));

vi.mock("@/pages/settingsHelpers", () => ({
  getAutosaveEnabled: vi.fn(() => true),
}));

describe("autosaveWithSignal (WS5-05)", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("passes a real ISO timestamp to the engine autosave", () => {
    vi.useFakeTimers();
    const world = makeMockWorld({});
    autosaveWithSignal(world);
    // The debounced write fires after the settle window.
    vi.advanceTimersByTime(2000);
    expect(autosave).toHaveBeenCalledWith(
      world,
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
    );
  });
});
