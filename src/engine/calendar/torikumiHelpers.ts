/**
 * Torikumi leaf helpers.
 *
 * Extracted from calendar/schedule.ts in the Wave 6 monolith split — pure
 * pairing/ordering/fill helpers with no calls back into the scheduling
 * orchestration. Dependency direction is strictly schedule orchestration →
 * these helpers; the shared DivisionCallupPlan type lives in the types
 * layer (types/calendar.ts), so no back-reference exists at all.
 */

import type { DivisionCallupPlan } from "@/engine/types/calendar";

import type { BashoState, MatchSchedule } from "@/engine/types/basho";
import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import { type MatchPairing } from "@/engine/matchmaking/index";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  activeDivisionRoster,
  getTotalBashodays,
  needsScheduleForDay,
} from "@/engine/calendar/scheduleHelpers";
import {
  MAEZUMO_MINT_CAP,
  MAEZUMO_CALLUP_STAT,
  EIGHTH_BOUT_DAY,
  LOWER_DIVISION_BOUT_COUNT,
  CALLUP_CASCADE_ORDER,
} from "@/constants/engine/matchmaking";
import { generateFullRikishi } from "@/engine/generation/CandidateBuilder";
import { SeededRNG } from "@/engine/core/rng";
import type { DramaContext, DramaLabel } from "@/engine/matchmaking/DramaMatchmaker";
import { toKeyedMap } from "@/engine/utils/index";
import { isEphemeralMaezumoEntrant } from "@/engine/basho/maezumoPrelims";
import { scorePairing } from "@/engine/matchmaking/MatchmakingPhases";
import { buildFacedSet, pairKey } from "@/engine/matchmaking/swissShared";

/**
 * Extracts drama context from MatchPairing reasons array.
 * Looks for drama_* prefixes and converts to DramaContext.
 *
 * @param {MatchPairing} pairing - The MatchPairing to extract drama context from
 * @returns {DramaContext | undefined} DramaContext if a drama reason is found, otherwise undefined
 */
export function extractDramaContext(pairing: MatchPairing): DramaContext | undefined {
  const dramaReason = pairing.reasons.find((r) => r.startsWith("drama_"));
  if (!dramaReason) return undefined;

  const label = dramaReason.replace("drama_", "") as DramaLabel;

  // Map drama labels to scores
  const scoreMap: Partial<Record<DramaLabel, number>> = {
    make_or_break: 100,
    yusho_decider: 85,
    kadoban_survival: 90,
    kinboshi_hunt: 50,
    senshuraku_finale: 70,
  };

  return {
    label,
    score: scoreMap[label] ?? 50,
    reason: dramaReason,
  };
}

/** Banzuke-order ascending — top of a division first (east before west). */
export function byTopRank(a: Rikishi, b: Rikishi): number {
  const byRank = (a.rankNumber ?? 99) - (b.rankNumber ?? 99);
  if (byRank !== 0) return byRank;
  if (a.side !== b.side) return a.side === "east" ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

/** Banzuke-order descending — bottom of a division first (west before east). */
export function byBottomRank(a: Rikishi, b: Rikishi): number {
  const byRank = (b.rankNumber ?? 0) - (a.rankNumber ?? 0);
  if (byRank !== 0) return byRank;
  if (a.side !== b.side) return a.side === "west" ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

/** Mint an ephemeral maezumo entrant (unranked preliminary filler). */
export function mintMaezumoEntrant(world: WorldState, basho: BashoState, index: number): Rikishi {
  const id = `maezumo-${basho.id}-${index}`;
  const rng = new SeededRNG(`${world.seed}::maezumo::${id}`);
  const entrant = generateFullRikishi({
    id,
    rng,
    currentYear: world.year,
    rank: "jonokuchi",
    division: "jonokuchi",
    side: index % 2 === 0 ? "east" : "west",
    rankNumber: 900 + index,
  });
  const stat = MAEZUMO_CALLUP_STAT;
  return {
    ...entrant,
    isMaezumo: true,
    isEphemeralMaezumo: true,
    // Real maezumo entrants are unattached (no stable yet) — a fake "maezumo"
    // heyaId produces dangling refs across requests/events/NPC posture. The
    // field is a required string, so "" is the unattached convention (the
    // `!r.heyaId` guards throughout the tick phases already skip it).
    heyaId: "",
    stats: {
      ...entrant.stats,
      power: stat,
      speed: stat,
      technique: stat,
      stamina: stat,
      mental: stat,
      balance: stat,
      aggression: stat,
      experience: 0,
      adaptability: stat,
    },
  };
}

/**
 * One pass over `basho.matches` yielding both per-day participant sets and
 * resolved-bout counts per rikishi. Replaces the old per-rikishi match
 * rescan — the hachiban-zumo scan asks the same question for every
 * lower-division candidate, so the index costs O(matches) once instead of
 * O(rikishi × matches) per day.
 */
export function matchDayIndex(
  basho: BashoState,
  day: number
): { busyToday: Set<string>; boutCounts: Map<string, number> } {
  const busyToday = new Set<string>();
  const boutCounts = new Map<string, number>();
  for (const m of basho.matches) {
    if (m.day === day) {
      busyToday.add(m.eastRikishiId);
      busyToday.add(m.westRikishiId);
    }
    if (m.result) {
      boutCounts.set(m.eastRikishiId, (boutCounts.get(m.eastRikishiId) ?? 0) + 1);
      boutCounts.set(m.westRikishiId, (boutCounts.get(m.westRikishiId) ?? 0) + 1);
    }
  }
  return { busyToday, boutCounts };
}

/** Ordinary bout allotment for a division — 15 for sekitori, 7 below. */
export function regularBoutCap(division: Division): number {
  return getTotalBashodays(division);
}

/**
 * Absolute bout allotment for a division. Lower-division rikishi can very
 * rarely be asked back for hachiban-zumo (an 8th bout); sekitori have no
 * such allowance because their card runs every day.
 */
export function maximumBoutCap(division: Division): number {
  const regular = regularBoutCap(division);
  return regular === LOWER_DIVISION_BOUT_COUNT ? regular + 1 : regular;
}

/**
 * Count bouts already committed on the torikumi sheet, whether resolved or
 * merely posted. Rolling torikumi posts one day ahead, so resolved-only
 * counts understate the allotment a rikishi has already consumed. The day
 * currently being built is excluded; maezumo evaluation bouts are inert in
 * the canonical applier and never consume a ranked rikishi's allotment.
 */
export function committedBoutCounts(
  world: WorldState,
  basho: BashoState,
  currentDay: number
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const m of basho.matches ?? []) {
    if (m.day === currentDay || m.isPlayoff || m.isMaezumoBout) continue;
    const east = world.rikishi.get(m.eastRikishiId);
    const west = world.rikishi.get(m.westRikishiId);
    if (
      east?.isMaezumo ||
      east?.isEphemeralMaezumo ||
      west?.isMaezumo ||
      west?.isEphemeralMaezumo
    ) {
      continue;
    }
    counts.set(m.eastRikishiId, (counts.get(m.eastRikishiId) ?? 0) + 1);
    counts.set(m.westRikishiId, (counts.get(m.westRikishiId) ?? 0) + 1);
  }
  return counts;
}

export function hasRegularBoutCapacity(r: Rikishi, boutCounts: Map<string, number>): boolean {
  return (boutCounts.get(r.id) ?? 0) < regularBoutCap(r.division);
}

export function hasMaximumBoutCapacity(r: Rikishi, boutCounts: Map<string, number>): boolean {
  return (boutCounts.get(r.id) ?? 0) < maximumBoutCap(r.division);
}

/** Pick the hachiban-zumo filler — a lower-division man finishing his 7th. */
export function pickEighthBoutMan(
  skip: Set<string>,
  boutCounts: Map<string, number>,
  rosterByDiv: Map<Division, Rikishi[]>
): Rikishi | undefined {
  const candidates: Rikishi[] = [];
  for (const div of ["makushita", "sandanme", "jonidan", "jonokuchi"] as const) {
    for (const r of rosterByDiv.get(div) ?? []) {
      if (r.injured || skip.has(r.id)) continue;
      // ≥6 completed: he completes his 7th on today's card, then fights the 8th.
      // Never ask a man who is already at the absolute 8-bout ceiling.
      const completed = boutCounts.get(r.id) ?? 0;
      if (completed >= LOWER_DIVISION_BOUT_COUNT - 1 && completed < LOWER_DIVISION_BOUT_COUNT + 1) {
        candidates.push(r);
      }
    }
  }
  candidates.sort(byBottomRank);
  return candidates[0];
}

/**
 * Lowest-ranked-by-`byTopRank` free rikishi in a division roster — a
 * single-pass minimum, same pick as filter().sort(byTopRank)[0].
 */
export function topFreeRikishi(
  roster: Rikishi[] | undefined,
  taken: ReadonlySet<string>,
  busyToday: ReadonlySet<string>
): Rikishi | undefined {
  let best: Rikishi | undefined;
  for (const r of roster ?? []) {
    if (r.injured || taken.has(r.id) || busyToday.has(r.id) || r.isMaezumo) continue;
    if (!best || byTopRank(r, best) < 0) best = r;
  }
  return best;
}

/**
 * Jonokuchi fill: reuse an available maezumo entrant, mint one under the cap,
 * or — on the last lower-division day — pull a man finishing his 7th for an
 * 8th bout.
 */
export function resolveJonokuchiFill(
  world: WorldState,
  basho: BashoState,
  day: number,
  taken: Set<string>,
  plan: DivisionCallupPlan,
  boutCounts: Map<string, number>,
  rosterByDiv: Map<Division, Rikishi[]>
): Rikishi | undefined {
  const existing: Rikishi[] = [];
  let liveMaezumo = 0;
  for (const r of world.rikishi.values()) {
    // Only minted fillers balance a card — enrolled shin-deshi fight their
    // own maezumo preliminary (maezumoPrelims.ts).
    if (!isEphemeralMaezumoEntrant(r) || r.isRetired) continue;
    liveMaezumo++;
    if (!r.injured && !r.isKyujo && !taken.has(r.id)) existing.push(r);
  }
  existing.sort((a, b) => (a.id < b.id ? -1 : 1));
  if (existing[0]) return existing[0];
  if (liveMaezumo + plan.maezumoToAdd.length < MAEZUMO_MINT_CAP) {
    const entrant = mintMaezumoEntrant(world, basho, liveMaezumo + plan.maezumoToAdd.length);
    plan.maezumoToAdd.push(entrant);
    return entrant;
  }
  if (day === EIGHTH_BOUT_DAY) return pickEighthBoutMan(taken, boutCounts, rosterByDiv);
  return undefined;
}

/**
 * Pairs rikishi left unpaired by the hard-rule sweeps across divisions.
 * Greedy scan over leftovers from every scheduled division: each rikishi
 * takes the first remaining partner who passes `scorePairing` under the
 * standard rules — stablemates and rematches are still never allowed.
 * Cross-division pairs tag the lower-division participant as the callup
 * for downstream stat accounting.
 */

/**
 * Adjacency rule for cross-division bouts: real torikumi only ever joins
 * ADJACENT divisions (makuuchi-juryo, juryo-makushita, …) — a jonidan
 * rikishi never meets a makuuchi rikishi no matter how the parity math
 * falls out. Same-division pairs (gap 0) are always adjacent.
 */
export function divisionsAdjacent(a: Division, b: Division): boolean {
  if (a === b) return true;
  const ia = CALLUP_CASCADE_ORDER.indexOf(a);
  const ib = CALLUP_CASCADE_ORDER.indexOf(b);
  if (ia < 0 || ib < 0) return false;
  return Math.abs(ia - ib) <= 1;
}

/**
 * First cross-division pair satisfying the absolute torikumi bars — no
 * stablemates, no siblings, no rematch within the basho — scanning
 * candidates in preference order (host division bottom-up, donor division
 * top-down). Real torikumi rotates the fill duty because yesterday's pair
 * is barred today; the faced set drives that rotation here, replacing the
 * retired deterministic pin of top-man-vs-bottom-man that re-paired the
 * same two rikishi every day of the basho.
 *
 * Returns the host-division rikishi and the callup, or null when no legal
 * combination exists (the odd man then sits — a documented edge already
 * handled by the caller).
 */
export function firstLegalCrossPair(
  basho: BashoState,
  hostCandidates: Rikishi[],
  donorCandidates: Rikishi[],
  day: number
): { host: Rikishi; callup: Rikishi } | null {
  const faced = buildFacedSet(basho);
  for (const host of hostCandidates) {
    for (const callup of donorCandidates) {
      // Adjacency is enforced by construction — callers pass donors drawn
      // only from the immediately adjacent division.
      const legal = scorePairing({ basho, a: host, b: callup, day, facedPairs: faced });
      if (legal) return { host, callup };
    }
  }
  return null;
}

export function pairCrossDivisionLeftovers(
  args: { world: WorldState; basho: BashoState; day: number; seed: string },
  divisions: Division[],
  plan: DivisionCallupPlan,
  scheduled: MatchSchedule[],
  builder: ReturnType<typeof createImpactBuilder>
): MatchSchedule[] {
  const busy = new Set(scheduled.flatMap((m) => [m.eastRikishiId, m.westRikishiId]));
  const boutCounts = committedBoutCounts(args.world, args.basho, args.day);
  const leftovers: Rikishi[] = [];
  for (const div of divisions) {
    // Only divisions that ran a card today can leave leftovers — sweeping an
    // off-day division's whole roster paired lower-division rikishi on every
    // even day, doubling their bout count past the 7-bout cadence.
    if (!needsScheduleForDay(div, args.day)) continue;
    for (const r of activeDivisionRoster(args.world, div)) {
      // A rikishi whose ordinary allotment is already committed is done for
      // the basho, not a leftover in need of a pairing. Explicit hachiban /
      // late callup fills are the only sanctioned path to a rare 8th bout.
      if (!hasRegularBoutCapacity(r, boutCounts)) continue;
      if (!busy.has(r.id) && !plan.excludeIds.get(div)?.has(r.id)) leftovers.push(r);
    }
  }
  if (leftovers.length < 2) return [];

  const bashoForDay: BashoState =
    args.basho.day === args.day
      ? args.basho
      : { ...args.basho, day: args.day, currentDay: args.day };
  const faced = buildFacedSet(bashoForDay);
  for (const m of scheduled) faced.add(pairKey(m.eastRikishiId, m.westRikishiId));

  const claimed = new Set<string>();
  const extras: MatchSchedule[] = [];
  for (let i = 0; i < leftovers.length; i++) {
    const a = leftovers[i];
    if (claimed.has(a.id)) continue;
    for (let j = i + 1; j < leftovers.length; j++) {
      const b = leftovers[j];
      if (claimed.has(b.id)) continue;
      // Real torikumi never joins non-adjacent divisions — sitting out
      // beats a jonidan-vs-makuuchi impossibility.
      if (!divisionsAdjacent(a.division, b.division)) continue;
      const p = scorePairing({
        basho: bashoForDay,
        a,
        b,
        day: args.day,
        facedPairs: faced,
      });
      if (!p) continue;
      claimed.add(a.id);
      claimed.add(b.id);
      faced.add(pairKey(a.id, b.id));
      extras.push({
        boutId: `b-${args.world.year}-${args.basho.bashoName}-d${args.day}-${p.eastId}-${p.westId}`,
        day: args.day,
        eastRikishiId: p.eastId,
        westRikishiId: p.westId,
        dramaticContext: extractDramaContext(p),
        ...(a.division !== b.division
          ? {
              crossDivisionCallupId:
                divisions.indexOf(a.division) < divisions.indexOf(b.division) ? a.id : b.id,
            }
          : {}),
      });
      break;
    }
  }
  if (extras.length > 0) builder.appendToWorldArray("basho.matches", extras);
  return extras;
}

/**
 * Repair pass for the `matchmaking_avoid` political favor: on day 1, no
 * rikishi from the requesting heya may be paired against a rikishi from their
 * hottest rival heya (per `rivalriesState.heyaRivalryPairs` heat).
 *
 * Deterministic swap repair: for each forbidden pairing, swap the rival-heya
 * rikishi with the same-side rikishi of the next pairing where the swap keeps
 * same-heya avoidance intact on both pairings.
 */
export function applyMatchmakingAvoid(
  pairings: MatchPairing[],
  pool: Rikishi[],
  requesterHeyaId: string,
  world: WorldState
): { pairings: MatchPairing[]; consumed: boolean } {
  const heyaOf = toKeyedMap(
    pool,
    (r) => r.id,
    (r) => r.heyaId
  );
  const requesterInPool = pool.some((r) => r.heyaId === requesterHeyaId);
  if (!requesterInPool) return { pairings, consumed: false };

  // Requester's hottest rival heya.
  const rivalPairs = world.narrative.rivalriesState?.heyaRivalryPairs;
  // ⚡ Bolt: Replaced chained array methods (.filter().sort().map()[0]) with a single-pass loop
  // to reduce memory allocations (GC pressure) and algorithmic complexity (O(N log N) -> O(N)).
  let rivalHeyaId: string | undefined;
  if (rivalPairs) {
    let maxHeat = -Infinity;
    for (const p of Object.values(rivalPairs)) {
      if (p.heyaAId === requesterHeyaId || p.heyaBId === requesterHeyaId) {
        if (p.heat > maxHeat) {
          maxHeat = p.heat;
          rivalHeyaId = p.heyaAId === requesterHeyaId ? p.heyaBId : p.heyaAId;
        }
      }
    }
  }
  // Favor is consumed once the requester's division is scheduled on day 1,
  // even if no rival pairing needed repair.
  if (!rivalHeyaId) return { pairings, consumed: true };

  const out = pairings.map((p) => ({ ...p }));
  const isForbidden = (p: MatchPairing): boolean => {
    const a = heyaOf.get(p.eastId);
    const b = heyaOf.get(p.westId);
    return (
      (a === requesterHeyaId && b === rivalHeyaId) || (a === rivalHeyaId && b === requesterHeyaId)
    );
  };
  // Empty string is "no stable assigned", not a real heya — match
  // MatchmakingPhases' truthiness bar or two unaffiliated rikishi get
  // barred as stablemates (E12).
  const sameHeya = (x: string | undefined, y: string | undefined) => !!x && !!y && x === y;

  for (let i = 0; i < out.length; i++) {
    if (!isForbidden(out[i])) continue;
    // Which side holds the rival rikishi?
    const rivalSide: "eastId" | "westId" =
      heyaOf.get(out[i].eastId) === rivalHeyaId ? "eastId" : "westId";
    // Find a swap partner on the same side in a later pairing.
    for (let j = i + 1; j < out.length; j++) {
      const cand = out[j][rivalSide];
      const candHeya = heyaOf.get(cand);
      if (candHeya === rivalHeyaId || candHeya === requesterHeyaId) continue;
      // Check both pairings stay same-heya-safe after the swap.
      const iOther = out[i][rivalSide === "eastId" ? "westId" : "eastId"];
      const jOther = out[j][rivalSide === "eastId" ? "westId" : "eastId"];
      if (sameHeya(heyaOf.get(cand), heyaOf.get(iOther))) continue;
      if (sameHeya(heyaOf.get(out[i][rivalSide]), heyaOf.get(jOther))) continue;
      const tmp = out[i][rivalSide];
      out[i] = { ...out[i], [rivalSide]: cand, reasons: [...out[i].reasons, "favor_avoid_rival"] };
      out[j] = { ...out[j], [rivalSide]: tmp };
      break;
    }
  }
  return { pairings: out, consumed: true };
}
