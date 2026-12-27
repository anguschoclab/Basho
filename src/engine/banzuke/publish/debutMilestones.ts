import type { WorldState } from "@/engine/types/world";
import type { BanzukeEntry } from "@/engine/types/banzuke";
import type { createImpactBuilder } from "@/engine/core/ImpactBuilder";

type Builder = ReturnType<typeof createImpactBuilder>;

/**
 * W AB2 — write-once debut counters.
 *
 * Records `careerBashoCount` at a rikishi's FIRST entry into makuuchi
 * (`makuuchiDebutBashoCount`) and first entry into the paid ranks
 * (`sekitoriDebutBashoCount`). These power the fastest-rise record board
 * and honest pace comparisons — the 6-entry careerHistory window cannot
 * answer "how many basho did he take" for any veteran.
 *
 * Detection semantics (exact):
 * - Fires when the NEW banzuke division is makuuchi / juryo-or-makuuchi
 *   respectively AND the corresponding lifetime division counter
 *   (`makuuchiBashoCount` / `sekitoriBashoCount`) is still zero — the
 *   division counters only increment at basho conclusion for the division
 *   actually fought, so a first-time entrant always reads zero here.
 * - First-write-wins: an already-set field is never overwritten (a rikishi
 *   re-entering makuuchi after demotion keeps his original debut count).
 * - The count read goes through `builder.effectiveRikishi` so the
 *   performance loop's just-completed-basho increment (queued earlier in
 *   the same publish batch) is included. The stored value is the INCLUSIVE
 *   ordinal of the debut basho — count-at-publish + 1 — matching real
 *   record framing: "reached makuuchi in 7 tournaments" means the makuuchi
 *   debut tournament itself was his 7th as a professional (Asahifuji:
 *   6 lower-division basho completed, debut basho = the 7th). A
 *   hypothetical direct sekitori debutant records 1.
 */
export function emitDebutMilestones(
  world: WorldState,
  newBanzukeByRikishiId: Map<string, BanzukeEntry>,
  builder: Builder
): void {
  for (const [rikishiId, entry] of newBanzukeByRikishiId) {
    if (entry.division !== "makuuchi" && entry.division !== "juryo") continue;
    const rikishi = builder.effectiveRikishi(world, rikishiId);
    if (!rikishi) continue;
    const count = rikishi.careerBashoCount ?? 0;
    const patch: {
      makuuchiDebutBashoCount?: number;
      sekitoriDebutBashoCount?: number;
    } = {};
    if (
      entry.division === "makuuchi" &&
      (rikishi.makuuchiBashoCount ?? 0) === 0 &&
      rikishi.makuuchiDebutBashoCount === undefined
    ) {
      patch.makuuchiDebutBashoCount = count + 1;
    }
    if (
      (rikishi.sekitoriBashoCount ?? 0) === 0 &&
      rikishi.sekitoriDebutBashoCount === undefined
    ) {
      patch.sekitoriDebutBashoCount = count + 1;
    }
    if (patch.makuuchiDebutBashoCount !== undefined || patch.sekitoriDebutBashoCount !== undefined) {
      builder.updateRikishi(rikishiId, patch);
    }
  }
}
