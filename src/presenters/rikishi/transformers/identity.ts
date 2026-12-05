/**
 * Identity Transformer
 * ====================
 * Transforms rikishi identity fields (name, heya, age, etc.)
 */

import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { RikishiIdentityDTO } from "@/presenters/rikishi/types";
import { formatCivilDate } from "@/engine/calendar/civilDate";

function birthplaceLabel(
  place: { country: string; region?: string; city?: string } | undefined,
  fallback: string
): string {
  if (!place) return fallback;
  if (place.country === "Japan" || place.country === "JP")
    return place.city ?? place.region ?? "Japan";
  if (place.city && place.region && place.city !== place.region)
    return `${place.city}, ${place.region}, ${place.country}`;
  if (place.city) return `${place.city}, ${place.country}`;
  if (place.region && place.region !== place.country) return `${place.region}, ${place.country}`;
  return place.country;
}

function legacyBirthDateLabel(r: Rikishi): string | undefined {
  if (!r.birthMonth || !r.birthDay) return undefined;
  return formatCivilDate({ year: r.birthYear, month: r.birthMonth, day: r.birthDay });
}

/**
 * Transform rikishi identity fields.
 */
export function toIdentityDTO(r: Rikishi, world: WorldState): RikishiIdentityDTO {
  const heya = world.heyas.get(r.heyaId);
  const age = rikishiAge(r, world);
  const person = r.personId ? world.personIdentities?.get(r.personId) : undefined;

  return {
    id: r.id,
    shikona: r.shikona,
    realName: r.realName ?? r.shikona,
    heyaId: r.heyaId,
    heyaName: heya?.name ?? "Unknown",
    isPlayerOwned: r.heyaId === world.playerHeyaId,
    age,
    debutYear: r.debutYear,
    yearsActive: r.debutYear !== undefined ? world.year - r.debutYear : undefined,
    nationality: r.nationality,
    origin: r.origin ?? r.nationality,
    birthDateLabel: person ? formatCivilDate(person.birthDate) : legacyBirthDateLabel(r),
    birthplaceLabel: birthplaceLabel(person?.birthPlace, r.origin ?? r.nationality),
    birthplacePrecision: person?.birthPlace?.precision ?? (r.origin ? "unknown" : undefined),
    height: r.height,
    weight: r.weight,
  };
}

/**
 * Canonical world-age: `world.year - birthYear`, or 0 when no world is
 * supplied (the optional-world fallback used by the DTO transforms). Sites
 * with different missing-data semantics (e.g. `birthYear ?? year - 25`)
 * keep their own logic — this helper is only for the world-optional shape.
 */
export function rikishiAge(r: Rikishi, world?: WorldState): number {
  return world ? world.year - r.birthYear : 0;
}
