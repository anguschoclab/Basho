/**
 * emergentMetrics.ts — pure derivations for emergent-realism measurement.
 *
 * The isolated bout-physics harness (measure-kimarite-distribution) runs a
 * synthetic pool and hits real-world frequency targets — but the game is the
 * EVOLVED population, not the test harness. These derivations measure what
 * real simulated worlds actually produce: division-segmented technique
 * distributions, style (yotsu/oshi axis) shares, archetype ecology, yokozuna
 * dominance, promotion velocity, career lengths.
 *
 * Everything here is a pure function — the diagnostic script accumulates
 * observations and calls these; unit tests pin the math over crafted inputs
 * (tests/unit/scripts/emergentMetrics.test.ts).
 */

import { KIMARITE_REGISTRY } from "@/engine/bout/kimarite/kimariteRegistry";
import type { Division } from "@/engine/types/banzuke";

export type KimariteCounts = Record<string, number>;
export type KimariteByDivision = Partial<Record<Division, KimariteCounts>>;

/** technique id → tactical family, resolved once from the registry. */
const FAMILY_BY_TECHNIQUE: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const k of KIMARITE_REGISTRY) {
    if (k.tacticalFamily) map[k.id] = k.tacticalFamily;
  }
  return map;
})();

/**
 * Per-division nonnegative diff between two all-time captures. Divisions are
 * frozen within a basho and counters never reset, so a year-over-year diff
 * is exactly the period's bout population per division. Regressing counters
 * (defensive against hand-edited saves) clamp to zero rather than emitting
 * negative bout counts.
 */
export function diffKimariteByDivision(
  prev: KimariteByDivision | undefined,
  curr: KimariteByDivision | undefined
): KimariteByDivision {
  const out: KimariteByDivision = {};
  if (!curr) return out;
  for (const [division, counts] of Object.entries(curr)) {
    const prior = prev?.[division as Division] ?? {};
    const bucket: KimariteCounts = {};
    for (const [kimarite, count] of Object.entries(counts)) {
      const delta = count - (prior[kimarite] ?? 0);
      if (delta > 0) bucket[kimarite] = delta;
    }
    if (Object.keys(bucket).length > 0) {
      out[division as Division] = bucket;
    }
  }
  return out;
}

/** Normalize a technique-count bucket to shares. Empty input → empty output. */
export function kimariteShares(counts: KimariteCounts): Record<string, number> {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total <= 0) return {};
  const shares: Record<string, number> = {};
  for (const [kimarite, count] of Object.entries(counts)) {
    shares[kimarite] = count / total;
  }
  return shares;
}

/**
 * Sekitori (makuuchi + juryo) style shares, rolled up by the registry's own
 * tacticalFamily taxonomy: belt ≈ yotsu-zumo, push ≈ oshi/tsuki-zumo, speed
 * and trick the evasion/pull-down axis. Unknown techniques (future registry
 * additions mid-development) bucket as their own key rather than crashing.
 */
export function sekitoriStyleShares(byDivision: KimariteByDivision): Record<string, number> {
  const merged: KimariteCounts = {};
  for (const division of ["makuuchi", "juryo"] as const) {
    for (const [kimarite, count] of Object.entries(byDivision[division] ?? {})) {
      merged[kimarite] = (merged[kimarite] ?? 0) + count;
    }
  }
  const byFamily: Record<string, number> = {};
  for (const [kimarite, count] of Object.entries(merged)) {
    const family = FAMILY_BY_TECHNIQUE[kimarite] ?? "unknown";
    byFamily[family] = (byFamily[family] ?? 0) + count;
  }
  const total = Object.values(byFamily).reduce((a, b) => a + b, 0);
  if (total <= 0) return {};
  const shares: Record<string, number> = {};
  for (const [family, count] of Object.entries(byFamily)) {
    shares[family] = count / total;
  }
  return shares;
}

export interface ArchetypeHistogram {
  counts: Record<string, number>;
  shares: Record<string, number>;
  total: number;
}

/**
 * Combat-archetype ecology of a roster slice (pass actives, or a division
 * slice). Entities without a combat profile count under "unknown" — the
 * histogram must never drop population silently.
 */
export function archetypeHistogram(
  rikishi: Iterable<{ combatProfile?: { archetype?: string } | null }>
): ArchetypeHistogram {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const r of rikishi) {
    const archetype = r.combatProfile?.archetype ?? "unknown";
    counts[archetype] = (counts[archetype] ?? 0) + 1;
    total += 1;
  }
  const shares: Record<string, number> = {};
  if (total > 0) {
    for (const [archetype, count] of Object.entries(counts)) {
      shares[archetype] = count / total;
    }
  }
  return { counts, shares, total };
}

export interface YokozunaDominance {
  /** Share of observed basho whose yusho winner was yokozuna-ranked. */
  yushoShare: number;
  bashoCount: number;
  /** Yokozuna bout win-rate over the observed window (0 when no bouts). */
  winRate: number;
}

/**
 * Yokozuna dominance: how much of the sport's apex the greats actually own.
 * Real-world anchor: a healthy era sees yokozuna take a large minority-to-
 * majority of yusho when present; a yokozuna winning nothing for years or a
 * vacant rank dominating the sheet are both unhealthy shapes.
 */
export function yokozunaDominance(
  yushoObservations: Array<{ winnerWasYokozuna: boolean }>,
  boutRecord: { wins: number; losses: number }
): YokozunaDominance {
  const bashoCount = yushoObservations.length;
  const yushoShare =
    bashoCount > 0 ? yushoObservations.filter((o) => o.winnerWasYokozuna).length / bashoCount : 0;
  const bouts = boutRecord.wins + boutRecord.losses;
  const winRate = bouts > 0 ? boutRecord.wins / bouts : 0;
  return { yushoShare, bashoCount, winRate };
}

export interface PromotionVelocity {
  /** Age at first observed juryo appearance, per rikishi who debuted into it
   *  during the observation window. */
  juryoDebutAges: number[];
  makuuchiDebutAges: number[];
  medianJuryoDebutAge: number;
  medianMakuuchiDebutAge: number;
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Promotion velocity from yearly (id, division, age) observations. A rikishi
 * first observed in a LOWER division who later appears in juryo/makuuchi
 * records a debut at the age of that later observation. Rikishi present in
 * the target division at their FIRST observation are excluded — membership
 * predating the window is not a debut.
 */
export function promotionVelocityStats(
  observations: Array<{ year: number; id: string; division: string; age: number }>
): PromotionVelocity {
  const ordered = [...observations].sort((a, b) => a.year - b.year);
  const firstDivision = new Map<string, string>();
  const juryoDebutAges: number[] = [];
  const makuuchiDebutAges: number[] = [];
  const juryoRecorded = new Set<string>();
  const makuuchiRecorded = new Set<string>();

  for (const obs of ordered) {
    if (!firstDivision.has(obs.id)) {
      firstDivision.set(obs.id, obs.division);
      continue; // baseline observation — never a debut
    }
    const initial = firstDivision.get(obs.id);
    if (obs.division === "juryo" && initial !== "juryo" && initial !== "makuuchi" && !juryoRecorded.has(obs.id)) {
      juryoDebutAges.push(obs.age);
      juryoRecorded.add(obs.id);
    }
    if (obs.division === "makuuchi" && initial !== "makuuchi" && !makuuchiRecorded.has(obs.id)) {
      makuuchiDebutAges.push(obs.age);
      makuuchiRecorded.add(obs.id);
      // Reaching makuuchi implies juryo transit; if the jump skipped a
      // juryo observation entirely (fast riser observed annually), still
      // count the juryo debut at the makuuchi age rather than dropping it.
      if (!juryoRecorded.has(obs.id) && initial !== "juryo") {
        juryoDebutAges.push(obs.age);
        juryoRecorded.add(obs.id);
      }
    }
  }
  return {
    juryoDebutAges,
    makuuchiDebutAges,
    medianJuryoDebutAge: median(juryoDebutAges),
    medianMakuuchiDebutAge: median(makuuchiDebutAges),
  };
}

export interface CareerLengthBuckets {
  under5: number;
  fiveTo10: number;
  tenTo15: number;
  over15: number;
}

/** Career-length distribution in years — real careers skew short at the
 *  bottom (early attrition) with a long sekitori tail; a distribution
 *  collapsing entirely into one bucket signals a broken lifecycle. */
export function careerLengthBuckets(
  retirees: Array<{ debutYear?: number; retirementYear?: number }>
): CareerLengthBuckets {
  const buckets: CareerLengthBuckets = { under5: 0, fiveTo10: 0, tenTo15: 0, over15: 0 };
  for (const r of retirees) {
    if (r.debutYear === undefined || r.retirementYear === undefined) continue;
    const length = r.retirementYear - r.debutYear;
    if (length < 5) buckets.under5 += 1;
    else if (length < 10) buckets.fiveTo10 += 1;
    else if (length < 15) buckets.tenTo15 += 1;
    else buckets.over15 += 1;
  }
  return buckets;
}
