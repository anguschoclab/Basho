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
import { generateRunnerUpLines } from "@/engine/narrative/postBashoPress/runnerUp";

export interface PressConferenceContext {
  yushoId: Id;
  junYushoIds: Id[];
  ginoSho?: Id[];
  kantosho?: Id[];
  shukunsho?: Id[];
  bashoName: string;
  year: number;
  divisionYushoMap?: Record<string, Id>;
  /** W AA — the yūshō was decided by playoff (kettei-sen). */
  wonViaPlayoff?: boolean;
  /** W AA7 — lower divisions whose yūshō went to a playoff. */
  playoffDivisions?: Set<string>;
  /** W AA7 — per-division tied leaders (playoff candidates). */
  divisionTopCandidates?: Record<string, Id[]>;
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
  const championName = champion?.shikona;
  if (champion) {
    const venueFirstTitle = !(champion.careerHistory ?? []).some(
      (h) => h.isYusho && h.bashoName === bashoName
    );
    const doubtedEntry =
      world._preBashoAssessment?.rikishiAssessments?.get(champion.id)
        ?.withdrawalRecommended === true && !champion.isKyujo;
    lines.push(
      ...generateChampionLines(champion, pressRng, bashoName, year, {
        wonViaPlayoff: context.wonViaPlayoff,
        venueFirstTitle,
        doubtedEntry,
      })
    );
  }

  // W AA — jun-yūshō (runner-up) lines: consume the dormant junYushoIds.
  // Non-empty only when a playoff ran (topCandidates = tied leaders); the
  // champion is filtered out, so playoff losers get their own questions.
  const prizeLists = [
    ...(context.shukunsho ?? []).map((id) => ({ id, prize: "Shukun-sho" })),
    ...(context.kantosho ?? []).map((id) => ({ id, prize: "Kanto-sho" })),
    ...(context.ginoSho ?? []).map((id) => ({ id, prize: "Gino-sho" })),
  ];
  for (const junId of context.junYushoIds) {
    if (junId === yushoId) continue;
    const runnerUp = getRikishi(world, junId);
    if (!runnerUp) continue;
    lines.push(
      ...generateRunnerUpLines(runnerUp, pressRng, bashoName, year, {
        wonPlayoffShikona: context.wonViaPlayoff ? championName : undefined,
        prizeName: prizeLists.find((e) => e.id === junId)?.prize,
      })
    );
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
        const candidates = context.divisionTopCandidates?.[division] ?? [];
        const stablemateDecider = candidates.some(
          (id) => id !== champId && getRikishi(world, id)?.heyaId === divChamp.heyaId
        );
        lines.push(
          ...generateLowerDivisionChampionLines(divChamp, pressRng, bashoName, year, {
            division,
            playoffPath: context.playoffDivisions?.has(division) === true,
            stablemateDecider,
            doubtedEntry:
              world._preBashoAssessment?.rikishiAssessments?.get(divChamp.id)
                ?.withdrawalRecommended === true && !divChamp.isKyujo,
          })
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
          { division: championRikishi.division ?? "lower division" }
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
