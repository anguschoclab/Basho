/**
 * SeriousIllnessService.ts
 * ========================
 * W AA16 — rare serious-illness pipeline (the Kaizen precedent: an active
 * rikishi diagnosed mid-basho, kyujo on medical grounds, condition worsens
 * to terminal, death in service).
 *
 * Runs inside phase01_week_health OUTSIDE the !active_basho injury-roll gate:
 * illness can onset during a tournament (existing withdrawal reconciliation
 * then keeps the man off the remaining card).
 *
 * Flow:
 *   onset    — tiny weekly roll, age-scaled; sets seriousIllness + isKyujo
 *              with kyujoReason "illness" and logs an illness_diagnosis event.
 *   progress — each ill week: recovery roll (non-terminal) → clear flag +
 *              return; worsening roll → weeksSinceOnset accelerates toward
 *              ILLNESS_WEEKS_TO_TERMINAL → terminal; terminal → fatal roll
 *              → deceasedRikishi (the full retirement bookkeeping minus the
 *              oyakata conversion — the dead take no elder stock).
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { rngForWorld } from "@/engine/core/rng";
import { deceasedRikishi } from "@/engine/lifecycle/processRetirements";
import {
  ILLNESS_ONSET_WEEKLY_P,
  ILLNESS_ONSET_AGE_STEP,
  ILLNESS_ONSET_AGE_BASELINE,
  ILLNESS_RECOVER_WEEKLY_P,
  ILLNESS_WEEKS_TO_TERMINAL,
  ILLNESS_FATAL_WEEKLY_P,
  ILLNESS_WORSEN_WEEKLY_P,
  ILLNESS_TYPES,
} from "@/constants/engine/illness";

/**
 * Advance one week of illness state for a single rikishi. Returns true when
 * the rikishi object was mutated (caller queues builder.updateRikishi).
 * Death applies the full bookkeeping to the builder itself.
 */
export function tickSeriousIllness(
  world: WorldState,
  rikishi: Rikishi,
  builder: ImpactBuilder
): boolean {
  if (rikishi.isRetired || rikishi.deceased) return false;

  const rng = rngForWorld(world, "health", `illness::${rikishi.id}::${world.week}`);

  if (!rikishi.seriousIllness) {
    return rollOnset(world, rikishi, rng, builder);
  }

  const illness = rikishi.seriousIllness;
  illness.weeksSinceOnset += 1;

  if (!illness.terminal) {
    // Recovery — non-terminal diagnoses resolve back to active duty.
    if (rng.bool(ILLNESS_RECOVER_WEEKLY_P)) {
      rikishi.seriousIllness = undefined;
      rikishi.isKyujo = false;
      rikishi.kyujoReason = undefined;
      builder.logEvent(
        "LIFECYCLE_EVENT",
        "injury",
        {
          rikishiId: rikishi.id,
          heyaId: rikishi.heyaId,
          shikona: rikishi.shikona || rikishi.name,
          status: "illness_recovery",
        },
        { rikishiId: rikishi.id, heyaId: rikishi.heyaId }
      );
      return true;
    }

    // Worsening — extra roll accelerates the clock toward terminal.
    if (rng.bool(ILLNESS_WORSEN_WEEKLY_P)) {
      illness.weeksSinceOnset += 1;
    }
    if (illness.weeksSinceOnset >= ILLNESS_WEEKS_TO_TERMINAL) {
      illness.terminal = true;
      builder.logEvent(
        "LIFECYCLE_EVENT",
        "injury",
        {
          rikishiId: rikishi.id,
          heyaId: rikishi.heyaId,
          shikona: rikishi.shikona || rikishi.name,
          status: "illness_worsens",
          reason: illness.type,
        },
        { rikishiId: rikishi.id, heyaId: rikishi.heyaId, importance: "major" }
      );
    }
    return true;
  }

  // Terminal — the fatal roll.
  if (rng.bool(ILLNESS_FATAL_WEEKLY_P)) {
    deceasedRikishi(world, rikishi, `Deceased — ${illness.type}`, builder);
  }
  return true;
}

function rollOnset(
  world: WorldState,
  rikishi: Rikishi,
  rng: { bool(p: number): boolean; int(min: number, max: number): number },
  builder: ImpactBuilder
): boolean {
  const age = world.year - rikishi.birthYear;
  const ageScale = 1 + Math.max(0, age - ILLNESS_ONSET_AGE_BASELINE) * ILLNESS_ONSET_AGE_STEP;
  if (!rng.bool(ILLNESS_ONSET_WEEKLY_P * ageScale)) return false;

  const type = ILLNESS_TYPES[rng.int(0, ILLNESS_TYPES.length - 1)];
  rikishi.seriousIllness = {
    type,
    onsetYear: world.year,
    onsetMonth: world.calendar?.month ?? 1,
    weeksSinceOnset: 0,
  };
  rikishi.isKyujo = true;
  rikishi.kyujoReason = "illness";
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "injury",
    {
      rikishiId: rikishi.id,
      heyaId: rikishi.heyaId,
      shikona: rikishi.shikona || rikishi.name,
      status: "illness_diagnosis",
      reason: type,
    },
    { rikishiId: rikishi.id, heyaId: rikishi.heyaId, importance: "major" }
  );
  return true;
}
