import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { planHeirLoans } from "@/engine/legacy/heirLoans";

/**
 * Year-boundary heir loans — MUST resolve as its own pipeline step before
 * phase06_yearly_boundary: DynastyService.tickSuccessionCheck evaluates
 * eligibility against `world + its own sub-builder`, so a loan merged into
 * phase06's impact would be invisible to the check it exists to serve.
 * Injecting this phase one step earlier lands the transfer in
 * currentWorld, where findEligibleSuccessors reads the heir as a member.
 */
export function phase06_heir_loans(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase06_heir_loans");
  if (!world.transientContext?.boundaries?.yearBoundary) return builder.build();
  builder.merge(planHeirLoans(world));
  return builder.build();
}
