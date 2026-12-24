/**
 * Governance and political constants.
 */

/** Maximum political capital value */
export const MAX_POLITICAL_CAPITAL = 100;

/** Default political capital value */
export const DEFAULT_POLITICAL_CAPITAL = 50;

/** Political capital gain on election week */
export const ELECTION_POLITICAL_CAPITAL_GAIN = 5;

// Governance decision thresholds
export const SCANDAL_THRESHOLD_REDUCE = 20;
export const POLITICAL_CAPITAL_THRESHOLD_REDUCE = 20;
export const TRAIT_THRESHOLD_AMBITIOUS = 70;
export const TRAIT_THRESHOLD_COMPASSIONATE = 70;
export const POLITICAL_SPEND_REDUCE = 20;
export const SCANDAL_REDUCTION_REDUCE = 5;
export const SCANDAL_THRESHOLD_MAINTAIN = 10;
export const POLITICAL_CAPITAL_THRESHOLD_MAINTAIN = 15;
export const TRAIT_THRESHOLD_TRADITIONALIST = 70;
export const POLITICAL_SPEND_MAINTAIN = 15;
export const SCANDAL_REDUCTION_MAINTAIN = 3;
export const POLITICAL_CAPITAL_HOARD_THRESHOLD = 80;
export const TRAIT_THRESHOLD_RISK_TAKER = 60;
export const SCANDAL_THRESHOLD_MAINTENANCE = 15;
export const POLITICAL_CAPITAL_THRESHOLD_MAINTENANCE = 25;
export const POLITICAL_SPEND_MAINTENANCE = 10;
export const SCANDAL_REDUCTION_MAINTENANCE = 2;

// Severity multipliers for governance rulings
export const SCANDAL_SEVERITY_MULT_LENIENT = 0.5;
export const SCANDAL_SEVERITY_MULT_STANDARD = 1.0;
export const SCANDAL_SEVERITY_MULT_HARSH = 1.5;

// ── Ichimon defection / migration (WS-7) ──────────────────────────────────────

/** Political-capital cost of a voluntary clan defection. */
export const ICHIMON_DEFECTION_CAPITAL_COST = 15;

/** Reputation cost — defections are contentious. */
export const ICHIMON_DEFECTION_REPUTATION_COST = 5;

/**
 * Seeded chance a new oyakata realigns his heya to the clan lineage of the
 * elder stock he inherits on succession (the Takanohana-era realignments
 * are the model — kabu carry clan loyalty, but migration is a choice).
 */
export const ICHIMON_MIGRATION_CHANCE = 0.35;

// D23 — cumulative-scandal closure escalation: sustained high scandalScore
// across this many consecutive post-basho reviews triggers board-imposed
// custody proceedings regardless of individual-incident severity.
export const SCANDAL_CLOSURE_REVIEW_THRESHOLD = 70;
export const SCANDAL_CLOSURE_STRIKES_REQUIRED = 2;
