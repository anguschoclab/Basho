/**
 * managerGeneration.ts — canonical manager generation core
 * (plan-d4440296c7a233a4 §3 C1/C1a/C1b — binding).
 *
 * Pure deterministic generators for the 16-trait immutable ManagerTraits,
 * typed quirks, and rivalrySensitivity. All draws flow through the caller's
 * seeded RNG in a fixed order — never Math.random, never ambient state.
 *
 * Used by both generation-time persona creation (oyakataPersonalities) and
 * succession/retiree conversion paths, so career evidence shapes every
 * manager canonically rather than only the succession branch.
 */

import type {
  ManagerTraits,
  ManagerQuirkId,
  OyakataArchetype,
  TenureRecord,
} from "@/engine/types/oyakata";
import {
  ARCHETYPE_TRAIT_ANCHORS,
  MANAGER_QUIRK_IDS,
  QUIRK_ARCHETYPE_AFFINITY,
  TRAIT_GENERATION_VARIANCE,
  TRAIT_CLAMP_LO,
  TRAIT_CLAMP_HI,
  RIVALRY_SENSITIVITY_BASE_LO,
  RIVALRY_SENSITIVITY_BASE_HI,
  RIVALRY_SENSITIVITY_CLAMP_HI,
  RIVALRY_SENSITIVITY_HEATED_BONUS,
  QUIRK_COUNT_TWO_PROBABILITY,
  INHERITANCE_LONG_CAREER_BASHO,
  INHERITANCE_LONG_CAREER_PATIENCE,
  INHERITANCE_INJURY_CAREER_COUNT,
  INHERITANCE_INJURY_RECOVERY_BIAS,
  INHERITANCE_STAR_STAR_BIAS,
  INHERITANCE_JOURNEYMAN_PIPELINE_BIAS,
  INHERITANCE_FOREIGN_DUAL_CITIZEN,
  INHERITANCE_FOREIGN_SLOT_AGGRESSION,
  INHERITANCE_PREDECESSOR_CHAMPIONSHIPS_STAR_BIAS,
  INHERITANCE_PREDECESSOR_CHAMPIONSHIPS_MIN,
  INHERITANCE_PREDECESSOR_SCANDAL_GOV_DEFERENCE,
  INHERITANCE_PREDECESSOR_INSOLVENCY_FINANCE_DISCIPLINE,
  INHERITANCE_PREDECESSOR_INSOLVENCY_MIN,
  SUCCESSION_WEIGHT_BASE,
  SUCCESSION_WEIGHT_PREDECESSOR_ARCHETYPE,
  SUCCESSION_WEIGHT_INJURY_NURTURER,
  SUCCESSION_WEIGHT_STAR_TYRANT,
  SUCCESSION_WEIGHT_SCANDAL_TRADITIONALIST,
} from "@/constants/engine/cognition";

export const ALL_ARCHETYPES: readonly OyakataArchetype[] = [
  "traditionalist",
  "scientist",
  "gambler",
  "nurturer",
  "tyrant",
  "strategist",
  "strict",
  "indulgent",
] as const;

/** Clamp to the canonical trait band — never exact 0/1 (canon: biased, not binary). */
export function clampTrait(v: number): number {
  return Math.min(TRAIT_CLAMP_HI, Math.max(TRAIT_CLAMP_LO, v));
}

/** Quantize to 3 decimals — the generation-invariant resolution. */
export function quantize3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

const TRAIT_KEYS = [
  "riskTolerance",
  "patience",
  "pipelineBias",
  "starBias",
  "recoveryBias",
  "identityRigidity",
  "financeDiscipline",
  "facilityAmbition",
  "scoutingConfidence",
  "upsideChasing",
  "varianceAversion",
  "loyalty",
  "foreignSlotAggression",
  "dualCitizenPreference",
  "governanceDeference",
  "welfareSensitivity",
] as const satisfies readonly (keyof ManagerTraits)[];

/**
 * Anchor + independent per-trait variance, clamped and quantized (C1a).
 * Draw order is fixed across TRAIT_KEYS — one rng.next() per trait.
 */
export function generateAnchoredTraits(
  rng: { next: () => number },
  archetype: OyakataArchetype
): ManagerTraits {
  const anchors = ARCHETYPE_TRAIT_ANCHORS[archetype];
  const out = {} as Record<(typeof TRAIT_KEYS)[number], number>;
  for (const key of TRAIT_KEYS) {
    const u = rng.next() * 2 * TRAIT_GENERATION_VARIANCE - TRAIT_GENERATION_VARIANCE;
    out[key] = quantize3(clampTrait(anchors[key] + u));
  }
  return out as ManagerTraits;
}

/** Career and predecessor evidence driving inheritance deltas (C1b.2). */
export interface InheritanceEvidence {
  careerBashoCount: number;
  careerInjuries: number;
  retiringWithActiveInjury: boolean;
  consecutiveKyujo: number;
  peakIsYokozunaOrOzeki: boolean;
  neverSekitori: boolean;
  foreignAtDebut: boolean;
  predecessorTenure?: Pick<
    TenureRecord,
    "championships" | "majorScandals" | "insolvencyEvents"
  >;
}

/**
 * Applies career-inheritance deltas in the contract order, then re-clamps and
 * re-quantizes (C1b.2: "career-inheritance deltas added before clamping").
 * Pure — input traits are not mutated.
 */
export function applyCareerInheritance(
  traits: ManagerTraits,
  evidence: InheritanceEvidence
): ManagerTraits {
  const next: ManagerTraits = { ...traits };

  if (evidence.careerBashoCount >= INHERITANCE_LONG_CAREER_BASHO) {
    next.patience += INHERITANCE_LONG_CAREER_PATIENCE;
  }
  const injuryProne =
    evidence.careerInjuries >= INHERITANCE_INJURY_CAREER_COUNT ||
    evidence.retiringWithActiveInjury ||
    evidence.consecutiveKyujo >= 1;
  if (injuryProne) {
    next.recoveryBias += INHERITANCE_INJURY_RECOVERY_BIAS;
  }
  if (evidence.peakIsYokozunaOrOzeki) {
    next.starBias += INHERITANCE_STAR_STAR_BIAS;
  }
  if (evidence.neverSekitori) {
    next.pipelineBias += INHERITANCE_JOURNEYMAN_PIPELINE_BIAS;
  }
  if (evidence.foreignAtDebut) {
    next.dualCitizenPreference += INHERITANCE_FOREIGN_DUAL_CITIZEN;
    next.foreignSlotAggression += INHERITANCE_FOREIGN_SLOT_AGGRESSION;
  }
  const tenure = evidence.predecessorTenure;
  if (tenure) {
    if (tenure.championships >= INHERITANCE_PREDECESSOR_CHAMPIONSHIPS_MIN) {
      next.starBias += INHERITANCE_PREDECESSOR_CHAMPIONSHIPS_STAR_BIAS;
    }
    if (tenure.majorScandals >= 1) {
      next.governanceDeference += INHERITANCE_PREDECESSOR_SCANDAL_GOV_DEFERENCE;
    }
    if (tenure.insolvencyEvents >= INHERITANCE_PREDECESSOR_INSOLVENCY_MIN) {
      next.financeDiscipline += INHERITANCE_PREDECESSOR_INSOLVENCY_FINANCE_DISCIPLINE;
    }
  }

  for (const key of TRAIT_KEYS) {
    next[key] = quantize3(clampTrait(next[key]));
  }
  return next;
}

/**
 * Weighted archetype roll for succession (C1b.1): base weight 1 each, ×2 for
 * the predecessor's archetype (house continuity), situational multipliers for
 * injury/star/scandal evidence. Never hardcoded.
 */
export function selectSuccessionArchetype(
  rng: { next: () => number },
  predecessorArchetype: OyakataArchetype | undefined,
  evidence: {
    injuryProne: boolean;
    peakIsYokozunaOrOzeki: boolean;
    predecessorMajorScandals: number;
  }
): OyakataArchetype {
  const weights = ALL_ARCHETYPES.map((archetype) => {
    let w = SUCCESSION_WEIGHT_BASE;
    if (archetype === predecessorArchetype) w *= SUCCESSION_WEIGHT_PREDECESSOR_ARCHETYPE;
    if (evidence.injuryProne && archetype === "nurturer") w *= SUCCESSION_WEIGHT_INJURY_NURTURER;
    if (evidence.peakIsYokozunaOrOzeki && archetype === "tyrant") w *= SUCCESSION_WEIGHT_STAR_TYRANT;
    if (evidence.predecessorMajorScandals >= 1 && archetype === "traditionalist") {
      w *= SUCCESSION_WEIGHT_SCANDAL_TRADITIONALIST;
    }
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  for (let i = 0; i < ALL_ARCHETYPES.length; i++) {
    roll -= weights[i];
    if (roll < 0) return ALL_ARCHETYPES[i];
  }
  return ALL_ARCHETYPES[ALL_ARCHETYPES.length - 1];
}

/**
 * Quirk roll (C1b.4): count 2 with probability 0.6 else 1 — gamblers/tyrants
 * always 2 — then unique weighted picks from the full typed pool. Effective
 * weight is max(1, affinity), keeping every quirk reachable by design.
 */
export function rollManagerQuirks(
  rng: { next: () => number },
  archetype: OyakataArchetype
): ManagerQuirkId[] {
  const alwaysTwo = archetype === "gambler" || archetype === "tyrant";
  // The count roll is consumed unconditionally so the rng stream position
  // never depends on the archetype branch — fixed draw order throughout.
  const countRoll = rng.next();
  const count = alwaysTwo || countRoll < QUIRK_COUNT_TWO_PROBABILITY ? 2 : 1;
  const affinity = QUIRK_ARCHETYPE_AFFINITY[archetype];

  const pool = [...MANAGER_QUIRK_IDS];
  const out: ManagerQuirkId[] = [];
  while (pool.length > 0 && out.length < count) {
    const weights = pool.map((q) => Math.max(1, affinity[q] ?? 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = rng.next() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll < 0) {
        idx = i;
        break;
      }
    }
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

/**
 * rivalrySensitivity (C1b.3): uniform [0.20, 0.80] seeded, +0.10 when the
 * heya is in a heated-or-fierce institutional rivalry, clamped to [0.20, 0.90].
 */
export function generateRivalrySensitivity(
  rng: { next: () => number },
  heatedInstitutionalRivalry: boolean
): number {
  const base =
    RIVALRY_SENSITIVITY_BASE_LO +
    rng.next() * (RIVALRY_SENSITIVITY_BASE_HI - RIVALRY_SENSITIVITY_BASE_LO);
  const withBonus = heatedInstitutionalRivalry ? base + RIVALRY_SENSITIVITY_HEATED_BONUS : base;
  return quantize3(Math.min(RIVALRY_SENSITIVITY_CLAMP_HI, Math.max(RIVALRY_SENSITIVITY_BASE_LO, withBonus)));
}
