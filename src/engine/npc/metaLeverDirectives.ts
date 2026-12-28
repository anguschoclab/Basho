/**
 * metaLeverDirectives.ts — the six-canon-lever derivation (L5).
 *
 * Canon §9 lists exactly six non-training adaptation levers: recruitment
 * bias, roster size contraction/expansion, facility investment priority,
 * foreign-slot usage strategy, focus slot allocation, release/retention
 * policy. Pre-L5 only recruitment (bid family bias) was wired — plus a dead
 * scoutingBoost field. This module is the single derivation point: given a
 * committed posture + family, every consumer reads the same directive set,
 * so the six levers move together and measurably.
 *
 * Direction semantics (implementation-designed, documented):
 *  - embrace_meta expands the roster target (+1) — capture more of the meta
 *    style — and churns off-style veterans (negative release threshold).
 *  - counter_meta contracts (−1) — concentrated counter-identity — and
 *    retains for identity (positive release threshold).
 *  - Facility priority: embrace builds training ground (press the advantage
 *    in the dominant style), counter builds scouting (find the counters).
 *  - Foreign slots: seek recruits of the committed target family (meta for
 *    embrace, counter-family for counter).
 *  - Focus allocation narrows onto the committed family in both postures.
 */
import { COUNTER_FAMILY } from "@/engine/npc/ArchetypeAdaptation";

type MetaFamily = "push" | "belt" | "speed" | "trick";
type MetaPosture = "none" | "embrace_meta" | "counter_meta";

export interface MetaLeverDirectives {
  /** Lever 1 — recruitment bias: the committed target family. */
  recruitFamilyBias?: MetaFamily;
  /** Lever 2 — roster-size contraction/expansion: signed shift on the target band. */
  rosterTargetShift: number;
  /** Lever 3 — facility investment priority ordering. */
  facilityPriority?: "training" | "medical" | "scouting";
  /** Lever 4 — foreign-slot usage strategy: which family foreign recruits should serve. */
  foreignStyleTarget?: MetaFamily;
  /** Lever 5 — focus-slot allocation bias. */
  focusFamilyBias?: { family: MetaFamily; narrow: boolean };
  /** Lever 6 — release/retention policy: signed shift on the release-ordering key. */
  releaseThresholdShift: number;
  /** Scouting style targets — the scoutingBoost resurrection made concrete. */
  scoutingTargetFamily?: MetaFamily;
}

const NEUTRAL: MetaLeverDirectives = {
  rosterTargetShift: 0,
  releaseThresholdShift: 0,
};

/**
 * Exact release-policy shifts — negative churns (quicker to release),
 * positive retains. Sized to be measurable in the culling order without
 * dominating the skill term.
 */
export const META_RELEASE_SHIFT_EMBRACE = -0.5;
export const META_RELEASE_SHIFT_COUNTER = 0.5;

/**
 * Derive the six-lever directive set for a committed posture. Undefined/
 * "none" posture yields the neutral set — zero shifts, no targets.
 */
export function metaLeverDirectives(
  posture: MetaPosture | undefined,
  family: MetaFamily | undefined
): MetaLeverDirectives {
  if (!posture || posture === "none" || !family) return { ...NEUTRAL };

  const targetFamily = posture === "counter_meta" ? COUNTER_FAMILY[family] : family;
  const embrace = posture === "embrace_meta";

  return {
    recruitFamilyBias: targetFamily,
    rosterTargetShift: embrace ? 1 : -1,
    facilityPriority: embrace ? "training" : "scouting",
    foreignStyleTarget: targetFamily,
    focusFamilyBias: { family: targetFamily, narrow: true },
    releaseThresholdShift: embrace ? META_RELEASE_SHIFT_EMBRACE : META_RELEASE_SHIFT_COUNTER,
    scoutingTargetFamily: targetFamily,
  };
}
