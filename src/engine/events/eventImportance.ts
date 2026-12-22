/**
 * eventImportance.ts
 * =====================
 * Default importance calibration for impact-queued engine events — APPLY-SIDE.
 *
 * Split out of the pre-relocation eventPresentation.ts in D4 Phase 1: the
 * presentation policy moved to the presenter layer (text is render-resolved
 * now), but importance remains frozen at apply time — it is simulation-relevant
 * data (feed filtering, memory importance), not prose. Reads the live world
 * only for the playerHeyaId ownership check, which is stable within a world.
 */

import type { WorldState } from "@/engine/types/world";
import type { EventImportance, NarrativeContext } from "@/engine/types/events";

/** Statuses marking rare, world-significant career/institution events. */
const CAREER_SIGNIFICANT = new Set([
  "retirement",
  "retired",
  "deceased",
  "hof_induction",
  "hof_eligible",
  "stable_founded",
  "oyakata_promotion",
  "elder_stock_acquired",
  "naturalization",
  "historic_achievement",
  "wins_milestone",
  "iron_man_streak",
  "origin_first",
]);

/** Routine stable-management statuses — noise unless they concern the player. */
const ROUTINE = new Set([
  "mentor_assigned",
  "sparring_pair_assigned",
  "treated",
  "withdrawn_kyujo",
  "injury",
  "injury_bout",
  "injury_aggravated",
  "recovery",
  "illness_diagnosis",
  "illness_worsens",
  "illness_recovery",
]);

/** Acute injury statuses whose importance scales with threaded severity. */
const ACUTE_INJURY_STATUSES = new Set(["injury", "injury_bout", "injury_aggravated"]);

/**
 * Normalize event severity for importance scaling. Only the acute vocabulary
 * counts — "none" (injury-domain for no acute injury), missing, and unknown
 * values yield no usable severity and must never inflate importance.
 */
function acuteSeverity(data: NarrativeContext): "minor" | "moderate" | "serious" | "critical" | undefined {
  const sev = data.severity;
  if (sev === "minor" || sev === "moderate" || sev === "serious" || sev === "critical") return sev;
  return undefined;
}

/**
 * Default importance when the producer did not specify one.
 *
 * Calibration: rare career/world events are notable for everyone; routine
 * stable-management noise is notable only for the player's heya; request
 * outcomes are notable regardless (rikishi agency is a core system the
 * player should observe); everything else — and every unknown type —
 * falls back to minor. Producers can always opt in explicitly.
 *
 * Acute injuries scale with threaded severity: serious/critical are major
 * for everyone (a rival's wrecked knee is strategically relevant intelligence),
 * moderate is notable for everyone, while minor — and events carrying no
 * usable severity — stay ownership-scoped so the feed does not fill with
 * every NPC strain.
 */
export function defaultImportanceFor(
  world: WorldState,
  type: string,
  data: NarrativeContext
): EventImportance {
  const heyaId = typeof data.heyaId === "string" ? data.heyaId : undefined;
  const isPlayer = heyaId !== undefined && heyaId === world.playerHeyaId;
  const status = typeof data.status === "string" ? data.status : "";

  switch (type) {
    case "LIFECYCLE_EVENT": {
      if (status === "request_granted" || status === "request_denied") return "notable";
      if (CAREER_SIGNIFICANT.has(status)) return "notable";
      if (ACUTE_INJURY_STATUSES.has(status)) {
        const severity = acuteSeverity(data);
        if (severity === "serious" || severity === "critical") return "major";
        if (severity === "moderate") return "notable";
        return isPlayer ? "notable" : "minor";
      }
      if (ROUTINE.has(status)) return isPlayer ? "notable" : "minor";
      return isPlayer ? "notable" : "minor";
    }
    case "AWARD_CONFERRED": {
      if (status === "special_prize") return "notable";
      return isPlayer ? "notable" : "minor";
    }
    case "STRATEGY_SHIFT":
      return isPlayer ? "notable" : "minor";
    case "BOUT_RESOLVED":
      // Bout producers set importance explicitly from match intensity; the
      // default only backstops producer paths that omit it.
      return isPlayer ? "notable" : "minor";
    case "RETIREMENT_ANNOUNCED":
      return "notable";
    case "DEGEIKO_SCHEDULED":
    case "DEGEIKO_COMPLETED":
      return isPlayer ? "notable" : "minor";
    case "POLITICAL_FAVOR_REDEEMED":
      return isPlayer ? "notable" : "minor";
    case "BASHO_STATUS": {
      // Day-advance telemetry is plumbing, not news; call-ups are real movement.
      const s = typeof data.status === "string" ? data.status : "";
      if (s === "day_advanced") return "minor";
      return isPlayer ? "notable" : "minor";
    }
    case "WELFARE_COMPLIANCE":
      return isPlayer ? "notable" : "minor";
    case "MEDICAL_REPORT":
      return isPlayer ? "notable" : "minor";
    case "FACILITY_UPGRADED":
      return isPlayer ? "notable" : "minor";
    case "SANSHO_CONDITIONAL":
      return "notable";
    case "RIVALRY_HEAT_SPIKE":
      return "notable";
    default:
      return "minor";
  }
}
