import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { planHeirLoans } from "@/engine/legacy/heirLoans";

/**
 * Year-boundary oyakata bookkeeping — MUST resolve as its own pipeline step
 * BEFORE phase06_yearly_boundary: DynastyService.tickSuccessionCheck reads
 * `world` (the phase input), not the queued impact, so oyakata aging and
 * heir loans merged inside phase06 would be invisible to the check they
 * serve (v10 audit: every exit landed at 66 because the check saw last
 * year's age; and a loaned heir has to already be a roster member to count
 * as eligible).
 */
export function phase06_oyakata_prep(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase06_oyakata_prep");
  if (!world.transientContext?.boundaries?.yearBoundary) return builder.build();

  // Oyakata Avatar Aging & Tenure — resolves before the 65-rule check so a
  // master's mandatory exit lands on the year he turns 65, not 66.
  ageOyakata(builder, world);

  builder.merge(planHeirLoans(world));

  return builder.build();
}

function ageOyakata(builder: ImpactBuilder, world: WorldState): void {
  if (!world.oyakata) return;
  for (const [id, o] of world.oyakata) {
    const updated: Partial<typeof o> = {
      age: o.age + 1,
      yearsInCharge: (o.yearsInCharge ?? 0) + 1,
    };

    builder.updateOyakata(id, updated);
  }
}
