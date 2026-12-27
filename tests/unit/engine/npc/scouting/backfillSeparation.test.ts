/**
 * backfillSeparation.test.ts — L4A red-test gate: organic/backfill
 * separation (plan-d4440296c7a233a4 §4 L4A item 2).
 *
 * THE INVERSION: today the weekly gap controller force-fills ANY population
 * deficit into ANY heya with headroom via `systemBackfill: true`, which
 * bypasses the organic `shouldBid` policies entirely — a stable that does
 * not want to recruit is force-fed recruits every single week. The C9/L4A
 * contract restricts system backfill to catastrophic demographic protection:
 *
 *   backfill fires ONLY when
 *     global population < 90% of computePopulationTarget, OR
 *     a heya drops below 6 roster (per-heya rescue path).
 *   Everything else is organic and honors shouldBid=false in ALL
 *   non-catastrophic states.
 *
 * Pins:
 *  - population at 95% of target → zero backfill signings over a simulated
 *    year even while a replacement gap exists;
 *  - population at 85% of target → backfill active;
 *  - heya at 5 roster → rescue path active regardless of global health;
 *  - organic signings respect shouldBid=false in every non-catastrophic
 *    state — the inversion is dead;
 *  - signing telemetry honestly splits sign_backfill / sign_organic.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  createWorldFixture,
  createHeyaFixture,
  createOyakataFixture,
  createRikishiFixture,
  createCandidate,
  createTalentPoolFixture,
} from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { phase01_week_recruitment } from "@/engine/tick/phases/phase01_week_recruitment";
import {
  computePopulationTarget,
  isPopulationCatastrophic,
} from "@/engine/generation/RecruitmentController";
import {
  fillVacanciesForNPCWithBidding,
  INTAKE_DIAG,
} from "@/engine/generation/TalentPoolNPCRecruitment";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";

const HEYA_A = "heya-a" as Id;
const HEYA_B = "heya-b" as Id;

/**
 * Two NPC heyas, rosterTarget 10 each → population target 20.
 * heya-a full at 10, heya-b at `bRoster` — active population 10 + bRoster.
 */
function fixtureWorld(bRoster: number): WorldState {
  const world = createWorldFixture({ week: 5, year: 2030, playerHeyaId: undefined });
  const aIds = Array.from({ length: 10 }, (_, i) => `ra-${i}`);
  const bIds = Array.from({ length: bRoster }, (_, i) => `rb-${i}`);
  world.heyas.set(
    HEYA_A,
    createHeyaFixture(HEYA_A, {
      rikishiIds: aIds,
      oyakataId: "o-a",
      rosterTarget: 10,
      funds: 30_000_000,
      reputation: 55,
    })
  );
  world.heyas.set(
    HEYA_B,
    createHeyaFixture(HEYA_B, {
      rikishiIds: bIds,
      oyakataId: "o-b",
      rosterTarget: 10,
      funds: 30_000_000,
      reputation: 55,
    })
  );
  world.oyakata.set("o-a", createOyakataFixture("o-a", { heyaId: HEYA_A }));
  world.oyakata.set("o-b", createOyakataFixture("o-b", { heyaId: HEYA_B }));
  for (const id of [...aIds, ...bIds]) {
    world.rikishi.set(id, createRikishiFixture(id, { id, heyaId: id.startsWith("ra") ? HEYA_A : HEYA_B }));
  }
  world.activeRikishiIds = new Set([...aIds, ...bIds]);

  // A stocked visible pool — signings are always POSSIBLE; only the policy
  // architecture decides whether they happen.
  world.recruitment.talentPool = createTalentPoolFixture();
  for (let i = 0; i < 12; i++) {
    const c = createCandidate(`cand-${i}` as Id, { talentSeed: 55, birthYear: 2013 });
    world.recruitment.talentPool.candidates[c.candidateId] = c;
    world.recruitment.talentPool.pools.high_school.candidatesVisible.push(c.candidateId);
  }
  return world;
}

function runWeeklyPhase(world: WorldState): WorldState {
  const impact = phase01_week_recruitment(world);
  return resolveImpacts(world, [impact]);
}

function diagDelta(before: Record<string, number>): Record<string, number> {
  const delta: Record<string, number> = {};
  for (const [k, v] of Object.entries(INTAKE_DIAG)) {
    delta[k] = v - (before[k] ?? 0);
  }
  return delta;
}

beforeEach(() => {
  // Zero rather than delete — the counter object is shared module state and
  // zeroed keys are semantically identical for delta reads.
  for (const k of Object.keys(INTAKE_DIAG)) INTAKE_DIAG[k] = 0;
});

describe("catastrophic-population gate", () => {
  it("95% of target is NOT catastrophic", () => {
    const world = fixtureWorld(9); // 19 active / 20 target = 0.95
    expect(computePopulationTarget(world)).toBe(20);
    expect(isPopulationCatastrophic(world)).toBe(false);
  });

  it("85% of target IS catastrophic", () => {
    const world = fixtureWorld(7); // 17 active / 20 target = 0.85
    expect(isPopulationCatastrophic(world)).toBe(true);
  });

  it("exactly 90% is NOT catastrophic — the trigger is strictly below", () => {
    const world = fixtureWorld(8); // 18/20 = 0.90 exactly
    expect(isPopulationCatastrophic(world)).toBe(false);
  });
});

describe("the inversion is dead — non-catastrophic states force nothing", () => {
  it("population at 95% → zero backfill signings over a simulated year despite a live gap", () => {
    let world = fixtureWorld(9); // gap = 1 every week; heya-b has headroom
    // ShouldBid TRUE everywhere — willingness is not the constraint here;
    // the point is the SYSTEM does not force-fill a healthy population.
    world.recruitment.npcBidPolicies = {
      [HEYA_A]: { shouldBid: true, maxBid: 5_000_000, bidStrategy: "moderate" },
      [HEYA_B]: { shouldBid: true, maxBid: 5_000_000, bidStrategy: "moderate" },
    };
    for (let week = 0; week < 52; week++) {
      world = runWeeklyPhase(world);
      world.week = (world.week ?? 5) + 1;
    }
    expect(INTAKE_DIAG["sign_backfill"] ?? 0).toBe(0);
    expect(world.heyas.get(HEYA_B)!.rikishiIds).toHaveLength(9);
  });

  it("organic signings respect shouldBid=false in ALL non-catastrophic states", () => {
    const world = fixtureWorld(7); // 85% — catastrophic globally…
    // …but pin the ORGANIC leg directly: a non-backfill fill must honor the
    // policy even when vacancies exist and the population is collapsing.
    // Organic willingness is heya-level: catastrophic backfill may force
    // bodies into beds, it may not fabricate a stable's own bid.
    world.recruitment.npcBidPolicies = {
      [HEYA_B]: { shouldBid: false, maxBid: 0, bidStrategy: "conservative" },
    };
    const organicImpact = fillVacanciesForNPCWithBidding(world, { [HEYA_B]: 2 });
    const before = Object.fromEntries(Object.entries(INTAKE_DIAG));
    resolveImpacts(world, [organicImpact]);
    const delta = diagDelta(before);
    expect(delta["sign_organic"] ?? 0).toBe(0);
    expect(delta["b_bid_domestic"] ?? 0).toBe(0);
  });

  it("weekly phase at 95% issues no system fill even with shouldBid=false — nothing to bypass", () => {
    let world = fixtureWorld(9);
    world.recruitment.npcBidPolicies = {
      [HEYA_A]: { shouldBid: false, maxBid: 0, bidStrategy: "conservative" },
      [HEYA_B]: { shouldBid: false, maxBid: 0, bidStrategy: "conservative" },
    };
    const before = Object.fromEntries(Object.entries(INTAKE_DIAG));
    world = runWeeklyPhase(world);
    const delta = diagDelta(before);
    expect(delta["sign_backfill"] ?? 0).toBe(0);
    expect(world.heyas.get(HEYA_B)!.rikishiIds).toHaveLength(9);
  });
});

describe("catastrophic backfill fires when it should", () => {
  it("population at 85% → the weekly controller backfills toward target", () => {
    let world = fixtureWorld(7); // 17/20 = 0.85 — catastrophic
    const before = Object.fromEntries(Object.entries(INTAKE_DIAG));
    world = runWeeklyPhase(world);
    const delta = diagDelta(before);
    expect(delta["sign_backfill"] ?? 0).toBeGreaterThan(0);
  });
});

describe("per-heya rescue floor — below 6 roster regardless of global health", () => {
  it("heya at 5 roster in a healthy league still receives rescue intake", () => {
    // Global population AT target (heya-a full, heya-b at 5 but target
    // counts slots not bodies — craft: a third full heya absorbs the
    // population so the ratio is healthy while heya-b starves).
    const world = fixtureWorld(10); // 20/20 = 1.0 — no gap at all
    // Shrink heya-b to 5 roster: remove 5 of its rikishi from roster+active.
    const heyaB = world.heyas.get(HEYA_B)!;
    const kept = (heyaB.rikishiIds ?? []).slice(0, 5);
    const dropped = (heyaB.rikishiIds ?? []).slice(5);
    world.heyas.set(HEYA_B, { ...heyaB, rikishiIds: kept });
    for (const id of dropped) world.activeRikishiIds.delete(id);
    // Rebalance: heya-a over-target roster keeps the league ratio healthy.
    const heyaA = world.heyas.get(HEYA_A)!;
    const extras = Array.from({ length: 5 }, (_, i) => `rx-${i}`);
    for (const id of extras) {
      world.rikishi.set(id, createRikishiFixture(id, { id, heyaId: HEYA_A }));
      world.activeRikishiIds.add(id);
    }
    world.heyas.set(HEYA_A, { ...heyaA, rikishiIds: [...(heyaA.rikishiIds ?? []), ...extras] });
    // Population: 15+5 = 20 active vs target 20 → ratio 1.0, zero gap.
    expect(isPopulationCatastrophic(world)).toBe(false);

    const before = Object.fromEntries(Object.entries(INTAKE_DIAG));
    const next = runWeeklyPhase(world);
    const delta = diagDelta(before);
    expect(delta["sign_backfill"] ?? 0).toBeGreaterThan(0);
    expect((next.heyas.get(HEYA_B)!.rikishiIds ?? []).length).toBeGreaterThan(5);
  });

  it("heya at exactly 6 roster does NOT trigger the rescue path", () => {
    const world = fixtureWorld(10);
    const heyaB = world.heyas.get(HEYA_B)!;
    const kept = (heyaB.rikishiIds ?? []).slice(0, 6);
    const dropped = (heyaB.rikishiIds ?? []).slice(6);
    world.heyas.set(HEYA_B, { ...heyaB, rikishiIds: kept });
    for (const id of dropped) world.activeRikishiIds.delete(id);
    // League: 10+6 = 16/20 = 0.8 — hmm, catastrophic. Rebalance via heya-a
    // as above so the ONLY possible trigger is the rescue floor.
    const heyaA = world.heyas.get(HEYA_A)!;
    const extras = Array.from({ length: 4 }, (_, i) => `rx-${i}`);
    for (const id of extras) {
      world.rikishi.set(id, createRikishiFixture(id, { id, heyaId: HEYA_A }));
      world.activeRikishiIds.add(id);
    }
    world.heyas.set(HEYA_A, { ...heyaA, rikishiIds: [...(heyaA.rikishiIds ?? []), ...extras] });
    // 14+6 = 20/20 → ratio 1.0.
    expect(isPopulationCatastrophic(world)).toBe(false);

    const before = Object.fromEntries(Object.entries(INTAKE_DIAG));
    runWeeklyPhase(world);
    const delta = diagDelta(before);
    expect(delta["sign_backfill"] ?? 0).toBe(0);
  });
});

describe("signing telemetry honesty", () => {
  it("system-backfill signings increment sign_backfill, organic signings increment sign_organic", () => {
    const world = fixtureWorld(7);
    // Organic fill (no systemBackfill flag) — willing heya.
    world.recruitment.npcBidPolicies = {
      [HEYA_B]: { shouldBid: true, maxBid: 5_000_000, bidStrategy: "moderate" },
    };
    const beforeOrganic = Object.fromEntries(Object.entries(INTAKE_DIAG));
    resolveImpacts(world, [fillVacanciesForNPCWithBidding(world, { [HEYA_B]: 2 })]);
    const afterOrganic = diagDelta(beforeOrganic);
    expect(afterOrganic["sign_organic"] ?? 0).toBeGreaterThan(0);
    expect(afterOrganic["sign_backfill"] ?? 0).toBe(0);

    const beforeBackfill = Object.fromEntries(Object.entries(INTAKE_DIAG));
    resolveImpacts(
      world,
      [fillVacanciesForNPCWithBidding(world, { [HEYA_B]: 1 }, { systemBackfill: true })]
    );
    const afterBackfill = diagDelta(beforeBackfill);
    expect(afterBackfill["sign_backfill"] ?? 0).toBeGreaterThan(0);
  });
});
