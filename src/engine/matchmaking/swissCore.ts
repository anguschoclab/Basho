/**
 * swissCore.ts
 * ============
 * Unified Swiss pairing orchestration shared by SwissAlgorithm (15-day
 * sekitori) and LowerDivisionSwiss (7-bout divisions + juryo crossover) —
 * the messiness-audit dedup of 114 duplicated lines woven through 6 clone
 * pairs. Owns:
 *
 *   - swissBanzukeOrdinal / swissPairOrdinal — canonical seniority ordering
 *     with the even-day west-priority alternation
 *   - pairByProximity — greedy rank-proximity scan + forced fallback
 *   - pairWinBuckets — win-bucket construction, odd-bucket pull-up,
 *     best-score in-bucket pairing, leftover forced sweep
 *
 * UNIFICATION (approved behavior change): lower divisions and juryo now use
 * the same pairing policy as sekitori — canonical rankSeniority ordinals
 * (fixing the inverted juryo/makushita ordering in crossover pools), the
 * even-day west-priority alternation (behaviorally relevant for juryo,
 * which fights even days; true lower divisions fight odd days only), and
 * best-score in-bucket partner selection. Sekitori-only hooks (gauntlet,
 * hot-streak, yokozuna backload) and the lower-only day-13 kachi-koshi
 * priority stay in the respective builders, mutating the caller-owned
 * paired/pulledUp state before these cores run.
 */

import type { BashoState } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import { scorePairing, type MatchPairing } from "@/engine/matchmaking/MatchmakingPhases";
import { tryPair, type TryPairOptions } from "@/engine/matchmaking/swissShared";
import {
  pickWithInfluence,
  pickBestWithInfluence,
} from "@/engine/matchmaking/torikumiInfluence";
import { rankSeniority } from "@/constants/engine/rankDisplay";
import {
  SWISS_RANK_DEFAULT,
  RANK_NUMBER_MULTIPLIER,
  SIDE_EAST_OFFSET,
  SIDE_WEST_OFFSET,
  PROXIMITY_OFFSET_START,
  PROXIMITY_OFFSET_MAX,
} from "@/constants/engine/matchmaking";

// ── Banzuke ordinals ─────────────────────────────────────────────────────────

/**
 * Canonical Swiss banzuke ordinal — rankSeniority × 100 base, leaving
 * rank-number + side room below the next rank. Lower values indicate higher
 * rank. Unified across sekitori and lower divisions: within a single
 * division the ordering is identical to the retired lower-division map
 * (constant offset), and mixed juryo-crossover pools now order juryo ahead
 * of makushita callups instead of the inverted 9000-default.
 */
export function swissBanzukeOrdinal(r: Rikishi): number {
  const seniority = rankSeniority(r.rank);
  const base = seniority > 9 ? SWISS_RANK_DEFAULT : seniority * 100;
  const num = typeof r.rankNumber === "number" ? r.rankNumber : 1;
  const side = r.side === "east" ? SIDE_EAST_OFFSET : SIDE_WEST_OFFSET;
  return base + num * RANK_NUMBER_MULTIPLIER + side;
}

/**
 * Even-day west priority: within a rank number, the east man takes pairing
 * priority on odd days and the west man on even days (the real torikumi
 * alternation). Used for pairing-priority queues; seniority ordering keeps
 * the east-first convention.
 */
export function swissPairOrdinal(r: Rikishi, day: number): number {
  if (day % 2 !== 0) return swissBanzukeOrdinal(r);
  const flipped: Rikishi = { ...r, side: r.side === "east" ? "west" : "east" };
  return swissBanzukeOrdinal(flipped);
}

// ── Proximity pairing ────────────────────────────────────────────────────────

/**
 * Greedy rank-proximity pairing over a pool sorted by pairing ordinal:
 * each unpaired rikishi tries the nearest unpaired candidates within the
 * proximity offset window, then — as a last resort under the same hard
 * rules — the first remaining partner who passes scorePairing. Stablemate
 * and rematch bars are never overridden, so a rikishi with no legal partner
 * stays unpaired. Mutates `paired`.
 */
export function pairByProximity(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  paired: Set<string>,
  tryOpts?: TryPairOptions
): MatchPairing[] {
  const pairings: MatchPairing[] = [];
  const day = tryOpts?.day ?? basho.day ?? 1;

  const sorted = [...pool].sort((a, b) => swissPairOrdinal(a, day) - swissPairOrdinal(b, day));

  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    if (paired.has(a.id)) continue;

    // C11.4 — the legal scan window is exactly the proximity offsets; a
    // registered influence may reorder preference within that window but
    // never widen it. Both picks run through the same tryPair legality.
    const window: Rikishi[] = [];
    for (
      let offset = PROXIMITY_OFFSET_START;
      offset <= PROXIMITY_OFFSET_MAX && i + offset < sorted.length;
      offset++
    ) {
      const b = sorted[i + offset];
      if (!paired.has(b.id)) window.push(b);
    }
    const scanLegality = (ordered: readonly Rikishi[]): Rikishi | undefined => {
      for (const b of ordered) {
        if (paired.has(b.id)) continue;
        if (tryPair(basho, a, b, facedSet, paired, tryOpts)) return b;
      }
      return undefined;
    };
    const influence = tryOpts?.torikumiInfluence;
    const { pick: chosenB, influenced } = influence
      ? pickWithInfluence(window, (r) => r, scanLegality, {
          registrations: influence.registrations,
          influencingHeyaId: a.heyaId,
          day,
          consumption: influence.consumption,
        })
      : { pick: scanLegality(window), influenced: false };

    let matched = false;
    if (chosenB) {
      const p = tryPair(basho, a, chosenB, facedSet, paired, tryOpts);
      if (p) {
        pairings.push({
          ...p,
          reasons: [...p.reasons, "rank_proximity", ...(influenced ? ["torikumi_influence"] : [])],
        });
        paired.add(a.id);
        paired.add(chosenB.id);
        matched = true;
      }
    }

    if (!matched) {
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        if (paired.has(b.id)) continue;
        // Hard rules apply even at the last resort: no rematches outside
        // ketteisen, and stablemates never meet.
        const forced = scorePairing({
          basho,
          a,
          b,
          day,
          facedPairs: facedSet,
          rules: tryOpts?.rules,
        });
        if (forced) {
          pairings.push({ ...forced, reasons: [...forced.reasons, "forced"] });
          paired.add(a.id);
          paired.add(b.id);
          break;
        }
      }
    }
  }

  return pairings;
}

// ── Win-bucket Swiss pairing ─────────────────────────────────────────────────

/**
 * Swiss win-bucket pairing: group unpaired rikishi by wins, iterate buckets
 * strongest-first, pull the highest-ranked unpaired rikishi up from the next
 * lower bucket when a bucket is odd, and pair within buckets by best
 * scorePairing score. Leftovers get one forced sweep under the same hard
 * rules — stablemate and rematch bars are never overridden, so some rikishi
 * may legitimately receive no bout (odd pools, same-heya blocks).
 *
 * Caller owns `paired`/`pulledUp` so format-specific pre-hooks (sekitori
 * hot-streak pullups and yokozuna backloading, lower-division day-13
 * kachi-koshi priority) mutate the same state before this runs.
 */
export function pairWinBuckets(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  paired: Set<string>,
  pulledUp: Set<string>,
  day: number,
  tryOpts?: TryPairOptions
): MatchPairing[] {
  const standings = basho.standings;
  const pairings: MatchPairing[] = [];

  const bucketMap = new Map<number, Rikishi[]>();
  for (const r of pool) {
    const rec = standings?.get(r.id) ?? { wins: 0, losses: 0 };
    const wins = rec.wins;
    if (!bucketMap.has(wins)) bucketMap.set(wins, []);
    const bucket = bucketMap.get(wins);
    if (bucket) bucket.push(r);
  }

  const bucketKeys = [...bucketMap.keys()].sort((a, b) => b - a);

  for (let i = 0; i < bucketKeys.length; i++) {
    const wins = bucketKeys[i];
    const bucket: Rikishi[] = [];
    for (const r of bucketMap.get(wins) ?? []) {
      if (!paired.has(r.id)) bucket.push(r);
    }
    bucket.sort((a, b) => swissPairOrdinal(a, day) - swissPairOrdinal(b, day));

    if (bucket.length % 2 !== 0) {
      const lowerWins = bucketKeys[i + 1];
      if (lowerWins !== undefined) {
        const lowerBucket: Rikishi[] = [];
        for (const r of bucketMap.get(lowerWins) ?? []) {
          if (!paired.has(r.id) && !pulledUp.has(r.id)) lowerBucket.push(r);
        }
        lowerBucket.sort((a, b) => swissPairOrdinal(a, day) - swissPairOrdinal(b, day));
        if (lowerBucket.length > 0) {
          const extraFromBelow = lowerBucket[0];
          pulledUp.add(extraFromBelow.id);
          bucket.push(extraFromBelow);
        }
      }
    }

    for (let idx = 0; idx < bucket.length; idx++) {
      const a = bucket[idx];
      if (paired.has(a.id)) continue;
      // C11.4 — the legal candidate set is the unpaired remainder of the
      // bucket; best-score selection runs inside whatever partition a
      // registered influence prefers. Hard rules never move.
      const scanBest = (items: readonly Rikishi[]): Rikishi | undefined => {
        let bestPartner: Rikishi | undefined;
        let bestPairing: MatchPairing | undefined;
        for (const b of items) {
          if (paired.has(b.id)) continue;
          if (b.id === a.id) continue;
          const p = tryPair(basho, a, b, facedSet, paired, tryOpts);
          if (p && (!bestPairing || p.score > bestPairing.score)) {
            bestPartner = b;
            bestPairing = p;
          }
        }
        return bestPartner;
      };
      const legalSet = bucket.slice(idx + 1).filter((b) => !paired.has(b.id));
      const influence = tryOpts?.torikumiInfluence;
      const { pick: bestPartner, influenced } = influence
        ? pickBestWithInfluence(legalSet, (r) => r, scanBest, {
            registrations: influence.registrations,
            influencingHeyaId: a.heyaId,
            day,
            consumption: influence.consumption,
          })
        : { pick: scanBest(legalSet), influenced: false };
      if (bestPartner) {
        const finalPairing = tryPair(basho, a, bestPartner, facedSet, paired, tryOpts);
        if (finalPairing) {
          pairings.push(
            influenced
              ? { ...finalPairing, reasons: [...finalPairing.reasons, "torikumi_influence"] }
              : finalPairing
          );
          paired.add(a.id);
          paired.add(bestPartner.id);
        }
      }
    }
  }

  sweepAndRepairLeftovers(basho, pool, facedSet, paired, day, pairings, tryOpts);
  return pairings;
}

/** Best-score leftover sweep + depth-1 straggler repair — extracted from
 *  pairWinBuckets for the function-length budget. See the inline comments
 *  for the realism rationale of each stage. */
function sweepAndRepairLeftovers(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  paired: Set<string>,
  day: number,
  pairings: MatchPairing[],
  tryOpts?: TryPairOptions
): void {
  const unpaired: Rikishi[] = [];
  for (const r of pool) {
    if (!paired.has(r.id)) unpaired.push(r);
  }
  const claimed = new Set<string>();
  for (let i = 0; i < unpaired.length; i++) {
    const a = unpaired[i];
    if (claimed.has(a.id)) continue;
    // Best-score sweep, not first-legal (torikumi-realism audit Fix 4):
    // leftovers are by definition cross-bucket, so the pairing must still
    // land on the NEAREST available record — the retired first-legal scan
    // in pool order produced day-11 pairings like 0-10 vs 7-3 while other
    // winless rikishi sat in the same leftover pool.
    let bestPartner: Rikishi | undefined;
    let bestPairing: MatchPairing | undefined;
    for (let j = 0; j < unpaired.length; j++) {
      if (j === i) continue;
      const b = unpaired[j];
      if (claimed.has(b.id)) continue;
      const forced = scorePairing({
        basho,
        a,
        b,
        day,
        facedPairs: facedSet,
        rules: tryOpts?.rules,
      });
      if (forced && (!bestPairing || forced.score > bestPairing.score)) {
        bestPartner = b;
        bestPairing = forced;
      }
    }
    if (bestPartner && bestPairing) {
      claimed.add(a.id);
      claimed.add(bestPartner.id);
      paired.add(a.id);
      paired.add(bestPartner.id);
      pairings.push({ ...bestPairing, reasons: [...bestPairing.reasons, "forced"] });
    }
  }

  // Depth-1 straggler repair (torikumi-realism Fix B): two leftovers who
  // cannot pair each other (faced/stablemate) often BOTH have legal
  // opponents sitting inside already-made pairings — greedy in-bucket
  // matching never looks back, so the strand survived into cross-division
  // fill or an unpaired slot even though a legal global matching exists.
  //
  // Safety invariant (regression: a juryo rikishi triple-booked on
  // senshuraku — the cascade re-spliced sweep/repair output and emitted
  // him in three bouts): only pairings created in the in-bucket phase are
  // eligible splice targets, and every repair registers in the shared
  // `paired` set atomically. Sweep/repair output is never re-spliced.
  const stranded: Rikishi[] = [];
  for (const r of unpaired) {
    if (!claimed.has(r.id)) stranded.push(r);
  }
  const isOriginalPairing = (mp: MatchPairing) =>
    !mp.reasons?.includes("forced") && !mp.reasons?.includes("repaired");

  // Rikishi ids are unique within the pool — the map lookup returns exactly
  // the pool.find() hit, hoisted out of the stranded²×pairings repair loop.
  const poolById = new Map(pool.map((r) => [r.id, r]));

  for (let s1 = 0; s1 < stranded.length; s1++) {
    const x1 = stranded[s1];
    if (claimed.has(x1.id)) continue;
    for (let s2 = s1 + 1; s2 < stranded.length; s2++) {
      // x1 may have been repaired by an earlier s2 iteration of THIS SAME
      // outer index — without this re-check he was spliced into a second
      // pairing (the juryo triple-booking regression: one rikishi emitted
      // in three senshuraku bouts).
      if (claimed.has(x1.id)) break;
      const x2 = stranded[s2];
      if (claimed.has(x2.id)) continue;
      let repaired = false;
      for (let pi = 0; pi < pairings.length && !repaired; pi++) {
        const existing = pairings[pi];
        if (!isOriginalPairing(existing)) continue;
        const eastR = poolById.get(existing.eastId);
        const westR = poolById.get(existing.westId);
        if (!eastR || !westR) continue;
        for (const [y, z] of [
          [eastR, westR],
          [westR, eastR],
        ] as const) {
          for (const [u, v] of [
            [x1, x2],
            [x2, x1],
          ] as const) {
            const first = scorePairing({
              basho, a: u, b: y, day, facedPairs: facedSet, rules: tryOpts?.rules,
            });
            if (!first) continue;
            const second = scorePairing({
              basho, a: v, b: z, day, facedPairs: facedSet, rules: tryOpts?.rules,
            });
            if (!second) continue;
            pairings.splice(pi, 1,
              { ...first, reasons: [...first.reasons, "repaired"] },
              { ...second, reasons: [...second.reasons, "repaired"] }
            );
            claimed.add(x1.id);
            claimed.add(x2.id);
            paired.add(x1.id);
            paired.add(x2.id);
            // The spliced pairing's members remain paired — they are the
            // y/z of the two new pairings — so nothing leaves `paired`.
            repaired = true;
            break;
          }
          if (repaired) break;
        }
      }
    }
  }

}

