import {
  addDaysCivil,
  compareCivilDates,
  diffDaysCivil,
  formatCivilDate,
  type CivilDate,
} from "@/engine/calendar/civilDate";
import { solarTermsForYear } from "@/engine/calendar/TraditionalCalendarService";
import type { WorldState } from "@/engine/types/world";
import type { CulturalEventKind, CulturalRitualKind } from "@/engine/types/uranai";
import { calculateYakudoshi, findNextRokuyoDate } from "@/engine/uranai/calculations";

export type SeasonalObservanceKind =
  | "hatsumode"
  | "setsubun"
  | "shrine_anniversary"
  | "yakudoshi_preparation"
  | "taian_observance"
  | "birthday"
  | "omisoka"
  | "tanabata"
  | "toji"
  | "sumiyoshi_pilgrimage"
  | "atsuta_dedication"
  | "kushida_observance";

export interface SeasonalObservance {
  id: string;
  kind: SeasonalObservanceKind;
  date: CivilDate;
  dateLabel: string;
  title: string;
  description: string;
  recommendedEventKind: CulturalEventKind;
  recommendedRitual: CulturalRitualKind;
  targetPersonId?: string;
  targetName?: string;
}

function hashText(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

function within(from: CivilDate, date: CivilDate, daysAhead: number): boolean {
  const diff = diffDaysCivil(from, date);
  return diff >= 0 && diff <= daysAhead;
}

function push(
  rows: SeasonalObservance[],
  row: SeasonalObservance,
  from: CivilDate,
  daysAhead: number
) {
  if (within(from, row.date, daysAhead)) rows.push(row);
}

function recurringCandidates(from: CivilDate, month: number, day: number): CivilDate[] {
  return [from.year, from.year + 1].map((year) => ({ year, month, day }));
}

function stableFestivalDate(heyaId: string, year: number): CivilDate {
  const hash = hashText(`local-shrine:${heyaId}`);
  return { year, month: 4 + (hash % 6), day: 10 + (hash % 15) };
}

function rikishiName(rikishi: { shikona?: string; name?: string; id: string }): string {
  return rikishi.shikona ?? rikishi.name ?? rikishi.id;
}

/** D9 breadth — nationally uniform observances. Dates are the validated
 * Japanese-calendar fixtures: ōmisoka is the civil year-end, tanabata the
 * seventh of July, and tōji the winter solstice computed through the same
 * solar-terms machinery as setsubun rather than a hardcoded date. */
function pushNationalObservances(
  rows: SeasonalObservance[],
  from: CivilDate,
  daysAhead: number
): void {
  for (const date of recurringCandidates(from, 12, 31)) {
    push(
      rows,
      {
        id: `omisoka:${formatCivilDate(date)}`,
        kind: "omisoka",
        date,
        dateLabel: formatCivilDate(date),
        title: "Ōmisoka",
        description:
          "The year-end observance — closing out the old year with purification and preparation before the new one begins.",
        recommendedEventKind: "omisoka",
        recommendedRitual: "oharai",
      },
      from,
      daysAhead
    );
  }

  for (const date of recurringCandidates(from, 7, 7)) {
    push(
      rows,
      {
        id: `tanabata:${formatCivilDate(date)}`,
        kind: "tanabata",
        date,
        dateLabel: formatCivilDate(date),
        title: "Tanabata",
        description:
          "The star festival — wishes written for the season ahead, a fitting texture for hopes of health and advancement.",
        recommendedEventKind: "tanabata",
        recommendedRitual: "ema",
      },
      from,
      daysAhead
    );
  }

  for (const year of [from.year, from.year + 1]) {
    const solstice = solarTermsForYear(year).find((term) => term.longitude === 270);
    if (!solstice) continue;
    const [y, m, d] = solstice.date.slice(0, 10).split("-").map(Number);
    const date = { year: y, month: m, day: d };
    push(
      rows,
      {
        id: `toji:${formatCivilDate(date)}`,
        kind: "toji",
        date,
        dateLabel: formatCivilDate(date),
        title: "Tōji",
        description:
          "The winter solstice — the turning of the season's depth, traditionally observed with quiet endurance and care for health through the cold months.",
        recommendedEventKind: "toji",
        recommendedRitual: "kito",
      },
      from,
      daysAhead
    );
  }

}

/** D9 regional breadth — the honbasho circuit's shrine customs. Every stable
 * travels to every tournament, so these are universal texture rather than
 * heya-location-keyed: they mark the rhythm of the sumo year's movement
 * through the regions. Each entry is anchored to a documented real custom:
 *
 * - Sumiyoshi Taisha (Osaka): yokozuna dedication ring-entering ceremonies
 *   ahead of the March tournament are a living tradition (late February),
 *   and the shrine's sumo ties reach back to the ancient Sumoe ritual.
 * - Atsuta Jingū (Nagoya): the annual dedication ceremony ahead of the July
 *   tournament, where yokozuna pray for the tournament's safety.
 * - Kushida Shrine (Fukuoka): two centuries of chikara-ishi power stones
 *   dedicated by strong wrestlers; stables lodge across the region through
 *   the November tournament season.
 *
 * Dates are representative fixed anchors — the real ceremonies float with
 * each year's basho start date, so exact reproduction is neither possible
 * nor meaningful for calendar texture. Descriptions stay factual about the
 * documented custom and never claim the player's stable itself performs the
 * dedication. */
function pushRegionalCircuitObservances(
  rows: SeasonalObservance[],
  from: CivilDate,
  daysAhead: number
): void {
  for (const date of recurringCandidates(from, 2, 28)) {
    push(
      rows,
      {
        id: `sumiyoshi:${formatCivilDate(date)}`,
        kind: "sumiyoshi_pilgrimage",
        date,
        dateLabel: formatCivilDate(date),
        title: "Sumiyoshi Taisha pilgrimage",
        description:
          "Ahead of the Osaka tournament, the sumo world keeps its custom of visiting Sumiyoshi Taisha — a shrine tied to sumo since the ancient Sumoe ritual, where yokozuna perform dedication ring-entering ceremonies in the pre-basho weeks.",
        recommendedEventKind: "sumiyoshi_pilgrimage",
        recommendedRitual: "kito",
      },
      from,
      daysAhead
    );
  }

  for (const date of recurringCandidates(from, 7, 5)) {
    push(
      rows,
      {
        id: `atsuta:${formatCivilDate(date)}`,
        kind: "atsuta_dedication",
        date,
        dateLabel: formatCivilDate(date),
        title: "Atsuta Jingū dedication",
        description:
          "Ahead of the Nagoya tournament, yokozuna traditionally perform a dedication ring-entering ceremony at Atsuta Jingū, praying for the tournament's safety — the sumo world's long-standing Nagoya custom.",
        recommendedEventKind: "atsuta_dedication",
        recommendedRitual: "kito",
      },
      from,
      daysAhead
    );
  }

  for (const date of recurringCandidates(from, 11, 3)) {
    push(
      rows,
      {
        id: `kushida:${formatCivilDate(date)}`,
        kind: "kushida_observance",
        date,
        dateLabel: formatCivilDate(date),
        title: "Kushida Shrine observance",
        description:
          "In the Kyushu tournament season, stables lodge across the Fukuoka region. Kushida Shrine holds two centuries of chikara-ishi power stones dedicated by strong wrestlers — a fitting visit in the rhythm of the season.",
        recommendedEventKind: "kushida_observance",
        recommendedRitual: "kito",
      },
      from,
      daysAhead
    );
  }
}

/** Build the stable's forward-looking cultural calendar. National dates use
 * the validated Japanese calendar; the annual shrine festival is explicitly a
 * deterministic fictional stable tradition rather than a claim about a real shrine. */
export function upcomingSeasonalObservances(
  world: WorldState,
  heyaId: string,
  from: CivilDate,
  daysAhead = 60
): SeasonalObservance[] {
  const rows: SeasonalObservance[] = [];
  const heya = world.heyas.get(heyaId);

  for (const date of recurringCandidates(from, 1, 1)) {
    push(
      rows,
      {
        id: `hatsumode:${formatCivilDate(date)}`,
        kind: "hatsumode",
        date,
        dateLabel: formatCivilDate(date),
        title: "Hatsumōde",
        description:
          "The first shrine visit of the year — a shared New Year observance for purification, resolve, and stable unity.",
        recommendedEventKind: "hatsumode",
        recommendedRitual: "kito",
      },
      from,
      daysAhead
    );
  }

  for (const year of [from.year, from.year + 1]) {
    const risshun = solarTermsForYear(year).find((term) => term.longitude === 315);
    if (!risshun) continue;
    const [y, m, d] = risshun.date.slice(0, 10).split("-").map(Number);
    const date = addDaysCivil({ year: y, month: m, day: d }, -1);
    push(
      rows,
      {
        id: `setsubun:${formatCivilDate(date)}`,
        kind: "setsubun",
        date,
        dateLabel: formatCivilDate(date),
        title: "Setsubun",
        description:
          "The eve of Risshun, traditionally marked by driving out misfortune and welcoming the seasonal turning.",
        recommendedEventKind: "setsubun",
        recommendedRitual: "goma",
      },
      from,
      daysAhead
    );
  }

  if (heya) {
    for (const year of [from.year, from.year + 1]) {
      const date = stableFestivalDate(heyaId, year);
      push(
        rows,
        {
          id: `shrine-anniversary:${heyaId}:${formatCivilDate(date)}`,
          kind: "shrine_anniversary",
          date,
          dateLabel: formatCivilDate(date),
          title: `${heya.name} local shrine observance`,
          description:
            "A deterministic fictional stable tradition honoring the local tutelary shrine; it is stable folklore, not a claim about a real shrine's festival date.",
          recommendedEventKind: "shrine_anniversary",
          recommendedRitual: "ema",
        },
        from,
        daysAhead
      );
    }
  }

  for (const rikishi of Array.from(world.rikishi.values()).sort((a, b) =>
    a.id.localeCompare(b.id)
  )) {
    if (rikishi.heyaId !== heyaId || rikishi.isRetired || !rikishi.personId) continue;
    const person = world.personIdentities?.get(rikishi.personId);
    if (!person) continue;
    const name = rikishiName(rikishi);

    for (const year of [from.year, from.year + 1]) {
      const birthday = { year, month: person.birthDate.month, day: person.birthDate.day };
      push(
        rows,
        {
          id: `birthday:${person.id}:${year}`,
          kind: "birthday",
          date: birthday,
          dateLabel: formatCivilDate(birthday),
          title: `${name}'s birthday`,
          description:
            "A personal milestone suitable for quiet recognition or a small blessing, without inventing objective fortune.",
          recommendedEventKind: "birthday",
          recommendedRitual: "ema",
          targetPersonId: person.id,
          targetName: name,
        },
        from,
        daysAhead
      );

      const yaku = calculateYakudoshi(person.birthDate, year, person.sex);
      if (yaku.phase === "main") {
        const prep = { year, month: 1, day: 20 };
        push(
          rows,
          {
            id: `yakudoshi:${person.id}:${year}`,
            kind: "yakudoshi_preparation",
            date: prep,
            dateLabel: formatCivilDate(prep),
            title: `${name}: yakudoshi preparation`,
            description: `Counted age ${yaku.countedAge} is a major yakudoshi year. Early purification is cultural reassurance, not protection from injury or loss.`,
            recommendedEventKind: "yakudoshi_preparation",
            recommendedRitual: "yakubarai",
            targetPersonId: person.id,
            targetName: name,
          },
          from,
          daysAhead
        );
      }
    }
  }

  pushNationalObservances(rows, from, daysAhead);
  pushRegionalCircuitObservances(rows, from, daysAhead);

  const taian = findNextRokuyoDate(from, "taian");
  push(
    rows,
    {
      id: `taian:${formatCivilDate(taian)}`,
      kind: "taian_observance",
      date: taian,
      dateLabel: formatCivilDate(taian),
      title: "Next Taian",
      description:
        "The next great-peace day in the rokuyō cycle, traditionally favored for beginnings and celebratory observances.",
      recommendedEventKind: "taian_observance",
      recommendedRitual: "omikuji",
    },
    from,
    daysAhead
  );

  return rows.sort((a, b) => compareCivilDates(a.date, b.date) || a.id.localeCompare(b.id));
}
