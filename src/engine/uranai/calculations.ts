import { castBaZi } from "@nhatnguyet/bazi";
import { SeededRNG } from "@/engine/core/rng";
import {
  addDaysCivil,
  formatCivilDate,
  getCountedAge,
  isValidCivilDate,
  parseCivilDate,
  type CivilDate,
} from "@/engine/calendar/civilDate";
import {
  getTraditionalCalendarInfo,
  solarTermsForYear,
} from "@/engine/calendar/TraditionalCalendarService";

export type ZodiacAnimal =
  | "rat"
  | "ox"
  | "tiger"
  | "rabbit"
  | "dragon"
  | "snake"
  | "horse"
  | "goat"
  | "monkey"
  | "rooster"
  | "dog"
  | "pig";
export type WesternSign =
  | "aries"
  | "taurus"
  | "gemini"
  | "cancer"
  | "leo"
  | "virgo"
  | "libra"
  | "scorpio"
  | "sagittarius"
  | "capricorn"
  | "aquarius"
  | "pisces";

const ANIMALS: ZodiacAnimal[] = [
  "rat",
  "ox",
  "tiger",
  "rabbit",
  "dragon",
  "snake",
  "horse",
  "goat",
  "monkey",
  "rooster",
  "dog",
  "pig",
];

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
    solarStemBranch: {
      branch: solarAnimal,
      stemIndex: (chartYear - 4) % 10,
      branchIndex: (chartYear - 4) % 12,
    },
    yearBoundary: "modern-gregorian-display/solar-risshun-chart",
  };
}

export function calculateYakudoshi(
  birthDate: CivilDate,
  year: number,
  sex: "male" | "female" | "unspecified" = "unspecified"
) {
  assertValid(birthDate);
  const countedAge = getCountedAge(birthDate, year);
  const profileKnown = sex !== "unspecified";
  const mainAges = sex === "male" ? [25, 42, 61] : sex === "female" ? [19, 33, 37] : [];
  const isMain = profileKnown && mainAges.includes(countedAge);
  const isAdjacent =
    profileKnown && mainAges.some((age) => countedAge === age - 1 || countedAge === age + 1);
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
  const digits = String(Math.abs(chartYear))
    .split("")
    .reduce((sum, ch) => sum + Number(ch), 0);
  const reduced =
    digits > 9
      ? String(digits)
          .split("")
          .reduce((sum, ch) => sum + Number(ch), 0)
      : digits;
  const number = ((11 - reduced - 1) % 9) + 1;
  const elements = [
    "water",
    "earth",
    "wood",
    "wood",
    "earth",
    "metal",
    "metal",
    "earth",
    "fire",
  ] as const;
  const colors = [
    "white",
    "black",
    "blue",
    "green",
    "yellow",
    "white",
    "red",
    "white",
    "purple",
  ] as const;
  return {
    annualStar: { number, element: elements[number - 1], color: colors[number - 1] },
    chartYear,
  };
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

export interface SukuyoMansion {
  id: string;
  han: string;
  english: string;
}

/** Japanese Sukuyō 27-mansion cycle. 牛 is intentionally absent, matching the
 * modern Japanese roster rather than the Chinese 28-mansion roster. */
export const SUKUYO_MANSIONS: SukuyoMansion[] = [
  { id: "mao", han: "昴宿", english: "Pleiades" },
  { id: "bi", han: "畢宿", english: "Net" },
  { id: "zi", han: "觜宿", english: "Turtle Beak" },
  { id: "shen", han: "参宿", english: "Three Stars" },
  { id: "jing", han: "井宿", english: "Well" },
  { id: "gui", han: "鬼宿", english: "Ghost" },
  { id: "liu", han: "柳宿", english: "Willow" },
  { id: "xing", han: "星宿", english: "Star" },
  { id: "zhang", han: "張宿", english: "Extended Net" },
  { id: "yi", han: "翼宿", english: "Wings" },
  { id: "zhen", han: "軫宿", english: "Chariot" },
  { id: "jiao", han: "角宿", english: "Horn" },
  { id: "kang", han: "亢宿", english: "Neck" },
  { id: "di", han: "氐宿", english: "Root" },
  { id: "fang", han: "房宿", english: "Room" },
  { id: "xin", han: "心宿", english: "Heart" },
  { id: "wei_tail", han: "尾宿", english: "Tail" },
  { id: "ji", han: "箕宿", english: "Winnowing Basket" },
  { id: "dou", han: "斗宿", english: "Dipper" },
  { id: "nyo", han: "女宿", english: "Girl" },
  { id: "xu", han: "虚宿", english: "Emptiness" },
  { id: "wei_rooftop", han: "危宿", english: "Rooftop" },
  { id: "shi", han: "室宿", english: "Encampment" },
  { id: "heki", han: "壁宿", english: "Wall" },
  { id: "kei", han: "奎宿", english: "Legs" },
  { id: "ru", han: "婁宿", english: "Bond" },
  { id: "i", han: "胃宿", english: "Stomach" },
];

const MONTH_START_IDS = [
  "shi",
  "kei",
  "i",
  "bi",
  "shen",
  "gui",
  "zhang",
  "jiao",
  "di",
  "xin",
  "dou",
  "xu",
] as const;

export function sukuyoMansionForLunarDate(lunar: {
  month: number;
  day: number;
}): SukuyoMansion & { mansionIndex: number } {
  if (lunar.month < 1 || lunar.month > 12 || lunar.day < 1 || lunar.day > 30) {
    throw new Error(`Invalid lunar date ${lunar.month}/${lunar.day}`);
  }
  const startIndex = SUKUYO_MANSIONS.findIndex((m) => m.id === MONTH_START_IDS[lunar.month - 1]);
  const mansionIndex = (startIndex + lunar.day - 1) % 27;
  return { ...SUKUYO_MANSIONS[mansionIndex], mansionIndex };
}

export type SukuyoRole = "命" | "業" | "胎" | "栄" | "親" | "友" | "衰" | "安" | "壊" | "危" | "成";
export type SukuyoFamily = "mei" | "gyotai" | "eishin" | "yusui" | "ankai" | "kisei";
export interface SukuyoRelationship {
  role: SukuyoRole;
  family: SukuyoFamily;
  forwardOffset: number;
  shortestSeparation: number;
  distanceBand: "near" | "middle" | "far" | "unbanded";
}

function mansionIndex(mansion: SukuyoMansion): number {
  const index = SUKUYO_MANSIONS.findIndex((m) => m.id === mansion.id);
  if (index < 0) throw new Error(`Unknown Sukuyō mansion ${mansion.id}`);
  return index;
}

/** Directional Sukuyō relationship. A→B and B→A intentionally produce
 * different roles for the same family; no relationship outcome is implied. */
export function sukuyoRelationship(
  source: SukuyoMansion,
  target: SukuyoMansion
): SukuyoRelationship {
  const forwardOffset = (mansionIndex(target) - mansionIndex(source) + 27) % 27;
  const shortestSeparation = Math.min(forwardOffset, 27 - forwardOffset);
  let role: SukuyoRole;
  if (forwardOffset === 0) role = "命";
  else if (forwardOffset === 9) role = "業";
  else if (forwardOffset === 18) role = "胎";
  else {
    role = (["栄", "衰", "安", "危", "成", "壊", "友", "親"] as const)[(forwardOffset % 9) - 1];
  }
  const family: SukuyoFamily =
    role === "命"
      ? "mei"
      : role === "業" || role === "胎"
        ? "gyotai"
        : role === "栄" || role === "親"
          ? "eishin"
          : role === "友" || role === "衰"
            ? "yusui"
            : role === "安" || role === "壊"
              ? "ankai"
              : "kisei";
  const distanceBand =
    shortestSeparation === 0 || shortestSeparation === 9
      ? "unbanded"
      : shortestSeparation <= 4
        ? "near"
        : shortestSeparation <= 8
          ? "middle"
          : "far";
  return { role, family, forwardOffset, shortestSeparation, distanceBand };
}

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
  const mansion = sukuyoMansionForLunarDate(info.lunar);
  return {
    mansionIndex: mansion.mansionIndex,
    mansion: mansion.han,
    mansionInfo: mansion,
    lunar: info.lunar,
    leapMonthPolicy: "same-as-base-month" as const,
    calendarConvention: "japanese-lunisolar-jst-modern-27" as const,
  };
}

export function calculateFourPillars(args: {
  date: CivilDate;
  time?: { hour: number; minute: number };
  gender?: "male" | "female";
  birthPlace?: {
    longitude?: number;
    timeZoneOffsetMinutes?: number;
    precision?: "exact" | "city" | "region" | "country" | "unknown";
  };
}) {
  assertValid(args.date);
  if (
    args.time &&
    (args.time.hour < 0 || args.time.hour > 23 || args.time.minute < 0 || args.time.minute > 59)
  ) {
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
  const standardMeridian = canApplyLongitude
    ? ((args.birthPlace?.timeZoneOffsetMinutes ?? 0) / 60) * 15
    : 0;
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
    ...(chartTime
      ? {
          time: `${String(chartTime.hour).padStart(2, "0")}:${String(chartTime.minute).padStart(2, "0")}`,
        }
      : {}),
    gender: args.gender ?? "male",
  });
  const names = ["year", "month", "day", "hour"] as const;
  const pillars = names
    .filter((name) => name !== "hour" || args.time)
    .map((name) => {
      const p = chart.pillars[name];
      if (!p) throw new Error(`BaZi chart missing ${name} pillar`);
      return {
        position: name,
        label: p.label,
        stem: p.stem,
        branch: p.branch,
        stemElement: p.stemElement,
        branchElement: p.branchElement,
      };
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
  const signs: WesternSign[] = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];
  const rng = new SeededRNG(`horoscope:${seed}:${formatCivilDate(date)}`);
  const keyed = signs
    .map((sign) => ({ sign, key: rng.next() }))
    .sort((a, b) => a.key - b.key || signs.indexOf(a.sign) - signs.indexOf(b.sign));
  const luckyColors = [
    "red",
    "blue",
    "white",
    "gold",
    "green",
    "black",
    "purple",
    "silver",
    "yellow",
    "indigo",
    "coral",
    "teal",
  ];
  const luckyItems = [
    "chanko ladle",
    "folding fan",
    "train pass",
    "towel",
    "salt pouch",
    "notebook",
    "lucky coin",
    "tea cup",
    "ribbon",
    "comb",
    "strap",
    "postcard",
  ];
  return keyed.map((entry, index) => ({
    sign: entry.sign,
    rank: index + 1,
    luckyColor: luckyColors[(index + rng.int(0, luckyColors.length - 1)) % luckyColors.length],
    luckyItem: luckyItems[(index + rng.int(0, luckyItems.length - 1)) % luckyItems.length],
  }));
}
