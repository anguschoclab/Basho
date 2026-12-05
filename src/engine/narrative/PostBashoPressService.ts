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
import { CONTENTION_WINDOW } from "@/constants/engine/physics";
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
import { recentCulturalReadingForRikishi } from "@/engine/uranai/narrativeReadings";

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
  /** Persisted final-day crowd facts — crowd wording is never fabricated. */
  finalDayAttendance?: { sellout: boolean; fullHouse: boolean };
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
    // careerHistory is bounded to the last ~6 entries, so on very long
    // careers an old same-venue title can scroll out of view — the line may
    // then fire "first title at this venue" inaccurately. Accepted
    // approximation; same bound applies to sibling-pair counting.
    const venueFirstTitle = !(champion.careerHistory ?? []).some(
      (h) => h.isYusho && h.bashoName === bashoName
    );
    const doubtedEntry =
      world.runtime.preBashoAssessment?.rikishiAssessments?.get(champion.id)
        ?.withdrawalRecommended === true && !champion.isKyujo;
    lines.push(
      ...generateChampionLines(champion, pressRng, bashoName, year, {
        wonViaPlayoff: context.wonViaPlayoff,
        venueFirstTitle,
        doubtedEntry,
        // Crowd wording follows only the persisted final-day facts.
        finalDayAttendance: context.finalDayAttendance,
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

  emitPressNotables(world, context, {
    prizeWinnerIdSet,
    champWins: champion?.currentBashoWins ?? 0,
    pressRng,
    bashoName,
    year,
    lines,
  });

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
              world.runtime.preBashoAssessment?.rikishiAssessments?.get(divChamp.id)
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
        ...generateLowerDivisionChampionLines(championRikishi, pressRng, bashoName, year, {
          division: championRikishi.division ?? "lower division",
        })
      );
    }
  }

  return lines;
}

/**
 * W AA18 — press notables: counterfactual contender, twilight assessment,
 * bubble watch. At most one notable line per rikishi, capped to keep the
 * presser tight; skips anyone already quoted by the sections above.
 */
function emitPressNotables(
  world: WorldState,
  context: PressConferenceContext,
  opts: {
    prizeWinnerIdSet: Set<Id>;
    champWins: number;
    pressRng: Parameters<typeof BardEngine.resolve>[0];
    bashoName: string;
    year: number;
    lines: PbpLine[];
  }
): void {
  const { champWins, pressRng, bashoName, year, lines } = opts;
  const quoted = new Set<Id>([
    context.yushoId,
    ...context.junYushoIds,
    ...opts.prizeWinnerIdSet,
    ...(Object.values(context.divisionYushoMap ?? {}) as Id[]),
  ]);
  const reentered = world.competition.basho?.reenteredOnDay ?? {};
  const matches = world.competition.basho?.matches ?? [];
  const MAX_NOTABLES = 4;
  let notables = 0;
  for (const rid of world.activeRikishiIds) {
    if (notables >= MAX_NOTABLES || quoted.has(rid)) continue;
    const r = getRikishi(world, rid);
    if (!r) continue;
    const age = year - r.birthYear;
    const wins = r.currentBashoWins ?? 0;
    const losses = r.currentBashoLosses ?? 0;

    // Counterfactual contender — re-entered mid-basho after injury, unbeaten
    // since return, and finished within the contention window of the title.
    const reentryDay = reentered[rid];
    if (reentryDay !== undefined) {
      const lostSinceReturn = matches.some(
        (m) => (m.day ?? 0) >= reentryDay && m.result?.loserRikishiId === rid
      );
      if (!lostSinceReturn && champWins - wins <= CONTENTION_WINDOW && r.division === "makuuchi") {
        emitLine(
          lines,
          BardEngine.resolve(pressRng, "post_basho_press.counterfactual_contender", {
            SHIKONA: r.shikona,
            WINS: wins.toString(),
            rikishiId: r.id,
          }),
          `press-counterfactual-${r.id}-${bashoName}-${year}`,
          "notable"
        );
        notables++;
        continue;
      }
    }

    // Twilight assessment — a veteran past his prime speaks plainly.
    if (
      (r.declinePhase === "late-decline" || r.declinePhase === "twilight") &&
      age >= 31 &&
      wins > 0
    ) {
      emitLine(
        lines,
        BardEngine.resolve(pressRng, "post_basho_press.twilight_assessment", {
          SHIKONA: r.shikona,
          WINS: wins.toString(),
          LOSSES: losses.toString(),
          rikishiId: r.id,
        }),
        `press-twilight-${r.id}-${bashoName}-${year}`,
        "notable"
      );
      notables++;
      continue;
    }

    // Cultural-reading texture — a deliberate consultation or rite can become
    // a press question after the tournament. It is strictly narrative and the
    // template must not imply that fortune decided sporting results.
    const culturalReading = recentCulturalReadingForRikishi(world, r, 21);
    if (culturalReading) {
      emitLine(
        lines,
        BardEngine.resolve(pressRng, "post_basho_press.uranai_reading", {
          SHIKONA: r.shikona,
          READING_HEADLINE: culturalReading.headline,
          SENTIMENT: culturalReading.sentiment,
          rikishiId: r.id,
        }),
        `press-uranai-${r.id}-${bashoName}-${year}`,
        "notable"
      );
      notables++;
      continue;
    }

    // Bubble watch — floor-slot rikishi on a heavy make-koshi: headed down,
    // or a narrow escape.
    if (r.division && losses >= 10) {
      const headedDown = wins <= 3;
      emitLine(
        lines,
        BardEngine.resolve(
          pressRng,
          headedDown
            ? "post_basho_press.bubble_watch_down"
            : "post_basho_press.bubble_watch_escape",
          {
            SHIKONA: r.shikona,
            N: losses.toString(),
            M: wins.toString(),
            rikishiId: r.id,
          }
        ),
        `press-bubble-${r.id}-${bashoName}-${year}`,
        "notable"
      );
      notables++;
    }
  }
}

export const PostBashoPressService = {
  generatePressConference,
  generateChampionLines,
  generatePrizeWinnerLines,
  generateYokozunaBidLines,
  generateOzekiStakeLines,
  generateLowerDivisionChampionLines,
};
