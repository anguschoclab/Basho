import { describe, it, expect, vi, beforeEach } from "vitest";
import { bashoSlice } from "@/state/game/bashoSlice";
import { initialGameState, type GameState, type GameAction } from "@/state/game/gameTypes";
import type { WorldState } from "@/engine/types/world";
import type { MatchSchedule } from "@/engine/types/basho";
import { mockBoutResult } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";
import * as gameHelpers from "@/state/game/gameHelpers";
import * as worldEngine from "@/engine/core/world";

// Mock dependencies
vi.mock("@/state/game/gameHelpers", () => ({
  autosaveWithSignal: vi.fn(),
}));

vi.mock("@/engine/core/ImpactResolver", () => ({
  resolveImpacts: vi.fn((world: WorldState) => world),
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
  simulateBoutForToday: vi.fn((world: WorldState) => ({
    world,
    result: {
      boutId: "b-mock",
      winner: "east",
      winnerRikishiId: "w1",
      loserRikishiId: "l1",
      kimarite: "yorikiri",
      kimariteName: "yorikiri",
      stance: "no-grip",
      tachiaiWinner: "east",
      duration: 10,
      upset: false,
      kenshoEnvelopes: 0,
      momentumScore: 0,
      inBoutInjury: null,
      isTimeout: false,
      log: [],
    },
  })),
  startBasho: vi.fn((world: WorldState) => world),
  endBasho: vi.fn((world: WorldState) => world),
  publishBanzukeUpdate: vi.fn(() => ({ type: "noop" })),
}));

function matchOnDay(boutId: string, day: number): MatchSchedule {
  return { boutId, day, eastRikishiId: "r-east", westRikishiId: "r-west", result: null };
}

function stateWithBasho(day: number, matches: MatchSchedule[] = []): GameState {
  return {
    ...initialGameState,
    phase: "day_preview",
    world: makeMockWorld({ currentBasho: makeMockBasho({ day, matches }) }),
    lastBoutResult: null,
    boutTactics: {},
  };
}

describe("bashoSlice - autosave errors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles autosave errors gracefully on ADVANCE_DAY (day <= 15)", () => {
    const initialState = stateWithBasho(10);

    const action: GameAction = { type: "ADVANCE_DAY" };

    const newState = bashoSlice(initialState, action);

    // B4.1.2: autosave is now a side-effect in GameContext, not in the reducer
    expect(newState.phase).toBe("day_preview");
    expect(newState.currentBoutIndex).toBe(0);
    expect(newState.lastBoutResult).toBeNull();
  });

  it("handles autosave errors gracefully on ADVANCE_DAY (day > 15)", () => {
    const initialState = stateWithBasho(16);

    const action: GameAction = { type: "ADVANCE_DAY" };

    const newState = bashoSlice(initialState, action);

    // B4.1.2: autosave is now a side-effect in GameContext, not in the reducer
    expect(newState.phase).toBe("basho_results");
  });

  it("handles autosave errors gracefully on SIMULATE_ALL_BOUTS", () => {
    // B4.1.2: autosave is now a side-effect in GameContext, not in the reducer

    // Mock simulateBoutForToday to return a result with world updated (one bout at a time)
    (worldEngine.simulateBoutForToday as ReturnType<typeof vi.fn>).mockImplementation(
      (world: WorldState) => {
        const basho = world.competition.basho;
        if (!basho) return { world, result: null };
        // Find the first unplayed match for today and resolve only that one
        const matchIdx = basho.matches.findIndex((m) => m.day === basho.day && !m.result);
        if (matchIdx < 0) return { world, result: null };
        const boutResult = mockBoutResult({ boutId: basho.matches[matchIdx].boutId });
        const updatedMatches = basho.matches.map((m, i) =>
          i === matchIdx ? { ...m, result: boutResult } : m
        );
        return {
          world: {
            ...world,
            competition: {
              ...world.competition,
              basho: { ...basho, matches: updatedMatches },
            },
          },
          result: boutResult,
        };
      }
    );

    const initialState = stateWithBasho(10, [matchOnDay("b1", 10)]);

    const action: GameAction = { type: "SIMULATE_ALL_BOUTS" };

    const newState = bashoSlice(initialState, action);

    expect(newState.phase).toBe("day_results");
    expect(newState.lastBoutResult).not.toBeNull();
  });

  it("SIMULATE_ALL_BOUTS simulates multiple bouts and all are resolved", () => {
    let callCount = 0;
    (worldEngine.simulateBoutForToday as ReturnType<typeof vi.fn>).mockImplementation(
      (world: WorldState) => {
        const basho = world.competition.basho;
        if (!basho) return { world, result: null };
        const matchIdx = basho.matches.findIndex((m) => m.day === basho.day && !m.result);
        if (matchIdx < 0) return { world, result: null };
        callCount++;
        const boutResult = mockBoutResult({ boutId: basho.matches[matchIdx].boutId });
        const updatedMatches = basho.matches.map((m, i) =>
          i === matchIdx ? { ...m, result: boutResult } : m
        );
        return {
          world: {
            ...world,
            competition: {
              ...world.competition,
              basho: { ...basho, matches: updatedMatches },
            },
          },
          result: boutResult,
        };
      }
    );

    const initialState = stateWithBasho(10, [
      matchOnDay("b1", 10),
      matchOnDay("b2", 10),
      matchOnDay("b3", 10),
    ]);

    const action: GameAction = { type: "SIMULATE_ALL_BOUTS" };
    const newState = bashoSlice(initialState, action);

    expect(callCount).toBe(3);
    expect(newState.phase).toBe("day_results");
    expect(newState.lastBoutResult).not.toBeNull();
    const allResolved = newState.world!.competition.basho!.matches.every(
      (m) => m.result != null
    );
    expect(allResolved).toBe(true);
  });
});
