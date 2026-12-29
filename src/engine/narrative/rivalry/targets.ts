/**
 * rivalry/targets.ts — C11.2/C11.3 target typing and exact escalation.
 *
 * C11.2: RivalryTarget is a discriminated union — escalation intents address
 * exactly one target; execution shifts exactly that target's heat, never
 * "the hottest pair involving this heya" unless the intent says so. The
 * shared mixed-type array is abolished.
 *
 * C11.3: shifting a heya-level pair also shifts heat/2 (rounded) on up to 2
 * highest-heat rikishi-level pairs between the two stables — explicit,
 * bounded, documented. Pair-level escalation never propagates upward.
 */
import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";
import type { RivalriesState } from "@/constants/engine/rivalry";
import { makeRivalryKey } from "@/engine/narrative/rivalry/state";
import type { RivalryPairState } from "@/constants/engine/rivalry";
import { rivalryPairIndex } from "@/engine/narrative/rivalry/pairIndex";

/** Discriminated escalation target — exactly one rivalry object. */
export type RivalryTarget =
  | { kind: "heya"; heyaId: Id }
  | { kind: "pair"; pairKey: string };

function clampHeat(heat: number): number {
  return Math.min(100, Math.max(0, heat));
}

/**
 * Compose a possibly-sparse escalation patch over a base rivalries state,
 * key-by-key — the exact semantics batch deep-union merge produces. Shared
 * by the npc-phase overlay absorption and the phase-end materialization so
 * intra-phase reads and batch output can never diverge: a shallow spread of
 * the sparse patch would clobber every unpatched pair (measured regression:
 * validation read a 1-entry registry, hundreds of legitimate escalations
 * silently rejected per year).
 */
export function composeRivalriesStatePatch(
  base: RivalriesState | undefined,
  patch: Partial<RivalriesState>
): RivalriesState {
  return {
    ...base,
    ...patch,
    pairs: { ...(base?.pairs ?? {}), ...(patch.pairs ?? {}) },
    heyaRivalryPairs: {
      ...(base?.heyaRivalryPairs ?? {}),
      ...(patch.heyaRivalryPairs ?? {}),
    },
  } as RivalriesState;
}

/**
 * Runtime validation: the target must exist in world state and must involve
 * the escalating heya. Self-targeting is invalid. Pair targets are valid
 * only when one of the pair's rikishi belongs to the escalating heya.
 */
export function validateRivalryTarget(
  world: WorldState,
  heyaId: Id,
  target: RivalryTarget
): boolean {
  const state = world.narrative.rivalriesState;
  if (!state) return false;
  if (target.kind === "heya") {
    if (target.heyaId === heyaId) return false;
    return Boolean(state.heyaRivalryPairs?.[makeRivalryKey(heyaId, target.heyaId)]);
  }
  const pair = state.pairs[target.pairKey];
  if (!pair) return false;
  const a = world.rikishi.get(pair.aId);
  const b = world.rikishi.get(pair.bId);
  return a?.heyaId === heyaId || b?.heyaId === heyaId;
}

/**
 * Apply an escalation shift to EXACTLY the addressed target, with C11.3
 * bounded propagation. Pure over the input state — returns a new
 * RivalriesState; the caller composes it into an impact.
 *
 * - kind:heya — the heya pair between heyaId and target.heyaId shifts by
 *   delta; up to 2 highest-heat rikishi-level pairs between the two stables
 *   shift by round(delta/2).
 * - kind:pair — the addressed rikishi pair shifts by delta; nothing else
 *   moves (no upward propagation).
 *
 * The target must be pre-validated (validateRivalryTarget) — unknown or
 * foreign targets return the input state unchanged rather than fabricating.
 */
/**
 * Minimal-patch core of the escalation — returns ONLY the entries that
 * change, shaped as a sparse RivalriesState-valid partial. The impact-write
 * path composes this patch through deep-union merge instead of copying the
 * full ~9k-key pair registry per escalation (L8 perf: measured write
 * amplification). Undefined when the target is invalid or nothing moves.
 */
export function computeRivalryEscalationPatch(
  state: RivalriesState,
  heyaId: Id,
  target: RivalryTarget,
  delta: number,
  world?: WorldState
): { pairs: Record<string, RivalryPairState>; heyaRivalryPairs: Record<string, NonNullable<RivalriesState["heyaRivalryPairs"]>[string]> } | undefined {
  if (target.kind === "pair") {
    const pair = state.pairs[target.pairKey];
    if (!pair) return undefined;
    return {
      pairs: { [target.pairKey]: { ...pair, heat: clampHeat(pair.heat + delta) } },
      heyaRivalryPairs: {},
    };
  }

  // kind: "heya"
  const key = makeRivalryKey(heyaId, target.heyaId);
  const heyaPair = state.heyaRivalryPairs?.[key];
  if (!heyaPair) return undefined;
  const propagatedDelta = Math.round(delta / 2);

  // C11.3 — up to 2 highest-heat rikishi-level pairs between the two
  // stables. Membership is by rikishi heya assignment read from the world
  // when available; fall back to no propagation when the world is absent
  // (the escalation still applies exactly to the heya pair).
  const pairsPatch: Record<string, RivalryPairState> = {};
  if (world && propagatedDelta !== 0) {
    // Perf: reverse-index lookup over the two stables' rosters instead of a
    // full-registry scan — same inter-stable pair set, then identical
    // heat-ordered top-2 selection.
    const idx = rivalryPairIndex(state.pairs);
    const rosterA = world.heyas.get(heyaId)?.rikishiIds ?? [];
    const rosterB = world.heyas.get(target.heyaId)?.rikishiIds ?? [];
    const seen = new Set<string>();
    const interStable: Array<{ key: string; heat: number }> = [];
    for (const rid of [...rosterA, ...rosterB]) {
      const list = idx.get(rid);
      if (!list) continue;
      for (const [k, p] of list) {
        if (seen.has(k)) continue;
        seen.add(k);
        const aHeya = world.rikishi.get(p.aId)?.heyaId;
        const bHeya = world.rikishi.get(p.bId)?.heyaId;
        if (!aHeya || !bHeya) continue;
        const links =
          (aHeya === heyaId && bHeya === target.heyaId) ||
          (aHeya === target.heyaId && bHeya === heyaId);
        if (links) interStable.push({ key: k, heat: p.heat });
      }
    }
    interStable.sort((x, y) => (y.heat !== x.heat ? y.heat - x.heat : x.key < y.key ? -1 : 1));
    const affected = interStable.slice(0, 2);
    for (const { key: k } of affected) {
      const p = state.pairs[k];
      pairsPatch[k] = { ...p, heat: clampHeat(p.heat + propagatedDelta) };
    }
  }

  return {
    pairs: pairsPatch,
    heyaRivalryPairs: {
      [key]: { ...heyaPair, heat: clampHeat(heyaPair.heat + delta) },
    },
  };
}

export function applyRivalryEscalation(
  state: RivalriesState,
  heyaId: Id,
  target: RivalryTarget,
  delta: number,
  world?: WorldState
): RivalriesState {
  const patch = computeRivalryEscalationPatch(state, heyaId, target, delta, world);
  if (!patch) return state;
  return {
    ...state,
    pairs: { ...state.pairs, ...patch.pairs },
    heyaRivalryPairs: { ...state.heyaRivalryPairs, ...patch.heyaRivalryPairs },
  };
}
