import { hometownTier, type HometownTier } from "@/engine/basho/geography";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

/** Public, observer-safe geography facts for bout and profile narrative.
 * Deliberately excludes birth time, coordinates, cultural beliefs, and other
 * hidden chart inputs while preserving city/region/country display facts. */
export interface PersonGeographyFacts {
  personId?: string;
  origin: string;
  country: string;
  region?: string;
  city?: string;
  birthplaceLabel: string;
  precision?: "exact" | "city" | "region" | "country" | "unknown";
  homeTier: HometownTier | null;
  isJapanese: boolean;
  isForeign: boolean;
  isHawaiian: boolean;
}

function normalizeCountry(country: string | undefined): string {
  if (!country) return "Japan";
  if (country === "USA" || country === "United States of America") return "United States";
  if (country === "JP") return "Japan";
  return country;
}

function labelFor(country: string, region?: string, city?: string): string {
  if (city && region && city !== region) return `${city}, ${region}`;
  if (city) return city;
  if (region && region !== country) return region;
  return country;
}

/** Resolve canonical person birthplace when available, falling back to the
 * legacy public origin mirror for standalone/test bout contexts. */
export function buildPersonGeographyFacts(
  world: WorldState,
  rikishi: Rikishi,
  bashoLocation?: string
): PersonGeographyFacts {
  const person = rikishi.personId ? world.personIdentities?.get(rikishi.personId) : undefined;
  const place = person?.birthPlace;
  const country = normalizeCountry(place?.country ?? rikishi.nationality);
  const region = place?.region;
  const city = place?.city;
  const origin = rikishi.origin ?? (country === "Japan" ? (region ?? "Japan") : country);
  return {
    personId: rikishi.personId,
    origin,
    country,
    region,
    city,
    birthplaceLabel: labelFor(country, region, city),
    precision: place?.precision ?? (origin ? "unknown" : undefined),
    homeTier: hometownTier(origin, bashoLocation),
    isJapanese: country === "Japan",
    isForeign: country !== "Japan",
    isHawaiian: country === "United States" && region === "Hawaii",
  };
}

/** Shared token bundle for geography-aware Bard templates. */
export function geographyTemplateContext(facts: PersonGeographyFacts): Record<string, string> {
  return {
    ORIGIN: facts.origin,
    ORIGIN_COUNTRY: facts.country,
    ORIGIN_REGION: facts.region ?? facts.country,
    ORIGIN_CITY: facts.city ?? facts.region ?? facts.country,
    BIRTHPLACE: facts.birthplaceLabel,
  };
}
