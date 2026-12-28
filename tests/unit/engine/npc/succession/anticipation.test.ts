/**
 * L5 red-test gate — succession anticipation intents + C1b legacy completion.
 *
 * Red-gate contract: succession-imminent fixture produces elder-stock /
 * heir-development intents when affordable; legacy modifier consumers
 * measurably bias successor early planning (staff inertia intent weighting
 * exact formula); personal grudges/mood do NOT transfer at succession while
 * institutional memory does (exact partition test).
 *
 * C1b.5 completion: staffLoyaltyInertia = predecessor.yearsInCharge / 15 and
 * culturalMomentum = 0.8 (champion reigns) / 0.4 (otherwise) are WRITTEN at
 * succession — the consumption path through policyProfile.legacyInfluence
 * already exists and activates.
 */
import { describe, expect, it } from "vitest";
import {
  createHeyaFixture,
  createOyakataFixture,
  createRikishiFixture,
  createWorldFixture,
} from "../../../../helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
// RED — does not exist yet.
import {
  evaluateSuccessionAnticipation,
  buildSuccessionLegacyModifier,
} from "@/engine/npc/succession/anticipation";

function worldWithAgingMaster(opts: {
  age: number;
  yearsInCharge: number;
  funds?: number;
  heirCandidate?: boolean;
  hasElderStock?: boolean;
}): WorldState {
  const oya = createOyakataFixture("oya_A", {
    age: opts.age,
    yearsInCharge: opts.yearsInCharge,
  });
  const heya = createHeyaFixture("heya_A", {
    oyakataId: "oya_A",
    funds: opts.funds ?? 30_000_000,
    rikishiIds: [],
  } as never);
  const world = createWorldFixture({
    year: 2030,
    week: 10,
    heyas: new Map([["heya_A", heya]]),
    oyakata: new Map([["oya_A", oya]]),
  });
  if (opts.hasElderStock) {
    // The canonical ownership record: the myoseki market, keyed by the
    // oyakata's id — never a heya-side field.
    world.economy.myosekiMarket = {
      stocks: {
        "kabu-1": {
          id: "kabu-1",
          name: "Kabu One",
          prestigeTier: "modest",
          ownerId: "oya_A",
          holderId: "oya_A",
          status: "active",
        },
      },
      history: [],
    } as never;
  }
  if (opts.heirCandidate) {
    const heir = createRikishiFixture("heir_1", {
      heyaId: "heya_A",
      rank: "maegashira",
      division: "makuuchi",
      careerBashoCount: 20,
    });
    world.rikishi.set("heir_1", heir);
    heya.rikishiIds?.push("heir_1");
  }
  return world;
}

describe("succession imminence detection", () => {
  it("age 64+ reads as succession-imminent; age 55 does not", () => {
    const imminent = evaluateSuccessionAnticipation(
      worldWithAgingMaster({ age: 64, yearsInCharge: 20 }),
      "heya_A"
    );
    expect(imminent.successionImminent).toBe(true);
    const calm = evaluateSuccessionAnticipation(
      worldWithAgingMaster({ age: 55, yearsInCharge: 10 }),
      "heya_A"
    );
    expect(calm.successionImminent).toBe(false);
  });
});

describe("anticipation intents", () => {
  it("succession-imminent + affordable + no elder stock → elder-stock intent produced", () => {
    const world = worldWithAgingMaster({
      age: 64,
      yearsInCharge: 20,
      funds: 30_000_000,
      heirCandidate: true,
      hasElderStock: false,
    });
    const result = evaluateSuccessionAnticipation(world, "heya_A");
    expect(result.secureElderStock).toBe(true);
  });

  it("succession-imminent + elder stock already held → no redundant elder-stock intent", () => {
    const world = worldWithAgingMaster({
      age: 64,
      yearsInCharge: 20,
      funds: 30_000_000,
      heirCandidate: true,
      hasElderStock: true,
    });
    const result = evaluateSuccessionAnticipation(world, "heya_A");
    expect(result.secureElderStock).toBe(false);
  });

  it("succession-imminent + eligible heir in-roster → heir-development intent produced", () => {
    const world = worldWithAgingMaster({
      age: 64,
      yearsInCharge: 20,
      funds: 30_000_000,
      heirCandidate: true,
    });
    const result = evaluateSuccessionAnticipation(world, "heya_A");
    expect(result.developHeir).toBe(true);
    expect(result.heirRikishiId).toBe("heir_1");
  });

  it("not-imminent stables produce NO anticipation intents regardless of wealth", () => {
    const world = worldWithAgingMaster({
      age: 55,
      yearsInCharge: 10,
      funds: 100_000_000,
      heirCandidate: true,
    });
    const result = evaluateSuccessionAnticipation(world, "heya_A");
    expect(result.secureElderStock).toBe(false);
    expect(result.developHeir).toBe(false);
  });

  it("unaffordable stables suppress the elder-stock intent but keep heir development", () => {
    const world = worldWithAgingMaster({
      age: 64,
      yearsInCharge: 20,
      funds: 1_000_000, // cannot afford elder stock at any price
      heirCandidate: true,
    });
    const result = evaluateSuccessionAnticipation(world, "heya_A");
    expect(result.secureElderStock).toBe(false);
    expect(result.developHeir).toBe(true);
  });
});

describe("C1b.5 legacy modifier — exact write arithmetic", () => {
  it("staffLoyaltyInertia = min(1, predecessor yearsInCharge / 15) exactly", () => {
    const mod = buildSuccessionLegacyModifier({
      predecessorYearsInCharge: 12,
      tenureChampionships: 0,
      predecessorPlanFamily: undefined,
    });
    expect(mod.staffLoyaltyInertia).toBeCloseTo(12 / 15, 6);
    // Canon §16.4 exact: clamped at 1 — long reigns never exceed unit inertia.
    const long_reign = buildSuccessionLegacyModifier({
      predecessorYearsInCharge: 24,
      tenureChampionships: 0,
      predecessorPlanFamily: undefined,
    });
    expect(long_reign.staffLoyaltyInertia).toBe(1);
  });

  it("culturalMomentum = 0.8 at exactly 3+ championships, 0.4 below — the boundary pinned", () => {
    const champion = buildSuccessionLegacyModifier({
      predecessorYearsInCharge: 10,
      tenureChampionships: 3,
      predecessorPlanFamily: undefined,
    });
    expect(champion.culturalMomentum).toBe(0.8);
    // Two championships is NOT a champion reign — canon §16.4 exact boundary.
    const almostChampion = buildSuccessionLegacyModifier({
      predecessorYearsInCharge: 10,
      tenureChampionships: 2,
      predecessorPlanFamily: undefined,
    });
    expect(almostChampion.culturalMomentum).toBe(0.4);
    const plain = buildSuccessionLegacyModifier({
      predecessorYearsInCharge: 10,
      tenureChampionships: 0,
      predecessorPlanFamily: undefined,
    });
    expect(plain.culturalMomentum).toBe(0.4);
  });

  it("the legacy modifier carries the decay clock field consumers read", () => {
    const mod = buildSuccessionLegacyModifier({
      predecessorYearsInCharge: 15,
      tenureChampionships: 0,
      predecessorPlanFamily: "rebuilding",
    });
    // bashoRemaining drives the legacyInfluence decay in policyProfile —
    // consumers read momentum × bashoRemaining/3.
    expect(mod.bashoRemaining).toBe(3);
    expect(mod.planFamilyBias).toBe("rebuilding");
  });
});

describe("C1b.5 consumers — measurable bias on successor early planning", () => {
  it("staff-continuity shield: inertia × bashoRemaining/3 ≥ 0.5 suppresses austerity staff release", async () => {
    const { spawnPersonnelAgent } = await import("@/engine/npc/agents/PersonnelAgent");
    const { createStaff } = await import("../../../../helpers/utils/factoryCore");
    const world = createWorldFixture({ year: 2030, week: 10 });
    // A fresh 15-year predecessor legacy: inertia 1.0, 3 basho remaining —
    // shield factor 1.0 ≥ 0.5: staff release suppressed despite desperation.
    const heya = createHeyaFixture("heya_A", {
      funds: 1,
      staffIds: ["st-1", "st-2"],
      legacyModifier: {
        staffLoyaltyInertia: 1,
        culturalMomentum: 0.4,
        bashoRemaining: 3,
      },
    } as never);
    const oya = createOyakataFixture("oya_A", { heyaId: "heya_A" });
    world.heyas.set("heya_A", heya);
    world.oyakata.set("oya_A", oya);
    world.staff.set(
      "st-1",
      createStaff("st-1", { heyaId: "heya_A", role: "scout" } as never)
    );
    world.staff.set(
      "st-2",
      createStaff("st-2", { heyaId: "heya_A", role: "scout" } as never)
    );

    const ctx = {
      world,
      heya,
      oyakata: oya,
      exactRunwayBand: "desperate",
    } as never;
    const shielded = spawnPersonnelAgent(ctx);
    expect(shielded.fireStaffId).toBeUndefined();

    // One basho short of shield strength: 1.0 × 1/3 = 0.33 < 0.5 — release fires.
    heya.legacyModifier = { staffLoyaltyInertia: 1, culturalMomentum: 0.4, bashoRemaining: 1 };
    const unshielded = spawnPersonnelAgent(ctx);
    expect(unshielded.fireStaffId).toBeDefined();
  });

  it("drift resistance ladder: fresh champion culture holds entirely; plain reign snaps focus only", async () => {
    const { TrainingPhilosophyService } = await import("@/engine/legacy/TrainingPhilosophyService");
    const successor = createOyakataFixture("oya_new", { archetype: "scientist" });
    const current = {
      focusBias: "power",
      intensityBias: "grueling",
      recruitmentBias: "domestic",
    } as never;

    // Fresh champion legacy: r = 0.8 × 3/3 = 0.8 ≥ 2/3 — no snap at all.
    const held = TrainingPhilosophyService.evolveForSuccessor(current, successor, {
      culturalMomentum: 0.8,
      bashoRemaining: 3,
    });
    expect(held.targetFocusBias).toBeUndefined();

    // Plain reign fresh legacy: r = 0.4 × 3/3 = 0.4 ≥ 1/3 — focus snaps,
    // deep intensity habit holds at the inherited culture.
    const partial = TrainingPhilosophyService.evolveForSuccessor(current, successor, {
      culturalMomentum: 0.4,
      bashoRemaining: 3,
    });
    expect(partial.targetFocusBias).toBe("technique"); // scientist shift
    expect(partial.targetIntensityBias).toBe("grueling"); // held — NOT scientist's "scientific"

    // No legacy: full snap, as pre-L5.
    const full = TrainingPhilosophyService.evolveForSuccessor(current, successor);
    expect(full.targetIntensityBias).toBe("scientific");
  });
});

describe("succession memory partition — exact boundary (end-to-end)", () => {
  /**
   * The partition contract through the real execution path: institutional
   * residue (legacyModifier with staff-inertia + cultural momentum, plan
   * family bias) crosses succession; personal cognition (grudges, mood,
   * observations) does not — the successor starts with fresh personal memory
   * and baseline mood.
   */
  it("institutional memory transfers; personal grudges/mood/observations do not", async () => {
    const { resolveImpacts } = await import("@/engine/core/ImpactResolver");
    const { triggerSuccession } = await import("@/engine/legacy/successionExecution");
    const { createPersonIdentity } = await import("@/engine/generation/PersonIdentityService");

    const person = createPersonIdentity({ id: "p-heir", seed: "succession", birthYear: 1990 });
    const successor = createRikishiFixture("r-heir", {
      heyaId: "heya_A",
      rank: "ozeki",
      division: "makuuchi",
      birthYear: 1990,
      personId: "p-heir",
    });
    const oldOyakata = createOyakataFixture("oya_A", {
      heyaId: "heya_A",
      age: 66,
      yearsInCharge: 24,
    });
    // Personal cognition on the predecessor: furious mood, memory with
    // observations — NONE of this may cross.
    oldOyakata.mood = "furious";
    oldOyakata.memory = {
      observations: [
        { week: 100, text: "heya_B humiliated us on senshuraku", kind: "rivalry" },
      ],
      coreDirectives: [],
      lastConsolidationTick: 100,
      activePlan: { planId: "rebuilding", startedWeek: 90 },
    } as never;

    const heya = createHeyaFixture("heya_A", {
      oyakataId: "oya_A",
      rikishiIds: ["r-heir"],
    });
    const world = createWorldFixture({
      seed: "succession-partition",
      year: 2030,
      heyas: new Map([["heya_A", heya]]),
      oyakata: new Map([["oya_A", oldOyakata]]),
      rikishi: new Map([["r-heir", successor]]),
      activeRikishiIds: new Set(["r-heir"]),
      personIdentities: new Map([["p-heir", person]]),
      economy: { myosekiMarket: { stocks: {}, history: [] } },
    });

    const next = resolveImpacts(world, [triggerSuccession(world, "heya_A", "r-heir")]);

    // Institutional side — the legacy modifier now carries C1b.5 writes.
    const legacy = next.heyas.get("heya_A")?.legacyModifier;
    expect(legacy).toBeTruthy();
    // 24-year reign → min(1, 24/15) = exactly 1.0 per canon §16.4.
    expect(legacy!.staffLoyaltyInertia).toBe(1);
    expect([0.4, 0.8]).toContain(legacy!.culturalMomentum);
    expect(legacy!.bashoRemaining).toBe(3);

    // Personal side — the successor oyakata never inherits mood or memory.
    const heir = [...next.oyakata.values()].find((o) => o.id !== "oya_A" && o.heyaId === "heya_A");
    expect(heir).toBeTruthy();
    expect(heir!.mood).not.toBe("furious");
    const mem = heir!.memory as { observations?: unknown[] } | undefined;
    expect(mem?.observations ?? []).toHaveLength(0);
  });
});
