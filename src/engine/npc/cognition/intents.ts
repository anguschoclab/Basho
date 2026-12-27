/**
 * intents.ts — managerial intent and portfolio types
 * (plan-d4440296c7a233a4 §3 C5 — binding contract).
 *
 * The kernel vocabulary: every managerial impulse in the NPC architecture is
 * expressed as a ManagerialIntent and arbitrated in one portfolio per heya
 * per review. Types here are the contract — the arbitration algorithm lives
 * in portfolioArbiter.ts.
 */

/** Decision domains a managerial intent can belong to. */
export type IntentDomain =
  | "training"
  | "personnel"
  | "recruitment"
  | "scouting"
  | "finance"
  | "governance"
  | "rivalry"
  | "culture"
  | "succession"
  | "agency"
  | "media";

/** Scarce resources the portfolio ledger debits. */
export type ResourceKind =
  | "funds"
  | "attention"
  | "focusSlots"
  | "politicalCapital"
  | "foreignSlot"
  | "scoutCapacity"
  | "riskBudget";

export interface ManagerialIntent {
  /** deterministic: `${domain}:${actionKind}:${targetRef ?? "heya"}` */
  intentId: string;
  domain: IntentDomain;
  /** e.g. "upgrade_facility", "dispatch_scout", "buy_myoseki", "set_intensity" */
  actionKind: string;
  /** rikishi id, heya id, candidate id — typed per actionKind, never mixed */
  targetRef?: string;
  /** 0..100 base utility post-policy scaling */
  utility: number;
  /** 0..100 — time-pressure independent of benefit */
  urgency: number;
  /** 0 when free */
  costYen: number;
  resourceCosts: Partial<Record<ResourceKind, number>>;
  /** expected payoff horizon — feeds attribution checkpoints */
  horizonWeeks: number;
  reversibility: "high" | "medium" | "low";
  /** information quality of the key input */
  confidence: "low" | "medium" | "high";
  /** qualitative, player-safe strings (no numbers beyond public facts) */
  rationale: string[];
  /** populated by validators — non-empty means illegal, never selectable */
  hardRequirementViolations: string[];
  /** shared cooldown namespace with DOMAIN_COOLDOWN_WEEKS semantics */
  cooldownKey?: string;
  /** at most one intent per group is selected */
  mutuallyExclusiveGroup?: string;
  /** active plan id when the intent expresses it */
  planCorrelationId?: string;
}

export type DeferralReason =
  | "cooldown"
  | "insufficient_funds"
  | "insufficient_resource"
  | "attention_budget"
  | "excluded_alternative"
  | "hysteresis"
  | "below_threshold";

export interface PortfolioDecision {
  week: number;
  year: number;
  heyaId: string;
  oyakataId: string;
  selected: Array<{ intent: ManagerialIntent; executionOrder: number }>;
  deferred: Array<{ intentId: string; reason: DeferralReason }>;
  vetoed: Array<{ intentId: string; violations: string[] }>;
  /** exact — the floor enforced this review */
  reserveFloorYen: number;
  /** C6 — true when this review is a wakeup, false for scheduled */
  rotationSkipped: boolean;
  planCorrelationId?: string;
  /** `${heyaId}:${year}:${week}` — joins execution + attribution records */
  correlationId: string;
}

/** Per-oyakata cognition bookkeeping persisted in memory (C6/C7/C8 scaffold). */
export interface CognitionState {
  /** next routine review week (rotation divisor scheduling) */
  nextReviewWeek?: number;
  /** bounded log of recent portfolio decisions (attribution joins) */
  portfolioLog: PortfolioDecision[];
  /** incumbent posture slots: `${domain}:${target ?? "heya"}` → occupying intent */
  lastPostures: Record<
    string,
    { intentId: string; weekChanged: number; reevaluatedScore: number }
  >;
  /** C4 spending-posture machine state (hysteresis — persists across reviews) */
  spendingPosture?: "austerity" | "consolidation" | "expansion";
  /** consecutive reviews with declining runway trajectory (C4 machine input) */
  decliningRunwayStreak?: number;
}

/** Cap on persisted portfolio decisions per oyakata — ring-buffer semantics. */
export const PORTFOLIO_LOG_CAP = 24;
