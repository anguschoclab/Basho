/**
 * globalCupProjections.ts
 * =======================
 * Projections for Global Cup tournament data.
 */

import type { WorldState } from "@/engine/types/world";
import type {
  GlobalCupParticipant,
  GlobalCupMatch,
  GlobalCupProjection,
  GlobalCupState,
} from "@/engine/types/globalCup";

/**
 * The single viewability rule for Global Cup surfaces: a cup is viewable
 * while it is active OR once it has completed. Finalization writes
 * `isActive: false` together with `phase: "complete"` — the flag means
 * advancement is finished, not that the finished tournament should vanish.
 * An inactive non-completed shell (e.g. a registration stub) is not a
 * viewable tournament. Consumed by the projection, the page, and the widget
 * so the three surfaces can never drift apart.
 */
export function isGlobalCupViewable(cup: GlobalCupState | null | undefined): cup is GlobalCupState {
  return Boolean(cup && (cup.isActive || cup.phase === "complete"));
}

/**
 * Project Global Cup data for UI consumption
 */
export function projectGlobalCup(world: WorldState): GlobalCupProjection | null {
  const cup = world.competition.globalCup;
  if (!isGlobalCupViewable(cup)) return null;

  const phaseLabels: Record<string, string> = {
    registration: "Registration Open",
    quarterfinals: "Quarterfinals",
    semifinals: "Semifinals",
    finale: "Finale",
    complete: "Tournament Complete",
  };

  // Build participant projections
  const participants = cup.participants.map((p: GlobalCupParticipant) => {
    const heya = p.heyaId ? world.heyas.get(p.heyaId) : null;
    return {
      rikishiId: p.rikishiId,
      shikona: p.shikona,
      rank: p.rank,
      heyaName: heya?.name || "Independent",
      nationality: p.nationality,
      nationalityFlag: getFlagForNationality(p.nationality),
      isChallenger: p.isChallenger,
      seed: p.seed,
      isChampion: p.rikishiId === cup.championId,
    };
  });

  // Build bracket projections
  const bracket = cup.bracket.map((m: GlobalCupMatch) => {
    const east = world.rikishi.get(m.eastRikishiId);
    const west = world.rikishi.get(m.westRikishiId);
    const winner = m.winnerRikishiId ? world.rikishi.get(m.winnerRikishiId) : null;
    const eastHeya = east?.heyaId ? world.heyas.get(east.heyaId) : null;
    const westHeya = west?.heyaId ? world.heyas.get(west.heyaId) : null;
    const winnerHeya = winner?.heyaId ? world.heyas.get(winner.heyaId) : null;

    return {
      id: m.id,
      round: m.round,
      matchNumber: m.matchNumber,
      eastRikishi: east ? { shikona: east.shikona, heyaName: eastHeya?.name || "—" } : null,
      westRikishi: west ? { shikona: west.shikona, heyaName: westHeya?.name || "—" } : null,
      winnerRikishi: winner
        ? { shikona: winner.shikona, heyaName: winnerHeya?.name || "—" }
        : null,
      isComplete: !!m.winnerRikishiId,
      day: m.day,
    };
  });

  // Build champion info
  const champion = cup.championId
    ? (() => {
        const champ = world.rikishi.get(cup.championId);
        const champHeya = champ?.heyaId ? world.heyas.get(champ.heyaId) : null;
        return champ
          ? {
              shikona: champ.shikona,
              heyaName: champHeya?.name || "—",
            }
          : null;
      })()
    : null;

  return {
    year: cup.year,
    phase: cup.phase,
    isActive: cup.isActive,
    phaseLabel: phaseLabels[cup.phase] || cup.phase,
    participants,
    bracket,
    champion,
    history: world.narrative.chronicle?.globalCups ?? [],
  };
}

/**
 * Get flag emoji for nationality
 */
export function getFlagForNationality(nationality: string): string {
  const flags: Record<string, string> = {
    Japan: "🇯🇵",
    Mongolia: "🇲🇳",
    Estonia: "🇪🇪",
    Georgia: "🇬🇪",
    Bulgaria: "🇧🇬",
    Brazil: "🇧🇷",
    USA: "🇺🇸",
    Russia: "🇷🇺",
    Ukraine: "🇺🇦",
    China: "🇨🇳",
    Korea: "🇰🇷",
    Hungary: "🇭🇺",
    Czech: "🇨🇿",
  };
  return flags[nationality] || "🏳️";
}
