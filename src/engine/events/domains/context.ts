import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";
import type {  } from "@/engine/types/common";
import { getHeya } from "@/engine/core/queries";

/**
 * Enriches a caller-supplied NarrativeContext with entity names resolved from
 * the world: heya/heyaname/oyakata from heyaId, and shikona/winner/loser/east/
 * west names from the corresponding rikishi ids. Guarantees that templates
 * referencing %HEYANAME%, %SHIKONA%, %WINNER%, etc. resolve instead of
 * emitting [MISSING:] markers whenever the caller only supplied ids.
 */
export function enrichEventContext(world: WorldState, ctx: NarrativeContext): NarrativeContext {
  const out: NarrativeContext = { ...ctx };

  const heyaId = (out.heyaId ?? out.stableId);
  if (heyaId) {
    const heya = getHeya(world, heyaId);
    if (heya) {
      out.heya ??= heya.name;
      out.heyaId = heyaId;
      out.stableId ??= heyaId;
      const oyakata = heya.oyakataId ? world.oyakata.get(heya.oyakataId) : null;
      if (oyakata) {
        out.oyakata ??= oyakata.name || oyakata.shikona;
        out.oyakataId ??= heya.oyakataId;
      }
    }
  }
  // %HEYANAME% mirrors %HEYA% when only the plain name was supplied.
  out.heyaname ??= out.heya;
  if (out.heya === undefined && typeof out.heyaname === "string") out.heya = out.heyaname;

  const rikishiName = (id: unknown): string | undefined =>
    typeof id === "string" ? world.rikishi.get(id)?.shikona : undefined;
  const fill = (nameKey: string, ...idKeys: string[]) => {
    if (out[nameKey] !== undefined) return;
    for (const k of idKeys) {
      const name = rikishiName(out[k]);
      if (name) {
        out[nameKey] = name;
        return;
      }
    }
  };
  fill("shikona", "rikishiId");
  fill("winner", "winnerRikishiId", "winnerId");
  fill("loser", "loserRikishiId", "loserId");
  fill("east", "eastRikishiId");
  fill("west", "westRikishiId");

  return out;
}

/**
 * Enrich an event's data payload for STORAGE (D4 Phase-1 render-time
 * resolution contract). Central presentation no longer freezes text at apply
 * time — resolution happens lazily in the presenter layer as a pure function
 * of the structured payload. What the apply step owes that render path is the
 * complete input snapshot, captured against the post-impact world:
 *
 *   1. the canonical enrichEventContext fills (shikona/heya/winner/loser/…),
 *      exactly as presentation would have computed them at apply time;
 *   2. `_names` — an id→displayName map covering every id-valued string in
 *      the payload (depth-1 values and arrays of strings), so ad-hoc lookups
 *      like mentorId/aId/bId resolve identically at render time without
 *      world access.
 *
 * Bit-exactness obligation: resolution is deterministic pure formatting, so
 * identical inputs reproduce the pre-relocation frozen text byte-for-byte —
 * enforced by the corpus oracle in tests/slow/engine/events.
 */
export function enrichEventDataForStorage(world: WorldState, ctx: NarrativeContext): NarrativeContext {
  const enriched = enrichEventContext(world, ctx);
  const names: Record<string, string> = {};
  const consider = (v: unknown): void => {
    if (typeof v !== "string" || !v || names[v] !== undefined) return;
    const r = world.rikishi.get(v);
    if (r) {
      names[v] = r.shikona || r.name || v;
      return;
    }
    const h = world.heyas.get(v);
    if (h) {
      names[v] = h.name;
    }
  };
  for (const v of Object.values(ctx)) {
    if (typeof v === "string") consider(v);
    else if (Array.isArray(v)) for (const item of v) consider(item);
  }
  if (Object.keys(names).length > 0) {
    (enriched as Record<string, unknown>)._names = names;
  }
  return enriched;
}
