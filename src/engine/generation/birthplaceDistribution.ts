import type { SeededRNG } from "@/engine/core/rng";
import type { PersonBirthPlace } from "@/engine/types/person";

export interface BirthplaceWeightedEntry extends Omit<PersonBirthPlace, "precision"> {
  precision: "city" | "region";
  weight: number;
}

/**
 * Current active-census weights: JSA May 2026 all-division data as compiled
 * from the official rikishi search (603 total; 575 Japan + 28 foreign).
 */
export const activeRikishiBirthplaceTable: BirthplaceWeightedEntry[] = [
  {
    country: "Japan",
    region: "Tokyo",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 48,
  },
  {
    country: "Japan",
    region: "Osaka",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 29,
  },
  {
    country: "Japan",
    region: "Chiba",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 28,
  },
  {
    country: "Japan",
    region: "Saitama",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 27,
  },
  {
    country: "Japan",
    region: "Kanagawa",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 27,
  },
  {
    country: "Japan",
    region: "Aichi",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 26,
  },
  {
    country: "Japan",
    region: "Hyogo",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 24,
  },
  {
    country: "Japan",
    region: "Kumamoto",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 22,
  },
  {
    country: "Japan",
    region: "Fukuoka",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 21,
  },
  {
    country: "Japan",
    region: "Shizuoka",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 19,
  },
  {
    country: "Japan",
    region: "Aomori",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 17,
  },
  {
    country: "Japan",
    region: "Kagoshima",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 15,
  },
  { country: "Japan", region: "Gifu", timeZoneOffsetMinutes: 540, precision: "region", weight: 14 },
  { country: "Japan", region: "Oita", timeZoneOffsetMinutes: 540, precision: "region", weight: 14 },
  {
    country: "Japan",
    region: "Fukushima",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 13,
  },
  {
    country: "Japan",
    region: "Ibaraki",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 13,
  },
  { country: "Japan", region: "Mie", timeZoneOffsetMinutes: 540, precision: "region", weight: 13 },
  {
    country: "Japan",
    region: "Hokkaido",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 12,
  },
  {
    country: "Japan",
    region: "Tochigi",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 12,
  },
  {
    country: "Japan",
    region: "Ishikawa",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 12,
  },
  {
    country: "Japan",
    region: "Ehime",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 11,
  },
  {
    country: "Japan",
    region: "Okinawa",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 11,
  },
  {
    country: "Japan",
    region: "Miyagi",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 10,
  },
  {
    country: "Japan",
    region: "Nagano",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 10,
  },
  {
    country: "Japan",
    region: "Nagasaki",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 10,
  },
  { country: "Japan", region: "Iwate", timeZoneOffsetMinutes: 540, precision: "region", weight: 9 },
  { country: "Japan", region: "Akita", timeZoneOffsetMinutes: 540, precision: "region", weight: 9 },
  {
    country: "Japan",
    region: "Niigata",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 9,
  },
  {
    country: "Japan",
    region: "Toyama",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 9,
  },
  { country: "Japan", region: "Kyoto", timeZoneOffsetMinutes: 540, precision: "region", weight: 8 },
  { country: "Japan", region: "Kochi", timeZoneOffsetMinutes: 540, precision: "region", weight: 8 },
  {
    country: "Japan",
    region: "Yamagata",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 7,
  },
  {
    country: "Japan",
    region: "Okayama",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 7,
  },
  {
    country: "Japan",
    region: "Kagawa",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 7,
  },
  {
    country: "Japan",
    region: "Yamaguchi",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 6,
  },
  {
    country: "Japan",
    region: "Shimane",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 5,
  },
  {
    country: "Japan",
    region: "Hiroshima",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 5,
  },
  {
    country: "Japan",
    region: "Miyazaki",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 5,
  },
  { country: "Japan", region: "Gunma", timeZoneOffsetMinutes: 540, precision: "region", weight: 4 },
  {
    country: "Japan",
    region: "Yamanashi",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 3,
  },
  { country: "Japan", region: "Shiga", timeZoneOffsetMinutes: 540, precision: "region", weight: 3 },
  {
    country: "Japan",
    region: "Wakayama",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 3,
  },
  {
    country: "Japan",
    region: "Tokushima",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 3,
  },
  { country: "Japan", region: "Nara", timeZoneOffsetMinutes: 540, precision: "region", weight: 2 },
  {
    country: "Japan",
    region: "Tottori",
    timeZoneOffsetMinutes: 540,
    precision: "region",
    weight: 2,
  },
  { country: "Japan", region: "Saga", timeZoneOffsetMinutes: 540, precision: "region", weight: 2 },
  { country: "Japan", region: "Fukui", timeZoneOffsetMinutes: 540, precision: "region", weight: 1 },
  {
    country: "Mongolia",
    region: "Ulaanbaatar",
    city: "Ulaanbaatar",
    latitude: 47.8864,
    longitude: 106.9057,
    timeZoneOffsetMinutes: 480,
    precision: "city",
    weight: 21,
  },
  {
    country: "Ukraine",
    region: "Kyiv",
    city: "Kyiv",
    latitude: 50.4501,
    longitude: 30.5234,
    timeZoneOffsetMinutes: 120,
    precision: "city",
    weight: 2,
  },
  {
    country: "United States",
    region: "Hawaii",
    city: "Honolulu",
    latitude: 21.3099,
    longitude: -157.8581,
    timeZoneOffsetMinutes: -600,
    precision: "city",
    weight: 1,
  },
  {
    country: "China",
    region: "Inner Mongolia",
    city: "Hohhot",
    latitude: 40.8426,
    longitude: 111.749,
    timeZoneOffsetMinutes: 480,
    precision: "city",
    weight: 1,
  },
  {
    country: "Russia",
    region: "Moscow",
    city: "Moscow",
    latitude: 55.7558,
    longitude: 37.6173,
    timeZoneOffsetMinutes: 180,
    precision: "city",
    weight: 1,
  },
  {
    country: "Kazakhstan",
    region: "Almaty",
    city: "Almaty",
    latitude: 43.238,
    longitude: 76.945,
    timeZoneOffsetMinutes: 300,
    precision: "city",
    weight: 1,
  },
  {
    country: "Philippines",
    region: "Metro Manila",
    city: "Manila",
    latitude: 14.5995,
    longitude: 120.9842,
    timeZoneOffsetMinutes: 480,
    precision: "city",
    weight: 1,
  },
];

export function totalActiveJapaneseWeight(): number {
  return activeRikishiBirthplaceTable
    .filter((x) => x.country === "Japan")
    .reduce((s, x) => s + x.weight, 0);
}

export function totalActiveForeignWeight(): number {
  return activeRikishiBirthplaceTable
    .filter((x) => x.country !== "Japan")
    .reduce((s, x) => s + x.weight, 0);
}

/** Foreign-origin mix for elder/legacy personnel. Hawaii is explicit because
 * Takamiyama, Akebono, Konishiki, Musashimaru and their oyakata generation are
 * a real historical pipeline even though recent active numbers are small. */
export function legacyPersonnelForeignWeights(): BirthplaceWeightedEntry[] {
  return [
    {
      country: "Mongolia",
      region: "Ulaanbaatar",
      city: "Ulaanbaatar",
      latitude: 47.8864,
      longitude: 106.9057,
      timeZoneOffsetMinutes: 480,
      precision: "city",
      weight: 35,
    },
    {
      country: "United States",
      region: "Hawaii",
      city: "Honolulu",
      latitude: 21.3099,
      longitude: -157.8581,
      timeZoneOffsetMinutes: -600,
      precision: "city",
      weight: 30,
    },
    {
      country: "United States",
      region: "California",
      city: "Los Angeles",
      latitude: 34.0522,
      longitude: -118.2437,
      timeZoneOffsetMinutes: -480,
      precision: "city",
      weight: 5,
    },
    {
      country: "Georgia",
      region: "Tbilisi",
      city: "Tbilisi",
      latitude: 41.7151,
      longitude: 44.8271,
      timeZoneOffsetMinutes: 240,
      precision: "city",
      weight: 8,
    },
    {
      country: "Russia",
      region: "Moscow",
      city: "Moscow",
      latitude: 55.7558,
      longitude: 37.6173,
      timeZoneOffsetMinutes: 180,
      precision: "city",
      weight: 7,
    },
    {
      country: "Brazil",
      region: "São Paulo",
      city: "São Paulo",
      latitude: -23.5505,
      longitude: -46.6333,
      timeZoneOffsetMinutes: -180,
      precision: "city",
      weight: 5,
    },
    {
      country: "South Korea",
      region: "Seoul",
      city: "Seoul",
      latitude: 37.5665,
      longitude: 126.978,
      timeZoneOffsetMinutes: 540,
      precision: "city",
      weight: 5,
    },
    {
      country: "Tonga",
      region: "Tongatapu",
      city: "Nukuʻalofa",
      latitude: -21.1394,
      longitude: -175.2018,
      timeZoneOffsetMinutes: 780,
      precision: "city",
      weight: 5,
    },
  ];
}

function weightedPick<T extends { weight: number }>(rng: SeededRNG, rows: readonly T[]): T {
  const total = rows.reduce((s, x) => s + x.weight, 0);
  let roll = rng.next() * total;
  for (const row of rows) {
    roll -= row.weight;
    if (roll < 0) return row;
  }
  return rows[rows.length - 1];
}

export type BirthplaceGenerationContext = "active_rikishi" | "legacy_personnel" | "japan_domestic";

export function rollBirthplace(
  rng: SeededRNG,
  context: BirthplaceGenerationContext
): PersonBirthPlace {
  if (context === "active_rikishi") return weightedPick(rng, activeRikishiBirthplaceTable);
  if (context === "japan_domestic") {
    return weightedPick(
      rng,
      activeRikishiBirthplaceTable.filter((x) => x.country === "Japan")
    );
  }
  // Legacy personnel are overwhelmingly Japan-born; the foreign slice carries
  // the historical Hawaiian/Mongolian elder pipelines explicitly.
  if (rng.next() < 0.97) {
    return weightedPick(
      rng,
      activeRikishiBirthplaceTable.filter((x) => x.country === "Japan")
    );
  }
  return weightedPick(rng, legacyPersonnelForeignWeights());
}

export function japaneseBirthplaceWeights(): BirthplaceWeightedEntry[] {
  return activeRikishiBirthplaceTable.filter((x) => x.country === "Japan");
}

export function activeForeignBirthplaceWeights(): BirthplaceWeightedEntry[] {
  return activeRikishiBirthplaceTable.filter((x) => x.country !== "Japan");
}

export function rollJapaneseBirthplace(rng: SeededRNG): PersonBirthPlace {
  return weightedPick(rng, japaneseBirthplaceWeights());
}

/** Public prefecture string used on rikishi/candidate records. */
export function rollJapaneseOrigin(rng: SeededRNG): string {
  return rollJapaneseBirthplace(rng).region ?? "Tokyo";
}

function normalizeOriginKey(origin: string): string {
  if (origin === "USA" || origin === "United States of America") return "United States";
  return origin;
}

/** Additional sumo-relevant foreign birthplaces needed for legacy/origin hints
 * that are too rare to appear in the current active-census table. */
const FOREIGN_ORIGIN_FALLBACKS: Record<string, PersonBirthPlace> = {
  Georgia: {
    country: "Georgia",
    region: "Tbilisi",
    city: "Tbilisi",
    latitude: 41.7151,
    longitude: 44.8271,
    timeZoneOffsetMinutes: 240,
    precision: "city",
  },
  Brazil: {
    country: "Brazil",
    region: "São Paulo",
    city: "São Paulo",
    latitude: -23.5505,
    longitude: -46.6333,
    timeZoneOffsetMinutes: -180,
    precision: "city",
  },
  "South Korea": {
    country: "South Korea",
    region: "Seoul",
    city: "Seoul",
    latitude: 37.5665,
    longitude: 126.978,
    timeZoneOffsetMinutes: 540,
    precision: "city",
  },
  Tonga: {
    country: "Tonga",
    region: "Tongatapu",
    city: "Nukuʻalofa",
    latitude: -21.1394,
    longitude: -175.2018,
    timeZoneOffsetMinutes: 780,
    precision: "city",
  },
  Egypt: {
    country: "Egypt",
    region: "Cairo",
    city: "Cairo",
    latitude: 30.0444,
    longitude: 31.2357,
    timeZoneOffsetMinutes: 120,
    precision: "city",
  },
  Estonia: {
    country: "Estonia",
    region: "Tallinn",
    city: "Tallinn",
    latitude: 59.437,
    longitude: 24.7536,
    timeZoneOffsetMinutes: 120,
    precision: "city",
  },
  "United Kingdom": {
    country: "United Kingdom",
    region: "London",
    city: "London",
    latitude: 51.5072,
    longitude: -0.1276,
    timeZoneOffsetMinutes: 0,
    precision: "city",
  },
};

/**
 * Resolve an existing public origin hint to canonical birthplace facts without
 * inventing extra precision. Japanese prefectures remain region-precision;
 * foreign sumo origins use the documented/capital-city fallback appropriate
 * to the pipeline and keep city precision only where the entry is city-backed.
 */
export function birthplaceForOrigin(origin: string | undefined): PersonBirthPlace | undefined {
  if (!origin || origin === "Japan" || origin === "Japanese") return undefined;
  const key = normalizeOriginKey(origin);
  const japanese = japaneseBirthplaceWeights().find((x) => x.region === key);
  if (japanese) {
    const { weight: _weight, ...place } = japanese;
    return place;
  }
  const activeForeign = activeForeignBirthplaceWeights().find((x) => x.country === key);
  if (activeForeign) {
    const { weight: _weight, ...place } = activeForeign;
    return place;
  }
  const legacy = legacyPersonnelForeignWeights().find((x) => x.country === key);
  if (legacy) {
    const { weight: _weight, ...place } = legacy;
    return place;
  }
  return FOREIGN_ORIGIN_FALLBACKS[key];
}

/** Public origin string mirrored onto role records from canonical birthplace facts. */
export function publicOriginForBirthplace(place: PersonBirthPlace): string {
  return place.country === "Japan" ? (place.region ?? "Japan") : place.country;
}
