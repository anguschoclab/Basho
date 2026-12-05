/** Pure proleptic-Gregorian civil date helpers. No host clock access. */
export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function civilDaysInMonth(month: number, year: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidCivilDate(date: CivilDate): boolean {
  return (
    Number.isInteger(date.year) &&
    Number.isInteger(date.month) &&
    Number.isInteger(date.day) &&
    date.year >= 1 &&
    date.month >= 1 &&
    date.month <= 12 &&
    date.day >= 1 &&
    date.day <= civilDaysInMonth(date.month, date.year)
  );
}

export function compareCivilDates(a: CivilDate, b: CivilDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

function toOrdinal(date: CivilDate): number {
  if (!isValidCivilDate(date)) throw new Error(`Invalid civil date ${formatCivilDate(date)}`);
  // Howard Hinnant's days-from-civil algorithm, shifted so results are positive.
  const y = date.year - (date.month <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (date.month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + date.day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe;
}

function fromOrdinal(z0: number): CivilDate {
  const era = Math.floor(z0 / 146097);
  const doe = z0 - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}

export function addDaysCivil(date: CivilDate, days: number): CivilDate {
  if (!Number.isInteger(days)) throw new Error("Civil day delta must be an integer");
  return fromOrdinal(toOrdinal(date) + days);
}

export function diffDaysCivil(start: CivilDate, end: CivilDate): number {
  return toOrdinal(end) - toOrdinal(start);
}

export function formatCivilDate(date: CivilDate): string {
  const y = String(date.year).padStart(4, "0");
  const m = String(date.month).padStart(2, "0");
  const d = String(date.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseCivilDate(value: string): CivilDate {
  const match = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid civil date string: ${value}`);
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  if (!isValidCivilDate(date)) throw new Error(`Invalid civil date string: ${value}`);
  return date;
}

/** Actual completed years on `onDate`. */
export function getCompletedAge(birthDate: CivilDate, onDate: CivilDate): number {
  const years = onDate.year - birthDate.year;
  const beforeBirthday =
    onDate.month < birthDate.month ||
    (onDate.month === birthDate.month && onDate.day < birthDate.day);
  return years - (beforeBirthday ? 1 : 0);
}

/** Historical simulation-year age convention used by generation/eligibility code. */
export function getSimulationAge(birthDate: CivilDate, simulationYear: number): number {
  return simulationYear - birthDate.year;
}

/** Traditional Japanese counted age (kazoedoshi): one at birth, +1 each civil new year. */
export function getCountedAge(birthDate: CivilDate, civilYear: number): number {
  return civilYear - birthDate.year + 1;
}

/** Gameplay observance date for an annual birthday. Feb 29 observes on Feb 28 off leap years. */
export function getBirthdayObservance(birthDate: CivilDate, year: number): CivilDate {
  const month = birthDate.month;
  const maxDay = civilDaysInMonth(month, year);
  return { year, month, day: Math.min(birthDate.day, maxDay) };
}

export function isBirthdayObservedOn(birthDate: CivilDate, date: CivilDate): boolean {
  return compareCivilDates(getBirthdayObservance(birthDate, date.year), date) === 0;
}

export function civilDateKey(date: CivilDate): string {
  return formatCivilDate(date);
}
