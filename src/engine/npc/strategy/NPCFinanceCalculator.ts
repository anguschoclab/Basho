/**
 * NPCFinanceCalculator.ts
 * =======================
 * Pure calculation logic for NPC financial decisions.
 * Uses NPCStrategyFramework to eliminate duplication.
 */

import type { StateImpact } from "@/engine/core/StateImpact";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { buyMyoseki } from "@/engine/governance/myosekiMarket";
import { stableSort } from "@/engine/utils/sort";
import type { OyakataArchetype } from "@/engine/types/oyakata";
import {
  StrategyContext,
  StrategyRule,
  evaluateRulesExclusive,
  TraitChecks,
} from "@/engine/npc/strategy/NPCStrategyFramework";
import { getOyakataStyleProfile } from "@/engine/npc/personas/oyakataStylePreferences";
import {
  AMBITIOUS_TRAIT_THRESHOLD,
  RISK_TAKER_TRAIT_THRESHOLD,
  RUNWAY_MONTHS_RISK_TAKER_STRATEGY,
  RUNWAY_MONTHS_STANDARD_STRATEGY,
  MYOSEKI_MAX_FUNDS_RATIO,
  STYLE_ALIGNMENT_SCORE,
} from "@/constants/engine/economy";
import { WEIGHT_JOURNEY_STALL_THRESHOLD } from "@/engine/training/WeightJourney";
import { getRikishi } from "@/engine/core/queries";
import {
  buildFinanceAssessment,
  L1_INTERIM_RESERVE_TARGET_MONTHS,
} from "@/engine/npc/cognition/stateAssessment";
import { npcDiag } from "@/engine/npc/decisionDiagnostics";

function getSortedMyosekiStocks(world: StrategyContext["world"]) {
  if (!world.economy.myosekiMarket) return [];
  return stableSort(Object.values(world.economy.myosekiMarket.stocks), (x) => x.id);
}

const BUY_MYOSEKI_RULE: StrategyRule = {
  id: "fin_buy_myoseki",
  condition: (ctx) => {
    if (!ctx.world.economy.myosekiMarket) return false;
    if (!TraitChecks.isAmbitious(AMBITIOUS_TRAIT_THRESHOLD)(ctx.oyakata)) return false;

    // L1 unified financial truth: exact canonical runway, never the
    // roster-count approximation (C2 rule 1).
    const runway = buildFinanceAssessment(ctx.world, ctx.heya.id, {
      reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
    }).runwayMonths;
    const minRunway = TraitChecks.isRiskTaker(RISK_TAKER_TRAIT_THRESHOLD)(ctx.oyakata)
      ? RUNWAY_MONTHS_RISK_TAKER_STRATEGY
      : RUNWAY_MONTHS_STANDARD_STRATEGY;

    return runway > minRunway;
  },
  action: (ctx) => {
    const builder = createImpactBuilder("fin_buy_myoseki");
    const stocks = getSortedMyosekiStocks(ctx.world);
    const styleProfile = getOyakataStyleProfile(ctx.world, ctx.oyakata);

    const prioritized = stocks
      .filter(
        (s) =>
          s.status === "available" &&
          s.askingPrice &&
          s.askingPrice < ctx.heya.funds * MYOSEKI_MAX_FUNDS_RATIO
      )
      .sort((a, b) => {
        let scoreA = 0;
        let scoreB = 0;
        if (styleProfile.preferredStyle === a.bonusType) scoreA += STYLE_ALIGNMENT_SCORE;
        if (styleProfile.preferredStyle === b.bonusType) scoreB += STYLE_ALIGNMENT_SCORE;
        return scoreB - scoreA;
      });

    if (prioritized.length > 0) {
      const stock = prioritized[0];
      builder.merge(buyMyoseki(ctx.world, ctx.oyakata.id, ctx.heya.id, stock.id));
      // Probe telemetry — non-behavioral. Collision = monthly-stack purchase
      // within 5 weeks of a weekly-channel purchase by the same heya.
      npcDiag("myoseki_monthly_buy");
      const week = ctx.world.calendar?.currentWeek ?? ctx.world.week ?? 0;
      const lastWeekly = ctx.oyakata.memory?.lastExecutedAt?.myoseki;
      if (lastWeekly !== undefined && week - lastWeekly < 5) {
        npcDiag("myoseki_collision");
      }
    }

    return builder.build();
  },
  buildEvent: () => ({
    action: "buy_myoseki",
    reasoning: "Strategic investment in stable prestige and training capability.",
  }),
  importance: "notable",
};

const PRESERVE_FUNDS_FOR_WEIGHT_JOURNEY_RULE: StrategyRule = {
  id: "fin_preserve_weight_journey",
  condition: (ctx) => {
    if (ctx.heya.funds >= WEIGHT_JOURNEY_STALL_THRESHOLD * 2) return false;
    for (const rikishiId of [...new Set(ctx.heya.rikishiIds ?? [])]) {
      const r = getRikishi(ctx.world, rikishiId);
      if (r?.weightJourney?.stalled === true) return true;
    }
    return false;
  },
  action: () => {
    return createImpactBuilder("fin_preserve_weight_journey").build();
  },
  buildEvent: () => ({
    action: "preserve_funds_weight_journey",
    reasoning: "Weight journey stalled due to low funds — preserving capital for nutrition.",
  }),
  importance: "notable",
};

const financeRules: StrategyRule[] = [PRESERVE_FUNDS_FOR_WEIGHT_JOURNEY_RULE, BUY_MYOSEKI_RULE];

// ============================================================================
// Public API
// ============================================================================

/**
 * Evaluate finance decisions for an NPC heya.
 * Returns a StateImpact describing any actions taken.
 */
export function evaluateFinanceStrategy(ctx: StrategyContext): StateImpact {
  return evaluateRulesExclusive(ctx, financeRules);
}

const FINANCE_STRATEGIES: Record<OyakataArchetype, (ctx: StrategyContext) => StateImpact> = {
  traditionalist: evaluateFinanceStrategy,
  scientist: evaluateFinanceStrategy,
  gambler: evaluateFinanceStrategy,
  nurturer: evaluateFinanceStrategy,
  tyrant: evaluateFinanceStrategy,
  strategist: evaluateFinanceStrategy,
  strict: evaluateFinanceStrategy,
  indulgent: evaluateFinanceStrategy,
};

export function getFinanceStrategy(
  archetype: OyakataArchetype
): (ctx: StrategyContext) => StateImpact {
  return FINANCE_STRATEGIES[archetype] || evaluateFinanceStrategy;
}
