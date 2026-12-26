/**
 * faithfulAdvance.ts — tick-faithful multi-day advance for measurement probes.
 *
 * CRITICAL harness distinction (V18-B03): the tick pipeline has NO autonomous
 * exit arm from active_basho — basho termination is the interactive END_BASHO
 * action. `advanceDaysFast(world, n, { autonomous: true })` therefore spins
 * forever inside a never-ending basho (day counter 20, 30, 90+), never
 * concludes the tournament, never archives history, never records career
 * performance — any metabolism/attrition measurement taken with it is an
 * artifact, not game reality.
 *
 * The player-facing time-skip (runHoliday) instead wraps the day-by-day tick
 * with `concludeBashoIfOver` — the same canonical END_BASHO sequence — and
 * runs full daily micro phases (no skips). This module reproduces exactly
 * that semantics for probes: what the player experiences is what gets
 * measured.
 */

import { advanceWithGates } from "@/engine/tick/advanceWithGates";
import { endBasho } from "@/engine/core/world";
import { BASHO_FINAL_DAY } from "@/constants/engine/calendar";
import type { WorldState } from "@/engine/types/world";

/** Mirror of holiday.ts's private wrapper — canonical basho conclusion once
 * senshuraku has been played out. */
export function concludeBashoIfOver(w: WorldState): WorldState {
  if (w.cyclePhase !== "active_basho") return w;
  if ((w.competition.basho?.day ?? 0) <= BASHO_FINAL_DAY) return w;
  return endBasho(w);
}

/**
 * Advance `days` days with full tick fidelity: advanceOneDay semantics
 * (daily micro phases included — no skipDailyMicroPhases), canonical basho
 * conclusion, no interactive halts. Chunked through advanceWithGates' 500-day
 * cap. Unlike runHoliday this does NOT stop at active_basho entry — long-horizon
 * probes need to play through tournaments, not wait at their gates.
 *
 * `opts.onDay` — read-only measurement observer, invoked exactly once per
 * advanced day after advanceOneDay and the canonical concludeBashoIfOver
 * transform, before the next day begins. The observer must not mutate
 * world/RNG state; observer exceptions abort the caller as instrumentation
 * failure rather than being swallowed.
 *
 * Freeze guard: `advanceOneDay` early-returns the unchanged world when
 * `world.gameOver` is set — the day is NOT consumed — but advanceWithGates
 * still counts the iteration and fires onProgress. A frozen world would
 * therefore produce repeated callbacks with identical state and silently
 * corrupt daily-resolution measurement. The guard below validates forward
 * progress on every invocation — whether or not the caller supplied an
 * observer — and throws an instrumentation error unless each advanced day's
 * dayIndexGlobal is exactly previous + 1. It fires before the probe's own
 * callback runs, and catches any future freeze mode as well.
 */
export function advanceDaysFaithful(
  world: WorldState,
  days: number,
  opts?: { onDay?: (world: WorldState) => void }
): WorldState {
  let current = world;
  let remaining = days;
  let lastDayIndex = world.dayIndexGlobal;
  while (remaining > 0) {
    const chunk = Math.min(remaining, 490);
    const result = advanceWithGates(current, {
      maxDays: chunk,
      autonomous: true,
      transformWorld: concludeBashoIfOver,
      onProgress: (_daysAdvanced, w) => {
        if (w.dayIndexGlobal !== lastDayIndex + 1) {
          throw new Error(
            `faithfulAdvance instrumentation failure: frozen or non-incrementing world — ` +
              `dayIndexGlobal ${w.dayIndexGlobal}, expected ${lastDayIndex + 1} ` +
              `(gameOver freeze or pipeline halt consumes no day)`
          );
        }
        lastDayIndex = w.dayIndexGlobal;
        opts?.onDay?.(w);
      },
    });
    current = result.world;
    // Safety: if the loop somehow cannot advance (halted every day), break
    // rather than spin — a measurement that stops early beats one that hangs.
    if (result.daysAdvanced === 0) break;
    remaining -= result.daysAdvanced;
    if (result.stoppedBy !== "maxDays") break;
  }
  return current;
}
