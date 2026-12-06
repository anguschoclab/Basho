/**
 * npcInvestment.ts
 * ================
 * NPC auto-investment in facilities.
 * Extracted from phase05_monthly_boundary.ts for modularity.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { HeyaUpdates } from "@/engine/tick/phases/monthly/types";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { computeFacilitiesBand, type FacilityAxis } from "@/engine/economy/facilities";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { DIET_COSTS } from "@/constants/engine/economic";
import { DAYS_PER_WEEK, WEEKS_PER_MONTH } from "@/constants/engine/calendar";
import {
  NPC_INVESTMENT_RUNWAY_THRESHOLD,
  MAX_FACILITY_LEVEL,
  NPC_MAX_INVESTMENT_POINTS,
  FACILITY_UPGRADE_BASE_COST,
  FACILITY_UPGRADE_COST_MULTIPLIERS,
  NPC_INVESTMENT_RESERVE_MONTHS,
} from "@/constants/engine/facilities";

export function processNpcAutoInvestment(
  world: WorldState,
  heya: Heya,
  totalExpenses: number,
  maintenance: number,
  heyaUpdates: HeyaUpdates,
  builder: ImpactBuilder
): void {
  if (heya.id !== world.playerHeyaId) {
    // Honest all-in burn: the old estimate used roster overhead + maintenance
    // only, ignoring the dominant cash costs (weekly fixed overhead, facility
    // upkeep, food) — overstating runway 4-6x, so weak stables bought facility
    // upgrades they could never afford and sank deeper into insolvency.
    const weekly = calculateHeyaWeeklyFinances(heya, world);
    const rosterCount = (heya.rikishiIds ?? []).length;
    const dietCost =
      DIET_COSTS[heya.welfareState?.activeDiet ?? "maintenance"] ?? DIET_COSTS.maintenance;
    const foodMonthly = dietCost * rosterCount * DAYS_PER_WEEK * WEEKS_PER_MONTH;
    const monthlyBurn = Math.max(
      1,
      weekly.expenses * WEEKS_PER_MONTH + foodMonthly + totalExpenses + maintenance
    );
    const currentFunds = heyaUpdates.funds ?? heya.funds ?? 0;
    const runway = currentFunds / monthlyBurn;

    if (runway > NPC_INVESTMENT_RUNWAY_THRESHOLD) {
      const facilities = heya.facilities;
      const axes: FacilityAxis[] = ["training", "recovery", "nutrition"];
      let weakestAxis: FacilityAxis = axes[0];
      if (facilities[axes[1]] < facilities[weakestAxis]) weakestAxis = axes[1];
      if (facilities[axes[2]] < facilities[weakestAxis]) weakestAxis = axes[2];

      const currentLevel = facilities[weakestAxis];

      const desiredPoints = Math.min(NPC_MAX_INVESTMENT_POINTS, MAX_FACILITY_LEVEL - currentLevel);

      if (desiredPoints > 0) {
        let upgradeCost = 0;
        let points = 0;

        for (let i = 0; i < desiredPoints; i++) {
          const level = currentLevel + i;
          let cost = FACILITY_UPGRADE_BASE_COST;
          if (level >= FACILITY_UPGRADE_COST_MULTIPLIERS.LEVEL_40)
            cost = FACILITY_UPGRADE_BASE_COST * FACILITY_UPGRADE_COST_MULTIPLIERS.MULTIPLIER_40;
          if (level >= FACILITY_UPGRADE_COST_MULTIPLIERS.LEVEL_60)
            cost = FACILITY_UPGRADE_BASE_COST * FACILITY_UPGRADE_COST_MULTIPLIERS.MULTIPLIER_60;
          if (level >= FACILITY_UPGRADE_COST_MULTIPLIERS.LEVEL_80)
            cost = FACILITY_UPGRADE_BASE_COST * FACILITY_UPGRADE_COST_MULTIPLIERS.MULTIPLIER_80;

          // Post-spend reserve: the runway gate above is evaluated BEFORE
          // investing, but the old affordability test spent down to zero —
          // a heya could convert its entire cash buffer into facilities in
          // one month and then insolvent itself on the next ordinary bill.
          // Investment is discretionary, so it only happens with cash that
          // is truly surplus to the reserve floor.
          const reserve = monthlyBurn * NPC_INVESTMENT_RESERVE_MONTHS;
          if (currentFunds - (upgradeCost + cost) >= reserve) {
            upgradeCost += cost;
            points++;
          } else {
            break;
          }
        }

        if (points > 0 && upgradeCost > 0) {
          heyaUpdates.funds = currentFunds - upgradeCost;
          heyaUpdates.facilities = {
            ...facilities,
            [weakestAxis]: Math.min(MAX_FACILITY_LEVEL, currentLevel + points),
          };
          heyaUpdates.facilitiesBand = computeFacilitiesBand({
            ...heya,
            facilities: heyaUpdates.facilities,
          });
          builder.logEvent(
            "FACILITY_UPGRADED",
            "facility",
            {
              heyaname: heya.name,
              axis: weakestAxis,
              from: currentLevel,
              to: currentLevel + points,
              cost: upgradeCost,
            },
            { heyaId: heya.id, importance: "notable" }
          );
        }
      }
    }
  }
}
