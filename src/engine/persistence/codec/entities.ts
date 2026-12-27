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
  boundedNum,
  enumOf,
  excluded,
  fail,
  num,
  obj,
  opaque,
  opt,
  rec,
  str,
  typeName,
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
import type { Oyakata, ManagerTraits, ManagerQuirkId } from "@/engine/types/oyakata";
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

const trait01 = boundedNum(0, 1);

const oyakataTraitsCodec = obj<ManagerTraits>()({
  riskTolerance: trait01,
  patience: trait01,
  pipelineBias: trait01,
  starBias: trait01,
  recoveryBias: trait01,
  identityRigidity: trait01,
  financeDiscipline: trait01,
  facilityAmbition: trait01,
  scoutingConfidence: trait01,
  upsideChasing: trait01,
  varianceAversion: trait01,
  loyalty: trait01,
  foreignSlotAggression: trait01,
  dualCitizenPreference: trait01,
  governanceDeference: trait01,
  welfareSensitivity: trait01,
});

const managerQuirkCodec = enumOf([
  "old_school_stickler",
  "gamblers_instinct",
  "welfare_hawk",
  "discipline_hawk",
  "media_operator",
  "sleeper_scout",
  "nepotist",
  "weight_cutter",
  "keiko_romantic",
  "cold_pragmatist",
  "family_first",
  "numbers_guy",
  "foreign_talent_believer",
  "domestic_only_traditionalist",
  "regional_loyalist",
  "contrarian",
  "injury_paranoid",
  "prospect_hoarder",
  "facility_maximalist",
] as const);

/** Quirks array with the C1 generation invariant: exactly 1–2 unique entries. */
const quirksCodec: Codec<ManagerQuirkId[]> = {
  encode: (v, path) => {
    if (!Array.isArray(v) || v.length < 1 || v.length > 2) {
      fail(path, `quirks must be length 1–2 at encode, got ${Array.isArray(v) ? v.length : typeName(v)}`);
    }
    if (new Set(v).size !== v.length) fail(path, `quirks must be unique at encode`);
    return arr(managerQuirkCodec).encode(v, path);
  },
  decode: (json, path) => {
    const out = arr(managerQuirkCodec).decode(json, path);
    if (out.length < 1 || out.length > 2) {
      fail(path, `quirks must be length 1–2, got ${out.length}`);
    }
    if (new Set(out).size !== out.length) fail(path, `quirks must be unique`);
    return out;
  },
};

const oyakataTenureCodec = obj<NonNullable<Oyakata["tenure"]>>()({
  startedYear: num,
  startedWeek: num,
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
  mood: enumOf([
    "content",
    "determined",
    "anxious",
    "frustrated",
    "furious",
    "obsessed",
    "defeated",
    "inspired",
  ] as const),
  quirks: quirksCodec,
  rivalrySensitivity: boundedNum(0, 1),
  avatarConfig: excluded("derived from stable id — rebuilt on load by ensureAvatarIdentities"),
  isEmeritus: optBool,
  weight: optNum,
  elderStatus: opt(
    enumOf(["toshiyori", "jun_toshiyori", "ichidai_toshiyori", "sanyo"] as const)
  ),
  elderExpiryYear: optNum,
  sanyoExpiryYear: optNum,
  grudges: opt(arr(str)),
  successorCandidateId: optStr,
  successionReadiness: opt(enumOf(["stable", "transitioning", "mandatory"] as const)),
  retirementYear: optNum,
  tenure: opt(oyakataTenureCodec),
  isCaretaker: optBool,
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
  staffLoyaltyInertia: optNum,
  culturalMomentum: optNum,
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
  factionObligation: opt(
    obj<NonNullable<Heya["factionObligation"]>>()({
      capitalDebt: num,
      amortizePerMonth: num,
      monthsRemaining: num,
      favorOwed: bool,
      favorExpiresWeek: num,
    })
  ),
  sponsorDriveFatigueMonthsRemaining: optNum,
  makuuchiDebutStreak: opt(
    obj<NonNullable<Heya["makuuchiDebutStreak"]>>()({
      count: num,
      lastBashoId: str,
    })
  ),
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
