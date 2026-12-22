import { describe, it, expect } from "vitest";
import { publishBanzukeUpdate } from "@/engine/banzuke/BanzukePublisher";
import { applyWeeklyTraining } from "@/engine/training/TrainingService";
import { applyMentorshipBonuses } from "@/engine/training/MentorshipService";
import { applyWeeklySparring } from "@/engine/training/SparringService";
import { SimTuningService } from "@/engine/simulation/SimTuningService";
import { createRikishiFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { RikishiStats } from "@/engine/types/rikishi";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { BashoResult } from "@/engine/types/basho";

const allStatsFinite = (stats: RikishiStats) =>
  Object.values(stats).every((v) => typeof v !== "number" || Number.isFinite(v));

const bashoHistoryEntry = (yushoId: string): BashoResult =>
  ({
    year: 2025,
    bashoNumber: 1,
    bashoName: "hatsu",
    yusho: yushoId,
    junYusho: [],
    // sansho lists are Id[] — the old "none" strings were never valid; omitting
    // the optional keys carries the same "no prizes awarded" meaning.
    prizes: { yushoAmount: 0, specialPrizes: 0 },
    id: "hatsu-2025",
  });

describe("stats integrity (no NaN, no wipe)", () => {
  it("publishBanzukeUpdate preserves the full stats object for a normal rikishi", () => {
    const world = createWorldFixture({ cyclePhase: "post_basho", history: [bashoHistoryEntry("r2")] });
    const r = createRikishiFixture("r1", {
      rank: "maegashira",
      stats: {
        power: 71,
        speed: 63,
        technique: 55,
        aggression: 62,
        experience: 42,
      },
    });
    world.rikishi.set("r1", r);
    world.activeRikishiIds = new Set(["r1"]);
    world.competition.basho = createBashoFixture({
      bashoName: "hatsu",
      standings: new Map([["r1", { wins: 9, losses: 6, absences: 0 }]]),
    });

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]).rikishi.get("r1")!;
    // The banzuke publisher must never clobber the stats object: weight,
    // achievements, experience and aggression have no business being touched.
    expect(next.stats.weight).toBe(140);
    expect(typeof next.stats.achievements).toBe("object");
    expect(next.stats.experience).toBe(42);
    expect(next.stats.aggression).toBe(62);
    expect(next.stats.power).toBe(71);
    expect(next.stats.technique).toBe(55);
    expect(allStatsFinite(next.stats)).toBe(true);
  });

  it("publishBanzukeUpdate debuffs warned yokozuna without dropping other stats", () => {
    const world = createWorldFixture({ cyclePhase: "post_basho", history: [bashoHistoryEntry("r2")] });
    const r = createRikishiFixture("r1", {
      rank: "yokozuna",
      pressureScore: 1, // subpar basho makes pressureScore 2 → warning fires
      stats: {
        power: 80,
        mental: 70,
        technique: 75,
        aggression: 66,
        experience: 99,
      },
    });
    world.rikishi.set("r1", r);
    world.activeRikishiIds = new Set(["r1"]);
    world.competition.basho = createBashoFixture({
      bashoName: "hatsu",
      standings: new Map([["r1", { wins: 9, losses: 6, absences: 0 }]]),
    });

    const next = resolveImpacts(world, [publishBanzukeUpdate(world)]).rikishi.get("r1")!;
    expect(next.stats.mental).toBeCloseTo(63, 1); // 70 * 0.9
    expect(next.stats.technique).toBeCloseTo(67.5, 1); // 75 * 0.9
    expect(next.stats.power).toBe(80);
    expect(next.stats.aggression).toBe(66);
    expect(next.stats.weight).toBe(140);
    expect(next.stats.experience).toBe(99);
    expect(allStatsFinite(next.stats)).toBe(true);
  });

  it("applyWeeklyTraining keeps every STAT_GROUP key finite when stats lack aggression", () => {
    const world = createWorldFixture({});
    const partial = {
      power: 60,
      speed: 55,
      technique: 50,
      balance: 52,
      stamina: 48,
      mental: 45,
      adaptability: 50,
      // aggression intentionally missing — the STAT_GROUP enforcement loop
      // previously ran Math.min(ceiling, undefined) → NaN
    } as RikishiStats;
    const r = createRikishiFixture("r1", { injured: false });
    r.stats = partial;
    r.heyaId = "h1";
    world.rikishi.set("r1", r);
    world.activeRikishiIds = new Set(["r1"]);

    const next = resolveImpacts(world, [applyWeeklyTraining(world)]).rikishi.get("r1")!;
    for (const key of [
      "power",
      "speed",
      "technique",
      "balance",
      "stamina",
      "mental",
      "adaptability",
      "aggression",
    ] as const) {
      expect(Number.isFinite(next.stats[key]), `stats.${key} should be finite`).toBe(true);
    }
  });

  it("applyMentorshipBonuses never writes NaN when stats fields are absent", () => {
    const world = createWorldFixture({});
    const mentor = createRikishiFixture("m1", { rank: "ozeki", stats: { technique: 90 } });
    mentor.heyaId = "h1";
    const apprentice = createRikishiFixture("a1", { rank: "jonokuchi", stats: { technique: 30 } });
    apprentice.heyaId = "h1";
    apprentice.mentorId = "m1";
    // Strip a field the bleed math reads — must not poison the write.
    apprentice.stats.technique = malformedInput<number>(undefined, "bleed math must not propagate stripped stats into writes");
    world.rikishi.set("m1", mentor);
    world.rikishi.set("a1", apprentice);
    world.activeRikishiIds = new Set(["m1", "a1"]);

    const next = resolveImpacts(world, [applyMentorshipBonuses(world)]).rikishi.get("a1")!;
    expect(allStatsFinite(next.stats)).toBe(true);
  });

  it("applyWeeklySparring never propagates a NaN stat into the four bleed stats", () => {
    const world = createWorldFixture({});
    const a = createRikishiFixture("a1", { stats: { power: 80, speed: 75, technique: 70 } });
    const b = createRikishiFixture("b1", { stats: { power: 40, speed: 35, technique: 30 } });
    a.heyaId = "h1";
    b.heyaId = "h1";
    // NaN on the weaker partner — sparring must not write it back into stats.
    b.stats.technique = malformedInput<number>(NaN, "sparring must not write NaN from a corrupted partner back into stats");
    world.rikishi.set("a1", a);
    world.rikishi.set("b1", b);
    world.activeRikishiIds = new Set(["a1", "b1"]);
    world.training.sparringPairs = new Map([
      [
        "h1",
        {
          heyaId: "h1",
          pairs: {
            "a1|b1": {
              key: "a1|b1",
              aId: "a1",
              bId: "b1",
              chemistry: "friction",
              weeksActive: 0,
              establishedWeek: world.week,
            },
          },
        },
      ],
    ]);

    const nextWorld = resolveImpacts(world, [applyWeeklySparring(world)]);
    expect(allStatsFinite(nextWorld.rikishi.get("a1")!.stats)).toBe(true);
    expect(allStatsFinite(nextWorld.rikishi.get("b1")!.stats)).toBe(true);
  });

  it("SimTuningService.statAverages stay finite when a rikishi carries a NaN stat", () => {
    const world = createWorldFixture({});
    const r = createRikishiFixture("r1", { stats: { power: 70 } });
    r.stats.power = malformedInput<number>(NaN, "stat averages must stay finite when a rikishi carries a NaN stat");
    world.rikishi.set("r1", r);
    world.activeRikishiIds = new Set(["r1"]);

    const metrics = SimTuningService.calculateMetrics(world);
    expect(Number.isFinite(metrics.statAverages.power)).toBe(true);
    expect(Number.isFinite(metrics.statAverages.speed)).toBe(true);
    expect(Number.isFinite(metrics.statAverages.technique)).toBe(true);
    expect(Number.isFinite(metrics.statAverages.stamina)).toBe(true);
  });
});
