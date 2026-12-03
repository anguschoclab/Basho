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
import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import {
  getDivisionExpectedSize,
  activeDivisionRoster,
  needsScheduleForDay,
} from "@/engine/calendar/scheduleHelpers";
import { getActiveRikishi } from "@/engine/core/selectors";
import {
  CALLUP_CASCADE_ORDER,
  EIGHTH_BOUT_DAY,
} from "@/constants/engine/matchmaking";
import {
  byTopRank,
  byBottomRank,
  matchDayIndex,
  topFreeRikishi,
  resolveJonokuchiFill,
} from "./torikumiHelpers";

/**
 * The complete callup plan for a day, computed top-down before any division
 * schedules. In honbasho nobody sits out: an odd pool absorbs the top rikishi
 * of the division below (a fixed bout against the receiving division's bottom
 * man), which can leave THAT division odd — the cascade continues down to
 * jonokuchi, where a maezumo entrant or an 8th bout (hachiban-zumo) fills.
 */
export interface DivisionCallupPlan {
  /** Per-division natives withheld from that division's Swiss pool — either
   *  called UP to the division above, or reserved for a fixed cross bout. */
  excludeIds: Map<Division, Set<string>>;
  /** Juryo: makushita callups merged into the juryo Swiss pool. */
  includePool: Map<Division, Rikishi[]>;
  /** Fixed cross-division bouts appended to each receiving division's card. */
  fixedBouts: Map<Division, MatchSchedule[]>;
  /** Ephemeral maezumo entrants to persist via the schedule impact. */
  maezumoToAdd: Rikishi[];
}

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

  const makuuchiPool = rosterByDiv?.get("makuuchi") ?? activeDivisionRoster(world, "makuuchi");
  if (makuuchiPool.length < 3 || makuuchiPool.length % 2 === 0) return null;

  // Skip anyone already booked today (defensive — callers schedule divisions
  // in one pass, but standalone invocations may follow a partial card).
  const busyToday =
    busyTodayArg ??
    new Set(
      basho.matches.filter((m) => m.day === day).flatMap((m) => [m.eastRikishiId, m.westRikishiId])
    );

  // The JSA calls up the top juryo man — a hurt rikishi isn't promoted into
  // a harder bout, so the pick skips `injured` (he still fights his juryo
  // bout via the normal card, which the competing-injury rules cover).
  const callup = (rosterByDiv?.get("juryo") ?? activeDivisionRoster(world, "juryo"))
    .filter((r) => !r.injured && !busyToday.has(r.id))
    .sort((a, b) => {
      const byRank = (a.rankNumber ?? 99) - (b.rankNumber ?? 99);
      if (byRank !== 0) return byRank;
      if (a.side !== b.side) return a.side === "east" ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    })[0];
  if (!callup) return null;

  // The odd man out is the lowest-ranked makuuchi rikishi — matching real
  // torikumi where the callup opens the session against the bottom of the card.
  const oddMan = [...makuuchiPool].sort((a, b) => {
    const byRank = (b.rankNumber ?? 0) - (a.rankNumber ?? 0);
    if (byRank !== 0) return byRank;
    if (a.side !== b.side) return a.side === "west" ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  })[0];

  return { juryoId: callup.id, makuuchiId: oddMan.id };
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
  const { busyToday, boutCounts } = matchDayIndex(basho, day);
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
    (rosterByDiv.get(d) ?? []).filter((r) => !excluded(d).has(r.id) && !busyToday.has(r.id));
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
        .filter((r) => !r.injured && !taken.has(r.id) && !busyToday.has(r.id))
        .sort(byTopRank);
      let need = Math.max(oddSlots, roster.length % 2 === 1 ? 1 : 0);
      need = Math.min(need, 5, makushitaPool.length);
      // Keep the merged juryo pool even (within the 5-man joi cap).
      const cap = Math.min(5, makushitaPool.length);
      if ((roster.length + need) % 2 === 1 && need < cap) need++;
      const callups = makushitaPool.slice(0, Math.max(0, need));
      if (callups.length > 0) plan.includePool.set("juryo", callups);
      for (const c of callups) markExcluded("makushita", c.id);
      continue;
    }

    // Lower divisions: odd pool → top man of a lower division, fixed bout.
    const roster = rosterOf(D).sort(byBottomRank);
    if (roster.length % 2 === 0) continue;
    const bottom = roster[0];

    // Scan every division below D in cascade order — a donor division need
    // not be scheduling its own card today to supply its top man.
    let callup: Rikishi | undefined;
    const lowerDivs = CALLUP_CASCADE_ORDER.slice(CALLUP_CASCADE_ORDER.indexOf(D) + 1) as Division[];
    for (const lower of lowerDivs) {
      if (callup) break;
      callup = topFreeRikishi(rosterByDiv.get(lower), excludedEverywhere(), busyToday);
      if (callup) markExcluded(lower, callup.id);
    }

    if (!callup && D === "jonokuchi") {
      callup = resolveJonokuchiFill(
        world,
        basho,
        day,
        excludedEverywhere(),
        plan,
        boutCounts,
        rosterByDiv
      );
    }

    if (!callup) continue; // documented edge — the odd man sits.
    markExcluded(D, bottom.id);
    const isEighth =
      !callup.isMaezumo && day === EIGHTH_BOUT_DAY && (boutCounts.get(callup.id) ?? 0) > 0;
    pushFixed(D, {
      boutId: boutId(bottom.id, callup.id),
      day,
      eastRikishiId: bottom.id,
      westRikishiId: callup.id,
      crossDivisionCallupId: callup.id,
      ...(callup.isMaezumo ? {} : isEighth ? { eighthBoutForRikishiId: callup.id } : {}),
    });
  }

  return plan;
}
