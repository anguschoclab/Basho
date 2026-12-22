import { describe, it, expect, vi, beforeEach } from "vitest";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { createWorldFixture as makeMockWorld, createBashoFixture as makeMockBasho, createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { MatchSchedule } from "@/engine/types/basho";
import { makeMinimalBoutResult } from "@tests/helpers/boutTestHelpers";

// Mock the world engine functions used by phase01_basho_bouts
vi.mock("@/engine/core/world", () => ({
  simulateBoutsForDay: vi.fn(),
  advanceBashoDay: vi.fn(),
}));

// Import after mock
import * as worldEngine from "@/engine/core/world";

/**
 * P1.2: Basho pipeline migration tests.
 * Bout resolution should happen inside advanceOneDay via a pipeline phase,
 * not via bashoSlice mutable calls.
 */

function makeBashoWorld(day = 1, overrides: Partial<WorldState> = {}): WorldState {
  const heya = makeMockHeya("heya-1", { rikishiIds: ["r-east", "r-west"] });
  const east = mockRikishi("r-east", { heyaId: "heya-1", division: "makuuchi", rank: "yokozuna", currentBashoWins: 3, currentBashoLosses: 1 });
  const west = mockRikishi("r-west", { heyaId: "heya-1", division: "makuuchi", rank: "yokozuna", currentBashoWins: 2, currentBashoLosses: 2 });

  const matches: MatchSchedule[] = [
    {
      boutId: "d1-b0",
      day,
      eastRikishiId: "r-east",
      westRikishiId: "r-west",
      result: undefined,
    },
  ];

  const basho = makeMockBasho({ day, matches, isActive: true });

  return makeMockWorld({
    cyclePhase: "active_basho",
    competition: {
      basho,
    },
    currentBashoName: "hatsu",
    runtime: { daysSinceLastWeeklyTick: 0 },
    playerHeyaId: "heya-1",
    heyas: new Map([["heya-1", heya]]),
    rikishi: new Map([
      ["r-east", east],
      ["r-west", west],
    ]),
    calendar: {
      currentWeek: 1,
      month: 1,
      currentDay: 1,
    },
    ...overrides,
  });
}

const mockBoutResult = makeMinimalBoutResult({ boutId: "d1-b0", duration: 10 });

describe("basho pipeline fixture contract", () => {
  it("uses canonical combat identifiers in the shared bout fixture", () => {
    expect(mockBoutResult.kimarite).toBe("yorikiri");
    expect(mockBoutResult.stance).toBe("migi-yotsu");
  });
});

describe("P1.2: Basho pipeline — bout resolution in advanceOneDay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("advanceOneDay during active_basho calls phase01_basho_bouts to simulate bouts", () => {
    const world = makeBashoWorld(1);

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => {
      const basho = w.competition.basho;
      if (!basho) return { world: w, results: [] };
      return {
        world: {
          ...w,
          competition: {
            ...w.competition,
            basho: {
              ...basho,
              matches: (basho.matches ?? []).map((m) =>
                m.day === basho.day && !m.result ? { ...m, result: mockBoutResult } : m
              ),
              standings: new Map([
                ["r-east", { wins: 1, losses: 0 }],
                ["r-west", { wins: 0, losses: 1 }],
              ]),
            },
          },
        },
        results: [mockBoutResult],
      };
    });

    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: {
          ...w.competition.basho!,
          day: (w.competition.basho?.day ?? 0) + 1,
          currentDay: (w.competition.basho?.day ?? 0) + 1,
        },
      },
    }));

    const result = advanceOneDay(world);

    expect(worldEngine.simulateBoutsForDay).toHaveBeenCalledTimes(1);
    expect(worldEngine.advanceBashoDay).toHaveBeenCalledTimes(1);
    expect(result.competition.basho?.day).toBe(2);
  });

  it("advanceOneDay during active_basho advances calendar in lockstep with basho day", () => {
    const world = makeBashoWorld(1);

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => ({
      world: {
        ...w,
        competition: {
          ...w.competition,
          basho: {
            ...w.competition.basho!,
            matches: (w.competition.basho?.matches ?? []).map((m) =>
              m.day === w.competition.basho!.day && !m.result ? { ...m, result: mockBoutResult } : m
            ),
          },
        },
      },
      results: [mockBoutResult],
    }));

    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: { ...w.competition.basho!, day: 2, currentDay: 2 },
      },
    }));

    const result = advanceOneDay(world);

    expect(result.competition.basho?.day).toBe(2);
    expect(result.dayIndexGlobal).toBe((world.dayIndexGlobal ?? 0) + 1);
  });

  it("advanceOneDay does not mutate the input world (immutability)", () => {
    const world = makeBashoWorld(1);
    const originalDay = world.competition.basho?.day;
    const originalMatches = world.competition.basho?.matches;

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => ({
      world: {
        ...w,
        competition: {
          ...w.competition,
          basho: { ...w.competition.basho!, day: 999 },
        },
      },
      results: [mockBoutResult],
    }));
    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: { ...w.competition.basho!, day: 2 },
      },
    }));

    advanceOneDay(world);

    expect(world.competition.basho?.day).toBe(originalDay);
    expect(world.competition.basho?.matches).toBe(originalMatches);
  });

  it("advanceOneDay resolves bouts and updates standings", () => {
    const world = makeBashoWorld(1);

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => {
      const basho = w.competition.basho!;
      return {
        world: {
          ...w,
          competition: {
            ...w.competition,
            basho: {
              ...basho,
              matches: (basho.matches ?? []).map((m) =>
                m.day === basho.day && !m.result ? { ...m, result: mockBoutResult } : m
              ),
              standings: new Map([
                ["r-east", { wins: 1, losses: 0 }],
                ["r-west", { wins: 0, losses: 1 }],
              ]),
            },
          },
        },
        results: [mockBoutResult],
      };
    });

    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: { ...w.competition.basho!, day: 2 },
      },
    }));

    const result = advanceOneDay(world);

    const standings = result.competition.basho?.standings;
    expect(typeof standings).toBe("object");
    if (standings) {
      const eastRecord = standings.get("r-east");
      const westRecord = standings.get("r-west");
      const totalWins = (eastRecord?.wins ?? 0) + (westRecord?.wins ?? 0);
      expect(totalWins).toBe(1);
    }
  });

  it("advanceOneDay on day 15 advances basho day beyond 15", () => {
    const world = makeBashoWorld(15);

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => ({
      world: {
        ...w,
        competition: {
          ...w.competition,
          basho: {
            ...w.competition.basho!,
            matches: (w.competition.basho?.matches ?? []).map((m) =>
              m.day === w.competition.basho!.day && !m.result ? { ...m, result: mockBoutResult } : m
            ),
          },
        },
      },
      results: [mockBoutResult],
    }));

    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: { ...w.competition.basho!, day: 16, currentDay: 16 },
      },
    }));

    const result = advanceOneDay(world);
    expect(result.competition.basho?.day).toBeGreaterThan(15);
  });
});

describe("P1.2: Basho pipeline — already-played bouts are not re-simulated", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("advanceOneDay does not re-simulate bouts that already have results", () => {
    const world = makeBashoWorld(1);
    const matches = world.competition.basho!.matches!;
    matches[0].result = mockBoutResult;

    // All bouts already have results — the batch call must be a no-op
    // that preserves the existing results unchanged.
    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => {
      const basho = w.competition.basho;
      const pending = (basho?.matches ?? []).filter((m) => m.day === basho!.day && !m.result);
      expect(pending.length).toBe(0);
      return { world: w, results: [] };
    });

    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: { ...w.competition.basho!, day: 2 },
      },
    }));

    const result = advanceOneDay(world);

    const day1Matches = result.competition.basho?.matches?.filter((m) => m.day === 1) ?? [];
    expect(day1Matches[0].result?.winnerRikishiId).toBe("r-east");
  });
});

describe("P1.2: Basho pipeline — phase does not run outside active_basho", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("advanceOneDay during interim does NOT call phase01_basho_bouts", () => {
    const world = makeBashoWorld(1, { cyclePhase: "interim" });

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation(() => ({
      world,
      results: [mockBoutResult],
    }));
    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => w);

    advanceOneDay(world);

    expect(worldEngine.simulateBoutsForDay).not.toHaveBeenCalled();

    // Positive control in-test: the same pipeline DOES fire the bout phase in
    // active_basho — the negative above is discrimination, not broken wiring.
    const activeWorld = makeBashoWorld(1, { cyclePhase: "active_basho" });
    vi.mocked(worldEngine.simulateBoutsForDay).mockClear();
    advanceOneDay(activeWorld);
    expect(worldEngine.simulateBoutsForDay).toHaveBeenCalled();
  });
});

describe("P1.2: Basho pipeline — nakabi checkpoint on day 8", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("advanceOneDay from day 7 to 8 logs a nakabi_checkpoint event built from activeRikishiIds", () => {
    const world = makeBashoWorld(7);

    vi.mocked(worldEngine.simulateBoutsForDay).mockImplementation((w: WorldState) => ({
      world: w,
      results: [mockBoutResult],
    }));

    vi.mocked(worldEngine.advanceBashoDay).mockImplementation((w: WorldState) => ({
      ...w,
      competition: {
        ...w.competition,
        basho: {
          ...w.competition.basho!,
          day: (w.competition.basho?.day ?? 0) + 1,
          currentDay: (w.competition.basho?.day ?? 0) + 1,
        },
      },
    }));

    const result = advanceOneDay(world);

    const nakabi = (result.narrative.events?.log ?? []).find(
      (e) => (e as { data?: { status?: string } }).data?.status === "nakabi_checkpoint"
    ) as { data?: { day?: number; leaderId?: string; leaderWins?: number } } | undefined;

    expect(nakabi?.data?.day).toBe(8);
    // Both mock rikishi resolve through activeRikishiIds; r-east leads on wins.
    expect(nakabi?.data?.leaderId).toBe("r-east");
    expect(nakabi?.data?.leaderWins).toBe(3);
  });
});
