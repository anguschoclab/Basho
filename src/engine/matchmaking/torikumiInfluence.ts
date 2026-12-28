/**
 * torikumiInfluence.ts — C11.4 torikumi influence channel.
 *
 * When the daily torikumi builder faces multiple legal opponents for a
 * rikishi (all hard constraints already satisfied), a registered influence
 * intent may reorder the preference among those legal candidates only:
 * prefer a rival (+influence) or avoid a rival (−influence). It can NEVER
 * create an illegal pairing — the reorder is a stable partition of an
 * already-legal, already-sorted candidate list, so every hard bar (no
 * stablemates, no rematches, side constraints) is trivially preserved. It
 * never operates on senshuraku weekend (days 13–15), where yusho-race
 * scheduling logic owns the card.
 *
 * Economy: exactly 8 political capital per requested bout, debited at
 * REGISTRATION — even if the influence never finds a reorderable window
 * (documented edge: the capital buys the whisper, not the outcome). Cap 2
 * influenced bouts per heya per basho; one registration per heya per basho
 * (cooldown 1 basho). Each registration emits a minor-visibility
 * "scheduling whispers" event.
 *
 * Parity by construction: the player favor path and the NPC portfolio
 * intent both call registerTorikumiInfluence — there is exactly one
 * registration implementation.
 */
import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RivalryTarget } from "@/engine/narrative/rivalry/targets";
import { validateRivalryTarget } from "@/engine/narrative/rivalry/targets";

export const TORIKUMI_INFLUENCE_COST_PER_BOUT = 8;
export const TORIKUMI_INFLUENCE_MAX_BOUTS_PER_BASHO = 2;
/** Senshuraku weekend — yusho-race scheduling owns these days. */
export const TORIKUMI_INFLUENCE_EXEMPT_DAYS: ReadonlySet<number> = new Set([13, 14, 15]);

/**
 * Canonical basho identity for influence state — one registration window per
 * heya per basho. Exported so fixtures and the lifecycle reset share exactly
 * one definition.
 */
export function torikumiBashoKey(world: WorldState): string {
  return `${world.year}-${world.competition?.bashoName ?? "none"}`;
}

export interface TorikumiInfluenceRegistration {
  id: string;
  heyaId: Id;
  direction: "attract" | "avoid";
  target: RivalryTarget;
  boutsTotal: number;
  boutsApplied: number;
}

/** World segment channel: competition.torikumiInfluence. */
export interface TorikumiInfluenceState {
  bashoId: string;
  registrations: TorikumiInfluenceRegistration[];
}

export interface RegisterInfluenceResult {
  ok: boolean;
  reason?: string;
  /** Capital debit applied by this registration (negative), zero on rejection. */
  capitalDelta?: number;
  registration?: TorikumiInfluenceRegistration;
  /** The minor-visibility whisper event payload — caller composes into events. */
  whisperEvent?: {
    type: "scheduling_whispers";
    importance: "minor";
    heyaId: Id;
    summary: string;
  };
}

/**
 * Canonical registration — the ONLY implementation. Validates cap, cooldown,
 * capital, and target; returns the debit + registration + whisper for the
 * caller (NPC execution or player command) to compose into its impact.
 */
export function registerTorikumiInfluence(
  world: WorldState,
  heyaId: Id,
  spec: {
    direction: "attract" | "avoid";
    target: RivalryTarget;
    boutsTotal: number;
  }
): RegisterInfluenceResult {
  if (!Number.isInteger(spec.boutsTotal) || spec.boutsTotal < 1) {
    return { ok: false, reason: "invalid_bouts" };
  }
  if (spec.boutsTotal > TORIKUMI_INFLUENCE_MAX_BOUTS_PER_BASHO) {
    return { ok: false, reason: "cap_exceeded" };
  }
  const heya = world.heyas.get(heyaId);
  if (!heya) return { ok: false, reason: "unknown_heya" };

  const cost = spec.boutsTotal * TORIKUMI_INFLUENCE_COST_PER_BOUT;
  if ((heya.politicalCapital ?? 0) < cost) {
    return { ok: false, reason: "insufficient_capital", capitalDelta: 0 };
  }
  if (!validateRivalryTarget(world, heyaId, spec.target)) {
    return { ok: false, reason: "invalid_target" };
  }

  // Basho cooldown: at most one registration per heya per basho.
  const state = world.competition?.torikumiInfluence as TorikumiInfluenceState | undefined;
  if (
    state &&
    state.bashoId === torikumiBashoKey(world) &&
    state.registrations.some((r) => r.heyaId === heyaId)
  ) {
    return { ok: false, reason: "basho_cooldown" };
  }

  const registration: TorikumiInfluenceRegistration = {
    id: `tinf-${heyaId}-${world.year}w${world.week}`,
    heyaId,
    direction: spec.direction,
    target: spec.target,
    boutsTotal: spec.boutsTotal,
    boutsApplied: 0,
  };
  return {
    ok: true,
    capitalDelta: -cost,
    registration,
    whisperEvent: {
      type: "scheduling_whispers",
      importance: "minor",
      heyaId,
      summary:
        spec.direction === "attract"
          ? "Whispers in the torikumi office — someone is eager for a particular pairing."
          : "Whispers in the torikumi office — someone would rather not meet a particular foe.",
    },
  };
}

/**
 * Stable-partition reorder of an already-legal, already-sorted candidate
 * list. Never adds or removes candidates — legality is trivially preserved.
 *
 * - attract: candidates matching the target move ahead of non-matching ones,
 *   internal order preserved in both partitions.
 * - avoid: matching candidates move behind non-matching ones.
 * - Exempt days (senshuraku weekend) and spent registrations pass the input
 *   through unchanged.
 *
 * Returns the reordered list plus whether the top choice actually changed —
 * consumption is charged only when the influence moved the outcome.
 */
export function influenceCandidateOrder<T extends { rikishi: Rikishi }>(
  sortedCandidates: readonly T[],
  registrations: readonly TorikumiInfluenceRegistration[],
  influencingHeyaId: Id,
  heyaOf: (r: Rikishi) => Id | undefined,
  day: number,
  idOf?: (r: Rikishi) => Id
): { order: T[]; changedTop: boolean; registrationId?: string } {
  const order = [...sortedCandidates];
  if (order.length < 2 || TORIKUMI_INFLUENCE_EXEMPT_DAYS.has(day)) {
    return { order, changedTop: false };
  }
  const active = registrations.find(
    (r) => r.heyaId === influencingHeyaId && r.boutsApplied < r.boutsTotal
  );
  if (!active) return { order, changedTop: false };

  const matches = (r: Rikishi): boolean => {
    if (active.target.kind === "heya") {
      return heyaOf(r) === active.target.heyaId;
    }
    // kind: "pair" — the specific rival rikishi named in the pair key.
    const rid = idOf ? idOf(r) : r.id;
    return active.target.pairKey.split("|").includes(rid);
  };

  const matching = order.filter((c) => matches(c.rikishi));
  const neutral = order.filter((c) => !matches(c.rikishi));
  if (matching.length === 0 || neutral.length === 0) {
    // Nothing to reorder against — the preference cannot express itself.
    return { order, changedTop: false };
  }
  const reordered = active.direction === "attract" ? [...matching, ...neutral] : [...neutral, ...matching];
  const changedTop = reordered[0] !== order[0];
  return {
    order: reordered,
    changedTop,
    registrationId: changedTop ? active.id : undefined,
  };
}

/**
 * Generic influence-aware selection over an ordered legal-candidate scan.
 *
 * Computes the natural first-legal pick and the influence-reordered
 * first-legal pick; when they differ the influence operated — the reordered
 * pick wins, one bout of the registration is consumed, and the caller tags
 * the pairing reason. When they coincide the influence expressed nothing and
 * nothing is consumed (the capital was already paid at registration —
 * documented edge).
 *
 * Legality is never affected: both picks come from the same candidate set
 * through the caller's own legality scan.
 */
export function pickWithInfluence<T>(
  naturalOrder: readonly T[],
  rikishiOf: (item: T) => Rikishi,
  firstLegal: (ordered: readonly T[]) => T | undefined,
  ctx: {
    registrations: readonly TorikumiInfluenceRegistration[];
    influencingHeyaId: Id | undefined;
    day: number;
    consumption?: Map<string, number>;
  }
): { pick: T | undefined; influenced: boolean } {
  const natural = firstLegal(naturalOrder);
  const { registrations, influencingHeyaId, day, consumption } = ctx;
  if (!influencingHeyaId || TORIKUMI_INFLUENCE_EXEMPT_DAYS.has(day)) {
    return { pick: natural, influenced: false };
  }
  const active = registrations.find((r) => {
    if (r.heyaId !== influencingHeyaId) return false;
    const spent = r.boutsApplied + (consumption?.get(r.id) ?? 0);
    return spent < r.boutsTotal;
  });
  if (!active) return { pick: natural, influenced: false };

  const matches = (r: Rikishi): boolean => {
    if (active.target.kind === "heya") return r.heyaId === active.target.heyaId;
    return active.target.pairKey.split("|").includes(r.id);
  };
  const matching = naturalOrder.filter((c) => matches(rikishiOf(c)));
  const neutral = naturalOrder.filter((c) => !matches(rikishiOf(c)));
  if (matching.length === 0 || neutral.length === 0) return { pick: natural, influenced: false };

  const reordered = active.direction === "attract" ? [...matching, ...neutral] : [...neutral, ...matching];
  const influencedPick = firstLegal(reordered);
  if (influencedPick !== undefined && influencedPick !== natural) {
    if (consumption) consumption.set(active.id, (consumption.get(active.id) ?? 0) + 1);
    return { pick: influencedPick, influenced: true };
  }
  return { pick: natural, influenced: false };
}

/**
 * Influence-aware selection for BEST-score sites (win buckets): the
 * preference is expressed by restricting the choice set — an attract
 * registration picks the best-scoring target-matching candidate when one is
 * legal; an avoid registration picks the best-scoring non-matching one. The
 * bout counts as influenced only when the restricted pick differs from the
 * unrestricted natural pick. Never applies to forced/sweep desperation
 * pairing — preference is a luxury of having choices.
 */
export function pickBestWithInfluence<T>(
  candidates: readonly T[],
  rikishiOf: (item: T) => Rikishi,
  bestLegal: (items: readonly T[]) => T | undefined,
  ctx: {
    registrations: readonly TorikumiInfluenceRegistration[];
    influencingHeyaId: Id | undefined;
    day: number;
    consumption?: Map<string, number>;
  }
): { pick: T | undefined; influenced: boolean } {
  const natural = bestLegal(candidates);
  const { registrations, influencingHeyaId, day, consumption } = ctx;
  if (!influencingHeyaId || TORIKUMI_INFLUENCE_EXEMPT_DAYS.has(day)) {
    return { pick: natural, influenced: false };
  }
  const active = registrations.find((r) => {
    if (r.heyaId !== influencingHeyaId) return false;
    const spent = r.boutsApplied + (consumption?.get(r.id) ?? 0);
    return spent < r.boutsTotal;
  });
  if (!active) return { pick: natural, influenced: false };

  const matches = (item: T): boolean => {
    const r = rikishiOf(item);
    if (active.target.kind === "heya") return r.heyaId === active.target.heyaId;
    return active.target.pairKey.split("|").includes(r.id);
  };
  const matching = candidates.filter(matches);
  const neutral = candidates.filter((c) => !matches(c));
  if (matching.length === 0 || neutral.length === 0) return { pick: natural, influenced: false };

  const preferred = active.direction === "attract" ? matching : neutral;
  const influencedPick = bestLegal(preferred);
  if (influencedPick !== undefined && influencedPick !== natural) {
    if (consumption) consumption.set(active.id, (consumption.get(active.id) ?? 0) + 1);
    return { pick: influencedPick, influenced: true };
  }
  return { pick: natural, influenced: false };
}
