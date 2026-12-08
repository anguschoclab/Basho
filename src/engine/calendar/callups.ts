/**
 * Division callup planning.
 *
 * Extracted from calendar/schedule.ts in the Wave 6 monolith split — the
 * cross-division callup responsibility: deciding which rikishi are withheld
 * from their own division's Swiss pool, called up, or reserved for fixed
 * cross bouts. Leaf-ward of the scheduling orchestration: these functions
 * are consumed BY scheduleDivisionDay/scheduleJuryoWithCrossover and never
 * call back into it.
 */

import type { BashoState, MatchSchedule } from "@/engine/types/basho";
import type { DivisionCallupPlan } from "@/engine/types/calendar";
import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import {
  getDivisionExpectedSize,
  activeDivisionRoster,
  needsScheduleForDay,
} from "@/engine/calendar/scheduleHelpers";
import { getActiveRikishi } from "@/engine/core/selectors";
import { CALLUP_CASCADE_ORDER, EIGHTH_BOUT_DAY } from "@/constants/engine/matchmaking";
import {
  byTopRank,
  byBottomRank,
  committedBoutCounts,
  firstLegalCrossPair,
  hasMaximumBoutCapacity,
  hasRegularBoutCapacity,
  matchDayIndex,
  resolveJonokuchiFill,
} from "./torikumiHelpers";

/**
 * The complete callup plan for a day, computed top-down before any division
 * schedules. In honbasho nobody sits out: an odd pool absorbs the top rikishi
 * of the division below (a fixed bout against the receiving division's bottom
 * man), which can leave THAT division odd — the cascade continues down to
 * jonokuchi, where a maezumo entrant or an 8th bout (hachiban-zumo) fills.
 */
// DivisionCallupPlan lives in types/calendar.ts — shared with
// torikumiHelpers without a circular back-reference. Re-exported here so
// existing importers of this module keep working.
export type { DivisionCallupPlan } from "@/engine/types/calendar";

/**
 * Plan the juryo → makuuchi crossover for a day.
 *
 * When the makuuchi card is odd, the JSA calls up the top-ranked juryo
 * rikishi to face the lowest-ranked makuuchi man. The callup is planned
 * BEFORE the division loop so juryo scheduling can exclude him — his
 * vacated juryo slot then back-fills through the makushita crossover,
 * mirroring the real torikumi cascade.
 *
 * Returns null when makuuchi is even, no healthy juryo candidate exists,
 * or either division isn't scheduled today.
 */
export function planJuryoCallupForMakuuchi(
  world: WorldState,
  basho: BashoState,
  day: number,
  rosterByDiv?: Map<Division, Rikishi[]>,
  busyTodayArg?: Set<string>
): { juryoId: string; makuuchiId: string } | null {
  if (!needsScheduleForDay("makuuchi", day) || !needsScheduleForDay("juryo", day)) return null;

  const boutCounts = committedBoutCounts(world, basho, day);
  const makuuchiPool = (
    rosterByDiv?.get("makuuchi") ?? activeDivisionRoster(world, "makuuchi")
  ).filter((r) => hasRegularBoutCapacity(r, boutCounts));
  if (makuuchiPool.length < 3 || makuuchiPool.length % 2 === 0) return null;

  // Skip anyone already booked today (defensive — callers schedule divisions
  // in one pass, but standalone invocations may follow a partial card).
  const busyToday =
    busyTodayArg ??
    new Set(
      basho.matches.filter((m) => m.day === day).flatMap((m) => [m.eastRikishiId, m.westRikishiId])
    );

  // The JSA calls up the top juryo man — a hurt rikishi isn't promoted into
  // a harder bout, so the candidates skip `injured` (he still fights his
  // juryo bout via the normal card, which the competing-injury rules cover).
  const callupCandidates = (rosterByDiv?.get("juryo") ?? activeDivisionRoster(world, "juryo"))
    .filter((r) => !r.injured && !busyToday.has(r.id) && hasRegularBoutCapacity(r, boutCounts))
    .sort((a, b) => {
      const byRank = (a.rankNumber ?? 99) - (b.rankNumber ?? 99);
      if (byRank !== 0) return byRank;
      if (a.side !== b.side) return a.side === "east" ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    });
  if (callupCandidates.length === 0) return null;

  // The odd man out is the lowest-ranked makuuchi rikishi — matching real
  // torikumi where the callup opens the session against the bottom of the
  // card. Candidates scan bottom-up: the absolute bars (no stablemates, no
  // rematch) then pick the first legal combination, which rotates the duty
  // day-over-day instead of pinning one pair for the whole basho.
  const hostCandidates = [...makuuchiPool].sort((a, b) => {
    const byRank = (b.rankNumber ?? 0) - (a.rankNumber ?? 0);
    if (byRank !== 0) return byRank;
    if (a.side !== b.side) return a.side === "west" ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });

  const cross = firstLegalCrossPair(basho, hostCandidates, callupCandidates, day);
  if (!cross) return null;
  return { juryoId: cross.callup.id, makuuchiId: cross.host.id };
}

/** Lower-division odd-pool fill — extracted from planDivisionCallups for
 *  the function-length budget. Odd pool → fill from the IMMEDIATELY lower
 *  division through the absolute bars; jonokuchi falls back to maezumo or
 *  an eighth-bout fill. See the cascade comments in planDivisionCallups. */
function planLowerDivisionFill(args: {
  world: WorldState;
  basho: BashoState;
  day: number;
  D: Division;
  plan: DivisionCallupPlan;
  boutCounts: Map<string, number>;
  rosterByDiv: Map<Division, Rikishi[]>;
  roster: Rikishi[];
  excludedEverywhere: () => Set<string>;
  boutId: (e: string, w: string) => string;
  markExcluded: (d: Division, id: string) => void;
  pushFixed: (d: Division, m: MatchSchedule) => void;
  busyToday: Set<string>;
}): void {
  const {
    world,
    basho,
    day,
    D,
    plan,
    boutCounts,
    rosterByDiv,
    roster,
    excludedEverywhere,
    boutId,
    markExcluded,
    pushFixed,
    busyToday,
  } = args;
  const sortedRoster = [...roster].sort(byBottomRank);
  if (sortedRoster.length % 2 === 0) return;

  let host: Rikishi | undefined;
  let callup: Rikishi | undefined;
  const donorDiv = CALLUP_CASCADE_ORDER[CALLUP_CASCADE_ORDER.indexOf(D) + 1] as
    Division | undefined;
  if (donorDiv) {
    const taken = excludedEverywhere();
    const donorCandidates = (rosterByDiv.get(donorDiv) ?? [])
      .filter(
        (r) =>
          !r.injured &&
          !taken.has(r.id) &&
          !busyToday.has(r.id) &&
          !r.isMaezumo &&
          hasMaximumBoutCapacity(r, boutCounts)
      )
      .sort(byTopRank);
    const cross = firstLegalCrossPair(basho, sortedRoster, donorCandidates, day);
    if (cross) {
      host = cross.host;
      callup = cross.callup;
      markExcluded(donorDiv, callup.id);
    }
  }

  if (!callup && D === "jonokuchi") {
    const fill = resolveJonokuchiFill(
      world,
      basho,
      day,
      excludedEverywhere(),
      plan,
      boutCounts,
      rosterByDiv
    );
    if (fill) {
      // Maezumo entrants and 8th-bout fills still obey the bars — scan
      // hosts against the single fill candidate.
      const cross = firstLegalCrossPair(basho, sortedRoster, [fill], day);
      if (cross) {
        host = cross.host;
        callup = cross.callup;
      }
    }
  }

  if (!callup || !host) return; // documented edge — the odd man sits.
  markExcluded(D, host.id);
  const isEighth =
    !callup.isMaezumo && day === EIGHTH_BOUT_DAY && (boutCounts.get(callup.id) ?? 0) > 0;
  pushFixed(D, {
    boutId: boutId(host.id, callup.id),
    day,
    eastRikishiId: host.id,
    westRikishiId: callup.id,
    crossDivisionCallupId: callup.id,
    ...(callup.isMaezumo ? {} : isEighth ? { eighthBoutForRikishiId: callup.id } : {}),
  });
}

export function planDivisionCallups(args: {
  world: WorldState;
  basho: BashoState;
  day: number;
  divisions?: Division[];
}): DivisionCallupPlan {
  const { world, basho, day } = args;
  const plan: DivisionCallupPlan = {
    excludeIds: new Map(),
    includePool: new Map(),
    fixedBouts: new Map(),
    maezumoToAdd: [],
  };
  // Parity checks run top-down in JSA cascade order; args.divisions only
  // selects WHICH divisions schedule today, never the direction of the scan.
  const scheduledSet = new Set<Division>(args.divisions ?? [...CALLUP_CASCADE_ORDER]);
  const order = CALLUP_CASCADE_ORDER.filter((d) => scheduledSet.has(d)) as Division[];

  // Single O(matches) pass — the hachiban-zumo scan would otherwise re-scan
  // every resolved match per lower-division candidate (~1.5M compares/day),
  // and the participant filter avoids a second pass for busyToday.
  const { busyToday } = matchDayIndex(basho, day);
  const boutCounts = committedBoutCounts(world, basho, day);
  // Single roster pass → per-division index — the cascade otherwise
  // re-filters the full active list per division + donor scan (~10-15
  // roster scans/day-plan; same disease as the bout-count rescans).
  const rosterByDiv = new Map<Division, Rikishi[]>();
  for (const r of getActiveRikishi(world)) {
    if (r.isKyujo || r.isMaezumo || r.isEphemeralMaezumo || r.isBanzukeGai) continue;
    const list = rosterByDiv.get(r.division);
    if (list) list.push(r);
    else rosterByDiv.set(r.division, [r]);
  }
  const excluded = (d: Division) => plan.excludeIds.get(d) ?? new Set<string>();
  const excludedEverywhere = () => {
    const all = new Set<string>();
    for (const s of plan.excludeIds.values()) for (const id of s) all.add(id);
    return all;
  };
  const rosterOf = (d: Division) =>
    (rosterByDiv.get(d) ?? []).filter(
      (r) => !excluded(d).has(r.id) && !busyToday.has(r.id) && hasRegularBoutCapacity(r, boutCounts)
    );
  const pushFixed = (d: Division, m: MatchSchedule) => {
    const list = plan.fixedBouts.get(d) ?? [];
    list.push(m);
    plan.fixedBouts.set(d, list);
  };
  const markExcluded = (d: Division, id: string) => {
    const s = plan.excludeIds.get(d) ?? new Set<string>();
    s.add(id);
    plan.excludeIds.set(d, s);
  };
  const boutId = (e: string, w: string) => `b-${world.year}-${basho.bashoName}-d${day}-${e}-${w}`;

  for (let i = 0; i < order.length; i++) {
    const D = order[i];
    if (!needsScheduleForDay(D, day)) continue;

    // Makuuchi keeps the W B juryo-callup semantics verbatim.
    if (D === "makuuchi") {
      const roster = rosterOf(D);
      if (roster.length % 2 === 1 && roster.length >= 3) {
        const cross = planJuryoCallupForMakuuchi(world, basho, day, rosterByDiv, busyToday);
        if (cross) {
          markExcluded("makuuchi", cross.makuuchiId);
          markExcluded("juryo", cross.juryoId);
          pushFixed("makuuchi", {
            boutId: boutId(cross.makuuchiId, cross.juryoId),
            day,
            eastRikishiId: cross.makuuchiId,
            westRikishiId: cross.juryoId,
            crossDivisionCallupId: cross.juryoId,
          });
        }
      }
      continue;
    }

    // Juryo fills roster shortfall via pool-merge (existing semantics) — the
    // plan merely fixes WHICH makushita men go, before their card is set.
    if (D === "juryo") {
      const roster = rosterOf(D);
      const oddSlots = getDivisionExpectedSize(D) - roster.length;
      if (oddSlots <= 0) {
        // Parity fallback: even expected size but odd actual pool.
        if (roster.length % 2 === 0) continue;
      }
      const taken = excludedEverywhere();
      const makushitaPool = (rosterByDiv.get("makushita") ?? [])
        .filter(
          (r) =>
            !r.injured &&
            !taken.has(r.id) &&
            !busyToday.has(r.id) &&
            hasMaximumBoutCapacity(r, boutCounts)
        )
        .sort(byTopRank);
      // Parity-only fills: absent (kyujo) rikishi are never "replaced" —
      // real torikumi crosses divisions strictly to solve an odd pool.
      // Filling per-absence produced industrial crossover volume (the
      // realism audit measured up to 40 juryo-makushita bouts in one basho
      // vs a real-life handful).
      let need = roster.length % 2 === 1 ? 1 : 0;
      need = Math.min(need, makushitaPool.length);
      const callups = makushitaPool.slice(0, Math.max(0, need));
      if (callups.length > 0) plan.includePool.set("juryo", callups);
      for (const c of callups) markExcluded("makushita", c.id);
      continue;
    }

    // Lower divisions: odd pool → fill from the IMMEDIATELY lower division
    // (real torikumi never joins non-adjacent divisions), pairing the first
    // combination that satisfies the absolute bars — no stablemates, no
    // rematch — scanning hosts bottom-up and donors top-down. Yesterday's
    // pair is barred today, so the fill duty rotates instead of pinning the
    // same two rikishi for the whole basho.
    planLowerDivisionFill({
      world,
      basho,
      day,
      D,
      plan,
      boutCounts,
      rosterByDiv,
      roster: rosterOf(D),
      excludedEverywhere,
      boutId,
      markExcluded,
      pushFixed,
      busyToday,
    });
  }

  return plan;
}
