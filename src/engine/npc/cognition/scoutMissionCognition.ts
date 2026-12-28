/**
 * scoutMissionCognition.ts — L4A NPC scouting-mission evaluation
 * (plan-d4440296c7a233a4 §3 C9 — exact utility baselines).
 *
 * NPCs dispatch scouting missions through the SAME canonical `sendScout`
 * mechanics the player uses — same cost table, same staff requirements,
 * same return-week processing. This module is the pure evaluation layer:
 * given the heya's vacancy projection, pool coverage, foreign posture, and
 * discretionary capacity, it decides whether a mission is worth dispatching
 * and at which tier. The kernel arbitrates the resulting intent like any
 * other; execution is the canonical sendScout call.
 *
 * C9 utility composition (exact baselines):
 *   +40 when projectedVacancies12mo > visible quality supply (domestic)
 *   +25 when foreign slot open AND foreignPursuit ≥ 0.5 (international only)
 *   +15 per uncovered pool with need (the tier's own pool)
 *   total scaled by (0.5 + 0.5 × scoutingConfidence)
 *
 * International legality: foreignPursuit ≥ 0.5 OR (slot open AND a live
 * pipeline — heya.hadForeigner). Tier ties break international > national >
 * local — foreign recruitment has the longest lead time, so equal utility
 * prefers the scarcer channel.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Id } from "@/engine/types/common";
import type { Staff } from "@/engine/types/staff";
import type { TalentPoolType } from "@/engine/types/talent";
import {
  SCOUT_TIERS,
  deriveScoutStats,
  type ScoutMissionTier,
} from "@/engine/recruitment/scoutMissions";
import {
  SCOUT_EXPECTED_MONTHLY_WAGE_YEN,
  SCOUT_HIRE_WAGE_HORIZON_MONTHS,
  SCOUT_UTILITY_VACANCY_SUPPLY_GAP,
  SCOUT_UTILITY_FOREIGN_PURSUIT,
  SCOUT_UTILITY_UNCOVERED_POOL,
  SCOUT_COVERAGE_QUALITY_BAR,
  SCOUT_COVERAGE_COVERED_COUNT,
  SCOUT_AGING_VACANCY_AGE,
} from "@/constants/engine/cognition";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { perceivedTalentSeed, scoutNoiseSpreadForHeya } from "@/engine/recruitment/perceivedTalent";
import { foreignSlotOccupied, npcQueueCapableHeya } from "@/engine/npc/ForeignSlotPolicy";
import { FOREIGN_BID_BLOCKING_QUIRKS } from "@/constants/engine/recruitment";
import { getRikishi } from "@/engine/core/queries";

export type ScoutingCoverageBand = "covered" | "thin" | "uncovered";

export interface ScoutMissionEvaluation {
  tier: ScoutMissionTier;
  scoutStaffId: Id;
  costYen: number;
  utility: number;
  urgency: number;
  rationale: string[];
}

/**
 * Projected vacancies over the next 12 months: the current roster-target
 * shortfall plus expected aging-window attrition (active rikishi at or
 * above SCOUT_AGING_VACANCY_AGE). Deterministic — injuries/basho results
 * are not projected.
 */
export function projectVacancies12mo(
  world: WorldState,
  heya: Heya,
  rosterTargetOverride?: number
): number {
  const target = rosterTargetOverride ?? getHeyaRosterTarget(heya);
  const roster = heya.rikishiIds ?? [];
  const shortfall = Math.max(0, target - roster.length);
  let aging = 0;
  for (const id of roster) {
    const r = getRikishi(world, id);
    if (r && world.year - r.birthYear >= SCOUT_AGING_VACANCY_AGE) aging++;
  }
  return shortfall + aging;
}

/**
 * The heya's coverage of one talent pool: how much quality supply is
 * visible to it. Quality is measured through the heya's OWN perception —
 * a poorly-scouted stable genuinely misjudges its supply, which is the
 * fog-symmetric point of the channel.
 */
export function scoutingCoverageForPool(
  world: WorldState,
  heyaId: Id,
  pool: TalentPoolType
): { band: ScoutingCoverageBand; qualityVisible: number } {
  const tp = world.recruitment.talentPool;
  const state = tp?.pools[pool];
  if (!tp || !state) return { band: "uncovered", qualityVisible: 0 };
  const spread = scoutNoiseSpreadForHeya(world, heyaId);
  let qualityVisible = 0;
  for (const cId of state.candidatesVisible) {
    const c = tp.candidates[cId];
    if (!c || c.availabilityState !== "available") continue;
    if (perceivedTalentSeed(world, heyaId, c, spread) >= SCOUT_COVERAGE_QUALITY_BAR) {
      qualityVisible++;
    }
  }
  const band: ScoutingCoverageBand =
    qualityVisible >= SCOUT_COVERAGE_COVERED_COUNT
      ? "covered"
      : qualityVisible >= 1
        ? "thin"
        : "uncovered";
  return { band, qualityVisible };
}

/** Scout-role staff not currently deployed on a mission, best-eval first. */
function freeScouts(world: WorldState, heyaId: Id): Staff[] {
  const deployed = new Set(
    (world.recruitment.activeScoutMissions ?? []).map((m) => m.scoutStaffId)
  );
  const free: Staff[] = [];
  for (const staff of world.staff?.values?.() ?? []) {
    if (staff.heyaId !== heyaId || staff.role !== "scout") continue;
    if (staff.careerPhase === "retired") continue;
    if (deployed.has(staff.id)) continue;
    free.push(staff);
  }
  free.sort((a, b) => {
    const ea = deriveScoutStats(a).evaluation;
    const eb = deriveScoutStats(b).evaluation;
    if (eb !== ea) return eb - ea;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return free;
}

/**
 * Evaluate whether the heya should dispatch a scouting mission this review.
 * Returns the best-tier evaluation or null when gated or worthless.
 *
 * Inputs are the C9 decision inputs: vacancy projection, coverage bands per
 * pool, discretionary capacity, foreignPursuit posture. `rosterTargetOverride`
 * lets the kernel-side caller substitute the trait-derived policy target for
 * the canonical roster target (L4A trait-derived intent generation).
 */
export function evaluateScoutMissionDispatch(input: {
  world: WorldState;
  heya: Heya;
  oyakata: Oyakata;
  foreignPursuit: number;
  discretionaryCapacityYen: number;
  rosterTargetOverride?: number;
}): ScoutMissionEvaluation | null {
  const { world, heya, foreignPursuit, discretionaryCapacityYen } = input;

  // Hard gates — sanctioned, frozen, or scoutless stables never dispatch.
  if (heya.welfareState?.complianceState === "sanctioned") return null;
  if ((heya.welfareState?.sanctions?.recruitmentFreezeWeeks ?? 0) > 0) return null;
  const available = freeScouts(world, heya.id);
  if (available.length === 0) return null;

  const scout = available[0];
  // Quirk reachability (L4A closure): a sleeper-scout oyakata has a personal
  // eye for talent — effective confidence is two evaluation points higher
  // than the employed scout's alone, capped at perfect confidence.
  const sleeperBonus = input.oyakata.quirks?.includes("sleeper_scout") ? 0.2 : 0;
  const confidence = Math.min(1, deriveScoutStats(scout).evaluation / 10 + sleeperBonus);
  const confidenceFactor = 0.5 + 0.5 * confidence;

  const vacancies = projectVacancies12mo(world, heya, input.rosterTargetOverride);

  // Domestic quality supply across the two domestic pools.
  const hsCoverage = scoutingCoverageForPool(world, heya.id, "high_school");
  const uniCoverage = scoutingCoverageForPool(world, heya.id, "university");
  const foreignCoverage = scoutingCoverageForPool(world, heya.id, "foreign");
  const domesticSupply = hsCoverage.qualityVisible + uniCoverage.qualityVisible;

  const vacancyGap = vacancies > domesticSupply;
  const slotOpen = !foreignSlotOccupied(world, heya.id);
  const pipelineLive = heya.hadForeigner === true;
  const domesticNeed = vacancyGap;
  // DF3 — queue-capable stables keep watching the foreign pool even with
  // the slot occupied: the next exceptional prospect is worth warehousing.
  const queueCapable = !slotOpen && npcQueueCapableHeya(world, heya, input.oyakata);
  const foreignNeed = (slotOpen && (foreignPursuit >= 0.5 || pipelineLive)) || queueCapable;

  const rationale: string[] = [];
  const tierUtility = (tier: ScoutMissionTier): number | null => {
    const def = SCOUT_TIERS[tier];
    // Per-tier affordability — a stable may afford a local trip while an
    // international one is beyond its discretionary capacity.
    if (def.costYen > discretionaryCapacityYen) return null;
    const international = tier === "international";
    // Domestic-only pipelines never fly international — the blocking quirks
    // (domestic_only_traditionalist, regional_loyalist) bar the tier
    // absolutely, same as they bar foreign bids in the auction.
    if (international && FOREIGN_BID_BLOCKING_QUIRKS.some((q) => input.oyakata.quirks?.includes(q))) {
      return null;
    }
    if (international && !(foreignPursuit >= 0.5 || (slotOpen && pipelineLive) || queueCapable)) return null;

    let base = 0;
    if (vacancyGap) base += SCOUT_UTILITY_VACANCY_SUPPLY_GAP;
    if (international) {
      if (foreignNeed && foreignCoverage.band === "uncovered") {
        base += SCOUT_UTILITY_UNCOVERED_POOL;
      }
      if (slotOpen && foreignPursuit >= 0.5) {
        base += SCOUT_UTILITY_FOREIGN_PURSUIT;
      }
    } else {
      const coverage = def.pool === "high_school" ? hsCoverage : uniCoverage;
      if (domesticNeed && coverage.band === "uncovered") {
        base += SCOUT_UTILITY_UNCOVERED_POOL;
      }
      // Regional loyalists trust their home amateur networks — the local
      // trip is always a little more valuable to them (positive expression
      // of the quirk beyond its foreign bid bar).
      if (tier === "local" && input.oyakata.quirks?.includes("regional_loyalist")) {
        base += 5;
      }
    }
    return base * confidenceFactor;
  };

  const tiers: ScoutMissionTier[] = ["international", "national", "local"];
  let best: { tier: ScoutMissionTier; utility: number } | null = null;
  for (const tier of tiers) {
    const u = tierUtility(tier);
    if (u === null || u <= 0) continue;
    // Strictly-greater comparison — the iteration order IS the tiebreak
    // (international > national > local).
    if (!best || u > best.utility) best = { tier, utility: u };
  }
  if (!best) return null;

  if (vacancyGap) {
    rationale.push(
      `Vacancy projection (${vacancies}) outruns visible quality supply (${domesticSupply})`
    );
  }
  if (best.tier === "international") {
    rationale.push("Foreign pipeline pursuit justifies the long trip");
  }

  const def = SCOUT_TIERS[best.tier];
  return {
    tier: best.tier,
    scoutStaffId: scout.id,
    costYen: def.costYen,
    utility: best.utility,
    urgency: 20 + Math.min(30, vacancies * 3),
    rationale,
  };
}

/**
 * Evaluate whether the heya should HIRE scout staff — the organic channel
 * that makes the mission economy reachable. Worldgen seeds no staff
 * league-wide (the player faces the same from-scratch progression), so
 * without this evaluation no mission could ever dispatch: hiring is the
 * prerequisite investment, valuable exactly when recruitment need exists
 * and the stable can carry the hire.
 *
 * Scope decision (documented simplification): the evaluation fires only
 * when the heya employs ZERO active scouts. Multi-scout complements for
 * concurrency expansion are a later calibration item — the single-scout
 * steady state already unlocks the full mission tier table.
 */
export function evaluateScoutHiringNeed(input: {
  world: WorldState;
  heya: Heya;
  oyakata: Oyakata;
  discretionaryCapacityYen: number;
  hireCostYen: number;
  rosterTargetOverride?: number;
}): { shouldHire: boolean; rationale: string[] } {
  const { world, heya, hireCostYen, discretionaryCapacityYen } = input;
  const negative = { shouldHire: false, rationale: [] as string[] };

  // Already employed — the steady-state complement is one active scout.
  for (const staff of world.staff?.values?.() ?? []) {
    if (
      staff.heyaId === heya.id &&
      staff.role === "scout" &&
      staff.careerPhase !== "retired"
    ) {
      return negative;
    }
  }

  // Sanctioned/frozen stables cannot use a scout even if they hired one —
  // the hire would be dead capital.
  if (heya.welfareState?.complianceState === "sanctioned") return negative;
  if ((heya.welfareState?.sanctions?.recruitmentFreezeWeeks ?? 0) > 0) return negative;

  // Affordability: the hire must fit discretionary capacity — but the fee is
  // only the down payment. A mid-skill scout draws ~200-250k yen/month in
  // wages (40k + skill×30k + variance in the canonical mint); committing to
  // that recurring cost without the horizon to carry it is buying financial
  // distress, not recruitment capacity. The bar is the fee plus four months
  // of the expected wage — execution additionally enforces the operating
  // reserve, but a hire the stable cannot really carry is not a need, it's
  // a fantasy.
  const wageCommitmentYen = SCOUT_EXPECTED_MONTHLY_WAGE_YEN * SCOUT_HIRE_WAGE_HORIZON_MONTHS;
  if (hireCostYen + wageCommitmentYen > discretionaryCapacityYen) return negative;

  // Need: vacancy pressure or genuinely blind pools. Coverage is measured
  // through the heya's own perception — a stable that cannot see quality
  // supply DOES need scouting, which is exactly the fog-symmetric point.
  const vacancies = projectVacancies12mo(world, heya, input.rosterTargetOverride);
  const hsCoverage = scoutingCoverageForPool(world, heya.id, "high_school");
  const uniCoverage = scoutingCoverageForPool(world, heya.id, "university");
  const domesticSupply = hsCoverage.qualityVisible + uniCoverage.qualityVisible;
  const vacancyGap = vacancies > domesticSupply;
  const blindPools =
    hsCoverage.band === "uncovered" || uniCoverage.band === "uncovered";

  if (!vacancyGap && !blindPools) return negative;

  const rationale: string[] = [];
  if (vacancyGap) {
    rationale.push(
      `Recruitment pipeline unmanned: vacancy projection (${vacancies}) outruns visible supply (${domesticSupply}) with no scout employed`
    );
  }
  if (blindPools) {
    rationale.push("Amateur pools are unscouted — no reliable intake picture");
  }
  return { shouldHire: true, rationale };
}
