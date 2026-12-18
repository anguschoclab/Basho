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
 */
export function advanceDaysFaithful(world: WorldState, days: number): WorldState {
  let current = world;
  let remaining = days;
  while (remaining > 0) {
    const chunk = Math.min(remaining, 490);
    const result = advanceWithGates(current, {
      maxDays: chunk,
      autonomous: true,
      transformWorld: concludeBashoIfOver,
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
