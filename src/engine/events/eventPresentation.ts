/**
 * eventPresentation.ts
 * =====================
 * Central presentation policy for impact-queued engine events.
 *
 * Producers log structured data and often no title/summary. Before this
 * module, ImpactResolver fell back to humanizing the event TYPE — hundreds
 * of player-visible events rendered as literally "Lifecycle Event |
 * Lifecycle Event." and every event defaulted to importance "notable",
 * which defeated the feed's minImportance filter (the firehose).
 *
 * This policy derives factual, entity-aware titles/summaries from the
 * event's structured data (type + status/incident), and calibrates default
 * importance per type+status: rare career/world events are notable for
 * everyone; routine stable-management events are notable only for the
 * player heya; everything else falls back to minor.
 *
 * Deliberately deterministic — no rng, no BardEngine. These are factual
 * one-liners, not flavor prose.
 */

import type { WorldState } from "@/engine/types/world";
import type { EventImportance, NarrativeContext } from "@/engine/types/events";
import { enrichEventContext } from "@/engine/events/domains/context";
import type { Id } from "@/engine/types/common";

export interface EventPresentation {
  title: string;
  summary: string;
}

/** Human labels for rikishi request machine keys — never render the raw key. */
const REQUEST_TYPE_LABELS: Record<string, string> = {
  request_rest: "rest",
  request_intensity: "a training-intensity change",
  seek_transfer: "a transfer",
  retirement_consideration: "retirement consideration",
  mentor_request: "a mentor",
  tactic_dispute: "a tactic change",
};

function requestLabel(requestType: unknown): string {
  if (typeof requestType !== "string") return "a request";
  return REQUEST_TYPE_LABELS[requestType] ?? "a request";
}

function shikonaOf(world: WorldState, id: unknown): string | undefined {
  if (typeof id !== "string") return undefined;
  const r = world.rikishi.get(id as Id);
  return r?.shikona || r?.name || undefined;
}

function heyaNameOf(world: WorldState, id: unknown): string | undefined {
  if (typeof id !== "string") return undefined;
  return world.heyas.get(id as Id)?.name;
}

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

function presentLifecycle(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const ctx = enrichEventContext(world, data);
  const status = typeof data.status === "string" ? data.status : "";
  const shikona = (ctx.shikona as string) ?? (typeof data.shikona === "string" ? data.shikona : undefined);
  const heyaName = (ctx.heya as string) ?? heyaNameOf(world, data.heyaId);
  const name = shikona ?? "A rikishi";

  switch (status) {
    case "mentor_assigned": {
      const mentorName = shikonaOf(world, data.mentorId) ?? "a senior stablemate";
      return {
        title: `${name} — Mentor Assigned`,
        summary: `${name} is now training under ${mentorName}'s guidance.`,
      };
    }
    case "sparring_pair_assigned": {
      const aName = shikonaOf(world, data.aId) ?? name;
      const bName = shikonaOf(world, data.bId) ?? "a stablemate";
      return {
        title: `Sparring pairing — ${aName} & ${bName}`,
        summary: `${aName} and ${bName} are now regular sparring partners.`,
      };
    }
    case "injury":
    case "injury_bout": {
      const weeks = typeof data.score === "number" && data.score > 0 ? ` — out for roughly ${data.score} week${data.score === 1 ? "" : "s"}` : "";
      return {
        title: `${name} — Injury`,
        summary: `${name} has suffered an injury${weeks}.`,
      };
    }
    case "injury_aggravated":
      return { title: `${name} — Injury Worsens`, summary: `${name}'s injury has been aggravated.` };
    case "recovery":
      return { title: `${name} — Recovery`, summary: `${name} has recovered and returns to full training.` };
    case "illness_diagnosis":
      return { title: `${name} — Illness`, summary: `${name} has been diagnosed with a serious illness.` };
    case "illness_worsens":
      return { title: `${name} — Illness Worsens`, summary: `${name}'s illness has taken a turn for the worse.` };
    case "illness_recovery":
      return { title: `${name} — Illness Recovery`, summary: `${name} has recovered from illness.` };
    case "withdrawn_kyujo":
      return { title: `${name} — Kyujo`, summary: `${name} has withdrawn (kyujo) and will miss upcoming bouts.` };
    case "treated":
      return { title: `${name} — Treatment`, summary: `${name} received medical treatment.` };
    case "request_granted":
    case "request_denied": {
      const verdict = status === "request_granted" ? "granted" : "denied";
      return {
        title: `${name} — Request ${verdict === "granted" ? "Granted" : "Denied"}`,
        summary: `${name}'s request for ${requestLabel(data.requestType)} was ${verdict}.`,
      };
    }
    case "retirement":
    case "retired": {
      const wins = typeof data.careerWins === "number" ? ` with ${data.careerWins} career wins` : "";
      return {
        title: `${name} — Intai`,
        summary: `${name} has announced their retirement (intai)${wins}.`,
      };
    }
    case "deceased":
      return { title: `${name} — Passing`, summary: `${name} has passed away.` };
    case "hof_induction":
      return { title: `${name} — Hall of Fame`, summary: `${name} has been inducted into the Hall of Fame.` };
    case "hof_eligible":
      return { title: `${name} — Hall of Fame Eligible`, summary: `${name} is now eligible for the Hall of Fame.` };
    case "wins_milestone":
      return { title: `${name} — Career Milestone`, summary: `${name} has reached a career wins milestone.` };
    case "iron_man_streak":
      return { title: `${name} — Iron Man`, summary: `${name}'s consecutive-appearance streak continues.` };
    case "elder_stock_acquired":
      return { title: `${name} — Elder Stock`, summary: `${name} has acquired elder stock (toshiyori kabu).` };
    case "stable_founded":
      return {
        title: `${heyaName ?? "A new stable"} Founded`,
        summary: `${heyaName ?? "A new stable"} has been founded.`,
      };
    case "oyakata_promotion":
      return {
        title: `New leadership at ${heyaName ?? "the stable"}`,
        summary: `A new oyakata takes command at ${heyaName ?? "the stable"}.`,
      };
    case "naturalization":
      return { title: `${name} — Naturalization`, summary: `${name} has been granted Japanese citizenship.` };
    case "transferred":
      return {
        title: `${name} — Transfer`,
        summary: `${name} has transferred${heyaName ? ` to ${heyaName}` : " to a new stable"}.`,
      };
    case "bloodline_registered":
      return { title: `Bloodline registered`, summary: `A new rikishi bloodline has been registered.` };
    case "origin_first":
      return { title: `${name} — First of their origin`, summary: `${name} is the first sekitori from their home region.` };
    case "historic_achievement": {
      const incident = typeof data.incident === "string" ? data.incident.replace(/_/g, " ") : "a historic achievement";
      return { title: `${name} — Historic Achievement`, summary: `${name} has accomplished ${incident}.` };
    }
    case "exhibition_rivalry_seeded":
      return { title: `Exhibition rivalry seeded`, summary: `A rivalry was kindled on the exhibition tour.` };
    case "sansho_ceremony":
      return { title: `Sansho ceremony`, summary: `The special prizes are conferred.` };
    default:
      return null;
  }
}

function presentAward(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const ctx = enrichEventContext(world, data);
  const shikona = (ctx.shikona as string) ?? (typeof data.shikona === "string" ? data.shikona : undefined);
  const name = shikona ?? "A rikishi";
  const status = typeof data.status === "string" ? data.status : "";

  switch (status) {
    case "kensho": {
      const envelopes = typeof data.envelopes === "number" ? data.envelopes : undefined;
      const money = typeof data.kensho === "number" ? data.kensho : undefined;
      const envText = envelopes !== undefined ? `${envelopes} kensho envelope${envelopes === 1 ? "" : "s"}` : "kensho envelopes";
      const moneyText = money !== undefined ? ` (¥${money.toLocaleString("en-US")})` : "";
      return {
        title: `${name} — Kensho`,
        summary: `${name} collected ${envText}${moneyText}.`,
      };
    }
    case "special_prize": {
      const regimen = typeof data.regimen === "string" ? data.regimen : "a special prize";
      return {
        title: `${name} — ${regimen}`,
        summary: `${name} receives ${regimen}.`,
      };
    }
    default:
      if (shikona) {
        return { title: `${name} — Award`, summary: `${name} receives an award.` };
      }
      return null;
  }
}

function presentStrategyShift(world: WorldState, data: NarrativeContext): EventPresentation {
  const heyaName = heyaNameOf(world, data.heyaId) ?? "A stable";
  const intensity = typeof data.intensity === "string" ? data.intensity : undefined;
  const reasoning = typeof data.reasoning === "string" ? data.reasoning : undefined;
  const planId = typeof data.planId === "string" ? data.planId : undefined;

  const target = intensity ?? planId ?? "a new approach";
  const base = intensity
    ? `${heyaName} moves to ${intensity} training.`
    : `${heyaName} shifts toward ${target}.`;
  return {
    title: `${heyaName} shifts to ${target}`,
    summary: reasoning ? `${base} ${reasoning}` : base,
  };
}

/**
 * Derive factual, entity-aware presentation for an impact-queued event.
 * Returns null when no specific mapping exists — the resolver then falls
 * back to its entity-aware generic, never the bare humanized type when
 * entities can be resolved.
 */
export function presentEvent(
  world: WorldState,
  type: string,
  data: NarrativeContext
): EventPresentation | null {
  switch (type) {
    case "LIFECYCLE_EVENT":
      return presentLifecycle(world, data);
    case "AWARD_CONFERRED":
      return presentAward(world, data);
    case "STRATEGY_SHIFT":
      return presentStrategyShift(world, data);
    default:
      return null;
  }
}

/**
 * Default importance when the producer did not specify one.
 *
 * Calibration: rare career/world events are notable for everyone; routine
 * stable-management noise is notable only for the player's heya; request
 * outcomes are notable regardless (rikishi agency is a core system the
 * player should observe); everything else — and every unknown type —
 * falls back to minor. Producers can always opt in explicitly.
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
      if (ROUTINE.has(status)) return isPlayer ? "notable" : "minor";
      return isPlayer ? "notable" : "minor";
    }
    case "AWARD_CONFERRED": {
      if (status === "special_prize") return "notable";
      return isPlayer ? "notable" : "minor";
    }
    case "STRATEGY_SHIFT":
      return isPlayer ? "notable" : "minor";
    default:
      return "minor";
  }
}
