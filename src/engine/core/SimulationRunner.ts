/**
 * SimulationRunner.ts — Orchestrates the simulation phases (Daily, Weekly, Post-Basho).
 * Delegates to specific systems for business logic.
 */

import type { WorldState } from "@/engine/types/world";
import * as MediaService from "@/engine/media/MediaService";
import { rngForWorld } from "@/engine/core/rng";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { sequenceImpacts } from "@/engine/core/impactMerge";

// Institutional System Imports
import { runPrestigeDecay } from "@/engine/history/prestige";
import { runGovernanceReview, runAIMetaDrift } from "@/engine/governance/services/governanceReview";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { onBashoEnded } from "@/engine/history/records";
import {
  processSponsorChurn,
  adjustKoenkaiBandToPrestige,
} from "@/engine/economy/SponsorshipService";
import { checkNaturalizations } from "@/engine/lifecycle/naturalization";
import { runCareerJournalUpdates, openRecruitmentWindow } from "@/engine/lifecycle/RegistryService";
import { runHistoryUpdates } from "@/engine/history/history";
import { runAlmanacNarrativeUpdate } from "@/engine/almanac/narrativeEnrichment";

/**
 * Authoritative post-basho pipeline.
 * Collects StateImpact from migrated functions and resolves them atomically.
 * Functions not yet migrated still mutate directly (will be migrated later).
 */
export function runPostBashoResolution(world: WorldState): WorldState {
  const rng = rngForWorld(
    world,
    "postBasho",
    `sponsorChurn_${world.year}_${world.competition.basho?.bashoName ?? world.week}`
  );

  // Note: retired-rikishi summarization now happens at the year boundary in
  // phase06_yearly_boundary (tick pipeline), so it fires in BOTH the player
  // flow AND AutoSim. The old November-specific call here only covered the
  // player flow, leaving AutoSim's historicalRikishi unbounded.

  // Sequence each stage against progressively-resolved state — these produce
  // absolute field snapshots (mediaState, funds, records), so batching them
  // under last-write-wins would let later stages clobber earlier deltas.
  let retirementVacancies: Record<string, number> = {};
  const { world: resolvedWorld } = sequenceImpacts(world, [
    (w) => runPrestigeDecay(w),
    (w) => runGovernanceReview(w),
    (w) => runAIMetaDrift(w),
    (w) => {
      const { impact, vacanciesByHeyaId } = processAllRetirements(w);
      retirementVacancies = vacanciesByHeyaId ?? {};
      return impact;
    },
    (w) => processSponsorChurn(w, rng),
    (w) => adjustKoenkaiBandToPrestige(w),
    (w) => runCareerJournalUpdates(w),
    (w) => runHistoryUpdates(w),
    (w) => runAlmanacNarrativeUpdate(w),
    (w) => checkNaturalizations(w),
    (w) => MediaService.processWeeklyMediaBoundary(w),
    (w) => onBashoEnded(w),
  ]);

  // Extract vacancies from retirement impact metadata for talent pool
  const vacancies = retirementVacancies;

  // Run recruitment window on the resolved world, then resolve its impact
  const recruitmentImpact = openRecruitmentWindow(resolvedWorld, vacancies);
  const finalWorld = resolveImpacts(resolvedWorld, [recruitmentImpact]);

  // Return the final world so callers can use it immutably
  return finalWorld;
}

/**
 * The institution-facing slice of post-basho resolution: prestige decay,
 * governance review (the insolvency → loan → merger ladder), AI meta drift,
 * sponsor churn, and koenkai band correction.
 *
 * The interactive path runs these inside runPostBashoResolution at endBasho.
 * AutoSim's basho loop bypasses endBasho entirely, so it calls this directly
 * after its banzuke publish — the publish injects the basho's history record
 * that runAIMetaDrift reads, matching the interactive order where
 * concludeBashoCompetition writes it first. Without this step headless
 * worlds never see mergers, sponsor churn, or prestige drift (25-yr
 * diagnostic: debt-floored zombie stables, sponsor income saturating to
 * ~¥300M/yr/stable).
 *
 * Elections, records, and media are deliberately excluded — the tick
 * pipeline already covers them in both paths. Retirements are INCLUDED
 * (W5.1): the basho-end batch is the single uniform evaluation moment,
 * and AutoSim has no other path to it.
 */
export function runPostBashoInstitutionalSteps(world: WorldState): WorldState {
  const rng = rngForWorld(
    world,
    "postBasho",
    `sponsorChurn_${world.year}_${world.competition.basho?.bashoName ?? world.week}`
  );
  return sequenceImpacts(world, [
    (w) => runPrestigeDecay(w),
    (w) => runGovernanceReview(w),
    (w) => runAIMetaDrift(w),
    // W5.1 — uniform basho-end cadence: the retirement batch runs here so
    // AutoSim sees exactly the same 6/yr evaluation exposure as the
    // interactive runPostBashoResolution path. Pre-fix the comment below
    // claimed the tick pipeline covered retirements in both paths, but the
    // interactive path actually double-dipped (this batch + the weekly
    // council duplicate, now removed) while AutoSim got the council only.
    (w) => processAllRetirements(w).impact,
    (w) => processSponsorChurn(w, rng),
    (w) => adjustKoenkaiBandToPrestige(w),
  ]).world;
}
