import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { ensureTalentPoolState, refreshAllPools } from "@/engine/generation/TalentPoolStateService";
import { resolveCandidateSuitor } from "@/engine/generation/TalentPoolOffers";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { computeReplacementGap } from "@/engine/generation/RecruitmentController";
import {
  TOTAL_ACTIVE_THRESHOLD,
  CANDIDATE_WITHDRAW_SOFT_AGE,
  CANDIDATE_WITHDRAW_MID_AGE,
  CANDIDATE_WITHDRAW_P_SOFT,
  CANDIDATE_WITHDRAW_P_MID,
  CANDIDATE_WITHDRAW_P_HARD,
  PASSIVE_DISCOVERY_MIN,
  PASSIVE_DISCOVERY_MAX,
} from "@/constants/engine/recruitmentExtended";
import { NEW_APPRENTICE_MAX_AGE } from "@/constants/engine/recruitment";
import { INTAKE_DIAG } from "@/engine/generation/TalentPoolNPCRecruitment";
import { warn } from "@/engine/utils/Logger";
import type { TalentPoolState, TalentPoolType, TalentPoolWorldState } from "@/engine/types/talent";

/** Phases 3+4 of the weekly tick — passive discovery reveal plus the
 * emergency demographic floor. Returns the updated pools record. */
function revealHiddenCandidates(
  world: WorldState,
  pools: Record<TalentPoolType, TalentPoolState>
): Record<TalentPoolType, TalentPoolState> {
  const nextPools = { ...pools };
  const rng = RNGRegistry.getSystemRNG(world, "scouting", `discovery_${world.week}`);
  const gap = computeReplacementGap(world);
  const perPoolFloor = gap > 0 ? Math.ceil(gap / 3) : 0;

  for (const pt of ["high_school", "university", "foreign"] as const) {
    // Clone the ID arrays too — a shallow pool copy still aliases them, so
    // shift()/push() would mutate the input world's pool arrays in place.
    const pool = {
      ...nextPools[pt],
      candidatesHidden: [...(nextPools[pt].candidatesHidden ?? [])],
      candidatesVisible: [...(nextPools[pt].candidatesVisible ?? [])],
    };
    if (pool.candidatesHidden.length > 0) {
      const baseline = rng.int(PASSIVE_DISCOVERY_MIN, PASSIVE_DISCOVERY_MAX);
      const count = Math.max(baseline, perPoolFloor);
      const bounded = Math.min(count, pool.candidatesHidden.length);
      for (let i = 0; i < bounded; i++) {
        const cId = pool.candidatesHidden.shift();
        if (cId) {
          pool.candidatesVisible.push(cId);
        }
      }
    }
    nextPools[pt] = pool;
  }

  // 4. Emergency demographic floor: dump all hidden candidates to visible so NPC recruitment can access them
  // Use active (non-retired) count — world.rikishi.size grows unbounded as retirees accumulate
  const population = world.activeRikishiIds.size;
  const isEmergency = population < TOTAL_ACTIVE_THRESHOLD;
  if (isEmergency) {
    let moved = 0;
    for (const pt of ["high_school", "university", "foreign"] as const) {
      const pool = { ...nextPools[pt] };
      moved += pool.candidatesHidden.length;
      pool.candidatesVisible = [...pool.candidatesVisible, ...pool.candidatesHidden];
      pool.candidatesHidden = [];
      nextPools[pt] = pool;
    }
    // Only warn when the dump actually moved candidates — an already-drained
    // hidden pool makes the warn pure noise (it fires every weekly tick while
    // the population is below the floor, e.g. the entire first-year ramp-up).
    if (moved > 0) {
      warn(
        `Emergency: moved ${moved} hidden candidates to visible. Active population: ${population}`,
        "Recruitment"
      );
    }
  }
  return nextPools;
}

const POOL_TYPES: readonly TalentPoolType[] = ["high_school", "university", "foreign"];

/**
 * Fortnightly pool refresh decision — returns the refreshed pool state when
 * the refresh fires, the input state unchanged otherwise.
 *
 * The cadence keys on ELAPSED WEEKS since the last refresh, never the
 * absolute calendar. The weekly tick is a rolling cadence: halted days
 * (blocking decisions/crises) still consume dayIndexGlobal while the weekly
 * counter holds at threshold, so an absolute `dayIndex % 14` gate
 * permanently misaligns after a single halt-displaced gate — the refresh
 * can never fire again and the recruitment pipeline silently dies (observed
 * e2e: pools empty forever, world frozen at the senshuraku wall). Week
 * rolls are 1:1 with weekly-pipeline runs (the counter cannot cross the
 * threshold twice without running the pipeline), so elapsed-weeks fires
 * exactly every second pipeline run however far the gate drifts. In
 * pristine halt-free play this is behavior-identical to the legacy gate:
 * genesis stamps lastRefreshWeek at week 1, so the first refresh lands on
 * the week-3 tick — the same day-14 gate as before.
 *
 * Self-heal: a fully drained pipeline at week >= 3 is pathological — the
 * cadence guarantee means only consumption/withdrawal can empty it — so it
 * reseeds immediately rather than waiting out the fortnight. The week gate
 * keeps the virgin pre-first-refresh pipeline on the legacy week-3 seeding
 * exactly (firing earlier would shift the entire refresh stream off the
 * legacy odd-week parity in halt-free play).
 */
function refreshPoolsIfDue(world: WorldState, tp: TalentPoolWorldState): TalentPoolWorldState {
  const week = world.week ?? 0;
  const refreshDue = POOL_TYPES.some((pt) => week - (tp.pools[pt]?.lastRefreshWeek ?? 0) >= 2);
  const pipelineEmpty = POOL_TYPES.every(
    (pt) =>
      (tp.pools[pt]?.candidatesHidden?.length ?? 0) +
        (tp.pools[pt]?.candidatesVisible?.length ?? 0) ===
      0
  );
  if (!refreshDue && !(pipelineEmpty && week >= 3)) return tp;
  const refreshImpact = refreshAllPools(world);
  const refreshedTp = refreshImpact.recruitmentUpdates?.talentPool;
  return refreshedTp ? (refreshedTp) : tp;
}

/**
 * Weekly maintenance for the talent pool.
 * Returns StateImpact describing maintenance results instead of mutating directly.
 */
export function tickWeekTalentPool(world: WorldState): StateImpact {
  const builder = createImpactBuilder("tickWeekTalentPool");

  // 0. Periodic pool refresh — every 2 weeks, BEFORE discovery so the hidden
  //    pool is replenished before we reveal candidates. Must run before
  //    discovery so discovery sees the refreshed hidden pool.
  const tp = refreshPoolsIfDue(world, ensureTalentPoolState(world));

  let nextCandidates = { ...tp.candidates };
  const nextScouting = { ...(tp.playerScouting || {}) };

  // 1. Weekly decay of scouting intel
  for (const id in nextScouting) {
    if (!Object.prototype.hasOwnProperty.call(nextScouting, id)) continue;
    const record = nextScouting[id];
    if (world.week - record.lastScoutedWeek > 4) {
      nextScouting[id] = {
        ...record,
        scoutingLevel: Math.max(0, record.scoutingLevel - 2),
      };
    }
  }

  // 2. Resolve suitor deadlines
  for (const id in nextCandidates) {
    if (!Object.prototype.hasOwnProperty.call(nextCandidates, id)) continue;
    const candidate = nextCandidates[id];
    if (!candidate) continue;
    if (candidate.availabilityState !== "in_talks") continue;
    if (!candidate.competingSuitors.length) continue;

    const deadlineExpired = candidate.competingSuitors.some((s) => world.week >= s.deadlineWeek);
    if (!deadlineExpired) continue;

    const resolution = resolveCandidateSuitor(world, candidate);
    nextCandidates[id] = resolution.candidate;
    if (resolution.signed) {
      if (resolution.winnerHeyaUpdate) {
        builder.updateHeya(
          resolution.candidate.competingSuitors[0].heyaId,
          resolution.winnerHeyaUpdate
        );
      }
      if (resolution.event) {
        builder.logEvent("RECRUIT_DISCOVERED", "narrative", resolution.event, {
          heyaId: resolution.candidate.competingSuitors[0].heyaId,
        });
      }
    }
  }

  // 3+4. Passive Discovery + emergency demographic floor — reveal candidates
  // from hidden to visible pools every week. Gap-aware: when the active
  // population is below the equilibrium target, reveal enough per pool to
  // cover the weekly replacement gap (ceil(gap / 3) per pool × 3 pools ≥
  // gap). Falls back to the baseline 20-30 when at/above target.
  const nextPools = revealHiddenCandidates(world, tp.pools);

  // 4.5 Unsigned-candidate withdrawal — recruits stop waiting. An
  // "available" candidate past the soft age has a growing weekly chance to
  // leave the pipeline entirely (real recruits apply at 15-18 or not at
  // all). Without this the visible pool piles up ~10x the annual signing
  // flow and the talent-sort lands on aged residue — debut age drifts to
  // ~20 with adult physiques (25-yr diagnostic finding).
  const withdrawRng = RNGRegistry.getSystemRNG(world, "scouting", `withdraw_${world.week}`);
  let withdrew = 0;
  const withdrawnIds = new Set<string>();
  for (const id in nextCandidates) {
    if (!Object.prototype.hasOwnProperty.call(nextCandidates, id)) continue;
    const candidate = nextCandidates[id];
    if (!candidate || candidate.availabilityState !== "available") continue;
    // Band shift by pipeline: tsukedashi credentials buy two extra years of
    // eligibility (JSA: under-25 at entry); foreign recruits arrive at 18-22
    // by design so their window maps the domestic curve +3; university men
    // recruit through graduation (~22) at +2. Ineligible residue (raw age
    // past the JSA bar) always hard-drains regardless of pipeline.
    const shift =
      candidate.tsukedashi || candidate.poolType === "university"
        ? 2
        : candidate.poolType === "foreign"
          ? 3
          : 0;
    const rawAge = world.year - candidate.birthYear;
    const age = rawAge - shift;
    const p =
      rawAge >= NEW_APPRENTICE_MAX_AGE
        ? CANDIDATE_WITHDRAW_P_HARD
        : age >= CANDIDATE_WITHDRAW_MID_AGE
          ? CANDIDATE_WITHDRAW_P_MID
          : age >= CANDIDATE_WITHDRAW_SOFT_AGE
            ? CANDIDATE_WITHDRAW_P_SOFT
            : 0;
    if (p > 0 && withdrawRng.next() < p) {
      withdrawnIds.add(id);
      withdrew++;
    }
  }
  if (withdrew > 0) {
    INTAKE_DIAG["pool_withdrawn"] = (INTAKE_DIAG["pool_withdrawn"] ?? 0) + withdrew;
    // Withdrawn recruits leave the pipeline entirely — DELETE the record, do
    // not retain residue. The indices were already the source of truth for
    // discoverability (purged below), and the only terminal-state consumer
    // (CandidatePoolService) treats a missing record identically to a
    // withdrawn one. Residue otherwise accumulates ~150/yr forever and every
    // per-heya NPC recruitment scan pays for the dead weight (aging-drift
    // measurement: talentPool 958→2865 by yr14, npc_ai phase +8ms/tick).
    const pruned: Record<string, (typeof tp.candidates)[string]> = {};
    for (const id in nextCandidates) {
      if (!withdrawnIds.has(id)) pruned[id] = nextCandidates[id];
    }
    nextCandidates = pruned;
    // Purge withdrawn ids from the pool indices — a withdrawn recruit is no
    // longer discoverable by NPC bidding or player scouting.
    for (const pt of ["high_school", "university", "foreign"] as const) {
      const pool = nextPools[pt];
      nextPools[pt] = {
        ...pool,
        candidatesHidden: pool.candidatesHidden.filter((id) => !withdrawnIds.has(id)),
        candidatesVisible: pool.candidatesVisible.filter((id) => !withdrawnIds.has(id)),
      };
    }
  }

  // 5. Update world state via impact (incorporates refresh + passive discovery + emergency reveal)
  builder.updateRecruitment({
    talentPool: {
      ...tp,
      candidates: nextCandidates,
      pools: nextPools,
      playerScouting: nextScouting,
    },
  });

  return builder.build();
}
