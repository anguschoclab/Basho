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

// ── Emergent gates (WARN-level) ─────────────────────────────────────────────
// Bands anchored to the real-world makuuchi frequency table (sumodb ≈56,600
// bouts, 1958–2026 — cited in kimariteTargets.ts) and normalized the same way
// the measurement normalizes. These WARN in the diagnostic report; they are
// deliberately NOT hard failures — Phase 4 tuning first has to establish
// what the ecosystem can actually achieve. Width rationale: individual
// techniques get ±40-50% relative tolerance (sampling noise), family rollups
// ±25% (aggregates are stabler); the measured inversion (yorikiri 13.5% vs
// ~28%, hatakikomi 15.6% vs ~7%) is far outside every band.

export interface EmergentReadings {
  /** Sekitori (makuuchi+juryo) per-technique shares of winning moves. */
  sekitoriKimariteShares?: Record<string, number>;
  /** Sekitori style-family shares (belt/push/trick/speed). */
  sekitoriStyleShares?: Record<string, number>;
  /** Largest single archetype share of the active roster. */
  archetypeMaxShare?: number;
  /** Share of yusho won by yokozuna-ranked rikishi. */
  yokozunaYushoShare?: number;
  /** Whether any yokozuna sat on the banzuke in the window. */
  yokozunaPresent?: boolean;
  medianJuryoDebutAge?: number;
  medianMakuuchiDebutAge?: number;
}

interface Band {
  lo: number;
  hi: number;
  label: string;
  anchor: string;
}

const TECHNIQUE_BANDS: Record<string, Band> = {
  // Normalized real-world share ≈ 28.4% — flagged inversion floor 17%.
  yorikiri: { lo: 0.17, hi: 0.4, label: "yorikiri sekitori share", anchor: "real ≈28%" },
  // Normalized ≈ 6.7% — the inversion measurement was 15.6%.
  hatakikomi: { lo: 0.03, hi: 0.11, label: "hatakikomi sekitori share", anchor: "real ≈7%" },
};

const FAMILY_BANDS: Record<string, Band> = {
  belt: { lo: 0.37, hi: 0.61, label: "belt (yotsu) family share", anchor: "real ≈49%" },
  push: { lo: 0.19, hi: 0.32, label: "push (oshi) family share", anchor: "real ≈25%" },
  trick: { lo: 0.17, hi: 0.28, label: "trick family share", anchor: "real ≈22.5%" },
};

/** No real population is mono-culture — the archetype spread is the sport. */
const ARCHETYPE_MAX_SHARE_BAND = 0.5;
/** Yokozuna who never win are broken; one winning literally everything
 *  suppresses era narrative. Wide by design — presence itself is the gate. */
const YOKOZUNA_YSHO_BAND: Band = { lo: 0.15, hi: 0.85, label: "yokozuna yusho share", anchor: "era-dependent" };
/** Real sekitori typically reach juryo around 20-22, makuuchi 21-24. */
const JURYO_DEBUT_BAND: Band = { lo: 19, hi: 22.5, label: "median juryo debut age", anchor: "real ≈21" };
const MAKUUCHI_DEBUT_BAND: Band = { lo: 20, hi: 24, label: "median makuuchi debut age", anchor: "real ≈22-23" };

function checkBand(value: number, band: Band): string | null {
  if (value >= band.lo && value <= band.hi) return null;
  // Share bands are fractions (<2); age bands are years. Render accordingly.
  const isShare = band.hi < 2;
  const fmt = (n: number) => (isShare ? `${(n * 100).toFixed(1)}%` : n.toFixed(1));
  return `${band.label} out of band: ${fmt(value)} (band ${fmt(band.lo)}–${fmt(band.hi)}, ${band.anchor})`;
}

/**
 * Evaluate emergent readings against the WARN bands. Returns human-readable
 * warning strings — empty when everything read is in band. Missing readings
 * are skipped silently: sparse diagnostics must never crash the gate.
 */
export function evaluateEmergentBands(readings: EmergentReadings): string[] {
  const warnings: string[] = [];
  const push = (w: string | null) => {
    if (w) warnings.push(w);
  };

  for (const [technique, band] of Object.entries(TECHNIQUE_BANDS)) {
    const share = readings.sekitoriKimariteShares?.[technique];
    if (share !== undefined) push(checkBand(share, band));
  }
  for (const [family, band] of Object.entries(FAMILY_BANDS)) {
    const share = readings.sekitoriStyleShares?.[family];
    if (share !== undefined) push(checkBand(share, band));
  }
  if (readings.archetypeMaxShare !== undefined && readings.archetypeMaxShare > ARCHETYPE_MAX_SHARE_BAND) {
    warnings.push(
      `archetype mono-culture: largest archetype share ${(readings.archetypeMaxShare * 100).toFixed(1)}% exceeds ${ARCHETYPE_MAX_SHARE_BAND * 100}%`
    );
  }
  if (readings.yokozunaPresent && readings.yokozunaYushoShare !== undefined) {
    push(checkBand(readings.yokozunaYushoShare, YOKOZUNA_YSHO_BAND));
  }
  if (readings.medianJuryoDebutAge !== undefined && readings.medianJuryoDebutAge > 0) {
    push(checkBand(readings.medianJuryoDebutAge, JURYO_DEBUT_BAND));
  }
  if (readings.medianMakuuchiDebutAge !== undefined && readings.medianMakuuchiDebutAge > 0) {
    push(checkBand(readings.medianMakuuchiDebutAge, MAKUUCHI_DEBUT_BAND));
  }
  return warnings;
}
