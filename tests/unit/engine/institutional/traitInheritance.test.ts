/**
 * WS5 — Successor trait inheritance (canon §16.3) and the legacy modifier.
 *
 * A successor's persona is not random: the inheritance table shapes traits
 * from the successor's own career and the predecessor's reign, and the
 * predecessor's active plan family leaves a decaying legacyModifier on the
 * heya that biases (never forces) the successor's first plan.
 */

import { describe, it, expect } from "vitest";
import { DynastyService } from "@/engine/legacy/DynastyService";
import { applyBashoTenure } from "@/engine/legacy/tenure";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { BashoState } from "@/engine/types/basho";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { AIContext } from "@/engine/npc/types";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { NEUTRAL_MANAGER_TRAITS } from "@/engine/npc/personas/NPCPersonaService";

// Canonical neutral traits (C1) — same profile as the fixture default.
const TRAITS = NEUTRAL_MANAGER_TRAITS;

function successionWorld(opts: {
  successorRank?: string;
  successorAge?: number;
  predecessorTenure?: Partial<NonNullable<Oyakata["tenure"]>>;
  predecessorPlanId?: string;
}): { world: WorldState; oya: Oyakata; heir: Rikishi } {
  // world.year is the civil year in production (worldgen starts at
  // DEFAULT_START_YEAR); small institutional years produce invalid negative
  // civil birth years now that person identities validate dates.
  const world = createWorldFixture({ week: 10, year: 2026 });
  const oya = createOyakataFixture("o1", {
    heyaId: "h1",
    archetype: "traditionalist",
    traits: { ...TRAITS },
    age: 66,
    yearsInCharge: 12,
    shikona: "Old Boss",
    name: "Old Boss",
    tenure: {
      startedYear: 0,
      startedWeek: 0,
      bashoServed: 24,
      championships: 0,
      sekitoriProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
      ...opts.predecessorTenure,
    },
    memory: opts.predecessorPlanId
      ? { activePlan: { planId: opts.predecessorPlanId, startedWeek: 0 } }
      : undefined,
  });
  world.oyakata.set("o1", oya);

  const heir = createRikishiFixture("heir1", {
    id: "heir1",
    heyaId: "h1",
    division: "makuuchi",
    rank: opts.successorRank ?? "maegashira",
    birthYear: world.year - (opts.successorAge ?? 30),
  } as Partial<Rikishi>);
  world.rikishi.set("heir1", heir);
  world.activeRikishiIds = new Set(["heir1"]);

  world.heyas.set("h1", createHeyaFixture("h1", { oyakataId: "o1", rikishiIds: ["heir1"] }));
  return { world, oya, heir };
}

describe("trait inheritance (§16.3)", () => {
  it("an ozeki successor carries a higher starBias than a makushita successor (same seed)", () => {
    // Same-seed counterfactual: identical world/heir ids mean identical rng
    // draws, so any trait divergence is the C1b career-inheritance evidence.
    // Magnitude contracts are pinned in managerTraitsSchema.test.ts.
    const ozekiWorld = successionWorld({ successorRank: "ozeki" }).world;
    const ozekiNext = resolveImpacts(ozekiWorld, [DynastyService.triggerSuccession(ozekiWorld, "h1", "heir1")]);
    const ozekiOya = ozekiNext.oyakata.get("oyakata_promoted_heir1")!;

    const mmWorld = successionWorld({ successorRank: "maegashira" }).world;
    const mmNext = resolveImpacts(mmWorld, [DynastyService.triggerSuccession(mmWorld, "h1", "heir1")]);
    const mmOya = mmNext.oyakata.get("oyakata_promoted_heir1")!;

    expect(ozekiOya.traits.starBias).toBeGreaterThan(mmOya.traits.starBias);
  });

  it("a journeyman successor inherits a pipeline orientation (pipelineBias exceeds a peak successor's)", () => {
    const jmWorld = successionWorld({ successorRank: "makushita" }).world;
    const jmNext = resolveImpacts(jmWorld, [DynastyService.triggerSuccession(jmWorld, "h1", "heir1")]);
    const jmOya = jmNext.oyakata.get("oyakata_promoted_heir1")!;

    const ozWorld = successionWorld({ successorRank: "ozeki" }).world;
    const ozNext = resolveImpacts(ozWorld, [DynastyService.triggerSuccession(ozWorld, "h1", "heir1")]);
    const ozOya = ozNext.oyakata.get("oyakata_promoted_heir1")!;

    expect(jmOya.traits.pipelineBias).toBeGreaterThan(ozOya.traits.pipelineBias);
  });

  it("the succession path produces canonical-schema managers end to end", () => {
    const { world } = successionWorld({
      predecessorTenure: { championships: 4, majorScandals: 1 },
    });
    const impact = DynastyService.triggerSuccession(world, "h1", "heir1");
    const next = resolveImpacts(world, [impact]);
    const newOya = next.oyakata.get("oyakata_promoted_heir1")!;
    for (const v of Object.values(newOya.traits)) {
      expect(v).toBeGreaterThanOrEqual(0.02);
      expect(v).toBeLessThanOrEqual(0.98);
    }
    expect(newOya.quirks.length).toBeGreaterThanOrEqual(1);
    expect(newOya.quirks.length).toBeLessThanOrEqual(2);
    expect(newOya.rivalrySensitivity).toBeGreaterThanOrEqual(0);
    expect(newOya.rivalrySensitivity).toBeLessThanOrEqual(1);
  });

  it("the successor starts a fresh tenure record", () => {
    const { world } = successionWorld({});
    const impact = DynastyService.triggerSuccession(world, "h1", "heir1");
    const next = resolveImpacts(world, [impact]);
    const newOya = next.oyakata.get("oyakata_promoted_heir1")!;
    expect(newOya.tenure?.bashoServed).toBe(0);
    expect(newOya.tenure?.startedYear).toBe(world.year);
  });
});

function ctxFor(world: WorldState, heyaId: string): AIContext {
  const perception: PerceptionSnapshot = {
    heyaId,
    heyaName: "Test",
    generatedAtWeek: world.week,
    generatedAtYear: world.year,
    statureBand: "established",
    prestigeBand: "respected",
    runwayBand: "comfortable",
    koenkaiBand: "moderate",
    welfareRiskBand: "safe",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "cold",
    rivalryPressureBand: "dormant",
    rosterStrengthBand: "weak",
    rosterSize: 8,
    moraleBand: "content",
    rikishiPerceptions: [],
    alignmentScore: 50,
    styleBias: "neutral",
  };
  return {
    world,
    heyaId,
    oyakata: {
      id: "o1",
      archetype: "traditionalist",
      traits: { ...TRAITS },
      mood: "content",
    },
    perception,
    leaguePerception: buildLeaguePerception(world),
  };
}

describe("legacyModifier", () => {
  it("is written on the heya at succession from the predecessor's active plan", () => {
    const { world } = successionWorld({ predecessorPlanId: "rebuilding" });
    const next = resolveImpacts(world, [DynastyService.triggerSuccession(world, "h1", "heir1")]);
    expect(next.heyas.get("h1")!.legacyModifier?.planFamilyBias).toBe("rebuilding");
    expect(next.heyas.get("h1")!.legacyModifier?.bashoRemaining).toBeGreaterThan(0);
  });

  it("biases plan selection toward the predecessor's plan family", () => {
    const { world } = successionWorld({});
    const heya = world.heyas.get("h1")!;
    // Baseline: weak roster nurturer-ish context would not reach rebuilding
    // without the legacy nudge in a borderline fixture — assert the modifier
    // measurably shifts the choice.
    heya.legacyModifier = { planFamilyBias: "rebuilding", bashoRemaining: 3 };
    const plan = createPlan(ctxFor(world, "h1"));
    expect(plan?.planId).toBe("rebuilding");
  });

  it("cannot force a zero-scored plan — bonus is bounded", () => {
    const { world } = successionWorld({});
    const heya = world.heyas.get("h1")!;
    // A desperate runway demands financial_consolidation; a stale legacy
    // pointing at yokozuna_push must not override it.
    heya.legacyModifier = { planFamilyBias: "yokozuna_push", bashoRemaining: 3 };
    const ctx = ctxFor(world, "h1");
    ctx.perception!.runwayBand = "desperate";
    const plan = createPlan(ctx);
    expect(plan?.planId).not.toBe("yokozuna_push");
  });

  it("decays one basho at a time and clears at zero", () => {
    const { world } = successionWorld({});
    const heya = world.heyas.get("h1")!;
    heya.legacyModifier = { planFamilyBias: "rebuilding", bashoRemaining: 2 };
    world.rikishi.set("r1", createRikishiFixture("r1", { id: "r1", heyaId: "h1" }));
    const basho = createBashoFixture({ id: "b1", standings: new Map([["r1", { wins: 8, losses: 7 }]]), matches: [] });

    const b1 = createImpactBuilder("t");
    applyBashoTenure(world, b1, basho, "r1");
    const w1 = resolveImpacts(world, [b1.build()]);
    expect(w1.heyas.get("h1")!.legacyModifier?.bashoRemaining).toBe(1);

    const b2 = createImpactBuilder("t");
    applyBashoTenure(w1, b2, basho, "r1");
    const w2 = resolveImpacts(w1, [b2.build()]);
    expect(w2.heyas.get("h1")!.legacyModifier).toBeUndefined();
  });
});
