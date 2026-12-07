import { SeededRNG, rngFromSeed } from "@/engine/core/rng";
import type {
  Sponsor,
  SponsorTier,
  SponsorCategory,
  SponsorTone,
  SponsorPool,
} from "@/engine/types/sponsors";
import {
  SPONSOR_CATEGORY_LOCAL_BUSINESS,
  SPONSOR_CATEGORY_REGIONAL_CORP,
  SPONSOR_CATEGORY_NATIONAL_BRAND,
  SPONSOR_CATEGORY_ALUMNI,
  SPONSOR_CATEGORY_CULTURAL,
  SPONSOR_CATEGORY_PRIVATE_BENEFACTOR,
} from "@/constants/engine/generation";

// === NAME-PART POOLS ===
// Real-life inspiration, fictional composition. The sumo sponsorship ecosystem:
// kensho envelopes are dominated by food brands (the gyūdon chain is the iconic
// one), brewers, and consumer goods; heya koenkai are built on local trades —
// chanko restaurants run by ex-rikishi, ryokan, construction firms, co-ops
// supporting hometown boys. Media companies genuinely sponsor: the sports
// dailies and broadcasters below are real outlets, per design direction.

const FAMILY = [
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
  "Ishikawa",
  "Nakagawa",
  "Ueda",
  "Kuroda",
  "Ogawa",
  "Fujita",
  "Okada",
  "Hasegawa",
  "Murakami",
  "Endo",
  "Sakamoto",
  "Takeda",
  "Ueno",
  "Nishimura",
  "Fukuda",
  "Ota",
  "Miura",
  "Fujiwara",
  "Okazaki",
  "Hattori",
];

const PLACES = [
  "Hokkaido",
  "Aomori",
  "Sendai",
  "Niigata",
  "Kanazawa",
  "Kanto",
  "Nagano",
  "Shizuoka",
  "Nagoya",
  "Kyoto",
  "Osaka",
  "Kobe",
  "Okayama",
  "Hiroshima",
  "Matsuyama",
  "Kochi",
  "Fukuoka",
  "Kumamoto",
  "Kagoshima",
  "Okinawa",
];

/** Evocative Japanese-flavored words for brand composition (invented brands, no trademarks). */
const EVOCATIVE = [
  "Hinode",
  "Yamato",
  "Homare",
  "Hayabusa",
  "Sakura",
  "Kintaro",
  "Takamori",
  "Asakaze",
  "Kumotori",
  "Shirakaba",
  "Akebono",
  "Hagane",
  "Kurogane",
  "Ohtori",
  "Hatsuyuki",
  "Kasane",
  "Miyabi",
  "Towa",
  "Hokusei",
  "Isami",
];

/** Flashy pachinko-parlor-style words. */
const FLASHY = ["Kinpai", "Daikoku", "Ebisu", "Ryujin", "Kintoki", "Takara"];

function compose(template: string, rng: SeededRNG): string {
  const pickFrom = (arr: readonly string[]) => arr[Math.floor(rng.next() * arr.length)];
  return template
    .replace("{F}", pickFrom(FAMILY))
    .replace("{P}", pickFrom(PLACES))
    .replace("{E}", pickFrom(EVOCATIVE))
    .replace("{X}", pickFrom(FLASHY));
}

// === ARCHETYPE TABLE ===

interface SponsorArchetype {
  key: string;
  tiers: readonly SponsorTier[];
  categories: readonly SponsorCategory[];
  tones: readonly SponsorTone[];
  industryTag: string;
  /** Display-name templates; {F}=family {P}=place {E}=evocative {X}=flashy. Literal names allowed. */
  names: readonly string[];
}

const LOCAL_TRADES: SponsorArchetype[] = [
  {
    key: "chanko_restaurant",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["local", "traditional"],
    industryTag: "foods",
    names: ["{F} Chanko", "Chanko {F}-ya", "{F}-be Chanko"],
  },
  {
    key: "izakaya",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["local"],
    industryTag: "hospitality",
    names: ["Izakaya {F}", "{F} Saketen"],
  },
  {
    key: "ryokan",
    tiers: ["T0", "T1", "T2"],
    categories: ["local_business"],
    tones: ["traditional", "local"],
    industryTag: "hospitality",
    names: ["{F} Ryokan", "{P} Onsen-kan", "{E}-so Ryokan"],
  },
  {
    key: "ryotei",
    tiers: ["T1", "T2"],
    categories: ["local_business"],
    tones: ["traditional", "luxury"],
    industryTag: "hospitality",
    names: ["Ryotei {F}", "{E}-tei"],
  },
  {
    key: "clinic",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["modern", "local"],
    industryTag: "retail",
    names: ["{F} Dental Clinic", "{F} Clinic"],
  },
  {
    key: "small_construction",
    tiers: ["T0", "T1", "T2"],
    categories: ["local_business"],
    tones: ["industrial", "local"],
    industryTag: "construction",
    names: ["{F} Kensetsu", "{F} Construction"],
  },
  {
    key: "car_dealer",
    tiers: ["T0", "T1", "T2"],
    categories: ["local_business"],
    tones: ["local", "modern"],
    industryTag: "retail",
    names: ["{F} Motors", "{P} Auto Sales"],
  },
  {
    key: "fish_wholesaler",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["traditional", "local"],
    industryTag: "foods",
    names: ["{F} Suisan", "Uoichi {F}", "{P} Seafood"],
  },
  {
    key: "produce_wholesaler",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["traditional", "local"],
    industryTag: "foods",
    names: ["{F} Seika", "{F} Produce"],
  },
  {
    key: "butcher",
    tiers: ["T0"],
    categories: ["local_business"],
    tones: ["local", "traditional"],
    industryTag: "foods",
    names: ["{F} Meats", "Niku no {F}"],
  },
  {
    key: "kimono_draper",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["traditional"],
    industryTag: "retail",
    names: ["{F} Gofukuya", "{E} Kimono"],
  },
  {
    key: "taxi",
    tiers: ["T0", "T1"],
    categories: ["local_business"],
    tones: ["local"],
    industryTag: "logistics",
    names: ["{F} Kotsu", "{P} Taxi"],
  },
  {
    key: "bakery",
    tiers: ["T0"],
    categories: ["local_business"],
    tones: ["local"],
    industryTag: "foods",
    names: ["{F} Bakery"],
  },
  {
    key: "pachinko",
    tiers: ["T0", "T1", "T2"],
    categories: ["local_business"],
    tones: ["modern", "local"],
    industryTag: "hospitality",
    names: ["Pachinko {X}", "{X} Hall"],
  },
  {
    key: "agricultural_coop",
    tiers: ["T1", "T2"],
    categories: ["local_business"],
    tones: ["civic", "local"],
    industryTag: "foods",
    names: ["{P} Agricultural Co-op"],
  },
  {
    key: "fisheries_coop",
    tiers: ["T1", "T2"],
    categories: ["local_business"],
    tones: ["civic", "local"],
    industryTag: "foods",
    names: ["{P} Fisheries Co-op"],
  },
];

const REGIONAL_CORPS: SponsorArchetype[] = [
  {
    key: "regional_bank",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation"],
    tones: ["civic", "traditional"],
    industryTag: "finance",
    names: ["{P} Bank", "{P} Shinkin"],
  },
  {
    key: "regional_railway",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation"],
    tones: ["civic"],
    industryTag: "logistics",
    names: ["{P} Railways", "{P} Dentetsu"],
  },
  {
    key: "sake_brewer",
    tiers: ["T1", "T2", "T3"],
    categories: ["local_business", "regional_corporation"],
    tones: ["traditional"],
    industryTag: "foods",
    names: ["{E} Shuzo", "{F} Shuzoten", "{E} Sake Brewery"],
  },
  {
    key: "shochu_distiller",
    tiers: ["T1", "T2"],
    categories: ["local_business", "regional_corporation"],
    tones: ["traditional"],
    industryTag: "foods",
    names: ["{P} Shochu Distillery", "{E} Distillery"],
  },
  {
    key: "regional_foods",
    tiers: ["T1", "T2"],
    categories: ["regional_corporation"],
    tones: ["local", "civic"],
    industryTag: "foods",
    names: ["{P} Foods", "{E} Foods"],
  },
  {
    key: "regional_construction",
    tiers: ["T1", "T2", "T3"],
    categories: ["regional_corporation"],
    tones: ["industrial"],
    industryTag: "construction",
    names: ["{P} Kensetsu Group", "{E} Construction Group"],
  },
  {
    key: "department_store",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation"],
    tones: ["luxury", "civic"],
    industryTag: "retail",
    names: ["{P} Department Store", "{E} Department Store"],
  },
  // Real regional papers — press sponsorship is genuine sumo culture.
  {
    key: "regional_newspaper",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation"],
    tones: ["civic"],
    industryTag: "media",
    names: [
      "Hokkaido Shimbun",
      "Kyoto Shimbun",
      "Kobe Shimbun",
      "Chugoku Shimbun",
      "Nishinippon Shimbun",
      "Niigata Nippo",
      "Shizuoka Shimbun",
      "Shinano Mainichi Shimbun",
    ],
  },
  {
    key: "regional_tv",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation"],
    tones: ["modern", "civic"],
    industryTag: "media",
    names: ["{P} Television", "{P} Broadcasting"],
  },
];

const NATIONAL_BRANDS: SponsorArchetype[] = [
  // The kensho-culture icons — food brands dominate the envelope parade.
  {
    key: "gyudon_chain",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "foods",
    names: ["Hagiya Gyudon", "Kinuya Gyudon", "Sumiyoshi-ya Gyudon", "{E}-ya Gyudon"],
  },
  {
    key: "natto_maker",
    tiers: ["T1", "T2", "T3"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["traditional"],
    industryTag: "foods",
    names: ["Mito Natto", "{E} Natto Foods", "{P} Natto"],
  },
  {
    key: "soy_sauce",
    tiers: ["T2", "T3", "T4"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["traditional"],
    industryTag: "foods",
    names: ["{F} Shoyu", "{E} Shoyu Brewery"],
  },
  {
    key: "tea_company",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["traditional"],
    industryTag: "foods",
    names: ["{E} Tea", "{F} Chaen"],
  },
  {
    key: "confectionery",
    tiers: ["T2", "T3", "T4"],
    categories: ["national_brand", "regional_corporation"],
    tones: ["modern", "traditional"],
    industryTag: "foods",
    names: ["{E} Confectionery", "{E} Seika"],
  },
  {
    key: "beer_brewer",
    tiers: ["T3", "T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern", "traditional"],
    industryTag: "foods",
    names: ["Hokusei Beer", "Kawasemi Beer", "{E} Brewing"],
  },
  {
    key: "instant_noodles",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "foods",
    names: ["{E} Noodles", "{E} Instant Foods"],
  },
  {
    key: "miso_pickles",
    tiers: ["T1", "T2", "T3"],
    categories: ["local_business", "regional_corporation"],
    tones: ["traditional"],
    industryTag: "foods",
    names: ["{F} Miso", "{E} Tsukemono"],
  },
  {
    key: "megabank",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["luxury", "modern"],
    industryTag: "finance",
    names: ["Musashi Bank", "Teito Bank", "Towa Bank", "Yamato Bank"],
  },
  {
    key: "securities",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern", "luxury"],
    industryTag: "finance",
    names: ["{E} Securities", "Kasane Securities"],
  },
  {
    key: "insurance",
    tiers: ["T3", "T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern", "civic"],
    industryTag: "finance",
    names: ["Heiwa Life Insurance", "{E} Life Insurance", "{E} General Insurance"],
  },
  {
    key: "airline",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern", "luxury"],
    industryTag: "logistics",
    names: ["Hinotori Airlines", "Nihon Skies"],
  },
  {
    key: "automaker",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern", "industrial"],
    industryTag: "manufacturing",
    names: ["Hoshino Motors", "Takemura Motors", "Morishita Motors"],
  },
  {
    key: "electronics",
    tiers: ["T3", "T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "manufacturing",
    names: ["Fujimi Electric", "Kansei Electronics", "Ohtori Electronics"],
  },
  {
    key: "trading_house",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["luxury", "industrial"],
    industryTag: "logistics",
    names: ["Kanzaki Shoji", "Amamiya Shoji", "{E} Trading"],
  },
  {
    key: "telecom",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "manufacturing",
    names: ["Towa Communications", "{E} Telecom"],
  },
  {
    key: "steel",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["industrial"],
    industryTag: "manufacturing",
    names: ["Kurogane Steel", "{P} Steel"],
  },
  {
    key: "shipbuilding",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["industrial"],
    industryTag: "manufacturing",
    names: ["{P} Shipbuilding", "{E} Heavy Industries"],
  },
  {
    key: "precision_instruments",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "manufacturing",
    names: ["Hikari Precision", "{E} Optics"],
  },
  {
    key: "pharma",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "manufacturing",
    names: ["{E} Pharmaceutical", "{F} Seiyaku"],
  },
  {
    key: "cosmetics",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern", "luxury"],
    industryTag: "manufacturing",
    names: ["Shirotsuki Cosmetics", "Miyabi Cosmetics"],
  },
  {
    key: "logistics",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern", "industrial"],
    industryTag: "logistics",
    names: ["Hayabusa Express", "{E} Logistics"],
  },
  {
    key: "real_estate",
    tiers: ["T2", "T3", "T4"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["modern", "luxury"],
    industryTag: "construction",
    names: ["{E} Estates", "{P} Real Estate"],
  },
  {
    key: "energy",
    tiers: ["T3", "T4"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["civic", "industrial"],
    industryTag: "manufacturing",
    names: ["{P} Electric Power", "{E} Energy"],
  },
  {
    key: "publishing",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["civic"],
    industryTag: "media",
    names: ["Bunshodo Publishing", "{E} Publishing"],
  },
  {
    key: "advertising",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "media",
    names: ["Daito Advertising", "{E} Agency"],
  },
  {
    key: "sports_equipment",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["modern"],
    industryTag: "sports",
    names: ["Ohtori Sports", "{E} Sports Gear"],
  },
  {
    key: "travel_agency",
    tiers: ["T2", "T3"],
    categories: ["regional_corporation", "national_brand"],
    tones: ["modern"],
    industryTag: "hospitality",
    names: ["{E} Travel", "{P} Tours"],
  },
  // Real sports dailies — the envelope parade regulars, and the papers
  // whose names belong in commentary flavor.
  {
    key: "sports_daily",
    tiers: ["T3", "T4"],
    categories: ["national_brand"],
    tones: ["modern", "civic"],
    industryTag: "media",
    names: [
      "Nikkan Sports",
      "Sports Nippon",
      "Tokyo Sports",
      "Daily Sports",
      "Sankei Sports",
      "Sports Hochi",
      "Chunichi Sports",
      "Nishinippon Sports",
    ],
  },
  {
    key: "major_newspaper",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["civic"],
    industryTag: "media",
    names: ["Yomiuri Shimbun", "Asahi Shimbun", "Mainichi Shimbun", "Nikkei", "Sankei Shimbun"],
  },
  // Real commercial broadcasters. NHK is deliberately absent — a public
  // broadcaster does not buy sponsorships; it lives in commentary instead.
  {
    key: "tv_broadcaster",
    tiers: ["T4", "T5"],
    categories: ["national_brand"],
    tones: ["modern"],
    industryTag: "media",
    names: ["Nippon TV", "TBS", "Fuji TV", "TV Asahi", "TV Tokyo"],
  },
];

const NON_CORPORATE: SponsorArchetype[] = [
  {
    key: "alumni_club",
    tiers: ["T0", "T1", "T2", "T3", "T4", "T5"],
    categories: ["alumni_association"],
    tones: ["traditional", "local"],
    industryTag: "cultural",
    names: ["{F}-kai", "{E}-kai Supporters"],
  },
  {
    key: "cultural_foundation",
    tiers: ["T2", "T3", "T4", "T5"],
    categories: ["cultural_foundation"],
    tones: ["traditional", "civic"],
    industryTag: "cultural",
    names: ["{E} Cultural Trust", "Hinode Arts Foundation", "Yamato Culture Trust"],
  },
  {
    key: "benefactor",
    tiers: ["T0", "T1", "T2", "T3", "T4", "T5"],
    categories: ["private_benefactor", "anonymous_patron"],
    tones: ["luxury", "traditional"],
    industryTag: "finance",
    names: ["House of {F}", "{F} Family Office"],
  },
];

const ALL_ARCHETYPES: readonly SponsorArchetype[] = [
  ...LOCAL_TRADES,
  ...REGIONAL_CORPS,
  ...NATIONAL_BRANDS,
  ...NON_CORPORATE,
];

export const REGIONS = [
  "tokyo",
  "osaka",
  "kyoto",
  "nagoya",
  "fukuoka",
  "sapporo",
  "sendai",
  "hiroshima",
  "kobe",
  "yokohama",
  "chiba",
  "saitama",
];
export const INDUSTRY_TAGS = [
  "logistics",
  "foods",
  "manufacturing",
  "construction",
  "retail",
  "hospitality",
  "finance",
  "cultural",
  "sports",
  "media",
];

function chooseArchetype(
  candidates: readonly SponsorArchetype[],
  rng: SeededRNG
): SponsorArchetype {
  const chosen = candidates[Math.floor(rng.next() * candidates.length)];
  if (!chosen) throw new Error("Sponsor archetype table is empty");
  return chosen;
}

function pickArchetype(
  rng: SeededRNG,
  tier: SponsorTier,
  category: SponsorCategory
): SponsorArchetype {
  const candidates = ALL_ARCHETYPES.filter(
    (a) => a.tiers.includes(tier) && a.categories.includes(category)
  );
  if (candidates.length > 0) return chooseArchetype(candidates, rng);
  // Loosen to tier-only, then to anything — every sponsor gets an archetype.
  const tierOnly = ALL_ARCHETYPES.filter(
    (a) =>
      a.tiers.includes(tier) &&
      a.categories.some(
        (c) =>
          c !== "alumni_association" &&
          c !== "cultural_foundation" &&
          c !== "private_benefactor" &&
          c !== "anonymous_patron"
      )
  );
  if (tierOnly.length > 0) return chooseArchetype(tierOnly, rng);
  return chooseArchetype(ALL_ARCHETYPES, rng);
}

/**
 * Procedural Sponsor Name Generator V2 (Authoritative)
 *
 * Legacy-compatible export. New generation flows through generateSponsor,
 * which picks the archetype first so name, industry, tone and category agree.
 */
export function generateSponsorNameV2(
  rng: SeededRNG,
  tier: SponsorTier
): { displayName: string; shortName: string } {
  const archetype = pickArchetype(
    rng,
    tier,
    tier === "T0" || tier === "T1" ? "local_business" : "national_brand"
  );
  if (!archetype) return { displayName: "Standard Sponsor", shortName: "Standard" };
  const template = archetype.names[Math.floor(rng.next() * archetype.names.length)];
  const displayName = compose(template, rng);
  const first = displayName.split(" ")[0];
  return { displayName, shortName: first };
}

export function generateSponsorId(rng: SeededRNG): string {
  return rng.uuid("SP");
}

export function rollSponsorCategory(rng: SeededRNG): SponsorCategory {
  const categoryRoll = rng.next();
  if (categoryRoll < SPONSOR_CATEGORY_LOCAL_BUSINESS) return "local_business";
  if (categoryRoll < SPONSOR_CATEGORY_REGIONAL_CORP) return "regional_corporation";
  if (categoryRoll < SPONSOR_CATEGORY_NATIONAL_BRAND) return "national_brand";
  if (categoryRoll < SPONSOR_CATEGORY_ALUMNI) return "alumni_association";
  if (categoryRoll < SPONSOR_CATEGORY_CULTURAL) return "cultural_foundation";
  if (categoryRoll < SPONSOR_CATEGORY_PRIVATE_BENEFACTOR) return "private_benefactor";
  return "anonymous_patron";
}

/**
 * Generate a single sponsor.
 *
 * Archetype-driven: category is rolled first, then an archetype compatible
 * with the tier and category supplies the name template, industry tag and
 * tone as one coherent package — a fisheries co-op reads like a fisheries
 * co-op everywhere downstream, not "Sato Sake Brewery" tagged `finance`.
 */
export function generateSponsor(
  rng: SeededRNG,
  tier: SponsorTier,
  createdAtTick: number,
  _existingIds: Set<string>
): Sponsor {
  const rolledCategory = rollSponsorCategory(rng);
  const archetype = pickArchetype(rng, tier, rolledCategory);
  // Coherence: if the rolled category had no archetype at this tier and the
  // fallback chose across categories, the archetype's nature defines the
  // sponsor — a chanko-ya is a local business even when the raw roll said
  // regional_corporation.
  const category = archetype.categories.includes(rolledCategory)
    ? rolledCategory
    : archetype.categories[0];
  const template = archetype.names[Math.floor(rng.next() * archetype.names.length)];
  const displayName = compose(template, rng);
  const shortName = displayName.split(" ")[0];
  const tone = archetype.tones[Math.floor(rng.next() * archetype.tones.length)];

  const sponsorId = generateSponsorId(rng);

  const traits = getTierTraitRanges(tier);

  return {
    sponsorId,
    displayName,
    shortName,
    category,
    tier,
    originRegionId: REGIONS[Math.floor(rng.next() * REGIONS.length)],
    industryTag: archetype.industryTag,
    toneTag: tone,
    prestigeAffinity: Math.floor(
      traits.prestigeMin + rng.next() * (traits.prestigeMax - traits.prestigeMin)
    ),
    loyalty: Math.floor(traits.loyaltyMin + rng.next() * (traits.loyaltyMax - traits.loyaltyMin)),
    scandalTolerance: Math.floor(30 + rng.next() * 50),
    riskAppetite:
      tier === "T5" ? Math.floor(60 + rng.next() * 40) : Math.floor(20 + rng.next() * 60),
    visibilityPreference: tier === "T5" ? 2 : (Math.floor(rng.next() * 3) as 0 | 1 | 2),
    active: true,
    satisfaction: 100,
    createdAtTick,
    lastSeenTick: createdAtTick,
    relationships: [],
  };
}

const TIER_TRAIT_RANGES: Record<
  SponsorTier,
  { prestigeMin: number; prestigeMax: number; loyaltyMin: number; loyaltyMax: number }
> = {
  T0: { prestigeMin: 10, prestigeMax: 35, loyaltyMin: 10, loyaltyMax: 40 },
  T1: { prestigeMin: 15, prestigeMax: 45, loyaltyMin: 20, loyaltyMax: 55 },
  T2: { prestigeMin: 25, prestigeMax: 60, loyaltyMin: 30, loyaltyMax: 70 },
  T3: { prestigeMin: 40, prestigeMax: 75, loyaltyMin: 40, loyaltyMax: 80 },
  T4: { prestigeMin: 50, prestigeMax: 90, loyaltyMin: 50, loyaltyMax: 95 },
  T5: { prestigeMin: 70, prestigeMax: 100, loyaltyMin: 60, loyaltyMax: 100 },
};

export function getTierTraitRanges(tier: SponsorTier) {
  return TIER_TRAIT_RANGES[tier];
}

export function rollTier(rng: SeededRNG, dist: Record<SponsorTier, number>): SponsorTier {
  const r = rng.next();
  let cumulative = 0;
  const tiers: SponsorTier[] = ["T0", "T1", "T2", "T3", "T4", "T5"];
  for (const t of tiers) {
    cumulative += dist[t] ?? 0;
    if (r < cumulative) return t;
  }
  return "T0";
}

export const INITIAL_SPONSOR_TIER_DISTRIBUTION: Record<SponsorTier, number> = {
  T0: 0.35,
  T1: 0.25,
  T2: 0.2,
  T3: 0.12,
  T4: 0.07,
  T5: 0.01,
};

/**
 * Generate procedural sponsor pool.
 */
export function generateInitialSponsorPool(
  worldSeed: string,
  worldSizeScalar: number = 1
): SponsorPool {
  const rng = rngFromSeed(worldSeed, "sponsors", "root");
  const existingIds = new Set<string>();
  // Free-agent surplus: the pool must exceed seating demand (~45 koenkais ×
  // 3-5 members ≈ 225 at scalar 1) or no unseated sponsors ever exist — and
  // seating-based recruitment (koenkai band upgrades, the prestige→income
  // success ladder) mechanically cannot fire. Sized at ~1.4× base demand so
  // a realistic free-agent market persists after worldgen seating.
  const poolSize = Math.floor((180 + Math.floor(worldSizeScalar * 60)) * 1.4);

  const sponsors = new Map<string, Sponsor>();
  const usedNames = new Set<string>();
  for (let i = 0; i < poolSize; i++) {
    const tier = rollTier(rng, INITIAL_SPONSOR_TIER_DISTRIBUTION);
    let sponsor = generateSponsor(rng, tier, 0, existingIds);
    // One company, one entry: literal names (the real press outlets) must
    // never duplicate; composed names rarely collide but get the same guard.
    let attempts = 0;
    while (usedNames.has(sponsor.displayName) && attempts < 4) {
      sponsor = generateSponsor(rng, tier, 0, existingIds);
      attempts++;
    }
    usedNames.add(sponsor.displayName);
    sponsors.set(sponsor.sponsorId, sponsor);
  }

  return { sponsors, koenkais: new Map() };
}
