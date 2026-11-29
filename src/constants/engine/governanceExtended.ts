/**
 * Extended governance system constants.
 */

/** Scandal score alert threshold */
export const SCANDAL_SCORE_ALERT_THRESHOLD = 30;

/** Scandal score high threshold */
export const SCANDAL_SCORE_HIGH_THRESHOLD = 60;

/** Scandal score medium threshold */
export const SCANDAL_SCORE_MEDIUM_THRESHOLD = 30;

/** Scandal score low threshold */
export const SCANDAL_SCORE_LOW_THRESHOLD = 15;

/** Election week number */
export const ELECTION_WEEK = 52;

/** Election year interval */
export const ELECTION_YEAR_INTERVAL = 2;

/** Reputation penalty for governance action */
export const GOVERNANCE_REPUTATION_PENALTY = 15;

/** Welfare risk penalty for governance action */
export const GOVERNANCE_WELFARE_RISK_PENALTY = 30;

/** Yokozuna yusho wins threshold */
export const YOKOZUNA_YUSHO_WINS_THRESHOLD = 14;

/** Yokozuna sentiment promote threshold */
export const YOKOZUNA_SENTIMENT_PROMOTE_THRESHOLD = 85;

/** Yokozuna sentiment watch threshold */
export const YOKOZUNA_SENTIMENT_WATCH_THRESHOLD = 65;

/** Yokozuna reputation high threshold */
export const YOKOZUNA_REPUTATION_HIGH_THRESHOLD = 80;

/** Yokozuna sentiment bonus for yusho */
export const YOKOZUNA_SENTIMENT_YUSHO_BONUS = 40;

/** Yokozuna sentiment bonus for kinboshi */
export const YOKOZUNA_SENTIMENT_KINBOSHI_BONUS = 20;

/** Yokozuna sentiment bonus for kachikoshi */
export const YOKOZUNA_SENTIMENT_KACHIKOSHI_BONUS = 10;

/** Yokozuna sentiment penalty for makekoshi */
export const YOKOZUNA_SENTIMENT_MAKEKOSHI_PENALTY = 15;

/** Yokozuna sentiment penalty for consecutive makekoshi */
export const YOKOZUNA_SENTIMENT_CONSECUTIVE_MAKEKOSHI_PENALTY = 25;

/** Basho of yokozuna vacancy before prestige promotion relaxes criteria. */
export const YOKOZUNA_VACANCY_STREAK_THRESHOLD = 4;
/** Deeper drought tier (~1.5y of vacant basho): relaxes the relief further —
 *  a yusho is no longer required, consecutive dominant jun-yusho suffice. */
export const YOKOZUNA_VACANCY_DEEP_STREAK = 8;
/** Win bar for the deep-drought jun-yusho relief — must be dominant records,
 *  not just runner-up finishes. */
export const YOKOZUNA_VACANCY_JUN_WINS = 13;

/**
 * Measured elite-basho bar for ōzeki→yokozuna bids. The engine's win
 * distribution compresses at the top of makuuchi — a dominant yusho lands at
 * ~11 wins, so 12–13-win criteria are unreachable in practice (25-yr
 * diagnostic: consecutiveStrongOzeki=0 across every ōzeki). 11 preserves the
 * consecutive-excellence structure at the engine's actual scale.
 */
export const OZEKI_YOKOZUNA_BID_WINS = 11;

/** Wins required for prestige promotion during extended vacancy (reduced from 13). */
export const YOKOZUNA_VACANCY_PRESTIGE_WINS = OZEKI_YOKOZUNA_BID_WINS;
