/**
 * governanceProjections.ts
 *
 * Governance page data projection.
 * Consolidates world.governanceLog, scandal, political capital, welfare warnings.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { GovernanceRuling, Faction } from "@/engine/types/economy";
import type {
  RikishiCouncilDelegate,
  RikishiCouncilMotion,
  RikishiCouncilMotionType,
} from "@/engine/types/rikishiCouncil";
import { POLITICAL_FAVORS } from "@/engine/governance/services/PoliticalFavorsService";
import {
  RIKISHI_COUNCIL_MOTION_CATALOG,
  electRikishiCouncilDelegates,
  type CouncilMotionCatalogEntry,
} from "@/engine/governance/services/RikishiCouncilService";
import { getSekitoriInHeya } from "@/engine/core/queries";

// Re-export for UI access (engine imports are restricted in pages/components)
export { POLITICAL_FAVORS, RIKISHI_COUNCIL_MOTION_CATALOG };
export type {
  RikishiCouncilDelegate,
  RikishiCouncilMotion,
  RikishiCouncilMotionType,
  CouncilMotionCatalogEntry,
};
import type { StatItem } from "@/components/layout/page-shell/index";
import { selectHeyasWithCriticalWelfare, selectMergerCandidates } from "@/presenters/selectors";
import { scanRecentEvents } from "@/engine/events/events";
import { toScandalBand } from "@/engine/narrative/descriptorBands";
import type { ScandalBand } from "@/engine/narrative/NarrativeBands";

export type { ScandalBand };

export interface RikishiCouncilProjection {
  kaicho?: RikishiCouncilDelegate & { heyaName?: string };
  delegates: Array<RikishiCouncilDelegate & { heyaName?: string; isPlayerHeya: boolean }>;
  activePolicies: RikishiCouncilMotionType[];
  pendingMotions: RikishiCouncilMotion[];
  recentHistory: RikishiCouncilMotion[];
  playerHasSekitori: boolean;
}

/** Display-ready row for one elected JSA director. */
export interface JsaBoardDirectorRow {
  oyakataId: string;
  oyakataName: string;
  heyaName: string;
  ichimon?: string;
  isChairman: boolean;
  isPlayerHeya: boolean;
}

/** The sitting board as the politics tab renders it. */
export interface JsaBoardProjection {
  directors: JsaBoardDirectorRow[];
  chairmanName?: string;
  clanSeats: Record<string, number>;
  externalSeats: number;
  electedYear: number;
  /** Elections resolve on even years (phase06). */
  nextElectionYear: number;
}

export interface GovernanceDerived {
  status: string;
  politicalCapital: number;
  scandal: number;
  scandalBand: ScandalBand;
  scandalTone: StatItem["tone"];
  welfareRisk: number;
  welfareLabel: string;
  welfareTone: StatItem["tone"];
  compState: string;
  compTone: StatItem["tone"];
  statusTone: StatItem["tone"];
  statusSub: string;
  unresolvedRulings: GovernanceRuling[];
  pendingRulings: GovernanceRuling[];
  criticalHeyas: ReturnType<typeof selectHeyasWithCriticalWelfare>;
  mergerCandidates: ReturnType<typeof selectMergerCandidates>;
  completedMergerEvents: Array<{
    id: string;
    year: number;
    week: number;
    data?: { heyaname?: string; heya?: string; reason?: string; incident?: string };
  }>;
  factionList: Faction[];
  rikishiCouncil: RikishiCouncilProjection;
  jsaBoard?: JsaBoardProjection;
}

export function projectGovernanceDerived(world: WorldState, heya: Heya): GovernanceDerived {
  const status = heya.governanceStatus ?? "good_standing";
  const politicalCapital = heya.politicalCapital ?? 0;
  const scandal = heya.scandalScore ?? 0;

  const scandalBand = toScandalBand(scandal);
  const scandalTone: StatItem["tone"] =
    scandalBand === "clean"
      ? "success"
      : scandalBand === "whispers"
        ? "default"
        : scandalBand === "scrutiny"
          ? "warning"
          : "destructive";

  const welfare = heya.welfareState;
  const welfareRisk = Math.max(0, Math.min(100, Number(welfare?.welfareRisk ?? 10)));
  const compState = String(welfare?.complianceState ?? "compliant");
  const welfareLabel =
    welfareRisk <= 20
      ? "Safe"
      : welfareRisk <= 44
        ? "Cautious"
        : welfareRisk <= 69
          ? "Elevated"
          : "Critical";
  const welfareTone: StatItem["tone"] =
    welfareRisk <= 20
      ? "success"
      : welfareRisk <= 44
        ? "default"
        : welfareRisk <= 69
          ? "warning"
          : "destructive";
  const compTone: StatItem["tone"] =
    compState === "compliant" ? "success" : compState === "watch" ? "warning" : "destructive";

  const statusTone: StatItem["tone"] =
    status === "good_standing" ? "success" : status === "warning" ? "warning" : "destructive";
  const statusSub =
    status === "good_standing"
      ? "No active concerns"
      : status === "warning"
        ? "Council has noted concerns"
        : status === "probation"
          ? "Formal probation in effect"
          : "Serious sanctions applied";

  const governanceLog = world.economy.governanceLog ?? [];

  const unresolvedRulings = governanceLog.filter(
    (r) => r.heyaId === world.playerHeyaId && !r.playerChoice
  );

  // A ruling resolved via ANY surface (governance severity pick stamps
  // playerSeverity; the media path stamps playerChoice) is no longer
  // actionable — requiring both markers prevents the double-resolve bug
  // where a media-resolved ruling stayed pending on this tab (S3-2).
  const pendingRulings = governanceLog.filter(
    (r) => r.heyaId === heya.id && !r.playerSeverity && !r.playerChoice
  );

  const criticalHeyas = selectHeyasWithCriticalWelfare(world);
  const mergerCandidates = selectMergerCandidates(world);

  const eventLog = world.narrative.events?.log ?? [];
  const completedMergerEvents = scanRecentEvents(eventLog, {
    types: ["GOVERNANCE_RULING"],
    limit: 10,
    predicate: (e) => e.data?.incident === "stable_merger",
  }) as Array<{
    id: string;
    year: number;
    week: number;
    data?: { heyaname?: string; heya?: string; reason?: string; incident?: string };
  }>;

  const factionList = Object.values(world.economy.factions ?? {}).sort(
    (a, b) => b.influence - a.influence
  );
  const rikishiCouncil = projectRikishiCouncil(world, heya);

  return {
    status,
    politicalCapital,
    scandal,
    scandalBand,
    scandalTone,
    welfareRisk,
    welfareLabel,
    welfareTone,
    compState,
    compTone,
    statusTone,
    statusSub,
    unresolvedRulings,
    pendingRulings,
    criticalHeyas,
    mergerCandidates,
    completedMergerEvents,
    factionList,
    rikishiCouncil,
    jsaBoard: projectJsaBoard(world, heya),
  };
}

/**
 * Resolves `world.jsaBoard` entity ids to display names. Absent until the
 * first biennial clan-quota election resolves (runElections).
 */
function projectJsaBoard(world: WorldState, heya: Heya): JsaBoardProjection | undefined {
  const board = world.economy.jsaBoard;
  if (!board || board.directors.length === 0) return undefined;
  const directors = board.directors.map((d) => {
    const oyakata = world.oyakata?.get(d.oyakataId);
    const heyaRec = world.heyas?.get(d.heyaId);
    return {
      oyakataId: d.oyakataId,
      oyakataName: oyakata?.name ?? d.oyakataId,
      heyaName: heyaRec?.name ?? d.heyaId,
      ichimon: d.ichimon,
      isChairman: d.isChairman,
      isPlayerHeya: d.heyaId === heya.id,
    };
  });
  return {
    directors,
    chairmanName: directors.find((d) => d.isChairman)?.oyakataName,
    clanSeats: board.clanSeats,
    externalSeats: board.externalSeats,
    electedYear: board.electedYear,
    nextElectionYear: board.electedYear + 2,
  };
}

function projectRikishiCouncil(world: WorldState, heya: Heya): RikishiCouncilProjection {
  const council = world.economy.rikishiCouncil;
  const rawDelegates =
    council && council.delegates.length > 0
      ? council.delegates
      : electRikishiCouncilDelegates(world).delegates;
  const heyasMap = world.heyas instanceof Map ? world.heyas : undefined;
  const delegates = rawDelegates.map((d) => ({
    ...d,
    heyaName: heyasMap?.get(d.heyaId)?.name,
    isPlayerHeya: d.heyaId === heya.id,
  }));
  const kaicho = delegates.find((d) => d.role === "kaicho") ?? delegates[0];
  const playerHasSekitori =
    heyasMap && world.rikishi instanceof Map ? getSekitoriInHeya(world, heya.id) > 0 : false;
  return {
    kaicho,
    delegates,
    activePolicies: council?.activePolicies ?? [],
    pendingMotions: council?.pendingMotions ?? [],
    recentHistory: (council?.history ?? []).slice(0, 4),
    playerHasSekitori,
  };
}

// ── Gomenfuda (withdrawal apology) projection ──────────────────────────────

export interface GomenfudaProjection {
  /** Current year's gomenfuda count for the heya */
  count: number;
  /** Sanction threshold (3 per year) */
  threshold: number;
  /** Whether the heya has a sanction warning */
  hasSanctionWarning: boolean;
  /** Sanction risk percentage (0-100) based on count/threshold */
  sanctionRiskPercent: number;
  /** Recent gomenfuda events for this heya */
  recentEvents: Array<{
    rikishiId: string;
    bashoName: string;
    reason: string;
    reputationPenalty: number;
    year: number;
  }>;
}

/**
 * Project gomenfuda state for a heya. Reads the real event log and
 * countGomenfudaForHeya from GomenfudaService.
 */
/**
 * C11.4 — the player-facing influence target options: heya-level rivalries
 * involving the player's own stable, ordered hottest-first. The player's own
 * rivalry sheet is direct-experience visibility, not fog-restricted intel.
 */
export interface InfluenceTargetOption {
  heyaId: string;
  heyaName: string;
  heat: number;
}

export function projectInfluenceTargets(world: WorldState, heyaId: string): InfluenceTargetOption[] {
  const pairs = world.narrative.rivalriesState?.heyaRivalryPairs;
  if (!pairs) return [];
  const out: InfluenceTargetOption[] = [];
  for (const p of Object.values(pairs)) {
    if (p.heyaAId !== heyaId && p.heyaBId !== heyaId) continue;
    const rivalId = p.heyaAId === heyaId ? p.heyaBId : p.heyaAId;
    out.push({
      heyaId: rivalId,
      heyaName: world.heyas.get(rivalId)?.name ?? rivalId,
      heat: p.heat,
    });
  }
  out.sort((a, b) => (b.heat !== a.heat ? b.heat - a.heat : a.heyaId < b.heyaId ? -1 : 1));
  return out;
}

export function projectGomenfuda(world: WorldState, heyaId: string): GomenfudaProjection {
  const year = world.year;
  const log = world.narrative.events?.log ?? [];
  const SANCTION_THRESHOLD = 3;

  const gomenfudaEvents = scanRecentEvents(log, {
    types: ["BASHO_STATUS"],
    category: "discipline",
    predicate: (e) => e.data?.status === "gomenfuda_posted" && e.data?.heyaId === heyaId,
  });

  const count = gomenfudaEvents.filter((e) => e.data?.year === year).length;
  const hasSanctionWarning = count >= SANCTION_THRESHOLD;
  const sanctionRiskPercent = Math.min(100, Math.round((count / SANCTION_THRESHOLD) * 100));

  const recentEvents = gomenfudaEvents.slice(0, 5).map((e) => ({
    rikishiId: String(e.data?.rikishiId ?? ""),
    bashoName: String(e.data?.bashoName ?? ""),
    reason: String(e.data?.reason ?? ""),
    reputationPenalty: Number(e.data?.reputationPenalty ?? 0),
    year: Number(e.data?.year ?? 0),
  }));

  return {
    count,
    threshold: SANCTION_THRESHOLD,
    hasSanctionWarning,
    sanctionRiskPercent,
    recentEvents,
  };
}
