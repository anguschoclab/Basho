/**
 * Banzuke candidate scoring and slot assignment.
 *
 * Extracted from banzukeOps.ts in the Wave 6 monolith split — the
 * scoring/assignment responsibility: ranking candidates by performance
 * evidence and assigning them to sheet slots. Leaf-ward by construction:
 * called BY updateBanzuke orchestration, never calling back. Division
 * quotas are fixed and enforced by assertDivisionQuota; the hard pinning
 * suites (divisionQuota, capacity, sekitoriBoundary, incumbentAndEvidence)
 * guard this logic.
 */

import { type BanzukeEntry, type BashoPerformance } from "@/engine/types/banzuke";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { Heya } from "@/engine/types/heya";
import type { CommitteeDecision } from "@/engine/committee/committee";
import { resolveBanzukeTie, type BanzukeCandidate } from "@/engine/banzuke/banzukeHelpers";
import type { WorldState } from "@/engine/types/world";
import { type OzekiKadobanMap } from "@/engine/banzuke/ozekiLogic";
import { bestTierAllowed } from "@/engine/banzuke/promotionLogic";
import {
  CROSS_DIVISION_WIN_BONUS,
  MAKUSHITA_PROMOTION_ZONE,
  SEKITORI_INCUMBENT_BONUS,
} from "@/constants/engine/banzuke";
import { deliberateBanzukeMovement } from "@/engine/banzuke/banzukeCommittee";
import { rngForWorld } from "@/engine/core/rng";
import { buildFullSlotTemplate } from "@/engine/banzuke/banzukeTemplate";

export type ScoredCandidate = {
  entry: BanzukeEntry;
  oldKey: number;
  desiredKey: number;
  eligibleBestTier: number;
  decision: CommitteeDecision;
};

/**
 * Generates a unique numeric key for a banzuke entry to facilitate sorting.
 * The key is derived from tier, rank number, and side (East/West).
 *
 * @param {BanzukeEntry} e - The banzuke entry.
 * @returns {number} A numeric sort key (lower is better).
 */
export function positionKey(e: BanzukeEntry): number {
  const tier = RANK_HIERARCHY[e.position.rank].tier;
  const num = e.position.rankNumber ?? 0;
  const side = e.position.side === "east" ? 0 : 1;
  return tier * 1000 + num * 2 + side;
}

/**
 * Scores each banzuke entry by desired position — the banzuke committee's
 * deliberated slot delta ((W−L)/2, kyujo ≈ losses, bounded merit/preference
 * discretion) — plus eligible tier, then sorts by desiredKey with the
 * H2H/SOS tiebreak hierarchy.
 */
export function scoreBanzukeCandidates(
  currentBanzuke: BanzukeEntry[],
  perfById: Map<string, BashoPerformance>,
  world: WorldState,
  updatedOzekiKadoban: OzekiKadobanMap,
  demotedOzeki: Set<string>,
  reclaimableOzeki: Set<string>,
  heyaMap?: Map<string, Heya>
): ScoredCandidate[] {
  const rikishiToHeyaMap = new Map<string, Heya>();
  if (heyaMap) {
    for (const heya of heyaMap.values()) {
      if (heya.rikishiIds) {
        for (const rId of heya.rikishiIds) {
          rikishiToHeyaMap.set(rId, heya);
        }
      }
    }
  }

  const committeeRng = rngForWorld(world, "banzuke", "committee");

  // P2 — the seated JSA chairman informally weights deliberation: his oyakata
  // persona adds a bounded ±1 inclination inside the discretion cap.
  const chairmanDirector = world.economy.jsaBoard?.directors?.find((d) => d.isChairman);
  const chairmanArchetype = chairmanDirector?.oyakataId
    ? world.oyakata.get(chairmanDirector.oyakataId)?.archetype
    : undefined;

  const comparator = (a: ScoredCandidate, b: ScoredCandidate): number =>
    a.desiredKey !== b.desiredKey
      ? a.desiredKey - b.desiredKey
      : resolveBanzukeTie(a as BanzukeCandidate, b as BanzukeCandidate, world, perfById);

  const sorted = currentBanzuke
    .map((e) => {
      const p = perfById.get(e.rikishiId);
      const heya = heyaMap ? rikishiToHeyaMap.get(e.rikishiId) : undefined;
      const { delta: move, decision } = deliberateBanzukeMovement(
        e,
        p,
        demotedOzeki,
        committeeRng,
        heya?.ichimon ?? "none",
        chairmanArchetype
      );

      // WS-13 — jōi cushion: junior sanyaku + top maegashira (K–M4) take a
      // bounded demotion on a bad basho, falling less than a deep
      // maegashira on the identical record.
      const joi =
        e.position.rank === "komusubi" ||
        e.position.rank === "sekiwake" ||
        (e.position.rank === "maegashira" && (e.position.rankNumber ?? 99) <= 4);
      const cushionedMove = move < 0 && joi ? move + 1 : move;

      const oldKey = positionKey(e);
      let desiredKey = oldKey - cushionedMove * 1_000;

      // WS-11 — promotion claims outrank incumbency: an in-zone makushita
      // promotable's desire scales toward the top of the zone, so Ms1 KK
      // is an effective lock (he beats marginal juryo incumbents) while
      // deep-zone promotables still need a real vacancy.
      if (
        e.position.rank === "makushita" &&
        (e.position.rankNumber ?? 99) <= MAKUSHITA_PROMOTION_ZONE &&
        bestTierAllowed(e, p, updatedOzekiKadoban[e.rikishiId], demotedOzeki, reclaimableOzeki) <= 6
      ) {
        desiredKey -= (MAKUSHITA_PROMOTION_ZONE + 1 - (e.position.rankNumber ?? 99)) * 400;
      }

      // WS-11 — incumbent preference: a sekitori incumbent's drift is
      // damped toward the status quo, so bubble calls (bottom maegashira
      // MK vs a marginal J1 promotable) keep the incumbent. Applied to both
      // directions of drift — it mutes bubble movement, not real records.
      if (RANK_HIERARCHY[e.position.rank].tier <= 6) {
        const drift = desiredKey - oldKey;
        const damped = Math.sign(drift) * Math.max(0, Math.abs(drift) - SEKITORI_INCUMBENT_BONUS);
        desiredKey = oldKey + damped;
      }

      // WS-11 — crossover merit: wins against the opposite sekitori
      // division are direct boundary evidence, applied on top of the
      // damped drift so a proven challenger still wins the bubble call.
      desiredKey -= (p?.crossDivisionWins ?? 0) * CROSS_DIVISION_WIN_BONUS;
      return {
        entry: e,
        oldKey,
        desiredKey,
        decision,
        eligibleBestTier: bestTierAllowed(
          e,
          p,
          updatedOzekiKadoban[e.rikishiId],
          demotedOzeki,
          reclaimableOzeki
        ),
      };
    })
    .sort(comparator);

  // WS-13 — kyūjō landing floor (placement, not a bid): an absence-
  // dominated record lands at a fixed depth in the next band down —
  // makuuchi→~J5, juryo→~Ms15 — displacing everyone below rather than
  // competing on a committee-shifted key he can never win. The anchor is
  // the depth-th incumbent of the target band in the final ordering.
  const KYUJO_TARGET: Record<string, { division: string; depth: number }> = {
    makuuchi: { division: "juryo", depth: 5 },
    juryo: { division: "makushita", depth: 15 },
    makushita: { division: "sandanme", depth: 50 },
    sandanme: { division: "jonidan", depth: 50 },
    jonidan: { division: "jonokuchi", depth: 40 },
  };
  // Precompute each target band's depth-th incumbent once — the anchor depends
  // only on target.division (source divisions never equal their target, so
  // `s !== c` could never exclude an anchor candidate) and is invariant
  // across the loop.
  const anchorByDivision = new Map<string, (typeof sorted)[number] | undefined>();
  for (const t of Object.values(KYUJO_TARGET)) {
    if (anchorByDivision.has(t.division)) continue;
    anchorByDivision.set(
      t.division,
      sorted.filter((s) => s.entry.division === t.division)[t.depth - 1]
    );
  }
  let kyujoAdjusted = false;
  for (const c of sorted) {
    const p = perfById.get(c.entry.rikishiId);
    if (!p || (p.absences ?? 0) < 7 || (p.absences ?? 0) < p.wins + p.losses) continue;
    const target = KYUJO_TARGET[c.entry.division];
    if (!target) continue;
    const anchor = anchorByDivision.get(target.division);
    if (!anchor || c.desiredKey < anchor.desiredKey) continue;
    c.desiredKey = anchor.desiredKey - 0.5;
    kyujoAdjusted = true;
  }
  if (kyujoAdjusted) sorted.sort(comparator);
  return sorted;
}

/**
 * Bucketed slot assignment: `scored` is sorted by priority, so each
 * candidate's index IS its priority key (lower index = better). Template slots
 * are processed in non-decreasing tier order, so bucket activation is
 * incremental — a candidate becomes eligible once slotTier reaches its
 * eligibleBestTier and stays eligible for all subsequent slots.
 */
export function assignBanzukeSlots(
  scored: ScoredCandidate[],
  fullTemplate: ReturnType<typeof buildFullSlotTemplate>,
  demotedOzeki: Set<string>,
  perfById: Map<string, BashoPerformance>
): BanzukeEntry[] {
  const assigned: BanzukeEntry[] = [];

  const MAX_TIER = 10;
  const buckets: { indices: number[]; ptr: number }[] = Array.from(
    { length: MAX_TIER + 1 },
    () => ({ indices: [], ptr: 0 })
  );
  for (let i = 0; i < scored.length; i++) {
    const t = Math.max(1, Math.min(MAX_TIER, scored[i].eligibleBestTier));
    buckets[t].indices.push(i);
  }

  const taken = new Set<number>();
  const usedRikishiIds = new Set<string>();
  let activatedTier = 0;

  for (const slot of fullTemplate) {
    const slotTier = RANK_HIERARCHY[slot.position.rank].tier;

    // Activate buckets up to slotTier (incremental — only new tiers).
    while (activatedTier < slotTier) {
      activatedTier++;
    }

    // 1. Find best eligible candidate: lowest scored-index among active bucket heads.
    let winnerIdx = -1;
    for (let t = 1; t <= activatedTier; t++) {
      const b = buckets[t];
      while (b.ptr < b.indices.length && taken.has(b.indices[b.ptr])) b.ptr++;
      if (b.ptr < b.indices.length) {
        const candIdx = b.indices[b.ptr];
        if (winnerIdx === -1 || candIdx < winnerIdx) winnerIdx = candIdx;
      }
    }

    // 2. FALLBACK: no eligible candidate — take best available from inactive buckets.
    // Guard: a demoted ozeki must never be re-seated in an ozeki slot via fallback.
    // WS-11 — the two sekitori boundaries are the only hard gates on the
    // slot vacuum: a juryo rikishi who didn't clear J1 never vacuum-
    // promotes into makuuchi, and Ms16+ never promotes into juryo —
    // even into a vacancy. All other slots fill normally.
    if (winnerIdx === -1) {
      const isOzekiSlot = slot.position.rank === "ozeki";
      for (let t = activatedTier + 1; t <= MAX_TIER; t++) {
        const b = buckets[t];
        while (b.ptr < b.indices.length && taken.has(b.indices[b.ptr])) b.ptr++;
        for (let i = b.ptr; i < b.indices.length; i++) {
          const candIdx = b.indices[i];
          if (taken.has(candIdx)) continue;
          const cand = scored[candIdx];
          if (usedRikishiIds.has(cand.entry.rikishiId)) continue;
          if (isOzekiSlot && demotedOzeki.has(cand.entry.rikishiId)) continue;
          // WS-11 — the sekitori boundaries are hard gates: the slot
          // vacuum may never lift a rikishi above his eligibleBestTier
          // into makuuchi or juryo (Ms16+ can NEVER promote; J must
          // clear J1 to rise). Overflow beyond the printed sheet is
          // absorbed by demand-driven tail slots, not promotion.
          if (slotTier <= 6 && cand.eligibleBestTier > slotTier) continue;
          if (winnerIdx === -1 || candIdx < winnerIdx) winnerIdx = candIdx;
          break; // first passing candidate in this bucket = best in bucket
        }
      }
    }

    // 3. QUOTA BACKSTOP (sekitori slots only): division membership is a
    // fixed count — the committee never prints a short banzuke. When the
    // earned fill and the tier-respecting fallback both fail, the vacancy
    // promotes the best remaining candidate — the real "the bar flexes,
    // the quota never does" rule. Preference order mirrors the actual
    // convention: sanyaku vacancies are held by top maegashira (S/K are
    // guaranteed ranks), makuuchi pulls from juryo, juryo from makushita.
    // A full-kyūjō absentee is never promoted by quota — he lands at his
    // floor; only when he's literally the last body does he fill.
    if (winnerIdx === -1 && slotTier <= 6) {
      // Per-rank fill ladder, in preference order. Real conventions:
      //   yokozuna — only a yokozuna; unreachable in practice.
      //   ōzeki — the ≥2 slot minimum is fulfilled by sanyaku-grade
      //     promotee convention (a yokozuna-ōzeki designation or an
      //     expedited JSA promotion); NEVER a juryo leap and never a
      //     demoting rank-holder.
      //   sekiwake/komusubi — guaranteed ranks held by top maegashira.
      //   maegashira — pulls from juryo; juryo — from makushita.
      const isSanyakuSlot = slotTier <= 4;
      const SANYAKU_RANKS = new Set(["yokozuna", "ozeki", "sekiwake", "komusubi"]);
      const rank = slot.position.rank;
      const ladder: ReadonlyArray<(c: ScoredCandidate) => boolean> =
        rank === "yokozuna"
          ? [(c) => c.entry.position.rank === "yokozuna"]
          : rank === "ozeki"
            ? [
                (c) =>
                  (c.entry.position.rank === "sekiwake" || c.entry.position.rank === "komusubi") &&
                  c.eligibleBestTier <= 4,
                (c) => c.entry.position.rank === "maegashira",
                (c) => c.entry.division === "juryo",
                () => true,
              ]
            : slotTier <= 4
              ? [
                  (c) => c.entry.position.rank === "maegashira",
                  (c) => c.entry.division === "juryo",
                  (c) => !SANYAKU_RANKS.has(c.entry.position.rank),
                  () => true,
                ]
              : [(c) => c.entry.division === (slotTier === 5 ? "juryo" : "makushita"), () => true];
      for (let step = 0; step < ladder.length; step++) {
        for (let i = 0; i < scored.length; i++) {
          if (taken.has(i)) continue;
          const cand = scored[i];
          if (usedRikishiIds.has(cand.entry.rikishiId)) continue;
          if (rank === "ozeki" && demotedOzeki.has(cand.entry.rikishiId)) continue;
          if (!ladder[step](cand)) continue;
          const p = perfById.get(cand.entry.rikishiId);
          const fullKyujo = (p?.absences ?? 0) > 0 && (p?.wins ?? 0) === 0;
          // An absentee never holds, never promotes — not even as last
          // resort. He can only fill a vacancy AT or BELOW his landing
          // floor (eligibleBestTier already encodes the kyūjō floor).
          if (fullKyujo && (isSanyakuSlot || slotTier < cand.eligibleBestTier)) continue;
          winnerIdx = i;
          break;
        }
        if (winnerIdx !== -1) break;
      }
    }

    if (winnerIdx !== -1) {
      taken.add(winnerIdx);
      const winner = scored[winnerIdx];
      usedRikishiIds.add(winner.entry.rikishiId);
      assigned.push({ ...winner.entry, division: slot.division, position: slot.position });
    }
  }

  return assigned;
}
