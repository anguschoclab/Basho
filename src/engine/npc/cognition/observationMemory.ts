/**
 * L6/C8 — observation consumers (exact contract: "observations become
 * inputs"). Pre-L6 the consolidation output was write-only decorative memory;
 * the contract binds each written type to a concrete decision consumer:
 *
 *  - incident observations (rivalry/governance categories) → weight the
 *    rivalry escalation and governance response evaluators — the oyakata
 *    remembers being wronged after the immediate event scrolls off.
 *  - perception observations (runway distress) → trend detection: a single
 *    improving week does not confirm recovery while distress is still
 *    remembered — trajectory confirmation requires the memory to fade.
 *  - alignment observations (morale collapse) → culture intents: remembered
 *    morale instability lowers the cultural-intervention threshold.
 *
 * Memory semantics vs echo: the memory value is incidents from PAST weeks
 * that have scrolled out of the immediate event scan — the current week's
 * incidents already reach the evaluators through live perception, so the
 * weighting window deliberately EXCLUDES the current week (no double-count).
 *
 * `plan_change` was never written by any consolidation path — removed from
 * the observation type union per the contract's no-decorative-memory rule.
 */
import type { OyakataObservation } from "@/engine/npc/types";

/** Recency window — incidents older than this many weeks stop weighting. */
export const INCIDENT_MEMORY_WINDOW_WEEKS = 12;
/** Distress memory horizon for trajectory confirmation. */
export const DISTRESS_MEMORY_WINDOW_WEEKS = 8;
/** Morale-collapse memory horizon for culture activation. */
export const ALIGNMENT_MEMORY_WINDOW_WEEKS = 8;

/** Exact weight caps — documented calibration anchors, not derived. */
export const RIVALRY_INCIDENT_UTILITY_CAP = 15;
export const GOVERNANCE_INCIDENT_UTILITY_CAP = 12;

const RIVALRY_EVENT_HINTS = ["rival", "upset", "kinboshi", "grudge", "bout"];
// "compliance" included deliberately: WELFARE_COMPLIANCE incidents are JSA
// governance-pressure memory — without it the welfare-category incident write
// path had no consumer (the C8 consume-or-delete contract).
const GOVERNANCE_EVENT_HINTS = ["ruling", "scandal", "sanction", "discipline", "fine", "warning", "compliance"];

function inWindow(obs: OyakataObservation, weekNow: number, windowWeeks: number): boolean {
  // memory, not echo: strictly before the current week, within the window.
  return obs.tick < weekNow && obs.tick >= weekNow - windowWeeks;
}

function recencyScaled(obs: OyakataObservation, weekNow: number, windowWeeks: number): number {
  const age = weekNow - obs.tick;
  const freshness = 1 - age / windowWeeks; // 1 → this-past week, →0 at horizon
  return (obs.importance / 10) * freshness;
}

export interface IncidentMemoryWeights {
  /** additive utility weight for rivalry escalation intents, capped */
  rivalryUtility: number;
  /** additive utility weight for governance response intents, capped */
  governanceUtility: number;
  /** contributing incident counts (telemetry/testing) */
  rivalryIncidents: number;
  governanceIncidents: number;
}

/**
 * Scan remembered incident observations and produce the evaluator weights.
 * Classification by event-type hint — the incident record carries the
 * structured eventType/eventData of its source event.
 */
export function incidentMemoryWeights(
  observations: OyakataObservation[] | undefined,
  weekNow: number
): IncidentMemoryWeights {
  let rivalry = 0;
  let governance = 0;
  let rivalryIncidents = 0;
  let governanceIncidents = 0;
  for (const obs of observations ?? []) {
    if (obs.type !== "incident") continue;
    if (!inWindow(obs, weekNow, INCIDENT_MEMORY_WINDOW_WEEKS)) continue;
    const hint = (obs.eventType ?? "").toLowerCase();
    const weight = recencyScaled(obs, weekNow, INCIDENT_MEMORY_WINDOW_WEEKS);
    if (RIVALRY_EVENT_HINTS.some((h) => hint.includes(h))) {
      rivalry += weight * 6; // 6 utility per full-importance fresh incident
      rivalryIncidents++;
    }
    if (GOVERNANCE_EVENT_HINTS.some((h) => hint.includes(h))) {
      governance += weight * 5;
      governanceIncidents++;
    }
  }
  return {
    rivalryUtility: Math.min(RIVALRY_INCIDENT_UTILITY_CAP, Math.round(rivalry)),
    governanceUtility: Math.min(GOVERNANCE_INCIDENT_UTILITY_CAP, Math.round(governance)),
    rivalryIncidents,
    governanceIncidents,
  };
}

/**
 * Trajectory confirmation: when distress observations persist in memory, a
 * nominally-improving trajectory is NOT yet confirmed — the oyakata has been
 * burned and needs the memory to fade before believing the recovery. Returns
 * the memory-adjusted trajectory. Exact rule: improving + remembered distress
 * → "stable" (never worsening — the improvement is real, just unconfirmed).
 */
export function confirmTrajectoryWithMemory<T extends string>(
  trajectory: T,
  observations: OyakataObservation[] | undefined,
  weekNow: number
): T {
  if (trajectory !== ("improving" as T)) return trajectory;
  const remembered = (observations ?? []).some(
    (obs) => obs.type === "perception" && inWindow(obs, weekNow, DISTRESS_MEMORY_WINDOW_WEEKS)
  );
  return remembered ? ("stable" as T) : trajectory;
}

/**
 * Culture-intent activation weight: remembered morale-collapse alignment
 * observations lower the threshold for cultural intervention. Returns an
 * additive weight in tradition units (0..0.2) — applied against the
 * tradition gate in the culture agent, documented exact scaling.
 */
export function cultureMemoryWeight(
  observations: OyakataObservation[] | undefined,
  weekNow: number
): number {
  let weight = 0;
  for (const obs of observations ?? []) {
    if (obs.type !== "alignment") continue;
    if (!inWindow(obs, weekNow, ALIGNMENT_MEMORY_WINDOW_WEEKS)) continue;
    weight += recencyScaled(obs, weekNow, ALIGNMENT_MEMORY_WINDOW_WEEKS) * 0.1;
  }
  return Math.min(0.2, weight);
}
