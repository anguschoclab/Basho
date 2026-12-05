/**
 * src/engine/attendance/AttendanceService.ts
 * ==========================================
 * Tournament attendance model — pure computation core.
 *
 * Responsibilities:
 * - League attendance opening state (2026 boom scenario canon)
 * - Basho baseline demand computation (interest, star power, market power,
 *   venue bias, scandal pressure, seeded noise)
 * - Immutable per-day finalization (ticket sales vs turnstile crowd, with
 *   the real fudatome / man'in onrei distinction kept strictly separate)
 * - Historical aggregation and defensive completion
 * - Basho-conclusion league updates: streaks, trailing gate, interest drift
 *
 * Determinism contract: all randomness derives from `rngFromSeed(world.seed,
 * "attendance", …)` — never Math.random, never shared subsystem streams.
 * The computation is pure: it returns updated objects and never emits events;
 * milestone narrative is the caller's responsibility.
 */

import type { WorldState } from "@/engine/types/world";
import type { BashoName, BashoState } from "@/engine/types/basho";
import type {
  BashoAttendanceDay,
  BashoAttendanceState,
  BashoAttendanceSummary,
  LeagueAttendanceState,
} from "@/engine/types/attendance";
import {
  ATTENDANCE_DAY_SHAPE,
  ATTENDANCE_DEMAND_MODEL as MODEL,
  ATTENDANCE_INTEREST_MODEL as DRIFT,
  ATTENDANCE_MARKET_POWER_MODEL as MARKET,
  ATTENDANCE_MILESTONE_DAYS,
  ATTENDANCE_PRICE_REVISION_YEAR,
  ATTENDANCE_QUALITY_MODEL as QUALITY,
  ATTENDANCE_STAR_POWER_MODEL as STAR,
  ATTENDANCE_VENUE_DAMPING,
  ATTENDANCE_WEEKDAY_SOFT_DAYS,
  FULL_HOUSE_THRESHOLD_PCT,
  OPENING_FULL_HOUSE_STREAK_DAYS,
  OPENING_PUBLIC_INTEREST,
  OPENING_SELLOUT_BASHO_STREAK,
  OPENING_SELLOUT_STREAK_DAYS,
  REFERENCE_ANNUAL_GATE_REVENUE,
  TRAILING_GATE_WINDOW_BASHO,
  VENUE_ATTENDANCE_PROFILES,
} from "@/constants/engine/attendance";
import { BASHO_DAYS } from "@/constants/engine/calendar";
import { rngFromSeed } from "@/engine/core/rng";

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

// ─── Opening state ──────────────────────────────────────────────────────────

/**
 * 2026 scenario canon: high interest, the real entering-Hatsu-2026 streak
 * positions, and neutral trailing gate entries so the opening economy is
 * neither windfall nor penalty. These are initial conditions only — they are
 * never backfilled into fabricated BashoResult history rows.
 */
export function createInitialLeagueAttendanceState(): LeagueAttendanceState {
  return {
    publicInterest: OPENING_PUBLIC_INTEREST,
    trailingGateRevenue: Array(TRAILING_GATE_WINDOW_BASHO).fill(
      REFERENCE_ANNUAL_GATE_REVENUE / TRAILING_GATE_WINDOW_BASHO
    ),
    consecutiveSelloutDays: OPENING_SELLOUT_STREAK_DAYS,
    consecutiveFullHouseDays: OPENING_FULL_HOUSE_STREAK_DAYS,
    consecutiveSelloutBasho: OPENING_SELLOUT_BASHO_STREAK,
  };
}

/** Blended realized ticket yield for a venue/year (yen). */
export function averageTicketYield(bashoName: BashoName, year: number): number {
  const profile = VENUE_ATTENDANCE_PROFILES[bashoName];
  return year >= ATTENDANCE_PRICE_REVISION_YEAR ? profile.yieldPost2027 : profile.yieldPre2027;
}

// ─── Demand inputs ──────────────────────────────────────────────────────────

/**
 * Elite star power (0-100+): active non-kyujo yokozuna/ozeki weighted by
 * marketability and media heat. A yokozuna is worth up to 30 points, an
 * ozeki up to 20, scaled by marketability/100 plus a small heat share.
 */
function computeStarPower(world: WorldState): number {
  const contributions: number[] = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r || r.isRetired || r.isKyujo) continue;
    if (r.rank !== "yokozuna" && r.rank !== "ozeki") continue;
    const marketability = r.marketability ?? STAR.defaultMarketability;
    const heat = world.economy.mediaState?.mediaHeat?.[id] ?? 0;
    const ceiling = r.rank === "yokozuna" ? STAR.yokozunaCeiling : STAR.ozekiCeiling;
    contributions.push(
      ceiling * (marketability / 100) + Math.min(STAR.heatBonusCap, heat / STAR.heatPerPoint)
    );
  }
  // Diminishing returns across the elite field — the biggest draw contributes
  // in full, each additional star at a halved share.
  contributions.sort((a, b) => b - a);
  let power = 0;
  let weight = 1;
  for (const contribution of contributions) {
    power += contribution * weight;
    weight *= STAR.diminishingFactor;
  }
  return clamp(power, 0, STAR.maxPower);
}

/**
 * Broader league market power (0-100): mean marketability across the visible
 * sekitori layer blended with mean heya prestige. Deliberately excludes the
 * elite-rank premium captured by computeStarPower.
 */
export function computeMarketPower(world: WorldState): number {
  let sekitoriCount = 0;
  let marketabilitySum = 0;
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r || r.isRetired) continue;
    if (r.division !== "makuuchi" && r.division !== "juryo") continue;
    sekitoriCount++;
    marketabilitySum += r.marketability ?? MARKET.defaultMarketability;
  }
  const marketabilityMean =
    sekitoriCount > 0 ? marketabilitySum / sekitoriCount : MARKET.fallbackMarketabilityMean;

  let heyaCount = 0;
  let prestigeSum = 0;
  for (const [, heya] of world.heyas) {
    heyaCount++;
    prestigeSum += heya.prestige ?? MARKET.defaultPrestige;
  }
  const prestigeMean = heyaCount > 0 ? prestigeSum / heyaCount : MARKET.fallbackPrestigeMean;

  return clamp(
    marketabilityMean * MARKET.marketabilityWeight + prestigeMean * MARKET.prestigeWeight,
    0,
    MARKET.maxPower
  );
}

/** Mean heya scandal pressure (0-100). */
export function computeScandalPressure(world: WorldState): number {
  let count = 0;
  let sum = 0;
  for (const [, heya] of world.heyas) {
    count++;
    sum += heya.scandalScore ?? 0;
  }
  return count > 0 ? sum / count : 0;
}

/**
 * Baseline latent demand for a basho, computed once at initialization.
 * Returns the 0-100 input scales plus the final demand in percentage points.
 */
export function computeBaselineDemand(
  world: WorldState,
  bashoName: BashoName
): {
  interest: number;
  starPower: number;
  marketPower: number;
  scandalPressure: number;
  baseDemandPct: number;
} {
  const interest = world.competition.attendanceState?.publicInterest ?? OPENING_PUBLIC_INTEREST;
  const starPower = computeStarPower(world);
  const marketPower = computeMarketPower(world);
  const scandalPressure = computeScandalPressure(world);
  const profile = VENUE_ATTENDANCE_PROFILES[bashoName];

  // Hot markets shrink regional penalties — a true boom sells tickets
  // nationwide rather than only in Tokyo. Cold markets feel the full bias.
  const venueDamping = clamp(
    1 -
      (interest - ATTENDANCE_VENUE_DAMPING.interestPivot) / ATTENDANCE_VENUE_DAMPING.interestScale,
    ATTENDANCE_VENUE_DAMPING.floor,
    1
  );
  const venueBias = profile.venueBias * venueDamping;

  const noiseRng = rngFromSeed(world.seed, "attendance", `tournament-${world.year}-${bashoName}`);
  const noise = (noiseRng.next() - 0.5) * 2 * MODEL.tournamentNoiseAmplitude;

  const demand =
    MODEL.baseIntercept +
    MODEL.interestCoeff * interest +
    MODEL.starPowerCoeff * starPower +
    MODEL.marketPowerCoeff * marketPower +
    venueBias -
    MODEL.scandalCoeff * scandalPressure +
    noise;

  return {
    interest,
    starPower,
    marketPower,
    scandalPressure,
    baseDemandPct: round1(clamp(demand, 0, MODEL.demandCapFraction) * 100),
  };
}

/** Construct the basho-scoped attendance state (no day entries yet). */
export function initializeBashoAttendance(
  world: WorldState,
  bashoName: BashoName
): BashoAttendanceState {
  const profile = VENUE_ATTENDANCE_PROFILES[bashoName];
  const baseline = computeBaselineDemand(world, bashoName);
  const league = world.competition.attendanceState ?? createInitialLeagueAttendanceState();
  return {
    spectatorCapacity: profile.spectatorCapacity,
    ticketedCapacity: profile.ticketedCapacity,
    fullHouseThresholdPct: FULL_HOUSE_THRESHOLD_PCT,
    averageTicketPrice: averageTicketYield(bashoName, world.year),
    baselineInterest: baseline.interest,
    baselineStarPower: baseline.starPower,
    baselineMarketPower: baseline.marketPower,
    baseDemandPct: baseline.baseDemandPct,
    enteringSelloutStreakDays: league.consecutiveSelloutDays,
    enteringFullHouseStreakDays: league.consecutiveFullHouseDays,
    days: [],
  };
}

// ─── Dynamic day modifiers ──────────────────────────────────────────────────

/** Close-race bonus in the final five days (fraction). */
function computeRaceBonus(world: WorldState, basho: BashoState, day: number): number {
  if (day < MODEL.raceBonusStartDay) return 0;
  let bestWins = -1;
  const winCounts: number[] = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r || r.division !== "makuuchi") continue;
    const standing = basho.standings.get(id);
    if (!standing) continue;
    winCounts.push(standing.wins);
    if (standing.wins > bestWins) bestWins = standing.wins;
  }
  if (bestWins < 0) return MODEL.raceBonusOpen;
  const contenders = winCounts.filter((w) => w >= bestWins - MODEL.raceContenderWinGap).length;
  return contenders >= MODEL.raceCloseMinContenders ? MODEL.raceBonusClose : MODEL.raceBonusOpen;
}

/** Elite-matchup card bonus for the posted day (fraction). */
function computeCardBonus(world: WorldState, basho: BashoState, day: number): number {
  let eliteBouts = 0;
  for (const match of basho.matches) {
    if (match.day !== day) continue;
    const east = world.rikishi.get(match.eastRikishiId);
    const west = world.rikishi.get(match.westRikishiId);
    const elite = (r: typeof east) =>
      r && (r.rank === "yokozuna" || r.rank === "ozeki" || r.rank === "sekiwake");
    if (elite(east) && elite(west)) eliteBouts++;
  }
  return Math.min(MODEL.cardBonusCap, eliteBouts * MODEL.cardBonusPerEliteBout);
}

/**
 * Late-withdrawal severity: positive gap between the baseline star power and
 * the live star power (stars who were healthy at basho start but are kyujo
 * now). Drives a small same-day sales penalty and a larger no-show effect.
 */
function computeWithdrawalSeverity(world: WorldState, basho: BashoAttendanceState): number {
  const current = computeStarPower(world);
  return Math.max(0, basho.baselineStarPower - current);
}

const WEEKDAY_SOFT_DAYS = new Set(ATTENDANCE_WEEKDAY_SOFT_DAYS);

/**
 * Finalize one day's attendance and append it to the basho's record.
 * Pure and idempotent: an already-finalized day is never recomputed, and a
 * basho without attendance state (exhibitions) passes through untouched.
 */
export function appendAttendanceDay(world: WorldState, basho: BashoState): BashoState {
  const attendance = basho.attendance;
  if (!attendance) return basho;
  const day = basho.day;
  if (day < 1 || day > BASHO_DAYS) return basho;
  if (attendance.days.some((d) => d.day === day)) return basho;

  const baseDemand = attendance.baseDemandPct / 100;

  // Boom markets sell weekday tickets in advance — the fixed shape is damped
  // as latent demand climbs past capacity.
  const shapeScale = clamp(MODEL.shapeDampingPivot - baseDemand, MODEL.shapeDampingFloor, 1);
  const rawShape = ATTENDANCE_DAY_SHAPE[day - 1] ?? 0;
  // Negative shape (soft days) is damped in booms; positive shape applies in full.
  const dayShape = rawShape < 0 ? rawShape * shapeScale : rawShape;

  const raceBonus = computeRaceBonus(world, basho, day);
  const cardBonus = computeCardBonus(world, basho, day);
  const withdrawalSeverity = computeWithdrawalSeverity(world, attendance);
  const withdrawalPenalty = withdrawalSeverity * MODEL.withdrawalSalesCoeff;

  const noiseRng = rngFromSeed(
    world.seed,
    "attendance",
    `day-${world.year}-${basho.bashoName}-${day}`
  );
  const noise = (noiseRng.next() - 0.5) * 2 * MODEL.dailyNoiseAmplitude;

  const demand = baseDemand + dayShape + raceBonus + cardBonus - withdrawalPenalty + noise;
  const demandFraction = clamp(demand, 0, MODEL.demandCapFraction);
  const sellThrough = clamp(demandFraction, 0, 1);

  const ticketsSold = Math.round(attendance.ticketedCapacity * sellThrough);

  // No-show model: sold tickets convert to turnstile crowd at a high but
  // incomplete rate. Weekdays, weak markets, and late withdrawals raise it.
  const interest = attendance.baselineInterest;
  let showRate: number = MODEL.baseShowRate;
  if (WEEKDAY_SOFT_DAYS.has(day)) {
    showRate -= MODEL.weekdayNoShowPenalty * shapeScale;
  }
  if (interest < MODEL.weakMarketInterestThreshold) {
    showRate -=
      ((MODEL.weakMarketInterestThreshold - interest) / MODEL.weakMarketInterestThreshold) *
      MODEL.weakMarketNoShowScale;
  }
  showRate -= withdrawalSeverity * MODEL.withdrawalNoShowCoeff;
  showRate = clamp(showRate, MODEL.minShowRate, MODEL.maxShowRate);

  const turnstileAttendance = Math.min(ticketsSold, Math.round(ticketsSold * showRate));

  const sellout = ticketsSold >= attendance.ticketedCapacity;
  const occupancyRatio = turnstileAttendance / attendance.spectatorCapacity;
  const fullHouse = occupancyRatio * 100 >= attendance.fullHouseThresholdPct;

  // Streak continuation: day 1 reads the entering league streaks; later days
  // continue from the most recent prior entry.
  const prior =
    attendance.days.length > 0 ? attendance.days[attendance.days.length - 1] : undefined;
  const prevSelloutStreak = prior ? prior.selloutStreakAfter : attendance.enteringSelloutStreakDays;
  const prevFullHouseStreak = prior
    ? prior.fullHouseStreakAfter
    : attendance.enteringFullHouseStreakDays;

  const entry: BashoAttendanceDay = {
    day,
    ticketsSold,
    turnstileAttendance,
    ticketedCapacity: attendance.ticketedCapacity,
    spectatorCapacity: attendance.spectatorCapacity,
    paidSellThroughPct: round1((ticketsSold / attendance.ticketedCapacity) * 100),
    occupancyPct: round1(occupancyRatio * 100),
    averageTicketPrice: attendance.averageTicketPrice,
    gateRevenue: ticketsSold * attendance.averageTicketPrice,
    sellout,
    fullHouse,
    demandPct: round1(demandFraction * 100),
    drivers: {
      baseDemandPct: round1(baseDemand * 100),
      dayShapePct: round1(dayShape * 100),
      raceBonusPct: round1(raceBonus * 100),
      cardBonusPct: round1(cardBonus * 100),
      withdrawalPenaltyPct: round1(withdrawalPenalty * 100),
      noisePct: round1(noise * 100),
    },
    selloutStreakAfter: sellout ? prevSelloutStreak + 1 : 0,
    fullHouseStreakAfter: fullHouse ? prevFullHouseStreak + 1 : 0,
  };

  return {
    ...basho,
    attendance: {
      ...attendance,
      days: [...attendance.days, entry],
    },
  };
}

/**
 * Defensively fill any missing days 1-15. Normally a no-op; protects unit
 * factories and unusual simulation callers. Existing entries are never
 * recomputed or reordered.
 */
export function fillMissingAttendanceDays(world: WorldState, basho: BashoState): BashoState {
  if (!basho.attendance) return basho;
  let current = basho;
  for (let day = 1; day <= BASHO_DAYS; day++) {
    const attendance = current.attendance;
    if (!attendance) break;
    if (attendance.days.some((d) => d.day === day)) continue;
    current = appendAttendanceDay(world, { ...current, day });
  }
  return current;
}

// ─── Aggregation ────────────────────────────────────────────────────────────

/**
 * Aggregate the basho's immutable day entries into the historical summary.
 * Totals are sums of persisted entries — never recomputed under different
 * rules. `enteringSelloutBashoStreak` is the league's consecutive 15/15
 * sellout-tournament count entering this basho.
 */
export function buildAttendanceSummary(
  basho: BashoState,
  enteringSelloutBashoStreak: number
): BashoAttendanceSummary | undefined {
  const attendance = basho.attendance;
  if (!attendance || attendance.days.length === 0) return undefined;
  const days = attendance.days;

  const totalTicketsSold = days.reduce((sum, d) => sum + d.ticketsSold, 0);
  const totalAttendance = days.reduce((sum, d) => sum + d.turnstileAttendance, 0);
  const totalGateRevenue = days.reduce((sum, d) => sum + d.gateRevenue, 0);
  const selloutDays = days.filter((d) => d.sellout).length;
  const fullHouseDays = days.filter((d) => d.fullHouse).length;
  const finalDay = days[days.length - 1];
  const allSellout = selloutDays === BASHO_DAYS;

  return {
    spectatorCapacity: attendance.spectatorCapacity,
    ticketedCapacity: attendance.ticketedCapacity,
    totalTicketsSold,
    totalAttendance,
    averageDailyAttendance: totalAttendance / days.length,
    averagePaidSellThroughPct: round1(
      (totalTicketsSold / (attendance.ticketedCapacity * days.length)) * 100
    ),
    averageOccupancyPct: round1(
      (totalAttendance / (attendance.spectatorCapacity * days.length)) * 100
    ),
    selloutDays,
    fullHouseDays,
    totalGateRevenue,
    selloutStreakAtEnd: finalDay.selloutStreakAfter,
    fullHouseStreakAtEnd: finalDay.fullHouseStreakAfter,
    selloutBashoStreakAtEnd: allSellout ? enteringSelloutBashoStreak + 1 : 0,
    days: [...days],
  };
}

// ─── Basho-conclusion league update ─────────────────────────────────────────

/**
 * Tournament quality signal (0-100): kinboshi/upsets, close finishes, and
 * bout excitement. Calibration hypothesis — tuned by measurement.
 */
function computeTournamentQuality(world: WorldState, basho: BashoState): number {
  let kinboshiCount = 0;
  for (const count of Object.values(basho.kinboshiThisBasho ?? {})) {
    kinboshiCount += count;
  }

  let bestWins = -1;
  const winCounts: number[] = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r || r.division !== "makuuchi") continue;
    const standing = basho.standings.get(id);
    if (!standing) continue;
    winCounts.push(standing.wins);
    if (standing.wins > bestWins) bestWins = standing.wins;
  }
  const closeFinish =
    bestWins >= 0 ? winCounts.filter((w) => w >= bestWins - 1).length >= 2 : false;

  let excitementSum = 0;
  let excitementCount = 0;
  for (const match of basho.matches) {
    const score = match.result?.excitementScore;
    if (typeof score === "number") {
      excitementSum += score;
      excitementCount++;
    }
  }
  const meanExcitement =
    excitementCount > 0 ? excitementSum / excitementCount : QUALITY.fallbackMeanExcitement;

  return clamp(
    QUALITY.base +
      kinboshiCount * QUALITY.perKinboshi +
      (closeFinish ? QUALITY.closeFinishBonus : 0) +
      clamp(meanExcitement, 0, QUALITY.maxQuality) * QUALITY.excitementWeight,
    0,
    QUALITY.maxQuality
  );
}

/**
 * Compute the league attendance state after a concluded basho. Pure.
 * Idempotent for interest drift: when `lastInterestUpdateKey` already matches
 * this basho, public interest is carried forward unchanged.
 */
export function computeConcludedLeagueAttendance(
  world: WorldState,
  basho: BashoState
): LeagueAttendanceState {
  const prev = world.competition.attendanceState ?? createInitialLeagueAttendanceState();
  const attendance = basho.attendance;
  const updateKey = `${world.year}-${basho.bashoName}`;

  if (!attendance || attendance.days.length === 0) {
    return { ...prev, lastInterestUpdateKey: updateKey };
  }

  const days = attendance.days;
  const finalDay = days[days.length - 1];
  const totalGate = days.reduce((sum, d) => sum + d.gateRevenue, 0);
  const selloutDays = days.filter((d) => d.sellout).length;

  // Interest drift — bounded partial adjustment toward a tournament-quality
  // target plus small seeded drift. Skipped entirely on re-application.
  let publicInterest = prev.publicInterest;
  if (prev.lastInterestUpdateKey !== updateKey) {
    const starPower = attendance.baselineStarPower;
    const marketPower = attendance.baselineMarketPower;
    const scandalPressure = computeScandalPressure(world);
    const quality = computeTournamentQuality(world, basho);

    const target =
      DRIFT.intercept +
      DRIFT.starCoeff * starPower +
      DRIFT.qualityCoeff * quality +
      DRIFT.marketCoeff * marketPower -
      DRIFT.scandalCoeff * scandalPressure;

    const noiseRng = rngFromSeed(world.seed, "attendance", `drift-${updateKey}`);
    const driftNoise = (noiseRng.next() - 0.5) * 2 * DRIFT.driftAmplitude;

    publicInterest = clamp(
      prev.publicInterest + (target - prev.publicInterest) * DRIFT.adjustmentRate + driftNoise,
      DRIFT.min,
      DRIFT.max
    );
  }

  return {
    publicInterest,
    trailingGateRevenue: [...prev.trailingGateRevenue, totalGate].slice(
      -TRAILING_GATE_WINDOW_BASHO
    ),
    consecutiveSelloutDays: finalDay.selloutStreakAfter,
    consecutiveFullHouseDays: finalDay.fullHouseStreakAfter,
    consecutiveSelloutBasho: selloutDays === BASHO_DAYS ? prev.consecutiveSelloutBasho + 1 : 0,
    lastInterestUpdateKey: updateKey,
  };
}

// ─── Milestone detection ────────────────────────────────────────────────────

/**
 * Returns the milestone value when a day streak crossed a configured
 * milestone boundary this step (before < milestone <= after), else undefined.
 * Resets never fire.
 */
export function detectStreakMilestone(before: number, after: number): number | undefined {
  if (after <= before) return undefined;
  for (const milestone of ATTENDANCE_MILESTONE_DAYS) {
    if (before < milestone && after >= milestone) return milestone;
  }
  return undefined;
}
