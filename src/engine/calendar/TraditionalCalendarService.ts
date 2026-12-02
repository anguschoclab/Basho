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

export function getTraditionalCalendarInfo(date: CivilDate): TraditionalCalendarInfo {
  if (!isValidCivilDate(date)) throw new Error(`Invalid civil date ${formatCivilDate(date)}`);
  const raw = toLunar(formatCivilDate(date), { country: "JP", terms: "pinyin" });
  return {
    country: "JP",
    timeZone: 9,
    solarDate: formatCivilDate(date),
    lunar: { year: raw.year, month: raw.month, day: raw.day, leap: raw.leap },
    lunarYearName: raw.yearName,
    lunarMonthName: raw.monthName,
    lunarDayName: raw.dayName,
    zodiac: raw.zodiac,
    solarTerm: raw.solarTerm,
  };
}

export function solarTermsForYear(year: number): SolarTermInfo[] {
  return solarTerms(year, { country: "JP" }).map((term) => ({
    index: term.index,
    longitude: term.longitude,
    name: term.name,
    kind: term.kind,
    date: term.date,
    time: term.time,
    timeZone: term.timeZone,
  }));
}
