import type { TrainingPhilosophy } from "@/engine/types/dynasty";
import { PerceptionSnapshot, RikishiPerception } from "@/engine/npc/perception";
import { OyakataMood, OyakataArchetype } from "@/engine/types/oyakata";
import { TrainingIntensity, TrainingFocus, RecoveryEmphasis } from "@/engine/types/training";
import { RecruitmentPhilosophy } from "@/engine/npc/personas/oyakataStylePreferences";
import { Style, BoutTactic } from "@/engine/types/combat";
import { Id } from "@/engine/types/common";
import { BardEngine } from "@/engine/bard/BardEngine";
import { SeededRNG } from "@/engine/core/rng";
import { clamp } from "@/engine/utils/math";
import { isSanyakuRank } from "@/constants/engine/rankDisplay";
import { BASHO_FINAL_DAY } from "@/constants/engine/calendar";
import {
  WELFARE_DISCIPLINE_CRITICAL_THRESHOLD,
  FRAGILE_RATIO_CRITICAL_THRESHOLD,
  FRAGILE_RATIO_ELEVATED_THRESHOLD,
  FRAGILE_RATIO_SAFE_THRESHOLD,
  KOSHI_PRECIPICE_LOSSES,
  KACHIKOSHI_PRECIPICE_WINS,
  WELFARE_DISCIPLINE_BALANCED_THRESHOLD,
} from "@/constants/engine/npcStrategy";
import {
  TRADITION_INTENSITY_BASELINE,
  ARCHETYPE_INTENSITY_DEVIATION,
  RISK_APPETITE_DEVIATION_SCALE,
  RISK_APPETITE_NEUTRAL_POINT,
  IMPRINT_WEIGHT_BASE,
  IMPRINT_WEIGHT_PER_YEAR_IN_CHARGE,
  IMPRINT_WEIGHT_MIN,
  IMPRINT_WEIGHT_MAX,
  IMPRINT_VALIDATION_SCALE,
  TRADITION_CRISIS_THRESHOLD_MODIFIER,
  TRANSITION_TARGET_LEAD_PROGRESS,
} from "@/constants/engine/trainingCulture";

/** Observation interface for personnel decisions. */
interface OyakataPersonnelObservation {
  rikishiPerceptions: RikishiPerception[];
}

export interface TrainingIntensityResult {
  intensity: TrainingIntensity;
  reason: string;
}

export interface TrainingFocusResult {
  focus: TrainingFocus;
  reason: string;
}

export interface RecoveryResult {
  recovery: RecoveryEmphasis;
  reason: string;
}

export interface ProtectResult {
  protectIds: Id[];
  reason: string;
}

function seededRng(provided?: SeededRNG): SeededRNG {
  return provided || new SeededRNG("npc_strategy");
}

/**
 * Decide training intensity from perception bands + persona traits.
 */
export interface IntensityDecisionInput {
  perception: PerceptionSnapshot;
  /** The oyakata's archetype — personality deviation source. */
  archetype: OyakataArchetype;
  /** The stable's training culture — institutional baseline (W6.5). */
  trainingPhilosophy: TrainingPhilosophy;
  /** Master's tenure — imprint weight input (young masters inherit the house
   *  line; seasoned masters imprint). */
  yearsInCharge: number;
  /** Validation feedback — the stable's accumulated intensity drift; positive
   *  drift means the master's methods are being confirmed by results. */
  intensityDrift?: number;
  riskAppetite: number;
  welfareDiscipline: number;
  mood: OyakataMood | undefined;
  complianceCap: TrainingIntensity | undefined;
  providedRng?: SeededRNG;
}

const INTENSITY_LADDER: TrainingIntensity[] = [
  "conservative",
  "balanced",
  "intensive",
  "punishing",
];

/**
 * Decide training intensity as a synthesis of stable tradition and oyakata
 * personality (W6.5 — user-directed rewrite of the philosophy-branch chain).
 *
 *   effective = tradition baseline + personality deviation × imprint weight
 *
 * Tradition is the institutional default; the master's deviation from it is
 * weighted by tenure and validated success — young masters inherit the house
 * line, proven masters imprint until they ARE the tradition. Crisis response
 * is tradition-coupled: the care-driven overlays (critical retreat, fragile
 * protection) apply only when the master's discipline clears a
 * tradition-shifted threshold — grueling houses are institutionally slow to
 * ease off, scientific houses retreat early. The negligent/aggressive
 * combinations train harsh through crises, which is what feeds the
 * injured-harsh-training negligence detection the sanction funnel requires.
 * All numerics: src/constants/engine/trainingCulture.ts.
 */
export function decideTrainingIntensity(input: IntensityDecisionInput): TrainingIntensityResult {
  const {
    perception,
    archetype,
    trainingPhilosophy,
    yearsInCharge,
    intensityDrift = 0,
    riskAppetite,
    welfareDiscipline,
    mood,
    complianceCap,
    providedRng,
  } = input;
  const rng = seededRng(providedRng);
  const rank = (i: TrainingIntensity) => INTENSITY_LADDER.indexOf(i);

  // ── 1. Tradition baseline (transition-aware: past the halfway mark of a
  //       regime transition the target culture leads) ──
  const bias =
    trainingPhilosophy.transitionProgress != null &&
    trainingPhilosophy.transitionProgress >= TRANSITION_TARGET_LEAD_PROGRESS &&
    trainingPhilosophy.targetIntensityBias
      ? trainingPhilosophy.targetIntensityBias
      : trainingPhilosophy.intensityBias;
  const baseline = TRADITION_INTENSITY_BASELINE[bias] ?? "balanced";

  // ── 2. Personality deviation scaled by imprint weight ──
  // L6/C8 — the mood weighting enters exactly here as effective risk
  // posture: furious/obsessed shifts trainingRiskPosture +0.15 (the canon
  // weighting rule), which flows through the deviation machinery in the
  // same units as trait risk appetite. This replaces the pre-L6 hard
  // override (furious → punishing) — mood affects weighting only, never
  // outcomes directly.
  const effectiveRiskAppetite = clamp(
    riskAppetite + (mood === "furious" || mood === "obsessed" ? 0.15 : 0),
    0,
    1
  );
  const deviation =
    (ARCHETYPE_INTENSITY_DEVIATION[archetype] ?? 0) +
    (effectiveRiskAppetite - RISK_APPETITE_NEUTRAL_POINT) * RISK_APPETITE_DEVIATION_SCALE;
  // Validation amplifies imprinting only when results confirm the master's OWN
  // deviation direction: drift positive (results validate harsher practice)
  // emboldens a harsh-deviating master but erodes a mild-deviating one's
  // confidence to fight the institutional momentum — and vice versa.
  const directionallyAlignedDrift =
    deviation === 0 ? 0 : clamp(intensityDrift, -1, 1) * Math.sign(deviation);
  const validation = directionallyAlignedDrift * IMPRINT_VALIDATION_SCALE;
  const imprintWeight = clamp(
    IMPRINT_WEIGHT_BASE + yearsInCharge * IMPRINT_WEIGHT_PER_YEAR_IN_CHARGE + validation,
    IMPRINT_WEIGHT_MIN,
    IMPRINT_WEIGHT_MAX
  );
  const levelIdx = clamp(
    rank(baseline) + Math.round(deviation * imprintWeight),
    0,
    INTENSITY_LADDER.length - 1
  );
  let intensity = INTENSITY_LADDER[levelIdx];
  const cultureLabel = BardEngine.resolve(rng, `strategy.cultures.${bias}`).text;
  let reason = BardEngine.resolve(rng, "npc.strategy.intensity.balanced_standard", {
    philosophy: cultureLabel,
  }).text;

  // ── 3. Care-driven overlays, tradition-coupled: applied only when the
  //       master's discipline clears the house-adjusted threshold ──
  const careThreshold = clamp(
    WELFARE_DISCIPLINE_CRITICAL_THRESHOLD + TRADITION_CRISIS_THRESHOLD_MODIFIER[bias],
    0,
    1
  );
  const caring = welfareDiscipline > careThreshold;

  let fragileCount = 0;
  for (const r of perception.rikishiPerceptions) {
    if (r.healthBand === "fragile" || r.healthBand === "worn") fragileCount++;
  }
  const fragileRatio = perception.rosterSize > 0 ? fragileCount / perception.rosterSize : 0;

  if (caring && perception.welfareRiskBand === "critical") {
    intensity = "conservative";
    reason = BardEngine.resolve(rng, "npc.strategy.intensity.conservative_risk").text;
  } else if (caring && fragileRatio >= FRAGILE_RATIO_CRITICAL_THRESHOLD) {
    intensity = "conservative";
    reason = BardEngine.resolve(rng, "npc.strategy.intensity.conservative_stabilizing", {
      COUNT: fragileCount,
    }).text;
  } else if (perception.moraleBand === "mutinous" || perception.moraleBand === "disgruntled") {
    // Revolt response — pragmatic control, applies regardless of care orientation.
    if (rank(intensity) > rank("balanced")) intensity = "balanced";
    reason = BardEngine.resolve(rng, "npc.strategy.intensity.balanced_friction").text;
  }
  // NOTE — no furious/obsessed hard override here: pre-L6 the mood forced
  // punishing intensity outright, a violation of the C8 weighting-only
  // contract. The canon weighting (+0.15 effective training risk posture)
  // is applied in the deviation term above.

  if (complianceCap && rank(intensity) > rank(complianceCap)) {
    intensity = complianceCap;
    reason +=
      " " + BardEngine.resolve(rng, "npc.strategy.intensity.capped", { CAP: intensity }).text;
  }

  return { intensity, reason };
}

/**
 * Decide training focus from style bias + roster composition.
 */
export function decideTrainingFocus(
  perception: PerceptionSnapshot,
  styleBias: Style | "neutral",
  tradition: number,
  philosophy?: RecruitmentPhilosophy,
  providedRng?: SeededRNG,
  /** L5 meta-lever 5 — committed-posture focus override (family-mapped). */
  metaFocusOverride?: TrainingFocus
): TrainingFocusResult {
  const rng = seededRng(providedRng);
  if (philosophy === "size_matters") {
    return {
      focus: "power",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.size_matters").text,
    };
  }
  if (philosophy === "innovator") {
    return { focus: "speed", reason: BardEngine.resolve(rng, "npc.strategy.focus.innovator").text };
  }
  if (philosophy === "traditionalist" || (philosophy === "style_purist" && styleBias === "yotsu")) {
    return {
      focus: "balance",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.traditionalist").text,
    };
  }

  if (tradition >= 0.75 && styleBias === "yotsu") {
    return {
      focus: "balance",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.traditionalist_yotsu").text,
    };
  }
  if (tradition >= 0.75) {
    return {
      focus: "power",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.traditionalist_power").text,
    };
  }

  // L5 meta-lever 5 — a committed meta posture narrows focus allocation onto
  // the committed family's stat track. Sits below philosophy/tradition
  // identity rules but above generic roster-strength logic: the adaptation
  // is a deliberate strategic commitment, not a mood.
  if (metaFocusOverride && metaFocusOverride !== "neutral") {
    return {
      focus: metaFocusOverride,
      reason: `[Meta] Committed posture narrows training focus to ${metaFocusOverride}.`,
    };
  }

  if (perception.rosterStrengthBand === "developing" || perception.rosterStrengthBand === "weak") {
    return {
      focus: "technique",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.developing").text,
    };
  }

  if (styleBias === "oshi") {
    return {
      focus: "power",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.oshi_biased").text,
    };
  }
  if (styleBias === "yotsu") {
    return {
      focus: "technique",
      reason: BardEngine.resolve(rng, "npc.strategy.focus.yotsu_biased").text,
    };
  }

  return { focus: "neutral", reason: BardEngine.resolve(rng, "npc.strategy.focus.neutral").text };
}

/**
 * Decide recovery emphasis from roster health + persona.
 */
export function decideRecovery(
  perception: PerceptionSnapshot,
  welfareDiscipline: number,
  providedRng?: SeededRNG
): RecoveryResult {
  const rng = seededRng(providedRng);
  let fragileCount = 0;
  for (const r of perception.rikishiPerceptions) {
    if (r.healthBand === "fragile" || r.healthBand === "worn") fragileCount++;
  }
  const fragileRatio = perception.rosterSize > 0 ? fragileCount / perception.rosterSize : 0;

  if (
    perception.welfareRiskBand === "critical" ||
    fragileRatio >= FRAGILE_RATIO_CRITICAL_THRESHOLD
  ) {
    return {
      recovery: "high",
      reason: BardEngine.resolve(rng, "npc.strategy.recovery.critical").text,
    };
  }
  if (
    perception.welfareRiskBand === "elevated" ||
    fragileRatio >= FRAGILE_RATIO_ELEVATED_THRESHOLD ||
    welfareDiscipline > WELFARE_DISCIPLINE_BALANCED_THRESHOLD
  ) {
    return {
      recovery: "high",
      reason: BardEngine.resolve(rng, "npc.strategy.recovery.elevated").text,
    };
  }
  if (fragileRatio <= FRAGILE_RATIO_SAFE_THRESHOLD && perception.welfareRiskBand === "safe") {
    return {
      recovery: "low",
      reason: BardEngine.resolve(rng, "npc.strategy.recovery.minimal").text,
    };
  }

  return {
    recovery: "normal",
    reason: BardEngine.resolve(rng, "npc.strategy.recovery.standard").text,
  };
}

/**
 * Decide bout tactic override for an NPC on high-pressure days.
 * Returns an override tactic when kachi-koshi/make-koshi is on the line or rivalry heat is extreme.
 * Returns undefined for standard play.
 */
export function decideBoutTacticOverride(
  record: { wins: number; losses: number },
  rivalryHeat: number,
  bashoDay: number
): BoutTactic | undefined {
  const isFinalDay = bashoDay === BASHO_FINAL_DAY;
  const isMakeKoshiPrecipice = record.losses === KOSHI_PRECIPICE_LOSSES; // 8th loss would mean losing record
  const isKachiKoshiPrecipice = record.wins === KACHIKOSHI_PRECIPICE_WINS; // 8th win would mean winning record

  if (isFinalDay && isMakeKoshiPrecipice) return "ALL_OUT"; // maximum desperation aggression
  if (isFinalDay && rivalryHeat > 70) return "ALL_OUT"; // heated rivalry climax
  if (isFinalDay && isKachiKoshiPrecipice) return "STANDARD"; // no override needed for kachi
  if (rivalryHeat > 50 && record.wins < 5) return "OSHI_THRUST"; // behind in basho, moderate rivalry
  if (record.losses >= 6 && record.wins >= 6) return "DEFENSIVE_PULL"; // balanced record, play safe
  return undefined;
}

/**
 * Identify rikishi who should be put on "protect" focus.
 */
export function identifyProtects(
  observation: OyakataPersonnelObservation,
  welfareDiscipline: number,
  providedRng?: SeededRNG
): ProtectResult {
  const rng = seededRng(providedRng);
  const protectIds: Id[] = [];

  for (const rp of observation.rikishiPerceptions) {
    if (rp.healthBand === "fragile") {
      protectIds.push(rp.rikishiId);
    } else if (rp.healthBand === "worn" && isSanyakuRank(rp.rank)) {
      protectIds.push(rp.rikishiId);
    } else if (
      rp.healthBand === "worn" &&
      welfareDiscipline > WELFARE_DISCIPLINE_BALANCED_THRESHOLD
    ) {
      protectIds.push(rp.rikishiId);
    }
  }

  const reason =
    protectIds.length > 0
      ? BardEngine.resolve(rng, "npc.strategy.protect.active", { COUNT: protectIds.length }).text
      : BardEngine.resolve(rng, "npc.strategy.protect.none").text;

  return { protectIds, reason };
}
