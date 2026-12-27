import type { CivilDate } from "@/engine/calendar/civilDate";
/**
 * Heya (Stable) Types
 */

import type { Id } from "@/engine/types/common";
import type {
  StatureBand,
  PrestigeBand,
  FacilitiesBand,
  KoenkaiBandType,
  RunwayBand,
} from "@/engine/types/narrative";
import type {
  GovernanceStatus,
  GovernanceRuling,
  WelfareState,
  Loan,
  IchimonName,
} from "@/engine/types/economy";
import type { HeyaTrainingState } from "@/engine/types/training";
import type { HistoricalOyakata } from "@/engine/types/history";
import type { ActiveCrisis } from "@/engine/types/crises";
import type { InfrastructureState } from "@/engine/types/infrastructure";
import type { DynastyRecord, TrainingPhilosophy } from "@/engine/types/dynasty";

/** Defines the structure for heya. */
export interface Heya {
  id: Id;
  name: string;
  nameJa?: string;
  oyakataId: Id;
  brandIdentityId?: Id; // Reference to HeyaBrandIdentity
  koenkaiId?: Id;
  staffIds?: Id[];
  /** P2: post-based staffing — slots per role and who fills them. */
  staffPosts?: Record<string, { slots: number; filledIds: Id[] }>;
  /**
   * High-water mark for staff id minting (V18). `generateStaff` seeds ids
   * from (heyaId, role, sequence) — sizing the sequence off `staffIds.length`
   * reuses slots after a mid-list removal, re-minting a live member's id and
   * overwriting its entity. The counter only ever increases.
   */
  staffHireSeq?: number;

  /**
   * Month key (year*12+month) of the last `advance_payout` stipend draw
   * (V18). An advance can be drawn once per calendar month — the favor is a
   * draw against the next stipend settlement, not a repeatable payout, so a
   * second redemption inside the same month is rejected outright.
   */
  stipendAdvanceMonth?: number;
  rikishiIds?: Id[];

  /** P2: Discrete stable infrastructure */
  infrastructure?: Record<string, InfrastructureState>;
  constructionQueue?: Array<{
    facilityId: string;
    completionYear: number;
    completionBasho: string;
    level: number;
  }>;

  statureBand: StatureBand;
  prestigeBand: PrestigeBand;
  facilitiesBand: FacilitiesBand;
  koenkaiBand: KoenkaiBandType;
  /** Weekly-published public runway band — the cross-heya fog-of-war channel.
   * Written by phase01_week_economy from the post-settlement position (and at
   * monthly boundary sync); a point-in-time publication, not a live mirror —
   * funds move after publication, so own-stable money decisions must read the
   * exact FinanceAssessment instead (C2 rule 1). */
  runwayBand: RunwayBand;

  reputation: number;
  prestige: number;
  funds: number;

  activeLoans?: Loan[];

  scandalScore: number;
  /**
   * Consecutive post-basho governance reviews at or above the cumulative-
   * scandal closure threshold. Resets to zero on any clean review; reaching
   * the strike limit triggers board-imposed custody proceedings — repeated
   * scandal is how real stables die, and without it trapped stables could
   * neither exit sanctions nor leave the population (D23).
   */
  scandalReviewStrikes?: number;
  governanceStatus: GovernanceStatus;
  governanceHistory?: GovernanceRuling[];
  /** Persistent gomenfuda offense counts by year — survives event-log
   *  pruning so sanctions can't silently reset in long sims (S7-31). */
  gomenfudaByYear?: Record<number, number>;

  welfareState?: WelfareState;

  facilities: {
    training: number;
    recovery: number;
    nutrition: number;
  };

  riskIndicators: {
    financial: boolean;
    governance: boolean;
    rivalry: boolean;
    welfare?: boolean;
  };

  trainingState?: HeyaTrainingState;

  activeCrisis?: ActiveCrisis;

  descriptor?: string;
  ichimon?: IchimonName;
  /**
   * The stable's organic roster target (JSA-2026 per-heya sizes, Σ ≈ 588).
   * Not a cap — the demographic controller sums this across NPC heyas for
   * the population floor, the vacancy allocator splits by per-heya
   * headroom, and NPC recruiting appetite aims here. Stamped at genesis
   * from `HEYA_ROSTER_TARGETS`; founded stables take
   * `ROSTER_TARGET_BY_STATURE`; unset → `DEFAULT_ROSTER_TARGET`.
   */
  rosterTarget?: number;
  /**
   * Rikishi absorbed through a merger who still carry their capacity slots
   * (D3 mega-stable decay). The effective roster target is
   * `rosterTarget + |absorbedRikishiIds ∩ rikishiIds|` — as an absorbed man
   * exits (retirement, death, follower-founding — anything that strips him
   * from `rikishiIds`), his slot decays with him automatically, so the
   * post-merger elevation glides back toward base instead of the stable
   * recruiting back up to the inflated target forever (Isegahama precedent:
   * 37 right after the Miyagino absorption, 33 two years on, gliding down).
   * At merger time the list is the full transferred roster — chain mergers
   * need no special handling since every transferred man carries a slot at
   * the receiver regardless of his history.
   */
  absorbedRikishiIds?: string[];
  /**
   * WS-4 — JSA-mandated absorptions may leave a heya holding more than one
   * foreign-slot rikishi (Miyagino→Isegahama: Toshinofuji + Asahifuji).
   * The excess is stamped here so foreign recruitment stays frozen and the
   * exception decays as the grandfathered rikishi retire or transfer out.
   */
  grandfatheredForeignCount?: number;
  /**
   * WS-5 — disciplinary custody (azukari): a suspended stable lingers
   * inactive while its roster trains under a supervising host heya
   * (Miyagino→Isegahama). Permanent dissolution requires ~2yr of custody
   * plus the disgraced master's resignation with no revival proposal.
   */
  custodyStatus?: { hostHeyaId: string; sinceYear: number };
  /**
   * §5.x — established foreign pipeline: the heya has fielded at least one
   * foreign-slot rikishi (genesis-seeded or signed since). A live channel
   * weights replacement pursuit (`FOREIGN_PIPELINE_BONUS_MULT`); it persists
   * after the foreigner retires, matching the real-world amateur-network
   * durability that lets e.g. Mongolian stables re-sign within a cycle.
   */
  hadForeigner?: boolean;
  politicalCapital?: number;
  /** C12.2 — faction solidarity obligation: the ichimon's rescue cash is
   *  never a gift. While present, political capital amortizes downward
   *  monthly and the ichimon holds a callable favor. */
  factionObligation?: {
    capitalDebt: number;
    amortizePerMonth: number;
    monthsRemaining: number;
    favorOwed: boolean;
    favorExpiresWeek: number;
  };
  /** C12.3 — donor fatigue: months remaining during which sponsor
   *  recruitment utility halves after an emergency supporter drive. */
  sponsorDriveFatigueMonthsRemaining?: number;
  location?: string;

  lineage: HistoricalOyakata[];
  historicalYusho: number;

  /**
   * Parent stable this heya branched from (dokuritsu founding only).
   * Set at founding; worldgen stables have none. Drives stable-history
   * display and branch-lineage tracing.
   */
  branchedFromHeyaId?: string;

  /**
   * Year the stable was founded in-sim (undefined on worldgen stables).
   * A new branch starts with a thin roster by design — this stamp gives the
   * succession door a grace window so an early master vacancy draws a
   * trustee, not a folding verdict.
   */
  foundedYear?: number;

  /** Canonical founding anniversary. Genesis dates are explicitly fictional
   * proleptic-Gregorian observance dates; in-game foundings use the live civil
   * calendar date. `foundedYear` remains as the legacy indexed mirror. */
  foundedDate?: CivilDate;
  foundingProvenance?: "genesis_fictional" | "in_game_branch" | "in_game_founding";

  /**
   * Signature shikona prefix for the stable — most wrestlers inherit this
   * (stronger at junior ranks). E.g. "Chiyo" for Kokonoe, "Koto" for Sadogatake.
   */
  shikonaPrefix?: string;

  /** Financial ledger for tracking transactions like prize money, loans, etc. */
  ledger?: Array<{
    amount: number;
    description: string;
    category: string;
    date?: { year: number; month: number; week?: number };
  }>;

  /** Total travel allowance paid to sekitori (makuuchi/juryo) this month */
  travelAllowanceTotal?: number;

  /** Total mochikyukin (career prize money) for all heya rikishi */
  mochikyukinTotal?: number;

  /** Phase 5: Legacy & Dynasty */
  dynasty?: DynastyRecord[];
  trainingPhilosophy?: TrainingPhilosophy;
  legacyTier?: "emerging" | "established" | "dynasty" | "legend";
  regionalPresence?: Record<string, number>;
  /** Phase 5: Foreign academies built in regions with sufficient presence. */
  foreignAcademies?: ForeignAcademy[];
  /** Player-owned youth academy for developing young prospects. */
  youthAcademy?: import("@/engine/types/academy").YouthAcademyState;
  /** Player opt-out from exhibition (jungyo) basho participation */
  jungyoOptOut?: boolean;

  /** Consecutive basho of underperformance (no sekitori kachi-koshi). Used for non-financial merger. */
  /** W AB3 — consecutive-basho makuuchi-debutant production streak.
   *  Updated at every banzuke publish: increments when this basho and the
   *  immediately preceding one both produced a first-time makuuchi entrant,
   *  resets otherwise. Cleared entirely when a publish produces nothing. */
  makuuchiDebutStreak?: { count: number; lastBashoId: string };

  consecutiveUnderperformanceBasho?: number;

  /**
   * WS5 — decaying influence of the previous oyakata's strategic direction on
   * their successor. Written by DynastyService.triggerSuccession; consumed by
   * StrategicPlanner plan scoring; decremented once per basho.
   */
  legacyModifier?: {
    planFamilyBias?: string;
    bashoRemaining: number;
    /** C1b.5 — staff continuity inertia [0,1] (predecessor yearsInCharge/15). */
    staffLoyaltyInertia?: number;
    /** C1b.5 — cultural momentum [0,1] (0.8 champion reigns, 0.4 otherwise). */
    culturalMomentum?: number;
  };
}

/** A foreign academy built in a region with sufficient presence. */
export interface ForeignAcademy {
  region: string;
  builtAtYear: number;
  builtAtWeek: number;
  candidateQualityBonus: number;
}
