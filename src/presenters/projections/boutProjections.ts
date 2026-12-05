/**
 * boutProjections.ts
 *
 * Projections for bout preview, recruitment, and H2H data.
 * Extracted from uiDigest.ts to eliminate monolithic structure.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rank } from "@/engine/types/banzuke";
import type { TalentCandidate, TalentPoolType } from "@/engine/types/talent";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { BoutPreviewUI } from "@/presenters/projections/boutPreviewUI";
import type { UIRikishi } from "@/presenters/rikishi/index";
import { getH2HReport } from "@/engine/bout/h2h";
import { RivalryService } from "@/engine/narrative/RivalryService";
import { projectRikishi } from "@/presenters/rikishi/index";
import * as talentpool from "@/engine/generation/TalentPoolService";
import { getOrCreateScouted, getScoutingLevel } from "@/engine/recruitment/scoutingStore";
import { getScoutedAttributes } from "@/engine/recruitment/ScoutingService";
import { EntityCollection } from "@/engine/core/EntityCollection";
import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import {
  perceivedTalentSeed,
  perceivedCandidatePotentialStats,
  scoutNoiseSpreadForHeya,
} from "@/engine/recruitment/perceivedTalent";
import { perceivedCA, perceivedPA } from "@/engine/recruitment/perceivedAbility";
import { abilityToStars, paPotentialBand } from "@/engine/development/caPa";
import type { AvatarRenderData } from "@/engine/types/avatar";
import type { ConfidenceLevel } from "@/constants/engine/recruitment";
import {
  resolveAvatar,
  rikishiStageInput,
  candidateStageInput,
} from "@/engine/generation/avatarGenerator";

/**
 * Build a BoutPreviewUI for the NHK-style pre-bout overlay.
 * Returns null if the bout or its participants cannot be found.
 */
export function buildBoutPreviewUI(boutId: string, world: WorldState): BoutPreviewUI | null {
  const match = world.competition.basho?.matches.find((m) => m.boutId === boutId);
  if (!match) return null;

  const east = world.rikishi.get(match.eastRikishiId);
  const west = world.rikishi.get(match.westRikishiId);
  if (!east || !west) return null;

  const rivalriesState = RivalryService.ensureRivalriesState(world);
  const key = RivalryService.makeRivalryKey(east.id, west.id);
  const rivalryHeat = rivalriesState.pairs[key]?.heat ?? 0;

  return {
    boutId,
    day: match.day ?? world.competition.basho?.day ?? 1,
    eastRikishi: projectRikishi(east, world),
    westRikishi: projectRikishi(west, world),
    h2hReport: getH2HReport(east, west),
    rivalryHeat,
  };
}

/** Extended talent candidate with scouting information */
export interface CandidateDigestEntry extends TalentCandidate {
  scoutLevel: number;
  scoutInfo: { label: string; color: string; narrative: string };
  scoutedProgress?: number;
  scoutingInvestment?: string;
  /**
   * Whether the candidate's scouting view is still biased by initial misvaluation.
   * When true, displayed stats may be inaccurate by ±20 points.
   */
  hasBias?: boolean;
  /**
   * Strength of remaining scouting bias (0.0 = no bias, 1.0 = full bias).
   * Decays as scouting observations accumulate.
   */
  biasStrength?: number;
  /** Resolved avatar for the prospect portrait. */
  avatar?: AvatarRenderData;
  /** UI-enriched properties for recruitment display */
  poolType: TalentPoolType;
  age?: number;
  ageDescriptor?: string;
  height?: number;
  heightDescriptor?: string;
  weight?: number;
  weightDescriptor?: string;
  /** Fogged aggregate talent estimate (0–100) for the observing heya —
   *  the ONLY talent signal the UI may show; the true seed never leaves
   *  the engine. */
  perceivedSeed: number;
  /** Fogged per-stat potential estimates — same noise model, per stat. */
  perceivedPotentialStats?: Partial<RikishiStats>;
}

/** Recruitment digest returned by projectRecruitmentUIDigest */
export interface RecruitmentUIDigest {
  candidates: CandidateDigestEntry[];
}

export function getScoutInfo(level: number): { label: string; color: string; narrative: string } {
  if (level >= 90) {
    return { label: "Exhaustive", color: "text-success", narrative: "Fully scouted." };
  }
  if (level >= 70) {
    return { label: "Professional", color: "text-primary", narrative: "Deep scouting report." };
  }
  if (level >= 45) {
    return {
      label: "Detailed",
      color: "text-gold",
      narrative: "Solid amount of observations.",
    };
  }
  if (level >= 20) {
    return {
      label: "Observation",
      color: "text-warning",
      narrative: "A few basic matches observed.",
    };
  }
  return { label: "Snapshot", color: "text-muted-foreground", narrative: "Initial estimate only." };
}

/**
 * Project recruitment data for ScoutingPage.
 */
export function projectRecruitmentUIDigest(
  world: WorldState,
  poolType: "high_school" | "university" | "foreign"
): RecruitmentUIDigest {
  // Hoist the candidate-independent scouting term — every digest entry sees
  // the candidate slate through the player's single fog lens.
  const observer = world.playerHeyaId;
  const noiseSpread = observer ? scoutNoiseSpreadForHeya(world, observer) : undefined;
  const candidates = talentpool.listVisibleCandidates(world, poolType).map((c) => {
    const scoutLevel = talentpool.getCandidateScoutingLevel(world, c.candidateId);
    const scoutedView = talentpool.getScoutedCandidateView(world, c.candidateId);
    return {
      ...c,
      avatar: resolveAvatar({
        id: c.personId,
        stored: c.avatarConfig,
        nationality: c.nationality,
        ...candidateStageInput(c, world.year),
      }),
      scoutLevel,
      scoutInfo: getScoutInfo(scoutLevel),
      hasBias: scoutedView?.hasBias,
      biasStrength: scoutedView?.biasStrength,
      perceivedSeed: observer ? perceivedTalentSeed(world, observer, c, noiseSpread) : 50,
      perceivedPotentialStats: observer
        ? (perceivedCandidatePotentialStats(
            world,
            observer,
            c,
            ["power", "technique"],
            noiseSpread
          ) as Partial<RikishiStats> | undefined)
        : undefined,
    };
  });
  return { candidates };
}

/**
 * Project opponent scouting list for ScoutingPage.
 */
export interface ScoutedAttr {
  value: string;
  confidence: ConfidenceLevel;
  narrative: string;
}
/** Attribute keys rendered as narrative chips on opponent scouting cards.
 *  (getScoutedAttributes may also carry a nested `potential` block — the
 *  cards never read it, so the projection only contracts the six flat keys.) */
type ScoutedAttrKey = "power" | "speed" | "balance" | "technique" | "aggression" | "experience";
export function projectOpponentScoutingUIDigest(
  world: WorldState,
  playerHeyaId: string | null,
  filterDivision: string
) {
  const list: Array<
    UIRikishi & {
      scoutLevel: number;
      scoutInfo: { label: string; color: string; narrative: string };
      scoutedProgress: number;
      scoutingInvestment: string;
      scoutedAttrs: Record<ScoutedAttrKey, ScoutedAttr>;
      heyaName: string;
      /** Perceived 0–200 ratings through the player's fog lens. */
      perceivedCa: number;
      caStarRating: number;
      paBand: string;
    }
  > = [];
  const seed = world.seed || "default";

  for (const r of EntityCollection.getActiveRikishi(world)) {
    if (r.heyaId === playerHeyaId) continue;
    if (filterDivision && r.division !== filterDivision) continue;

    const scouted = getOrCreateScouted(world, r.id);
    const scoutLevel = getScoutingLevel(world, r.id);
    const attrs = getScoutedAttributes(scouted, seed);
    const heya = world.heyas.get(r.heyaId);
    const ca = playerHeyaId ? perceivedCA(world, playerHeyaId, r) : 100;

    list.push({
      ...projectRikishi(r, world),
      scoutLevel,
      scoutInfo: getScoutInfo(scoutLevel),
      scoutedProgress: scouted.scoutingLevel ?? 0,
      scoutingInvestment: scouted.scoutingInvestment,
      scoutedAttrs: attrs,
      heyaName: heya?.name ?? "Unknown Stable",
      perceivedCa: ca,
      caStarRating: abilityToStars(ca),
      paBand: playerHeyaId ? paPotentialBand(perceivedPA(world, playerHeyaId, r)) : "average",
    });
  }

  list.sort((a, b) => {
    const ta = (RANK_HIERARCHY as Record<string, { tier: number }>)[a.rank as Rank]?.tier ?? 99;
    const tb = (RANK_HIERARCHY as Record<string, { tier: number }>)[b.rank as Rank]?.tier ?? 99;
    if (ta !== tb) return ta - tb;
    return (a.rankNumber ?? 0) - (b.rankNumber ?? 0);
  });

  // No warmScoutingForRikishiList here — this is a render path, and
  // persisting scouting entries from a projection mutates the main-thread
  // world copy, diverging it from the worker-authoritative state (WS4-04).
  return { opponents: list.slice(0, 40) };
}

/** H2H matchup data between two rikishi */
export interface H2HMatchupData {
  rikishiAId: string;
  rikishiAName: string;
  rikishiBId: string;
  rikishiBName: string;
  aWins: number;
  bWins: number;
  lastKimarite?: string;
  lastWinner?: string;
  avatarA?: AvatarRenderData;
  avatarB?: AvatarRenderData;
}

/**
 * Build matchup data for H2H.
 */
function buildMatchupData(
  rAId: string,
  rA: Rikishi,
  rBId: string,
  rB: Rikishi,
  record: {
    wins: number;
    losses: number;
    lastMatch?: { kimarite?: string; winnerId?: string } | null;
  },
  currentYear: number
): H2HMatchupData {
  return {
    rikishiAId: rAId,
    rikishiAName: rA.shikona,
    rikishiBId: rBId,
    rikishiBName: rB.shikona,
    aWins: record.wins,
    bWins: record.losses,
    lastKimarite: record.lastMatch?.kimarite,
    lastWinner: record.lastMatch?.winnerId === rAId ? rA.shikona : rB.shikona,
    avatarA: resolveAvatar({
      id: rA.id,
      stored: rA.avatarConfig,
      nationality: rA.nationality,
      ...rikishiStageInput(rA, currentYear),
    }),
    avatarB: resolveAvatar({
      id: rB.id,
      stored: rB.avatarConfig,
      nationality: rB.nationality,
      ...rikishiStageInput(rB, currentYear),
    }),
  };
}

/**
 * Calculate heya matchups.
 */
function calculateHeyaMatchups(
  world: WorldState,
  rikishiAIds: string[],
  rikishiBIds: string[]
): { winsA: number; winsB: number; matchups: H2HMatchupData[] } {
  let winsA = 0;
  let winsB = 0;
  const matchups: H2HMatchupData[] = [];

  const bIdSet = new Set(rikishiBIds);

  for (const rAId of rikishiAIds) {
    const rA = world.rikishi.get(rAId);
    if (!rA?.h2h) continue;

    for (const rBId in rA.h2h) {
      if (!Object.prototype.hasOwnProperty.call(rA.h2h, rBId)) continue;
      const record = rA.h2h[rBId];
      if (!bIdSet.has(rBId)) continue;
      if (record.wins === 0 && record.losses === 0) continue;

      const rB = world.rikishi.get(rBId);
      if (!rB) continue;

      winsA += record.wins;
      winsB += record.losses;
      matchups.push(buildMatchupData(rAId, rA, rBId, rB, record, world.year));
    }
  }

  return { winsA, winsB, matchups };
}

/**
 * Project H2H history between two stables for PerceptionOverview.
 */
export function projectH2HBetweenHeyas(world: WorldState, heyaAId: string, heyaBId: string) {
  const heyaA = world.heyas.get(heyaAId);
  const heyaB = world.heyas.get(heyaBId);
  if (!heyaA || !heyaB) return null;

  const rikishiAIds = heyaA.rikishiIds || [];
  const rikishiBIds = heyaB.rikishiIds || [];

  const { winsA, winsB, matchups } = calculateHeyaMatchups(world, rikishiAIds, rikishiBIds);
  matchups.sort((a, b) => b.aWins + b.bWins - (a.aWins + a.bWins));

  return {
    heyaAName: heyaA.name,
    heyaBName: heyaB.name,
    winsA,
    winsB,
    totalBouts: winsA + winsB,
    matchups,
  };
}
