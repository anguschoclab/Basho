/**
 * oyakataProjections.ts — pure derivations over oyakata/elder world state.
 *
 * Extracted from OyakataProfilePage (Wave 7 Slice D): page components render
 * these projections; they carry no JSX and no React dependencies, so they are
 * unit-testable in isolation.
 */
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import { getHeya, getRikishi, menteesOf, baseTenure } from "@/presenters/reads";
import { hasScoutingCoverage } from "@/presenters/projections/rivalStablesProjections";
import { getRankDisplayEntry, isSekitoriDivision } from "@/constants/engine/rankDisplay";

const ZERO_TENURE = baseTenure(0);

type Tenure = ReturnType<typeof baseTenure>;

/** The oyakata's tenure record with zero-filled defaults for absent fields. */
export function tenureOf(o: Oyakata): Tenure {
  return { ...ZERO_TENURE, ...o.tenure };
}

/** Display label for elder-council status, null when the elder holds none. */
export function elderStatusLabel(o: Oyakata): string | null {
  switch (o.elderStatus) {
    case "ichidai_toshiyori":
      return "Ichidai Toshiyori";
    case "jun_toshiyori":
      return "Jun Toshiyori";
    case "toshiyori":
      return "Toshiyori";
    default:
      return null;
  }
}

/** Whether the viewer may see this elder's private intel. */
export function canSeeOyakataIntel(
  world: WorldState,
  o: Oyakata,
  playerHeyaId?: string | null
): boolean {
  return (!!playerHeyaId && o.heyaId === playerHeyaId) || hasScoutingCoverage(world, o.heyaId);
}

/** Roster counts for the stable snapshot card. */
export function rosterCounts(world: WorldState, heyaId: string) {
  const heya = getHeya(world, heyaId);
  if (!heya) return null;
  let sekitori = 0;
  let sanyaku = 0;
  let counted = 0;
  for (const id of heya.rikishiIds ?? []) {
    const r = getRikishi(world, id);
    if (!r) continue;
    counted++;
    const entry = r.rank ? getRankDisplayEntry(r.rank) : undefined;
    if (entry && isSekitoriDivision(entry.division)) sekitori++;
    if (entry?.isSanyaku) sanyaku++;
  }
  return { heya, roster: heya.rikishiIds?.length ?? counted, sekitori, sanyaku };
}

/** Mentor→mentee pairs inside the oyakata's stable (training internals). */
export function mentorshipPairs(world: WorldState, heyaId: string) {
  const heya = getHeya(world, heyaId);
  const pairs: { mentor: Rikishi; mentees: Rikishi[] }[] = [];
  if (!heya?.rikishiIds) return pairs;
  for (const id of [...new Set(heya.rikishiIds)]) {
    const r = getRikishi(world, id);
    if (!r) continue;
    const mentees = menteesOf(world, r);
    if (mentees.length > 0) pairs.push({ mentor: r, mentees });
  }
  return pairs;
}
