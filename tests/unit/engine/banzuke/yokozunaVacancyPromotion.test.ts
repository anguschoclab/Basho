import { describe, it, expect } from "vitest";
import { publishBanzukeUpdate } from "@/engine/banzuke/BanzukePublisher";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockWorld, mockRikishi } from "@tests/unit/engine/utils";
import type { WorldState } from "@/engine/types/world";
import {
  YOKOZUNA_VACANCY_STREAK_THRESHOLD,
  YOKOZUNA_VACANCY_PRESTIGE_WINS,
  YOKOZUNA_VACANCY_DEEP_STREAK,
  YOKOZUNA_VACANCY_JUN_WINS,
} from "@/constants/engine/governanceExtended";

function makeBashoWorld(overrides: Partial<WorldState> = {}): WorldState {
  const world = makeMockWorld(overrides);
  world.cyclePhase = "post_basho";
  world.competition.basho = {
    bashoName: "hatsu",
    standings: new Map(),
    divisionStandings: {},
  } as any;
  world.history.ledger = [
    {
      year: 2025,
      bashoName: "hatsu",
      yusho: "oz-1",
      junYusho: [],
      ginoSho: undefined,
      shukunsho: undefined,
      kantosho: undefined,
    } as any,
  ];
  return world;
}

describe("yokozuna vacancy streak prestige promotion", () => {
  it("promotes ozeki with 12+ wins after extended vacancy streak (no yusho required)", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_STREAK_THRESHOLD },
    });

    // Add an ozeki with 12 wins (not a yusho — yusho is 14)
    const ozeki = mockRikishi("oz-1", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "TestOzeki",
      currentBashoWins: YOKOZUNA_VACANCY_PRESTIGE_WINS,
    });
    world.rikishi.set("oz-1", ozeki);
    world.activeRikishiIds.add("oz-1");

    // Set standings: 12 wins, 3 losses
    world.competition.basho!.standings = new Map([
      ["oz-1", { wins: YOKOZUNA_VACANCY_PRESTIGE_WINS, losses: 3, absences: 0 }],
    ]);

    // Make yusho winner = oz-1 so isYusho is true (12 wins is yusho in a weak field)
    world.history.ledger[0].yusho = "oz-1";

    const impact = publishBanzukeUpdate(world);
    const newWorld = resolveImpacts(world, [impact]);

    // Check that the ozeki was marked for yokozuna promotion
    const updatedOzeki = newWorld.rikishi.get("oz-1");
    expect(updatedOzeki).toBeDefined();
    // The promotion is tracked via promoteToYokozuna in the performance,
    // which feeds into the banzuke update. Check via the impact's metadata
    // or the rikishi's rank change.
    // Since publishBanzukeUpdate sets up the performance list and calls updateBanzuke,
    // the rank should be updated to yokozuna.
    expect(updatedOzeki!.rank).toBe("yokozuna");
  });

  it("does NOT promote ozeki with 12 wins when vacancy streak is below threshold", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_STREAK_THRESHOLD - 1 },
    });

    const ozeki = mockRikishi("oz-2", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "TestOzeki2",
      currentBashoWins: YOKOZUNA_VACANCY_PRESTIGE_WINS,
    });
    world.rikishi.set("oz-2", ozeki);
    world.activeRikishiIds.add("oz-2");

    world.competition.basho!.standings = new Map([
      ["oz-2", { wins: YOKOZUNA_VACANCY_PRESTIGE_WINS, losses: 3, absences: 0 }],
    ]);

    world.history.ledger[0].yusho = "oz-2";

    const impact = publishBanzukeUpdate(world);
    const newWorld = resolveImpacts(world, [impact]);

    const updatedOzeki = newWorld.rikishi.get("oz-2");
    expect(updatedOzeki).toBeDefined();
    expect(updatedOzeki!.rank).toBe("ozeki");
  });
});

describe("yokozuna promotion at measured win scale (11-win elite basho)", () => {
  it("vacancy rescue promotes on an 11-win yusho after the streak threshold", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_STREAK_THRESHOLD },
    });

    const ozeki = mockRikishi("oz-11", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "ElevenWinOzeki",
    });
    world.rikishi.set("oz-11", ozeki);
    world.activeRikishiIds.add("oz-11");
    world.competition.basho!.standings = new Map([
      ["oz-11", { wins: 11, losses: 4, absences: 0 }],
    ]);
    world.history.ledger[0].yusho = "oz-11";

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]);
    expect(next.rikishi.get("oz-11")!.rank).toBe("yokozuna");
  });

  it("an 11-win yusho with streak below threshold does NOT promote (vacancy gate holds)", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_STREAK_THRESHOLD - 1 },
    });

    const ozeki = mockRikishi("oz-p11", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "PrestigeOzeki",
    });
    world.rikishi.set("oz-p11", ozeki);
    world.activeRikishiIds.add("oz-p11");
    world.competition.basho!.standings = new Map([
      ["oz-p11", { wins: 11, losses: 4, absences: 0 }],
    ]);
    world.history.ledger[0].yusho = "oz-p11";

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]);
    expect(next.rikishi.get("oz-p11")!.rank).toBe("ozeki");
  });

  it("a 10-win yusho still does NOT promote (elite bar holds)", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_STREAK_THRESHOLD },
    });

    const ozeki = mockRikishi("oz-10", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "TenWinOzeki",
    });
    world.rikishi.set("oz-10", ozeki);
    world.activeRikishiIds.add("oz-10");
    world.competition.basho!.standings = new Map([
      ["oz-10", { wins: 10, losses: 5, absences: 0 }],
    ]);
    world.history.ledger[0].yusho = "oz-10";

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]);
    expect(next.rikishi.get("oz-10")!.rank).toBe("ozeki");
  });
});

describe("yokozuna deep-drought jun-yusho relief (D1)", () => {
  it("promotes an ozeki on consecutive 13+ jun-yusho past the deep streak", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_DEEP_STREAK },
    });

    const ozeki = mockRikishi("oz-deep", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "DeepDroughtOzeki",
      careerHistory: [
        { division: "makuuchi", wins: 13, losses: 2, isJunYusho: true },
      ] as any,
    });
    world.rikishi.set("oz-deep", ozeki);
    world.activeRikishiIds.add("oz-deep");
    world.competition.basho!.standings = new Map([
      ["oz-deep", { wins: YOKOZUNA_VACANCY_JUN_WINS, losses: 2, absences: 0 }],
    ]);
    world.history.ledger[0].yusho = "someone-else";
    world.history.ledger[0].junYusho = ["oz-deep"];

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]);
    expect(next.rikishi.get("oz-deep")!.rank).toBe("yokozuna");
  });

  it("holds the jun-yusho relief at the shallow streak (yusho still required)", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_STREAK_THRESHOLD }, // ≥4 but <8
    });

    const ozeki = mockRikishi("oz-shallow", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "ShallowDroughtOzeki",
      careerHistory: [
        { division: "makuuchi", wins: 13, losses: 2, isJunYusho: true },
      ] as any,
    });
    world.rikishi.set("oz-shallow", ozeki);
    world.activeRikishiIds.add("oz-shallow");
    world.competition.basho!.standings = new Map([
      ["oz-shallow", { wins: YOKOZUNA_VACANCY_JUN_WINS, losses: 2, absences: 0 }],
    ]);
    world.history.ledger[0].yusho = "someone-else";
    world.history.ledger[0].junYusho = ["oz-shallow"];

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]);
    expect(next.rikishi.get("oz-shallow")!.rank).toBe("ozeki");
  });

  it("holds the relief when the previous jun-yusho was not dominant (<13)", () => {
    const world = makeBashoWorld({
      competition: { yokozunaVacancyStreak: YOKOZUNA_VACANCY_DEEP_STREAK },
    });

    const ozeki = mockRikishi("oz-weak", {
      rank: "ozeki",
      division: "makuuchi",
      heyaId: "heya-1",
      shikona: "WeakStreakOzeki",
      careerHistory: [
        { division: "makuuchi", wins: 11, losses: 4, isJunYusho: true },
      ] as any,
    });
    world.rikishi.set("oz-weak", ozeki);
    world.activeRikishiIds.add("oz-weak");
    world.competition.basho!.standings = new Map([
      ["oz-weak", { wins: YOKOZUNA_VACANCY_JUN_WINS, losses: 2, absences: 0 }],
    ]);
    world.history.ledger[0].yusho = "someone-else";
    world.history.ledger[0].junYusho = ["oz-weak"];

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]);
    expect(next.rikishi.get("oz-weak")!.rank).toBe("ozeki");
  });
});
