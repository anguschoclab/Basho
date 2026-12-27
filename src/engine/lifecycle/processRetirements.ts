/**
 * processRetirements.ts
 * =====================
 * Unified retirement processor — the single implementation for every path that
 * retires a rikishi:
 *
 *   - endBasho → runPostBashoResolution (interactive flow, basho-end batch)
 *   - endBasho → runPostBashoInstitutionalSteps (AutoSim flow, same batch)
 *
 * W5.1 uniform cadence: the basho-end batch is the ONLY natural-retirement
 * evaluation moment — exactly 6 evaluations/year, identical across modes and
 * roster ownership. The pre-W5.1 weekly-council batch (post_basho tick) and
 * the monthly npcRetirementStrategy duplicate were removed: they made
 * exposure mode- and owner-dependent (6-24 evaluations/year), compounding
 * the weeklyProb conversion mismatch documented in
 * docs/audit/d24-attrition-decomposition.md.
 *
 * Every retirement emits the complete bookkeeping so no caller can skip
 * side-effects:
 *   1. retireRikishi — flags + move to historical + activeRikishiIds removal
 *   2. LIFECYCLE_EVENT (career) — canonical user-facing event (presenters/UI)
 *   3. RETIREMENT_ANNOUNCED (narrative) — feed for the bard (phase06_narrative)
 *   4. onRikishiRetired — records.active leaderboard cleanup
 *   5. cold-storage archive of the full career record
 *   6. retiree → oyakata conversion (+ RNG-gated stable founding)
 *   7. LegacyService bloodline trait for accomplished retirees
 */

import { scheduleDanpatsuForRetiree } from "@/engine/lifecycle/danpatsu";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createImpactBuilder, worldWithQueuedFields } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { generateRetirementNarrative } from "@/engine/lifecycle/retirementNarrative";
import { processRetireeOyakataConversion } from "@/engine/lifecycle/retireeOyakataConversion";
import { LegacyService } from "@/engine/legacy/LegacyService";
import { onRikishiRetired } from "@/engine/history/records";
import { getRikishi } from "@/engine/core/queries";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import { opfsArchiveService } from "@/engine/persistence/storage/opfsArchive";
import { electronArchiveService } from "@/engine/persistence/storage/electronArchive";
import { warn } from "@/engine/utils/Logger";
import {
  INTAI_KIN_YOKOZUNA,
  INTAI_KIN_OZEKI,
  INTAI_KIN_SANYAKU,
  INTAI_KIN_MAKUUCHI,
  INTAI_KIN_JURYO,
  INTAI_KIN_LOWER,
} from "@/constants/engine/economic";
import { isLowerSanyakuRank } from "@/constants/engine/rankDisplay";

/**
 * Archive a retiring rikishi's full record to cold storage.
 * Fire-and-forget: failures are logged but do not block retirement.
 * The full record remains in world.historicalRikishi until year-end summarization,
 * so a failure here means the summary will still be produced but the full career
 * detail will not be retrievable from cold storage.
 */
// @keep-export archiveRikishiToColdStorage — live via same-file/dispatch call or public API contract
export function archiveRikishiToColdStorage(rikishi: Rikishi): void {
  const archiveService =
    typeof window !== "undefined" && window.__ELECTRON__ === true
      ? electronArchiveService
      : opfsArchiveService;

  // Fire-and-forget; errors are caught and logged.
  archiveService.archiveFullRikishiRecord(rikishi.id, rikishi).catch((err) => {
    warn(
      `Cold-storage archival failed for rikishi ${rikishi.id} (${rikishi.shikona}). ` +
        `Full career detail will not be retrievable from cold storage. ` +
        `Summary conversion at year-end will still proceed.`,
      "processRetirements",
      err
    );
  });
}

/**
 * Retire one rikishi with the complete bookkeeping. Every retirement path
 * (checkRetirement-driven or a forced decision like the NPC stable-restructure
 * rule) must go through here so the event feed, leaderboards, cold archive,
 * oyakata succession pool, and legacy traits stay consistent.
 */
export function retireRikishiFully(
  world: WorldState,
  rikishi: Rikishi,
  reason: string,
  builder: ImpactBuilder
): void {
  retireRikishiInternal(world, rikishi, reason, builder, false);
}

/**
 * Death in active service (W AA16) — the full retireRikishiFully bookkeeping
 * minus the oyakata conversion (the dead take no elder stock). The intai-kin
 * credit is kept as a condolence payment to the family; the legacy trait and
 * records cleanup still run so the career is honoured.
 */
export function deceasedRikishi(
  world: WorldState,
  rikishi: Rikishi,
  reason: string,
  builder: ImpactBuilder
): void {
  retireRikishiInternal(world, rikishi, reason, builder, true);
}

function retireRikishiInternal(
  world: WorldState,
  rikishi: Rikishi,
  reason: string,
  builder: ImpactBuilder,
  deceased: boolean
): void {
  const id = rikishi.id;
  const careerWins = rikishi.careerWins ?? 0;
  const careerLosses = rikishi.careerLosses ?? 0;
  const yearsActive = world.year - rikishi.birthYear - 15;
  const yushoCount = (rikishi.careerHistory ?? []).reduce((acc, h) => acc + (h.isYusho ? 1 : 0), 0);
  const kinboshiCount = rikishi.economics?.kinboshiCount ?? 0;
  const retirementNarrative = generateRetirementNarrative(
    rikishi,
    world,
    `retirement-${id}-${world.year}`,
    { deceased, reason }
  );

  builder.retireRikishi(id, world.year, reason);
  if (deceased) {
    builder.updateRikishi(id, { deceased: true, deceasedYear: world.year });
  } else {
    // W AB9 — the living get a ceremony, scheduled months out. The dead
    // have no hair to cut.
    scheduleDanpatsuForRetiree(world, rikishi, builder);
  }

  // WS-4 — a grandfathered foreign-slot exception decays when the
  // slot-consuming rikishi it covers leaves the roster.
  if (countsAsForeign(rikishi, world.year)) {
    const heya = rikishi.heyaId ? world.heyas?.get(rikishi.heyaId) : undefined;
    if (heya && (heya.grandfatheredForeignCount ?? 0) > 0) {
      builder.updateHeya(heya.id, {
        grandfatheredForeignCount: (heya.grandfatheredForeignCount ?? 0) - 1,
      });
    }
  }

  // Intai-kin (引退金): the JSA's lump-sum retirement payment, keyed by the
  // rank held at retirement. Credited to the retiree's own economics.
  const intaiKin =
    rikishi.rank === "yokozuna"
      ? INTAI_KIN_YOKOZUNA
      : rikishi.rank === "ozeki"
        ? INTAI_KIN_OZEKI
        : isLowerSanyakuRank(rikishi.rank)
          ? INTAI_KIN_SANYAKU
          : rikishi.division === "makuuchi"
            ? INTAI_KIN_MAKUUCHI
            : rikishi.division === "juryo"
              ? INTAI_KIN_JURYO
              : INTAI_KIN_LOWER;
  if (rikishi.economics) {
    builder.updateRikishi(id, {
      economics: {
        ...rikishi.economics,
        cash: rikishi.economics.cash + intaiKin,
        totalEarnings: rikishi.economics.totalEarnings + intaiKin,
      },
    });
  }

  // Canonical career event — consumed by presenters/UI (npcAgentProjections etc.)
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "career",
    {
      rikishiId: id,
      heyaId: rikishi.heyaId,
      shikona: rikishi.shikona ?? rikishi.name ?? id,
      status: deceased ? "deceased" : "retirement",
      reason,
      careerWins,
      careerLosses,
      highestRank: rikishi.rank,
      yushoCount,
      kinboshiCount,
      yearsActive,
      careerPhase: rikishi.declinePhase ?? "twilight",
      origin: rikishi.origin ?? "Japan",
      retirementNarrative,
    },
    { heyaId: rikishi.heyaId, rikishiId: id, importance: "headline" }
  );

  // Bard feed — phase06_narrative scans for this type to drive news generation.
  builder.logEvent(
    "RETIREMENT_ANNOUNCED",
    "narrative",
    {
      rikishiId: id,
      incident: `${rikishi.shikona} has announced their retirement (intai).`,
      rankAtRetirement: rikishi.rank,
      careerWins,
      careerLosses,
      careerBouts: careerWins + careerLosses,
      bashoCount: rikishi.careerHistory?.length ?? 0,
      division: rikishi.division ?? "makushita",
      age: world.year - rikishi.birthYear,
      retirementReason: reason,
      yushoCount,
      kinboshiCount,
      yearsActive,
      careerPhase: rikishi.declinePhase ?? "twilight",
      origin: rikishi.origin ?? "Japan",
      retirementNarrative,
    },
    {
      heyaId: rikishi.heyaId,
      importance: rikishi.division === "makuuchi" ? "major" : "notable",
    }
  );

  // Remove the retiree from the active records leaderboards.
  // Each producer below snapshots an absolute world field (records,
  // myosekiMarket, bloodlineRegistry, lineage) from the world it receives —
  // read the value already queued on this builder so earlier retirements in
  // the same batch stay visible under last-wins merge (S1-1..S1-3).
  builder.merge(onRikishiRetired(worldWithQueuedFields(world, builder), id));

  // Archive full record to cold storage (fire-and-forget).
  // The full Rikishi remains in historicalRikishi until year-end summarization,
  // so the retirement ceremony UI still has access to a full object.
  archiveRikishiToColdStorage(rikishi);

  // Constitution 2.3 & 61: Oyakata conversion + (RNG-gated) stable founding.
  // Skipped for the deceased — elder stock goes only to living retirees.
  if (!deceased) {
    processRetireeOyakataConversion(worldWithQueuedFields(world, builder), rikishi, builder);
  }

  // Register bloodline trait if the retiree was accomplished (yokozuna/ozeki/sekiwake)
  builder.merge(LegacyService.registerLegacyTrait(worldWithQueuedFields(world, builder), rikishi));
}

/**
 * Evaluates checkRetirement across the active roster and processes every
 * eligible retirement through retireRikishiFully. Returns the merged impact
 * plus per-heya vacancy counts for the recruitment window.
 */
export function processAllRetirements(world: WorldState): {
  impact: StateImpact;
  vacanciesByHeyaId: Record<string, number>;
} {
  const builder = createImpactBuilder("processRetirements");
  const vacanciesByHeyaId: Record<string, number> = {};

  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    if (!rikishi) continue;
    // A mid-basho intai announcement is irrevocable — honor the flagged reason
    // rather than re-rolling the probabilistic check.
    const reason = rikishi.pendingIntaiReason ?? checkRetirement(rikishi, world.year, world.seed, world.dayIndexGlobal ?? 0);
    if (!reason) continue;
    retireRikishiFully(world, rikishi, reason, builder);
    vacanciesByHeyaId[rikishi.heyaId] = (vacanciesByHeyaId[rikishi.heyaId] ?? 0) + 1;
  }

  return { impact: builder.build(), vacanciesByHeyaId };
}
