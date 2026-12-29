/**
 * CandidatePoolService.ts
 * =======================
 * NPC Candidate Watchlist Service.
 *
 * The candidatePool is a secondary talent pool that tracks candidates
 * NPC oyakata have identified as interesting but not yet committed to
 * recruiting. The player can scout these candidates and attempt to
 * poach them before the NPC heya signs them.
 *
 * Key operations:
 *   ensureCandidatePoolState — initialize the pool if missing
 *   simulateNPCInterest      — populate with candidates NPC heyas are watching
 *   poachCandidate           — player attempts to steal an NPC-watched candidate
 *   tickWeekCandidatePool    — weekly maintenance (deadline resolution, NPC interest shifts)
 *   listNPCWatchedCandidates — read operator for UI
 */

import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type {
  TalentPoolType,
  TalentPoolWorldState,
  TalentCandidate,
  SuitorInterestBand,
  SuitorOfferType,
} from "@/engine/types/talent";
import {
  createDefaultPoolState,
  type PoolCapacitySpec,
} from "@/engine/generation/TalentPoolStateService";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { candidateConsumesForeignSlot, foreignSlotOccupied } from "@/engine/npc/ForeignSlotPolicy";

// ── Pool Initialization ───────────────────────────────────────────────────

/**
 * Scouted candidate-pool capacities — deliberately tiny vs the full talent
 * pool (this is the stable's visible window, not the national pipeline).
 */
const CANDIDATE_POOL_CAPS: Record<TalentPoolType, PoolCapacitySpec> = {
  high_school: { populationCap: 50, hiddenReserveCap: 50 },
  university: { populationCap: 40, hiddenReserveCap: 40 },
  // L8 calibration (iteration-2): foreign supply scarcity — real foreign
  // recruitment is a trickle (0-3 credible signings/year league-wide), not
  // a 30-deep always-available board. Deep supply meant every interested
  // heya eventually signed, mathematically saturating the league at any
  // demand level above ~1 signing/year. A thin visible window plus shallow
  // reserve makes bidding heyas compete over scarce candidates.
  foreign: { populationCap: 6, hiddenReserveCap: 12 },
};

function createDefaultCandidatePoolState(world: WorldState): TalentPoolWorldState {
  return createDefaultPoolState(world, CANDIDATE_POOL_CAPS);
}

/**
 * Pure accessor — returns the candidate pool or a fresh default WITHOUT
 * assigning it to the input world. Callers persist via updateWorldField.
 */
export function ensureCandidatePoolState(world: WorldState): TalentPoolWorldState {
  return world.recruitment.candidatePool ?? createDefaultCandidatePoolState(world);
}

// ── NPC Interest Simulation ───────────────────────────────────────────────

/**
 * Scans the main talentPool for available candidates that NPC heyas
 * would be interested in, and populates the candidatePool with copies
 * of those candidates plus NPC suitor interest.
 *
 * NPC heyas with higher reputation are more likely to watch higher-tier
 * candidates. Interest is deterministic via RNG.
 */
export function simulateNPCInterest(world: WorldState): StateImpact {
  const builder = createImpactBuilder("simulateNPCInterest");
  const cp = ensureCandidatePoolState(world);
  const tp = world.recruitment.talentPool;
  if (!tp) return builder.build();

  const rng = RNGRegistry.getSystemRNG(world, "scouting", `npc_interest_${world.week}`);
  const playerHeyaId = world.playerHeyaId;

  // Collect NPC heya IDs sorted by reputation (highest first)
  const npcHeyas: { id: Id; reputation: number }[] = [];
  for (const [id, heya] of world.heyas) {
    if (id !== playerHeyaId) {
      npcHeyas.push({ id, reputation: heya.reputation ?? 50 });
    }
  }
  const sortedNpcHeyas = [...npcHeyas].sort((a, b) => b.reputation - a.reputation);

  if (sortedNpcHeyas.length === 0) return builder.build();

  const nextCandidates: Record<Id, TalentCandidate> = {};
  const nextPools = { ...cp.pools };

  // Preserve candidates already in negotiation or signed. The interest
  // rebuild runs before the deadline-resolution and materialization steps,
  // so rebuilding from {} would wipe the player suitor poachCandidate
  // appended (in_talks) and pending signings (signed) those steps must see.
  for (const [existingId, existing] of Object.entries(cp.candidates)) {
    if (
      existing &&
      (existing.availabilityState === "in_talks" || existing.availabilityState === "signed")
    ) {
      nextCandidates[existingId] = existing;
    }
  }

  // Scan visible candidates in the main talent pool
  for (const pt of ["high_school", "university", "foreign"] as const) {
    const pool = tp.pools[pt];
    if (!pool) continue;

    const watchedIds: Id[] = [];
    const watchedSet = new Set<Id>();

    // Keep preserved candidates listed in the pool bucket they already
    // occupy — their watchlist presence must survive the rebuild too.
    for (const cId of nextPools[pt]?.candidatesVisible ?? []) {
      if (nextCandidates[cId]) {
        watchedIds.push(cId);
        watchedSet.add(cId);
      }
    }

    for (const cId of pool.candidatesVisible) {
      if (nextCandidates[cId]) {
        // Already tracked (in talks / signed) — do not re-roll suitors or
        // downgrade the negotiation state with a fresh copy.
        if (!watchedSet.has(cId)) {
          watchedIds.push(cId);
          watchedSet.add(cId);
        }
        continue;
      }
      const candidate = tp.candidates[cId];
      if (!candidate) continue;
      if (candidate.availabilityState !== "available") continue;

      // NPC interest probability: higher reputation heyas watch better candidates
      // Each NPC heya has a chance to watch each candidate
      const suitors: TalentCandidate["competingSuitors"] = [];
      for (const npc of sortedNpcHeyas) {
        // Probability: base 15% + reputation factor + talent factor
        const talentForBands = candidate.talentSeed ?? 50; // uninformative prior when absent — consistent with the factor below
        const talentFactor = talentForBands / 200; // 0–0.5
        const repFactor = npc.reputation / 200; // 0–0.5
        const probability = 0.15 + talentFactor + repFactor;
        if (rng.next() < probability) {
          const interestBand: SuitorInterestBand =
            talentForBands > 80
              ? "all_in"
              : talentForBands > 65
                ? "high"
                : talentForBands > 45
                  ? "medium"
                  : "low";
          const offerType: SuitorOfferType =
            interestBand === "all_in"
              ? "aggressive"
              : interestBand === "high"
                ? "prestige_pitch"
                : "standard";
          suitors.push({
            heyaId: npc.id,
            interestBand,
            offerType,
            deadlineWeek: (world.week ?? 0) + rng.int(2, 8),
          });
        }
      }

      if (suitors.length > 0) {
        // Copy candidate into candidate pool with NPC suitors
        nextCandidates[cId] = {
          ...candidate,
          competingSuitors: suitors,
        };
        watchedIds.push(cId);
        watchedSet.add(cId);
      }
    }

    // Update pool visible list
    const cpPool = { ...nextPools[pt] };
    cpPool.candidatesVisible = watchedIds;
    nextPools[pt] = cpPool;
  }

  builder.updateRecruitment({
    candidatePool: {
      ...cp,
      candidates: nextCandidates,
      pools: nextPools,
    },
  });

  return builder.build();
}

// ── Player Poaching ───────────────────────────────────────────────────────

/**
 * Player attempts to poach a candidate from the candidate pool
 * (i.e., make a competing offer before the NPC heya signs them).
 *
 * Validation:
 *   - Candidate must exist in the candidate pool
 *   - Player cannot poach from their own heya
 *   - Candidate must be available or in_talks
 *
 * On success, registers the player as a competing suitor.
 */
export function poachCandidate(
  world: WorldState,
  candidateId: Id,
  heyaId: Id
): { ok: boolean; reason?: string; impact?: StateImpact } {
  const builder = createImpactBuilder("poachCandidate");
  const cp = world.recruitment.candidatePool;
  if (!cp) return { ok: false, reason: "Candidate pool not initialized" };

  const candidate = cp.candidates[candidateId];
  if (!candidate) return { ok: false, reason: "Candidate not found in watchlist" };

  // Check if player is trying to poach from their own heya
  const existingSuitor = candidate.competingSuitors.find((s) => s.heyaId === heyaId);
  if (existingSuitor) {
    return { ok: false, reason: "Cannot poach from your own heya" };
  }

  // Check availability
  if (candidate.availabilityState !== "available" && candidate.availabilityState !== "in_talks") {
    return { ok: false, reason: "Candidate is no longer available" };
  }

  // Register player as a competing suitor with "aggressive" interest
  const nextCandidates = { ...cp.candidates };
  nextCandidates[candidateId] = {
    ...candidate,
    availabilityState: "in_talks",
    competingSuitors: [
      ...candidate.competingSuitors,
      {
        heyaId,
        interestBand: "all_in",
        offerType: "aggressive",
        deadlineWeek: (world.week ?? 0) + 4,
      },
    ],
  };

  builder.updateRecruitment({
    candidatePool: {
      ...cp,
      candidates: nextCandidates,
    },
  });

  return { ok: true, impact: builder.build() };
}

// ── Weekly Maintenance Tick ───────────────────────────────────────────────

/**
 * Weekly maintenance for the candidate pool:
 * 1. Resolve expired suitor deadlines (candidate signs with highest bidder or withdraws)
 * 2. Shift NPC interest (some candidates gain/lose suitors)
 * 3. Remove candidates no longer available in the main talent pool
 */
export function tickWeekCandidatePool(world: WorldState): StateImpact {
  const builder = createImpactBuilder("tickWeekCandidatePool");
  if (!world.recruitment.candidatePool) return builder.build();

  const cp = world.recruitment.candidatePool;
  const currentWeek = world.week ?? 0;
  const rng = RNGRegistry.getSystemRNG(world, "scouting", `cp_tick_${currentWeek}`);

  let nextCandidates: Record<Id, TalentCandidate> = { ...cp.candidates };

  // 1. Resolve expired deadlines
  for (const id in nextCandidates) {
    if (!Object.prototype.hasOwnProperty.call(nextCandidates, id)) continue;
    const candidate = nextCandidates[id];
    if (!candidate) continue;
    if (candidate.availabilityState !== "in_talks") continue;

    // Per-suitor deadlines (S7-35): a suitor's deadline is THEIR withdrawal
    // date, not the negotiation's. Expired suitors drop out individually and
    // the talks continue with whoever is still deciding — previously ANY
    // expired deadline resolved the whole negotiation, so a low-interest
    // suitor with a short deadline slammed the window shut early.
    const openSuitors = candidate.competingSuitors.filter((s) => currentWeek < s.deadlineWeek);
    if (openSuitors.length === candidate.competingSuitors.length) continue; // none expired

    if (openSuitors.length > 0) {
      // Expired suitors withdraw; negotiation continues with the remainder.
      nextCandidates[id] = { ...candidate, competingSuitors: openSuitors };
      continue;
    }

    // Every deadline has passed — final decision among the just-expired
    // batch: sign the best eligible offer, else the candidate walks.

    // Resolve: pick the suitor with the highest interest band.
    // Foreign-slot invariant (§5.1): a slot-consuming candidate may only be
    // signed by a suitor whose heya has a free slot — ineligible suitors are
    // dropped from the resolution rather than signed and rejected later.
    const interestOrder: Record<SuitorInterestBand, number> = {
      all_in: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    const consumesSlot = candidateConsumesForeignSlot(candidate);
    const eligibleSuitors = candidate.competingSuitors.filter(
      (s) => !consumesSlot || !foreignSlotOccupied(world, s.heyaId)
    );

    if (eligibleSuitors.length > 0) {
      let bestSuitor = eligibleSuitors[0];
      for (const suitor of eligibleSuitors) {
        if (interestOrder[suitor.interestBand] > interestOrder[bestSuitor.interestBand]) {
          bestSuitor = suitor;
        }
      }

      // Mark as signed by the winning suitor
      nextCandidates[id] = {
        ...candidate,
        availabilityState: "signed",
        competingSuitors: [bestSuitor],
      };
    } else {
      // No suitor can legally sign — the talks collapse.
      nextCandidates[id] = {
        ...candidate,
        availabilityState: "available",
        competingSuitors: [],
      };
    }
  }

  // 2. Remove candidates that are no longer available in the main talent pool
  //    (they may have been signed via the regular recruitment pipeline)
  if (world.recruitment.talentPool) {
    const tp = world.recruitment.talentPool;
    const removeSet = new Set<Id>();
    for (const id in nextCandidates) {
      if (!Object.prototype.hasOwnProperty.call(nextCandidates, id)) continue;
      const mainCandidate = tp.candidates[id];
      if (
        !mainCandidate ||
        mainCandidate.availabilityState === "signed" ||
        mainCandidate.availabilityState === "withdrawn"
      ) {
        removeSet.add(id);
      }
    }
    if (removeSet.size > 0) {
      const filtered: Record<Id, TalentCandidate> = {};
      for (const id in nextCandidates) {
        if (Object.prototype.hasOwnProperty.call(nextCandidates, id) && !removeSet.has(id)) {
          filtered[id] = nextCandidates[id];
        }
      }
      nextCandidates = filtered;
    }
  }

  // 3. NPC interest shifts: randomly adjust interest bands for remaining candidates
  for (const id in nextCandidates) {
    if (!Object.prototype.hasOwnProperty.call(nextCandidates, id)) continue;
    const candidate = nextCandidates[id];
    if (!candidate) continue;
    if (candidate.availabilityState !== "available") continue;

    // Small chance for an NPC heya to escalate interest
    if (rng.bool(0.1) && candidate.competingSuitors.length > 0) {
      const suitors = [...candidate.competingSuitors];
      const idx = rng.int(0, suitors.length - 1);
      const escalation: Record<SuitorInterestBand, SuitorInterestBand> = {
        low: "medium",
        medium: "high",
        high: "all_in",
        all_in: "all_in",
      };
      suitors[idx] = {
        ...suitors[idx],
        interestBand: escalation[suitors[idx].interestBand],
      };
      nextCandidates[id] = { ...candidate, competingSuitors: suitors };
    }
  }

  builder.updateRecruitment({
    candidatePool: {
      ...cp,
      candidates: nextCandidates,
    },
  });

  return builder.build();
}

// ── Read Operators ────────────────────────────────────────────────────────

/**
 * Lists all candidates in the candidate pool that have at least one NPC suitor.
 * Used by the UI to show the player which candidates NPC stables are watching.
 */
export function listNPCWatchedCandidates(world: WorldState): TalentCandidate[] {
  const cp = world.recruitment.candidatePool;
  if (!cp) return [];

  const result: TalentCandidate[] = [];
  for (const id in cp.candidates) {
    if (!Object.prototype.hasOwnProperty.call(cp.candidates, id)) continue;
    const candidate = cp.candidates[id];
    if (candidate && candidate.competingSuitors.length > 0) {
      result.push(candidate);
    }
  }
  return result;
}

/**
 * Gets the NPC heya that is most interested in a given candidate.
 * Returns undefined if no suitors or candidate not found.
 */
export function getTopSuitor(
  world: WorldState,
  candidateId: Id
): { heyaId: Id; interestBand: SuitorInterestBand } | undefined {
  const cp = world.recruitment.candidatePool;
  if (!cp) return undefined;
  const candidate = cp.candidates[candidateId];
  if (!candidate || candidate.competingSuitors.length === 0) return undefined;

  const interestOrder: Record<SuitorInterestBand, number> = {
    all_in: 4,
    high: 3,
    medium: 2,
    low: 1,
  };

  let top = candidate.competingSuitors[0];
  for (const suitor of candidate.competingSuitors) {
    if (interestOrder[suitor.interestBand] > interestOrder[top.interestBand]) {
      top = suitor;
    }
  }
  return { heyaId: top.heyaId, interestBand: top.interestBand };
}
