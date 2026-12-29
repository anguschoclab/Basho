import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { Oyakata } from "@/engine/types/oyakata";
import { TalentPoolType, TalentCandidate } from "@/engine/types/talent";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { getRecruitmentStrategy } from "@/engine/npc/strategy/npcRecruitmentStrategy";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";
import { isRecruitmentPlayerRelevant } from "@/engine/npc/eventSurfacing";
import { getHeya } from "@/engine/core/queries";
import { recruitmentBalanceMultipliers } from "@/engine/generation/competitiveBalance";
import { error } from "@/engine/utils/Logger";
import { perceivedTalentSeed, scoutNoiseSpreadForHeya } from "@/engine/recruitment/perceivedTalent";
import { isForeign } from "@/engine/utils/identity";
import {
  candidateConsumesForeignSlot,
  isCandidateAgeEligible,
} from "@/engine/generation/talentPoolReads";
import { foreignSlotBidAggression, foreignSlotOccupied, npcQueueCapableHeya } from "@/engine/npc/ForeignSlotPolicy";
import { getForeignCountsByHeya } from "@/engine/generation/talentPoolReads";
import {
  DUAL_CITIZEN_BID_PREFERENCE,
  NPC_BID_YOUTH_BONUS_U17,
  NPC_BID_YOUTH_BONUS_U18,
  FOREIGN_PIPELINE_BONUS_MULT,
  NPC_ATTENTION_PORTFOLIO_CAP,
  NPC_TRAINEE_QUEUE_MIN_PERCEIVED_TALENT,
} from "@/constants/engine/recruitment";
import {
  META_FOREIGN_STYLE_BID_WEIGHT,
  META_SCOUTING_TARGET_FIT_BONUS,
} from "@/constants/engine/cognition";
import { metaLeverDirectives } from "@/engine/npc/metaLeverDirectives";
import { topRivalHeyaId } from "@/engine/narrative/rivalry/rivalriesState";

/**
 * Diagnostic counters for the NPC intake funnel — read/diffed by sim probes
 * (probe-deferred-issues.ts) to decompose foreign-signing attrition into
 * pool-visibility, age/slot gates, bid volume, and auction wins. Cumulative;
 * probes snapshot per year. Keys:
 *   `f_*` — organic path (fillVacanciesForNPC)
 *   `b_*` — bidding path (fillVacanciesForNPCWithBidding)
 *   `<p>_vis`   visible+available candidates seen per pool
 *   `<p>_hid`   pool candidates not yet visible (undiscovered)
 *   `*_skip_age` age-gate skips · `*_skip_slot` §5.4 slot-gate skips
 *   `b_bid_*`   bids placed (count + `b_amt_*` yen-sum per class)
 *   `*_win_*`   signings by class (foreign slot-consuming / dual / domestic)
 *   `b_void_*`  winning bids voided at resolution (age / slot / vacancy)
 */
export const INTAKE_DIAG: Record<string, number> = {};
function diag(key: string, n = 1): void {
  INTAKE_DIAG[key] = (INTAKE_DIAG[key] ?? 0) + n;
}

/**
 * Re-issues the accumulated rikishiIds roster after a materialization. The
 * per-call write inside `materializeCandidateToRikishiInternal` reads the
 * pre-impact heya, so without this the second+ recruit in one batch
 * overwrites the first (stale-base, B12b). Shared by both fill paths.
 */
function accumulateRosterAddition(
  world: WorldState,
  builder: ReturnType<typeof createImpactBuilder>,
  rosterAdditions: Map<string, string[]>,
  heyaId: string,
  newRikishiId: string
): void {
  const prior = rosterAdditions.get(heyaId) ?? [];
  const next = [...prior, newRikishiId];
  rosterAdditions.set(heyaId, next);
  builder.updateHeya(heyaId, {
    rikishiIds: [...(getHeya(world, heyaId)?.rikishiIds ?? []), ...next],
  });
}

/**
 * Automates recruitment for NPC stables.
 */
export function fillVacanciesForNPC(
  world: WorldState,
  targetHeyas: Record<string, number>
): StateImpact {
  const builder = createImpactBuilder("fillVacanciesForNPC");
  const tp = world.recruitment.talentPool;
  if (!tp) return builder.build();

  const rng = RNGRegistry.getSystemRNG(world, "scouting", `npc_fill_${world.week}`);

  // Pool funnel snapshot (once per call — visibility is world-state, not
  // per-heya): which candidates can even enter the funnel.
  for (const pt of ["high_school", "university", "foreign"] as const) {
    const pool = tp.pools[pt];
    for (const cId of pool.candidatesVisible) {
      if (tp.candidates[cId]?.availabilityState === "available") diag(`f_vis_${pt}`);
    }
    diag(`f_hid_${pt}`, pool.candidatesHidden.length);
  }

  const sortedHeyas = Object.keys(targetHeyas).sort((a, b) => {
    const heyaA = getHeya(world, a);
    const heyaB = getHeya(world, b);
    return (heyaB?.reputation || 0) - (heyaA?.reputation || 0);
  });

  let currentCandidates = { ...tp.candidates };
  let currentPools = { ...tp.pools };
  const rosterAdditions = new Map<string, string[]>();

  for (const heyaId of sortedHeyas) {
    const vacancyCount = targetHeyas[heyaId];
    const heya = getHeya(world, heyaId);
    if (!heya || vacancyCount <= 0) continue;

    // Citizenship-aware slot check (§5.1–5.3): the slot binds at debut
    // citizenship — post-debut naturalization does NOT free it. Dual
    // citizens never consume it and are exempt as candidates anyway.
    // `hasForeigner` is mutable: a slot-consuming pick earlier in this SAME
    // batch consumes the slot for the remaining vacancies.
    // Reads rikishi-side truth (foreignSlotOccupied scans activeRikishiIds +
    // signed-pending candidates) — heya.rikishiIds can desync after transfers.
    let hasForeigner = foreignSlotOccupied(world, heyaId);

    for (let i = 0; i < vacancyCount; i++) {
      const availableCandidates: string[] = [];
      for (const pt of ["high_school", "university", "foreign"] as const) {
        const pool = currentPools[pt];
        for (const cId of pool.candidatesVisible) {
          const c = currentCandidates[cId];
          if (!c || c.availabilityState !== "available") continue;
          // Age gate (V20-E15): over-age candidates can't legally debut.
          if (!isCandidateAgeEligible(world, c)) {
            if (pt === "foreign") diag("f_skip_age");
            continue;
          }
          // Slot occupied → only dual citizens may still appear (§5.4).
          if (hasForeigner && candidateConsumesForeignSlot(c)) {
            diag("f_skip_slot");
            continue;
          }
          availableCandidates.push(cId);
        }
      }

      if (availableCandidates.length > 0) {
        const candidatesWithScores = availableCandidates.map((cId) => {
          const c = currentCandidates[cId];
          // Imperfect information: the stable evaluates its scouted ESTIMATE, not the
          // candidate's true talentSeed — see perceivedTalent.ts. This is what lets
          // hidden gems slip past the affinity gate into low-reputation stables.
          const talent = perceivedTalentSeed(world, heyaId, c);
          const repScore = heya.reputation ?? 50;
          let affinity = 1.0;
          if (talent >= 80 && repScore < 70) affinity = 0.1;
          if (talent >= 90 && repScore < 85) affinity = 0.05;

          // §5.x established channel: a heya whose pipeline is live pursues
          // its replacement foreigner ahead of equal domestics.
          const pipelineBonus =
            heya.hadForeigner && candidateConsumesForeignSlot(c)
              ? Math.round((FOREIGN_PIPELINE_BONUS_MULT - 1) * 100)
              : 0;
          const score = talent * affinity + pipelineBonus + rng.int(0, 20);
          return { cId, score, c };
        });

        candidatesWithScores.sort((a, b) => b.score - a.score);

        const pickIdx = rng.int(0, Math.min(2, candidatesWithScores.length - 1));
        const bestCandidate = candidatesWithScores[pickIdx];
        const cId = bestCandidate.cId;
        const c = bestCandidate.c;
        if (candidateConsumesForeignSlot(c)) {
          hasForeigner = true;
          diag("f_win_foreign");
        } else if (c.dualCitizen) {
          diag("f_win_dual");
        } else {
          diag("f_win_domestic");
        }

        const updatedCandidate = {
          ...c,
          availabilityState: "signed" as const,
          competingSuitors: [
            {
              heyaId,
              offerType: "standard" as const,
              interestBand: "high" as const,
              deadlineWeek: world.week,
            },
          ],
        };

        currentCandidates[cId] = updatedCandidate;

        // Materialize immediately for NPC to keep banzuke populated
        const materializeImpact = materializeCandidateToRikishiInternal(
          world,
          cId,
          heyaId,
          currentCandidates,
          currentPools
        );
        builder.merge(materializeImpact.impact);
        if (materializeImpact.newRikishiId) {
          accumulateRosterAddition(
            world,
            builder,
            rosterAdditions,
            heyaId,
            materializeImpact.newRikishiId
          );
        }
        currentCandidates = materializeImpact.nextCandidates;
        currentPools = materializeImpact.nextPools;
      }
    }
  }

  builder.updateRecruitment({
    talentPool: {
      ...tp,
      candidates: currentCandidates,
      pools: currentPools,
    },
  });

  return builder.build();
}

/**
 * L4A attention-portfolio ranking (plan-d4440296c7a233a4 §4 L4A): orders
 * candidates for one stable's bounded evaluation attention by
 * **perceived value × need fit**:
 *
 *   score = perceivedTalentSeed × fitMultiplier
 *   fitMultiplier = 1
 *     + youth bonus        (U17 +NPC_BID_YOUTH_BONUS_U17, U18 +…_U18)
 *     + dual-citizen pref  (+DUAL_CITIZEN_BID_PREFERENCE — slot-exempt
 *                           recruits are always attractive)
 *     + pipeline pursuit   (+FOREIGN_PIPELINE_BONUS_MULT − 1 when the
 *                           candidate consumes the foreign slot and the
 *                           heya's pipeline is live — `hadForeigner`)
 *
 * The multipliers deliberately mirror the bid modifiers so the attention
 * ranking predicts the stable's own bidding preference — attention is
 * spent exactly where the stable's interest is strongest. Deterministic:
 * ties break by candidateId ascending. Exported for the contract tests;
 * production callers pass the hoisted per-heya noise spread.
 */
export function rankAttentionPortfolio(
  world: WorldState,
  heya: NonNullable<ReturnType<typeof getHeya>>,
  candidates: TalentCandidate[],
  noiseSpread?: number
): TalentCandidate[] {
  const spread = noiseSpread ?? scoutNoiseSpreadForHeya(world, heya.id);
  // L5 meta-lever 1/7 — scouting style targets: a committed posture steers
  // the attention portfolio toward candidates of the target family — the
  // scoutingBoost resurrection made concrete. Attention is scouting-channel
  // behavior: which candidates the stable examines closely, distinct from
  // the bid-multiplier channel.
  const oya = heya.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
  const scoutingTarget = metaLeverDirectives(
    oya?.memory?.metaAdaptation?.committedPosture,
    oya?.memory?.metaAdaptation?.committedFamily
  ).scoutingTargetFamily;
  const scored = candidates.map((c) => {
    const perceived = perceivedTalentSeed(world, heya.id, c, spread);
    let fit = 1;
    const age = world.year - c.birthYear;
    if (age <= 17) fit += NPC_BID_YOUTH_BONUS_U17;
    else if (age <= 18) fit += NPC_BID_YOUTH_BONUS_U18;
    if (c.dualCitizen) fit += DUAL_CITIZEN_BID_PREFERENCE;
    if (candidateConsumesForeignSlot(c) && heya.hadForeigner) {
      fit += FOREIGN_PIPELINE_BONUS_MULT - 1;
    }
    if (scoutingTarget) {
      const fp = c.combatProfile?.familyPreferences;
      if (fp) {
        const dominant = (Object.entries(fp) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
        if (dominant && dominant[0] === scoutingTarget) fit += META_SCOUTING_TARGET_FIT_BONUS;
      }
    }
    return { c, score: perceived * fit };
  });
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.c.candidateId < b.c.candidateId ? -1 : a.c.candidateId > b.c.candidateId ? 1 : 0;
  });
  return scored.map((s) => s.c);
}

/**
 * Automates recruitment for NPC stables with competitive bidding.
 *
 * `opts.systemBackfill` (weekly gap-controller path): bypasses the organic
 * `npcBidPolicies` gates (`shouldBid`/`maxBid`). Those policies express a
 * stable's own recruiting appetite; the population backstop is a system-level
 * allocation the stable cannot opt out of. Without the bypass, every heya
 * past its organic roster target writes `shouldBid: false` and the controller
 * starves — this is the persistent-deficit stall observed in long sims.
 */
/**
 * Legality filter for one heya's bid pass: the §5.4 hard slot gate (with the
 * DF3 single exceptional queue-admission), then the V20-E15 age gate.
 * Returns the survivors plus whether the queue slot was consumed this pass.
 */
function filterBidEligibleCandidates(
  world: WorldState,
  heyaId: Id,
  allVisibleCandidates: TalentCandidate[],
  opts: { slotOccupied: boolean; queueCapable: boolean }
): { candidates: TalentCandidate[]; queueCandidateAdmitted: boolean } {
  const candidates: TalentCandidate[] = [];
  let queueCandidateAdmitted = false;
  for (const candidate of allVisibleCandidates) {
    // §5.4 hard gate: slot occupied → slot-consuming candidates are invisible.
    // Dual citizens are exempt and may always appear.
    if (opts.slotOccupied && candidateConsumesForeignSlot(candidate)) {
      if (
        opts.queueCapable &&
        !queueCandidateAdmitted &&
        perceivedTalentSeed(world, heyaId, candidate) >= NPC_TRAINEE_QUEUE_MIN_PERCEIVED_TALENT &&
        isCandidateAgeEligible(world, candidate)
      ) {
        queueCandidateAdmitted = true;
        diag("b_queue_consider");
      } else {
        diag("b_skip_slot");
        continue;
      }
    }
    // Age gate (V20-E15): NPCs can't bid on over-age candidates.
    if (!isCandidateAgeEligible(world, candidate)) {
      if (isForeign({ nationality: candidate.nationality })) diag("b_skip_age");
      continue;
    }
    candidates.push(candidate);
  }
  return { candidates, queueCandidateAdmitted };
}

export function fillVacanciesForNPCWithBidding(
  world: WorldState,
  targetHeyas: Record<string, number>,
  opts?: { systemBackfill?: boolean }
): StateImpact {
  const builder = createImpactBuilder("fillVacanciesForNPCWithBidding");
  const tp = world.recruitment.talentPool;
  if (!tp) return builder.build();

  const allVisibleCandidates: TalentCandidate[] = [];
  for (const poolType of ["high_school", "university", "foreign"] as TalentPoolType[]) {
    const pool = tp.pools[poolType];
    for (const cId of pool.candidatesVisible) {
      const c = tp.candidates[cId];
      if (c && c.availabilityState === "available") {
        allVisibleCandidates.push(c);
        diag(`b_vis_${poolType}`);
      }
    }
    diag(`b_hid_${poolType}`, pool.candidatesHidden.length);
  }

  const bids: Array<{ heyaId: Id; candidateId: Id; bidAmount: number; oyakata: Oyakata }> = [];
  const foreignPursuit = new Set<Id>();
  const targetHeyaIds = Object.keys(targetHeyas);

  const balanceMap = recruitmentBalanceMultipliers(world, targetHeyaIds);
  // §5.4: heya whose single foreign slot is already consumed (roster or a
  // signed-pending foreign candidate) may not bid on slot-consuming recruits.
  const foreignOccupied = new Map<Id, boolean>();
  // One full rikishi+pool pass — the map already carries every heya's count,
  // so running foreignSlotOccupied per target would repeat it 45×.
  const foreignCounts = getForeignCountsByHeya(world);
  for (const hid of targetHeyaIds) {
    // Rikishi-side truth: scans world.rikishi (r.heyaId) plus signed-pending
    // candidates — heya.rikishiIds can desync after merger transfers.
    foreignOccupied.set(hid, (foreignCounts.get(hid) ?? 0) >= 1);
  }

  for (const heyaId of targetHeyaIds) {
    const heya = getHeya(world, heyaId);
    if (!heya) continue;
    const oyakata = world.oyakata.get(heya.oyakataId);
    if (!oyakata) continue;

    const bidPolicy = world.recruitment.npcBidPolicies?.[heyaId];
    if (!opts?.systemBackfill && bidPolicy && !bidPolicy.shouldBid) continue;
    // L4A: rival context is a REAL heya-level rivalry pair or nothing —
    // the synthetic first/second-target swap is extinct.
    const rivalHeyaId = topRivalHeyaId(world.narrative?.rivalriesState, heyaId);
    const balanceMult = balanceMap.get(heyaId) ?? 1;
    const slotOccupied = foreignOccupied.get(heyaId) ?? false;
    const slotAggression = foreignSlotBidAggression(oyakata, {
      heyaHadForeigner: heya.hadForeigner,
      // The dual-citizen fluency term keys off a live channel: an occupied
      // slot IS the established pipeline (first acquisition is deliberately
      // harder than replacement — the canon established-channel texture).
      pipelineOpen: slotOccupied,
    });
    const recruitmentStrat = getRecruitmentStrategy(oyakata.archetype);
    // Candidate-independent scouting terms hoist out of the H×C bid loop.
    const noiseSpread = scoutNoiseSpreadForHeya(world, heyaId);

    // DF3 — queue-capable stables (high prestige, genuine foreign-talent
    // posture, no trainee already waiting) may consider ONE exceptional
    // slot-consuming prospect per pass despite the occupied slot.
    const queueCapable = slotOccupied && npcQueueCapableHeya(world, heya, oyakata);

    // Legality filters run BEFORE attention allocation — a candidate the
    // stable cannot sign never consumes attention.
    const eligibility = filterBidEligibleCandidates(world, heyaId, allVisibleCandidates, {
      slotOccupied,
      queueCapable,
    });
    const eligibleCandidates = eligibility.candidates;

    // L4A attention portfolio: at most NPC_ATTENTION_PORTFOLIO_CAP (8)
    // candidates evaluated per heya per pass, ranked by perceived value ×
    // need fit — no stable scours the entire visible pool every week.
    const portfolio = rankAttentionPortfolio(
      world,
      heya,
      eligibleCandidates,
      noiseSpread
    ).slice(0, NPC_ATTENTION_PORTFOLIO_CAP);

    for (const candidate of portfolio) {
      const consumesSlot = candidateConsumesForeignSlot(candidate);
      const bidAmount = computeNpcBid(
        world,
        heya,
        oyakata,
        candidate,
        { rivalHeyaId, balanceMult, slotAggression, systemBackfill: opts?.systemBackfill },
        bidPolicy,
        recruitmentStrat,
        noiseSpread
      );
      const bidClass = candidateConsumesForeignSlot(candidate)
        ? "foreign"
        : candidate.dualCitizen
          ? "dual"
          : "domestic";
      diag(`b_bid_${bidClass}`);
      diag(`b_amt_${bidClass}`, bidAmount);
      // L8 iteration-3 — zero bids never enter resolution. A zero amount IS
      // non-participation: the stable evaluated the candidate and declined
      // (posture below the selectivity floor zeroes the aggression
      // multiplier; a worthless or over-roster candidate zeroes the raw
      // bid). Pre-fix, zero bids entered the sorted list and WON any
      // uncontested candidate — foreign-averse heyas absorbed foreigners
      // for free, saturating occupancy to ~0.7 against a ~0.4 willing
      // share. Canon texture: a recruit nobody bids on stays unsigned.
      if (bidAmount > 0) {
        bids.push({ heyaId, candidateId: candidate.candidateId, bidAmount, oyakata });
      }
      // §5.4 pursuit reservation: only ABOVE-parity pursuit (pipeline,
      // believer quirk, bold persona) earns a held vacancy — a fresh stable
      // at base parity isn't compelled (foreignPipeline.test pins this).
      if (consumesSlot && slotAggression > 1 && bidAmount > 0) {
        foreignPursuit.add(heyaId);
      }
    }
  }

  bids.sort((a, b) => b.bidAmount - a.bidAmount);

  const { nextCandidates, nextPools } = assignWinningBids(
    world,
    bids,
    targetHeyas,
    foreignOccupied,
    foreignPursuit,
    tp,
    builder,
    opts?.systemBackfill === true
  );

  builder.updateRecruitment({
    talentPool: {
      ...tp,
      candidates: nextCandidates,
      pools: nextPools,
    },
  });

  return builder.build();
}

/** Per-candidate bid: balance, family bias, §9.3 slot policy, and policy cap. */
function computeNpcBid(
  world: WorldState,
  heya: NonNullable<ReturnType<typeof getHeya>>,
  oyakata: Oyakata,
  candidate: TalentCandidate,
  ctx: {
    rivalHeyaId: Id | undefined;
    balanceMult: number;
    slotAggression: number;
    systemBackfill?: boolean;
  },
  bidPolicy:
    NonNullable<import("@/engine/types/world").RecruitmentState["npcBidPolicies"]>[Id] | undefined,
  recruitmentStrat: ReturnType<typeof getRecruitmentStrategy>,
  noiseSpread?: number
): number {
  const rawBid = recruitmentStrat.calculateMaxBid(
    world,
    heya,
    oyakata,
    candidate.candidateId,
    ctx.rivalHeyaId,
    noiseSpread
  );
  let bidAmount = Math.round(rawBid * ctx.balanceMult);
  // Meta-adaptation lever (WS2): bias bids toward candidates whose
  // dominant family matches the manager's committed posture.
  if (bidPolicy?.familyBias) {
    const fp = candidate.combatProfile?.familyPreferences;
    if (fp) {
      const dominant = (Object.entries(fp) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
      if (dominant && dominant[0] === bidPolicy.familyBias.family) {
        bidAmount = Math.round(bidAmount * (1 + bidPolicy.familyBias.weight));
      }
    }
  }
  // C11.5 — heated-rivalry counter-style distortion, stacking multiplicatively
  // with the meta family bias when both match (documented composition).
  if (bidPolicy?.rivalryCounterBias) {
    const fp = candidate.combatProfile?.familyPreferences;
    if (fp) {
      const dominant = (Object.entries(fp) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
      if (dominant && dominant[0] === bidPolicy.rivalryCounterBias.family) {
        bidAmount = Math.round(bidAmount * (1 + bidPolicy.rivalryCounterBias.weight));
      }
    }
  }
  // L5 meta-lever 4 — foreign-slot usage strategy: foreign recruits whose
  // style serves the committed posture draw an additional multiplier. This
  // is the deliberate foreign-armament channel — distinct from the generic
  // family bias because it is gated on slot consumption.
  if (bidPolicy?.foreignStyleTarget && candidateConsumesForeignSlot(candidate)) {
    const fp = candidate.combatProfile?.familyPreferences;
    if (fp) {
      const dominant = (Object.entries(fp) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
      if (dominant && dominant[0] === bidPolicy.foreignStyleTarget) {
        bidAmount = Math.round(bidAmount * (1 + META_FOREIGN_STYLE_BID_WEIGHT));
      }
    }
  }
  // §9.3 slot policy: persona-weighted aggression on foreign recruits,
  // plus a standing preference for slot-exempt dual citizens.
  if (candidateConsumesForeignSlot(candidate)) {
    bidAmount = Math.round(bidAmount * ctx.slotAggression);
  } else if (candidate.dualCitizen) {
    bidAmount = Math.round(bidAmount * (1 + DUAL_CITIZEN_BID_PREFERENCE));
  }
  // Youth preference (real scouting): at equal bid strength the younger
  // recruit wins — a 16yo at the same amateur level is the better prospect.
  const recruitAge = world.year - candidate.birthYear;
  if (recruitAge <= 17) bidAmount = Math.round(bidAmount * (1 + NPC_BID_YOUTH_BONUS_U17));
  else if (recruitAge <= 18) bidAmount = Math.round(bidAmount * (1 + NPC_BID_YOUTH_BONUS_U18));
  if (bidPolicy && bidPolicy.maxBid > 0 && !ctx.systemBackfill) {
    bidAmount = Math.min(bidAmount, bidPolicy.maxBid);
  }
  return bidAmount;
}

/**
 * Resolve sorted bids to signings: materialize each winner, emit the
 * recruitment-bidding event, and respect per-heya vacancy caps.
 */
function assignWinningBids(
  world: WorldState,
  bids: Array<{ heyaId: Id; candidateId: Id; bidAmount: number; oyakata: Oyakata }>,
  targetHeyas: Record<string, number>,
  foreignOccupied: Map<Id, boolean>,
  foreignPursuit: Set<Id>,
  tp: NonNullable<import("@/engine/types/world").RecruitmentState["talentPool"]>,
  builder: ReturnType<typeof createImpactBuilder>,
  systemBackfill = false
): { nextCandidates: Record<string, TalentCandidate>; nextPools: typeof tp.pools } {
  const assignedCandidates = new Set<Id>();
  const rosterAdditions = new Map<string, string[]>();
  const assignedHeyaSlots = new Map<Id, number>();
  const pursuitFulfilled = new Set<Id>();
  for (const heyaId of Object.keys(targetHeyas)) {
    assignedHeyaSlots.set(heyaId, 0);
  }

  let currentCandidates = { ...tp.candidates };
  let currentPools = { ...tp.pools };
  // DF3 — occupancy ENTERING the batch. The slot void below exists to stop
  // same-batch double consumption (two foreigners won in one resolution);
  // pre-existing occupancy is exactly the case queue-capable stables are
  // allowed to sign into, and must not void their bids.
  const preOccupied = new Map(foreignOccupied);

  for (const bid of bids) {
    if (assignedCandidates.has(bid.candidateId)) {
      diag("b_void_assigned");
      continue;
    }
    const candidate = currentCandidates[bid.candidateId];
    if (!candidate) continue;
    const consumesSlot = candidateConsumesForeignSlot(candidate);

    const heyaSlotsUsed = assignedHeyaSlots.get(bid.heyaId) ?? 0;
    const heyaVacancies = targetHeyas[bid.heyaId] ?? 0;
    // Non-slot bids can't spend the pursuit-reserved last vacancy — the
    // hold releases once a foreigner actually signs (pursuit fulfilled).
    const effectiveVacancies =
      foreignPursuit.has(bid.heyaId) && !pursuitFulfilled.has(bid.heyaId) && !consumesSlot
        ? Math.max(0, heyaVacancies - 1)
        : heyaVacancies;
    if (heyaSlotsUsed >= effectiveVacancies) {
      diag("b_void_vacancy");
      continue;
    }

    // Last-line age gate: a candidate who aged past eligibility mid-process
    // can no longer legally sign — void the bid.
    if (!isCandidateAgeEligible(world, candidate)) {
      if (isForeign({ nationality: candidate.nationality })) diag("b_void_age");
      continue;
    }

    // §5.4 batch enforcement: a slot-consuming foreigner won earlier in this
    // same resolution consumes the heya's slot — later foreign wins are void.
    // DF3: occupancy that predates the batch is the queue-cognition case —
    // the bid was deliberately placed into the trainee queue and stands.
    if (consumesSlot && foreignOccupied.get(bid.heyaId) && !preOccupied.get(bid.heyaId)) {
      diag("b_void_slot");
      continue;
    }

    currentCandidates[bid.candidateId] = {
      ...candidate,
      availabilityState: "signed" as const,
      competingSuitors: [
        {
          heyaId: bid.heyaId,
          offerType: "standard" as const,
          interestBand: "high" as const,
          deadlineWeek: world.week,
        },
      ],
    };

    try {
      const materializeImpact = materializeCandidateToRikishiInternal(
        world,
        bid.candidateId,
        bid.heyaId,
        currentCandidates,
        currentPools
      );
      builder.merge(materializeImpact.impact);
      if (materializeImpact.newRikishiId) {
        accumulateRosterAddition(
          world,
          builder,
          rosterAdditions,
          bid.heyaId,
          materializeImpact.newRikishiId
        );
      }
      currentCandidates = materializeImpact.nextCandidates;
      currentPools = materializeImpact.nextPools;
    } catch (err) {
      error(`Failed to materialize candidate ${bid.candidateId}`, "TalentPoolNPCRecruitment", err);
      continue;
    }

    // C13/L8 — four-question explanation for foreign-channel signings, the
    // player-visible texture the noise budget does not aggregate away. The
    // perceived answer is the channel texture the bid decision actually
    // read (pipeline establishment, slot scarcity); constraint carries the
    // competition the bid beat, when there was any. Domestic routine intake
    // stays unexplained by design — noise-budget aggregate texture.
    // Explanation covers every foreign-channel signing — including dual
    // citizens, who are foreign for feed/visibility purposes (§5.3–5.4)
    // even though they do not consume the slot.
    const slotConsumer = candidateConsumesForeignSlot(candidate);
    const foreignChannel =
      slotConsumer ||
      isForeign({ nationality: candidate.nationality }) ||
      candidate.dualCitizen === true;
    const foreignExplanation = foreignChannel
      ? {
          perceived: (world.heyas.get(bid.heyaId)?.hadForeigner === true
            ? "an established foreign pipeline and a scarce prospect"
            : "a first deliberate venture into foreign recruiting"),
          ...((candidate.competingSuitors?.length ?? 0) > 0
            ? { constraint: "other stables were circling the same prospect" }
            : {}),
        }
      : undefined;

    builder.logEvent(
      "NPC_MANAGER_DECISION",
      "narrative",
      {
        heyaId: bid.heyaId,
        candidateId: bid.candidateId,
        bidAmount: bid.bidAmount,
        archetype: bid.oyakata.archetype,
        strategy: "recruitment_bidding",
        candidateName: candidate.name,
        // WS7 surfacing flags — foreign signings and dual citizens are
        // distinct feed items per the slot-policy contract (§5.3–5.4).
        isForeign: isForeign({ nationality: candidate.nationality }),
        dualCitizen: candidate.dualCitizen === true,
        ...(foreignExplanation ? { explanation: foreignExplanation } : {}),
      },
      { heyaId: bid.heyaId, importance: isRecruitmentPlayerRelevant(world, candidate) }
    );

    assignedCandidates.add(bid.candidateId);
    assignedHeyaSlots.set(bid.heyaId, heyaSlotsUsed + 1);
    // Probe telemetry — non-behavioral: signing channel attribution for the
    // NPC cognition baseline (systemBackfill share is invisible post-hoc).
    diag(systemBackfill ? "sign_backfill" : "sign_organic");
    if (consumesSlot) {
      foreignOccupied.set(bid.heyaId, true);
      pursuitFulfilled.add(bid.heyaId);
      // DF3 — a foreign win into a pre-occupied slot materializes as a
      // trainee queue signing, not a registered foreigner.
      diag(preOccupied.get(bid.heyaId) ? "b_win_trainee" : "b_win_foreign");
    } else if (candidate.dualCitizen) {
      diag("b_win_dual");
    } else {
      diag("b_win_domestic");
    }
  }

  return { nextCandidates: currentCandidates, nextPools: currentPools };
}
