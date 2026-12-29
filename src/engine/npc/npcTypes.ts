import type { Id } from "@/engine/types/common";
import type { OyakataArchetype, OyakataMood } from "@/engine/types/oyakata";
import type { TrainingIntensity, TrainingFocus, RecoveryEmphasis } from "@/engine/types/training";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { CulturalRitualKind } from "@/engine/types/uranai";
import type { UranaiTradition } from "@/engine/types/person";

export interface AgentDecisions {
  finance: {
    shouldBuyMyoseki: boolean;
    myosekiId?: string;
    shouldInvestInFacilities: boolean;
    shouldBuildReserves: boolean;
    riskLevel: "conservative" | "moderate" | "aggressive";
    shouldSeekRescue?: boolean;
    prepayLoanId?: string;
    rescueMenu?: "sponsor_drive" | "bailout_loan" | "faction_appeal";
  };
  governance: {
    shouldReduceScandal: boolean;
    shouldUsePoliticalFavor: boolean;
    shouldSabotageRival: boolean;
    /** Rival heya id the sabotage evaluation selected as the leak target. */
    sabotageTargetId?: Id;
    /** L6/C8 — incident-observation memory weight feeding scandal-response utility. */
    memoryIncidentUtility?: number;
  };
  /** Sponsor courtship folded in from the retired monthly stack (L2
   *  convergence): the archetype-strategy dry evaluation, arbitrated by the
   *  kernel before any courtship fee is spent. */
  sponsor?: {
    shouldRecruitSponsor: boolean;
    sponsorId?: string;
    sponsorTier?: import("@/engine/types/sponsors").SponsorTier;
    sponsorDisplayName?: string;
    costYen: number;
    relationshipStrength: 1 | 2 | 3 | 4 | 5;
    reasoning?: string;
  };
  /** Roster-culling channels folded in from the retired monthly stack (L2
   *  monthly/weekly convergence): ambitious stagnation-culling and the
   *  insolvency exodus. Evaluation is weekly now; execution is kernel-gated. */
  personnel?: {
    shouldForceRetire: boolean;
    forceRetireTargetId?: Id;
    shouldInsolvencyExodus: boolean;
    exodusTargetId?: Id;
    /** L3 — austerity staff release target (lowest-skill non-coach), set only
     *  when runway is critical-or-worse and the roster exceeds skeleton. */
    fireStaffId?: Id;
  };
  recruitment: {
    maxBid: number;
    shouldBid: boolean;
    bidStrategy: "aggressive" | "moderate" | "conservative";
  };
  /** L4A — scouting-mission dispatch evaluation (C9): populated when the
   *  mission utility is positive under the heya's vacancy/coverage/foreign
   *  posture. The kernel arbitrates it as a dispatch_scout intent; execution
   *  is the canonical sendScout path. */
  scouting?: {
    missionTier?: import("@/engine/recruitment/scoutMissions").ScoutMissionTier;
    missionScoutStaffId?: Id;
    missionCostYen?: number;
    missionUtility?: number;
    missionUrgency?: number;
  };
  /** L4B — transfer market channels (C10): buyer interest in the active
   *  market, proactive listing of expendable/miserable rikishi, cold-feet
   *  withdrawal of a granted seek_transfer pending conversion. The kernel
   *  arbitrates buyer pursuit as a transfer_offer intent; execution is the
   *  canonical market machinery shared with the player commands. */
  transfers?: {
    offerListingId?: string;
    offerRikishiId?: Id;
    offerAmountYen?: number;
    offerUtility?: number;
    proactiveListRikishiId?: Id;
    coldFeetWithdrawRikishiId?: Id;
  };
  rivalry: {
    escalateRivalry: boolean;
    deescalateRivalry: boolean;
    /** C11.2 — exactly one typed target the escalation/de-escalation addresses. */
    target?: import("@/engine/narrative/rivalry/targets").RivalryTarget;
    /** Heat of the addressed target at decision time — C11.5 urgency distortion input. */
    targetHeat?: number;
    /** C11.4 — torikumi influence registration intent for the upcoming/current basho. */
    influenceRegistration?: {
      direction: "attract" | "avoid";
      target: import("@/engine/narrative/rivalry/targets").RivalryTarget;
      boutsTotal: number;
    };
    /** Escalation was driven by a personal grudge (WS7 surfacing flag). */
    vendetta?: boolean;
    /** L6/C8 — incident-observation memory weight feeding escalation utility. */
    memoryIncidentUtility?: number;
  };
  narrative: {
    shouldTriggerEvent: boolean;
    eventType?: string;
    rikishiId?: Id;
    narrativeTone: "heroic" | "tragic" | "dramatic" | "underdog" | "neutral";
  };
  /** Cultural/uranai actions chosen through the same paid service players use. */
  culture?: {
    shouldAct: boolean;
    targetPersonId?: Id;
    action?: "consultation" | "ritual";
    tradition?: UranaiTradition;
    ritual?: CulturalRitualKind;
    reason?: string;
  };
  /** Strategic infrastructure actions (staff, academy) driven by active plan. */
  infrastructure?: {
    shouldHireStaff: boolean;
    staffRole?: string;
    shouldBuildAcademy: boolean;
    shouldUpgradeAcademy: boolean;
  };
}

export interface NPCWeeklyDecision {
  heyaId: Id;
  archetype: OyakataArchetype | "unknown";
  trainingIntensity: TrainingIntensity;
  trainingFocus: TrainingFocus;
  recovery: RecoveryEmphasis;
  individualProtects: Id[];
  individualDevelops: Id[];
  individualPushes: Id[];
  reasoning: string[];
  mood?: OyakataMood;
  /** L6 — portfolio-selected intent count for this review (stall semantics
   *  execution evidence). */
  executedIntentCount?: number;
  impact: StateImpact;
  agentDecisions?: AgentDecisions;
}
