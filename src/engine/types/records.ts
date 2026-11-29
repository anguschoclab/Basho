/**
 * H2H & Match Record Types
 */

export interface H2HRecord {
  wins: number;
  losses: number;
  draws?: number;
  lastMatch: {
    winnerId: string;
    kimarite: string;
    bashoId: string;
    day: number;
    year: number;
  } | null;
  /**
   * Current streak against this opponent.
   * - Positive integers (> 0): Active winning streak.
   * - Negative integers (< 0): Active losing streak.
   * - 0: No active streak (e.g., initial state).
   * Note: A streak breaks directly from positive to -1 or negative to 1.
   */
  streak: number;
}

/** Defines the structure for match result log. */
export interface MatchResultLog {
  opponentId: string;
  win: boolean;
  draw?: boolean;
  kimarite: string;
  bashoId: string;
  day: number;
  year: number;
  /**
   * W M — the division card this bout was contested on. Lets the narrative
   * distinguish "met four times in Juryo" from "first top-division meeting".
   * Absent on entries written before the field existed.
   */
  division?: import("@/engine/types/banzuke").Division;
}

/** A single recent H2H meeting entry for broadcast display. */
export interface H2HRecentMeeting {
  bashoId: string;
  year: number;
  day: number;
  winnerId: string;
  kimarite: string;
}

/** Structured H2H report for NHK-style pre-bout broadcast overlay. */
export interface H2HReport {
  aId: string;
  aWins: number;
  bId: string;
  bWins: number;
  totalMeetings: number;
  /** Last 5 meetings, sorted newest first. */
  recentMeetings: H2HRecentMeeting[];
}

export interface RecordEntry {
  rikishiId: string;
  shikona: string;
  value: number;
  achievedDate?: { year: number; month: number };
}

/** Defines the structure for champion entry. */
export interface ChampionEntry {
  rikishiId: string;
  shikona: string;
  yushoCount: number;
  bestRank: string;
}

/** Defines the structure for rivalry entry. */
export interface RivalryEntry {
  eastId: string;
  westId: string;
  eastName: string;
  westName: string;
  meetingCount: number;
  description: string;
}

/** Defines the structure for chronicle report. */
export interface ChronicleReport {
  topChampions: ChampionEntry[];
  biggestScandals: string[];
  greatestRivalries: RivalryEntry[];
  eraLabels: string[];
  highlights: string[];
}

/** Leaderboard boards tracked on both the all-time and active scopes. */
export interface RecordBoards {
  careerWins: RecordEntry[];
  makuuchiWins: RecordEntry[];
  yusho: RecordEntry[];
  consecutiveYusho: RecordEntry[];
  kinboshi: RecordEntry[];
  careerBouts: RecordEntry[];
  makuuchiBouts: RecordEntry[];
  consecutiveAppearances: RecordEntry[];
  kinboshiConceded: RecordEntry[];
  oldestMakuuchiKachiKoshi: RecordEntry[];
  /** W AA14 — most wins in a single calendar year (6-basho totals). */
  mostWinsInYear: RecordEntry[];
}

export interface WorldRecords {
  allTime: RecordBoards;
  active: RecordBoards;
}

/** The single initializer for an empty WorldRecords — every construction
 *  site uses this so a new board can't silently strand an old save. */
export function createDefaultRecords(): WorldRecords {
  const boards = (): RecordBoards => ({
    careerWins: [],
    makuuchiWins: [],
    yusho: [],
    consecutiveYusho: [],
    kinboshi: [],
    careerBouts: [],
    makuuchiBouts: [],
    consecutiveAppearances: [],
    kinboshiConceded: [],
    oldestMakuuchiKachiKoshi: [],
    mostWinsInYear: [],
  });
  return { allTime: boards(), active: boards() };
}
