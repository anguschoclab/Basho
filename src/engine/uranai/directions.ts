import { compareCivilDates, parseCivilDate, type CivilDate } from "@/engine/calendar/civilDate";
import { solarTermsForYear } from "@/engine/calendar/TraditionalCalendarService";
import { calculateEtoProfile, calculateNineStarKi } from "@/engine/uranai/calculations";

export type CompassDirection =
  "north" | "northeast" | "east" | "southeast" | "south" | "southwest" | "west" | "northwest";
export type DirectionVerdict = "favorable" | "neutral" | "caution";
export type FiveElement = "wood" | "fire" | "earth" | "metal" | "water";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface DirectionCell {
  direction: CompassDirection;
  star: number;
  element: FiveElement;
  relation: "seiki" | "taiki" | "hiwa" | "sakki" | "shiki";
  malefics: string[];
  verdict: DirectionVerdict;
}

export interface DirectionChart {
  center: number;
  directions: DirectionCell[];
  fiveYellowDirection?: CompassDirection;
  darkSwordDirection?: CompassDirection;
  natalStarDirection?: CompassDirection;
  natalStarCounterDirection?: CompassDirection;
  centralNatalStar: boolean;
  yearBreakDirection?: CompassDirection;
  monthBreakDirection?: CompassDirection;
}

export interface DirectionalBoard {
  date: CivilDate;
  solarYear: number;
  solarMonthBranch: string;
  natalStar: { number: number; element: FiveElement };
  annual: DirectionChart;
  monthly: DirectionChart;
  combined: DirectionCell[];
  favorableDirections: CompassDirection[];
  cautionDirections: CompassDirection[];
}

const DIRECTIONS: CompassDirection[] = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
];
const HOME_STAR: Record<CompassDirection, number> = {
  north: 1,
  northeast: 8,
  east: 3,
  southeast: 4,
  south: 9,
  southwest: 2,
  west: 7,
  northwest: 6,
};
const ELEMENTS: FiveElement[] = [
  "water",
  "earth",
  "wood",
  "wood",
  "earth",
  "metal",
  "metal",
  "earth",
  "fire",
];
const GENERATES: Record<FiveElement, FiveElement> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};
const CONTROLS: Record<FiveElement, FiveElement> = {
  wood: "earth",
  earth: "water",
  water: "fire",
  fire: "metal",
  metal: "wood",
};
const OPPOSITE: Record<CompassDirection, CompassDirection> = {
  north: "south",
  northeast: "southwest",
  east: "west",
  southeast: "northwest",
  south: "north",
  southwest: "northeast",
  west: "east",
  northwest: "southeast",
};
const BRANCH_DIRECTION: Record<string, CompassDirection> = {
  rat: "north",
  ox: "northeast",
  tiger: "northeast",
  rabbit: "east",
  dragon: "southeast",
  snake: "southeast",
  horse: "south",
  goat: "southwest",
  monkey: "southwest",
  rooster: "west",
  dog: "northwest",
  pig: "northwest",
};
const SOLAR_MONTHS = [
  { branch: "tiger", animal: "tiger", term: "Start of Spring" },
  { branch: "rabbit", animal: "rabbit", term: "Awakening of Insects" },
  { branch: "dragon", animal: "dragon", term: "Clear and Bright" },
  { branch: "snake", animal: "snake", term: "Start of Summer" },
  { branch: "horse", animal: "horse", term: "Grain in Ear" },
  { branch: "goat", animal: "goat", term: "Minor Heat" },
  { branch: "monkey", animal: "monkey", term: "Start of Autumn" },
  { branch: "rooster", animal: "rooster", term: "White Dew" },
  { branch: "dog", animal: "dog", term: "Cold Dew" },
  { branch: "pig", animal: "pig", term: "Start of Winter" },
  { branch: "rat", animal: "rat", term: "Major Snow" },
  { branch: "ox", animal: "ox", term: "Minor Cold" },
] as const;

function wrapStar(value: number): number {
  return ((((value - 1) % 9) + 9) % 9) + 1;
}

function starElement(star: number): FiveElement {
  return ELEMENTS[star - 1];
}

function directionStar(home: number, center: number): number {
  return wrapStar(home + center - 5);
}

function locationOfStar(center: number, star: number): CompassDirection | undefined {
  return DIRECTIONS.find((direction) => directionStar(HOME_STAR[direction], center) === star);
}

function elementRelation(
  personElement: FiveElement,
  directionElement: FiveElement
): DirectionCell["relation"] {
  if (personElement === directionElement) return "hiwa";
  if (GENERATES[directionElement] === personElement) return "seiki";
  if (GENERATES[personElement] === directionElement) return "taiki";
  if (CONTROLS[directionElement] === personElement) return "sakki";
  return "shiki";
}

function annualCenterStar(year: number): number {
  return calculateNineStarKi({ year, month: 6, day: 1 }).annualStar.number;
}

function risshunDate(year: number): CivilDate {
  const term = solarTermsForYear(year).find((t) => t.name === "Start of Spring");
  if (!term) throw new Error(`Missing Start of Spring for ${year}`);
  return parseCivilDate(term.date);
}

function solarYearForDate(date: CivilDate): number {
  return compareCivilDates(date, risshunDate(date.year)) < 0 ? date.year - 1 : date.year;
}

function solarMonthForDate(date: CivilDate): { index: number; branch: string; animal: string } {
  const terms = [...solarTermsForYear(date.year - 1), ...solarTermsForYear(date.year)]
    .filter((term) => term.kind === "jie")
    .map((term) => ({ ...term, civil: parseCivilDate(term.date) }))
    .sort((a, b) => compareCivilDates(a.civil, b.civil));
  let current: { index: number; branch: string; animal: string } | undefined;
  for (const term of terms) {
    const month = SOLAR_MONTHS.find((m) => m.term === term.name);
    if (!month) continue;
    if (compareCivilDates(term.civil, date) <= 0)
      current = { index: SOLAR_MONTHS.indexOf(month), branch: month.branch, animal: month.animal };
  }
  if (!current)
    throw new Error(`Unable to determine solar month for ${date.year}-${date.month}-${date.day}`);
  return current;
}

function monthlyCenterStar(solarYear: number, monthIndex: number): number {
  const yearStar = annualCenterStar(solarYear);
  const tigerStar =
    yearStar === 1 || yearStar === 4 || yearStar === 7
      ? 8
      : yearStar === 2 || yearStar === 5 || yearStar === 8
        ? 2
        : 5;
  return wrapStar(tigerStar - monthIndex);
}

function chartForCenter(args: {
  center: number;
  natalStar: number;
  zodiacBreakAnimal?: string;
  breakKey: "yearBreakDirection" | "monthBreakDirection";
}): DirectionChart {
  const natalElement = starElement(args.natalStar);
  const fiveYellowDirection = locationOfStar(args.center, 5);
  const darkSwordDirection = fiveYellowDirection ? OPPOSITE[fiveYellowDirection] : undefined;
  const natalStarDirection = locationOfStar(args.center, args.natalStar);
  const natalStarCounterDirection = natalStarDirection ? OPPOSITE[natalStarDirection] : undefined;
  const breakDirection = args.zodiacBreakAnimal
    ? OPPOSITE[BRANCH_DIRECTION[args.zodiacBreakAnimal]]
    : undefined;
  const directions = DIRECTIONS.map((direction) => {
    const star = directionStar(HOME_STAR[direction], args.center);
    const element = starElement(star);
    const relation = elementRelation(natalElement, element);
    const malefics: string[] = [];
    if (direction === fiveYellowDirection) malefics.push("goosatsu");
    if (direction === darkSwordDirection) malefics.push("ankensatsu");
    if (direction === natalStarDirection) malefics.push("honmeisatsu");
    if (direction === natalStarCounterDirection) malefics.push("honmeitekisatsu");
    if (breakDirection === direction)
      malefics.push(args.breakKey === "yearBreakDirection" ? "saiha" : "geppa");
    const compatible = relation === "seiki" || relation === "taiki" || relation === "hiwa";
    const verdict: DirectionVerdict =
      malefics.length > 0 || relation === "sakki" || relation === "shiki"
        ? "caution"
        : compatible
          ? "favorable"
          : "neutral";
    return { direction, star, element, relation, malefics, verdict };
  });
  return {
    center: args.center,
    directions,
    fiveYellowDirection,
    darkSwordDirection,
    natalStarDirection,
    natalStarCounterDirection,
    centralNatalStar: natalStarDirection === undefined,
    ...(args.breakKey === "yearBreakDirection"
      ? { yearBreakDirection: breakDirection }
      : { monthBreakDirection: breakDirection }),
  };
}

/** Calculate the annual/monthly directional board. The board is traditional
 * timing/folklore information only; it is not a probability or ability model. */
export function calculateDirectionalBoard(args: {
  date: CivilDate;
  birthDate: CivilDate;
}): DirectionalBoard {
  const natal = calculateNineStarKi(args.birthDate).annualStar;
  const solarYear = solarYearForDate(args.date);
  const solarMonth = solarMonthForDate(args.date);
  const annualCenter = annualCenterStar(solarYear);
  const monthlyCenter = monthlyCenterStar(solarYear, solarMonth.index);
  const yearAnimal = calculateEtoProfile({ year: solarYear, month: 6, day: 1 }).solarAnimal;
  const annual = chartForCenter({
    center: annualCenter,
    natalStar: natal.number,
    zodiacBreakAnimal: yearAnimal,
    breakKey: "yearBreakDirection",
  });
  const monthly = chartForCenter({
    center: monthlyCenter,
    natalStar: natal.number,
    zodiacBreakAnimal: solarMonth.animal,
    breakKey: "monthBreakDirection",
  });
  const combined = annual.directions.map((annualCell) => {
    const monthlyCell = monthly.directions.find((cell) => cell.direction === annualCell.direction);
    if (!monthlyCell) throw new Error(`Missing monthly direction ${annualCell.direction}`);
    const verdict: DirectionVerdict =
      annualCell.verdict === "caution" || monthlyCell.verdict === "caution"
        ? "caution"
        : annualCell.verdict === "favorable" && monthlyCell.verdict === "favorable"
          ? "favorable"
          : "neutral";
    return {
      ...annualCell,
      malefics: Array.from(new Set([...annualCell.malefics, ...monthlyCell.malefics])),
      verdict,
    };
  });
  return {
    date: args.date,
    solarYear,
    solarMonthBranch: solarMonth.branch,
    natalStar: { number: natal.number, element: natal.element as FiveElement },
    annual,
    monthly,
    combined,
    favorableDirections: combined
      .filter((cell) => cell.verdict === "favorable")
      .map((cell) => cell.direction),
    cautionDirections: combined
      .filter((cell) => cell.verdict === "caution")
      .map((cell) => cell.direction),
  };
}

/** Kyūsei sectors: cardinal directions are 30° wide; ordinal directions fill 60°. */
export function classifyNineStarDirection(bearingDegrees: number): CompassDirection {
  const bearing = ((bearingDegrees % 360) + 360) % 360;
  if (bearing >= 345 || bearing < 15) return "north";
  if (bearing < 75) return "northeast";
  if (bearing < 105) return "east";
  if (bearing < 165) return "southeast";
  if (bearing < 195) return "south";
  if (bearing < 255) return "southwest";
  if (bearing < 285) return "west";
  if (bearing < 345) return "northwest";
  return "north";
}

function initialBearingDegrees(origin: GeoPoint, destination: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(origin.latitude);
  const lat2 = toRad(destination.latitude);
  const dLon = toRad(destination.longitude - origin.longitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function bearingDirection(
  origin: GeoPoint,
  destination: GeoPoint
): { bearingDegrees: number; direction: CompassDirection } {
  const bearingDegrees = initialBearingDegrees(origin, destination);
  return { bearingDegrees, direction: classifyNineStarDirection(bearingDegrees) };
}

export function evaluateJourneyDirection(args: {
  origin: GeoPoint;
  destination: GeoPoint;
  date: CivilDate;
  birthDate: CivilDate;
}): {
  bearingDegrees: number;
  direction: CompassDirection;
  verdict: DirectionVerdict;
  annualVerdict: DirectionVerdict;
  monthlyVerdict: DirectionVerdict;
  malefics: string[];
} {
  const bearing = bearingDirection(args.origin, args.destination);
  const board = calculateDirectionalBoard({ date: args.date, birthDate: args.birthDate });
  const annual = board.annual.directions.find((cell) => cell.direction === bearing.direction);
  const monthly = board.monthly.directions.find((cell) => cell.direction === bearing.direction);
  const combined = board.combined.find((cell) => cell.direction === bearing.direction);
  if (!annual || !monthly || !combined)
    throw new Error(`Missing directional evaluation for ${bearing.direction}`);
  return {
    bearingDegrees: bearing.bearingDegrees,
    direction: bearing.direction,
    verdict: combined.verdict,
    annualVerdict: annual.verdict,
    monthlyVerdict: monthly.verdict,
    malefics: combined.malefics,
  };
}
