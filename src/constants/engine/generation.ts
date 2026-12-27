/**
 * World generation constants.
 */

import type { IchimonName } from "@/engine/types/economy";
import type { StatureBand } from "@/engine/types/narrative";

/** Makushita tier count */
export const MAKUSHITA_TIER_COUNT = 150;

/** Jonokuchi tier count */
export const JONOKUCHI_TIER_COUNT = 150;

/** Makushita tier weight */
export const MAKUSHITA_TIER_WEIGHT = 1;

/** Jonokuchi tier weight */
export const JONOKUCHI_TIER_WEIGHT = 0;

/** Sponsor pool base size */
export const SPONSOR_POOL_BASE_SIZE = 180;

/** Sponsor pool size per world size scalar */
export const SPONSOR_POOL_SIZE_PER_SCALAR = 60;

/** Default height mean (cm) */
export const DEFAULT_HEIGHT_MEAN = 180;

/** Height standard deviation (cm) */
export const HEIGHT_STD_DEVIATION = 8;

/** Minimum height (cm) */
export const MIN_HEIGHT = 150;

/** Maximum height (cm) */
export const MAX_HEIGHT = 210;

/** Minimum height for clamp (cm) */
export const MIN_HEIGHT_CLAMP = 160;

/** Maximum height for clamp (cm) */
export const MAX_HEIGHT_CLAMP = 210;

/** Staff name random range */
export const STAFF_NAME_RANDOM_RANGE = 1000;

/** Prodigy PA ceiling fraction */
export const PRODIGY_PA_CEILING_FRACTION = 1.0;

/** Height potential mean multiplier */
export const HEIGHT_POTENTIAL_MEAN_MULTIPLIER = 1.0;

// ─────────────────────────────────────────
// Oyakata + heya seeding (consumed by WorldFactory)
// ─────────────────────────────────────────

/** Base age for a generated oyakata */
export const OYAKATA_BASE_AGE = 45;

/** Random age spread added on top of the base oyakata age */
export const OYAKATA_AGE_RANGE = 20;

/** Base heya reputation before tier scaling */
export const HEYA_REPUTATION_BASE = 80;

/** Reputation reduction per generation tier */
export const HEYA_REPUTATION_TIER_MULTIPLIER = 50;

/** Base heya prestige before tier scaling */
export const HEYA_PRESTIGE_BASE = 50;

/** Prestige reduction per generation tier */
export const HEYA_PRESTIGE_TIER_MULTIPLIER = 30;

/** Starting funds for elite (top-tier) heyas */
export const HEYA_FUNDS_ELITE = 40_000_000;

/** Starting funds for standard heyas */
export const HEYA_FUNDS_STANDARD = 15_000_000;

/** Default welfare risk for a freshly generated heya */
export const HEYA_WELFARE_RISK_DEFAULT = 10;

/** Default starting level for each heya facility (training/recovery/nutrition) */
export const HEYA_FACILITIES_DEFAULT = 50;

/** Default political capital for a freshly generated heya */
export const HEYA_POLITICAL_CAPITAL_DEFAULT = 100;

/** Minimum number of yokozuna seeded at world generation */
export const YOKOZUNA_COUNT_MIN = 0;

/** Maximum number of yokozuna seeded at world generation */
export const YOKOZUNA_COUNT_MAX = 2;

// ─────────────────────────────────────────
// Career simulation constants
// ─────────────────────────────────────────

/** Base debut age for rikishi */
export const DEBUT_AGE_BASE = 15;

/** Random debut age range */
export const DEBUT_AGE_RANGE = 5;

/** Base max career years for foreign wrestlers */
export const FOREIGN_MAX_YEARS_BASE = 8;

/** Random foreign max career years range */
export const FOREIGN_MAX_YEARS_RANGE = 5;

/** Basho per year */
export const BASHO_PER_YEAR = 6;

/** Division win rates */
export const DIVISION_WIN_RATE_MAKUUCHI = 0.5;
export const DIVISION_WIN_RATE_JURYO = 0.52;
export const DIVISION_WIN_RATE_MAKUSHITA = 0.48;
export const DIVISION_WIN_RATE_SANDANME = 0.45;
export const DIVISION_WIN_RATE_JONIDAN = 0.42;
export const DIVISION_WIN_RATE_JONOKUCHI = 0.4;

/** Rank win rate modifiers */
export const RANK_MODIFIER_YOKOZUNA = 0.15;
export const RANK_MODIFIER_OZEKI = 0.1;
export const RANK_MODIFIER_SEKIWAKE = 0.05;
export const RANK_MODIFIER_KOMUSUBI = 0.02;
export const RANK_MODIFIER_MAEGASHIRA = 0.0;

/** Basho per promotion base */
export const BASHO_PER_PROMOTION_BASE = 6;

/** Minimum basho per promotion */
export const BASHO_PER_PROMOTION_MIN = 2;

/** Bouts per basho for top divisions */
export const BOUTS_PER_BASHO_TOP = 15;

/** Bouts per basho for lower divisions */
export const BOUTS_PER_BASHO_LOWER = 7;

/** Win rate randomness */
export const WIN_RATE_RANDOMNESS = 0.1;

/** Minimum win rate */
export const WIN_RATE_MIN = 0.25;

/** Maximum win rate */
export const WIN_RATE_MAX = 0.85;

/** Base yusho chance */
export const YUSHO_CHANCE_BASE = 0.001;

/** Yusho chance by rank */
export const YUSHO_CHANCE_YOKOZUNA = 0.1;
export const YUSHO_CHANCE_OZEKI = 0.04;
export const YUSHO_CHANCE_SEKIWAKE = 0.02;
export const YUSHO_CHANCE_KOMUSUBI = 0.01;
export const YUSHO_CHANCE_MAEGASHIRA = 0.002;

// ─────────────────────────────────────────
// Stat generation constants
// ─────────────────────────────────────────

/** Development profile probabilities */
export const PRODIGY_EARLY_PEAKER_CHANCE = 0.5;
export const JOURNEYMAN_LATE_BLOOMER_CHANCE = 0.7;

/** Fat-tail sampling */
export const FAT_TAIL_SAMPLING_CHANCE = 0.15;
export const FAT_TAIL_STD_DEV_MULTIPLIER = 2;

/** Stat clamping bounds */
export const STAT_MIN = 25;
export const STAT_MAX = 99;
export const CA_STAT_MIN = 10;
export const CA_STAT_MAX = 100;

/** Regional stat bonuses */
export const REGIONAL_BONUS_EAST_EUROPEAN_POWER = 12;
export const REGIONAL_BONUS_EAST_EUROPEAN_STAMINA = 8;
export const REGIONAL_BONUS_MONGOLIAN_TECHNIQUE = 10;
export const REGIONAL_BONUS_MONGOLIAN_SPEED = 5;
export const REGIONAL_BONUS_AMERICAS_TECHNIQUE = 4;
export const REGIONAL_BONUS_AMERICAS_SPEED = 8;
export const REGIONAL_BONUS_AMERICAS_ADAPTABILITY = 4;

/** Current ability noise */
export const CA_NOISE_MEAN = 0;
export const CA_NOISE_STD_DEV = 2;

/** Size clamping bounds */
export const WEIGHT_MIN = 70;
export const WEIGHT_MAX = 250;
export const HEIGHT_MIN = 150;
export const HEIGHT_MAX = 210;

/** Base stat means by rank */
export const BASE_MEAN_YOKOZUNA = 85;
export const BASE_MEAN_OZEKI = 75;
export const BASE_MEAN_SEKIWAKE_KOMUSUBI = 65;
export const BASE_MEAN_MAEGASHIRA = 55;
export const BASE_MEAN_LOWER_DIVISIONS = 40;

/** Stat generation stdDev */
export const STAT_GEN_STD_DEV = 8;

/** Weight generation */
export const WEIGHT_BASE_MEAN = 150;
export const WEIGHT_GEN_STD_DEV = 20;
export const WEIGHT_GEN_MIN = 80;
export const WEIGHT_GEN_MAX = 250;

/** Height generation */
export const HEIGHT_BASE_MEAN = 180;
export const HEIGHT_GEN_STD_DEV = 8;
export const HEIGHT_GEN_MIN = 160;
export const HEIGHT_GEN_MAX = 210;

// ─────────────────────────────────────────
// Naturalization constants
// ─────────────────────────────────────────

/** Career wins threshold for naturalization eligibility */
export const NATURALIZATION_CAREER_WINS_THRESHOLD = 400;

/** Age threshold for yokozuna naturalization */
export const NATURALIZATION_YOKOZUNA_AGE_THRESHOLD = 28;

/** Career wins threshold for ozeki naturalization */
export const NATURALIZATION_OZEKI_CAREER_WINS_THRESHOLD = 350;

/** Naturalization chance percentage */
export const NATURALIZATION_CHANCE_PERCENTAGE = 5;

// ─────────────────────────────────────────
// Registry/lifecycle constants
// ─────────────────────────────────────────

/** Recruitment window duration in weeks */
export const RECRUITMENT_WINDOW_WEEKS = 4;

/** Canonical neutral momentum — the integrator's rest state. */
export const MOMENTUM_NEUTRAL = 0;

/** Momentum max value */
export const MOMENTUM_MAX = 5;

/** Momentum min value */
export const MOMENTUM_MIN = -5;

/** Win rate threshold for high momentum gain */
export const WIN_RATE_HIGH_MOMENTUM_THRESHOLD = 0.7;

/** High momentum gain increment */
export const MOMENTUM_HIGH_GAIN = 2;

/** Win rate threshold for medium momentum gain */
export const WIN_RATE_MEDIUM_MOMENTUM_THRESHOLD = 0.55;

/** Medium momentum gain increment */
export const MOMENTUM_MEDIUM_GAIN = 1;

/** Win rate threshold for high momentum loss */
export const WIN_RATE_HIGH_MOMENTUM_LOSS_THRESHOLD = 0.35;

/** High momentum loss decrement */
export const MOMENTUM_HIGH_LOSS = 2;

/** Win rate threshold for medium momentum loss */
export const WIN_RATE_MEDIUM_MOMENTUM_LOSS_THRESHOLD = 0.45;

/** Medium momentum loss decrement */
export const MOMENTUM_MEDIUM_LOSS = 1;

/** HoF eligibility career wins threshold */
export const HOF_CAREER_WINS_THRESHOLD = 500;

/** Career win milestones */
export const CAREER_WIN_MILESTONES = [100, 200, 300, 500];

/** Career bout count milestones (total appearances: wins + losses) */
/** W Z — career-bout appearance counts that trigger a milestone callout (incl. the 300th). */
export const CAREER_BOUT_MILESTONES = [300, 500, 700, 1000, 1200];

// ─────────────────────────────────────────
// History/shikona constants
// ─────────────────────────────────────────

/** Career win milestone thresholds */
export const CAREER_WIN_MILESTONE_THRESHOLDS = [100, 500, 700, 1000];

/** Base shikona change probability */
export const SHIKONA_CHANGE_BASE_PROBABILITY = 0.3;

/** Shikona change probability by archetype */
export const SHIKONA_CHANGE_PROBABILITY_TRADITIONALIST = 0.5;
export const SHIKONA_CHANGE_PROBABILITY_TYRANT = 0.4;
export const SHIKONA_CHANGE_PROBABILITY_NURTURER = 0.25;
export const SHIKONA_CHANGE_PROBABILITY_SCIENTIST = 0.2;

/** Sanyaku promotion probability bonus */
export const SHIKONA_CHANGE_SANYAKU_BONUS = 0.2;

// ─────────────────────────────────────────
// H2H constants
// ─────────────────────────────────────────

/** Minimum matches for domination check */
export const H2H_DOMINATION_MIN_MATCHES = 4;

/** Domination win rate threshold */
export const H2H_DOMINATION_WIN_RATE_THRESHOLD = 0.75;

/** Deadlock win/loss difference threshold */
export const H2H_DEADLOCK_DIFF_THRESHOLD = 1;

/** Minimum matches for deadlock check */
export const H2H_DEADLOCK_MIN_MATCHES = 2;

/** Streak threshold for narrative */
export const H2H_STREAK_THRESHOLD = 3;

/** Max recent meetings to return */
export const H2H_MAX_RECENT_MEETINGS = 5;

/** Yotsu tactic thresholds */
export const TACTIC_YOTSU_BELT_THRESHOLD = 0.65;
export const TACTIC_YOTSU_STANDARD_THRESHOLD = 0.85;
export const TACTIC_YOTSU_OSHI_THRESHOLD = 0.985;

/** Oshi tactic thresholds */
export const TACTIC_OSHI_THRUST_THRESHOLD = 0.7;
export const TACTIC_OSHI_STANDARD_THRESHOLD = 0.85;
export const TACTIC_OSHI_YOTSU_THRESHOLD = 0.985;

/** Hybrid tactic thresholds */
export const TACTIC_HYBRID_YOTSU_THRESHOLD = 0.4;
export const TACTIC_HYBRID_OSHI_THRESHOLD = 0.8;
export const TACTIC_HYBRID_STANDARD_THRESHOLD = 0.985;

/** Tactical advantage win probability shift */
export const TACTICAL_ADVANTAGE_SHIFT = 0.15;

// ─────────────────────────────────────────
// Narrative constants
// ─────────────────────────────────────────

/** Intensity values by voice style */
export const INTENSITY_DRAMATIC = 3;
export const INTENSITY_UNDERSTATED = 1;
export const INTENSITY_FORMAL = 2;

/** Kensho base chances by tier */
export const KENSHO_CHANCE_TIER_1 = 0.95;
export const KENSHO_CHANCE_TIER_2 = 0.85;
export const KENSHO_CHANCE_TIER_3 = 0.7;
export const KENSHO_CHANCE_TIER_4 = 0.5;
export const KENSHO_CHANCE_TIER_5 = 0.15;

/** Kensho base counts by tier */
export const KENSHO_COUNT_TIER_1_BASE = 15;
export const KENSHO_COUNT_TIER_1_RANGE = 20;
export const KENSHO_COUNT_TIER_2_BASE = 8;
export const KENSHO_COUNT_TIER_2_RANGE = 12;
export const KENSHO_COUNT_TIER_3_BASE = 4;
export const KENSHO_COUNT_TIER_3_RANGE = 8;
export const KENSHO_COUNT_TIER_4_BASE = 2;
export const KENSHO_COUNT_TIER_4_RANGE = 4;
export const KENSHO_COUNT_TIER_5_BASE = 1;
export const KENSHO_COUNT_TIER_5_RANGE = 2;

/** Day threshold for kensho bonus */
export const KENSHO_DAY_THRESHOLD = 13;

/** Kensho late day chance bonus */
export const KENSHO_LATE_DAY_CHANCE_BONUS = 0.2;

/** Kensho late day count multiplier */
export const KENSHO_LATE_DAY_COUNT_MULTIPLIER = 1.3;

/** Ritual salt chance for understated voice */
export const RITUAL_SALT_CHANCE_UNDERSTATED = 0.5;

/** High stakes tier threshold */
export const HIGH_STAKES_TIER_THRESHOLD = 2;

/** Day thresholds for voice style */
export const VOICE_DRAMATIC_DAY_THRESHOLD = 13;
export const VOICE_UNDERSTATED_DAY_THRESHOLD = 5;

// ─────────────────────────────────────────
// Narrative band constants
// ─────────────────────────────────────────

/** Stat band thresholds */
export const STAT_BAND_STRUGGLING_MAX = 15;
export const STAT_BAND_LIMITED_MAX = 30;
export const STAT_BAND_DEVELOPING_MAX = 45;
export const STAT_BAND_CAPABLE_MAX = 60;
export const STAT_BAND_STRONG_MAX = 75;
export const STAT_BAND_OUTSTANDING_MAX = 90;

/** Fatigue band thresholds */
export const FATIGUE_BAND_FRESH_MAX = 10;
export const FATIGUE_BAND_ALERT_MAX = 25;
export const FATIGUE_BAND_LIGHT_MAX = 40;
export const FATIGUE_BAND_TIRED_MAX = 55;
export const FATIGUE_BAND_WORN_MAX = 70;
export const FATIGUE_BAND_EXHAUSTED_MAX = 85;

/** Rivalry heat band thresholds */
export const RIVALRY_HEAT_DORMANT_MAX = 20;
export const RIVALRY_HEAT_SIMMERING_MAX = 40;
export const RIVALRY_HEAT_HEATED_MAX = 65;
export const RIVALRY_HEAT_FIERCE_MAX = 85;

/** Potential band thresholds */
export const POTENTIAL_BAND_LIMITED_MAX = 35;
export const POTENTIAL_BAND_AVERAGE_MAX = 55;
export const POTENTIAL_BAND_SOLID_MAX = 72;
export const POTENTIAL_BAND_STAR_MAX = 88;

/** Scandal band thresholds */
export const SCANDAL_BAND_CLEAN_MAX = 10;
export const SCANDAL_BAND_WHISPERS_MAX = 30;
export const SCANDAL_BAND_SCRUTINY_MAX = 55;
export const SCANDAL_BAND_SCANDAL_MAX = 80;

/** Prize band thresholds (yen) */
export const PRIZE_BAND_NOMINAL_MAX = 10000;
export const PRIZE_BAND_MODEST_MAX = 100000;
export const PRIZE_BAND_NOTABLE_MAX = 1000000;
export const PRIZE_BAND_PRESTIGIOUS_MAX = 10000000;

/** Trait band thresholds */
export const TRAIT_BAND_NEGLIGIBLE_MAX = 20;
export const TRAIT_BAND_MINOR_MAX = 40;
export const TRAIT_BAND_MODERATE_MAX = 60;
export const TRAIT_BAND_STRONG_MAX = 80;

/** Condition descriptor thresholds */
export const CONDITION_ZEKKOUCHOU_MIN = 0.85;
export const CONDITION_BACHI_BACHI_MIN = 0.6;
export const CONDITION_IKI_GIRASHITE_MIN = 0.35;

/** Morale descriptor thresholds */
export const MORALE_SHIN_GI_TAI_MIN = 0.85;
export const MORALE_KIAI_JUUBUN_MIN = 0.6;
export const MORALE_MAYOI_MIN = 0.35;

/** Potential descriptor thresholds */
export const POTENTIAL_TAIKI_BANSEI_MIN = 90;
export const POTENTIAL_SOSHITSU_ARI_MIN = 75;
export const POTENTIAL_MIKAN_NO_TAIKI_MIN = 50;

/** Age band thresholds (years) */
export const AGE_BAND_PRODIGY_MAX = 20;
export const AGE_BAND_YOUNG_MAX = 25;
export const AGE_BAND_PRIME_MAX = 32;
export const AGE_BAND_VETERAN_MAX = 38;
export const AGE_BAND_AGING_MAX = 43;

/** Experience band thresholds */
export const EXPERIENCE_BAND_NOVICE_MAX = 20;
export const EXPERIENCE_BAND_DEVELOPING_MAX = 40;
export const EXPERIENCE_BAND_SEASONED_MAX = 60;
export const EXPERIENCE_BAND_VETERAN_MAX = 80;

/** Weight band thresholds (kg) */
export const WEIGHT_BAND_LEAN_MAX = 100;
export const WEIGHT_BAND_SOLID_MAX = 120;
export const WEIGHT_BAND_POWERFUL_MAX = 150;
export const WEIGHT_BAND_MASSIVE_MAX = 180;

/** Reputation band thresholds */
export const REPUTATION_BAND_OBSCURE_MAX = 20;
export const REPUTATION_BAND_KNOWN_MAX = 40;
export const REPUTATION_BAND_RESPECTED_MAX = 60;
export const REPUTATION_BAND_RENOWNED_MAX = 80;

/** Injury severity band thresholds */
export const INJURY_SEVERITY_MINIMAL_MAX = 20;
export const INJURY_SEVERITY_MILD_MAX = 40;
export const INJURY_SEVERITY_MODERATE_MAX = 60;
export const INJURY_SEVERITY_SEVERE_MAX = 80;

/** Win rate band thresholds (%) */
export const WIN_RATE_BAND_DISMAL_MAX = 25;
export const WIN_RATE_BAND_POOR_MAX = 40;
export const WIN_RATE_BAND_MEDIOCRE_MAX = 48;
export const WIN_RATE_BAND_DECENT_MAX = 55;
export const WIN_RATE_BAND_STRONG_MAX = 65;

/** Height band thresholds (cm) */
export const HEIGHT_BAND_SHORT_MAX = 170;
export const HEIGHT_BAND_AVERAGE_MAX = 182;
export const HEIGHT_BAND_TALL_MAX = 192;
export const HEIGHT_BAND_GIANT_MAX = 200;

/** Ozeki-run narrative thresholds (recent wins across ~3 basho) */
export const OZEKI_RUN_MIN_WINS = 20;
export const OZEKI_RUN_BRINK_MIN = 30;

/** Yokozuna support thresholds (mediaHeat 0-100) */
export const YOKOZUNA_SUPPORT_STRONG_MIN = 75;
export const YOKOZUNA_SUPPORT_ADEQUATE_MIN = 50;

// Prodigy constants
export const PRODIGY_BIRTH_YEAR_MIN = 2000;
export const PRODIGY_BIRTH_YEAR_MAX = 2010;
export const PRODIGY_STAT_CEILING_MIN = 85;
export const PRODIGY_STAT_CEILING_MAX = 99;
export const PRODIGY_STAT_FLOOR_MIN = 60;
export const PRODIGY_STAT_FLOOR_MAX = 75;

// Talent seed range
export const TALENT_SEED_MIN = 0;
export const TALENT_SEED_MAX = 100;

// Temperament range
export const TEMPERAMENT_MIN = 0;
export const TEMPERAMENT_MAX = 100;

// Amateur star tag chance
export const AMATEUR_STAR_TAG_CHANCE = 0.8;

// Japanese prefectures count
export const JAPANESE_PREFECTURES_COUNT = 20;

// Emergent prodigy chance
export const EMERGENT_PRODIGY_CHANCE = 0.015;

// Prodigy stat bonus
export const PRODIGY_STAT_BONUS = 12;

// Prodigy development speed multiplier
export const PRODIGY_DEVELOPMENT_SPEED_MULTIPLIER = 1.25;

// Birth year ranges
export const UNIVERSITY_BIRTH_YEAR_RANGE = 7;
export const OTHER_BIRTH_YEAR_RANGE = 3;

// Reputation seed range
export const REPUTATION_SEED_MIN = 0;
export const REPUTATION_SEED_MAX = 100;

// ─────────────────────────────────────────
// NHK PBP Narrative constants
// ─────────────────────────────────────────

/** Probability of injury mention in pre-bout narrative (0-1) */
export const INJURY_MENTION_CHANCE = 0.6;

/** Probability of post-bout interview (0-1) */
export const INTERVIEW_CHANCE = 0.25;

/** W AA — chance a veteran winner gets the "where does the energy come from?" question. */
export const ENERGY_SOURCE_INTERVIEW_CHANCE = 0.25;

/** Weight difference threshold (kg) for physical comparison narrative */
export const WEIGHT_DIFF_THRESHOLD = 20;

/** Height difference threshold (cm) for physical comparison narrative */
export const HEIGHT_DIFF_THRESHOLD = 10;

/** Probability of fighting style description in pre-bout narrative (0-1) */
export const STYLE_DESC_CHANCE = 0.4;

/** Age difference threshold (years) for veteran/youngster narrative */
export const AGE_DIFF_THRESHOLD = 10;

/** Days before/after birthday to trigger birthday mention */
export const BIRTHDAY_WINDOW_DAYS = 2;

/** Earliest basho day to call someone winless */
export const WINLESS_MENTION_MIN_DAY = 3;

/** Earliest basho day where first win is noteworthy */
export const FIRST_WIN_MENTION_MIN_DAY = 4;

/** Minimum wins for leaderboard to be mentioned (meaningful data) */
export const LEADERBOARD_MIN_LEADER_WINS = 4;

/** Momentum score threshold above which a momentum narrative line is generated */
export const MOMENTUM_NARRATIVE_THRESHOLD = 15;

/** Senshuraku (final day) of a basho */
export const SENSURAKU_DAY = 15;

/** Consecutive-basho streak (zero absences) worth narrating as an Iron Man run */
export const IRON_MAN_BEAT_THRESHOLD = 25;

/** Age at which a rikishi is narrated as the division's elder */
export const OLDEST_DIVISION_AGE = 38;

// ─────────────────────────────────────────
// Personality & Press Persona constants
// ─────────────────────────────────────────

/** Minimum number of personality traits per rikishi */
export const PERSONALITY_TRAITS_PER_RIKISHI_MIN = 2;

/** Maximum number of personality traits per rikishi */
export const PERSONALITY_TRAITS_PER_RIKISHI_MAX = 4;

/** Probability that a personality trait modifier fires on an interview answer (0-1) */
export const TRAIT_MODIFIER_CHANCE = 0.4;

/** Stress threshold above which interview answers become terse */
export const STRESS_TERSE_THRESHOLD = 70;

/** MediaSavvy threshold above which interview answers are polished */
export const MEDIA_SAVVY_POLISHED_THRESHOLD = 70;

/** Press persona assignment thresholds */
export const PRESS_PERSONA_CELEBRITY_MEDIA_SAVVY = 75;
export const PRESS_PERSONA_CELEBRITY_DISCIPLINE = 60;
export const PRESS_PERSONA_FIREBRAND_MEDIA_SAVVY = 70;
export const PRESS_PERSONA_STOIC_DISCIPLINE = 75;
export const PRESS_PERSONA_VILLAIN_DISCIPLINE = 35;

/** Full personality trait pool */
export const PERSONALITY_TRAITS = [
  "aggressive",
  "calm",
  "witty",
  "humble",
  "boastful",
  "philosophical",
  "laconic",
  "emotional",
  "analytical",
  "traditional",
  "rebellious",
  "gentle",
] as const;

/** Trait weights by combat archetype (higher = more likely for that archetype) */
export const TRAIT_WEIGHTS: Record<string, Partial<Record<string, number>>> = {
  calm: { defensive: 2, yotsu: 1.5, giant: 1.5 },
  aggressive: { oshi: 2, tsuppari: 2, speedster: 1.5 },
  witty: { trickster: 2, hybrid: 1.5 },
  humble: { yotsu: 1.5, giant: 1.5, defensive: 1.5 },
  boastful: { oshi: 1.5, tsuppari: 2 },
  philosophical: { yotsu: 2, defensive: 1.5, hybrid: 1 },
  laconic: { giant: 2.5, oshi: 1.5, defensive: 1.5 },
  emotional: { speedster: 2, tsuppari: 1.5 },
  analytical: { defensive: 2, hybrid: 1.5, trickster: 1 },
  traditional: { yotsu: 2, giant: 1.5 },
  rebellious: { trickster: 2, tsuppari: 1.5 },
  gentle: { giant: 2, yotsu: 1.5 },
};

/** Behavior-based trait weight modifiers */
export const BEHAVIOR_TRAIT_WEIGHTS: Record<
  string,
  { stat: "discipline" | "mediaSavvy"; threshold: number; weight: number }
> = {
  calm: { stat: "discipline", threshold: 70, weight: 2 },
  humble: { stat: "discipline", threshold: 70, weight: 1.5 },
  traditional: { stat: "discipline", threshold: 70, weight: 1.5 },
  laconic: { stat: "discipline", threshold: 75, weight: 1.5 },
  boastful: { stat: "discipline", threshold: 35, weight: 1.5 },
  aggressive: { stat: "discipline", threshold: 35, weight: 1.5 },
  rebellious: { stat: "discipline", threshold: 35, weight: 1.5 },
  emotional: { stat: "discipline", threshold: 35, weight: 1.5 },
  witty: { stat: "mediaSavvy", threshold: 65, weight: 2 },
  philosophical: { stat: "mediaSavvy", threshold: 65, weight: 1.5 },
  analytical: { stat: "mediaSavvy", threshold: 60, weight: 1.5 },
};

// ─────────────────────────────────────────
// Narrative feature constants
// ─────────────────────────────────────────

/** Chance per rikishi per basho day to oversleep and miss their bout */
export const OVERSLEEP_CHANCE = 0.005;

/** Motivation penalty for oversleeping incident */
export const OVERSLEEP_MOTIVATION_PENALTY = 10;

/** Basho cycles after which oversleptBasho flag clears (6 basho = 1 year) */
export const OVERSLEEP_CLEAR_CYCLES = 6;

/** Motivation boost from oyakata mid-basho intervention */
export const INTERVENTION_MOTIVATION_BOOST = 5;

/** Minimum consecutive losses to allow oyakata intervention */
export const INTERVENTION_MIN_LOSSES = 2;

/** Basho day range for oyakata intervention (inclusive) */
export const INTERVENTION_DAY_MIN = 5;
export const INTERVENTION_DAY_MAX = 13;

/** Chance for a rikishi to have the poor eyesight quirk */
export const POOR_EYESIGHT_CHANCE = 0.02;

// ─────────────────────────────────────────
// Candidate builder constants
// ─────────────────────────────────────────

/** Chance that a generated rikishi is foreign */
export const FOREIGN_RECRUIT_CHANCE = 0.15;

/** Share of foreign recruits that are Mongolian */
export const MONGOLIAN_SHARE = 0.7;

/** PA average reference point for heya prefix boost */
export const PA_BOOST_REF = 55;

/** PA boost divisor */
export const PA_BOOST_DIVISOR = 120;

/** PA boost maximum */
export const PA_BOOST_MAX = 0.3;

/** Prodigy profile heya prefix boost */
export const PROFILE_BOOST_PRODIGY = 0.15;

/** Late bloomer profile heya prefix boost */
export const PROFILE_BOOST_LATE_BLOOMER = 0.05;

/** Journeyman profile heya prefix boost (negative) */
export const PROFILE_BOOST_JOURNEYMAN = -0.1;

// ─────────────────────────────────────────
// Heya stature tier thresholds
// ─────────────────────────────────────────

/** Stature tier threshold for legendary */
export const HEYA_STATURE_TIER_LEGENDARY = 0.1;

/** Stature tier threshold for powerful */
export const HEYA_STATURE_TIER_POWERFUL = 0.25;

/** Stature tier threshold for established */
export const HEYA_STATURE_TIER_ESTABLISHED = 0.5;

/** Stature tier threshold for rebuilding */
export const HEYA_STATURE_TIER_REBUILDING = 0.7;

/** Stature tier threshold for fragile */
export const HEYA_STATURE_TIER_FRAGILE = 0.85;

/** Elite tier threshold for prestige and funds */
export const HEYA_ELITE_TIER_THRESHOLD = 0.2;

// ─────────────────────────────────────────
// Roster factory constants
// ─────────────────────────────────────────

/** Chance for a stable to be eligible when barely below tier weight */
export const ROSTER_TIER_FALLBACK_CHANCE = 0.7;

// ─────────────────────────────────────────
// Sponsor category roll thresholds
// ─────────────────────────────────────────

/** Sponsor category roll threshold for local business */
export const SPONSOR_CATEGORY_LOCAL_BUSINESS = 0.3;

/** Sponsor category roll threshold for regional corporation */
export const SPONSOR_CATEGORY_REGIONAL_CORP = 0.5;

/** Sponsor category roll threshold for national brand */
export const SPONSOR_CATEGORY_NATIONAL_BRAND = 0.62;

/** Sponsor category roll threshold for alumni association */
export const SPONSOR_CATEGORY_ALUMNI = 0.72;

/** Sponsor category roll threshold for cultural foundation */
export const SPONSOR_CATEGORY_CULTURAL = 0.82;

/** Sponsor category roll threshold for private benefactor */
export const SPONSOR_CATEGORY_PRIVATE_BENEFACTOR = 0.94;

// ─────────────────────────────────────────
// Maezumo constants
// ─────────────────────────────────────────

/** Number of stats averaged for maezumo assessment */
export const MAEZUMO_STAT_COUNT = 7;

/** Default stat value when undefined in maezumo assessment */
export const MAEZUMO_DEFAULT_STAT = 50;

/** Base rank number for maezumo placement */
export const MAEZUMO_RANK_BASE = 50;

/** Rank range subtracted from base based on stat average */
export const MAEZUMO_RANK_RANGE = 45;

/** Jitter range for maezumo rank variation */
export const MAEZUMO_JITTER_MIN = -5;
export const MAEZUMO_JITTER_MAX = 5;

/** Minimum rank number after maezumo placement */
export const MAEZUMO_RANK_MIN = 1;

/** Maximum rank number after maezumo placement */
export const MAEZUMO_RANK_MAX = 50;

// ─────────────────────────────────────────
// Family / school / practice bonds (W H)
// ─────────────────────────────────────────

/** Amateur sumo programs recruits can come from */
export const SUMO_SCHOOLS: readonly string[] = [
  "Saitama Sakae",
  "Tottori Johoku",
  "Nippon Sport Science University",
  "Toyo University",
  "Nihon University",
  "Kindai University",
  "Meitoku Gijuku",
  "Niijima Gakuen",
];

/** Chance a domestic pool candidate (high school / university) carries a named school */
export const SCHOOL_ORIGIN_CHANCE = 0.35;

/** Chance an intake also mints a sibling rikishi */
export const SIBLING_CHANCE = 0.04;

/** Maximum birth-year gap between siblings */
export const SIBLING_MAX_AGE_GAP = 4;

/** Genesis worldgen seeds this many established-career brother pairs (kyodai)
 * into the initial roster — real ozumo carries roughly a dozen concurrent
 * sibling pairs across the divisions at any time, and the torikumi sibling
 * constraint plus shared-parent family graph are dead texture without them.
 * Intake-minted pairs (SIBLING_CHANCE) then accrete on top in play. */
export const GENESIS_KYODAI_PAIR_TARGET = 10;

/** Per-candidate chance a same-school rikishi in another heya becomes a keiko partner */
export const PRACTICE_PARTNER_CHANCE = 0.2;

/** Max keiko partners linked at materialization */
export const PRACTICE_PARTNER_MAX = 2;

/** Common family names for generated realName values */
export const JAPANESE_FAMILY_NAMES: readonly string[] = [
  // The genuine Japanese surname landscape — the top-of-registry staples
  // plus the regional and less-common names a real population carries.
  "Sato",
  "Suzuki",
  "Takahashi",
  "Tanaka",
  "Watanabe",
  "Ito",
  "Yamamoto",
  "Nakamura",
  "Kobayashi",
  "Kato",
  "Yoshida",
  "Yamada",
  "Sasaki",
  "Yamaguchi",
  "Saito",
  "Matsumoto",
  "Inoue",
  "Kimura",
  "Hayashi",
  "Shimizu",
  "Yamazaki",
  "Mori",
  "Abe",
  "Ikeda",
  "Hashimoto",
  "Yamashita",
  "Ishikawa",
  "Nakajima",
  "Maeda",
  "Fujita",
  "Ogawa",
  "Okada",
  "Goto",
  "Hasegawa",
  "Murakami",
  "Kondo",
  "Endo",
  "Sakamoto",
  "Kudo",
  "Nishimura",
  "Fukuda",
  "Ota",
  "Miura",
  "Fujiwara",
  "Okazaki",
  "Matsuda",
  "Harada",
  "Nakano",
  "Ono",
  "Tamura",
  "Takeuchi",
  "Kaneko",
  "Wada",
  "Nakagawa",
  "Ueda",
  "Hoshino",
  "Kuroda",
  "Hirano",
  "Naito",
  "Iwasaki",
  "Sakurai",
  "Kubo",
  "Maruyama",
  "Hattori",
  "Kawai",
  "Takeda",
  "Otsuka",
  "Miyamoto",
  "Uchida",
  "Matsui",
  "Kikuchi",
  "Nozaki",
  "Sugimoto",
  "Furukawa",
  "Aoki",
  "Kawaguchi",
  "Mochizuki",
  "Otsubo",
  "Shibata",
  "Hirata",
  "Tanimoto",
  "Kurihara",
  "Tsuchiya",
  "Sekine",
  "Nagai",
  "Komatsu",
  "Oishi",
  "Igarashi",
];

/** Common given names for generated realName values */
export const JAPANESE_GIVEN_NAMES: readonly string[] = [
  // Modern-era staples alongside the older-generation names veterans and
  // oyakata carry — rikishi intake spans generations.
  "Haruto",
  "Yuto",
  "Sota",
  "Kaito",
  "Ren",
  "Daiki",
  "Shota",
  "Kosei",
  "Ryota",
  "Kazuki",
  "Taiga",
  "Hayato",
  "Koki",
  "Sho",
  "Takumi",
  "Yuki",
  "Kenta",
  "Ryuji",
  "Tsubasa",
  "Shoma",
  "Itsuki",
  "Riku",
  "Sosuke",
  "Takeru",
  "Masato",
  "Yuya",
  "Daisuke",
  "Naoki",
  "Tomoya",
  "Shinya",
  "Kenji",
  "Tetsuo",
  "Osamu",
  "Masaru",
  "Akira",
  "Takeshi",
  "Hiroshi",
  "Kiyoshi",
  "Minoru",
  "Tadashi",
  "Katsumi",
  "Shuji",
  "Isamu",
  "Jiro",
  "Saburo",
  "Ichiro",
  "Kazuo",
  "Yoshio",
  "Masao",
  "Shigeru",
  "Takashi",
  "Noboru",
  "Hajime",
  "Mitsuo",
  "Yukio",
  "Goro",
  "Tatsuya",
  "Yuji",
  "Kohei",
  "Shun",
  "Kanta",
  "Keisuke",
  "Makoto",
  "Satoshi",
  "Tomohiro",
  "Yusuke",
  "Ryo",
  "Taichi",
];

/**
 * Genesis heya→ichimon alignment (fixed clan membership, 2026 real world).
 * Nishonoseki 17 / Dewanoumi 14 / Isegahama 5 / Tokitsukaze 5 / Takasago 4
 * — the two great clans hold 31 of 45 stables and ~60% of the banzuke.
 * Memberships follow the real 2026 JSA alignments; unknown names
 * (founded stables) still draw a random clan in createHeyaWithOyakata.
 */
export const HEYA_ICHIMON: Record<string, IchimonName> = {
  // — Nishonoseki ichimon (17) —
  Nishonoseki: "Nishonoseki",
  Hanaregoma: "Nishonoseki",
  Hidenoyama: "Nishonoseki",
  Kataonami: "Nishonoseki",
  Minato: "Nishonoseki",
  Minatogawa: "Nishonoseki",
  Nakamura: "Nishonoseki",
  Naruto: "Nishonoseki",
  Nishiiwa: "Nishonoseki",
  Onomatsu: "Nishonoseki",
  Oshiogawa: "Nishonoseki",
  Sadogatake: "Nishonoseki",
  Shibatayama: "Nishonoseki",
  Tagonoura: "Nishonoseki",
  Takadagawa: "Nishonoseki",
  Takekuma: "Nishonoseki",
  Tokiwayama: "Nishonoseki",
  // — Dewanoumi ichimon (14) —
  Dewanoumi: "Dewanoumi",
  Fujishima: "Dewanoumi",
  Futagoyama: "Dewanoumi",
  Ikazuchi: "Dewanoumi",
  Kasugano: "Dewanoumi",
  Kise: "Dewanoumi",
  Musashigawa: "Dewanoumi",
  Onoe: "Dewanoumi",
  Otowayama: "Dewanoumi",
  Sakaigawa: "Dewanoumi",
  Shikihide: "Dewanoumi",
  Tamanoi: "Dewanoumi",
  Tatsunami: "Dewanoumi",
  Yamahibiki: "Dewanoumi",
  // — Isegahama ichimon (5) —
  Isegahama: "Isegahama",
  Ajigawa: "Isegahama",
  Asahiyama: "Isegahama",
  Asakayama: "Isegahama",
  Oshima: "Isegahama",
  // — Tokitsukaze ichimon (5) —
  Tokitsukaze: "Tokitsukaze",
  Arashio: "Tokitsukaze",
  Isenoumi: "Tokitsukaze",
  Oitekaze: "Tokitsukaze",
  Shikoroyama: "Tokitsukaze",
  // — Takasago ichimon (4) —
  Takasago: "Takasago",
  Kokonoe: "Takasago",
  Hakkaku: "Takasago",
  Nishikido: "Takasago",
};

/**
 * Per-heya active-roster targets (JSA 2026 tallies, Σ = 588).
 *
 * Replaces the flat TARGET_ROSTER_SIZE demographic floor: real stable
 * sizes are heavy-tailed — Isegahama fields 33 while the newest rooms
 * hold ~5 — so the population controller, vacancy allocator, and NPC
 * appetite all key off this map. Genesis stamps each stable's value onto
 * `heya.rosterTarget`; a stable absent from the map (a mid-game founding)
 * draws from `ROSTER_TARGET_BY_STATURE` instead.
 */
export const HEYA_ROSTER_TARGETS: Record<string, number> = {
  // — Nishonoseki ichimon (17) —
  Nishonoseki: 23,
  Hanaregoma: 7,
  Hidenoyama: 7,
  Kataonami: 12,
  Minato: 6,
  Minatogawa: 6,
  Nakamura: 6,
  Naruto: 15,
  Nishiiwa: 6,
  Onomatsu: 8,
  Oshiogawa: 8,
  Sadogatake: 22,
  Shibatayama: 12,
  Tagonoura: 13,
  Takadagawa: 19,
  Takekuma: 6,
  Tokiwayama: 6,
  // — Dewanoumi ichimon (14) —
  Dewanoumi: 17,
  Fujishima: 16,
  Futagoyama: 18,
  Ikazuchi: 9,
  Kasugano: 18,
  Kise: 18,
  Musashigawa: 14,
  Onoe: 15,
  Otowayama: 8,
  Sakaigawa: 24,
  Shikihide: 9,
  Tamanoi: 24,
  Tatsunami: 16,
  Yamahibiki: 11,
  // — Isegahama ichimon (5) —
  Isegahama: 33,
  Ajigawa: 12,
  Asahiyama: 7,
  Asakayama: 13,
  Oshima: 7,
  // — Tokitsukaze ichimon (5) —
  Tokitsukaze: 14,
  Arashio: 8,
  Isenoumi: 8,
  Oitekaze: 21,
  Shikoroyama: 7,
  // — Takasago ichimon (4) —
  Takasago: 26,
  Kokonoe: 19,
  Hakkaku: 9,
  Nishikido: 5,
};

/**
 * Roster target for a stable with no entry in `HEYA_ROSTER_TARGETS`
 * (a mid-game founding) — stature is the best proxy for how big a new
 * room plausibly grows. A fresh dokuritsu branch starts at the bottom
 * (real branch stables open with a handful of deshi).
 */
export const ROSTER_TARGET_BY_STATURE: Record<StatureBand, number> = {
  legendary: 24,
  powerful: 18,
  established: 12,
  rebuilding: 8,
  fragile: 5,
  new: 4,
};

/** Fallback target for a heya missing `rosterTarget` entirely (≈ league mean). */
export const DEFAULT_ROSTER_TARGET = 13;

/**
 * L4A organic/backfill separation (plan-d4440296c7a233a4 §4 L4A): the
 * system-backfill population backstop fires ONLY when the active population
 * drops strictly below this ratio of `computePopulationTarget` — everything
 * above it is organic recruitment that honors each stable's own bid policy.
 * The backstop exists for catastrophic demographic protection, not as a
 * weekly force-feed bypass of managerial intent (the pre-L4A inversion).
 */
export const POPULATION_BACKFILL_TRIGGER_RATIO = 0.9;

/**
 * Per-heya rescue floor: a stable below this roster size receives rescue
 * intake regardless of global demographic health — a skeleton roster is a
 * local catastrophe even in a healthy league.
 */
export const HEYA_RESCUE_ROSTER_FLOOR = 6;

// W AA12 — makushita → juryo (sekitori debut) is the most common real-world
// rename threshold; it uses its own probability, not the makuuchi base.
export const SHIKONA_CHANGE_SEKITORI_PROBABILITY = 0.45;

/**
 * Genesis current-ability floors by division — real sumo's selection
 * compression. Genesis assigns rank first and rolls stats second, so
 * aging/low-PA rolls placed catastrophically hopeless rikishi in divisions
 * they could never have survived in (measured year-1: stat-31 core mean at
 * maegashira9 vs division average 60.6 — the winless-population driver).
 * A rikishi who declined that far would have been demoted long before the
 * world starts. Genesis clamps core stats to these floors; recruitment is
 * unaffected (new entrants honestly start weak in jonokuchi).
 */
export const GENESIS_CA_FLOOR_BY_DIVISION: Record<string, number> = {
  makuuchi: 47,
  juryo: 40,
  makushita: 33,
  sandanme: 27,
  jonidan: 22,
  jonokuchi: 18,
};
