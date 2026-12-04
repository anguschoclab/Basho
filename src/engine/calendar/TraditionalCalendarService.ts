import { solarTerms, toLunar } from "@nhatnguyet/lunar";
import { formatCivilDate, isValidCivilDate, type CivilDate } from "@/engine/calendar/civilDate";

export interface LunarDateInfo {
  year: number;
  month: number;
  day: number;
  leap: boolean;
}

export interface TraditionalCalendarInfo {
  country: "JP";
  timeZone: 9;
  solarDate: string;
  lunar: LunarDateInfo;
  lunarYearName: string;
  lunarMonthName: string;
  lunarDayName: string;
  zodiac: string;
  solarTerm?: string;
}

export interface SolarTermInfo {
  index: number;
  longitude: number;
  name: string;
  kind: string;
  date: string;
  time: string;
  timeZone: number;
}

const traditionalCalendarInfoCache = new Map<string, TraditionalCalendarInfo>();
const solarTermsYearCache = new Map<number, SolarTermInfo[]>();

export function getTraditionalCalendarInfo(date: CivilDate): TraditionalCalendarInfo {
  if (!isValidCivilDate(date)) throw new Error(`Invalid civil date ${formatCivilDate(date)}`);
  const solarDate = formatCivilDate(date);
  const cached = traditionalCalendarInfoCache.get(solarDate);
  if (cached) return cached;
  const raw = toLunar(solarDate, { country: "JP", terms: "pinyin" });
  const info = {
    country: "JP",
    timeZone: 9,
    solarDate,
    lunar: { year: raw.year, month: raw.month, day: raw.day, leap: raw.leap },
    lunarYearName: raw.yearName,
    lunarMonthName: raw.monthName,
    lunarDayName: raw.dayName,
    zodiac: raw.zodiac,
    solarTerm: raw.solarTerm,
  } as const;
  traditionalCalendarInfoCache.set(solarDate, info);
  return info;
}

export function solarTermsForYear(year: number): SolarTermInfo[] {
  const cached = solarTermsYearCache.get(year);
  if (cached) return cached;
  const terms = solarTerms(year, { country: "JP" }).map((term) => ({
    index: term.index,
    longitude: term.longitude,
    name: term.name,
    kind: term.kind,
    date: term.date,
    time: term.time,
    timeZone: term.timeZone,
  }));
  solarTermsYearCache.set(year, terms);
  return terms;
}
