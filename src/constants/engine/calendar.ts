/**
 * Calendar and time-related constants.
 */

/** Default starting year for new games */
export const DEFAULT_START_YEAR = 2026;

/** Default starting month — 1-indexed like world.calendar.month and
 *  BASHO_MONTHS (January = 1). Games begin in January, run-up to hatsu. */
export const DEFAULT_START_MONTH = 1;

/** Default starting week — 1-indexed like world.week / calendar.currentWeek */
export const DEFAULT_START_WEEK = 1;

/** Default starting day-of-month — 1-indexed like calendar.currentDay */
export const DEFAULT_START_DAY = 1;

/** Number of months in a year */
export const MONTHS_PER_YEAR = 12;

/** Number of weeks in a month (approximate) */
export const WEEKS_PER_MONTH = 4;

// Days per week
export const DAYS_PER_WEEK = 7;

// Basho days
export const BASHO_DAYS = 15;

// Interim
export const INTERIM_WEEKS = 6;
export const INTERIM_DAYS = 42;

// Days per year
export const DAYS_PER_YEAR = 365;

// Senshuraku
export const SENSHURAKU_DAY = 15;
export const SENSHURAKU_FINAL_DAY = 15;

// Basho final day (day-of-basho index)
export const BASHO_FINAL_DAY = 15;

// Default year for calendar calculations
export const DEFAULT_YEAR = 2026;

// Copyright year for UI display
export const COPYRIGHT_YEAR = 2026;

// Key days for narrative weight
export const KEY_DAYS = [1, 7, 8, 14, 15];

// Days to second Sunday (calendar calculation)
export const DAYS_TO_SECOND_SUNDAY = 7;
