import type { InjuryType, InjurySeverity, InjuryBodyArea } from "@/engine/health/BodyDefinitions";
/**
 * Rikishi Types
 */

import type { Id } from "@/engine/types/common";
import type { AvatarConfig } from "@/engine/types/avatar";
import type { Style, KimariteId, CombatProfile, CombatArchetype } from "@/engine/types/combat";
export type { Style, KimariteId } from "@/engine/types/combat";

import type { RikishiDescriptor } from "@/engine/narrative/descriptorBands";
import type { Division, Rank, Side } from "@/engine/types/banzuke";
import type { H2HRecord, MatchResultLog } from "@/engine/types/records";
import type { RikishiEconomics } from "@/engine/types/economy";
import type { RikishiBehavior, PressPersona } from "@/engine/types/media";
import type { CareerSnapshot, Milestone } from "@/engine/types/history";
import type { RikishiCareerRecord } from "@/engine/almanac/types";

/** Log of tactical success/failure during a basho. */
export type AttributeKey = "power" | "speed" | "balance" | "technique";

export interface ArchetypeEvidence {
  push: { success: number; fail: number };
  grapple: { success: number; fail: number };
  evade: { success: number; fail: number };
}

/** Career achievements and prestige ledger. */
export interface RikishiAchievements {
  kinboshiEarned: number; // Gold Stars (v Yokozuna)
  ginboshiEarned: number; // Silver Stars (v Ozeki)
  kinboshiConceded: number; // For Yokozuna: times beaten by Maegashira
  ginboshiConceded: number; // For Ozeki: times beaten by Maegashira
  specialPrizes: {
    shukunSho: number; // Outstanding Performance
    kantoSho: number; // Fighting Spirit
    ginoSho: number; // Technique
  };
  mochikyukinPoints: number; // Cumulative bonus points for sekitori
}

export type NumericStat =
  | "power"
  | "technique"
  | "speed"
  | "weight"
  | "stamina"
  | "mental"
  | "adaptability"
  | "balance"
  | "aggression"
  | "experience";

export function isNumericStat(key: string): key is NumericStat {
  return [
    "power",
    "technique",
    "speed",
    "weight",
    "stamina",
    "mental",
    "adaptability",
    "balance",
    "aggression",
    "experience",
  ].includes(key);
}

/** Defines the structure for rikishi stats. */
export interface RikishiStats {
  power: number;
  technique: number;
  speed: number;
  weight: number;
  stamina: number;
  mental: number;
  adaptability: number;
  balance: number;
  aggression: number;
  experience: number;
  /** Body height in cm — populated at generation and grown by WeightJourney;
   *  optional because legacy saves and mocks may omit it. */
  height?: number;
  specialPrizes?: RikishiAchievements["specialPrizes"];
  achievements?: RikishiAchievements; // Career milestone record, not a trainable stat
}

/** Defines the structure for rikishi. */
export interface Rikishi {
  mentorId?: Id;
  menteeIds?: Id[];
  id: Id;
  shikona: string;
  realName?: string;
  heyaId: Id;
  /**
   * WS-5 — while set, the rikishi's home heya is suspended and he trains
   * under this supervising stable (disciplinary azukari custody).
   */
  inCustodyOf?: Id;
  nationality: string;
  birthYear: number;
  birthMonth?: number;
  birthDay?: number;
  origin?: string;
  /** Canonical person identity shared across scouting, active career, retirement, and later roles. */
  personId?: string;
  /** Year of professional debut (jonokuchi entry). Backfilled at load if absent. */
  debutYear?: number;

  /** Sibling rikishi ids (kyodai). Siblings never meet on the dohyo. */
  siblingIds?: Id[];
  /** Canonical person ids of sibling rikishi — the family-network graph keys
   * parent entities off this set so kyodai share one family, not parallel ones. */
  siblingPersonIds?: string[];
  /** Amateur school the rikishi came from (high school / university sumo program). */
  schoolOrigin?: string;
  /** Cross-heya keiko partners (degeiko / amateur-days practice). */
  practicePartners?: Id[];

  height: number;
  weight: number;

  /** Tournament-form integrator on the canonical [-5,+5] scale; neutral 0. */
  momentum: number;
  fatigue: number;

  isRetired?: boolean;
  retirementYear?: number;
  retirementReason?: string;

  injured: boolean;
  injuryWeeksRemaining: number;
  injuryStatus?: {
    type: InjuryType;
    isInjured?: boolean;
    severity: InjurySeverity;
    location?: InjuryBodyArea;
    weeksRemaining: number;
    weeksToHeal?: number;
    /** Phase 5: Overtraining & Burnout tracking */
    isEmergentProdigy?: boolean;
    consecutiveExtremeWeeks?: number; // 0-3: leads to burnout crash
  };
  isKyujo: boolean; // Separate from injured - voluntary withdrawal
  /**
   * W L — ephemeral maezumo (unranked preliminary) entrant minted to fill an
   * odd jonokuchi card. Excluded from division rosters, performance publish,
   * and career records; only ever appears via explicit cross-division callup.
   */
  isMaezumo?: boolean;
  /**
   * §3 maezumo — true only for minted filler entrants (never on the heya
   * roster). Real shin-deshi carry `isMaezumo` without this flag until they
   * graduate onto the jonokuchi banzuke.
   */
  isEphemeralMaezumo?: boolean;
  /**
   * §3 banzuke-gai — dropped off the printed banzuke after a full-absence
   * (0-0-7 kyujo) jonokuchi basho or division slot overflow. Re-enters
   * through maezumo when healthy.
   */
  isBanzukeGai?: boolean;
  banzukeGaiReason?: "kyujo" | "overflow";
  kyujoReason?: "voluntary" | "injury" | "personal" | "illness" | "intai";
  /**
   * Mid-basho intai announcement (P1) — set when a rikishi publicly announces
   * retirement during a basho (career-ending injury, or an aging sekitori
   * already make-koshi late in the meet). The value is the retirement reason
   * the post-basho batch must honor unconditionally — an announced intai is
   * irrevocable, so the probabilistic re-roll is skipped.
   */
  pendingIntaiReason?: string;
  /**
   * Serious non-injury illness (W AA16) — onset via the weekly health phase,
   * progresses recover → persist → terminal → death. While set the rikishi
   * is kyujo with kyujoReason "illness".
   */
  seriousIllness?: {
    type: string;
    onsetYear: number;
    onsetMonth: number;
    weeksSinceOnset: number;
    terminal?: true;
  };
  /**
   * W AB7 — seasonal minor illness. Never forces kyujo, never touches bout
   * resolution; the only v1 effect is training-growth suspension while
   * weeksRemaining > 0. Cleared entirely (explicit undefined) at expiry.
   */
  minorIllness?: {
    type: string;
    weeksRemaining: number;
    onsetYear: number;
    onsetMonth: number;
  };
  /** Set when the rikishi died in active service — skips oyakata conversion. */
  deceased?: true;
  deceasedYear?: number;
  medicalCertificate?: {
    injury: string;
    severity: string;
    treatmentWeeks: number;
    submittedDate: number;
  };

  /** Phase 5: Overtraining & Burnout tracking */
  consecutiveExtremeWeeks?: number;

  style: Style;
  trainingFocus?: string;
  combatProfile: CombatProfile;

  archetypeEvidence: ArchetypeEvidence;

  division: Division;
  rank: Rank;
  rankNumber?: number;
  side: Side;

  careerWins: number;
  careerLosses: number;
  careerAbsences: number;
  makuuchiWins: number;
  divisionRecords: {
    makuuchi: { wins: number; losses: number };
    juryo: { wins: number; losses: number };
    makushita: { wins: number; losses: number };
    sandanme: { wins: number; losses: number };
    jonidan: { wins: number; losses: number };
    jonokuchi: { wins: number; losses: number };
  };
  consecutiveYusho: number;
  consecutiveStrongOzeki?: number; // Tracks consecutive 12+ win performances at ozeki for yokozuna promotion
  consecutiveMakeKoshi?: number; // Tracks consecutive losing records (make-koshi) for yokozuna retirement pressure
  consecutiveKachiKoshi?: number; // Tracks consecutive winning records (kachi-koshi) for narrative
  consecutiveKyujo?: number; // Tracks consecutive tournaments missed entirely
  /** Cumulative jungyō tours attended (sekitori duty — display stat). */
  jungyoToursAttended?: number;
  /**
   * Consecutive jungyō tours skipped while eligible — only tracked for
   * yokozuna, whose tour presence is a Yokozuna Deliberation Council duty.
   * At JUNGYO_YDC_ABSENCE_THRESHOLD the YDC issues a formal warning.
   */
  consecutiveJungyoAbsences?: number;
  /** Consecutive basho contested with zero absences — the "Iron Man" streak. */
  consecutiveBashoFought?: number;
  /**
   * W AB2 — lifetime count of professional basho entered, absence-inclusive
   * (kyujo tournaments count — matches real "tournaments since debut"
   * record-keeping). Incremented once per publish alongside the iron-man
   * streak but never resets. Absent on legacy/generated veterans — treated
   * as zero from first increment forward, so lifetime records built on it
   * are populated going forward only.
   */
  careerBashoCount?: number;
  /**
   * W AB2 — careerBashoCount at FIRST makuuchi entry, written once at
   * banzuke publish (never overwritten). Drives the fewestBashoToMakuuchi
   * record board. Absent for worldgen veterans and anyone who entered
   * makuuchi before the counter existed.
   */
  makuuchiDebutBashoCount?: number;
  /**
   * W AB2 — careerBashoCount at FIRST sekitori (juryo or makuuchi) entry,
   * write-once. Powers honest "my brother took N basho" pace comparisons —
   * the 6-entry careerHistory window cannot answer this for veterans.
   */
  sekitoriDebutBashoCount?: number;
  /** Set at banzuke publish when this rikishi is the first from his origin to
   *  reach makuuchi or san'yaku — powers the origin-first pre-bout beat. */
  firstFromOriginThisBasho?: boolean;
  councilWarnings?: number; // Number of formal council warnings received (stat debuffs)
  pressureScore?: number; // Internal score tracking sub-par performances for warnings

  /** Set when an Ozeki is demoted to Sekiwake — cleared on comeback yusho */
  wasDemotedFromOzeki?: boolean;
  /** Tracked per-basho; true if rikishi withdrew or was absent on the final day */
  absentFinalDay?: boolean;
  /** 0-100 "clutch fighting spirit" metric derived from bout metrics */
  kihakuIsenScore?: number;
  /** True if this rikishi is the son of the stablemaster */
  isSonOfStablemaster?: boolean;
  /** Dohyo-iri ceremony style assigned on yokozuna promotion */
  dohyoIriStyle?: "unryu" | "shiranui";
  /** Sword-bearer attendant (tachimochi) for yokozuna dohyo-iri */
  tachimochiId?: Id;
  /** Dew-sweeper attendant (tsuyuharai) for yokozuna dohyo-iri */
  tsuyuharaiId?: Id;
  /** IDs of junior rikishi assigned as tsukebito (personal attendants) */
  tsukebitoIds?: Id[];
  /** True when the player has manually set tsukebito — skips auto-assignment */
  tsukebitoPlayerSet?: boolean;
  /** True after the rikishi has completed the maezumo assessment stage */
  maezumoCompleted?: boolean;
  /** Rolling 3-basho win total for sekiwake/komusubi for Ozeki promotion qualification */
  sekiwakeThreeBashoWins?: number;

  careerHistory: CareerSnapshot[];
  /** Lifetime career peak — careerHistory is truncated to the last 6 basho,
   *  so the record alone cannot prove a high-water mark from years ago.
   *  Updated in recordBashoPerformance alongside the truncated window. */
  careerPeakRank?: Rank;
  careerPeakYear?: number;
  careerPeakDivision?: Division;
  /** Lifetime basho counts at sanyaku (Y/O/S/K) and makuuchi — the founding
   *  career bar (12 sanyaku / 25 makuuchi basho) is unreachable from the
   *  6-entry history window, so it must be counted here. */
  sanyakuBashoCount?: number;
  makuuchiBashoCount?: number;
  /** Lifetime basho at sekitori (makuuchi + juryo) — the succession inherit
   *  bar's second leg (20 sekitori basho) is unreachable from the 6-entry
   *  history window, so it counts here like its siblings. */
  sekitoriBashoCount?: number;
  /** Lifetime best CA (0-200) — the bounded history only stores stat
   *  snapshots for the final 6 basho, so the career-peak ability for
   *  retiree verdicts must be tracked incrementally. */
  careerPeakCA?: number;
  /** D27-R1 — denormalized record that the kanreki dohyo-iri ceremony has
   *  been performed for this rikishi. Written at ceremony time (and by the
   *  durable-event aging pass for pre-flag saves) so the ceremony-uniqueness
   *  check survives the ceremony event aging out of the hot log. */
  kanrekiDohyoIriPerformed?: boolean;
  milestones?: Milestone[];
  shikonaHistory?: Array<{ shikona: string; fromYear: number; toYear?: number }>;
  /** W AA12 — the donor shikona this name was inherited from (e.g. the
   *  oyakata father's former ring name, assumed verbatim at sekitori
   *  promotion). Feeds press beats and namesake-expectation narrative. */
  shikonaInheritedFrom?: string;
  /** W AA13 — a public promotion pledge ("I will make sekitori this year").
   *  Honored or expired, it is cleared at the next banzuke publish. */
  pledge?: {
    goal: "sekitori" | "yusho" | "perfect_score";
    madeYear: number;
    madeBasho: string;
  };

  /** Phase 5: Alumni & Legacy tracking */
  heyaHistory: Array<{ heyaId: string; joinWeek: number; leaveWeek?: number }>;
  lineage: {
    ancestralHeyaId?: string;
    generationalTier?: number;
    bloodlineTraitId?: string;
  };

  h2h: Record<string, H2HRecord>;
  history: MatchResultLog[];

  /** P3: per-rikishi diet override (falls back to heya activeDiet). */
  diet?: import("@/engine/types/economy").DietRegimen;
  /** P3: individual training effort — modifies gains and fatigue ceiling. */
  effortLevel?: "light" | "standard" | "hard";
  /** P6: cached kimarite→wins tally derived from `history` (rebuilt on read). */
  kimariteWins?: Record<string, number>;

  favoredKimarite: KimariteId[];
  weakAgainstStyles: Style[];

  economics?: RikishiEconomics;

  name?: string;
  stats: RikishiStats;
  careerRecord?: { wins: number; losses: number; yusho: number };
  almanacRecord?: RikishiCareerRecord;

  avatarConfig?: AvatarConfig; // NEW: Procedural avatar configuration
  personalityTraits: string[];
  condition: number;
  motivation: number;

  behavior: RikishiBehavior;
  pressPersona?: PressPersona;

  /** WS4 — weekly derived agency disposition (satisfaction/restlessness/loyalty). */
  agency?: import("@/engine/npc/agency/types").RikishiAgencyState;
  /** Set when a granted seek_transfer request marks the rikishi as available for transfer. */
  transferListed?: boolean;
  /** Set when a retirement_consideration request was granted — lifecycle may honor it. */

  motivationCap?: number;
  motivationCapWeeks?: number;

  talentSeed?: number;

  /**
   * Hidden Potential Ability ceiling + development profile.
   * Set once at generation/recruitment; drives how CA approaches PA with age.
   */
  potential?: {
    stats: RikishiStats;
    heightCm: number;
    weightKg: number;
    /** 0.6–1.5, higher = faster development toward PA */
    developmentSpeed: number;
    /** -4 to +4, shifts attribute peak ages (prodigies peak early, late bloomers late) */
    peakAgeOffset: number;
    /** Max fraction of PA actually reachable (journeymen < 1.0) */
    ceilingFraction: number;
    /** Hidden bust flag (0.35-0.65) — elite-PA recruits who never develop;
     *  multiplies the reachable ceiling. Only knowable in retrospect. */
    bustFraction?: number;
    /** Generation-time elite ceiling draw — bust-eligible even when the rolled
     *  PA landed below the elite paMean bar (see rollPotential). Persisted so
     *  diagnostics can reconstruct the bust-eligible cohort. */
    eliteCeiling?: boolean;
    /** Cumulative derailment (0<x≤1) from serious injuries — recurring
     *  damage compounds toward a permanently truncated ceiling. */
    injuryDerailment?: number;
    /** Hidden label for narrative/debug — do not expose in UI directly */
    profile: "prodigy" | "standard" | "late_bloomer" | "journeyman" | "early_peaker";
  };

  // Note: legacy archival-pruning fields (isPruned, pruningTier, bashoHistory,
  // pbpLogs, trainingHistory, perceptionHistory, baseStats, currentStats, skills)
  // were removed when the broken tiered-pruning system was replaced by
  // RetiredRikishiSummary + cold-storage archival. See archival.ts.

  // Dynamic properties set by subsystems

  isPlayer?: boolean;

  // Basho tracking (set by tournament simulation)
  currentBashoWins?: number;
  currentBashoLosses?: number;
  currentBashoDraws?: number;
  currentBashoRecord?: { wins: number; losses: number; draws?: number };
  currentWinStreak?: number;
  currentLossStreak?: number;

  // UI hysteresis descriptor (set by tickDaily, consumed by presenters)
  descriptor?: RikishiDescriptor;

  // Current injury details (set by InjuryService via updateRikishiNestedField)
  currentInjury?: {
    id: string;
    severity: InjurySeverity;
    area: InjuryBodyArea;
    type: InjuryType;
    weeksOut: number;
    weekOccurred: number;
  };

  // Used by InjuryService for durability calculation
  durability?: number;

  // Set when a rikishi returns from injury (cleared after one basho)
  recentlyReturnedFromInjury?: boolean;

  // Set when a rikishi is promoted to sanyaku this basho (cleared after one basho)
  sanyakuPromotionThisBasho?: boolean;

  // Fan appeal score, bumped by kinboshi/ginboshi upsets
  marketability?: number;

  // Ceremonial kesho-mawashi (worn by sekitori during dohyo-iri)
  keshoMawashi?: import("@/engine/types/keshoMawashi").KeshoMawashi;

  // Yokozuna ceremonial rope belt (only for yokozuna rank)
  yokozunaTsuna?: import("@/engine/types/keshoMawashi").YokozunaTsuna;

  // Citizenship & Tenure (J1)
  joinedHeyaDate?: string; // ISO year string e.g. "2025"
  citizenshipStatus?: "native" | "foreign" | "naturalized" | "dual";
  /** W AB5 — foreign-slot trainee: signed but waiting for the stable's
   *  foreign slot to free. Excluded from maezumo/banzuke/torikumi and
   *  foreign-slot usage; counts toward roster size; trains at half rate. */
  isTrainee?: boolean;
  /** Year the trainee signed — drives the departure clock + long-wait media. */
  traineeSinceYear?: number;

  // Body type derived from height/weight ratio — affects physics modifiers
  bodyType?: "tower" | "barrel" | "compact" | "lanky";

  // Generated backstory string for narrative enrichment
  backstory?: string;

  // History of archetype changes over career
  archetypeHistory?: Array<{ archetype: CombatArchetype; year: number }>;

  // Career decline phase for narrative context
  declinePhase?: "pre-peak" | "peak" | "early-decline" | "late-decline" | "twilight";

  // Tracks consecutive 11+ win performances at sekiwake/komusubi for ozeki promotion
  consecutiveStrongSekiwake?: number;

  // ── Narrative Feature Expansion Fields ──────────────────────────

  // B1: Oversleeping incident — clears after 6 basho cycles
  oversleptBasho?: { bashoName: string; day: number; year: number };

  // B2: Oyakata mid-basho intervention — cleared at basho start
  interventionUsedThisBasho?: boolean;

  // B12: Freeze-up flag — set when rikishi freezes during bout
  frozeUp?: boolean;

  // B3: Weight gain journey tracking
  weightJourney?: {
    targetKg: number;
    progressKg: number;
    stalled: boolean;
    phases: string[];
    /** Weight (kg) when the journey began — the breakthrough gap is
     *  targetKg - startWeight. Optional for pre-fix journeys (backfilled
     *  from stats.weight, which the bug froze at entry weight). */
    startWeight?: number;
  };

  // B4: Pre-sumo background trait
  preSumoBackground?: "gymnast" | "judoka" | "baseball" | "soccer" | "wrestler" | "track" | "none";

  // B5: Visual quirk
  quirks?: {
    poorEyesight?: boolean;
    glasses?: { style: string; acquiredBasho: string };
  };

  // B7: Career highlight memories
  careerHighlights?: Array<{
    type:
      | "debut_win"
      | "seven_seven_win"
      | "upset_over_elite"
      | "yusho"
      | "playoff_win"
      | "kinboshi"
      | "rivalry_defining";
    basho: string;
    opponent?: Id;
    description: string;
  }>;

  // B8: Post-retirement career path — set at retirement
  postRetirementPath?: "oyakata" | "media_pundit" | "sumo_school_coach" | "leave_sumo_world";

  // B10: Recruitment cohort tracking
  recruitmentCohortId?: string;

  // B11: Fighting name conferred early (before sekitori rank)
  shikonaConferredEarly?: boolean;
}
