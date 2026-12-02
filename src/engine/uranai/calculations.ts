import { castBaZi } from "@nhatnguyet/bazi";
import { SeededRNG } from "@/engine/core/rng";
import { addDaysCivil, formatCivilDate, getCountedAge, isValidCivilDate, parseCivilDate, type CivilDate } from "@/engine/calendar/civilDate";
import { getTraditionalCalendarInfo, solarTermsForYear } from "@/engine/calendar/TraditionalCalendarService";

export type ZodiacAnimal = "rat"|"ox"|"tiger"|"rabbit"|"dragon"|"snake"|"horse"|"goat"|"monkey"|"rooster"|"dog"|"pig";
export type WesternSign = "aries"|"taurus"|"gemini"|"cancer"|"leo"|"virgo"|"libra"|"scorpio"|"sagittarius"|"capricorn"|"aquarius"|"pisces";

const ANIMALS: ZodiacAnimal[] = ["rat","ox","tiger","rabbit","dragon","snake","horse","goat","monkey","rooster","dog","pig"];

function assertValid(date: CivilDate) {
  if (!isValidCivilDate(date)) throw new Error(`Invalid civil date ${formatCivilDate(date)}`);
}

function risshunDate(year: number): CivilDate {
  const term = solarTermsForYear(year).find((t) => t.name === "Start of Spring");
  if (!term) throw new Error(`Missing Start of Spring for ${year}`);
  return parseCivilDate(term.date);
}

function isBeforeRisshun(date: CivilDate): boolean {
  const boundary = risshunDate(date.year);
  return date.month < boundary.month || (date.month === boundary.month && date.day < boundary.day);
}

export function calculateEtoProfile(date: CivilDate) {
  assertValid(date);
  const modernAnimal = ANIMALS[(date.year - 4) % 12];
  const chartYear = isBeforeRisshun(date) ? date.year - 1 : date.year;
  const solarAnimal = ANIMALS[(chartYear - 4) % 12];
  return {
    modernAnimal,
    solarAnimal,
    solarStemBranch: { branch: solarAnimal, stemIndex: (chartYear - 4) % 10, branchIndex: (chartYear - 4) % 12 },
    yearBoundary: "modern-gregorian-display/solar-risshun-chart",
  };
}

export function calculateYakudoshi(birthDate: CivilDate, year: number, sex: "male" | "female" | "unspecified" = "unspecified") {
  assertValid(birthDate);
  const countedAge = getCountedAge(birthDate, year);
  const profileKnown = sex !== "unspecified";
  const mainAges = sex === "male" ? [25, 42, 61] : sex === "female" ? [19, 33, 37] : [];
  const isMain = profileKnown && mainAges.includes(countedAge);
  const isAdjacent = profileKnown && mainAges.some((age) => countedAge === age - 1 || countedAge === age + 1);
  return {
    countedAge,
    profileKnown,
    phase: isMain ? "main" : isAdjacent ? "adjacent" : "none",
    mainAges,
  } as const;
}

export function calculateNineStarKi(date: CivilDate) {
  assertValid(date);
  const chartYear = isBeforeRisshun(date) ? date.year - 1 : date.year;
  const digits = String(Math.abs(chartYear)).split("").reduce((sum, ch) => sum + Number(ch), 0);
  const reduced = digits > 9 ? String(digits).split("").reduce((sum, ch) => sum + Number(ch), 0) : digits;
  const number = ((11 - reduced - 1) % 9) + 1;
  const elements = ["water","earth","wood","wood","earth","metal","metal","earth","fire"] as const;
  const colors = ["white","black","blue","green","yellow","white","red","white","purple"] as const;
  return { annualStar: { number, element: elements[number - 1], color: colors[number - 1] }, chartYear };
}

export function calculateWesternSign(date: CivilDate): WesternSign {
  assertValid(date);
  const md = date.month * 100 + date.day;
  if (md >= 321 && md <= 419) return "aries";
  if (md >= 420 && md <= 520) return "taurus";
  if (md >= 521 && md <= 620) return "gemini";
  if (md >= 621 && md <= 722) return "cancer";
  if (md >= 723 && md <= 822) return "leo";
  if (md >= 823 && md <= 922) return "virgo";
  if (md >= 923 && md <= 1022) return "libra";
  if (md >= 1023 && md <= 1121) return "scorpio";
  if (md >= 1122 && md <= 1221) return "sagittarius";
  if (md >= 1222 || md <= 119) return "capricorn";
  if (md >= 120 && md <= 218) return "aquarius";
  return "pisces";
}

export function calculateRokuyo(date: CivilDate) {
  const info = getTraditionalCalendarInfo(date);
  const kinds = ["sensho", "tomobiki", "senbu", "butsumetsu", "taian", "shakku"] as const;
  return { kind: kinds[(info.lunar.month + info.lunar.day) % kinds.length], lunar: info.lunar };
}

const SUKUYO_NAMES = [
  "subaru","amefuri","tomobiki","kiyome","inami","hokuto","kagayaki","uroko","tatsuki","shukumei",
  "kichijyo","kako","enmei","ichiyo","fudou","shintaku","kizuna","shuku","sei","hatsu","yui","toi","zui","so","gyo","ryo","kei",
] as const;


/** Find the next occurrence of a rokuyō kind after `start`, searching forward
 * through the validated lunar-calendar cycle rather than approximating with a
 * civil-date modulo. By default tomorrow is the earliest schedulable date. */
export function findNextRokuyoDate(
  start: CivilDate,
  kind: ReturnType<typeof calculateRokuyo>["kind"],
  options: { includeStart?: boolean; maxDays?: number } = {}
): CivilDate {
  assertValid(start);
  const firstOffset = options.includeStart ? 0 : 1;
  const maxDays = options.maxDays ?? 6;
  for (let offset = firstOffset; offset <= maxDays; offset++) {
    const candidate = addDaysCivil(start, offset);
    if (calculateRokuyo(candidate).kind === kind) return candidate;
  }
  throw new Error(`Unable to find rokuyō ${kind} within ${maxDays} days`);
}

export function calculateSukuyo(date: CivilDate) {
  const info = getTraditionalCalendarInfo(date);
  // 27-mansion cycle derived from the validated lunar day. The epoch anchor is part of the game ruleset.
  const mansionIndex = (info.lunar.day - 1) % 27;
  return { mansionIndex, mansion: SUKUYO_NAMES[mansionIndex], lunar: info.lunar };
}

export function calculateFourPillars(args: {
  date: CivilDate;
  time?: { hour: number; minute: number };
  gender?: "male"|"female";
  birthPlace?: {
    longitude?: number;
    timeZoneOffsetMinutes?: number;
    precision?: "exact" | "city" | "region" | "country" | "unknown";
  };
}) {
  assertValid(args.date);
  if (args.time && (args.time.hour < 0 || args.time.hour > 23 || args.time.minute < 0 || args.time.minute > 59)) {
    throw new Error("Invalid birth time");
  }

  // Mean solar-time correction. A time zone is organized around a standard
  // meridian (15 degrees per hour); birthplace longitude can move the true
  // local solar moment across a civil or BaZi day boundary. Apply it only when
  // coordinates and precision justify it — never fabricate precision from a
  // prefecture or country label.
  const canApplyLongitude =
    args.time !== undefined &&
    Number.isFinite(args.birthPlace?.longitude) &&
    Number.isFinite(args.birthPlace?.timeZoneOffsetMinutes) &&
    (args.birthPlace?.precision === "exact" || args.birthPlace?.precision === "city");
  const standardMeridian = canApplyLongitude ? ((args.birthPlace?.timeZoneOffsetMinutes ?? 0) / 60) * 15 : 0;
  const solarTimeAdjustmentMinutes = canApplyLongitude
    ? Math.round(4 * ((args.birthPlace?.longitude ?? standardMeridian) - standardMeridian))
    : 0;

  let chartDate = args.date;
  let chartTime = args.time ? { ...args.time } : undefined;
  if (chartTime && solarTimeAdjustmentMinutes !== 0) {
    const total = chartTime.hour * 60 + chartTime.minute + solarTimeAdjustmentMinutes;
    const dayShift = Math.floor(total / 1440);
    const minuteOfDay = ((total % 1440) + 1440) % 1440;
    chartDate = addDaysCivil(args.date, dayShift);
    chartTime = { hour: Math.floor(minuteOfDay / 60), minute: minuteOfDay % 60 };
  }

  const chart = castBaZi({
    date: formatCivilDate(chartDate),
    ...(chartTime ? { time: `${String(chartTime.hour).padStart(2, "0")}:${String(chartTime.minute).padStart(2, "0")}` } : {}),
    gender: args.gender ?? "male",
  });
  const names = ["year", "month", "day", "hour"] as const;
  const pillars = names
    .filter((name) => name !== "hour" || args.time)
    .map((name) => {
      const p = chart.pillars[name];
      if (!p) throw new Error(`BaZi chart missing ${name} pillar`);
      return { position: name, label: p.label, stem: p.stem, branch: p.branch, stemElement: p.stemElement, branchElement: p.branchElement };
    });
  return {
    pillars,
    hourPillarKnown: Boolean(args.time),
    dayMaster: chart.dayMaster,
    solarTerm: chart.solarTerm,
    monthTerm: chart.monthTerm,
    chartDate,
    chartTime,
    solarTimeAdjustmentMinutes,
    locationPrecisionApplied: canApplyLongitude,
    timeStandard: canApplyLongitude ? "birthplace-mean-solar-time" : "local-civil-time",
    partialReason: args.time ? undefined : "unknown-birth-time",
  };
}

export function horoscopeRankingForDate(date: CivilDate, seed: string) {
  assertValid(date);
  const signs: WesternSign[] = ["aries","taurus","gemini","cancer","leo","virgo","libra","scorpio","sagittarius","capricorn","aquarius","pisces"];
  const rng = new SeededRNG(`horoscope:${seed}:${formatCivilDate(date)}`);
  const keyed = signs.map((sign) => ({ sign, key: rng.next() })).sort((a, b) => a.key - b.key || signs.indexOf(a.sign) - signs.indexOf(b.sign));
  const luckyColors = ["red","blue","white","gold","green","black","purple","silver","yellow","indigo","coral","teal"];
  const luckyItems = ["chanko ladle","folding fan","train pass","towel","salt pouch","notebook","lucky coin","tea cup","ribbon","comb","strap","postcard"];
  return keyed.map((entry, index) => ({
    sign: entry.sign,
    rank: index + 1,
    luckyColor: luckyColors[(index + rng.int(0, luckyColors.length - 1)) % luckyColors.length],
    luckyItem: luckyItems[(index + rng.int(0, luckyItems.length - 1)) % luckyItems.length],
  }));
}
