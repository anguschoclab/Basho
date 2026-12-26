/**
 * phase01_week_economy.ts
 * ========================
 * Pipeline Phase 1 (Weekly) — Weekly finances (salaries, koenkai, facilities, staff).
 */

import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { RUNWAY_INFINITE_SENTINEL } from "@/constants/engine/economic";
import { WEEKS_PER_MONTH } from "@/constants/engine/calendar";
import {
  calculateHeyaWeeklyFinances,
  runwayMonthsToBand,
} from "@/engine/economy/FinanceCalculator";

export function phase01_week_economy(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_economy");

  // Process weekly finances for each heya
  for (const [id, heya] of world.heyas) {
    const financeResult = calculateHeyaWeeklyFinances(heya, world);
    // Publication ordering: the public runway band reflects the post-settlement
    // position (nextFunds), not the pre-update funds the calculator's legacy
    // runwayMonths field derives from — consistent with the monthly sync in
    // phase05_monthly_boundary, which already bands post-update funds.
    // Banding pre-update funds systematically lagged the publication by one
    // week of net cashflow (measured drift 0.15–0.78 months at band boundaries).
    const monthlyBurn = financeResult.totalBurn * WEEKS_PER_MONTH;
    const settledRunwayMonths =
      monthlyBurn > 0 ? financeResult.nextFunds / monthlyBurn : RUNWAY_INFINITE_SENTINEL;
    builder.updateHeya(id, {
      funds: financeResult.nextFunds,
      runwayBand: runwayMonthsToBand(settledRunwayMonths),
    });
  }

  return builder.build();
}
