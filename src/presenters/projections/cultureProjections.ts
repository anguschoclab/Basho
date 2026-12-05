import { compareCivilDates, formatCivilDate } from "@/engine/calendar/civilDate";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import type { WorldState } from "@/engine/types/world";
import type { CulturalReading, RitualPolicy } from "@/engine/types/uranai";
import {
  calculateRokuyo,
  calculateYakudoshi,
  findNextRokuyoDate,
  horoscopeRankingForDate,
} from "@/engine/uranai/calculations";
import {
  upcomingSeasonalObservances,
  type SeasonalObservance,
} from "@/engine/uranai/seasonalObservances";
import { assessStableAishoClimate, type StableAishoClimate } from "@/engine/uranai/socialTexture";

export interface StableCultureDTO {
  heyaId: string;
  dateLabel: string;
  rokuyo: { kind: string; lunarLabel: string };
  nextTaianLabel: string;
  horoscopeTop: Array<{ sign: string; rank: number; luckyColor: string; luckyItem: string }>;
  horoscopeBottom?: { sign: string; rank: number; luckyColor: string; luckyItem: string };
  policy?: RitualPolicy;
  activeEffectCount: number;
  yakudoshiWatch: Array<{
    personId: string;
    targetName: string;
    phase: "main" | "adjacent";
    countedAge: number;
  }>;
  upcomingObservances: SeasonalObservance[];
  aishoClimate: StableAishoClimate;
  scheduled: Array<{
    id: string;
    targetPersonId?: string;
    targetName: string;
    eventKind: string;
    dateLabel: string;
    status: string;
  }>;
  recentReadings: Array<
    Pick<
      CulturalReading,
      | "actionKey"
      | "personId"
      | "date"
      | "kind"
      | "tradition"
      | "ritual"
      | "fortune"
      | "sentiment"
      | "headline"
      | "detail"
    > & { targetName: string; dateLabel: string }
  >;
}

function personName(world: WorldState, personId?: string): string {
  if (!personId) return "Stable observance";
  for (const r of world.rikishi.values())
    if (r.personId === personId) return r.shikona ?? r.name ?? r.id;
  for (const r of world.historicalRikishi?.values() ?? [])
    if ((r as { personId?: string }).personId === personId)
      return (r as { shikona?: string }).shikona ?? personId;
  for (const o of world.oyakata?.values() ?? [])
    if ((o as { personId?: string }).personId === personId) return o.name ?? o.shikona ?? o.id;
  for (const s of world.staff?.values() ?? [])
    if ((s as { personId?: string }).personId === personId) return s.name ?? s.id;
  return personId;
}

function sortDateDesc(
  a: { date: { year: number; month: number; day: number } },
  b: { date: { year: number; month: number; day: number } }
) {
  return compareCivilDates(b.date, a.date);
}

/** Observer-safe stable culture/calendar projection. Raw beliefs, exact birth
 * time, coordinates, and hidden cultural-profile scores are deliberately absent. */
export function projectStableCulture(world: WorldState, heyaId: string): StableCultureDTO {
  const today = getWorldCivilDate(world);
  const rokuyo = calculateRokuyo(today);
  const rankings = horoscopeRankingForDate(today, world.seed);
  const culture = world.narrative.culture?.heyas?.[heyaId];
  return {
    heyaId,
    dateLabel: formatCivilDate(today),
    rokuyo: { kind: rokuyo.kind, lunarLabel: `lunar ${rokuyo.lunar.month}/${rokuyo.lunar.day}` },
    nextTaianLabel: formatCivilDate(findNextRokuyoDate(today, "taian")),
    horoscopeTop: rankings.slice(0, 3),
    horoscopeBottom: rankings.at(-1),
    policy: culture?.ritualPolicy,
    activeEffectCount: Object.values(culture?.activeEffects ?? {}).filter(
      (effect) => compareCivilDates(today, effect.expiresOn) <= 0
    ).length,
    yakudoshiWatch: Array.from(world.rikishi.values())
      .filter((rikishi) => rikishi.heyaId === heyaId && !rikishi.isRetired && rikishi.personId)
      .flatMap((rikishi) => {
        const person = world.personIdentities?.get(rikishi.personId ?? "");
        if (!person) return [];
        const yaku = calculateYakudoshi(person.birthDate, today.year, person.sex);
        return yaku.phase === "main" || yaku.phase === "adjacent"
          ? [
              {
                personId: person.id,
                targetName: rikishi.shikona ?? rikishi.name ?? rikishi.id,
                phase: yaku.phase,
                countedAge: yaku.countedAge,
              },
            ]
          : [];
      })
      .sort((a, b) =>
        a.phase === b.phase ? a.targetName.localeCompare(b.targetName) : a.phase === "main" ? -1 : 1
      ),
    upcomingObservances: upcomingSeasonalObservances(world, heyaId, today, 60).slice(0, 10),
    aishoClimate: assessStableAishoClimate(world, heyaId),
    scheduled: Object.values(culture?.scheduledActions ?? {})
      .sort((a, b) => compareCivilDates(a.date, b.date) || a.id.localeCompare(b.id))
      .slice(0, 8)
      .map((action) => ({
        id: action.id,
        targetPersonId: action.targetPersonId,
        targetName: personName(world, action.targetPersonId),
        eventKind: action.eventKind,
        dateLabel: formatCivilDate(action.date),
        status: action.status,
      })),
    recentReadings: Object.values(culture?.readings ?? {})
      .sort(sortDateDesc)
      .slice(0, 5)
      .map((reading) => ({
        actionKey: reading.actionKey,
        personId: reading.personId,
        date: reading.date,
        kind: reading.kind,
        tradition: reading.tradition,
        ritual: reading.ritual,
        fortune: reading.fortune,
        sentiment: reading.sentiment,
        headline: reading.headline,
        detail: reading.detail,
        targetName: personName(world, reading.personId),
        dateLabel: formatCivilDate(reading.date),
      })),
  };
}
