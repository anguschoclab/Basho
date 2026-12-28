// codec/rikishiCodec.ts
// =======================================================
// Rikishi + RetiredRikishiSummary codecs — the deepest entity surface in the
// save format. Compile-enforced exhaustive; depth decisions documented inline.
// =======================================================

import {
  arr,
  bool,
  enumOf,
  excluded,
  literal,
  nullable,
  num,
  obj,
  opaque,
  opt,
  rec,
  str,
  union,
  boundedNum,
  type Codec,
} from "@/engine/persistence/codec/core";
import { MOMENTUM_MIN, MOMENTUM_MAX } from "@/constants/engine/generation";
import {
  archetypeCodec,
  dietCodec,
  divisionCodec,
  optBool,
  optNum,
  optStr,
  rankCodec,
  sideCodec,
  styleCodec,
  successFailCodec,
  winLossCodec,
} from "@/engine/persistence/codec/shared";
import type {
  ArchetypeEvidence,
  Rikishi,
  RikishiAchievements,
  RikishiStats,
} from "@/engine/types/rikishi";
import type {
  CareerSnapshot,
  CareerYearAggregate,
  DayResult,
  Milestone,
  RetiredRikishiSummary,
} from "@/engine/types/history";
import type { H2HRecord, MatchResultLog } from "@/engine/types/records";
import type { RikishiEconomics } from "@/engine/types/economy";
import type { RikishiBehavior } from "@/engine/types/media";
import type { CombatProfile } from "@/engine/types/combat";
import type { RikishiAgencyState } from "@/engine/npc/agency/types";

// ---------------------------------------------------------------------------
// Nested shapes
// ---------------------------------------------------------------------------

const sanshoCountsCodec = obj<RikishiAchievements["specialPrizes"]>()({
  shukunSho: num,
  kantoSho: num,
  ginoSho: num,
});

const achievementsCodec = obj<RikishiAchievements>()({
  kinboshiEarned: num,
  ginboshiEarned: num,
  kinboshiConceded: num,
  ginboshiConceded: num,
  specialPrizes: sanshoCountsCodec,
  mochikyukinPoints: num,
});

export const rikishiStatsCodec = obj<RikishiStats>()({
  power: num,
  technique: num,
  speed: num,
  weight: num,
  stamina: num,
  mental: num,
  adaptability: num,
  balance: num,
  aggression: num,
  experience: num,
  height: optNum,
  specialPrizes: opt(sanshoCountsCodec),
  achievements: opt(achievementsCodec),
});

const archetypeEvidenceCodec = obj<ArchetypeEvidence>()({
  push: successFailCodec,
  grapple: successFailCodec,
  evade: successFailCodec,
});

const injuryStatusCodec = obj<NonNullable<Rikishi["injuryStatus"]>>()({
  type: str,
  isInjured: optBool,
  severity: str,
  location: optStr,
  weeksRemaining: num,
  weeksToHeal: optNum,
  isEmergentProdigy: optBool,
  consecutiveExtremeWeeks: optNum,
});

const seriousIllnessCodec = obj<NonNullable<Rikishi["seriousIllness"]>>()({
  type: str,
  onsetYear: num,
  onsetMonth: num,
  weeksSinceOnset: num,
  terminal: opt(literal(true)),
});

const minorIllnessCodec = obj<NonNullable<Rikishi["minorIllness"]>>()({
  type: str,
  weeksRemaining: num,
  onsetYear: num,
  onsetMonth: num,
});

const medicalCertificateCodec = obj<NonNullable<Rikishi["medicalCertificate"]>>()({
  injury: str,
  severity: str,
  treatmentWeeks: num,
  submittedDate: num,
});

const divisionRecordsCodec = obj<Rikishi["divisionRecords"]>()({
  makuuchi: winLossCodec,
  juryo: winLossCodec,
  makushita: winLossCodec,
  sandanme: winLossCodec,
  jonidan: winLossCodec,
  jonokuchi: winLossCodec,
});

const dayResultCodec = obj<DayResult>()({
  day: num,
  outcome: enumOf(["win", "loss", "absence", "draw"] as const),
  drawType: optStr,
  isKinboshi: optBool,
  isGinboshi: optBool,
  opponentId: optStr,
  kimarite: optStr,
});

const snapshotPrizesCodec = obj<CareerSnapshot["specialPrizes"]>()({
  shukunsho: bool,
  kantosho: bool,
  ginosho: bool,
});

/**
 * Canonical momentum codec — inclusive [-5,+5] range validation at BOTH encode
 * and decode. Within save version 1.28.0 out-of-band momentum is corruption,
 * not data to repair: rejects with the exact path, never clamps.
 */
const momentumValueCodec: Codec<number> = boundedNum(MOMENTUM_MIN, MOMENTUM_MAX);

const careerSnapshotCodec = obj<CareerSnapshot>()({
  id: str,
  bashoId: str,
  year: num,
  month: num,
  bashoName: str,
  rank: rankCodec,
  division: divisionCodec,
  rankNumber: num,
  side: sideCodec,
  wins: num,
  losses: num,
  absences: num,
  draws: optNum,
  isYusho: bool,
  isJunYusho: bool,
  specialPrizes: snapshotPrizesCodec,
  weight: num,
  momentum: momentumValueCodec,
  stats: opt(rikishiStatsCodec),
  totalEarningsAtBasho: optNum,
  dayResults: opt(arr(dayResultCodec)),
});

const milestoneCodec = obj<Milestone>()({
  id: str,
  type: enumOf([
    "promotion",
    "yusho",
    "special_prize",
    "kinboshi",
    "stats_record",
    "retirement",
    "shikona_change",
    "ozeki_demotion_comeback_yusho",
    "iron_man_streak",
    "origin_first",
  ] as const),
  title: str,
  description: str,
  date: obj<{ year: number; month: number }>()({ year: num, month: num }),
});

const shikonaHistoryEntryCodec = obj<
  NonNullable<Rikishi["shikonaHistory"]>[number]
>()({
  shikona: str,
  fromYear: num,
  toYear: optNum,
});

const pledgeCodec = obj<NonNullable<Rikishi["pledge"]>>()({
  goal: enumOf(["sekitori", "yusho", "perfect_score"] as const),
  madeYear: num,
  madeBasho: str,
});

const heyaHistoryEntryCodec = obj<Rikishi["heyaHistory"][number]>()({
  heyaId: str,
  joinWeek: num,
  leaveWeek: optNum,
});

const rikishiLineageCodec = obj<Rikishi["lineage"]>()({
  ancestralHeyaId: optStr,
  generationalTier: optNum,
  bloodlineTraitId: optStr,
});

const h2hLastMatchCodec = obj<NonNullable<H2HRecord["lastMatch"]>>()({
  winnerId: str,
  kimarite: str,
  bashoId: str,
  day: num,
  year: num,
});

const h2hRecordCodec = obj<H2HRecord>()({
  wins: num,
  losses: num,
  draws: optNum,
  lastMatch: nullable(h2hLastMatchCodec),
  streak: num,
});

const matchResultLogCodec = obj<MatchResultLog>()({
  opponentId: str,
  win: bool,
  draw: optBool,
  kimarite: str,
  bashoId: str,
  day: num,
  year: num,
  division: opt(divisionCodec),
});

const rikishiEconomicsCodec = obj<RikishiEconomics>()({
  cash: num,
  retirementFund: num,
  careerKenshoWon: num,
  kinboshiCount: num,
  totalEarnings: num,
  currentBashoEarnings: num,
  popularity: num,
  mochikyukinLastPayoutMonth: optNum,
  careerEndorsements: optNum,
  careerPatronage: optNum,
});

const careerRecordCodec = obj<NonNullable<Rikishi["careerRecord"]>>()({
  wins: num,
  losses: num,
  yusho: num,
});

const familyPreferencesCodec = obj<CombatProfile["familyPreferences"]>()({
  push: num,
  belt: num,
  trick: num,
  speed: num,
});

const archetypeBehaviorCodec = obj<CombatProfile["archetypeBehavior"]>()({
  tachiaiSpeedBonus: num,
  lateralMovementBonus: num,
  edgeEscapeBonus: num,
  beltTorqueBonus: num,
  pushVelocityBonus: num,
});

const bodyTypeBehaviorCodec = obj<NonNullable<CombatProfile["bodyTypeBehavior"]>>()({
  pushVelocityBonus: num,
  lateralMovementBonus: num,
  beltTorqueBonus: num,
  tachiaiSpeedBonus: num,
  edgeFinishBonus: optNum,
});

const combatProfileCodec = obj<CombatProfile>()({
  archetype: archetypeCodec,
  familyPreferences: familyPreferencesCodec,
  preferredGrip: enumOf(["migi", "hidari", "none"] as const),
  preferredGripDepth: enumOf(["maemitsu", "deep", "standard"] as const),
  statModifiers: rec(num),
  favoredKimarite: opt(arr(str)),
  counterFamily: enumOf(["push", "belt", "trick", "speed"] as const),
  archetypeBehavior: archetypeBehaviorCodec,
  bodyTypeBehavior: opt(bodyTypeBehaviorCodec),
});

const potentialCodec = obj<NonNullable<Rikishi["potential"]>>()({
  stats: rikishiStatsCodec,
  heightCm: num,
  weightKg: num,
  developmentSpeed: num,
  peakAgeOffset: num,
  ceilingFraction: num,
  bustFraction: optNum,
  eliteCeiling: optBool,
  injuryDerailment: optNum,
  profile: enumOf(["prodigy", "standard", "late_bloomer", "journeyman", "early_peaker"] as const),
});

const behaviorCodec = obj<RikishiBehavior>()({
  discipline: num,
  mediaSavvy: num,
  stress: num,
});

const agencyCodec = obj<RikishiAgencyState>()({
  satisfaction: num,
  restlessness: num,
  loyaltyBand: str,
  deniedCount: num,
  grantedCount: num,
  lastRequestWeek: optNum,
  lastEvaluatedWeek: optNum,
  lastDeniedWeek: optNum,
});

const currentBashoRecordCodec = obj<NonNullable<Rikishi["currentBashoRecord"]>>()({
  wins: num,
  losses: num,
  draws: optNum,
});

const currentInjuryCodec = obj<NonNullable<Rikishi["currentInjury"]>>()({
  id: str,
  severity: str,
  area: str,
  type: str,
  weeksOut: num,
  weekOccurred: num,
});

const oversleptCodec = obj<NonNullable<Rikishi["oversleptBasho"]>>()({
  bashoName: str,
  day: num,
  year: num,
});

const weightJourneyCodec = obj<NonNullable<Rikishi["weightJourney"]>>()({
  targetKg: num,
  progressKg: num,
  stalled: bool,
  phases: arr(str),
  startWeight: optNum,
});

const quirksCodec = obj<NonNullable<Rikishi["quirks"]>>()({
  poorEyesight: optBool,
  glasses: opt(
    obj<{ style: string; acquiredBasho: string }>()({
      style: str,
      acquiredBasho: str,
    })
  ),
});

const careerHighlightCodec = obj<NonNullable<Rikishi["careerHighlights"]>[number]>()({
  type: enumOf([
    "debut_win",
    "seven_seven_win",
    "upset_over_elite",
    "yusho",
    "playoff_win",
    "kinboshi",
    "rivalry_defining",
  ] as const),
  basho: str,
  opponent: optStr,
  description: str,
});

const archetypeHistoryEntryCodec = obj<
  NonNullable<Rikishi["archetypeHistory"]>[number]
>()({
  archetype: archetypeCodec,
  year: num,
});

// ---------------------------------------------------------------------------
// Rikishi — the top-level spec
// ---------------------------------------------------------------------------

export const rikishiCodec = obj<Rikishi>()({
  mentorId: optStr,
  menteeIds: opt(arr(str)),
  id: str,
  shikona: str,
  realName: optStr,
  heyaId: str,
  inCustodyOf: optStr,
  nationality: str,
  birthYear: num,
  birthMonth: optNum,
  birthDay: optNum,
  origin: optStr,
  personId: optStr,
  debutYear: optNum,
  siblingIds: opt(arr(str)),
  siblingPersonIds: opt(arr(str)),
  schoolOrigin: optStr,
  practicePartners: opt(arr(str)),
  height: num,
  weight: num,
  momentum: momentumValueCodec,
  fatigue: num,
  isRetired: optBool,
  retirementYear: optNum,
  retirementReason: optStr,
  injured: bool,
  injuryWeeksRemaining: num,
  injuryStatus: opt(injuryStatusCodec),
  isKyujo: bool,
  isMaezumo: optBool,
  isTrainee: optBool,
  traineeSinceYear: optNum,
  isEphemeralMaezumo: optBool,
  isBanzukeGai: optBool,
  banzukeGaiReason: opt(enumOf(["kyujo", "overflow"] as const)),
  kyujoReason: opt(enumOf(["voluntary", "injury", "personal", "illness", "intai"] as const)),
  pendingIntaiReason: optStr,
  seriousIllness: opt(seriousIllnessCodec),
  minorIllness: opt(minorIllnessCodec),
  deceased: opt(literal(true)),
  deceasedYear: optNum,
  medicalCertificate: opt(medicalCertificateCodec),
  consecutiveExtremeWeeks: optNum,
  style: styleCodec,
  trainingFocus: optStr,
  combatProfile: combatProfileCodec,
  archetypeEvidence: archetypeEvidenceCodec,
  division: divisionCodec,
  rank: rankCodec,
  rankNumber: optNum,
  side: sideCodec,
  careerWins: num,
  careerLosses: num,
  careerAbsences: num,
  makuuchiWins: num,
  divisionRecords: divisionRecordsCodec,
  consecutiveYusho: num,
  consecutiveStrongOzeki: optNum,
  consecutiveMakeKoshi: optNum,
  consecutiveKachiKoshi: optNum,
  consecutiveKyujo: optNum,
  jungyoToursAttended: optNum,
  consecutiveJungyoAbsences: optNum,
  consecutiveBashoFought: optNum,
  careerBashoCount: optNum,
  makuuchiDebutBashoCount: optNum,
  sekitoriDebutBashoCount: optNum,
  firstFromOriginThisBasho: optBool,
  councilWarnings: optNum,
  pressureScore: optNum,
  wasDemotedFromOzeki: optBool,
  absentFinalDay: optBool,
  kihakuIsenScore: optNum,
  isSonOfStablemaster: optBool,
  dohyoIriStyle: opt(enumOf(["unryu", "shiranui"] as const)),
  tachimochiId: optStr,
  tsuyuharaiId: optStr,
  tsukebitoIds: opt(arr(str)),
  tsukebitoPlayerSet: optBool,
  maezumoCompleted: optBool,
  sekiwakeThreeBashoWins: optNum,
  careerHistory: arr(careerSnapshotCodec),
  careerPeakRank: opt(rankCodec),
  careerPeakYear: optNum,
  careerPeakDivision: opt(divisionCodec),
  sanyakuBashoCount: optNum,
  makuuchiBashoCount: optNum,
  sekitoriBashoCount: optNum,
  careerPeakCA: optNum,
  kanrekiDohyoIriPerformed: optBool,
  milestones: opt(arr(milestoneCodec)),
  shikonaHistory: opt(arr(shikonaHistoryEntryCodec)),
  shikonaInheritedFrom: optStr,
  pledge: opt(pledgeCodec),
  heyaHistory: arr(heyaHistoryEntryCodec),
  lineage: rikishiLineageCodec,
  h2h: rec(h2hRecordCodec),
  history: arr(matchResultLogCodec),
  diet: opt(dietCodec),
  effortLevel: opt(enumOf(["light", "standard", "hard"] as const)),
  // Cached kimarite→wins tally, documented as "rebuilt on read" in the type —
  // persisted conservatively (exclusion would need a rebuild-on-load proof
  // across every consumer). Ratchet candidate for the derived-field policy.
  kimariteWins: opt(rec(num)),
  favoredKimarite: arr(str),
  weakAgainstStyles: arr(styleCodec),
  economics: opt(rikishiEconomicsCodec),
  name: optStr,
  stats: rikishiStatsCodec,
  careerRecord: opt(careerRecordCodec),
  // RikishiCareerRecord — almanac aggregation blob; shallow depth decision.
  almanacRecord: opt(opaque()),
  avatarConfig: excluded("derived from stable id — rebuilt on load by ensureAvatarIdentities"),
  personalityTraits: arr(str),
  condition: num,
  motivation: num,
  behavior: behaviorCodec,
  pressPersona: optStr,
  agency: opt(agencyCodec),
  transferListed: optBool,
  motivationCap: optNum,
  motivationCapWeeks: optNum,
  talentSeed: optNum,
  potential: opt(potentialCodec),
  isPlayer: optBool,
  currentBashoWins: optNum,
  currentBashoLosses: optNum,
  currentBashoDraws: optNum,
  currentBashoRecord: opt(currentBashoRecordCodec),
  currentWinStreak: optNum,
  currentLossStreak: optNum,
  // RikishiDescriptor — UI hysteresis display cache derived by tickDaily.
  // Persisted as written today; a stronger derived-field policy would exclude
  // and recompute — flagged as a ratchet candidate, not silently tolerated.
  descriptor: opt(opaque()),
  currentInjury: opt(currentInjuryCodec),
  durability: optNum,
  recentlyReturnedFromInjury: optBool,
  sanyakuPromotionThisBasho: optBool,
  marketability: optNum,
  // KeshoMawashi / YokozunaTsuna — deep itemization type trees (457 lines of
  // type definitions); shallow depth decision. Ratchet candidates.
  keshoMawashi: opt(opaque()),
  yokozunaTsuna: opt(opaque()),
  joinedHeyaDate: optStr,
  citizenshipStatus: opt(enumOf(["native", "foreign", "naturalized", "dual"] as const)),
  bodyType: opt(enumOf(["tower", "barrel", "compact", "lanky"] as const)),
  backstory: optStr,
  archetypeHistory: opt(arr(archetypeHistoryEntryCodec)),
  declinePhase: opt(
    enumOf(["pre-peak", "peak", "early-decline", "late-decline", "twilight"] as const)
  ),
  consecutiveStrongSekiwake: optNum,
  oversleptBasho: opt(oversleptCodec),
  interventionUsedThisBasho: optBool,
  frozeUp: optBool,
  weightJourney: opt(weightJourneyCodec),
  preSumoBackground: opt(
    enumOf(["gymnast", "judoka", "baseball", "soccer", "wrestler", "track", "none"] as const)
  ),
  quirks: opt(quirksCodec),
  careerHighlights: opt(arr(careerHighlightCodec)),
  postRetirementPath: opt(
    enumOf(["oyakata", "media_pundit", "sumo_school_coach", "leave_sumo_world"] as const)
  ),
  recruitmentCohortId: optStr,
  shikonaConferredEarly: optBool,
});

const careerYearAggregateCodec = obj<CareerYearAggregate>()({
  year: num,
  division: divisionCodec,
  rank: rankCodec,
  wins: num,
  losses: num,
  yusho: num,
  junYusho: num,
  sansho: num,
});

// ---------------------------------------------------------------------------
// RetiredRikishiSummary + the historicalRikishi union
// ---------------------------------------------------------------------------

export const retiredRikishiSummaryCodec = obj<RetiredRikishiSummary>()({
  id: str,
  shikona: str,
  birthYear: num,
  debutYear: optNum,
  heyaId: str,
  origin: optStr,
  personId: optStr,
  avatarConfig: excluded("derived from stable id — rebuilt on load by ensureAvatarIdentities"),
  nationality: optStr,
  weight: optNum,
  careerWins: num,
  careerLosses: num,
  yushoCount: num,
  junYushoCount: num,
  sanshoCount: num,
  kinboshiCount: num,
  totalEarnings: num,
  peakRank: rankCodec,
  peakRankYear: num,
  peakDivision: divisionCodec,
  sanyakuBashoCount: optNum,
  makuuchiBashoCount: optNum,
  sekitoriBashoCount: optNum,
  retirementYear: num,
  retirementReason: str,
  isRetired: literal(true),
  deceased: opt(literal(true)),
  deathYear: optNum,
  peakAbility: optNum,
  potentialAbility: optNum,
  yearlyAggregates: arr(careerYearAggregateCodec),
  lineage: opt(rikishiLineageCodec),
  bloodlineTraitId: optStr,
  isSummary: literal(true),
});

/**
 * historicalRikishi entries are either full Rikishi records (recent retirees,
 * cold-storage archival) or compressed RetiredRikishiSummary objects. The
 * summary is tried first — it is the more specific shape; full rikishi carry
 * dozens of additional required keys the summary lacks.
 */
export const historicalRikishiEntryCodec = union<Rikishi | RetiredRikishiSummary>(
  [retiredRikishiSummaryCodec, rikishiCodec],
  "historicalRikishiEntry"
);
