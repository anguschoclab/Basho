/**
 * weeklyTraining.ts
 * =================
 * Per-rikishi steps of the authoritative weekly training tick.
 * Extracted from applyWeeklyTraining — each step mutates the shared
 * `updates` bag and logs through the shared impact builder.
 */

import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { DaySchedule, HeyaTrainingState, IndividualFocus } from "@/engine/types/training";
import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import type { CombatArchetype } from "@/engine/types/combat";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { EntityCollection } from "@/engine/core/EntityCollection";
import { STAT_GROUP } from "@/constants/engine/development";
import { TRAINEE_GROWTH_MULT } from "@/constants/engine/recruitment";
import {
  calculateFatigueDelta,
  calculateGains,
  calculateGrowthWithModifiers,
  calculateAgeDecay,
  extractTrainingModifiers,
  getEffectiveCeiling,
  type TrainingModifiers,
} from "@/engine/training/TrainingMath";
import { getHeyaStaffBonuses, type StaffBonuses } from "@/engine/economy/staff";
import {
  DRILL_EFFECTS,
  EXPERIENCE_GROWTH_MULTIPLIER,
  CRASH_PROBABILITY_THRESHOLD_WEEKS,
  MAX_CRASH_PROBABILITY,
  BURNOUT_INJURY_WEEKS,
  CRASH_STAT_FLOOR,
  CRASH_STAT_PENALTY,
  STAT_FLOOR,
  DIVISION_FLOOR_MAKUUCHI,
  DIVISION_FLOOR_JURYO,
  TRAINING_MILESTONE_THRESHOLD,
  BURNOUT_PROB_WEEK_1,
  BURNOUT_PROB_WEEK_2,
  REST_FATIGUE_FLOOR_BASE,
} from "@/constants/engine/training";
import { InfrastructureService } from "@/engine/economy/InfrastructureService";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { ensureHeyaTrainingState } from "@/engine/training/TrainingService";
import { culturalTrainingMultiplier } from "@/engine/uranai/effectApplication";

// stats is deep-partial: the growth/burnout steps write minimal leaf patches
// (only stats that actually changed) rather than full-object spreads — safe
// end-to-end under deep-union composition (AGENTS.md).
type RikishiUpdates = Omit<Partial<Rikishi>, "stats"> & {
  stats?: Partial<RikishiStats>;
};
type FocusMapCache = Map<Id, Map<Id, IndividualFocus>>;
type InfraBonuses = ReturnType<(typeof InfrastructureService)["getHeyaBonuses"]>;

/**
 * Loop-invariant heya context for the weekly training tick.
 *
 * Everything below is a pure function of (world, heyaId), and the world is
 * never mutated while the per-rikishi loop runs — updates accumulate in the
 * impact builder and apply only after the loop. Computing these once per
 * heya instead of once per rikishi is therefore output-identical, and turns
 * O(rikishi) staff/facility/modifier aggregation into O(heyas).
 */
export interface HeyaWeekContext {
  beyaState: HeyaTrainingState;
  restFloor: number;
  staffBonuses: StaffBonuses;
  infra: InfraBonuses;
  modifiers: TrainingModifiers;
  /** Lazily computed all-asageiko vector, shared by rikishi without a weeklyPlan. */
  defaultDrillVector?: DrillVector;
}

/** Build the loop-invariant heya context (see HeyaWeekContext docs). */
export function buildHeyaWeekContext(world: WorldState, heyaId: Id): HeyaWeekContext {
  const heya = EntityCollection.getHeya(world, heyaId);
  const infra = InfrastructureService.getHeyaBonuses(heya);
  return {
    beyaState: ensureHeyaTrainingState(world, heyaId),
    restFloor: Math.max(0, REST_FATIGUE_FLOOR_BASE + infra.fatigueFloor),
    staffBonuses: getHeyaStaffBonuses(world, heyaId),
    infra,
    modifiers: extractTrainingModifiers(heya, world),
  };
}

/**
 * Phase 5: Burnout Logic
 * Escalating risk curve for Prodigies at Extreme Intensity.
 * Tracks consecutive weeks of extreme training and rolls for burnout crash.
 *
 * Risk curve:
 * - Week 1: 15% crash probability
 * - Week 2: 35% crash probability
 * - Week 3+: 100% crash probability
 */
function applyBurnoutStep(
  r: Rikishi,
  intensity: string,
  world: WorldState
): { crashed: boolean; consecutiveWeeks: number } {
  if (intensity !== "punishing") {
    return { crashed: false, consecutiveWeeks: 0 };
  }

  const currentWeeks = (r.consecutiveExtremeWeeks || 0) + 1;

  // Probability roll: 15% (W1) -> 35% (W2) -> 100% (W3+)
  let crashProb = BURNOUT_PROB_WEEK_1;
  if (currentWeeks === 2) crashProb = BURNOUT_PROB_WEEK_2;
  if (currentWeeks >= CRASH_PROBABILITY_THRESHOLD_WEEKS) crashProb = MAX_CRASH_PROBABILITY;

  // Use system RNG for deterministic burnout rolls
  const burnoutRng = RNGRegistry.getSystemRNG(world, "training", `burnout-${r.id}-${world.week}`);
  const roll = burnoutRng.next();

  if (roll < crashProb) {
    return { crashed: true, consecutiveWeeks: currentWeeks };
  }

  return { crashed: false, consecutiveWeeks: currentWeeks };
}

/** Resolve the per-heya focus map (cached) and this rikishi's focus slot. */
function resolveIndividualFocus(
  rikishi: Rikishi,
  beyaState: HeyaTrainingState,
  focusMapCache: FocusMapCache
): IndividualFocus | undefined {
  let focusMap = focusMapCache.get(rikishi.heyaId);
  if (!focusMap) {
    focusMap = new Map();
    for (const slot of beyaState.focusSlots) {
      if (!focusMap.has(slot.rikishiId)) focusMap.set(slot.rikishiId, slot);
    }
    focusMapCache.set(rikishi.heyaId, focusMap);
  }
  return focusMap.get(rikishi.id);
}

/**
 * Resting fatigue floor (P3): residual fatigue a rikishi cannot shed during
 * a training week. Facilities with negative `fatigueFloor` (dormitory,
 * kitchen) lower it. Never pushes fatigue up — only bounds the descent.
 */
export function getRestFatigueFloor(world: WorldState, heyaId: Id): number {
  const heya = EntityCollection.getHeya(world, heyaId);
  const infra = InfrastructureService.getHeyaBonuses(heya);
  return Math.max(0, REST_FATIGUE_FLOOR_BASE + infra.fatigueFloor);
}

/** Clamp a decreasing fatigue value to the rest floor without raising it. */
function clampToRestFloor(oldFatigue: number, newFatigue: number, restFloor: number): number {
  if (newFatigue >= oldFatigue) return Math.min(100, Math.max(0, newFatigue));
  return Math.max(Math.min(restFloor, oldFatigue), Math.max(0, newFatigue));
}

/** Step 1: fatigue delta from profile + focus, with the injured-recovery flip.
 *  Computes the post-step fatigue value but does NOT write it — the caller
 *  consolidates the drill-vector accumulation into a single write, since
 *  updates.fatigue is both the patch channel and the intra-step read channel. */
function applyFatigueStep(
  rikishi: Rikishi,
  profile: HeyaTrainingState["activeProfile"],
  individualFocus: IndividualFocus | undefined,
  restFloor: number
): { isOnRecoveryFocus: boolean; fatigue: number } {
  const fatigueDelta = calculateFatigueDelta(profile, individualFocus);
  const focusType = individualFocus?.focusType;
  const isOnRecoveryFocus = focusType === "protect" || focusType === "rebuild";
  const oldFatigue = rikishi.fatigue || 0;

  if (rikishi.injured && isOnRecoveryFocus) {
    // Recovery focus flips the delta: injured wrestlers on protect/rebuild shed fatigue
    return {
      isOnRecoveryFocus,
      fatigue: clampToRestFloor(oldFatigue, oldFatigue - Math.abs(fatigueDelta), restFloor),
    };
  }
  // P3: hard effort accrues more fatigue; light accrues less.
  const effortFatigue =
    rikishi.effortLevel === "hard" ? 1.25 : rikishi.effortLevel === "light" ? 0.75 : 1.0;
  return {
    isOnRecoveryFocus,
    fatigue: clampToRestFloor(oldFatigue, oldFatigue + fatigueDelta * effortFatigue, restFloor),
  };
}

/** Step 1b: emergent prodigy burnout — crisis event, injury, stat crash. */
function applyProdigyBurnout(
  rikishi: Rikishi,
  profile: HeyaTrainingState["activeProfile"],
  world: WorldState,
  updates: RikishiUpdates,
  builder: ImpactBuilder
) {
  if (!rikishi.injuryStatus?.isEmergentProdigy) return;

  const { crashed, consecutiveWeeks } = applyBurnoutStep(rikishi, profile.intensity, world);
  updates.consecutiveExtremeWeeks = consecutiveWeeks;
  if (!crashed) return;

  builder.logEvent(
    "NARRATIVE_CRISIS_TRIGGERED",
    "narrative",
    {
      rikishiId: rikishi.id,
      heyaId: rikishi.heyaId,
      shikona: rikishi.shikona || rikishi.name,
      eventId: "prodigy_burnout",
      title: "Prodigy Burnout Crash",
      description: `${rikishi.shikona} has collapsed under the weight of extreme training.`,
      incident: `After ${consecutiveWeeks} weeks of extreme intensity, the prodigy has suffered a career-altering failure.`,
    },
    { importance: "headline", rikishiId: rikishi.id }
  );
  // Severe injury & permanent stat penalty
  updates.injured = true;
  const currentStatus = rikishi.injuryStatus;
  updates.injuryStatus = {
    ...currentStatus,
    type: "strain",
    severity: "serious",
    weeksRemaining: BURNOUT_INJURY_WEEKS,
    weeksToHeal: BURNOUT_INJURY_WEEKS,
  };
  const crashPower = Math.max(CRASH_STAT_FLOOR, (rikishi.stats.power ?? 50) - CRASH_STAT_PENALTY);
  const crashStamina = Math.max(
    CRASH_STAT_FLOOR,
    (rikishi.stats.stamina ?? 50) - CRASH_STAT_PENALTY
  );
  // Stats object will be synced in the growth section if not injured,
  // but since we just injured them, we should sync here too.
  // Minimal patch: only the two crashed leaves, and only when they actually
  // differ from raw base — the full-spread write was pure self-write volume.
  const crashPatch: Partial<RikishiStats> = {};
  const nextPower = Math.floor(crashPower);
  const nextStamina = Math.floor(crashStamina);
  if (nextPower !== rikishi.stats?.power) crashPatch.power = nextPower;
  if (nextStamina !== rikishi.stats?.stamina) crashPatch.stamina = nextStamina;
  if (Object.keys(crashPatch).length > 0) updates.stats = crashPatch;
}

type DrillVector = {
  power: number;
  speed: number;
  technique: number;
  balance: number;
  stamina: number;
  weight: number;
  mental: number;
  fatigue: number;
};

/** Fallback week for rikishi with no manual schedule — module constant so it is never re-allocated per rikishi. */
const DEFAULT_WEEKLY_PLAN: DaySchedule = {
  1: "asageiko",
  2: "asageiko",
  3: "asageiko",
  4: "asageiko",
  5: "asageiko",
  6: "asageiko",
};

function sumDrillPlan(weeklyPlan: DaySchedule): DrillVector {
  const drillVector: DrillVector = {
    power: 0,
    speed: 0,
    technique: 0,
    balance: 0,
    stamina: 0,
    weight: 0,
    mental: 0,
    fatigue: 0,
  };

  Object.values(weeklyPlan).forEach((drillType) => {
    const effects = DRILL_EFFECTS[drillType] || DRILL_EFFECTS.none;
    drillVector.power += effects.power || 0;
    drillVector.speed += effects.speed || 0;
    drillVector.technique += effects.technique || 0;
    drillVector.balance += effects.balance || 0;
    drillVector.stamina += effects.stamina || 0;
    drillVector.weight += effects.weight || 0;
    drillVector.mental += effects.mental || 0;
    drillVector.fatigue += effects.fatigue;
  });
  return drillVector;
}

/** Step 2: aggregate the 6-day weekly drill plan into a stat vector. */
function aggregateDrillVector(ctx: HeyaWeekContext, rikishi: Rikishi): DrillVector {
  const weeklyPlan = ctx.beyaState.weeklyPlan?.[rikishi.id];
  // Every rikishi without an explicit plan drills the same default week —
  // compute the vector once per heya context and share it (read-only).
  if (!weeklyPlan) {
    ctx.defaultDrillVector ??= sumDrillPlan(DEFAULT_WEEKLY_PLAN);
    return ctx.defaultDrillVector;
  }
  return sumDrillPlan(weeklyPlan);
}

/** Growth vector with staff bonuses, drill vector, and infrastructure buffs. */
function computeFinalGrowth(
  rikishi: Rikishi,
  profile: HeyaTrainingState["activeProfile"],
  individualFocus: IndividualFocus | undefined,
  drillVector: DrillVector,
  world: WorldState,
  ctx: HeyaWeekContext
) {
  const { staffBonuses, infra } = ctx;

  // Use calculateGains (pipeline-friendly) for player heya rikishi when
  // activeModifiers are available from phase02_context. For NPC heyas the
  // modifiers were extracted once into the shared heya context —
  // calculateGrowthVector(profile, focus, r, heya, world) is exactly
  // calculateGrowthWithModifiers(..., extractTrainingModifiers(heya, world), year).
  const activeModifiers = world.transientContext?.activeModifiers;
  const isPlayerHeya = rikishi.heyaId === world.playerHeyaId;
  const growth =
    isPlayerHeya && activeModifiers
      ? calculateGains(rikishi, activeModifiers, profile, individualFocus, world.year)
      : calculateGrowthWithModifiers(
          profile,
          individualFocus,
          rikishi,
          ctx.modifiers,
          world.year ?? DEFAULT_START_YEAR
        );

  // P3: per-rikishi effort level scales total growth (hard trains harder).
  const effortMult =
    rikishi.effortLevel === "hard" ? 1.25 : rikishi.effortLevel === "light" ? 0.8 : 1.0;
  const culturalMult = culturalTrainingMultiplier(world, rikishi);
  for (const k of Object.keys(growth) as Array<keyof typeof growth>) {
    growth[k] *= effortMult * culturalMult;
  }

  // W AB5 — foreign-slot trainees train at reduced rate (TRAINEE_GROWTH_MULT
  // = 0.5): not yet registered, their keiko is foundational-only. Scaling the
  // FINAL vector keeps the halving exact across drill/staff/infra components.
  const traineeMult = rikishi.isTrainee === true ? TRAINEE_GROWTH_MULT : 1.0;

  // Apply staff bonuses + Drill Vector + Infrastructure Buffs + effort
  const finalVector = {
    power: (growth.power + drillVector.power) * staffBonuses.conditioning * infra.statBuffs.power,
    speed: (growth.speed + drillVector.speed) * staffBonuses.conditioning * infra.statBuffs.speed,
    technique:
      (growth.technique + drillVector.technique) *
      staffBonuses.technique *
      infra.statBuffs.technique,
    balance:
      (growth.balance + drillVector.balance) * staffBonuses.conditioning * infra.statBuffs.balance,
    stamina:
      (growth.stamina + drillVector.stamina) * staffBonuses.conditioning * infra.statBuffs.stamina,
    adaptability: growth.adaptability * infra.statBuffs.adaptability,
    mental: (growth.mental + drillVector.mental) * staffBonuses.technique * infra.statBuffs.mental,
  };
  if (traineeMult === 1.0) return finalVector;
  return {
    power: finalVector.power * traineeMult,
    speed: finalVector.speed * traineeMult,
    technique: finalVector.technique * traineeMult,
    balance: finalVector.balance * traineeMult,
    stamina: finalVector.stamina * traineeMult,
    adaptability: finalVector.adaptability * traineeMult,
    mental: finalVector.mental * traineeMult,
  };
}

/** Apply growth net of age decay, then clamp ceilings and division floors. */
function applyStatBounds(
  rikishi: Rikishi,
  finalGrowth: ReturnType<typeof computeFinalGrowth>,
  world: WorldState
): RikishiStats {
  // Age-based decline (past peak, per attribute group)
  const decay = calculateAgeDecay(rikishi, world.year);

  // Apply Growth (net of age decay)
  // We cap at getEffectiveCeiling to ensure age-based decline is enforceable
  const newStats = { ...(rikishi.stats || {}) };

  newStats.power = Math.min(
    getEffectiveCeiling(rikishi, "power", world),
    Math.max(STAT_FLOOR, (rikishi.stats.power ?? 50) + finalGrowth.power + decay.power)
  );
  newStats.speed = Math.min(
    getEffectiveCeiling(rikishi, "speed", world),
    Math.max(STAT_FLOOR, (rikishi.stats.speed ?? 50) + finalGrowth.speed + decay.speed)
  );
  newStats.technique = Math.min(
    getEffectiveCeiling(rikishi, "technique", world),
    Math.max(STAT_FLOOR, (rikishi.stats.technique ?? 50) + finalGrowth.technique + decay.technique)
  );
  newStats.balance = Math.min(
    getEffectiveCeiling(rikishi, "balance", world),
    Math.max(STAT_FLOOR, (rikishi.stats.balance ?? 50) + finalGrowth.balance + decay.balance)
  );
  newStats.stamina = Math.min(
    getEffectiveCeiling(rikishi, "stamina", world),
    Math.max(STAT_FLOOR, (rikishi.stats.stamina ?? 50) + finalGrowth.stamina + decay.stamina)
  );
  newStats.adaptability = Math.min(
    getEffectiveCeiling(rikishi, "adaptability", world),
    Math.max(
      STAT_FLOOR,
      (rikishi.stats.adaptability ?? 50) + finalGrowth.adaptability + decay.adaptability
    )
  );
  newStats.mental = Math.min(
    getEffectiveCeiling(rikishi, "mental", world),
    Math.max(
      STAT_FLOOR,
      (rikishi.stats.mental ?? 50) +
        finalGrowth.mental * EXPERIENCE_GROWTH_MULTIPLIER +
        decay.mental
    )
  );

  // 4. Final Enforcements (Clamping & Stat Floors)
  (Object.keys(STAT_GROUP) as Array<keyof typeof STAT_GROUP>).forEach((key) => {
    const statsKey = key;
    // getEffectiveCeiling reads talentSeed/potential/birthYear — never
    // rikishi.stats — so pass rikishi directly and skip the per-key clone.
    const ceiling = getEffectiveCeiling(rikishi, statsKey, world);
    let val = newStats[statsKey];
    // Recover missing/corrupt values (e.g. aggression is never assigned
    // above; a wiped or partial stats object yields undefined/NaN here).
    if (typeof val !== "number" || !Number.isFinite(val)) val = 50;

    // Enforce Ceiling
    val = Math.min(ceiling, val);

    // Enforce Elite Division Floors
    // This prevents the "Sumo Graveyard" effect where Makuuchi is filled with decayed jobbers.
    if (rikishi.division === "makuuchi") {
      val = Math.max(DIVISION_FLOOR_MAKUUCHI, val);
    } else if (rikishi.division === "juryo") {
      val = Math.max(DIVISION_FLOOR_JURYO, val);
    }

    newStats[statsKey] = val;
  });

  return newStats;
}

/**
 * Per-stat attribution + milestone threshold crossing.
 *
 * The per-stat delta is pure telemetry, NOT narrative: it is returned as a
 * WeeklyTrainingDelta record for the bounded `training.weeklyStatDeltas`
 * channel (written by applyWeeklyTraining) rather than logged as an event —
 * the TRAINING_STAT_DELTA event stream was ~30% of total event volume and
 * rendered as non-narrative noise. Milestone threshold crossings remain
 * genuine narrative events.
 */
function emitGrowthEvents(
  rikishi: Rikishi,
  profile: HeyaTrainingState["activeProfile"],
  prevPower: number,
  newStats: RikishiStats,
  builder: ImpactBuilder,
  world: WorldState
): import("@/engine/types/training").WeeklyTrainingDelta | null {
  const statKeys = Object.keys(STAT_GROUP) as Array<keyof typeof STAT_GROUP>;
  const deltas: Record<string, number> = {};
  for (const key of statKeys) {
    const prev = rikishi.stats?.[key] ?? 50;
    const next = newStats[key] ?? prev;
    const delta = Math.round((next - prev) * 100) / 100;
    if (Math.abs(delta) >= 0.05) {
      deltas[key] = delta;
    }
  }
  const deltaRecord: import("@/engine/types/training").WeeklyTrainingDelta | null =
    Object.keys(deltas).length > 0
      ? {
          year: world.year,
          week: world.week,
          heyaId: rikishi.heyaId,
          rikishiId: rikishi.id,
          shikona: rikishi.shikona || rikishi.name || "Unknown",
          focus: profile.focus,
          intensity: profile.intensity,
          deltas,
        }
      : null;

  // Milestone Events (Threshold crossing)
  const currentPower = newStats.power;
  if (
    Math.floor(currentPower / TRAINING_MILESTONE_THRESHOLD) >
    Math.floor(prevPower / TRAINING_MILESTONE_THRESHOLD)
  ) {
    builder.logEvent(
      "TRAINING_UPDATE",
      "training",
      {
        rikishiId: rikishi.id,
        heyaId: rikishi.heyaId,
        shikona: rikishi.shikona || rikishi.name,
        status: profile.focus,
        intensity: profile.intensity,
        score: currentPower,
      },
      { rikishiId: rikishi.id, heyaId: rikishi.heyaId }
    );
  }
  return deltaRecord;
}

/** Step 3: growth — skipped for injured rikishi (pre-existing or fresh burnout). */
function applyGrowthStep(
  rikishi: Rikishi,
  profile: HeyaTrainingState["activeProfile"],
  individualFocus: IndividualFocus | undefined,
  drillVector: DrillVector,
  world: WorldState,
  updates: RikishiUpdates,
  builder: ImpactBuilder,
  ctx: HeyaWeekContext
): import("@/engine/types/training").WeeklyTrainingDelta | null {
  if (rikishi.injured || updates.injured) return null;
  // W AB7 — minor illness suspends the week's growth entirely
  // (MINOR_ILLNESS_TRAINING_MULT = 0.0 — the fever-misses-training texture).
  // Fatigue/drill bookkeeping upstream is untouched: only growth stops.
  if ((rikishi.minorIllness?.weeksRemaining ?? 0) > 0) return null;

  const finalGrowth = computeFinalGrowth(
    rikishi,
    profile,
    individualFocus,
    drillVector,
    world,
    ctx
  );

  // Pre-snapshot for milestone checks
  const prevPower = rikishi.stats.power ?? 50;

  const newStats = applyStatBounds(rikishi, finalGrowth, world);

  // Minimal-patch conversion: write only STAT_GROUP leaves whose values
  // differ from raw base. Spread-copied keys (weight, experience, height,
  // achievements) are the same references as base and can never differ, so
  // STAT_GROUP is the complete set of writable keys. Compare against RAW
  // values, not coerced ones: applyStatBounds' floor/ceiling clamps and
  // `?? 50` NaN repair are load-bearing normalization, so strict !== lets
  // repair writes through while numeric self-writes are skipped.
  const statsPatch: Partial<RikishiStats> = {};
  for (const key of Object.keys(STAT_GROUP) as Array<keyof typeof STAT_GROUP>) {
    if (newStats[key] !== rikishi.stats?.[key]) statsPatch[key] = newStats[key];
  }
  if (Object.keys(statsPatch).length > 0) updates.stats = statsPatch;

  return emitGrowthEvents(rikishi, profile, prevPower, newStats, builder, world);
}

/** Step 4: career archetype evolution + decline phase (age 30+). */
function applyArchetypeEvolution(
  rikishi: Rikishi,
  world: WorldState,
  updates: RikishiUpdates,
  builder: ImpactBuilder
) {
  const age = world.year - rikishi.birthYear;
  const currentArchetype = rikishi.combatProfile?.archetype;
  // updates.stats is a minimal patch (post-conversion), not a full object:
  // reconstruct effective stats by merging it over base rather than reading
  // it directly — reading the bare patch would feed undefined-ratio
  // fallbacks into the evolution decisions below.
  const effectiveStats = updates.stats ? { ...rikishi.stats, ...updates.stats } : rikishi.stats;
  if (!currentArchetype || age < 30) return;

  const speedRatio = (effectiveStats.speed ?? 50) / Math.max(1, effectiveStats.power ?? 50);
  const techRatio = (effectiveStats.technique ?? 50) / Math.max(1, effectiveStats.power ?? 50);

  let newArchetype: CombatArchetype | null = null;
  // Speedsters that lose speed become defensive or hybrid
  if (currentArchetype === "speedster" && speedRatio < 0.75) {
    newArchetype = techRatio > 1.15 ? "defensive" : "hybrid";
  }
  // Oshi pushers that gain technique become hybrid
  else if (currentArchetype === "oshi" && techRatio > 1.25 && age >= 33) {
    newArchetype = "hybrid";
  }
  // Giants that lose power become defensive
  else if (currentArchetype === "giant" && (effectiveStats.power ?? 50) < 45 && age >= 34) {
    newArchetype = "defensive";
  }

  if (newArchetype && newArchetype !== currentArchetype) {
    const history = rikishi.archetypeHistory ?? [];
    const lastChange = history[history.length - 1];
    // Only evolve once per year
    if (!lastChange || lastChange.year !== world.year) {
      const newProfile = { ...rikishi.combatProfile, archetype: newArchetype };
      updates.combatProfile = newProfile;
      updates.archetypeHistory = [...history, { archetype: newArchetype, year: world.year }];
      builder.logEvent(
        "TRAINING_UPDATE",
        "training",
        {
          rikishiId: rikishi.id,
          heyaId: rikishi.heyaId,
          shikona: rikishi.shikona || rikishi.name,
          status: "archetype_evolution",
          title: `${rikishi.shikona} — Style Evolution`,
          summary: `Evolved from ${currentArchetype} to ${newArchetype}`,
          oldArchetype: currentArchetype,
          newArchetype,
        },
        { rikishiId: rikishi.id, heyaId: rikishi.heyaId, importance: "notable" }
      );
    }
  }

  // Update decline phase (6.4)
  let declinePhase: "pre-peak" | "peak" | "early-decline" | "late-decline" | "twilight";
  if (age < 24) declinePhase = "pre-peak";
  else if (age < 28) declinePhase = "peak";
  else if (age < 32) declinePhase = "early-decline";
  else if (age < 36) declinePhase = "late-decline";
  else declinePhase = "twilight";
  if (rikishi.declinePhase !== declinePhase) {
    updates.declinePhase = declinePhase;
  }
}

/**
 * Run the full weekly pipeline for a single rikishi: focus resolution,
 * fatigue, prodigy burnout, drill aggregation, growth, archetype evolution.
 */
export function processRikishiWeekly(
  rikishi: Rikishi,
  world: WorldState,
  focusMapCache: FocusMapCache,
  builder: ImpactBuilder,
  heyaCtx?: HeyaWeekContext
): import("@/engine/types/training").WeeklyTrainingDelta | null {
  // Callers running the full roster loop pass a per-heya cached context
  // (buildHeyaWeekContext); a bare call builds one inline — same values.
  const ctx = heyaCtx ?? buildHeyaWeekContext(world, rikishi.heyaId);
  const profile = ctx.beyaState.activeProfile;
  const individualFocus = resolveIndividualFocus(rikishi, ctx.beyaState, focusMapCache);

  const updates: RikishiUpdates = {};
  const restFloor = ctx.restFloor;

  const { isOnRecoveryFocus, fatigue: fatigueAfterStep } = applyFatigueStep(
    rikishi,
    profile,
    individualFocus,
    restFloor
  );

  // Phase 5: Emergent Prodigy Burnout Check
  applyProdigyBurnout(rikishi, profile, world, updates, builder);

  // 2. Weekly Drill Plan (P2 Phase O)
  const drillVector = aggregateDrillVector(ctx, rikishi);

  // Consolidated fatigue write: step-1 output is the accumulation base for
  // the drill vector, producing a single write instead of two. The `|| 0`
  // coercion mirrors the original `(updates.fatigue || 0)` read exactly —
  // including its NaN/0 collapse semantics on pathological state.
  // Skip drill accrual for injured rikishi on recovery focus — they rest, not drill.
  let finalFatigue = fatigueAfterStep;
  if (!(rikishi.injured && isOnRecoveryFocus)) {
    const oldFatigue = rikishi.fatigue || 0;
    finalFatigue = clampToRestFloor(
      oldFatigue,
      (fatigueAfterStep || 0) + drillVector.fatigue,
      restFloor
    );
  }
  // Raw strict-!== comparison: undefined base always writes (the original
  // normalized unconditionally), numeric self-writes skip.
  if (finalFatigue !== rikishi.fatigue) updates.fatigue = finalFatigue;

  // 3. Growth Logic (Skip if injured - either previously or from a fresh burnout)
  const statDelta = applyGrowthStep(
    rikishi,
    profile,
    individualFocus,
    drillVector,
    world,
    updates,
    builder,
    ctx
  );

  // Archetype evolution over career (2.3): detect significant stat shifts
  // and evolve the combat profile archetype accordingly
  applyArchetypeEvolution(rikishi, world, updates, builder);

  builder.updateRikishi(rikishi.id, updates);
  return statDelta;
}
