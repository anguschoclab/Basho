import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata, OyakataArchetype } from "@/engine/types/oyakata";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { perceivedTalentSeed } from "@/engine/recruitment/perceivedTalent";
import { MONTHS_PER_YEAR } from "@/constants/engine/calendar";
import {
  buildFinanceAssessment,
  L1_INTERIM_RESERVE_TARGET_MONTHS,
} from "@/engine/npc/cognition/stateAssessment";
import {
  RECRUITMENT_BASE_RISK_MODIFIER,
  RECRUITMENT_AMBITION_THRESHOLD_RISK,
  RECRUITMENT_RISK_THRESHOLD_RISK,
  RECRUITMENT_RISK_TAKER_BONUS,
  RECRUITMENT_AMBITION_THRESHOLD_SIZE,
  RECRUITMENT_AMBITIOUS_SIZE_BONUS,
  RECRUITMENT_TRADITION_THRESHOLD_SIZE,
  RECRUITMENT_TRADITIONALIST_SIZE_BONUS,
  RECRUITMENT_BASE_MULTIPLIER,
  RECRUITMENT_SPITE_PREMIUM_MULTIPLIER,
  RECRUITMENT_MIN_BID,
} from "@/constants/engine/economy";
import { LOAN_ISSUANCE_THRESHOLD } from "@/constants/engine/economic";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";

interface RecruitmentStrategy {
  evaluateVacancies: (
    world: WorldState,
    heya: Heya,
    oyakata: Oyakata
  ) => { impact: StateImpact; count: number };
  /**
   * The stable's ceiling bid for a candidate.
   * `noiseSpread` is the caller-hoisted `scoutNoiseSpreadForHeya` value —
   * hot loops (fillVacanciesForNPCWithBidding) compute it once per heya so
   * the heya×candidate scan doesn't re-derive scouting state per pair.
   * Omit to derive it from the world (single-bid callers, tests).
   */
  calculateMaxBid: (
    world: WorldState,
    heya: Heya,
    oyakata: Oyakata,
    candidateId: string,
    rivalHeyaId?: string,
    noiseSpread?: number
  ) => number;
}

/**
 * Calculates a sustainable max bid based on yearly runway.
 */
function calculateRunwayAwareMaxBid(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  baseMultiplier: number
): number {
  // L1 unified financial truth: exact canonical burn, never the roster-count
  // approximation (C2 rule 1).
  const monthlyBurn = buildFinanceAssessment(world, heya.id, {
    reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
  }).monthlyBurn;
  const yearlyBurn = monthlyBurn * MONTHS_PER_YEAR;
  const surplus = Math.max(0, heya.funds - yearlyBurn);

  // Ambitious/Risk-Takers use more of their surplus
  let riskMod = RECRUITMENT_BASE_RISK_MODIFIER;
  if (oyakata.traits.starBias > RECRUITMENT_AMBITION_THRESHOLD_RISK)
    riskMod += RECRUITMENT_RISK_TAKER_BONUS;
  if (oyakata.traits.riskTolerance > RECRUITMENT_RISK_THRESHOLD_RISK)
    riskMod += RECRUITMENT_RISK_TAKER_BONUS;

  return surplus * riskMod * baseMultiplier;
}

// @keep-export DefaultRecruitmentStrategy — live via same-file/dispatch call or public API contract
export const DefaultRecruitmentStrategy: RecruitmentStrategy = {
  evaluateVacancies(
    _world: WorldState,
    heya: Heya,
    oyakata: Oyakata
  ): { impact: StateImpact; count: number } {
    const builder = createImpactBuilder("evaluateVacancies");
    const freezeWeeks = heya.welfareState?.sanctions?.recruitmentFreezeWeeks ?? 0;
    if (freezeWeeks > 0) return { impact: builder.build(), count: 0 };

    // Organic appetite aims at the stable's own roster target (real-2026
    // per-heya size), nudged by personality — ambitious masters overreach,
    // traditionalist masters carry a couple extra deshi.
    let targetSize = getHeyaRosterTarget(heya);
    if (oyakata.traits.starBias > RECRUITMENT_AMBITION_THRESHOLD_SIZE)
      targetSize += RECRUITMENT_AMBITIOUS_SIZE_BONUS;
    if (oyakata.traits.identityRigidity > RECRUITMENT_TRADITION_THRESHOLD_SIZE)
      targetSize += RECRUITMENT_TRADITIONALIST_SIZE_BONUS;

    const currentSize = (heya.rikishiIds ?? []).length;

    // Insolvency freezes intake — but only at the JSA-critical tier
    // (LOAN_ISSUANCE_THRESHOLD): a stable ¥1-4M in the red still signs
    // recruits (transient dips are common league-wide), while a critical
    // one can't cover stipends or signing bonuses. Same posture as a
    // welfare recruitment-freeze sanction; skeleton rosters keep a rescue
    // path so a dying stable isn't forced to fold.
    if (heya.funds < LOAN_ISSUANCE_THRESHOLD && currentSize >= 6) {
      return { impact: builder.build(), count: 0 };
    }

    const count = Math.max(0, targetSize - currentSize);

    return { impact: builder.build(), count };
  },

  calculateMaxBid(world, heya, oyakata, candidateId, rivalHeyaId, noiseSpread) {
    let maxBid = calculateRunwayAwareMaxBid(world, heya, oyakata, RECRUITMENT_BASE_MULTIPLIER);

    // Talent premium: scale bid 0.5x–1.5x by the stable's SCOUTED ESTIMATE of the
    // candidate's talentSeed (not the true value — see perceivedTalent.ts) so
    // high-potential prospects trigger competitive bidding wars between stables,
    // without the richest stable always identifying the objectively best prospect.
    const candidate = candidateId
      ? world.recruitment.talentPool?.candidates?.[candidateId]
      : undefined;
    const talentSeed = candidate ? perceivedTalentSeed(world, heya.id, candidate, noiseSpread) : 50;
    const talentMult = 0.5 + talentSeed / 100;
    maxBid *= talentMult;

    // Spite Premium — C1 fold: the legacy "Vindictive" temperament keys on
    // high rivalrySensitivity (>= 0.70, plan-exact).
    if (rivalHeyaId && (oyakata.rivalrySensitivity ?? 0.5) >= 0.7) {
      maxBid *= RECRUITMENT_SPITE_PREMIUM_MULTIPLIER;
    }

    return Math.max(RECRUITMENT_MIN_BID, maxBid); // Minimum bid of 5m
  },
};

const RECRUITMENT_STRATEGIES: Record<OyakataArchetype, RecruitmentStrategy> = {
  traditionalist: DefaultRecruitmentStrategy,
  scientist: DefaultRecruitmentStrategy,
  gambler: DefaultRecruitmentStrategy,
  nurturer: DefaultRecruitmentStrategy,
  tyrant: DefaultRecruitmentStrategy,
  strategist: DefaultRecruitmentStrategy,
  strict: DefaultRecruitmentStrategy,
  indulgent: DefaultRecruitmentStrategy,
};

export function getRecruitmentStrategy(archetype: OyakataArchetype): RecruitmentStrategy {
  return RECRUITMENT_STRATEGIES[archetype] || DefaultRecruitmentStrategy;
}
