/**
 * npcMissions.test.ts — L4A red-test gate: NPC scouting missions through the
 * canonical `sendScout` mechanics (plan-d4440296c7a233a4 §3 C9 + §4 L4A
 * item 1).
 *
 * Pins:
 *  - an NPC dispatches a mission when the C9 utility conditions are met
 *    (vacancy pressure + scout capacity + funds) — enqueued through the SAME
 *    canonical sendScout machinery the player uses, exact tier cost debited;
 *  - no dispatch when sanctioned / recruitment-frozen / insufficient reserve;
 *  - international missions only when foreignPursuit ≥ 0.5 policy OR the
 *    foreign slot is open with a live pipeline (heya.hadForeigner);
 *  - mission concurrency never exceeds the heya's scout-role staff count;
 *  - utility composition follows the C9 baselines exactly: +40 when
 *    projectedVacancies12mo > visible quality supply, +25 foreign-pursuit
 *    international term, +15 per uncovered pool with need, scaled by
 *    scoutingConfidence.
 */
import { describe, it, expect } from "vitest";
import {
  createWorldFixture,
  createHeyaFixture,
  createOyakataFixture,
  createCandidate,
  createTalentPoolFixture,
} from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { Staff } from "@/engine/types/staff";
import { type ScoutMissionEvaluation,
  evaluateScoutMissionDispatch,
  projectVacancies12mo,
  scoutingCoverageForPool,
  evaluateScoutHiringNeed,
} from "@/engine/npc/cognition/scoutMissionCognition";
import {
  SCOUT_UTILITY_VACANCY_SUPPLY_GAP,
  SCOUT_UTILITY_FOREIGN_PURSUIT,
  SCOUT_UTILITY_UNCOVERED_POOL,
} from "@/constants/engine/cognition";
import { SCOUT_TIERS } from "@/engine/recruitment/scoutMissions";

/** Narrowing helper — the evaluation union is nullable by design (negative
 *  means "no dispatch"); tests that pin the positive path use this instead of
 *  non-null assertions so a regression to null fails with a readable error. */
function mustEvaluation(e: ScoutMissionEvaluation | null): ScoutMissionEvaluation {
  if (!e) throw new Error("expected a positive mission evaluation, got null");
  return e;
}

const HEYA = "heya-s" as Id;

function makeScout(id: string, skill = 6): Staff {
  return {
    id: id as Id,
    heyaId: HEYA,
    name: `Scout ${id}`,
    role: "scout",
    skill,
    wageYen: 100_000,
    hiredWeek: 0,
    careerPhase: "active",
  } as unknown as Staff;
}

interface FixtureOpts {
  funds?: number;
  rosterCount?: number;
  targetSize?: number;
  scouts?: Staff[];
  complianceState?: "compliant" | "watch" | "investigation" | "sanctioned";
  recruitmentFreezeWeeks?: number;
  hadForeigner?: boolean;
  visibleQualityCount?: number;
  activeMissionScoutIds?: string[];
  agingCount?: number;
}

function fixtureWorld(opts: FixtureOpts = {}): {
  world: WorldState;
  heya: ReturnType<typeof createHeyaFixture>;
  oyakata: ReturnType<typeof createOyakataFixture>;
} {
  const rosterCount = opts.rosterCount ?? 8;
  const world = createWorldFixture({ week: 10, year: 2030 });
  const rikishiIds = Array.from({ length: rosterCount }, (_, i) => `r-${i}`);
  const heya = createHeyaFixture(HEYA, {
    rikishiIds,
    funds: opts.funds ?? 20_000_000,
    oyakataId: "o-s",
    reputation: 55,
    hadForeigner: opts.hadForeigner ?? false,
    rosterTarget: opts.targetSize ?? 18,
    welfareState: {
      complianceState: opts.complianceState ?? "compliant",
      sanctions: { recruitmentFreezeWeeks: opts.recruitmentFreezeWeeks ?? 0 },
    },
  });
  world.heyas.set(HEYA, heya);
  const oyakata = createOyakataFixture("o-s", { heyaId: HEYA });
  world.oyakata.set("o-s", oyakata);

  for (const s of opts.scouts ?? [makeScout("st-1")]) {
    world.staff.set(s.id, s);
  }

  // Visible quality supply in the high_school pool.
  world.recruitment.talentPool = createTalentPoolFixture();
  const qualityCount = opts.visibleQualityCount ?? 0;
  for (let i = 0; i < qualityCount; i++) {
    const c = createCandidate(`cand-${i}` as Id, { talentSeed: 80 });
    world.recruitment.talentPool.candidates[c.candidateId] = c;
    world.recruitment.talentPool.pools.high_school.candidatesVisible.push(c.candidateId);
  }
  for (let i = 0; i < qualityCount; i++) {
    const c = createCandidate(`ucand-${i}` as Id, { talentSeed: 80, poolType: "university" });
    world.recruitment.talentPool.candidates[c.candidateId] = c;
    world.recruitment.talentPool.pools.university.candidatesVisible.push(c.candidateId);
  }

  // Missions already in flight for concurrency tests.
  if (opts.activeMissionScoutIds?.length) {
    world.recruitment.activeScoutMissions = opts.activeMissionScoutIds.map((sid, i) => ({
      id: `m-${i}` as Id,
      heyaId: HEYA,
      scoutStaffId: sid as Id,
      tier: "local" as const,
      startedWeek: 9,
      returnsWeek: 11,
      costYen: 60_000,
    }));
  }

  return { world, heya, oyakata };
}

describe("evaluateScoutMissionDispatch — C9 utility composition", () => {
  it("dispatches when vacancy pressure exceeds visible quality supply (+40 baseline)", () => {
    // 8 roster vs 18 target → 10 current vacancies; zero visible quality
    // supply → projectedVacancies12mo (10) > quality supply (0) → +40 term.
    const { world, heya, oyakata } = fixtureWorld({ visibleQualityCount: 0 });
    const evaluation = evaluateScoutMissionDispatch({
      world,
      heya,
      oyakata,
      foreignPursuit: 0,
      discretionaryCapacityYen: 10_000_000,
    });
    expect(evaluation).not.toBeNull();
    expect(["local", "national"]).toContain(mustEvaluation(evaluation).tier);
    // Confidence scaling: utility = base × (0.5 + 0.5 × confidence). With a
    // skill-6 scout (evaluation 5 → confidence 0.5), factor is 0.75. Base
    // composes +40 (vacancy gap) + 15 (the tier's pool is uncovered with
    // need — every pool is empty in this fixture) = 55 → scaled 41.25.
    const expectedBase = SCOUT_UTILITY_VACANCY_SUPPLY_GAP + SCOUT_UTILITY_UNCOVERED_POOL;
    expect(mustEvaluation(evaluation).utility).toBeCloseTo(expectedBase * 0.75, 1);
  });

  it("no dispatch when visible quality supply covers the vacancy projection", () => {
    // 17 roster vs 18 target → 1 vacancy; 4 quality-visible candidates →
    // supply covers demand → the +40 term dies, no uncovered-pool need.
    const { world, heya, oyakata } = fixtureWorld({
      rosterCount: 17,
      visibleQualityCount: 4,
    });
    const evaluation = evaluateScoutMissionDispatch({
      world,
      heya,
      oyakata,
      foreignPursuit: 0,
      discretionaryCapacityYen: 10_000_000,
    });
    expect(evaluation).toBeNull();
  });

  it("international requires foreignPursuit ≥ 0.5 policy OR open slot with pipeline", () => {
    // Slot open, pipeline live, but foreignPursuit 0.3 → the pipeline gate
    // passes even below the policy threshold.
    const pipe = fixtureWorld({ hadForeigner: true, visibleQualityCount: 0 });
    const viaPipeline = evaluateScoutMissionDispatch({
      world: pipe.world,
      heya: pipe.heya,
      oyakata: pipe.oyakata,
      foreignPursuit: 0.3,
      discretionaryCapacityYen: 10_000_000,
    });
    expect(viaPipeline).not.toBeNull();
    expect(mustEvaluation(viaPipeline).tier).toBe("international");

    // No pipeline, foreignPursuit 0.3 → international is illegal; the
    // evaluation falls back to a domestic tier even though foreign supply
    // is uncovered.
    const noPipe = fixtureWorld({ hadForeigner: false, visibleQualityCount: 0 });
    const domestic = evaluateScoutMissionDispatch({
      world: noPipe.world,
      heya: noPipe.heya,
      oyakata: noPipe.oyakata,
      foreignPursuit: 0.3,
      discretionaryCapacityYen: 10_000_000,
    });
    expect(domestic).not.toBeNull();
    expect(mustEvaluation(domestic).tier).not.toBe("international");
  });

  it("foreign pursuit ≥ 0.5 with open slot adds the +25 international term", () => {
    const { world, heya, oyakata } = fixtureWorld({ visibleQualityCount: 0 });
    const evaluation = evaluateScoutMissionDispatch({
      world,
      heya,
      oyakata,
      foreignPursuit: 0.6,
      discretionaryCapacityYen: 10_000_000,
    });
    expect(evaluation).not.toBeNull();
    expect(mustEvaluation(evaluation).tier).toBe("international");
    // Base = 40 (vacancy gap) + 25 (pursuit) + 15 (foreign pool uncovered
    // with need) = 80; confidence factor 0.75 → 60.
    const expectedBase =
      SCOUT_UTILITY_VACANCY_SUPPLY_GAP + SCOUT_UTILITY_FOREIGN_PURSUIT + SCOUT_UTILITY_UNCOVERED_POOL;
    expect(mustEvaluation(evaluation).utility).toBeCloseTo(expectedBase * 0.75, 1);
  });
});

describe("evaluateScoutMissionDispatch — dispatch gates", () => {
  const base = { foreignPursuit: 0, discretionaryCapacityYen: 10_000_000 };

  it("no dispatch when sanctioned", () => {
    const { world, heya, oyakata } = fixtureWorld({ complianceState: "sanctioned" });
    expect(evaluateScoutMissionDispatch({ world, heya, oyakata, ...base })).toBeNull();
  });

  it("no dispatch when recruitment-frozen", () => {
    const { world, heya, oyakata } = fixtureWorld({ recruitmentFreezeWeeks: 3 });
    expect(evaluateScoutMissionDispatch({ world, heya, oyakata, ...base })).toBeNull();
  });

  it("no dispatch when the mission cost exceeds discretionary capacity", () => {
    const { world, heya, oyakata } = fixtureWorld();
    expect(
      evaluateScoutMissionDispatch({
        world,
        heya,
        oyakata,
        foreignPursuit: 0,
        discretionaryCapacityYen: SCOUT_TIERS.local.costYen - 1,
      })
    ).toBeNull();
  });

  it("no dispatch without scout-role staff", () => {
    const { world, heya, oyakata } = fixtureWorld({ scouts: [] });
    expect(evaluateScoutMissionDispatch({ world, heya, oyakata, ...base })).toBeNull();
  });

  it("concurrency never exceeds scout-role staff count — all scouts deployed → no dispatch", () => {
    const { world, heya, oyakata } = fixtureWorld({
      scouts: [makeScout("st-1")],
      activeMissionScoutIds: ["st-1"],
    });
    expect(evaluateScoutMissionDispatch({ world, heya, oyakata, ...base })).toBeNull();
  });

  it("a second free scout keeps dispatch legal while the first is deployed", () => {
    const { world, heya, oyakata } = fixtureWorld({
      scouts: [makeScout("st-1"), makeScout("st-2", 8)],
      activeMissionScoutIds: ["st-1"],
    });
    const evaluation = evaluateScoutMissionDispatch({ world, heya, oyakata, ...base });
    expect(evaluation).not.toBeNull();
    // The FREE scout is the one dispatched — never the deployed one.
    expect(mustEvaluation(evaluation).scoutStaffId).toBe("st-2");
  });
});

describe("projectVacancies12mo / coverage bands", () => {
  it("projected vacancies = current target shortfall + aging-window retirements", () => {
    const { world, heya } = fixtureWorld({ rosterCount: 15, targetSize: 18 });
    // 3 shortfall, no aging rikishi in the fixture → exactly 3.
    expect(projectVacancies12mo(world, heya)).toBe(3);
  });

  it("coverage band: empty visible pool is uncovered, deep pool is covered", () => {
    const empty = fixtureWorld({ visibleQualityCount: 0 });
    expect(scoutingCoverageForPool(empty.world, HEYA, "high_school").band).toBe("uncovered");
    const deep = fixtureWorld({ visibleQualityCount: 4 });
    expect(scoutingCoverageForPool(deep.world, HEYA, "high_school").band).toBe("covered");
  });
});

describe("canonical execution — sendScout mechanics", () => {
  it("a dispatched NPC mission lands in activeScoutMissions with exact tier cost debited", async () => {
    const { world, heya, oyakata } = fixtureWorld({ funds: 20_000_000 });
    const evaluation = evaluateScoutMissionDispatch({
      world,
      heya,
      oyakata,
      foreignPursuit: 0,
      discretionaryCapacityYen: 10_000_000,
    });
    expect(evaluation).not.toBeNull();

    const { sendScout } = await import("@/engine/recruitment/scoutMissions");
    const impact = sendScout(world, HEYA, mustEvaluation(evaluation).scoutStaffId, mustEvaluation(evaluation).tier);
    const resolved = resolveImpacts(world, [impact]);
    const tierCost = SCOUT_TIERS[mustEvaluation(evaluation).tier].costYen;
    expect(resolved.heyas.get(HEYA)!.funds).toBe(20_000_000 - tierCost);
    expect(resolved.recruitment.activeScoutMissions).toHaveLength(1);
    expect(resolved.recruitment.activeScoutMissions![0].heyaId).toBe(HEYA);
    expect(resolved.recruitment.activeScoutMissions![0].tier).toBe(mustEvaluation(evaluation).tier);
  });
});

describe("evaluateScoutHiringNeed — the prerequisite investment channel", () => {
  const HIRE_COST = 500_000;

  function hireInput(world: WorldState, heya: ReturnType<typeof createHeyaFixture>, oyakata: ReturnType<typeof createOyakataFixture>, capacity = 5_000_000) {
    return {
      world,
      heya,
      oyakata,
      discretionaryCapacityYen: capacity,
      hireCostYen: HIRE_COST,
      rosterTargetOverride: 18,
    };
  }

  it("fires when no scout is employed and vacancy pressure exists", () => {
    // Roster 8 vs target 18 → shortfall 10, zero visible supply → genuine need.
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], rosterCount: 8, visibleQualityCount: 0 });
    const result = evaluateScoutHiringNeed(hireInput(world, heya, oyakata));
    expect(result.shouldHire).toBe(true);
    expect(result.rationale.length).toBeGreaterThan(0);
  });

  it("does not fire when an active scout is already employed", () => {
    const { world, heya, oyakata } = fixtureWorld({ scouts: [makeScout("st-1")], rosterCount: 8 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata)).shouldHire).toBe(false);
  });

  it("a retired scout does not count as employed — replacement hiring fires", () => {
    const retired = { ...makeScout("st-old"), careerPhase: "retired" } as unknown as Staff;
    const { world, heya, oyakata } = fixtureWorld({ scouts: [retired], rosterCount: 8 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata)).shouldHire).toBe(true);
  });

  it("does not fire when sanctioned — the hire would be dead capital", () => {
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], complianceState: "sanctioned" });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata)).shouldHire).toBe(false);
  });

  it("does not fire under a recruitment freeze", () => {
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], recruitmentFreezeWeeks: 4 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata)).shouldHire).toBe(false);
  });

  it("does not fire when the hire cost exceeds discretionary capacity", () => {
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], rosterCount: 8 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata, HIRE_COST - 1)).shouldHire).toBe(false);
  });

  it("does not fire when capacity covers the fee but not the wage horizon", () => {
    // 900k covers the 500k fee with room to spare — but not the ~880k wage
    // commitment (4 months × ~220k) on top. Hiring here is buying distress.
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], rosterCount: 8 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata, 900_000)).shouldHire).toBe(false);
    // …while 1.5M covers both — the hire is genuinely carryable.
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata, 1_500_000)).shouldHire).toBe(true);
  });

  it("does not fire without need — full roster and covered pools", () => {
    // Roster 18 = target, and quality supply visible everywhere → no gap,
    // no blind pools → no hiring need.
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], rosterCount: 18, targetSize: 18, visibleQualityCount: 6 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata)).shouldHire).toBe(false);
  });

  it("fires on blind pools even when the roster is at target", () => {
    // No vacancy gap (roster at target), but nothing visible anywhere —
    // the stable is blind and needs the pipeline manned for future intake.
    const { world, heya, oyakata } = fixtureWorld({ scouts: [], rosterCount: 18, targetSize: 18, visibleQualityCount: 0 });
    expect(evaluateScoutHiringNeed(hireInput(world, heya, oyakata)).shouldHire).toBe(true);
  });
});
