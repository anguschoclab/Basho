/**
 * cognitionLegibility.ts — C13 decision-explanation projection (L7).
 *
 * Every surfaced material NPC decision answers four questions in qualitative
 * language:
 *   1. what was perceived — assessment band labels + public facts only;
 *   2. what was attempted — action kind + target in world vocabulary;
 *   3. what constraint mattered — plain-language reasons (reserve floor,
 *      cooldown, attention, sanctions);
 *   4. what happened since — attribution outcome at checkpoints with honest
 *      uncertainty ("too early to tell", "hard to isolate the cause").
 *
 * Visibility tiers:
 *   tier 1 public — actions/outcomes, always shown;
 *   tier 2 insider — motives/rationale, requires shared ichimon or a heated+
 *     heya rivalry with the viewer's stable;
 *   tier 3 never — trait numbers, exact internal utility, exact hidden
 *     metrics, exact reserve targets. `numericLeakScan` guards the boundary.
 *
 * Plan-d4440296c7a233a4 §C13 binding.
 */

import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import type { Id } from "@/engine/types/common";
import { getHeya } from "@/engine/core/queries";
import { RIVALRY_HEAT_SIMMERING_MAX } from "@/constants/engine/generation";

/* ── Visibility tiers ──────────────────────────────────────────────────── */

/**
 * Insider access (tier 2): the viewer's stable shares the target's ichimon,
 * or the two stables' rivalry runs heated+ — close enough to the inner
 * circle that motives circulate as rumor and faction gossip.
 */
export function hasInsiderAccess(world: WorldState, heyaId: Id, viewerHeyaId: Id): boolean {
  if (heyaId === viewerHeyaId) return true;
  const target = getHeya(world, heyaId);
  const viewer = getHeya(world, viewerHeyaId);
  if (target && viewer && target.ichimon && target.ichimon === viewer.ichimon) return true;
  const pairs = world.narrative?.rivalriesState?.heyaRivalryPairs ?? {};
  const key = heyaId < viewerHeyaId ? `${heyaId}|${viewerHeyaId}` : `${viewerHeyaId}|${heyaId}`;
  const pair = pairs[key];
  return (pair?.heat ?? 0) >= RIVALRY_HEAT_SIMMERING_MAX;
}

/** tier 2 with insider access, tier 1 otherwise. Tier 3 never surfaces. */
export function visibilityTierFor(world: WorldState, heyaId: Id, viewerHeyaId: Id): 1 | 2 {
  return hasInsiderAccess(world, heyaId, viewerHeyaId) ? 2 : 1;
}

/* ── Numeric-leak guard ────────────────────────────────────────────────── */

/**
 * Tier-3 leak patterns: internal numbers attached to trait/utility/reserve
 * vocabulary. Legitimate public magnitudes — yen amounts, counts of rikishi,
 * weeks, basho names — never match these; the ban is on exact internals
 * (trait values, exact utility, exact reserve targets), not on numbers in
 * the world itself.
 */
const LEAK_PATTERNS: RegExp[] = [
  /\butility\s*[=:]?\s*-?[\d.]/i,
  /\b(?:risk appetite|ambition|patience|aggression|discipline|loyalty|cunning|greed|pride|impulsiveness)\s*[=:]?\s*-?[\d.]/i,
  /\breserve target\s*[=:]?\s*-?[\d.]/i,
  /\btrait\s+\w+\s*[=:]\s*-?[\d.]/i,
  /\b(?:utility|appetite)\s+of\s+-?[\d.]/i,
];

/** true when the text is clean of tier-3 numeric leaks; false when it leaks. */
export function numericLeakScan(text: string): boolean {
  return !LEAK_PATTERNS.some((p) => p.test(text));
}

/* ── The four questions ────────────────────────────────────────────────── */

export interface DecisionExplanation {
  /** What was perceived — band labels and public facts, qualitative only. */
  perceived: string;
  /** What was attempted — action kind + target in world vocabulary. */
  attempted: string;
  /** What constraint mattered — plain language, when one did. */
  constraint?: string;
  /** What happened since — attribution outcome with honest uncertainty. */
  outcomeSince: string;
  visibilityTier: 1 | 2;
  /** Tier-2 rationale — present only with insider access. */
  rationale?: string;
}

interface ExplanationPayload {
  perceived?: string;
  constraint?: string;
  rationale?: string;
  correlationId?: string;
  outcomeAttribution?: string;
}

function humanizeAction(raw: string): string {
  return raw.replace(/_/g, " ").replace(/\s+/g, " ").trim();
}

/** Honest-uncertainty language for the outcome question — the contract verbatim. */
export function outcomeLanguage(attribution: string | undefined): string {
  switch (attribution) {
    case "consistent":
      return "early signs suggest the move is working as intended";
    case "contradicted":
      return "the results so far have not matched what was hoped";
    case "confounded":
      return "hard to isolate the cause — too much else moved at the same time";
    case "pending":
    case undefined:
    default:
      return "too early to tell what it has changed";
  }
}

/**
 * Resolve the read-time attribution for a decision through its correlation
 * id into the deciding oyakata's memory ring — outcomes evolve after
 * emission, so the honest answer is always read-time, never a stamped
 * emission-time guess. The payload's own outcomeAttribution is a fallback
 * for legacy/externally-constructed events.
 */
function resolveAttribution(
  world: WorldState,
  heyaId: Id,
  payload: ExplanationPayload,
  domain?: string
): string | undefined {
  if (payload.correlationId) {
    const heya = getHeya(world, heyaId);
    const oyakataId = heya?.oyakataId;
    const oyakata = oyakataId ? world.oyakata?.get?.(oyakataId) : undefined;
    const ring = oyakata?.memory?.actionOutcomes ?? [];
    // The correlation id is per-REVIEW — several intents can execute in one
    // review and each writes its own record. Match the domain too, or the
    // outcome answer for a sponsor decision could read a training intent's
    // attribution — a wrong-answer leak worse than uncertainty.
    const record = ring.find(
      (r) => r.correlationId === payload.correlationId && (!domain || r.domain === domain)
    );
    if (record) {
      return record.evaluation?.attribution ?? "pending";
    }
    // correlation id present but no record — evaluated ring turnover or a
    // decision whose attribution never registered: honest pending.
    return payload.outcomeAttribution ?? "pending";
  }
  return payload.outcomeAttribution;
}

/**
 * Assemble the four-question explanation for one surfaced decision event.
 * Returns null when the event carries no decision content at all (not a
 * decision row — caller decides what to render instead).
 */
export function explainSurfacedDecision(
  world: WorldState,
  event: EngineEvent,
  viewerHeyaId: Id,
  attemptedFallback?: string
): DecisionExplanation | null {
  const data = (event.data ?? {}) as Record<string, unknown>;
  const heyaId = (data.heyaId ?? event.heyaId) as Id | undefined;
  if (!heyaId) return null;

  const payload = (data.explanation ?? {}) as ExplanationPayload;
  const tier = visibilityTierFor(world, heyaId, viewerHeyaId);

  const decisionText = typeof data.decision === "string" ? data.decision : "";
  const actionText = typeof data.action === "string" ? humanizeAction(data.action) : "";
  // The surfaced row text is itself the world-vocabulary statement of what
  // was attempted — events whose raw payload lacks decision/action keys
  // (posture shifts, governance outcomes) still answer the question.
  const attempted = decisionText || actionText || (attemptedFallback ?? "");
  if (!attempted) return null;

  const perceived =
    payload.perceived ?? "the stable's situation as its oyakata read it at the time";
  const attribution = resolveAttribution(
    world,
    heyaId,
    payload,
    typeof data.domain === "string" ? data.domain : undefined
  );

  const explanation: DecisionExplanation = {
    perceived,
    attempted,
    outcomeSince: outcomeLanguage(attribution),
    visibilityTier: tier,
  };
  if (payload.constraint) explanation.constraint = payload.constraint;
  // Tier-2 gate exactly: rationale present only with insider access, and
  // never synthesized — when no rationale was captured there is nothing to
  // show regardless of access.
  if (payload.rationale && tier === 2) explanation.rationale = payload.rationale;
  return explanation;
}

/**
 * Scan a serialized projection for tier-3 leaks — the audit entry point
 * used by the legibility contract test over the whole feed surface.
 */
export function serializedProjectionIsClean(serialized: string): boolean {
  return numericLeakScan(serialized);
}
