/**
 * D23 — sanction-exit trajectory archetypes (integration layer).
 *
 * The missing test layer identified in the slow-gate triage validation:
 * existing welfare tests are either circular (expectations derived from the
 * constants themselves) or mock the calculation layer outright. These tests
 * run the REAL pipeline composition — phase01_week_welfare + rikishi agency
 * + production request resolution — over multi-week horizons and pin the
 * DESIGN INTENT of the sanction system:
 *
 * - a sanctioned stable that honestly remediates (conservative training,
 *   high recovery, austerity-driven sacrifice) must reach the lift threshold
 *   within the documented real-world-months envelope — even carrying the
 *   denial/scandal scar tissue of the era that got it sanctioned;
 * - a stable that sustains negligence must NOT exit — the negative control;
 * - a healthy stable never drifts toward sanction;
 * - episodic injury misfortune is absorbable, not a ratchet.
 *
 * Attribution-probe context: pre-fix, trapped stables eat +5..+25/week of
 * external welfare pressure from the grievance-incident loop (denials
 * saturated at the per-rikishi request cooldown, grants near zero) — the
 * remediating archetype is RED against that engine.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { BardEngine } from "@/engine/bard/BardEngine";
import { phase01_week_welfare } from "@/engine/tick/phases/phase01_week_welfare";
import { phase01_week_rikishi_agency } from "@/engine/tick/phases/phase01_week_rikishi_agency";
import { resolveNPCRequest, applyRequestOutcome } from "@/engine/npc/agency/requests";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
  createOyakataFixture,
  makeMediaState,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Rikishi } from "@/engine/types/rikishi";
import type { HeyaTrainingState } from "@/engine/types/training";
import type { ComplianceState } from "@/engine/types/economy";

const HEYA_ID = "h-test";
const EXIT_ENVELOPE_WEEKS = 42;

interface ArchetypeOpts {
  complianceState: ComplianceState;
  welfareRisk: number;
  diet: "austerity" | "maintenance" | "premium";
  intensity: "conservative" | "balanced" | "intensive" | "punishing";
  recovery: "low" | "normal" | "high";
  facilityQuality: number;
  rosterFatigue: number;
  rosterStress: number;
  primedDeniedCount: number;
  injuredCount?: number;
  protectInjured?: boolean;
  scandalScore?: number;
  oyakataArchetype?: "tyrant" | "strict" | "nurturer";
  oyakataCompassion?: number;
}

function buildArchetypeWorld(opts: ArchetypeOpts): WorldState {
  const world = createWorldFixture({ cyclePhase: "interim", week: 1 });
  world.economy = { ...world.economy, mediaState: makeMediaState() };

  const rosterSize = 8;
  const rikishiIds: string[] = [];
  for (let i = 0; i < rosterSize; i++) {
    const id = `r${i}`;
    rikishiIds.push(id);
    const injured = (opts.injuredCount ?? 0) > i;
    const r = createRikishiFixture(id, {
      id,
      heyaId: HEYA_ID,
      fatigue: opts.rosterFatigue,
      motivation: 50,
      momentum: 50,
      injured,
      injuryStatus: injured
        ? {
            isInjured: true,
            type: "sprain",
            severity: "moderate",
            weeksRemaining: 6,
            location: "back",
            weeksToHeal: 6,
          }
        : undefined,
      behavior: { discipline: 50, mediaSavvy: 50, stress: opts.rosterStress },
      agency: {
        satisfaction: 30,
        restlessness: 80,
        loyaltyBand: "restless",
        deniedCount: opts.primedDeniedCount,
        grantedCount: 0,
      },
    });
    world.rikishi.set(id, r);
  }

  const oya = createOyakataFixture("o-test", {
    heyaId: HEYA_ID,
    archetype: opts.oyakataArchetype ?? "strict",
    traits: {
      starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: opts.oyakataCompassion ?? 45, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
  world.oyakata.set("o-test", oya);

  const heya = createHeyaFixture(HEYA_ID, {
    oyakataId: "o-test",
    rikishiIds,
    scandalScore: opts.scandalScore ?? 0,
    facilities: {
      training: opts.facilityQuality,
      recovery: opts.facilityQuality,
      nutrition: opts.facilityQuality,
    },
    welfareState: {
      welfareRisk: opts.welfareRisk,
      activeDiet: opts.diet,
      complianceState: opts.complianceState,
      weeksInState: opts.complianceState === "sanctioned" ? 6 : 0,
      sanctions:
        opts.complianceState === "sanctioned"
          ? { recruitmentFreezeWeeks: 0, fineYen: 0 }
          : undefined,
    },
  });
  world.heyas.set(HEYA_ID, heya);
  world.playerHeyaId = "h-player";
  world.heyas.set("h-player", createHeyaFixture("h-player", {}));

  const focusSlots: HeyaTrainingState["focusSlots"] = [];
  if (opts.protectInjured) {
    for (let i = 0; i < (opts.injuredCount ?? 0); i++) {
      focusSlots.push({ rikishiId: `r${i}`, focusType: "protect" });
    }
  }
  world.training = {
    ...world.training,
    heyaStates: new Map([
      [
        HEYA_ID,
        {
          heyaId: HEYA_ID,
          activeProfile: {
            intensity: opts.intensity,
            recovery: opts.recovery,
            styleBias: "neutral",
            focus: "neutral",
          },
          focusSlots,
        },
      ],
    ]),
  };
  return world;
}

/**
 * Mirror of the production weekly composition for one NPC heya — welfare
 * phase, then agency phase, then request resolution via the SAME production
 * functions npc_ai uses (`resolveNPCRequest` + `applyRequestOutcome`).
 */
function simulateOneWeek(world: WorldState): WorldState {
  let next = resolveImpacts(world, [phase01_week_welfare(world)]);
  next = resolveImpacts(next, [phase01_week_rikishi_agency(next)]);

  const heya = next.heyas.get(HEYA_ID)!;
  const oya = next.oyakata.get("o-test")!;
  const pending = next.decisions.pendingRikishiRequests ?? [];
  if (pending.length > 0) {
    const builder = createImpactBuilder("test-resolution");
    const resolved = new Set<string>();
    for (const req of pending) {
      if (req.heyaId !== HEYA_ID) continue;
      const granted = resolveNPCRequest(next, heya, oya, req) === "grant";
      applyRequestOutcome(next, builder, req, granted);
      resolved.add(req.id);
    }
    builder.updateDecisions({
      pendingRikishiRequests: pending.filter((q) => !resolved.has(q.id)),
    });
    next = resolveImpacts(next, [builder.build()]);
  }

  const week = (next.week ?? 1) + 1;
  return {
    ...next,
    week,
    calendar: { ...next.calendar, currentWeek: week },
  };
}

function simulateWeeks(world: WorldState, weeks: number): WorldState {
  let next = world;
  for (let i = 0; i < weeks; i++) next = simulateOneWeek(next);
  return next;
}

function riskOf(world: WorldState): number {
  return world.heyas.get(HEYA_ID)!.welfareState?.welfareRisk ?? 0;
}

beforeAll(async () => {
  await BardEngine.loadDomains();
});

describe("sanction-exit trajectories — the D23 design intent", () => {
  it("REMEDIATING TRAP POPULATION: sanctioned poor stable reaches ≤45 within the envelope", () => {
    // The exact population the trap analysis anatomized: entered at high risk
    // carrying the era's scar tissue (primed denial memory, stressed roster),
    // now doing everything right — austerity sacrifice, conservative training,
    // high recovery — with poor facilities they cannot afford to fix.
    const world = buildArchetypeWorld({
      complianceState: "sanctioned",
      welfareRisk: 85,
      diet: "austerity",
      intensity: "conservative",
      recovery: "high",
      facilityQuality: 30,
      rosterFatigue: 30,
      rosterStress: 80,
      primedDeniedCount: 4,
      oyakataArchetype: "strict",
      oyakataCompassion: 45,
    });
    let current = world;
    let exitWeek: number | null = null;
    for (let w = 0; w < EXIT_ENVELOPE_WEEKS; w++) {
      current = simulateOneWeek(current);
      if (riskOf(current) <= 45 && exitWeek === null) exitWeek = w + 1;
    }
    expect(
      exitWeek,
      `remediating sanctioned stable must reach ≤45 within ${EXIT_ENVELOPE_WEEKS}w; ` +
        `final risk ${riskOf(current)}`
    ).not.toBeNull();
  });

  it("SUSTAINED-NEGLIGENCE CONTROL: harsh training with unprotected injuries never exits", () => {
    // The negative control: a stable that keeps abusing its roster must stay
    // trapped — exit-margin calibration may not come at the cost of making
    // negligence cheap.
    const world = buildArchetypeWorld({
      complianceState: "sanctioned",
      welfareRisk: 85,
      diet: "maintenance",
      intensity: "punishing",
      recovery: "low",
      facilityQuality: 50,
      rosterFatigue: 85,
      rosterStress: 80,
      primedDeniedCount: 4,
      injuredCount: 2,
      protectInjured: false,
      oyakataArchetype: "tyrant",
      oyakataCompassion: 30,
    });
    const next = simulateWeeks(world, EXIT_ENVELOPE_WEEKS);
    expect(riskOf(next)).toBeGreaterThan(45);
  });

  it("HEALTHY BASELINE: a clean stable never drifts toward watch", () => {
    const world = buildArchetypeWorld({
      complianceState: "compliant",
      welfareRisk: 20,
      diet: "maintenance",
      intensity: "balanced",
      recovery: "normal",
      facilityQuality: 50,
      rosterFatigue: 35,
      rosterStress: 20,
      primedDeniedCount: 0,
      oyakataArchetype: "nurturer",
      oyakataCompassion: 60,
    });
    const next = simulateWeeks(world, 26);
    expect(riskOf(next)).toBeLessThan(45);
  });
});
