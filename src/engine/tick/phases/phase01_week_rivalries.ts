/**
 * phase01_week_rivalries.ts
 * =========================
 * Pipeline Phase: Weekly Narrative Maintenance.
 *
 * Responsibilities:
 * 1. Decay rivalry heat, closeness, and spite for all pairs.
 * 2. Prune cold and stale rivalries.
 * 3. Trim the global EngineEvent log to prevent memory leaks.
 */

import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { HEYA_HEAT_WEEKLY_DECAY, type RivalriesState, type RivalryPairState } from "@/constants/engine/rivalry";
import { deriveTone } from "@/engine/narrative/RivalryHeatService";
import { clamp } from "@/engine/utils/math";
import {
  MAX_EVENT_AGE_WEEKS,
  RIVALRY_DECAY_THRESHOLDS,
  RIVALRY_DECAY_RATES,
  RIVALRY_PRUNING,
} from "@/constants/engine/time";
import { isDurableEvent } from "@/engine/events/events";
import {
  MAX_RIVALRY_HEAT,
  MAX_RIVALRY_CLOSENESS,
  MAX_RIVALRY_SPITE,
} from "@/constants/engine/bout";

/**
 * L5 — heya-pair heat decays too. Before the C11 lane activated the
 * heya-rivalry channel (the bout hook's winner-stable derivation fix),
 * heyaRivalryPairs was a permanently empty map, so the missing decay was
 * invisible. With the channel live, undecaying +3-per-bout gains saturate
 * every pair at 100 within a few years — heat would carry no information
 * and every heat-gated channel (C11 influence appetite, distortion rules,
 * training harmony) would fire universally. Flat weekly cooling yields an
 * informative equilibrium: rarely-meeting pairs cool out and cull at zero;
 * active cross-stable competition stabilizes mid-band; sustained
 * title-stakes friction holds fierce.
 */
function decayHeyaRivalryPairs(
  heyaRivalryPairs: RivalriesState["heyaRivalryPairs"] | undefined
): NonNullable<RivalriesState["heyaRivalryPairs"]> {
  const next: NonNullable<RivalriesState["heyaRivalryPairs"]> = {};
  for (const [hKey, hPair] of Object.entries(heyaRivalryPairs ?? {})) {
    const cooled = clamp(hPair.heat - HEYA_HEAT_WEEKLY_DECAY, 0, MAX_RIVALRY_HEAT);
    // heat-0 pairs cull — dead entries never accumulate unbounded.
    if (cooled > 0) next[hKey] = { ...hPair, heat: cooled };
  }
  return next;
}

export function phase01_week_rivalries(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_rivalries");

  // 1. Rivalry Decay
  if (world.narrative.rivalriesState) {
    const nextPairs: Record<string, RivalryPairState> = {};
    const week = world.calendar?.currentWeek ?? 0;
    const currentPairs = world.narrative.rivalriesState.pairs || {};

    for (const key in currentPairs) {
      if (!Object.prototype.hasOwnProperty.call(currentPairs, key)) continue;
      const pair = currentPairs[key];
      const weeksSince = week - (pair.lastMetWeek ?? 0);

      // Retired-member pruning (D22): a rivalry with a retired or archived
      // member can never meet again — heat only decays and no consumer reads
      // the tail (every scan filters heat or active-roster membership). The
      // historical substrate survives in each member's archived h2h record in
      // cold storage, so the denormalized pair row is pure accumulation.
      const a = world.rikishi.get(pair.aId);
      const b = world.rikishi.get(pair.bId);
      if (!a || a.isRetired || !b || b.isRetired) continue;

      // Skip decay for already cold pairs (optimization)
      const isCold =
        pair.heat < RIVALRY_PRUNING.MIN_HEAT &&
        pair.meetings < RIVALRY_PRUNING.MIN_MEETINGS &&
        weeksSince > RIVALRY_DECAY_THRESHOLDS.LONG_TERM;
      if (isCold) continue;

      const nextPair = { ...pair };
      const decay =
        weeksSince <= RIVALRY_DECAY_THRESHOLDS.SHORT_TERM
          ? RIVALRY_DECAY_RATES.HEAT.SHORT
          : weeksSince <= RIVALRY_DECAY_THRESHOLDS.MEDIUM_TERM
            ? RIVALRY_DECAY_RATES.HEAT.MEDIUM
            : RIVALRY_DECAY_RATES.HEAT.LONG;

      nextPair.heat = clamp(nextPair.heat - decay, 0, MAX_RIVALRY_HEAT);
      nextPair.closeness = clamp(
        nextPair.closeness - RIVALRY_DECAY_RATES.CLOSENESS,
        0,
        MAX_RIVALRY_CLOSENESS
      );
      nextPair.spite = clamp(nextPair.spite - RIVALRY_DECAY_RATES.SPITE, 0, MAX_RIVALRY_SPITE);
      nextPair.tone = deriveTone(nextPair);

      nextPairs[key] = nextPair;
    }

    const nextHeyaPairs = decayHeyaRivalryPairs(
      world.narrative.rivalriesState.heyaRivalryPairs
    );

    builder.updateNarrative({
      rivalriesState: {
        ...world.narrative.rivalriesState,
        pairs: nextPairs,
        heyaRivalryPairs: nextHeyaPairs,
      },
    });
  }

  // 2. Event Log Trimming
  if (world.narrative.events) {
    const eventsState = { ...world.narrative.events };
    // ev.week already stores the monotonic calendar.currentWeek — the old
    // `year * 52 + week` formula mixed calendar year with a never-resetting
    // week counter and double-counted, trimming events ~2x too early.
    const currentWeek = world.calendar?.currentWeek ?? world.week ?? 0;
    const targetWeeks = currentWeek - MAX_EVENT_AGE_WEEKS;
    const log = eventsState.log;

    // Find first recent event
    let left = 0;
    let right = log.length - 1;
    let firstRecentIndex = log.length;

    while (left <= right) {
      const mid = (left + right) >> 1;
      const ev = log[mid];
      const evTotalWeeks = ev.week;

      if (evTotalWeeks >= targetWeeks) {
        firstRecentIndex = mid;
        right = mid - 1;
      } else {
        left = mid + 1;
      }
    }

    // Iterate forward over stale events to see if any need removal
    let needsTrim = false;
    let firstIndexToRemove = -1;

    for (let i = 0; i < firstRecentIndex; i++) {
      const ev = log[i];
      if (!isDurableEvent(ev)) {
        needsTrim = true;
        firstIndexToRemove = i;
        break;
      }
    }

    let newLog;
    if (!needsTrim) {
      newLog = log;
    } else {
      newLog = [];

      // Keep everything before the first removed event
      for (let i = 0; i < firstIndexToRemove; i++) {
        newLog.push(log[i]);
      }

      // Filter the remaining stale events
      for (let i = firstIndexToRemove + 1; i < firstRecentIndex; i++) {
        const ev = log[i];
        if (isDurableEvent(ev)) {
          newLog.push(ev);
        }
      }

      // Keep all recent events
      for (let i = firstRecentIndex; i < log.length; i++) {
        newLog.push(log[i]);
      }
    }

    // Note: Dedupe cleanup is harder without mutation, so we'll just return the log for now
    // or we can recreate the dedupe set.
    builder.updateNarrative({
      events: {
        ...eventsState,
        log: newLog,
      },
    });
  }

  return builder.build();
}
