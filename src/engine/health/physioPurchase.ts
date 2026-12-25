/**
 * src/engine/health/physioPurchase.ts
 * ===================================
 * BUY_PHYSIO (P6) — paid physiotherapy session that accelerates recovery.
 * Cost-gated variant of the free `treatInjury` path: one session reduces
 * `injuryWeeksRemaining` by 1 (min 0), costs PHYSIO_SESSION_COST, and is
 * only valid for an injured, non-retired rikishi of the player's heya.
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { getHeya, getRikishi } from "@/engine/core/queries";
import { clearedInjuryStatus } from "@/engine/health/BodyDefinitions";

export const PHYSIO_SESSION_COST = 80_000;
/** Max weeks a single session can remove. */
export const PHYSIO_WEEKS_PER_SESSION = 1;

export function buyPhysioSession(world: WorldState, rikishiId: string): StateImpact {
  const builder = createImpactBuilder("buyPhysioSession");
  const r = getRikishi(world, rikishiId);
  if (!r || r.isRetired) return builder.build();
  const heya = r.heyaId ? getHeya(world, r.heyaId) : undefined;
  if (!heya) return builder.build();
  if (!r.injured || (r.injuryWeeksRemaining ?? 0) <= 0) return builder.build();
  if ((heya.funds ?? 0) < PHYSIO_SESSION_COST) return builder.build();

  const nextWeeks = Math.max(0, (r.injuryWeeksRemaining ?? 0) - PHYSIO_WEEKS_PER_SESSION);
  builder.updateHeya(heya.id, { funds: Math.round(heya.funds - PHYSIO_SESSION_COST) });
  if (nextWeeks === 0) {
    // Zero-crossing = full recovery — write the canonical post-recovery
    // state exactly as the clearInjury/treatInjury/tickRikishiRecovery paths
    // do. Entity patches deep-merge, so a partial injuryStatus write leaves
    // type/severity/location/isInjured surviving from the injured base and
    // the bought-out rikishi keeps reading as injured to every injuryStatus
    // consumer (welfare pressure, kyujo evaluation, projections) — the same
    // defect class as S7/v18InjuryCleanup.
    builder.updateRikishi(rikishiId, {
      injuryWeeksRemaining: 0,
      injured: false,
      isKyujo: false,
      kyujoReason: undefined,
      medicalCertificate: undefined,
      recentlyReturnedFromInjury: true,
      injuryStatus: clearedInjuryStatus(),
    });
    builder.updateRikishiNestedField(rikishiId, "currentInjury", undefined);
  } else {
    // Mid-recovery decrement — the injury keeps its identity; only the
    // remaining time moves.
    builder.updateRikishi(rikishiId, {
      injuryWeeksRemaining: nextWeeks,
      injured: true,
      isKyujo: r.isKyujo,
      injuryStatus: r.injuryStatus
        ? { ...r.injuryStatus, weeksRemaining: nextWeeks, isInjured: true }
        : r.injuryStatus,
    });
  }
  if (
    r.isKyujo &&
    nextWeeks === 0 &&
    world.cyclePhase === "active_basho" &&
    world.competition.basho
  ) {
    builder.updateCompetition({
      basho: {
        ...world.competition.basho,
        reenteredOnDay: {
          ...(world.competition.basho.reenteredOnDay ?? {}),
          [rikishiId]: world.competition.basho.day,
        },
      },
    });
  }
  builder.logEvent(
    "MEDICAL_REPORT",
    "injury",
    {
      title: `Physio session for ${r.shikona}`,
      summary: `${r.shikona} completes a physiotherapy session — ${nextWeeks} week(s) of recovery remaining.`,
      rikishiId,
      weeksRemaining: nextWeeks,
      cost: PHYSIO_SESSION_COST,
    },
    { heyaId: heya.id, rikishiId, importance: "minor" }
  );
  return builder.build();
}
