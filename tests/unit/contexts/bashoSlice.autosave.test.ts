/**
 * Autosave Effect Migration Tests (B4.1.2)
 * Verifies that bashoSlice no longer calls autosaveWithSignal (reducer purity).
 */

import { describe, it, expect, vi } from "vitest";
import { initialGameState, type GameState, type GameAction } from "@/state/game/gameTypes";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

// Use vi.hoisted to ensure mock is available before module imports
const { mockAutosave } = vi.hoisted(() => ({
  mockAutosave: vi.fn(),
}));

vi.mock("@/state/game/gameHelpers", () => ({
  autosaveWithSignal: mockAutosave,
  getMatchesForDay: vi.fn(() => []),
  applyImpactToGameState: vi.fn((state: unknown) => state),
  combineReducers: vi.fn((slices: unknown[]) => slices[0]),
}));

vi.mock("@/engine/core/world", () => ({
  startBasho: vi.fn((world: unknown) => world),
  advanceBashoDay: vi.fn((world: WorldState) => ({
    ...world,
    currentBasho: { ...world.competition.basho, day: (world.competition.basho?.day ?? 0) + 1 },
  })),
  simulateBoutForToday: vi.fn((world: unknown) => ({ world, result: null })),
  endBasho: vi.fn((world: unknown) => world),
  publishBanzukeUpdate: vi.fn(() => ({
    metadata: { source: "test" },
    entities: {},
    worldFields: {},
  })),
}));

vi.mock("@/engine/core/ImpactResolver", () => ({
  resolveImpacts: vi.fn((world: unknown) => world),
}));

// Import after mocks are set up
const { bashoSlice } = await import("@/state/game/bashoSlice");

function makeState(): GameState {
  const world = makeMockWorld({
    currentBasho: MockFactory.createBasho({ day: 5, isActive: true }),
  });
  return {
    ...initialGameState,
    world,
    phase: "day_preview",
  };
}

describe("Autosave effect migration (B4.1.2)", () => {
  it("ADVANCE_DAY does not call autosaveWithSignal (reducer purity)", () => {
    mockAutosave.mockClear();
    const before = makeState();
    const after = bashoSlice(before, { type: "ADVANCE_DAY" } as GameAction);

    // State evidence: the reducer really processed the action — purity
    // evidence is only meaningful when the action was not a no-op.
    expect(after).not.toBe(before);
    expect(mockAutosave).not.toHaveBeenCalled();
  });

  it("SIMULATE_ALL_BOUTS does not call autosaveWithSignal", () => {
    mockAutosave.mockClear();
    const before = makeState();
    const after = bashoSlice(before, { type: "SIMULATE_ALL_BOUTS" } as GameAction);

    // State evidence: the reducer really processed the action.
    expect(after).not.toBe(before);
    expect(mockAutosave).not.toHaveBeenCalled();
  });
});
