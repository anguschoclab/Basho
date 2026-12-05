/**
 * presenters/types.ts — UI-facing type contracts.
 *
 * INTENTIONAL MODULE (Wave 7): every type a UI surface may consume is
 * contracted here — both the DTO/view-model shapes defined in this file and
 * the narrow set of engine domain types sanctioned as read-only contracts
 * (ADR-007). UI code imports types from this module rather than reaching
 * into engine type files for presenter-adjacent contracts.
 */

// ── Sanctioned engine type re-exports (read-only contracts) ─────────────────

export type { AIRecommendation } from "@/engine/npc/types";
export type {
  NotableBoutEntry,
  NarrativeHighlight,
  PromotionHistoryEntry,
} from "@/engine/almanac/types";
export type { BoutContext } from "@/engine/bout/boutPhysics";
export type { PbpLine, PbpPhase } from "@/engine/bout/boutNarrative";
export type { PbpTag } from "@/engine/bout/narrative/pbpTypes";
export type { EngineCommand } from "@/engine/worker/types";
export type { StableHarmony, HarmonyBand } from "@/engine/welfare/harmony";
export type { FacilityAxis } from "@/engine/economy/facilities";
export type { HeyaFinanceResult } from "@/engine/economy/FinanceCalculator";
export type { HoFCategory, HoFInductee } from "@/engine/history/hallOfFame";
export type { HolidayTarget, SafetyGate, DelegationPolicy } from "@/engine/calendar/holiday";
export type { PerceptionSnapshot } from "@/engine/npc/perception";
export type { RivalriesState, RivalryPairState, RivalryTrigger } from "@/constants/engine/rivalry";
export type { RivalryHeatBand } from "@/engine/narrative/NarrativeBands";
export type { PotentialBand } from "@/engine/narrative/descriptorBands";
export type { GlossaryTerm } from "@/engine/narrative/glossary/GlossaryService";
export type { BookmarkEntry } from "@/engine/types/world";
export type { ScoutMissionTier } from "@/engine/recruitment/scoutMissions";
export type { TacticProfile } from "@/engine/bout/tacticProfiles";
export type { SaveSlotInfo } from "@/engine/persistence/saveload";

import type { BashoName, MatchSchedule, BoutResult } from "@/engine/types/basho";
import type { UIRikishi, UIRosterEntry } from "@/presenters/rikishi/index";
import type { RivalryPairState } from "@/constants/engine/rivalry";
import type { RivalryHeatBand } from "@/engine/narrative/NarrativeBands";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata, OyakataTraits } from "@/engine/types/oyakata";
import type { HoFInductee } from "@/engine/history/hallOfFame";
import type { Division } from "@/engine/types/banzuke";
import type { EngineEvent } from "@/engine/types/events";
import type { GovernanceRuling } from "@/engine/types/economy";
import type { OzekiKadobanMap } from "@/engine/banzuke/ozekiLogic";
import type { UIRankRow } from "@/presenters/projections/banzukeUI";

// ── Heat Band Types ───────────────────────────────────────────────────────────

/** Heat band for rivalries — canonical engine banding (NarrativeBands) */
export type HeatBand = RivalryHeatBand;

// ── Basho UI Types ────────────────────────────────────────────────────────────

/** Enriched bout match with UI rikishi and rivalry data */
export interface BoutMatchUI extends MatchSchedule {
  eastRikishi: UIRikishi;
  westRikishi: UIRikishi;
  isPlayerBout: boolean;
  h2h: { wins: number; losses: number };
  rivalry: RivalryPairState | null;
  heatBand: HeatBand;
  h2hCommentary: string;
}

/** Standing entry for standings table */
export interface StandingEntry {
  rikishi: UIRikishi;
  wins: number;
  losses: number;
}

/** Complete digest for basho page */
/** Current-day crowd facts for the live basho — persisted values only,
 * never forecasts. Undefined when the basho carries no attendance. */
export interface BashoAttendanceProjection {
  day: number;
  ticketsSold: number;
  ticketedCapacity: number;
  turnstileAttendance: number;
  spectatorCapacity: number;
  occupancyPct: number;
  sellout: boolean;
  fullHouse: boolean;
  selloutStreak: number;
  fullHouseStreak: number;
}

export interface BashoUIDigest {
  bashoName: BashoName;
  year: number;
  day: number;
  matches: BoutMatchUI[];
  standings: StandingEntry[];
  playerRikishiIds: string[];
  completedBouts: number;
  totalBouts: number;
  dayProgress: number;
  isKeyDay: boolean;
  isNakabiDay: boolean;
  seasonalFlavor?: string;
  sanyakuCallout?: string;
  /** §3 rolling torikumi — highest day whose schedule has been posted. */
  postedThroughDay?: number;
  /** §3 rolling torikumi — next day's posted matches (empty on Day 14 while Day 15 is held). */
  upcomingMatches?: BoutMatchUI[];
  /** Persisted crowd facts for the current day — absent when not modeled. */
  attendance?: BashoAttendanceProjection;
}

// ── Heya UI Types ─────────────────────────────────────────────────────────────

/** Heya data with oyakata for ceremony components */
export interface HeyaDataUI {
  heya: Heya;
  oyakata: Oyakata | undefined;
  oyakataQuirks: string[];
  oyakataTraits: OyakataTraits | undefined;
  /** WS-5 — host stable name when the heya is under disciplinary custody. */
  custodyHostName?: string;
}

// ── Hall of Fame UI Types ────────────────────────────────────────────────────

/** Greatest fight entry for HoF display */
export interface GreatestFight {
  bashoName: string;
  kimarite: string;
  opponentName: string;
  isWin: boolean;
}

/** Yusho entry for HoF display */
export interface YushoEntry {
  year: number;
  bashoName: BashoName;
}

/** Enriched HoF inductee with UI rikishi */
export interface HoFInducteeUI extends HoFInductee {
  rikishi: UIRikishi | null;
  heyaName: string;
  greatestFights: GreatestFight[];
  yushoList: YushoEntry[];
}

/** HoF digest for HallOfFamePage */
export interface HOFUIDigest {
  inductees: HoFInducteeUI[];
}

// ── Event UI Types ────────────────────────────────────────────────────────────

/** Event log data with lookup functions */
export interface EventLogData {
  events: EngineEvent[];
  getRikishi: (id: string) => UIRikishi | null;
  getHeya: (id: string) => Heya | undefined;
  rikishiMap: Map<string, { id: string; shikona: string }>;
  heyaMap: Map<string, { id: string; name: string }>;
  playerHeyaId: string | undefined;
}

/** Governance summary for display */
export interface GovernanceSummary {
  governanceLog: GovernanceRuling[];
  year: number;
  heyasCount: number;
}

/** Division data for banzuke display */
export interface BanzukeDivisionData {
  division: Division;
  rows: UIRankRow[];
}

/** Complete banzuke digest */
export interface BanzukeUIDigest {
  year: number;
  basho: string | undefined;
  divisions: BanzukeDivisionData[];
  kadobanMap: OzekiKadobanMap;
  heyaNameMap: Map<string, string>;
  hasPrevBasho: boolean;
  /** Precomputed total wrestler count across all divisions */
  totalWrestlerCount: number;
  /** Precomputed wrestler count per division key */
  divisionCounts: Record<string, number>;
  /** O(1) lookup map from division key to division data */
  divisionMap: Map<string, BanzukeDivisionData>;
  /** §3 banzuke-gai — active rikishi currently off the printed banzuke */
  banzukeGaiEntries?: UIRosterEntry[];
}

// ── Dashboard UI Types ───────────────────────────────────────────────────────

/** Financial status for dashboard */
export interface FinancialStatus {
  balance: number;
  weeklyIncome: number;
  weeklyExpense: number;
  status: "stable" | "critical" | "normal";
}

/** Heya stats for dashboard */
export interface DashboardHeyaStats {
  rosterSize: number;
  sekitoriCount: number;
  injuredCount: number;
}

/** Complete dashboard digest */
export interface DashboardUIDigest {
  heya: {
    name: string;
    reputation: number;
    prestige: string;
    funds: number;
  };
  stats: DashboardHeyaStats;
  recentEvents: EngineEvent[];
  topRivals: Array<{
    id: string;
    name: string;
    prestige: string;
    roster: string;
    morale: string;
    heat: string;
  }>;
  finances: FinancialStatus;
  currentWeek: number;
  currentYear: number;
  phase: string;
}

// ── Economy UI Types ──────────────────────────────────────────────────────────

/** Merger warning entry */
export interface MergerWarning {
  heyaId: string;
  heyaName: string;
  funds: number;
  rosterSize: number;
  governanceStatus: string;
}

// ── Division Schedule Types ──────────────────────────────────────────────────

/** Division schedule configuration */
export interface DivisionScheduleConfig {
  division: Division;
  boutsPerDay?: number;
  maxActiveRikishi?: number;
}

/** Schedule rules */
export interface ScheduleRules {
  matchmaking?: Record<string, unknown>;
  allowForcedRepeats?: boolean;
}

// ── Bout Result Extensions ───────────────────────────────────────────────────

/** Extended bout result with narrative properties */
export interface EnrichedBoutResult extends BoutResult {
  isYushoRace?: boolean;
  isKinboshi?: boolean;
  isTitleStakes?: boolean;
}

// ── Recap Page Types ──────────────────────────────────────────────────────────

/** Intai (retirement) queue entry */
export interface IntaiEntry {
  rikishi: UIRikishi;
  reason: string;
}
