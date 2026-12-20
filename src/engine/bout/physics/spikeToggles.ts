/**
 * spikeToggles.ts — TEMPORARY D13 mechanism-spike experiment toggles.
 *
 * ⚠ Spike scaffolding, not production configuration. Every toggle defaults to
 * the current production behavior (all flags off / scale 1), so the default
 * path is byte-identical to pre-spike physics. The spike harness
 * (scripts/measure/spike-d13.ts) flips these to measure one mechanism lever
 * at a time against fixed seeds. Phase D removes this module and lands the
 * chosen mechanisms as the only code path — do not ship flag branches.
 *
 * Lever map (evidence order per the validated D13 plan):
 *   L1 orderBoundaryFirst   boundary check precedes fall check in outcomes
 *   L2 beltEffectiveDrive   signed effective torque drives belt displacement
 *   L3 sharedTranslation    displacement splits between winner and loser
 *   L4 instabilityRecovery  cog erodes when pressure reverses (ratio < 1)
 *   L5 glancingCogFalloff   off-axis falloff also applies to destabilization
 *   L6 noTorqueTeleport     remove the center-ring torque crisis trigger
 *   L7 dynamicCrisisPressure  crisis pressure/toe from live battle state
 *   L8 multiTickEscape      hold/pivot escape model, no sub-threshold death
 */
export const SPIKE = {
  orderBoundaryFirst: false,
  beltEffectiveDrive: false,
  sharedTranslation: false,
  instabilityRecovery: false,
  glancingCogFalloff: false,
  noTorqueTeleport: false,
  dynamicCrisisPressure: false,
  multiTickEscape: false,

  // Sizing knobs (multipliers on current behavior; 1.0/0.0 = neutral).
  beltDisplacementScale: 1.0,
  /** Recovery erosion as a fraction of the damage rate when pressure reverses. */
  instabilityRecoveryRatio: 0.5,
  /** Share of displacement the winner shoulders in shared translation (0.5 = even split). */
  sharedTranslationWinnerShare: 0.5,
  /** L8 pivot-development rate multiplier — sizes how fast the rope pivot evolves. */
  pivotRateScale: 1.0,
  /** L8 escape-aftermath inward repositioning scale (1.0 = defender lands ~1.8m out). */
  escapeRepositionScale: 1.0,
};

export type SpikeToggles = typeof SPIKE;

/** Reset every toggle to its production-default value (test/harness hygiene). */
export function resetSpikeToggles(): void {
  SPIKE.orderBoundaryFirst = false;
  SPIKE.beltEffectiveDrive = false;
  SPIKE.sharedTranslation = false;
  SPIKE.instabilityRecovery = false;
  SPIKE.glancingCogFalloff = false;
  SPIKE.noTorqueTeleport = false;
  SPIKE.dynamicCrisisPressure = false;
  SPIKE.multiTickEscape = false;
  SPIKE.beltDisplacementScale = 1.0;
  SPIKE.instabilityRecoveryRatio = 0.5;
  SPIKE.sharedTranslationWinnerShare = 0.5;
  SPIKE.pivotRateScale = 1.0;
  SPIKE.escapeRepositionScale = 1.0;
}
