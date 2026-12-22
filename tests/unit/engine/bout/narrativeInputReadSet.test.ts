/**
 * narrativeInputReadSet.test.ts — the bout-narrative relocation contract's
 * teeth (D4 Phase 2 Gate).
 *
 * Deep-proxy assertion: generateBoutNarrative must read NOTHING outside the
 * declared input schema (tests/helpers/boutNarrative/narrativeInputSchema.ts)
 * across a diverse scenario matrix. If this holds, capturing exactly the
 * schema paths at bout time makes render-side regeneration bit-identical
 * BY CONSTRUCTION — the snapshot needs no eyeball-validation of 7k lines of
 * beats because any missing input fails loudly here the moment a beat
 * reaches for it.
 *
 * `result` is deliberately unwrapped: BoutResult is already persisted in
 * full, so result reads need no snapshot capture. Only east/west/world
 * reads constitute the snapshot surface.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { resolveBout } from "@/engine/bout/boutResolver";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { BashoState, BoutResult } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { wrapReadLogger, collectViolations, type ReadSet } from "@tests/helpers/boutNarrative/readSetProbe";
import { NARRATIVE_INPUT_SCHEMA } from "@tests/helpers/boutNarrative/narrativeInputSchema";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

const SCHEMA_PREFIXES = NARRATIVE_INPUT_SCHEMA.map((e) => e.prefix);

interface ScenarioRun {
  label: string;
  violations: string[];
  lineCount: number;
}

/**
 * Resolve a real bout in the given world, then re-run narrative generation
 * with east/west/world wrapped in read-logging proxies. Returns any schema
 * violations plus the generated line count (teeth — proves generation
 * actually produced output in the scenario).
 */
function probeScenario(
  world: WorldState,
  basho: BashoState,
  east: Rikishi,
  west: Rikishi,
  day: number,
  label: string
): ScenarioRun {
  const bout = {
    id: `readset-${label}`,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
    day,
      } as BoutContext;
  const { result } = resolveBout(bout, east, west, basho, undefined, world);

  const reads: ReadSet = new Map();
  const pEast = wrapReadLogger(east, "east", reads);
  const pWest = wrapReadLogger(west, "west", reads);
  const pWorld = wrapReadLogger(world, "world", reads);
  const rerun: BoutResult = { ...result, pbpLines: undefined };
  generateBoutNarrative(rerun, pEast, pWest, basho.bashoName, day, `${bout.id}-pbp`, pWorld);

  return {
    label,
    violations: collectViolations(reads, SCHEMA_PREFIXES),
    lineCount: rerun.pbpLines?.length ?? 0,
  };
}

function advanceToActiveBasho(seed: string): WorldState {
  let world = generateInitialWorld(seed);
  for (let i = 0; i < 60 && world.cyclePhase !== "active_basho"; i++) {
    world = advanceOneDay(world);
  }
  if (world.cyclePhase !== "active_basho") {
    throw new Error(`seed ${seed} never reached active_basho (phase: ${world.cyclePhase})`);
  }
  return world;
}

describe("narrativeInputReadSet — generation reads nothing outside the snapshot schema", () => {
  beforeEach(() => BardEngine.resetCache());

  it("in-vivo bout matrix across days and pairings", () => {
    const world = advanceToActiveBasho("readset-gate-alpha");
    const basho = world.competition.basho as BashoState;
    const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured);
    expect(roster.length).toBeGreaterThan(60);

    // Diverse pairings across divisions/days — unions branch coverage.
    const pairings: Array<[number, number, number, string]> = [
      [0, 1, 1, "day1-openers"],
      [2, 3, 7, "day7-nakabi"],
      [4, 5, 15, "day15-senshuraku"],
      [10, 20, 8, "day8-cross"],
      [30, 31, 3, "day3-lower"],
      [40, 41, 13, "day13-late"],
      [50, 51, 9, "day9-mid"],
      [60, 61, 14, "day14-penultimate"],
    ];

    const runs: ScenarioRun[] = [];
    for (const [ei, wi, day, label] of pairings) {
      const east = roster[ei % roster.length];
      const west = roster[wi % roster.length];
      if (!east || !west || east.id === west.id) continue;
      runs.push(probeScenario(world, basho, east, west, day, label));
    }

    // Teeth: every scenario produced real narrative output.
    for (const run of runs) {
      expect(run.lineCount, `scenario ${run.label} generated no lines — probe vacuous`).toBeGreaterThan(0);
    }

    const allViolations = runs.flatMap((r) => r.violations.map((v) => `${r.label}: ${v}`));
    expect(
      allViolations,
      `generation reads outside schema — these paths must enter the schema (or the beat is a relocation bug):\n${allViolations.join("\n")}`
    ).toEqual([]);
  });

  it("second seed — different population, same schema", () => {
    const world = advanceToActiveBasho("readset-gate-beta");
    const basho = world.competition.basho as BashoState;
    const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured);

    const runs: ScenarioRun[] = [];
    for (const [ei, wi, day, label] of [
      [0, 5, 5, "b-day5"],
      [15, 25, 12, "b-day12"],
      [35, 45, 15, "b-senshuraku"],
    ] as Array<[number, number, number, string]>) {
      const east = roster[ei % roster.length];
      const west = roster[wi % roster.length];
      if (!east || !west || east.id === west.id) continue;
      runs.push(probeScenario(world, basho, east, west, day, label));
    }

    for (const run of runs) {
      expect(run.lineCount).toBeGreaterThan(0);
    }
    const allViolations = runs.flatMap((r) => r.violations.map((v) => `${r.label}: ${v}`));
    expect(
      allViolations,
      `seed-beta violations:\n${allViolations.join("\n")}`
    ).toEqual([]);
  });

  it("crafted edge-case matrix — rare branches over dense fixture entities", () => {
    /**
     * Rare branches key off result fields and entity state that random
     * in-vivo bouts almost never produce (mono-ii, playoff, draw, timeout,
     * kinboshi, in-bout injury, hair-down). Dense entities fire the
     * relational beats (siblings, mentors, history scans, h2h streaks).
     */
    const mentor = createRikishiFixture("r-mentor", { shikona: "Mentorzan", division: "makuuchi" });
    const sibling = createRikishiFixture("r-sibling", { shikona: "Siblingmaru", division: "makuuchi" });
    const prevOpponent = createRikishiFixture("r-prevopp", { shikona: "Prevoshi", division: "makuuchi", rank: "maegashira" });

    const eastBase = {
      shikona: "Eastho",
      division: "makuuchi" as const,
      rank: "maegashira",
      mentorId: "r-mentor",
      siblingIds: ["r-sibling"],
      practicePartners: ["r-prevopp"],
      currentBashoWins: 7,
      currentBashoLosses: 6,
      careerWins: 220,
      careerLosses: 180,
      history: [
        { bashoId: "b-prev", day: 9, division: "makuuchi", opponentId: "r-prevopp", win: true, kimarite: "yorikiri", draw: false },
      ],
      h2h: { "r-west": { wins: 4, losses: 3, streak: 2 } },
      careerHighlights: [{ type: "kinboshi", year: 2024 }],
      personalityTraits: ["proud", "fiery"],
    };
    const westBase = {
      shikona: "Westzan",
      division: "makuuchi" as const,
      rank: "yokozuna",
      currentBashoWins: 12,
      currentBashoLosses: 1,
      careerWins: 500,
      careerLosses: 150,
    };

    function denseWorld(east: Rikishi, west: Rikishi): WorldState {
      const standingsEntries: Array<[string, { wins: number; losses: number }]> = [
        [east.id, { wins: 7, losses: 6 }],
        [west.id, { wins: 12, losses: 1 }],
        ["r-mentor", { wins: 8, losses: 5 }],
        ["r-sibling", { wins: 9, losses: 4 }],
        ["r-prevopp", { wins: 6, losses: 7 }],
      ];
      return createWorldFixture({
        rikishi: new Map([
          [east.id, east],
          [west.id, west],
          ["r-mentor", mentor],
          ["r-sibling", sibling],
          ["r-prevopp", prevOpponent],
        ]),
        competition: {
          basho: {
            bashoName: "hatsu",
            day: 8,
            standings: new Map(standingsEntries as never),
            boutMetrics: {
              [east.id]: { kimariteUsed: { yorikiri: 4 }, sanyakuWinStreak: 0 },
              [west.id]: { kimariteUsed: { uwatenage: 6 } },
            },
          },
        } as never,
      });
    }

    const resultMatrix: Array<{ label: string; overrides: Partial<BoutResult>; east?: Record<string, unknown>; day?: number }> = [
      { label: "monoii", overrides: { monoii: true } },
      { label: "playoff", overrides: { isPlayoff: true } },
      { label: "kinboshi-upset", overrides: { isKinboshi: true, upset: true } },
      { label: "draw", overrides: { isDraw: true, winner: undefined as never, winnerRikishiId: undefined as never } },
      { label: "timeout", overrides: { isTimeout: true, duration: 240 } },
      { label: "injury-in-bout", overrides: { inBoutInjury: { rikishiId: "r-west", area: "knee", severity: "major" } as never } },
      { label: "hairdown", overrides: { hairDown: true } },
      { label: "foul-review", overrides: { foulReview: { type: "kinjite", outcome: "hansoku" } as never } },
      { label: "yusho-race-day15", overrides: { isYushoRace: true }, day: 15 },
      { label: "career-high-east", overrides: {}, east: { rank: "komusubi", sanyakuPromotionThisBasho: true } },
    ];

    const allViolations: string[] = [];
    let totalLines = 0;
    for (const scenario of resultMatrix) {
      const east = createRikishiFixture("r-east", { ...eastBase, ...(scenario.east ?? {}) } as never);
      const west = createRikishiFixture("r-west", westBase as never);
      const world = denseWorld(east, west);
      const result: BoutResult = {
        boutId: `crafted-${scenario.label}`,
        winner: "east",
        winnerRikishiId: "r-east",
        loserRikishiId: "r-west",
        kimarite: "yorikiri",
        kimariteName: "Yorikiri",
        stance: "migi-yotsu",
        tachiaiWinner: "east",
        duration: 8.5,
        upset: false,
        isKinboshi: false,
        log: [
          { phase: "tachiai", data: { tick: 0, tachiaiWinner: "east", margin: 10 } },
          { phase: "engagement", data: { tick: 1, family: "belt", attackerSide: "east", torqueAdvantage: 15 } },
          { phase: "finish", data: {} },
        ],
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        ...scenario.overrides,
      } as BoutResult;

      const reads: ReadSet = new Map();
      const pEast = wrapReadLogger(east, "east", reads);
      const pWest = wrapReadLogger(west, "west", reads);
      const pWorld = wrapReadLogger(world, "world", reads);
      const rerun: BoutResult = { ...result, pbpLines: undefined };
      generateBoutNarrative(rerun, pEast, pWest, "hatsu", scenario.day ?? 8, `crafted-${scenario.label}-pbp`, pWorld);
      totalLines += rerun.pbpLines?.length ?? 0;
      for (const v of collectViolations(reads, SCHEMA_PREFIXES)) {
        allViolations.push(`${scenario.label}: ${v}`);
      }
    }

    expect(totalLines, "crafted matrix generated no narrative — probe vacuous").toBeGreaterThan(20);
    expect(
      allViolations,
      `crafted-matrix violations:\n${allViolations.join("\n")}`
    ).toEqual([]);
  });
});
