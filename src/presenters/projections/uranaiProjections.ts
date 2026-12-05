import type { WorldState } from "@/engine/types/world";
import type { DirectionalReadingSnapshot } from "@/engine/types/uranai";
import {
  calculateEtoProfile,
  calculateNineStarKi,
  calculateWesternSign,
  calculateYakudoshi,
} from "@/engine/uranai/calculations";

export interface PersonUranaiDTO {
  personId: string;
  birthDate: { year: number; month: number; day: number };
  etoAnimal: string;
  nineStarKi: string;
  westernSign: string;
  yakudoshiBand: "none" | "adjacent" | "main" | "unknown";
  bloodTypeVisibility: "visible" | "unknown";
  bloodType?: string;
  beliefBand: "skeptical" | "casual" | "observant" | "devout" | "unknown";
  chartAvailability: { fourPillars: "complete" | "partial" | "unavailable" };
  familyMembers: Array<{
    personId: string;
    relation: string;
    displayName: string;
    birthYear: number;
  }>;
  recentReadings: Array<{
    actionKey: string;
    date: { year: number; month: number; day: number };
    kind: "consultation" | "ritual";
    tradition?: string;
    ritual?: string;
    fortune?: string;
    rokuyo?: string;
    westernSign?: string;
    horoscopeRank?: number;
    luckyColor?: string;
    luckyItem?: string;
    directional?: DirectionalReadingSnapshot;
    sentiment: "auspicious" | "neutral" | "inauspicious";
    headline: string;
    detail: string;
  }>;
}

function band(score: number): PersonUranaiDTO["beliefBand"] {
  if (score < 25) return "skeptical";
  if (score < 50) return "casual";
  if (score < 75) return "observant";
  return "devout";
}

export function projectPersonUranai(
  world: WorldState,
  personId: string,
  viewerHeyaId?: string
): PersonUranaiDTO {
  const person = world.personIdentities?.get(personId);
  if (!person) {
    return {
      personId,
      birthDate: { year: 0, month: 0, day: 0 },
      etoAnimal: "unknown",
      nineStarKi: "unknown",
      westernSign: "unknown",
      yakudoshiBand: "unknown",
      bloodTypeVisibility: "unknown",
      beliefBand: "unknown",
      chartAvailability: { fourPillars: "unavailable" },
      familyMembers: [],
      recentReadings: [],
    };
  }
  const eto = calculateEtoProfile(person.birthDate);
  const nine = calculateNineStarKi(person.birthDate).annualStar;
  const western = calculateWesternSign(person.birthDate);
  const yaku = calculateYakudoshi(person.birthDate, world.calendar?.year ?? world.year, person.sex);
  const knowledge = viewerHeyaId
    ? world.narrative.culture?.heyas?.[viewerHeyaId]?.knowledge?.[personId]
    : undefined;
  const knowsBlood = knowledge?.bloodTypeKnown === true;
  const avg =
    Object.values(person.culturalProfile.belief).reduce((a, b) => a + b, 0) /
    Object.values(person.culturalProfile.belief).length;
  return {
    personId,
    birthDate: person.birthDate,
    etoAnimal: eto.modernAnimal,
    nineStarKi: `${nine.number} ${nine.color} ${nine.element}`,
    westernSign: western,
    yakudoshiBand: yaku.profileKnown ? yaku.phase : "unknown",
    bloodTypeVisibility: knowsBlood ? "visible" : "unknown",
    bloodType: knowsBlood ? person.bloodType : undefined,
    beliefBand: knowledge?.beliefBand ?? band(avg),
    chartAvailability: {
      fourPillars: person.birthTime && knowledge?.birthTimeKnown ? "complete" : "partial",
    },
    familyMembers: (person.familyRelations ?? [])
      .flatMap((relation) => {
        const member = world.personIdentities?.get(relation.personId);
        return member?.displayName
          ? [
              {
                personId: member.id,
                relation: relation.relation,
                displayName: member.displayName,
                birthYear: member.birthDate.year,
              },
            ]
          : [];
      })
      .sort(
        (a, b) => a.relation.localeCompare(b.relation) || a.displayName.localeCompare(b.displayName)
      ),
    recentReadings: Object.values(
      world.narrative.culture?.heyas?.[viewerHeyaId ?? ""]?.readings ?? {}
    )
      .filter((reading) => reading.personId === personId)
      .sort(
        (a, b) =>
          b.date.year - a.date.year ||
          b.date.month - a.date.month ||
          b.date.day - a.date.day ||
          (a.actionKey < b.actionKey ? -1 : 1)
      )
      .slice(0, 5)
      .map((reading) => ({
        actionKey: reading.actionKey,
        date: reading.date,
        kind: reading.kind,
        tradition: reading.tradition,
        ritual: reading.ritual,
        fortune: reading.fortune,
        rokuyo: reading.rokuyo,
        westernSign: reading.westernSign,
        horoscopeRank: reading.horoscopeRank,
        luckyColor: reading.luckyColor,
        luckyItem: reading.luckyItem,
        directional: reading.directional,
        sentiment: reading.sentiment,
        headline: reading.headline,
        detail: reading.detail,
      })),
  };
}
