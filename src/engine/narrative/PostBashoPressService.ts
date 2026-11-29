/**
 * PostBashoPressService.ts
 * ========================
 * Generates post-basho press conference PBP lines for NPC rikishi.
 * Facade composing the per-domain generators in ./postBashoPress/.
 */

import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { createRngForEvent } from "@/engine/events/helpers";
import { getRikishi } from "@/engine/core/queries";
import { isYokozunaOrOzekiRank } from "@/constants/engine/rankDisplay";
import { SANSHO_SNUB_MIN_WINS } from "@/constants/engine/narrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { emitLine } from "@/engine/narrative/postBashoPress/emit";
import { generateChampionLines } from "@/engine/narrative/postBashoPress/champion";
import {
  generatePrizeWinnerLines,
  generateYokozunaBidLines,
  generateOzekiStakeLines,
} from "@/engine/narrative/postBashoPress/prizes";
import { generateLowerDivisionChampionLines } from "@/engine/narrative/postBashoPress/lowerDivision";

export interface PressConferenceContext {
  yushoId: Id;
  junYushoIds: Id[];
  ginoSho?: Id[];
  kantosho?: Id[];
  shukunsho?: Id[];
  bashoName: string;
  year: number;
  divisionYushoMap?: Record<string, Id>;
}

/**
 * Generate post-basho press conference PBP lines for all relevant NPC rikishi.
 */
function generatePressConference(world: WorldState, context: PressConferenceContext): PbpLine[] {
  const lines: PbpLine[] = [];
  const { yushoId, bashoName, year } = context;
  const pressRng = createRngForEvent(world, `press-${bashoName}-${year}`);

  // Champion press conference
  const champion = getRikishi(world, yushoId);
  if (champion) {
    lines.push(...generateChampionLines(champion, pressRng, bashoName, year));
  }

  // Special prize winners — each prize may be shared, so flatten all lists.
  const prizeWinnerIds = [
    ...(context.shukunsho ?? []),
    ...(context.kantosho ?? []),
    ...(context.ginoSho ?? []),
  ];
  const prizeWinnerIdSet = new Set(prizeWinnerIds);
  for (const prizeId of prizeWinnerIdSet) {
    const winner = getRikishi(world, prizeId);
    if (!winner || prizeId === yushoId) continue;
    lines.push(...generatePrizeWinnerLines(winner, pressRng, bashoName, year));
  }

  // W AA — the snub: a sub-ōzeki makuuchi rikishi at double-digit wins who
  // took no prize goes home empty-handed, and the press notices.
  for (const rid of world.activeRikishiIds) {
    const r = getRikishi(world, rid);
    if (!r || r.division !== "makuuchi" || isYokozunaOrOzekiRank(r.rank)) continue;
    const wins = r.currentBashoWins ?? 0;
    if (wins < SANSHO_SNUB_MIN_WINS || prizeWinnerIdSet.has(rid)) continue;
    emitLine(
      lines,
      BardEngine.resolve(pressRng, "post_basho_press.sansho_snub", {
        SHIKONA: r.shikona,
        WINS: wins.toString(),
        rikishiId: r.id,
      }),
      `press-snub-${r.id}-${bashoName}-${year}`,
      "snub"
    );
  }

  // Yokozuna bid commentary for strong Ozeki
  for (const rid of world.activeRikishiIds) {
    const r = getRikishi(world, rid);
    if (!r || r.rank !== "ozeki") continue;
    const wins = r.currentBashoWins ?? 0;
    if (wins >= 12) {
      lines.push(...generateYokozunaBidLines(r, pressRng, bashoName, year, wins));
    }
  }

  // Ozeki stake claim for strong sekiwake/komusubi
  for (const rid of world.activeRikishiIds) {
    const r = getRikishi(world, rid);
    if (!r) continue;
    if (r.rank !== "sekiwake" && r.rank !== "komusubi") continue;
    const wins = r.currentBashoWins ?? 0;
    if (wins >= 11) {
      lines.push(...generateOzekiStakeLines(r, pressRng, bashoName, year));
    }
  }

  // Lower division champion press lines — use division yusho map if available
  if (context.divisionYushoMap) {
    for (const [division, champId] of Object.entries(context.divisionYushoMap)) {
      if (division === "makuuchi") continue; // makuuchi champion already covered above
      const divChamp = getRikishi(world, champId);
      if (divChamp) {
        lines.push(
          ...generateLowerDivisionChampionLines(divChamp, pressRng, bashoName, year, division)
        );
      }
    }
  } else {
    // Fallback: only if yusho winner is from a lower division
    const championRikishi = getRikishi(world, yushoId);
    if (championRikishi && championRikishi.division !== "makuuchi") {
      lines.push(
        ...generateLowerDivisionChampionLines(
          championRikishi,
          pressRng,
          bashoName,
          year,
          championRikishi.division ?? "lower division"
        )
      );
    }
  }

  return lines;
}

export const PostBashoPressService = {
  generatePressConference,
  generateChampionLines,
  generatePrizeWinnerLines,
  generateYokozunaBidLines,
  generateOzekiStakeLines,
  generateLowerDivisionChampionLines,
};
