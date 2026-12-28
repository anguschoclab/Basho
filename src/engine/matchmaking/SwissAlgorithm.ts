/**
 * src/engine/matchmaking/SwissAlgorithm.ts
 * ==========================================
 * JSA Swiss Shimpan matchmaking system — three-phase torikumi pairing.
 *
 * Phase 1 (Days  1–7):  San'yaku Gauntlet — elite vs upper-joi, then proximity
 * Phase 2 (Days  8–14): Win-bucket Swiss pairing
 * Phase 3 (Day  15):    Senshuraku — Yusho exception + kore yori san'yaku
 *
 * Export: buildSwissTorikumi
 */

import { toIdMap } from "@/engine/utils/index";
import { maxWinsInDivision } from "@/engine/basho/scopedStandings";
import type { BashoState } from "@/engine/types/basho";
import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RivalriesState } from "@/constants/engine/rivalry";
import {
  type MatchPairing,
  type MatchmakingRules,
} from "@/engine/matchmaking/MatchmakingPhases";
import { applyDramaBudget } from "@/engine/matchmaking/DramaMatchmaker";
import { pairKey, buildFacedSet, tryPair } from "@/engine/matchmaking/swissShared";
import { pickWithInfluence } from "@/engine/matchmaking/torikumiInfluence";
import {
  swissBanzukeOrdinal,
  pairByProximity,
  pairWinBuckets,
} from "@/engine/matchmaking/swissCore";
import {
  isSanyakuRank,
  isYokozunaOrOzekiRank,
  isLowerSanyakuRank,
} from "@/constants/engine/rankDisplay";
import {
  M1_TO_M4_THRESHOLD,
  HOT_STREAK_WINS_THRESHOLD,
  YOKOZUNA_BACKLOAD_WEEK1_SPLIT_DAY,
  YOKOZUNA_OZEKI_CLASH_START_DAY,
  YOKOZUNA_YOKOZUNA_CLASH_START_DAY,
  SWISS_PHASE1_END_DAY,
  SWISS_PHASE3_DAY,
  SWISS_KOREYORI_START_DAY,
  FINALE_INDEX,
} from "@/constants/engine/matchmaking";

// ── Banzuke ordinal helpers ────────────────────────────────────────────────────
// Unified ordinals live in swissCore — `swissBanzukeOrdinal` reproduces the
// retired local implementation byte-for-byte (rankSeniority × 100 base), and
// `swissPairOrdinal` carries the even-day west-priority alternation.

/** Checks if a rikishi is in san'yaku ranks (delegates to canonical helper). */
const isSanyakuRikishi = (r: Rikishi): boolean => isSanyakuRank(r.rank);

/**
 * Checks if a rikishi is in M1-M4 ranks.
 *
 * @param {Rikishi} r - The rikishi to check.
 * @returns {boolean} True if rank is maegashira and rankNumber <= 4.
 */
function isM1toM4(r: Rikishi): boolean {
  return r.rank === "maegashira" && (r.rankNumber ?? 99) <= M1_TO_M4_THRESHOLD;
}

// ── Phase 1 — Days 1–7: San'yaku Gauntlet ─────────────────────────────────────

function phase1(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  day: number,
  rivalriesState?: RivalriesState,
  rules?: Partial<MatchmakingRules>,
  torikumiInfluence?: {
    registrations: readonly import("@/engine/matchmaking/torikumiInfluence").TorikumiInfluenceRegistration[];
    consumption: Map<string, number>;
  }
): MatchPairing[] {
  const paired = new Set<string>();
  const pairings: MatchPairing[] = [];

  const elite: Rikishi[] = [];
  const upperJoi: Rikishi[] = [];
  const sanyakuLower: Rikishi[] = [];
  for (const r of pool) {
    if (isYokozunaOrOzekiRank(r.rank)) elite.push(r);
    else if (isM1toM4(r)) upperJoi.push(r);
    else if (isLowerSanyakuRank(r.rank)) sanyakuLower.push(r);
  }
  elite.sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b));
  upperJoi.sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b));
  // Komusubi before Sekiwake on late-week fallback so Yokozuna ramp inward.
  sanyakuLower.sort((a, b) => swissBanzukeOrdinal(b) - swissBanzukeOrdinal(a));

  for (const e of elite) {
    if (paired.has(e.id)) continue;
    const isYokozuna = e.rank === "yokozuna";
    const joiOrder =
      isYokozuna && day < YOKOZUNA_BACKLOAD_WEEK1_SPLIT_DAY ? [...upperJoi].reverse() : upperJoi;

    let matchedElite = false;
    // C11.4 — the joi scan is first-legal over a fixed preference order;
    // a registered influence may reorder that preference within the window.
    const scanJoi = (ordered: readonly Rikishi[]): Rikishi | undefined => {
      for (const joi of ordered) {
        if (paired.has(joi.id)) continue;
        if (tryPair(basho, e, joi, facedSet, paired, { rivalriesState, day })) return joi;
      }
      return undefined;
    };
    const joiWindow = joiOrder.filter((j) => !paired.has(j.id));
    const { pick: chosenJoi, influenced: joiInfluenced } = torikumiInfluence
      ? pickWithInfluence(joiWindow, (r) => r, scanJoi, {
          registrations: torikumiInfluence.registrations,
          influencingHeyaId: e.heyaId,
          day,
          consumption: torikumiInfluence.consumption,
        })
      : { pick: scanJoi(joiWindow), influenced: false };
    if (chosenJoi) {
      const p = tryPair(basho, e, chosenJoi, facedSet, paired, { rivalriesState, day });
      if (p) {
        const extra = isYokozuna ? ["gauntlet", "yokozuna_joi_backload"] : ["gauntlet"];
        if (joiInfluenced) extra.push("torikumi_influence");
        pairings.push({ ...p, reasons: [...p.reasons, ...extra] });
        paired.add(e.id);
        paired.add(chosenJoi.id);
        matchedElite = true;
      }
    }

    if (!matchedElite && isYokozuna && day >= YOKOZUNA_BACKLOAD_WEEK1_SPLIT_DAY) {
      for (const sk of sanyakuLower) {
        if (paired.has(sk.id)) continue;
        const p = tryPair(basho, e, sk, facedSet, paired, { rivalriesState, day });
        if (p) {
          pairings.push({ ...p, reasons: [...p.reasons, "gauntlet", "yokozuna_joi_backload"] });
          paired.add(e.id);
          paired.add(sk.id);
          break;
        }
      }
    }
  }

  const remaining: Rikishi[] = [];
  for (const r of pool) {
    if (!paired.has(r.id)) remaining.push(r);
  }
  pairings.push(
    ...pairByProximity(basho, remaining, facedSet, paired, {
      rivalriesState,
      day,
      rules,
      torikumiInfluence,
    })
  );

  return pairings;
}

// ── Phase 2 — Days 8–14: Swiss win-bucket pairing ─────────────────────────────

function yokozunaOpponentTier(
  y: Rikishi,
  o: Rikishi,
  day: number,
  yWins: number,
  oWins: number,
  reservedIds: Set<string>
): number {
  if (day < YOKOZUNA_OZEKI_CLASH_START_DAY) {
    if (isLowerSanyakuRank(o.rank)) return 0;
    if (isM1toM4(o) || (o.rank !== "yokozuna" && o.rank !== "ozeki" && yWins === oWins)) return 1;
    if (o.rank !== "yokozuna" && o.rank !== "ozeki") return 2;
    return o.rank === "ozeki" ? 3 : 4;
  }
  if (day < YOKOZUNA_YOKOZUNA_CLASH_START_DAY) {
    if (o.rank === "ozeki") return 0;
    if (isLowerSanyakuRank(o.rank)) return 1;
    return o.rank !== "yokozuna" ? 2 : 3;
  }
  const isReservedClash = reservedIds.has(y.id) && reservedIds.has(o.id);
  if (o.rank === "ozeki" || (o.rank === "yokozuna" && !isReservedClash)) return 0;
  if (isLowerSanyakuRank(o.rank)) return 1;
  return o.rank !== "yokozuna" ? 2 : 3;
}

function pairYokozunaBackloaded(
  basho: BashoState,
  pool: Rikishi[],
  day: number,
  facedSet: Set<string>,
  paired: Set<string>,
  rivalriesState?: RivalriesState,
  torikumiInfluence?: {
    registrations: readonly import("@/engine/matchmaking/torikumiInfluence").TorikumiInfluenceRegistration[];
    consumption: Map<string, number>;
  }
): MatchPairing[] {
  const pairings: MatchPairing[] = [];
  const standings = basho.standings;
  const yokozunas = pool
    .filter((r) => r.rank === "yokozuna" && !paired.has(r.id))
    .sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b));
  if (yokozunas.length === 0) return pairings;

  // Reserve the top 2 unfaced yokozuna from meeting on Day 14 so they collide on Day 15 finale.
  const reservedIds = new Set<string>();
  if (day === YOKOZUNA_YOKOZUNA_CLASH_START_DAY && yokozunas.length >= 2) {
    const y0 = yokozunas[0];
    const y1 = yokozunas.find(
      (cand) => cand.id !== y0.id && !facedSet.has(pairKey(y0.id, cand.id))
    );
    if (y1) {
      reservedIds.add(y0.id);
      reservedIds.add(y1.id);
    }
  }

  for (const y of yokozunas) {
    if (paired.has(y.id)) continue;
    const yWins = standings?.get(y.id)?.wins ?? 0;
    const candidates: Array<{
      opp: Rikishi;
      pairing: MatchPairing;
      tier: number;
      winDiff: number;
    }> = [];

    for (const o of pool) {
      if (o.id === y.id || paired.has(o.id)) continue;
      const p = tryPair(basho, y, o, facedSet, paired, { rivalriesState, day });
      if (!p) continue;
      const oWins = standings?.get(o.id)?.wins ?? 0;
      candidates.push({
        opp: o,
        pairing: p,
        tier: yokozunaOpponentTier(y, o, day, yWins, oWins, reservedIds),
        winDiff: Math.abs(yWins - oWins),
      });
    }

    if (candidates.length === 0) continue;
    candidates.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.winDiff !== b.winDiff) return a.winDiff - b.winDiff;
      if (a.pairing.score !== b.pairing.score) return b.pairing.score - a.pairing.score;
      return swissBanzukeOrdinal(a.opp) - swissBanzukeOrdinal(b.opp);
    });

    // C11.4 — the sorted candidate list IS the committee's preference order
    // among legal opponents; influence may reorder it, never the legality.
    let orderedCandidates = candidates;
    let influenced = false;
    if (torikumiInfluence) {
      // Every candidate is already legal (tryPair-filtered above), so the
      // first-legal scan over the ordered list is simply its head.
      const result = pickWithInfluence(
        candidates.map((c) => ({ rikishi: c.opp, cand: c })),
        (w) => w.rikishi,
        (items) => items[0],
        {
          registrations: torikumiInfluence.registrations,
          influencingHeyaId: y.heyaId,
          day,
          consumption: torikumiInfluence.consumption,
        }
      );
      if (result.pick && result.influenced) {
        const chosenCand = result.pick.cand;
        orderedCandidates = [chosenCand, ...candidates.filter((c) => c !== chosenCand)];
        influenced = true;
      }
    }
    const chosen = orderedCandidates[0];
    pairings.push({
      ...chosen.pairing,
      reasons: [
        ...chosen.pairing.reasons,
        "yokozuna_backload",
        ...(influenced ? ["torikumi_influence"] : []),
      ],
    });
    paired.add(y.id);
    paired.add(chosen.opp.id);
  }

  return pairings;
}

function phase2(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  day: number,
  rivalriesState?: RivalriesState,
  rules?: Partial<MatchmakingRules>,
  torikumiInfluence?: {
    registrations: readonly import("@/engine/matchmaking/torikumiInfluence").TorikumiInfluenceRegistration[];
    consumption: Map<string, number>;
  }
): MatchPairing[] {
  const standings = basho.standings;
  const paired = new Set<string>();
  const pairings: MatchPairing[] = [];
  const pulledUp = new Set<string>();

  // Sanyaku order is static (banzukeOrdinal doesn't change mid-loop) — sort
  // once, then each pullup takes the first currently-unpaired entry.
  const sanyakuByRank = pool
    .filter(isSanyakuRikishi)
    .sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b));
  for (const r of pool) {
    const rec = standings?.get(r.id) ?? { wins: 0, losses: 0 };
    if (rec.wins >= HOT_STREAK_WINS_THRESHOLD && rec.losses === 0 && !isSanyakuRikishi(r)) {
      const topSanyaku = sanyakuByRank.find((s) => !paired.has(s.id) && !pulledUp.has(s.id));
      if (topSanyaku) {
        const p = tryPair(basho, r, topSanyaku, facedSet, paired, { rivalriesState, day });
        if (p) {
          pairings.push({ ...p, reasons: [...p.reasons, "hot_streak_pullup"] });
          paired.add(r.id);
          paired.add(topSanyaku.id);
          pulledUp.add(r.id);
        }
      }
    }
  }

  // Yokozuna back-loading in Week 2 (only during Phase 2 days 8..14, not Phase 3 fallback).
  if (day < SWISS_PHASE3_DAY) {
    pairings.push(...pairYokozunaBackloaded(basho, pool, day, facedSet, paired, rivalriesState, torikumiInfluence));
  }

  pairings.push(
    ...pairWinBuckets(basho, pool, facedSet, paired, pulledUp, day, {
      rivalriesState,
      day,
      rules,
      torikumiInfluence,
    })
  );

  return pairings;
}

/**
 * Unpaired sanyaku in banzuke order — the kore-yori block pool. Widened
 * from yokozuna/ozeki-only (torikumi-realism audit Fix 4b): with two ozeki
 * whose mutual bout is reserved for senshuraku, the narrow block was empty
 * on days 13–14 and sekiwake/komusubi fell into the open Swiss pool —
 * the measured 0–22% intra-sanyaku density vs real life's heavy final
 * stretch. Banzuke ordering keeps the finale logic correct: yokozuna/ozeki
 * always sort ahead of sekiwake/komusubi, so the reserved musubi pairing
 * is unchanged and the lower sanyaku fill the block beneath them, exactly
 * like the real committee's kore-yori sanyaku.
 */
function remainingElites(pool: Rikishi[], paired: Set<string>): Rikishi[] {
  const elites: Rikishi[] = [];
  for (const r of pool) {
    if (isSanyakuRank(r.rank) && !paired.has(r.id)) elites.push(r);
  }
  elites.sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b));
  return elites;
}

/**
 * The pairing the committee protects for musubi-no-ichiban: the first
 * pairable elite clash in banzuke order — i.e. what phase3 would headline.
 * On days 13–14 that exact bout is skipped so senshuraku keeps its finale.
 */
function findReservedFinaleKey(
  basho: BashoState,
  elites: Rikishi[],
  facedSet: Set<string>,
  paired: Set<string>,
  day: number,
  rivalriesState?: RivalriesState
): string | null {
  for (let i = 0; i < elites.length; i++) {
    for (let j = i + 1; j < elites.length; j++) {
      const p = tryPair(basho, elites[i], elites[j], facedSet, paired, {
        rivalriesState,
        day,
      });
      if (p) return pairKey(elites[i].id, elites[j].id);
    }
  }
  return null;
}

/**
 * Kore-yori sanyaku: pair the elite block among itself, highest rank first.
 * Shared by the day 13–14 contender phase and senshuraku phase3 (which adds
 * the finale tag on top of the same pairings). `reservedPairKey` skips one
 * specific clash — the musubi pairing held back for day 15.
 */
function pairEliteBlock(
  basho: BashoState,
  elites: Rikishi[],
  facedSet: Set<string>,
  paired: Set<string>,
  day: number,
  rivalriesState?: RivalriesState,
  reservedPairKey?: string | null
): { koreyoriPairings: MatchPairing[]; elitesLeft: Rikishi[] } {
  const koreyoriPairings: MatchPairing[] = [];

  while (elites.length >= 2) {
    const e1 = elites[0];
    let didPair = false;

    for (let i = 1; i < elites.length; i++) {
      const e2 = elites[i];
      if (paired.has(e2.id)) continue;
      if (reservedPairKey && pairKey(e1.id, e2.id) === reservedPairKey) continue;

      const p = tryPair(basho, e1, e2, facedSet, paired, { rivalriesState, day });
      if (p) {
        koreyoriPairings.push({ ...p, reasons: [...p.reasons, "kore_yori_sanyaku"] });
        paired.add(e1.id);
        paired.add(e2.id);
        const nextElites: Rikishi[] = [];
        for (const r of elites) {
          if (r.id !== e1.id && r.id !== e2.id) nextElites.push(r);
        }
        elites = nextElites;
        didPair = true;
        break;
      }
    }

    if (!didPair) {
      elites = elites.slice(1);
    }
  }

  return { koreyoriPairings, elitesLeft: elites };
}

// ── Phase 2.5 — Days 13–14 (kore-yori begins) ─────────────────────────────────
//
// The committee does not wait for senshuraku to start contender pairings.
// From day 13 the elite block already pairs kore-yori, and a runaway sole
// leader with no one within a win is fed to the strongest available elite —
// the musubi-no-ichiban finale tag alone stays reserved for day 15.

function phaseContenders(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  day: number,
  rivalriesState?: RivalriesState,
  rules?: Partial<MatchmakingRules>
): MatchPairing[] {
  const standings = basho.standings;
  const paired = new Set<string>();
  const stepUpPairings: MatchPairing[] = [];

  // Leadership is division-scoped — the flat standings table spans every
  // division, and a flat max is meaningless for pairing logic (the §3
  // defect class). The pool is division-complete for the division being
  // scheduled, so the max over pool members of a division is the true
  // division lead for pairing purposes; crossover callups are measured
  // against their own division.
  const poolLookup = new Map<string, Rikishi>(pool.map((r) => [r.id, r]));
  const leaders: Rikishi[] = [];
  for (const r of pool) {
    const divisionMax = standings
      ? maxWinsInDivision(standings, poolLookup, r.division)
      : 0;
    if ((standings?.get(r.id)?.wins ?? 0) >= divisionMax) leaders.push(r);
  }

  // A lone leader who is not himself an elite steps up to the top of the
  // kore-yori block — the day-13 "leader vs ozeki" card the committee posts
  // when the yusho race has already broken open.
  if (leaders.length === 1 && !isYokozunaOrOzekiRank(leaders[0].rank)) {
    const leader = leaders[0];
    const gatekeeper = remainingElites(pool, paired)[0];
    if (gatekeeper) {
      const p = tryPair(basho, leader, gatekeeper, facedSet, paired, {
        rivalriesState,
        day,
      });
      if (p) {
        stepUpPairings.push({ ...p, reasons: [...p.reasons, "leader_steps_up"] });
        paired.add(leader.id);
        paired.add(gatekeeper.id);
      }
    }
  }

  const elites = remainingElites(pool, paired);
  // The would-be musubi clash stays unposted until senshuraku — on 13–14 the
  // kore-yori block runs around it, matching the real committee's habit of
  // holding the top unfaced bout for the final day.
  const reservedKey = findReservedFinaleKey(basho, elites, facedSet, paired, day, rivalriesState);
  const { koreyoriPairings } = pairEliteBlock(
    basho,
    elites,
    facedSet,
    paired,
    day,
    rivalriesState,
    reservedKey
  );

  const swissPool: Rikishi[] = [];
  for (const r of pool) {
    if (!paired.has(r.id)) swissPool.push(r);
  }
  const swissPairings = phase2(basho, swissPool, facedSet, day, rivalriesState, rules);
  return [...stepUpPairings, ...koreyoriPairings, ...swissPairings];
}

// ── Phase 3 — Day 15 (Senshuraku) ─────────────────────────────────────────────

function phase3(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  day: number,
  rivalriesState?: RivalriesState,
  rules?: Partial<MatchmakingRules>
): MatchPairing[] {
  const standings = basho.standings;
  const paired = new Set<string>();
  const yushoExceptionPairings: MatchPairing[] = [];

  // Leadership is division-scoped — the flat standings table spans every
  // division, and a flat max is meaningless for pairing logic (the §3
  // defect class). The pool is division-complete for the division being
  // scheduled, so the max over pool members of a division is the true
  // division lead for pairing purposes; crossover callups are measured
  // against their own division.
  const poolLookup = new Map<string, Rikishi>(pool.map((r) => [r.id, r]));
  const leaders: Rikishi[] = [];
  for (const r of pool) {
    const divisionMax = standings
      ? maxWinsInDivision(standings, poolLookup, r.division)
      : 0;
    if ((standings?.get(r.id)?.wins ?? 0) >= divisionMax) leaders.push(r);
  }

  if (leaders.length === 1 && leaders[0].rank === "maegashira") {
    const cinderella = leaders[0];
    const gatekeepers: Rikishi[] = [];
    for (const r of pool) {
      if (isYokozunaOrOzekiRank(r.rank) && !paired.has(r.id)) gatekeepers.push(r);
    }
    const gatekeeper = gatekeepers.sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b))[0];

    if (gatekeeper) {
      const p = tryPair(basho, cinderella, gatekeeper, facedSet, paired, { rivalriesState, day });
      if (p) {
        yushoExceptionPairings.push({ ...p, reasons: [...p.reasons, "yusho_exception"] });
        paired.add(cinderella.id);
        paired.add(gatekeeper.id);
      }
    }
  }

  const elites = remainingElites(pool, paired);
  const { koreyoriPairings } = pairEliteBlock(basho, elites, facedSet, paired, day, rivalriesState);

  if (koreyoriPairings.length > 0) {
    const finaleIdx = FINALE_INDEX;
    koreyoriPairings[finaleIdx] = {
      ...koreyoriPairings[finaleIdx],
      reasons: [...koreyoriPairings[finaleIdx].reasons, "finale"],
    };
  }

  const swissPool: Rikishi[] = [];
  for (const r of pool) {
    if (!paired.has(r.id)) swissPool.push(r);
  }
  const swissPairings = phase2(basho, swissPool, facedSet, day, rivalriesState, rules);

  return [...swissPairings, ...yushoExceptionPairings, ...koreyoriPairings];
}

// ── Chronological sort ─────────────────────────────────────────────────────────

/**
 * Sort a finalized pairing list in chronological broadcast order.
 *
 * Lower-ranked rikishi fight first (index 0); elite san'yaku fight last.
 * Pairings tagged "kore_yori_sanyaku" or "finale" are always at the end.
 */
function sortChronologically(pairings: MatchPairing[], pool: Rikishi[]): MatchPairing[] {
  const byId = toIdMap(pool);

  const rankScore = (p: MatchPairing): number => {
    const east = byId.get(p.eastId);
    const west = byId.get(p.westId);
    return (east ? swissBanzukeOrdinal(east) : 9000) + (west ? swissBanzukeOrdinal(west) : 9000);
  };

  const isElite = (p: MatchPairing) =>
    p.reasons.includes("finale") || p.reasons.includes("kore_yori_sanyaku");

  const regular: MatchPairing[] = [];
  const elite: MatchPairing[] = [];
  for (const p of pairings) {
    if (isElite(p)) elite.push(p);
    else regular.push(p);
  }
  regular.sort((a, b) => rankScore(b) - rankScore(a));
  elite.sort((a, b) => rankScore(b) - rankScore(a));

  return [...regular, ...elite];
}

// ── Public: buildSwissTorikumi ─────────────────────────────────────────────────

/**
 * Build Swiss torikumi for a single day of a Basho.
 * Implements the JSA Shimpan three-phase matchmaking system:
 *   - Days 1–7:  Banzuke-proximal / San'yaku Gauntlet (Phase 1)
 *   - Days 8–14: Swiss win-bucket (Phase 2)
 *   - Day 15:    Senshuraku / kore yori san'yaku (Phase 3)
 *
 * Output is sorted chronologically: lowest-ranked bouts at index 0,
 * elite san'yaku (and the Yusho decider) at the end. (TDD §2.4 Step 3)
 */
export function buildSwissTorikumi(
  basho: BashoState,
  rikishi: Rikishi[],
  options: {
    seed: string;
    day?: number;
    division?: Division;
    rules?: Partial<MatchmakingRules>;
    rivalriesState?: RivalriesState;
    /** C11.4 — active influence registrations + consumption accumulator. */
    torikumiInfluence?: {
      registrations: readonly import("@/engine/matchmaking/torikumiInfluence").TorikumiInfluenceRegistration[];
      consumption: Map<string, number>;
    };
  }
): MatchPairing[] {
  const pool: Rikishi[] = [];
  for (const r of rikishi) {
    // W A: injured-but-entered rikishi stay in the pool — kyujo/retirement
    // alone removes them. The withdraw call happens at the morning-of-day
    // evaluation; a hurt rikishi who stays entered fights with penalties.
    if (r.isRetired || r.isKyujo) continue;
    if (options.division && r.division !== options.division) continue;
    pool.push(r);
  }

  const facedSet = buildFacedSet(basho);
  const day = options.day ?? basho.day ?? 1;

  const influence = options.torikumiInfluence;
  let raw: MatchPairing[];
  if (day <= SWISS_PHASE1_END_DAY)
    raw = phase1(basho, pool, facedSet, day, options.rivalriesState, options.rules, influence);
  else if (day === SWISS_PHASE3_DAY)
    raw = phase3(basho, pool, facedSet, day, options.rivalriesState, options.rules);
  else if (day >= SWISS_KOREYORI_START_DAY)
    raw = phaseContenders(basho, pool, facedSet, day, options.rivalriesState, options.rules);
  else raw = phase2(basho, pool, facedSet, day, options.rivalriesState, options.rules, influence);

  // Apply drama budget post-processing to maximize narrative value
  const rikishiMap = toIdMap(rikishi);
  const optimizedPairings = applyDramaBudget(
    raw,
    rikishiMap,
    day,
    basho.standings,
    facedSet,
    options.rivalriesState
  );

  return sortChronologically(optimizedPairings, pool);
}
