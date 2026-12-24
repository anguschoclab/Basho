// codec/entities.ts
// =======================================================
// Entity codecs — person identities, staff, oyakata, heya, lineage.
// Every spec is compile-enforced exhaustive over its type. Validation-depth
// decisions are documented inline: `opaque()` marks deliberately shallow
// pass-through for complex structural blobs (ratchet candidates, never a
// coverage gap — the field IS accounted for and round-trips exactly).
// =======================================================

import {
  arr,
  bool,
  enumOf,
  excluded,
  num,
  obj,
  opaque,
  opt,
  rec,
  str,
} from "@/engine/persistence/codec/core";
import type { Codec } from "@/engine/persistence/codec/core";
import { civilDateCodec, optBool, optNum, optStr } from "@/engine/persistence/codec/shared";
import type {
  FamilyRelation,
  PersonBirthPlace,
  PersonBirthTime,
  PersonCulturalProfile,
  PersonIdentity,
} from "@/engine/types/person";
import type { Staff, StaffCompetenceBands } from "@/engine/types/staff";
import type { Oyakata, OyakataTraits } from "@/engine/types/oyakata";
import type { ForeignAcademy, Heya } from "@/engine/types/heya";
import type { ClosedHeyaRecord } from "@/engine/types/world";
import type { LineageEdge } from "@/engine/legacy/lineage";
import type { HistoricalOyakata } from "@/engine/types/history";
import type { BashoName } from "@/engine/types/basho";

// ---------------------------------------------------------------------------
// PersonIdentity
// ---------------------------------------------------------------------------

const birthPlaceCodec = obj<PersonBirthPlace>()({
  country: str,
  region: optStr,
  city: optStr,
  latitude: optNum,
  longitude: optNum,
  timeZoneOffsetMinutes: num,
  precision: enumOf(["exact", "city", "region", "country"] as const),
});

const birthTimeCodec = obj<PersonBirthTime>()({
  hour: num,
  minute: num,
  precision: enumOf(["exact", "approximate"] as const),
});

const culturalProfileCodec = obj<PersonCulturalProfile>()({
  belief: rec(num),
  ritualAffinity: num,
  omenSensitivity: num,
  reassuranceResponse: num,
  socialConformity: num,
});

const familyRelationCodec = obj<FamilyRelation>()({
  personId: str,
  relation: enumOf(["father", "mother", "spouse", "child", "sibling"] as const),
});

export const personIdentityCodec = obj<PersonIdentity>()({
  id: str,
  displayName: optStr,
  familyRelations: opt(arr(familyRelationCodec)),
  birthDate: civilDateCodec,
  birthTime: opt(birthTimeCodec),
  birthPlace: birthPlaceCodec,
  birthPlacePrecision: enumOf(["unknown", "region", "exact"] as const),
  sex: enumOf(["male", "female", "unspecified"] as const),
  bloodType: enumOf(["A", "B", "O", "AB"] as const),
  culturalProfile: culturalProfileCodec,
  provenance: enumOf(["generated", "historical", "player"] as const),
});

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

const competenceBandsCodec = obj<StaffCompetenceBands>()({
  primary: enumOf([
    "feeble",
    "limited",
    "serviceable",
    "strong",
    "great",
    "dominant",
    "monstrous",
  ] as const),
  secondary: opt(
    enumOf(["feeble", "limited", "serviceable", "strong", "great", "dominant", "monstrous"] as const)
  ),
});

export const staffCodec = obj<Staff>()({
  id: str,
  heyaId: str,
  personId: optStr,
  name: str,
  role: enumOf([
    "oyakata",
    "assistant_oyakata",
    "technique_coach",
    "conditioning_coach",
    "nutritionist",
    "medical_staff",
    "scout",
    "administrator",
  ] as const),
  age: num,
  careerPhase: enumOf(["apprentice", "established", "senior", "declining", "retired"] as const),
  reputationBand: enumOf(["unknown", "questionable", "respected", "renowned", "legendary"] as const),
  loyaltyBand: enumOf(["mercenary", "wavering", "stable", "devoted", "unshakable"] as const),
  competenceBands: competenceBandsCodec,
  fatigue: num,
  morale: num,
  scandalExposure: num,
  yearsAtBeya: num,
  priorAffiliations: arr(str),
  successorEligible: bool,
  avatarConfig: excluded("derived from stable id — rebuilt on load by ensureAvatarIdentities"),
  wageYen: optNum,
  contractEndYear: optNum,
  skill: optNum,
});

// ---------------------------------------------------------------------------
// Oyakata
// ---------------------------------------------------------------------------

const oyakataTraitsCodec = obj<OyakataTraits>()({
  ambition: num,
  patience: num,
  risk: num,
  tradition: num,
  compassion: num,
});

const oyakataTenureCodec = obj<NonNullable<Oyakata["tenure"]>>()({
  startedYear: num,
  bashoServed: num,
  championships: num,
  sekitoriProduced: num,
  sanyakuProduced: num,
  ozekiProduced: num,
  yokozunaProduced: num,
  insolvencyEvents: num,
  majorScandals: num,
  forcedMergers: num,
  boardSeatsWon: optNum,
});

const managerFlagsCodec = obj<NonNullable<Oyakata["managerFlags"]>>()({
  welfareHawk: optBool,
  disciplineHawk: optBool,
  publicityHawk: optBool,
  nepotist: optBool,
});

export const oyakataCodec = obj<Oyakata>()({
  id: str,
  heyaId: str,
  name: str,
  shikona: str,
  age: num,
  archetype: enumOf([
    "traditionalist",
    "scientist",
    "gambler",
    "nurturer",
    "tyrant",
    "strategist",
    "strict",
    "indulgent",
  ] as const),
  traits: oyakataTraitsCodec,
  personId: optStr,
  formerShikona: optStr,
  formerRikishiId: optStr,
  backstoryId: optStr,
  highestRank: optStr,
  yearsInCharge: num,
  stats: opt(
    obj<{ scouting: number; training: number; politics: number }>()({
      scouting: num,
      training: num,
      politics: num,
    })
  ),
  personality: optStr,
  mood: opt(
    enumOf([
      "content",
      "determined",
      "anxious",
      "frustrated",
      "furious",
      "obsessed",
      "defeated",
      "inspired",
    ] as const)
  ),
  quirks: opt(arr(str)),
  avatarConfig: excluded("derived from stable id — rebuilt on load by ensureAvatarIdentities"),
  isEmeritus: optBool,
  weight: optNum,
  elderStatus: opt(
    enumOf(["toshiyori", "jun_toshiyori", "ichidai_toshiyori", "sanyo"] as const)
  ),
  elderExpiryYear: optNum,
  sanyoExpiryYear: optNum,
  grudges: opt(arr(str)),
  temperament: opt(enumOf(["Stoic", "Volatile", "Vindictive"] as const)),
  successorCandidateId: optStr,
  successionReadiness: opt(enumOf(["stable", "transitioning", "mandatory"] as const)),
  retirementYear: optNum,
  tenure: opt(oyakataTenureCodec),
  isCaretaker: optBool,
  managerFlags: opt(managerFlagsCodec),
  // OyakataMemory — the skeptical-memory AI blob (plans, opponent models,
  // decision history). Deeply nested actor-state; shallow pass-through by
  // deliberate depth decision. Ratchet candidate.
  memory: opt(opaque<NonNullable<Oyakata["memory"]>>()),
});

// ---------------------------------------------------------------------------
// Heya
// ---------------------------------------------------------------------------

const foreignAcademyCodec = obj<ForeignAcademy>()({
  region: str,
  builtAtYear: num,
  builtAtWeek: num,
  candidateQualityBonus: num,
});

const heyaFacilitiesCodec = obj<Heya["facilities"]>()({
  training: num,
  recovery: num,
  nutrition: num,
});

const heyaRiskCodec = obj<Heya["riskIndicators"]>()({
  financial: bool,
  governance: bool,
  rivalry: bool,
  welfare: optBool,
});

const constructionEntryCodec = obj<NonNullable<Heya["constructionQueue"]>[number]>()({
  facilityId: str,
  completionYear: num,
  completionBasho: str,
  level: num,
});

const staffPostCodec = obj<{ slots: number; filledIds: string[] }>()({
  slots: num,
  filledIds: arr(str),
});

const ledgerEntryCodec = obj<NonNullable<Heya["ledger"]>[number]>()({
  amount: num,
  description: str,
  category: str,
  date: opt(
    obj<{ year: number; month: number; week?: number }>()({
      year: num,
      month: num,
      week: optNum,
    })
  ),
});

const historicalOyakataCodec = obj<HistoricalOyakata>()({
  oyakataId: str,
  name: str,
  generation: num,
  startYear: num,
  endYear: optNum,
  // OyakataAchievements — trophy-case record blob; shallow depth decision.
  achievements: opaque<HistoricalOyakata["achievements"]>(),
  notes: optStr,
});

const custodyCodec = obj<NonNullable<Heya["custodyStatus"]>>()({
  hostHeyaId: str,
  sinceYear: num,
});

const legacyModifierCodec = obj<NonNullable<Heya["legacyModifier"]>>()({
  planFamilyBias: optStr,
  bashoRemaining: num,
});

/**
 * The heya spec — exported so ClosedHeyaRecord (which extends Heya) can
 * compose exactly. Depth decisions:
 *  - infrastructure/welfareState/activeLoans/governanceHistory/trainingState/
 *    activeCrisis/dynasty/trainingPhilosophy/youthAcademy — complex structural
 *    blobs, shallow pass-through (ratchet candidates).
 */
export const heyaSpec = {
  id: str,
  name: str,
  nameJa: optStr,
  oyakataId: str,
  brandIdentityId: optStr,
  koenkaiId: optStr,
  staffIds: opt(arr(str)),
  staffPosts: opt(rec(staffPostCodec)),
  staffHireSeq: optNum,
  stipendAdvanceMonth: optNum,
  rikishiIds: opt(arr(str)),
  infrastructure: opt(rec(opaque())),
  constructionQueue: opt(arr(constructionEntryCodec)),
  statureBand: str,
  prestigeBand: str,
  facilitiesBand: str,
  koenkaiBand: str,
  runwayBand: str,
  reputation: num,
  prestige: num,
  funds: num,
  activeLoans: opt(arr(opaque())),
  scandalScore: num,
  scandalReviewStrikes: optNum,
  governanceStatus: enumOf(["good_standing", "warning", "probation", "sanctioned"] as const),
  governanceHistory: opt(arr(opaque())),
  gomenfudaByYear: opt(rec(num)),
  welfareState: opt(opaque()),
  facilities: heyaFacilitiesCodec,
  riskIndicators: heyaRiskCodec,
  trainingState: opt(opaque()),
  activeCrisis: opt(opaque()),
  descriptor: optStr,
  ichimon: optStr,
  rosterTarget: optNum,
  absorbedRikishiIds: opt(arr(str)),
  grandfatheredForeignCount: optNum,
  custodyStatus: opt(custodyCodec),
  hadForeigner: optBool,
  politicalCapital: optNum,
  location: optStr,
  lineage: arr(historicalOyakataCodec),
  historicalYusho: num,
  branchedFromHeyaId: optStr,
  foundedYear: optNum,
  foundedDate: opt(civilDateCodec),
  foundingProvenance: opt(
    enumOf(["genesis_fictional", "in_game_branch", "in_game_founding"] as const)
  ),
  shikonaPrefix: optStr,
  ledger: opt(arr(ledgerEntryCodec)),
  travelAllowanceTotal: optNum,
  mochikyukinTotal: optNum,
  dynasty: opt(arr(opaque())),
  trainingPhilosophy: opt(opaque()),
  legacyTier: opt(enumOf(["emerging", "established", "dynasty", "legend"] as const)),
  regionalPresence: opt(rec(num)),
  foreignAcademies: opt(arr(foreignAcademyCodec)),
  youthAcademy: opt(opaque()),
  jungyoOptOut: optBool,
  consecutiveUnderperformanceBasho: optNum,
  legacyModifier: opt(legacyModifierCodec),
} as const;

export const heyaCodec = obj<Heya>()({ ...heyaSpec });

export const closedHeyaCodec: Codec<ClosedHeyaRecord> = obj<ClosedHeyaRecord>()({
  ...heyaSpec,
  closedAtYear: num,
  closedAtBasho: opt(
    enumOf(["hatsu", "haru", "natsu", "nagoya", "aki", "kyushu"] as const) as Codec<BashoName>
  ),
  mergedInto: optStr,
  closureReason: optStr,
});

// ---------------------------------------------------------------------------
// Lineage
// ---------------------------------------------------------------------------

export const lineageEdgeCodec = obj<LineageEdge>()({
  mentorId: str,
  menteeId: str,
  sinceYear: num,
  sinceWeek: num,
});
