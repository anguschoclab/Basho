import { describe, it, expect, vi, beforeEach } from "vitest";
import { bashoSlice } from "@/state/game/bashoSlice";
import { initialGameState, type GameState, type GameAction } from "@/state/game/gameTypes";
import type { WorldState } from "@/engine/types/world";
import { mockBoutResult } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";

vi.mock("@/state/game/gameHelpers", () => ({
  autosaveWithSignal: vi.fn(),
}));

vi.mock("@/engine/core/world", () => ({
  advanceBashoDay: vi.fn((world: WorldState) => ({
    ...world,
    competition: {
      ...world.competition,
      basho: world.competition.basho
        ? { ...world.competition.basho, day: world.competition.basho.day + 1 }
        : undefined,
    },
  })),
  simulateBoutForToday: vi.fn((world: WorldState) => {
    const basho = world.competition.basho;
    if (!basho) return { world };
    const todays = (basho.matches ?? []).filter((m) => m.day === basho.day && !m.result);
    if (todays.length === 0) return { world };
    const boutResult = mockBoutResult({ winnerRikishiId: "r1" });
    return {
      world: {
        ...world,
        competition: {
          ...world.competition,
          basho: {
            ...basho,
            matches: basho.matches.map((m) =>
              m.day === basho.day && !m.result ? { ...m, result: boutResult } : m
            ),
          },
        },
      },
      result: boutResult,
    };
  }),
  endBasho: vi.fn((world: WorldState) => ({
    ...world,
    competition: {
      ...world.competition,
      basho: undefined,
    },
  })),
}));

vi.mock("@/engine/tick/tickOrchestrator", () => ({}));

/**
 * P4.17: BashoSlice immutability tests.
 * Verifies that ADVANCE_DAY, SIMULATE_BOUT, and SIM_FULL_BASHO do not
 * mutate the input state.world.
 */

function makeState(day = 5): GameState {
  return {
    ...initialGameState,
    phase: "day_preview",
    boutTactics: {},
    world: makeMockWorld({
      currentBasho: makeMockBasho({
        day,
        matches: [
          { boutId: "b1", day, eastRikishiId: "r1", westRikishiId: "r2", result: undefined },
        ],
      }),
    }),
  };
}

describe("P3.4: bashoSlice immutability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADVANCE_DAY does not mutate state.world", () => {
    const state = makeState(5);
    const originalDay = state.world?.competition.basho?.day;
    const originalMatches = state.world?.competition.basho?.matches;

    bashoSlice(state, { type: "ADVANCE_DAY" } as GameAction);

    expect(state.world?.competition.basho?.day).toBe(originalDay);
    expect(state.world?.competition.basho?.matches).toBe(originalMatches);
  });

  it("SIMULATE_BOUT does not mutate state.world", () => {
    const state = makeState(5);
    const originalMatches = state.world?.competition.basho?.matches;

    bashoSlice(state, { type: "SIMULATE_BOUT", boutIndex: 0 } as GameAction);

    expect(state.world?.competition.basho?.matches).toBe(originalMatches);
  });
});
