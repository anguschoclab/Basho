/**
 * concludeBasho.ts
 * ================
 * Tournament conclusion: yusho resolution, lower-division playoffs,
 * narratives (justice-done, Ozeki comeback, post-basho press),
 * prize merging, and mochikyukin accumulation.
 *
 * Extracted from CompetitionService.ts (function-length decomposition).
 */

import { createImpactBuilder, ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { accumulateMochikyukinPoints } from "@/engine/economy/MochikyukinService";
import { applyBashoPatronage } from "@/engine/economy/OutsideIncomeService";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  resolvePlayoffs,
  calculateStandings,
  calculateDivisionStandings,
  resolveDivisionPlayoffs,
} from "@/engine/lifecycle/PlayoffResolver";
import {
  distributePrizes,
  payBashoTeate,
  paySanyakuBashoAllowance,
} from "@/engine/lifecycle/PrizeDistribution";
import { recordBashoHistory } from "@/engine/lifecycle/BashoHistory";
import {
  computeConcludedLeagueAttendance,
  fillMissingAttendanceDays,
} from "@/engine/attendance/AttendanceService";
import { BASHO_DAYS } from "@/constants/engine/calendar";
import { getRikishi } from "@/engine/core/queries";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngFromSeed } from "@/engine/core/rng";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import type { Milestone } from "@/engine/types/history";
import type { Id } from "@/engine/types/common";
import type { BashoState, MatchSchedule } from "@/engine/types/basho";
import { BASHO_CALENDAR } from "@/engine/calendar/calendar";
import { PostBashoPressService } from "@/engine/narrative/PostBashoPressService";
import { accumulateTrainingCultureFeedback } from "@/engine/legacy/trainingCultureFeedback";

/**
 * Conclude Tournament Competition — handles yusho, prizes, and playoffs.
 * Returns StateImpact describing competition conclusion instead of mutating directly.
 *
 * Algorithm:
 * 1. Calculate standings to determine yusho candidates
 * 2. If tie for first, resolve playoffs
 * 3. Distribute prizes (sansho, kinboshi, etc.)
 * 4. Record basho history and phase transitions
 * 5. Pay basho teate to non-sekitori rikishi
 * 6. Pay kinboshi stipends
 * 7. Accumulate mochikyukin points for sekitori
 * 8. Merge all impacts together
 *
 * @param {WorldState} world - Current world state.
 * @returns {StateImpact} Impact describing competition conclusion.
 *
 * @example
 * ```ts
 * const impact = concludeBashoCompetition(world);
 * const updatedWorld = resolveImpacts(world, [impact]);
 * ```
 */
export function concludeBashoCompetition(world: WorldState): StateImpact {
  const builder = createImpactBuilder("concludeBashoCompetition");
  if (!world.competition.basho) return builder.build();

  // Defensive attendance completion — normally a no-op; protects unusual
  // callers. Use the completed basho consistently for every downstream
  // helper rather than mixing pre/post-completion objects.
  const basho = fillMissingAttendanceDays(world, world.competition.basho);
  if (basho !== world.competition.basho) {
    world = { ...world, competition: { ...world.competition, basho } };
    builder.updateCompetition({ basho: basho });
  }

  // League commercial climate updates exactly once per basho conclusion:
  // final streak positions, trailing gate revenue, interest drift.
  if (basho.attendance) {
    builder.updateCompetition({ attendanceState: computeConcludedLeagueAttendance(world, basho) });
  }

  // The headline yūshō is the MAKUUCHI championship — a lower-division
  // zensho must never outrank it. Lower divisions get their own winners via
  // divisionYushoMap below. Fall back to the merged table only for worlds
  // that have no makuuchi rikishi at all (e.g. a brand-new stable).
  const makuuchiStandings = calculateDivisionStandings(basho, world, "makuuchi");
  const { topCandidates, bestWins } =
    makuuchiStandings.topCandidates.length > 0 ? makuuchiStandings : calculateStandings(basho);

  if (topCandidates.length === 0) return builder.build();

  let yusho = topCandidates[0];
  const playoffMatches = [] as MatchSchedule[];

  if (topCandidates.length > 1) {
    const playoffResult = resolvePlayoffs(world, basho, topCandidates);
    yusho = playoffResult.winner;
    playoffMatches.push(...playoffResult.matches);

    const champ = getRikishi(world, yusho);
    const playoffPbpLines = playoffResult.matches.flatMap((m) => m.result?.pbpLines ?? []);
    builder.logEvent(
      "BOUT_RESOLVED",
      "narrative",
      {
        status: "playoff_result",
        shikona: champ?.shikona ?? yusho,
        score: topCandidates.length,
        delta: bestWins,
        pbpLines: playoffPbpLines,
      },
      { rikishiId: yusho }
    );
  }

  const { divisionYushoMap, divisionHadPlayoff, divisionTopCandidates } =
    resolveDivisionPlayoffsBlock(world, basho, builder, playoffMatches);
  emitJusticeDone(world, basho, yusho, builder);

  // W6.5 training-culture emergence — every heya (player included; the parity
  // invariant) accumulates culture drift from the basho's results against its
  // actual practice. Yusho confirmation spans makuuchi and every lower division.
  const yushoWinnerIds = new Set<Id>([yusho, ...Object.values(divisionYushoMap)]);
  accumulateTrainingCultureFeedback(world, basho, yushoWinnerIds, builder);

  const { prizes, impact: prizeImpact } = distributePrizes(world, basho, yusho);
  mergePrizeImpact(builder, prizeImpact);

  // Record basho history and phase transitions
  const historyImpact = recordBashoHistory(
    world,
    basho,
    yusho,
    topCandidates,
    playoffMatches,
    prizes,
    bestWins
  );

  const yushoWinner = getRikishi(world, yusho);
  emitOzekiComeback(world, basho, yusho, yushoWinner, builder);
  emitPostBashoPress(
    world,
    basho,
    yusho,
    yushoWinner,
    topCandidates,
    prizes,
    divisionYushoMap,
    builder,
    divisionHadPlayoff,
    divisionTopCandidates
  );

  // Pay basho teate to non-sekitori rikishi. Writers emit absolute `economics`
  // objects — resolve progressively so each composes on the prize credits
  // rather than overwriting them via mergeImpacts' shallow entity merge.
  const postPrizeWorld = resolveImpacts(world, [builder.build(), historyImpact]);
  const teateImpact = payBashoTeate(postPrizeWorld);
  const postTeateWorld = resolveImpacts(postPrizeWorld, [teateImpact]);
  // 本場所特別手当 — per-basho sanyaku+ allowance, pro-rated by days contested.
  // Writers emit absolute `economics` objects — resolve progressively so each
  // composes on the previous credits rather than overwriting them via
  // mergeImpacts' shallow entity merge (V22-24: the patronage write computed
  // on the same base was silently zeroing this allowance for every san'yaku).
  const sanyakuAllowanceImpact = paySanyakuBashoAllowance(postTeateWorld);
  const postAllowanceWorld = resolveImpacts(postTeateWorld, [sanyakuAllowanceImpact]);
  // 御祝儀 — personal tanimachi/kōenkai gifts at post-tournament parties,
  // star-scaled (outside income, distinct from JSA prizes above).
  const patronageImpact = applyBashoPatronage(postAllowanceWorld);
  const postPatronageWorld = resolveImpacts(postAllowanceWorld, [patronageImpact]);

  // Kinboshi compensation flows exclusively through mochikyukin accumulation
  // below (+10 pts/star at ¥4,000/pt, paid every 2 months while sekitori) —
  // the JSA model has no separate one-time stipend.
  const mochikyukinImpact = accumulateAllMochikyukin(postPatronageWorld, basho, yusho);

  // Merge impacts together
  return mergeImpacts([
    builder.build(),
    historyImpact,
    teateImpact,
    sanyakuAllowanceImpact,
    patronageImpact,
    mochikyukinImpact,
  ]);
}

/**
 * Per-division playoffs for lower divisions (juryo, makushita, sandanme,
 * jonidan, jonokuchi). Returns the division→yusho-winner map.
 */
function resolveDivisionPlayoffsBlock(
  world: WorldState,
  basho: BashoState,
  builder: ImpactBuilder,
  playoffMatches: MatchSchedule[]
): {
  divisionYushoMap: Record<string, Id>;
  divisionHadPlayoff: Set<string>;
  divisionTopCandidates: Record<string, Id[]>;
} {
  const lowerDivisions = ["juryo", "makushita", "sandanme", "jonidan", "jonokuchi"];
  const allDivisionPlayoffLines: PbpLine[] = [];
  let divisionPlayoffCount = 0;
  const divisionYushoMap: Record<string, Id> = {};
  const divisionHadPlayoff = new Set<string>();
  const divisionTopCandidates: Record<string, Id[]> = {};

  for (const division of lowerDivisions) {
    const divStandings = calculateDivisionStandings(basho, world, division);
    if (divStandings.topCandidates.length > 0) {
      divisionTopCandidates[division] = [...divStandings.topCandidates];
      // Record division yusho winner (top candidate, or playoff winner if playoff occurred)
      if (divStandings.topCandidates.length > 1) {
        divisionPlayoffCount++;
        divisionHadPlayoff.add(division);
        const divResult = resolveDivisionPlayoffs(
          world,
          basho,
          divStandings.topCandidates,
          division
        );
        allDivisionPlayoffLines.push(...divResult.narrativeLines);
        playoffMatches.push(...divResult.matches);
        // Crown the RESOLVER's winner — a tomoe-sen that stalls settles by
        // kuji, and the drawn winner is not necessarily the last bout's
        // victor (V21-05: the press conference used to crown the wrong man).
        divisionYushoMap[division] = divResult.winner;
      } else {
        // Single clear winner — no playoff needed
        divisionYushoMap[division] = divStandings.topCandidates[0];
      }
    }
  }

  // Schedule delay narrative if multiple division playoffs occurred OR total playoff bouts > 3
  const totalPlayoffBouts = playoffMatches.length;
  if (divisionPlayoffCount >= 2 || totalPlayoffBouts > 3) {
    const scheduleRng = rngFromSeed(
      `schedule-delay-${basho.bashoName}-${world.year}`,
      "narrative",
      "playoff"
    );
    const delayLine = BardEngine.resolve(scheduleRng, "playoff.schedule_delay", {});
    if (delayLine.text) {
      allDivisionPlayoffLines.push({
        text: delayLine.text,
        id: `schedule-delay-${basho.bashoName}-${world.year}`,
        phase: "post_bout",
        tags: ["schedule_delay", "playoff"],
      });
    }
  }

  // Log division playoff narrative if any occurred
  if (allDivisionPlayoffLines.length > 0) {
    builder.logEvent(
      "BASHO_STATUS",
      "basho",
      {
        status: "division_playoffs",
        incident: "Lower Division Playoffs",
        narrative: allDivisionPlayoffLines,
        divisionPlayoffCount,
        bashoName: basho.bashoName,
      },
      { importance: "notable" }
    );
  }

  return { divisionYushoMap, divisionHadPlayoff, divisionTopCandidates };
}

/**
 * Justice done narrative — if yusho winner suffered a monoii loss earlier in the basho.
 */
function emitJusticeDone(
  world: WorldState,
  basho: BashoState,
  yusho: Id,
  builder: ImpactBuilder
): void {
  const justiceDoneRng = rngFromSeed(
    `justice-${basho.bashoName}-${world.year}`,
    "narrative",
    "playoff"
  );
  for (const match of basho.matches ?? []) {
    if (match.result?.monoii && match.result.loserRikishiId === yusho) {
      const r = getRikishi(world, yusho);
      if (r) {
        const justiceLine = BardEngine.resolve(justiceDoneRng, "playoff.justice_done", {
          SHIKONA: r.shikona,
          rikishiId: r.id,
        });
        if (justiceLine.text) {
          builder.logEvent(
            "BASHO_STATUS",
            "basho",
            {
              status: "justice_done",
              incident: "Justice Done",
              shikona: r.shikona,
              rikishiId: r.id,
              statement: justiceLine.text,
              bashoName: basho.bashoName,
            },
            { rikishiId: r.id, importance: "major" }
          );
        }
        break;
      }
    }
  }
}

/**
 * Merges a prize StateImpact into the conclusion builder.
 */
function mergePrizeImpact(builder: ImpactBuilder, prizeImpact: StateImpact): void {
  if (prizeImpact.entities?.rikishiUpdates) {
    for (const [id, update] of prizeImpact.entities.rikishiUpdates) {
      builder.updateRikishi(id, update);
    }
  }
  if (prizeImpact.entities?.heyaUpdates) {
    for (const [id, update] of prizeImpact.entities.heyaUpdates) {
      builder.updateHeya(id, update);
    }
  }
  if (prizeImpact.events) {
    for (const event of prizeImpact.events) {
      builder.logEvent(event.type, event.category, event.data, {
        heyaId: event.heyaId,
        rikishiId: event.rikishiId,
        importance: event.importance,
      });
    }
  }
}

/**
 * Ozeki demotion comeback yusho detection and milestone event.
 */
function emitOzekiComeback(
  world: WorldState,
  basho: BashoState,
  yusho: Id,
  yushoWinner: ReturnType<typeof getRikishi>,
  builder: ImpactBuilder
): void {
  if (yushoWinner?.wasDemotedFromOzeki !== true) return;

  const comebackRng = rngFromSeed(
    `comeback-yusho-${yusho}-${basho.bashoName}-${world.year}`,
    "narrative",
    "comeback"
  );
  const comebackLine = BardEngine.resolve(comebackRng, "post_basho_press.ozeki_comeback_yusho", {
    SHIKONA: yushoWinner.shikona,
    rikishiId: yusho,
  });
  const comebackPbpLines: PbpLine[] = [];
  if (comebackLine.text) {
    comebackPbpLines.push({
      text: comebackLine.text,
      id: `comeback-yusho-${yusho}-${basho.bashoName}-${world.year}`,
      phase: "post_bout",
      tags: ["comeback", "ozeki_demotion"],
    });
  }
  const reflectionLine = BardEngine.resolve(
    comebackRng,
    "post_basho_press.ozeki_comeback_reflection",
    {
      SHIKONA: yushoWinner.shikona,
      rikishiId: yusho,
    }
  );
  if (reflectionLine.text) {
    comebackPbpLines.push({
      text: reflectionLine.text,
      id: `comeback-reflection-${yusho}-${basho.bashoName}-${world.year}`,
      phase: "post_bout",
      tags: ["comeback", "ozeki_demotion"],
    });
  }

  const bashoMonth = BASHO_CALENDAR[basho.bashoName]?.month ?? 1;
  const milestone: Milestone = {
    id: `milestone-comeback-${yusho}-${world.year}-${bashoMonth}`,
    type: "ozeki_demotion_comeback_yusho",
    title: "Ozeki Demotion Comeback Yusho",
    description: `${yushoWinner.shikona} became the first to respond to Ozeki demotion by taking the cup in the following meet.`,
    date: { year: world.year, month: bashoMonth },
  };

  builder.logEvent(
    "LIFECYCLE_EVENT",
    "milestone",
    {
      status: "historic_achievement",
      incident: "ozeki_demotion_comeback_yusho",
      shikona: yushoWinner.shikona,
      rikishiId: yusho,
      description: milestone.description,
      narrative: comebackPbpLines,
    },
    { rikishiId: yusho, importance: "headline" }
  );

  const existingMilestones = yushoWinner.milestones || [];
  builder.updateRikishi(yusho, {
    wasDemotedFromOzeki: false,
    milestones: [...existingMilestones, milestone],
  });
}

/**
 * Post-basho press conference PBP generation and event.
 */
function emitPostBashoPress(
  world: WorldState,
  basho: BashoState,
  yusho: Id,
  yushoWinner: ReturnType<typeof getRikishi>,
  topCandidates: Id[],
  prizes: ReturnType<typeof distributePrizes>["prizes"],
  divisionYushoMap: Record<string, Id>,
  builder: ImpactBuilder,
  divisionHadPlayoff?: Set<string>,
  divisionTopCandidates?: Record<string, Id[]>
): void {
  const pressLines = PostBashoPressService.generatePressConference(world, {
    yushoId: yusho,
    junYushoIds: topCandidates,
    // W AA — kettei-sen flag: >1 tied leader means a playoff decided the cup.
    wonViaPlayoff: topCandidates.length > 1,
    ginoSho: prizes.ginoSho,
    kantosho: prizes.kantosho,
    shukunsho: prizes.shukunsho,
    bashoName: basho.bashoName,
    year: world.year,
    divisionYushoMap,
    // W AA7 — lower-division playoff context.
    playoffDivisions: divisionHadPlayoff,
    divisionTopCandidates,
    // Cup-presentation crowd copy keys off the persisted day-15 facts only.
    finalDayAttendance: (() => {
      const finalDay = basho.attendance?.days.find((d) => d.day === BASHO_DAYS);
      return finalDay ? { sellout: finalDay.sellout, fullHouse: finalDay.fullHouse } : undefined;
    })(),
  });
  if (pressLines.length > 0) {
    builder.logEvent(
      "BASHO_STATUS",
      "basho",
      {
        status: "post_basho_press_conference",
        incident: "Post-Basho Press Conference",
        shikona: yushoWinner?.shikona ?? "Unknown",
        rikishiId: yusho,
        narrative: pressLines,
        bashoName: basho.bashoName,
      },
      { importance: "major" }
    );
  }
}

/**
 * Accumulate mochikyukin points for all sekitori rikishi.
 */
function accumulateAllMochikyukin(world: WorldState, basho: BashoState, yusho: Id): StateImpact {
  const mochikyukinImpact = createImpactBuilder("mochikyukinAccumulation");
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (!r) continue;
    if (r.division !== "makuuchi" && r.division !== "juryo") continue;

    const bashoWins = r.currentBashoWins ?? 0;
    const bashoLosses = r.currentBashoLosses ?? 0;
    const netWins = bashoWins - bashoLosses;
    const isYusho = id === yusho;
    const kinboshiThisBasho = basho.kinboshiThisBasho?.[id] ?? 0;
    const bashoDraws = basho.standings.get(id)?.draws ?? r.currentBashoDraws ?? 0;
    const isZenshoYusho = isYusho && bashoLosses === 0 && bashoDraws === 0;

    const impact = accumulateMochikyukinPoints(world, id, {
      netWins,
      isYusho,
      isZenshoYusho,
      kinboshiEarned: kinboshiThisBasho,
    });

    if (impact.entities?.rikishiUpdates) {
      for (const [rid, update] of impact.entities.rikishiUpdates) {
        mochikyukinImpact.updateRikishi(rid, update);
      }
    }
  }

  return mochikyukinImpact.build();
}
