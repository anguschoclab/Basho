/**
 * EconomicConstants.ts
 * ====================
 * Single source of truth for all financial constants used across
 * economics.ts, phase01_economy.ts, and any future finance systems.
 */

import type { IchimonName } from "@/engine/types/economy";

/** Standard oyakata monthly salary (¥). Weekly slice = /4. */
export const OYAKATA_SALARY_MONTHLY = 1_200_000;

/** Weekly baseline scouting/recruitment burn (¥). */
export const RECRUITMENT_BUDGET_WEEKLY = 100_000;

// Non-sekitori basho teate moved to @/constants/engine/jsaEra — the
// July-2026 JSA revision raises it, so the amounts are year-aware there.

/**
 * Minimum weekly income floor guaranteed by kōenkai (¥).
 * Constitution §A6 & C2.4: covers staff/roster for a new heya without sekitori.
 * Formula: (5 rikishi × ¥2,000) + (3 staff × ¥6,000) = ¥28,000.
 */
export const KOENKAI_SURVIVAL_FLOOR = 0;

/** JSA debt limit before governance intervention (¥). */
export const DEBT_LIMIT = -15_500_000;

/** Standard benefactor bailout amount (¥). */
export const BENEFACTOR_BAILOUT_AMOUNT = 10_000_000;

/**
 * Kensho split per envelope (¥) — the post-May-2025 JSA model: the winner
 * takes ¥10K immediately and ¥50K goes into their kensho retirement account,
 * with the JSA retaining a ¥10K administration fee.
 */
export const KENSHO_SPLIT = {
  cash: 10_000,
  retirement: 50_000,
  jsaFee: 10_000,
} as const;

/** Kensho payout per envelope (¥). Constitution §6. */
export const KENSHO_AMOUNT_PER_ENVELOPE =
  KENSHO_SPLIT.cash + KENSHO_SPLIT.retirement + KENSHO_SPLIT.jsaFee;

/** Mochikyukin (cumulative bonus) point value (¥ per point). */
export const MOCHIKYUKIN_POINT_VALUE = 4_000;

/**
 * Mochikyukin points earned per net-win "star" (wins − losses).
 * JSA formula: +0.5 points per win in excess of losses, floored at 0.
 */
export const MOCHIKYUKIN_POINTS_PER_KACHIKOSHI_STAR = 0.5;

/** Mochikyukin points earned per yusho (championship). */
export const MOCHIKYUKIN_POINTS_YUSHO = 30;

/** Mochikyukin points earned per kinboshi (v Yokozuna). */
export const MOCHIKYUKIN_POINTS_KINBOSHI = 10;

/** Mochikyukin points earned for a zensho-yusho (perfect championship — replaces the yusho award, not additive). */
export const MOCHIKYUKIN_POINTS_ZENSHO_YUSHO = 50;

/**
 * Mochikyukin points seeded on professional debut — the JSA opens every
 * wrestler's reserve account at a symbolic ¥3.
 */
export const MOCHIKYUKIN_INITIAL_POINTS = 3;

/** Mochikyukin rank floors — minimum effective points for payout by rank (JSA). */
export const MOCHIKYUKIN_RANK_FLOORS: Record<string, number> = {
  yokozuna: 150,
  ozeki: 100,
  sekiwake: 60,
  komusubi: 60,
  maegashira: 60,
  juryo: 40,
} as const;

/** Travel/jungyo allowance per sekitori per year (¥). */
export const TRAVEL_ALLOWANCE_YEARLY = {
  yokozuna: 1_500_000,
  ozeki: 1_200_000,
  sekiwake: 900_000,
  komusubi: 750_000,
  maegashira: 600_000,
  juryo: 450_000,
} as const;

/** JSA per-wrestler monthly subsidy by rank (¥). Low-rank values carry the
 *  Commit-7b floor uplift (+15k/mo each for makushita and below): real kyokai
 *  support for un-salaried rikishi has risen over the decades, and the measured
 *  in-vivo bleed (-152k/wk median for 0-sekitori stables) pushed weak stables
 *  into the -5M exodus zone at ~1.1y median — before their first prospect could
 *  possibly develop (2.5-3y), where bailout-loan recruitment bans strangled the
 *  pipeline. Sekitori values unchanged: their economics are tournament-driven. */
export const JSA_PER_WRESTLER_SUBSIDY_MONTHLY = {
  yokozuna: 2_500_000,
  ozeki: 2_000_000,
  sekiwake: 1_200_000,
  komusubi: 1_000_000,
  maegashira: 400_000,
  juryo: 200_000,
  makushita: 65_000,
  sandanme: 45_000,
  jonidan: 35_000,
  jonokuchi: 30_000,
} as const;

/** Tsukebito (personal attendant) costs per sekitori rank (¥ per month). */
export const TSUKEBITO_COSTS_MONTHLY = {
  yokozuna: 300_000,
  ozeki: 250_000,
  sekiwake: 200_000,
  komusubi: 150_000,
  maegashira: 100_000,
  juryo: 50_000,
} as const;

/** Kōenkai income split: portion to heya vs sekitori */
export const KOENKAI_INCOME_SPLIT = {
  heyaPortion: 0.7, // 70% to heya operations
  sekitoriPortion: 0.3, // 30% distributed to sekitori
} as const;

/** Per-facility upkeep multipliers (¥ per quality point per week). */
export const FACILITY_UPKEEP = {
  training: 1_000,
  recovery: 1_000,
  nutrition: 2_000,
} as const;

/** Staff weekly upkeep per member (¥). */
export const STAFF_UPKEEP_PER_MEMBER = 6_000;

/**
 * Vacant-post penalties (P2): a capped staff post with zero filled is worse
 * than an empty payroll — the stable committed a slot it isn't covering.
 * Applied as multipliers on the corresponding getHeyaStaffBonuses fields.
 */
export const STAFF_VACANT_SCOUT_PENALTY = 0.75;
export const STAFF_VACANT_NUTRITION_PENALTY = 0.8;
export const STAFF_VACANT_MEDICAL_PENALTY = 0.75;

/**
 * Fixed weekly operating overhead — unavoidable heya administrative cost
 * (utilities, groundskeeping, association dues) that is NOT clamped away by the
 * solvency guard. Intentional sink so net can go negative for thin-income stables.
 * Scaled to roster size: BASE covers the building/JSA-dues footprint every heya
 * carries, PER_RIKISHI prices the per-body admin share — a 6-man room does not
 * run a 30-man room's overhead. The old flat ¥750k charged a genesis 5-9-man
 * stable a giant's bill (25-yr diagnostic: 16/45 heyas insolvent in year 1).
 * A 25-man stable still pays the old ¥750k; giants pay more.
 */
export const FIXED_OPERATING_OVERHEAD_BASE_WEEKLY = 250_000;
export const FIXED_OPERATING_OVERHEAD_PER_RIKISHI_WEEKLY = 20_000;

/**
 * Monthly operating overhead per sekitori, scaled by rank (¥) — the HEYA-side
 * marginal cost of carrying a sekitori: shared facilities, food quality, space,
 * travel logistics, entourage hosting. His personal costs (tsukebito, personal
 * travel, incidentals) are paid from his OWN salary — the engine deducts
 * tsukebito from rikishi personal cash (TravelAllowanceService), never the heya.
 *
 * Commit-7b recalibration (measured): the pre-repair values (juryo 350k,
 * maegashira 600k+) double-counted personal costs against the heya while the
 * salary bypassed it — the first sekitori DEEPENED a weak stable's weekly
 * bleed (~-47k/wk marginal per maegashira; in-vivo 1-sek median -140k/wk ≈
 * 0-sek -151k/wk), when real-world developing your first sekitori is a
 * struggling stable's salvation. Juryo/maegashira now reflect marginal cost,
 * making lower sekitori mildly positive in the weekly frame BEFORE tournament
 * economics (where their real payoff lives — the crossover-at-2 gradient is
 * preserved). Sanyaku+ keep a substantial rank-scaled sink: the
 * wealth-concentration brake now operates on sustained elite success (multiple
 * high-rankers compounding) instead of punishing the first escape.
 */
export const SEKITORI_OVERHEAD_MONTHLY = {
  yokozuna: 1_200_000,
  ozeki: 850_000,
  sekiwake: 600_000,
  komusubi: 400_000,
  maegashira: 150_000,
  juryo: 100_000,
} as const;

/**
 * Monthly operating overhead per non-sekitori rikishi (¥).
 * Covers tsukebito duties, ring time, kit, and laundry for lower-division
 * wrestlers — NOT chanko, which is charged separately as the daily diet cost
 * (the old 80k figure priced chanko in both places, double-counting the
 * single largest per-body expense and pushing development stables into
 * structural insolvency). Intentional roster-scaled sink.
 */
export const NON_SEKITORI_OVERHEAD_MONTHLY = 40_000;

/** Daily food cost per rikishi by diet regimen (¥).
 * Based on communal chanko-nabe bulk kitchen economics.
 * (Previously 3×–10× higher which caused immediate systemic insolvency.) */
export const DIET_COSTS: Record<string, number> = {
  austerity: 350,
  maintenance: 1_000,
  heavy_bulk: 2_000,
  premium: 3_500,
} as const;

/** JSA weekly base grant per stable (¥) — represents broadcast rights distribution,
 * tournament entry fees, and JSA operational support. Keeps all stables viable.
 * Re-sized 2026-11: the 50k figure predates roster-scaled overhead and left
 * small stables in a structural ~¥200k/wk deficit (25-yr diagnostic: 7-10 of
 * 36 heyas chronically insolvent). 120k restores the viability floor without
 * removing small-stable pressure. */
export const JSA_STABLE_WEEKLY_GRANT = 120_000;

/** Loan issuance threshold (¥) - when funds drop below this, bailouts are considered. */
export const LOAN_ISSUANCE_THRESHOLD = -5_000_000;

/** Merger threshold (¥) - when funds drop below this, NPC stables are forced to merge. */
export const MERGER_THRESHOLD = -15_000_000;

/**
 * Seed funds for a newly founded stable (¥) — and, via
 * `retireeOyakataConversion`, the solvency bar for branching out
 * (retiree needs the full amount or a parent holding 2×). Calibrated to
 * the real ~¥200M independence hurdle: branch-outs are rare and only
 * elite-career retirement funds or wealthy parent stables clear it.
 */
export const FOUNDING_SEED_FUNDS = 200_000_000;

/**
 * WS-6 — maximum deshi who follow a founder to his branched stable. Real
 * dokuritsu/bunke conventions bring a handful of the founder's unsalaried
 * recruits; sekitori never follow (their rank belongs to the parent heya's
 * sheet slot). Applied via seeded pick from the parent's lower divisions.
 */
export const FOUNDING_FOLLOWER_MAX = 3;

/**
 * WS-6 — JSA three-tier elder eligibility ladder (post-2006 rules).
 * Inheriting an active heya has the LOWEST ring bar; standard coach sits
 * in the middle; branching out to FOUND a new stable is the elite tier.
 */
export const INHERIT_MAKUUCHI_BASHO = 12; // or 20 sekitori basho
export const INHERIT_SEKITORI_BASHO = 20;
export const COACH_SANYAKU_BASHO = 1; // or 20 makuuchi / 30 sekitori
export const COACH_MAKUUCHI_BASHO = 20;
export const COACH_SEKITORI_BASHO = 30;
export const BRANCH_FOUNDING_SANYAKU_BASHO = 12; // or Y/O peak / 25 makuuchi
export const BRANCH_FOUNDING_MAKUUCHI_BASHO = 25;

/** WS-7 — each held kabu (elder stock) share is worth this many influence
 *  points in board elections; kabu power must outweigh reputation noise. */
export const KABU_SEAT_WEIGHT = 40;

/** Maximum number of stables allowed in the world — hard backstop only.
 *  The binding constraint on foundings is HEYA_SOFT_TARGET below: the real
 *  JSA's ~105-share ceiling far exceeds the practical ~42–46 equilibrium
 *  because branching requirements, not the cap, restrict new stables. */
export const HEYA_COUNT_CAP = 50;

/** Soft league-capacity target — founding pressure ramps to zero as the
 *  stable count approaches it (real-world equilibrium hovers ~42–46). */
export const HEYA_SOFT_TARGET = 46;

/** Ramp window under HEYA_SOFT_TARGET: full FOUNDING_CHANCE below
 *  (SOFT_TARGET − RAMP), decaying linearly to 0 at the target. */
export const HEYA_FOUNDING_RAMP = 8;

/** Minimum number of stables to preserve — mergers are blocked below this count. */
export const HEYA_FLOOR = 10;

/** Stable-count floor — the real league's equilibrium hovers ~42–46 and
 *  the JSA treats a shrinking count as an institutional problem: below
 *  this line the association underwrites foundings (relaxing the seed-
 *  funds gate) and founding pressure saturates to full FOUNDING_CHANCE
 *  regardless of the headroom ramp. The elite dokuritsu career bar is
 *  never relaxed — the JSA backs money, never credentials. */
export const HEYA_COUNT_FLOOR = 45;

/** Base probability that an accomplished, approved, solvent retiree founds a
 *  new stable — scaled down by league fullness via HEYA_SOFT_TARGET/RAMP.
 *  Bumped 0.35 → 0.45: post-JSA-underwriting the career bar (not the money
 *  gate) limits candidates, and below the floor a wasted roll costs a rare
 *  qualified founder — the league can't afford to leave recovery to luck. */
export const FOUNDING_CHANCE = 0.45;

/** Basho of consecutive make-koshi / underperformance before non-financial merger is considered. */
export const CHRONIC_UNDERPERFORMANCE_BASHO = 6;

/** Prestige band that qualifies as "collapsed" for non-financial merger. */
export const PRESTIGE_COLLAPSE_BAND = "struggling";

/** Maximum roster size for a non-financial merger trigger (small + failing). */
export const NON_FINANCIAL_MERGER_MAX_ROSTER = 5;

/** Faction bailout amount (¥) - gift from wealthy faction-mates. */
export const FACTION_BAILOUT_AMOUNT = 10_000_000;

/** Faction benefactor threshold (¥) - minimum funds required to provide faction bailout. */
export const FACTION_BENEFACTOR_THRESHOLD = 60_000_000;

/**
 * Clamps funds to the debt limit to prevent infinite debt spirals.
 * @param funds Current funds value
 * @returns Clamped funds value (never below DEBT_LIMIT)
 */
export function clampFundsToDebtLimit(funds: number): number {
  return Math.max(funds, DEBT_LIMIT);
}

// Marketability boosts
export const KINBOSHI_MARKETABILITY_BOOST = 5;
export const GINBOSHI_MARKETABILITY_BOOST = 2;
export const MARKETABILITY_POPULARITY_MULTIPLIER = 2;

// Myoseki thresholds (yen)
export const MYOSEKI_THRESHOLD_HOARDER = 500_000_000;
export const MYOSEKI_THRESHOLD_DEFAULT = 300_000_000;
export const MYOSEKI_THRESHOLD_TRADITIONALIST = 600_000_000;
export const MYOSEKI_THRESHOLD_PATIENT = 700_000_000;

// Myoseki buffers (yen)
export const MYOSEKI_BUFFER_AMOUNT = 100_000_000;
export const MYOSEKI_BUFFER_TRADITIONALIST = 200_000_000;

// Infinite runway sentinel
export const RUNWAY_INFINITE_SENTINEL = 999;

// Runway thresholds (months)
export const RUNWAY_THRESHOLD_DEFAULT = 6;
export const RUNWAY_THRESHOLD_PUBLICITY_HAWK = 9;
export const RUNWAY_THRESHOLD_GAMBLER = 2;
export const RUNWAY_THRESHOLD_TRADITIONALIST = 8;
export const RUNWAY_THRESHOLD_NEPOSTIST = 12;
export const RUNWAY_THRESHOLD_NURTURER = 6;
export const RUNWAY_THRESHOLD_TYRANT = 8;
export const RUNWAY_THRESHOLD_SCIENTIST = 5;

// === EXTRACTED MAGIC NUMBERS (§8b–§8h, §8j–§8k) ===

/** Sponsor recruitment cost by tier (¥). */
export const SPONSOR_RECRUITMENT_COSTS: Record<string, number> = {
  T0: 50_000,
  T1: 150_000,
  T2: 400_000,
  T3: 800_000,
  T4: 1_500_000,
  T5: 4_000_000,
} as const;

/** Political favor advance payout amount (¥). */
export const POLITICAL_FAVOR_ADVANCE_PAYOUT = 5_000_000;

/** NPC fallback monthly burn estimate when actual expenses can't be calculated (¥). */
export const NPC_FALLBACK_MONTHLY_BURN_ESTIMATE = 5_000_000;

/** NPC per-rikishi monthly burn estimate (¥). */
export const NPC_RIKISHI_BURN_ESTIMATE_MONTHLY = 150_000;

/** NPC facility burn multiplier — multiplied by facility level for monthly estimate (¥). */
export const NPC_FACILITY_BURN_MULTIPLIER = 9_000;

/** Insolvency warning threshold — funds below this trigger a warning (¥). */
export const INSOLVENCY_WARNING_THRESHOLD = 1_000_000;

/** Fine penalty severe threshold — violations above this incur maximum fine (¥). */
export const FINE_PENALTY_SEVERE_THRESHOLD = 10_000_000;

/** Fine penalty significant threshold (¥). */
export const FINE_PENALTY_SIGNIFICANT_THRESHOLD = 3_000_000;

/** Fine penalty moderate threshold (¥). */
export const FINE_PENALTY_MODERATE_THRESHOLD = 500_000;

/** Backstory starting funds keyed by backstory ID (¥). */
export const BACKSTORY_STARTING_FUNDS: Record<string, number> = {
  yokozuna_champion: 3_000_000,
  ozeki_legend: 5_000_000,
  sanyaku_veteran: 10_000_000,
  maegashira_lifer: 15_000_000,
  injury_comeback: 8_000_000,
  international_scout: 12_000_000,
  council_elder: 20_000_000,
} as const;

// === EXTRACTED MYOSEKI MARKET CONSTANTS (§8c) ===

/** Total number of myoseki in the world. The JSA's elder stock is a fixed
 *  kabu pool — merit may claim an unclaimed share but never mint a 106th. */
export const MYOSEKI_TOTAL_COUNT = 105;

/**
 * Clan distribution of the 105 kabu (JSA 2026): ~35/29/16/11/11 across the
 * five ichimon, the remaining 3 unattributed. Covers ALL shares — held and
 * JSA-pooled alike — so the electorate can seat clan quotas off `stock.ichimon`.
 */
export const KABU_ICHIMON_DISTRIBUTION: Record<IchimonName, number> = {
  Dewanoumi: 35,
  Nishonoseki: 29,
  Tokitsukaze: 16,
  Takasago: 11,
  Isegahama: 11,
};

/**
 * Held-share target per clan at genesis — the distribution table scaled to
 * the ~85 occupied shares (45 stablemaster kabu + ~39 sekitori reserves);
 * the ~21-share remainder stays JSA-available on the market.
 */
export const KABU_HELD_DISTRIBUTION: Record<IchimonName, number> = {
  Dewanoumi: 29,
  Nishonoseki: 24,
  Tokitsukaze: 12,
  Takasago: 9,
  Isegahama: 10,
};

/**
 * Elder statuses available when no stock is obtainable.
 * Jun-toshiyori (準年寄): temporary coaching status for sanyaku+ retirees —
 * 5 years for a yokozuna, 3 for others. Ichidai-toshiyori (一代年寄):
 * one-generation, non-transferable elder name reserved for great yokozuna.
 */
export const JUN_TOSHIYORI_YEARS_YOKOZUNA = 5;
export const JUN_TOSHIYORI_YEARS_OTHER = 3;
/** Yusho count at which a yokozuna earns the one-generation elder name. */
export const ICHIDAI_TOSHIYORI_YUSHO_THRESHOLD = 20;

/** Intai-kin (引退金): JSA lump-sum retirement payment keyed by final rank. */
export const INTAI_KIN_YOKOZUNA = 20_000_000;
export const INTAI_KIN_OZEKI = 15_000_000;
export const INTAI_KIN_SANYAKU = 7_500_000;
export const INTAI_KIN_MAKUUCHI = 5_000_000;
export const INTAI_KIN_JURYO = 3_500_000;
export const INTAI_KIN_LOWER = 2_500_000;

/** Base asking price for a myoseki on the market (¥). */
export const MYOSEKI_BASE_ASKING_PRICE = 150_000_000;

/** Maximum asking price for a myoseki (¥). */
export const MYOSEKI_MAX_ASKING_PRICE = 350_000_000;

/** Lease rate as a fraction of asking price per year. */
export const MYOSEKI_LEASE_RATE_PERCENT = 0.05;

/** Price jitter added to base price during market generation (¥). */
export const MYOSEKI_PRICE_JITTER = 50_000_000;

/** Price adjustment range for weekly market fluctuations (¥). */
export const MYOSEKI_PRICE_ADJUSTMENT_RANGE = 20_000_000;

/** Base prices for myoseki generation by prestige tier (¥). Used by generateMyosekiMarket(). */
export const MYOSEKI_GENERATION_BASE_PRICES: Record<string, number> = {
  elite: 250_000_000,
  respected: 200_000_000,
  modest: 150_000_000,
} as const;
