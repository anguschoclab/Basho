// codec/segments.ts
// =======================================================
// Segment codecs — the eight WorldState segments plus root scalar fields.
// Depth decisions are documented per field: structured shells get object
// specs; complex homogeneous blobs are declared opaque pass-through
// (explicit depth decisions, ratchet candidates — never coverage gaps).
// =======================================================

import {
  arr,
  bool,
  enumOf,
  excluded,
  jsonOpaque,
  literal,
  mapOf,
  num,
  obj,
  opaque,
  opt,
  rec,
  str,
} from "@/engine/persistence/codec/core";
import type { Codec } from "@/engine/persistence/codec/core";
import { bashoNameCodec, optBool, optNum, optStr } from "@/engine/persistence/codec/shared";
import type { EngineEvent, EventsState } from "@/engine/types/events";
import type { BashoState } from "@/engine/types/basho";
import type { SponsorPool } from "@/engine/types/sponsors";
import type { WorldState } from "@/engine/types/world";

// ---------------------------------------------------------------------------
// Narrative segment — events get structured-shell validation; the payload
// (`data`) is declared free-form jsonOpaque by design.
// ---------------------------------------------------------------------------

const engineEventCodec = obj<EngineEvent>()({
  id: str,
  type: str,
  causalEventId: optStr,
  year: num,
  week: num,
  month: optNum,
  bashoNumber: optNum,
  day: optNum,
  phase: str,
  category: str,
  importance: str,
  scope: str,
  heyaId: optStr,
  rikishiId: optStr,
  title: optStr,
  summary: optStr,
  data: jsonOpaque,
  tags: opt(arr(str)),
});

export const eventsStateCodec = obj<EventsState>()({
  version: literal("1.0.0"),
  log: arr(engineEventCodec),
  dedupe: rec(str),
  dedupeDay: optNum,
  appendsSinceTrim: optNum,
});

// ---------------------------------------------------------------------------
// Competition segment — BashoState shell strict; bout/standings payloads
// are homogeneous engine-written blobs (documented depth decision).
// ---------------------------------------------------------------------------

export const bashoStateCodec: Codec<BashoState> = obj<BashoState>()({
  year: num,
  bashoNumber: num,
  bashoName: bashoNameCodec,
  day: num,
  matches: arr(opaque()),
  standings: mapOf(opaque()),
  isActive: bool,
  dohyoCondition: opt(opaque()),
  kinboshiThisBasho: opt(rec(num)),
  id: optStr,
  name: optStr,
  schedule: opt(arr(arr(opaque()))),
  results: opt(arr(arr(opaque()))),
  currentDay: optNum,
  boutMetrics: opt(rec(opaque())),
  reenteredOnDay: opt(rec(num)),
  maezumo: opt(opaque()),
  postedThroughDay: optNum,
  attendance: opt(opaque()),
  isExhibition: optBool,
  exhibitionName: optStr,
});

// ---------------------------------------------------------------------------
// Sponsor pool — the Map-bearing economy substructure.
// ---------------------------------------------------------------------------

export const sponsorPoolCodec: Codec<SponsorPool> = obj<SponsorPool>()({
  sponsors: mapOf(opaque()),
  koenkais: mapOf(opaque()),
});

// ---------------------------------------------------------------------------
// Segment shells — strict objects with per-field depth decisions.
// ---------------------------------------------------------------------------

type Narrative = WorldState["narrative"];
export const narrativeCodec: Codec<Narrative> = obj<Narrative>()({
  events: eventsStateCodec,
  activeChains: opt(rec(opaque())),
  chainCooldowns: opt(rec(num)),
  chronicle: opt(opaque()),
  rivalriesState: opt(opaque()),
  culture: opt(opaque()),
  pendingDanpatsu: opt(rec(opaque())),
});

type Competition = WorldState["competition"];
export const competitionCodec: Codec<Competition> = obj<Competition>()({
  bashoName: opt(bashoNameCodec),
  torikumiInfluence: opt(opaque()),
  banzuke: opt(opaque()),
  basho: opt(bashoStateCodec),
  yokozunaVacancyStreak: optNum,
  ozekiKadoban: opt(rec(opaque())),
  lastBoutResult: opt(opaque()),
  boutTactics: opt(rec(str)),
  matchmakingOverride: opt(opaque()),
  globalCup: opt(opaque()),
  attendanceState: opt(opaque()),
  pendingExhibitions: opt(arr(opaque())),
});

type Decisions = WorldState["decisions"];
export const decisionsCodec: Codec<Decisions> = obj<Decisions>()({
  pendingCrisis: opt(opaque()),
  pendingDecisions: opt(arr(opaque())),
  resolvedDecisionIds: opt(arr(str)),
  pendingRikishiRequests: opt(arr(opaque())),
  pendingDegeikoInvites: opt(arr(opaque())),
});

type Economy = WorldState["economy"];
export const economyCodec: Codec<Economy> = obj<Economy>()({
  governanceLog: opt(arr(opaque())),
  factions: opt(opaque()),
  factionPostures: opt(opaque()),
  jsaBoard: opt(opaque()),
  myosekiMarket: opt(opaque()),
  sponsorPool: opt(sponsorPoolCodec),
  mediaState: opt(opaque()),
  rikishiCouncil: opt(opaque()),
  encouragementLog: opt(arr(opaque())),
  transferMarket: opt(opaque()),
});

type Training = WorldState["training"];
export const trainingCodec: Codec<Training> = obj<Training>()({
  heyaStates: mapOf(opaque()),
  sparringPairs: opt(mapOf(opaque())),
  bashoNpcPosture: opt(opaque()),
  customKeshoConfigs: opt(rec(opaque())),
  weeklyStatDeltas: opt(arr(opaque())),
  keikoReports: opt(arr(opaque())),
});

type History = WorldState["history"];
export const historyCodec: Codec<History> = obj<History>()({
  ledger: opt(arr(opaque())),
  historyIndex: opt(opaque()),
  hallOfFame: opt(opaque()),
  awardLog: opt(arr(opaque())),
  almanacSnapshots: opt(arr(opaque())),
  records: opt(opaque()),
  globalKimariteStats: opt(rec(num)),
  allTimeKimariteStats: opt(opaque()),
  allTimeKimariteByDivision: opt(opaque()),
  objectivesState: opt(opaque()),
  achievements: opt(opaque()),
});

type Recruitment = WorldState["recruitment"];
export const recruitmentCodec: Codec<Recruitment> = obj<Recruitment>()({
  talentPool: opt(opaque()),
  candidatePool: opt(opaque()),
  activeScoutMissions: opt(arr(opaque())),
  staffCandidatePool: opt(opaque()),
  npcBidPolicies: opt(opaque()),
  playerKnowledge: opt(opaque()),
  perceptionCache: excluded("derivable perception cache — rebuilt on demand, never persisted"),
});

// ---------------------------------------------------------------------------
// Runtime segment — persisted-progress subset only; the ephemeral run-mode
// flags are structurally absent from the save format (they are runtime-only
// and excluded at the world codec level).
// ---------------------------------------------------------------------------

const rikishiAssessmentCodec = obj<{
  rikishiId: string;
  healthScore: number;
  injuryRisk: "low" | "medium" | "high";
  recommendedFocus: "protect" | "rebuild" | "normal";
  withdrawalRecommended: boolean;
}>()({
  rikishiId: str,
  healthScore: num,
  injuryRisk: enumOf(["low", "medium", "high"] as const),
  recommendedFocus: enumOf(["protect", "rebuild", "normal"] as const),
  withdrawalRecommended: bool,
});

type Runtime2 = WorldState["runtime"];
type PreBashoAssessment = NonNullable<Runtime2["preBashoAssessment"]>;
const preBashoAssessmentCodec: Codec<PreBashoAssessment> = obj<PreBashoAssessment>()({
  assessedAtWeek: num,
  rikishiAssessments: mapOf(rikishiAssessmentCodec),
  overallHealthScore: num,
  withdrawalsThisAssessment: num,
});

const recruitmentWindowCodec = obj<NonNullable<Runtime2["recruitmentWindow"]>>()({
  openedAtWeek: num,
  closesAtWeek: num,
  vacancies: num,
  isOpen: bool,
  phase: enumOf(["post_basho", "mid_interim"] as const),
});

const postBashoMetaCodec = obj<NonNullable<Runtime2["postBashoMeta"]>>()({
  bashoNumber: num,
  metaBias: enumOf(["oshi", "yotsu", "hybrid", "neutral"] as const),
  yushoStyle: str,
  recognitionEligibleWeek: num,
});

type Runtime = WorldState["runtime"];
export const runtimeCodec: Codec<Runtime> = obj<Runtime>()({
  interimDaysRemaining: optNum,
  postBashoDays: optNum,
  daysSinceLastWeeklyTick: optNum,
  populationTarget: optNum,
  recruitmentWindow: opt(recruitmentWindowCodec),
  postBashoMeta: opt(postBashoMetaCodec),
  preBashoAssessment: opt(preBashoAssessmentCodec),
  autonomousSim: excluded("run-scoped flag — never part of a player save"),
  autonomousPolicy: excluded("run-scoped flag — never part of a player save"),
  suppressPhaseTransition: excluded("run-scoped flag — never part of a player save"),
});
