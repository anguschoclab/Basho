/**
 * presenters/format.ts — presentation formatting, labels, bands, and links.
 *
 * INTENTIONAL MODULE (Wave 7): pure presentational derivation — turning
 * domain values into display strings, bands, star ratings, localized labels,
 * chart shapes, and entity-link segments. Presenter modules may use engine
 * machinery internally (BardEngine template resolution); UI consumes this
 * module, never the machinery.
 */

import { SeededRNG } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";
import { getKimarite } from "@/engine/bout/kimarite/kimariteRegistry";
import type { Rikishi } from "@/engine/types/rikishi";
import { projectRikishi, type UIRikishi } from "@/presenters/rikishi/index";
import type { WorldState } from "@/engine/types/world";
import type { EraTone } from "@/engine/history/EraDriftService";

// ── Descriptor bands (value → display band) ─────────────────────────────────

export {
  toFatigueBand,
  toScandalBand,
  toPotentialBand,
  toRivalryHeatBand,
  toStatBand,
} from "@/engine/narrative/descriptorBands";
import { canonicalMomentum } from "@/engine/utils/momentum";
import {
  MOMENTUM_RADAR_TIER5_MIN,
  MOMENTUM_RADAR_TIER4_MIN,
  MOMENTUM_RADAR_TIER3_MIN,
  MOMENTUM_RADAR_TIER2_MIN,
} from "@/constants/ui/presenters";

// ── Ability/potential star + band presentation ──────────────────────────────

export { abilityToStars, paPotentialBand } from "@/engine/development/caPa";
export { paStarBand, caStars } from "@/engine/recruitment/perceivedAbility";

// ── Labels ──────────────────────────────────────────────────────────────────

export { INJURY_TYPE_LABELS, BODY_AREA_LABELS } from "@/engine/health/BodyDefinitions";
export { getCombatArchetypeDescription } from "@/engine/bout/archetype";

// ── Date/rank formatting ────────────────────────────────────────────────────

export { formatRankPosition, toRankPosition } from "@/engine/banzuke/banzukeHelpers";
export { formatSaveDate, primitiveText } from "@/engine/utils/formatters";
export { formatCivilDate } from "@/engine/calendar/civilDate";

// ── Registry labels (localized display names) ───────────────────────────────

/** Resolve a localized label for a given registry domain and ID. */
export function resolveRegistryLabel(domain: string, id: string, useJa: boolean = false): string {
  const entry = BardEngine.getRegistryEntry(domain, id);
  if (!entry) return id;
  return useJa ? (entry.labelJa ?? entry.label) : entry.label;
}

/** Resolve a Japanese localized label for a given registry domain and ID. */
export function resolveRegistryLabelJa(domain: string, id: string): string {
  return resolveRegistryLabel(domain, id, true);
}

// ── Entity links ([[rikishi:id:label]] inline markup) ───────────────────────

export type ResolvedSegment =
  | { type: "text"; content: string }
  | { type: "link"; entityType: string; entityId: string; label: string };

const ENTITY_LINK_REGEX = /\[\[(rikishi|stable|oyakata):([a-zA-Z0-9_-]+):([^\]]+)\]\]/g;

export function parseEntityLinks(text: string): ResolvedSegment[] {
  const segments: ResolvedSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  ENTITY_LINK_REGEX.lastIndex = 0;

  while ((match = ENTITY_LINK_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    segments.push({
      type: "link",
      entityType: match[1],
      entityId: match[2],
      label: match[3],
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", content: text.slice(lastIndex) });
  }

  if (segments.length === 0) {
    segments.push({ type: "text", content: text });
  }

  return segments;
}

// ── Chart shaping ───────────────────────────────────────────────────────────

/**
 * FM v2.0: Formats Rikishi attribute data for Radar Charts (C5 compliant).
 * Maps 0-100 internal truths into 5 banded tiers (1-5) for visual shape only.
 */
export function formatRadarData(rikishi: Rikishi) {
  const mapValue = (val: number) => {
    if (val >= 85) return 5;
    if (val >= 65) return 4;
    if (val >= 45) return 3;
    if (val >= 25) return 2;
    return 1;
  };

  // Spirit reads the canonical [-5,+5] momentum integrator, not the 0-100
  // stat ladder: missing input canonicalizes to neutral 0 (tier 3 — the same
  // visible tier the legacy default 50 produced) and out-of-band input
  // saturates inside the band rather than exploding off-scale.
  const mapMomentumTier = (val: number | undefined) => {
    const m = canonicalMomentum(val);
    if (m >= MOMENTUM_RADAR_TIER5_MIN) return 5;
    if (m >= MOMENTUM_RADAR_TIER4_MIN) return 4;
    if (m >= MOMENTUM_RADAR_TIER3_MIN) return 3;
    if (m >= MOMENTUM_RADAR_TIER2_MIN) return 2;
    return 1;
  };

  const rng = new SeededRNG(rikishi.id + "_radar");
  return [
    {
      subject: BardEngine.resolve(rng, "ui.labels.stats.power").text,
      A: mapValue(rikishi.stats?.power ?? 50),
      fullMark: 5,
    },
    {
      subject: BardEngine.resolve(rng, "ui.labels.stats.speed").text,
      A: mapValue(rikishi.stats?.speed ?? 50),
      fullMark: 5,
    },
    {
      subject: BardEngine.resolve(rng, "ui.labels.stats.technique").text,
      A: mapValue(rikishi.stats?.technique ?? 50),
      fullMark: 5,
    },
    {
      subject: BardEngine.resolve(rng, "ui.labels.stats.spirit").text,
      A: mapMomentumTier(rikishi.momentum),
      fullMark: 5,
    },
    {
      subject: BardEngine.resolve(rng, "ui.labels.stats.ring_sense").text,
      A: mapValue(rikishi.condition ?? 50),
      fullMark: 5,
    },
  ];
}

/**
 * Maps an EraTone to the tactical family it favours.
 */
const TONE_TO_FAMILY: Record<EraTone, "push" | "belt" | "speed" | "trick"> = {
  explosive: "push",
  classic: "belt",
  technical: "speed",
  defensive: "trick",
};

/**
 * Maps a tactical family to the chart band it contributes to.
 */
const FAMILY_TO_BAND: Record<string, "oshi" | "yotsu" | "hybrid"> = {
  push: "oshi",
  belt: "yotsu",
  speed: "hybrid",
  trick: "hybrid",
};

export interface MetaTrendPoint {
  basho: string;
  tone: EraTone;
  oshi: number;
  yotsu: number;
  hybrid: number;
  topDrift: Array<{ id: string; value: number }>;
}

/**
 * FM v2.0: Formats Meta-State history for Streamgraph (Stacked Area Chart).
 *
 * Reads the REAL era tone and per-kimarite drift from `world.meta` plus the
 * REAL technique-usage counts from `world.history.globalKimariteStats`.
 */
export function formatMetaTrends(world: WorldState): MetaTrendPoint[] {
  if (!world.history.ledger || world.history.ledger.length === 0) return [];

  const tone: EraTone = (world.meta?.tone) ?? "classic";
  const drift = world.meta?.drift ?? {};
  const stats = world.history.globalKimariteStats ?? {};

  const bandTotals: Record<"oshi" | "yotsu" | "hybrid", number> = {
    oshi: 0,
    yotsu: 0,
    hybrid: 0,
  };
  for (const id of Object.keys(stats)) {
    const def = getKimarite(id);
    const family = def?.tacticalFamily;
    const band = family ? FAMILY_TO_BAND[family] : "hybrid";
    bandTotals[band] += stats[id];
  }

  const totalMoves = bandTotals.oshi + bandTotals.yotsu + bandTotals.hybrid;

  let oshi: number;
  let yotsu: number;
  let hybrid: number;
  if (totalMoves > 0) {
    oshi = Math.round((bandTotals.oshi / totalMoves) * 100);
    yotsu = Math.round((bandTotals.yotsu / totalMoves) * 100);
    hybrid = Math.max(0, 100 - oshi - yotsu);
  } else {
    const dominant = TONE_TO_FAMILY[tone] ?? "belt";
    const dominantBand = FAMILY_TO_BAND[dominant];
    oshi = dominantBand === "oshi" ? 50 : 25;
    yotsu = dominantBand === "yotsu" ? 50 : 25;
    hybrid = Math.max(0, 100 - oshi - yotsu);
  }

  const topDrift = Object.keys(drift)
    .sort((a, b) => drift[b] - drift[a])
    .slice(0, 5)
    .map((id) => ({ id, value: drift[id] }));

  return world.history.ledger.slice(-6).map((h) => ({
    basho: `${h.bashoName.charAt(0).toUpperCase()}${h.year % 100}`,
    tone,
    oshi,
    yotsu,
    hybrid,
    topDrift,
  }));
}

/**
 * Transforms a raw engine Rikishi into a UI-ready projection.
 * Guaranteed to strip hidden numerical stats.
 */
export function enrichRikishiForUI(rikishi: Rikishi): UIRikishi {
  return projectRikishi(rikishi, {
    year: new Date().getFullYear(),
    heyas: new Map(),
    rikishi: new Map(),
  } as Parameters<typeof projectRikishi>[1]);
}
