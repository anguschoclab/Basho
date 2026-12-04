/**
 * src/engine/types/attendance.ts
 * ==============================
 * Tournament Attendance Types
 *
 * Real sumo distinguishes two facts that must never be collapsed:
 *
 * - **Fudatome / sellout** — all sellable tickets are gone.
 * - **Man'in onrei / full house** — the crowd crosses the arena's full-house
 *   occupancy threshold (the game uses an explicit 80% current-era rule; real
 *   sumo has no exact public standard).
 *
 * Both are persisted facts on each day entry — never derived in UI. Once a
 * day entry is appended it is immutable: mid-basho saves resume from the
 * recorded entries without recomputation.
 */

/** One finalized tournament day's crowd record. Immutable after creation. */
export interface BashoAttendanceDay {
  /** Basho day (1-15). */
  day: number;
  /** Tickets sold — drives gross gate revenue. */
  ticketsSold: number;
  /** Visible crowd after no-shows. Invariant: `<= ticketsSold`. */
  turnstileAttendance: number;
  /** Maximum sellable tickets (can be below physical capacity, e.g. Kokugikan). */
  ticketedCapacity: number;
  /** Physical spectator capacity in sumo configuration. */
  spectatorCapacity: number;
  /** ticketsSold / ticketedCapacity × 100, one decimal. */
  paidSellThroughPct: number;
  /** turnstileAttendance / spectatorCapacity × 100, one decimal. */
  occupancyPct: number;
  /** Blended realized ticket yield for this basho's venue/year (yen). */
  averageTicketPrice: number;
  /** Gross modeled ticket sales in yen (ticketsSold × averageTicketPrice). */
  gateRevenue: number;
  /** Fudatome — all sellable tickets gone. */
  sellout: boolean;
  /** Man'in onrei — crowd crossed the full-house occupancy threshold. */
  fullHouse: boolean;
  /** Final latent demand before capacity capping, percentage points. */
  demandPct: number;
  /** Decomposed demand drivers, percentage points — auditability, not UI. */
  drivers: {
    baseDemandPct: number;
    dayShapePct: number;
    raceBonusPct: number;
    cardBonusPct: number;
    withdrawalPenaltyPct: number;
    noisePct: number;
  };
  /** Consecutive sellout days league-wide after this day (0 if broken). */
  selloutStreakAfter: number;
  /** Consecutive full-house days league-wide after this day (0 if broken). */
  fullHouseStreakAfter: number;
}

/** Active-basho attendance state — carried on `BashoState.attendance`. */
export interface BashoAttendanceState {
  spectatorCapacity: number;
  ticketedCapacity: number;
  /** Occupancy percentage required for man'in onrei (current-era rule: 80). */
  fullHouseThresholdPct: number;
  /** Blended realized ticket yield for this basho (yen). */
  averageTicketPrice: number;
  /** League public interest captured at basho start (0-100). */
  baselineInterest: number;
  /** Elite (yokozuna/ozeki) star power at basho start (0-100 scale). */
  baselineStarPower: number;
  /** Broader sekitori/league market power at basho start (0-100 scale). */
  baselineMarketPower: number;
  /** Latent baseline demand before day shape, percentage points. */
  baseDemandPct: number;
  /** League sellout-day streak entering this basho. */
  enteringSelloutStreakDays: number;
  /** League full-house-day streak entering this basho. */
  enteringFullHouseStreakDays: number;
  /** Finalized day entries, appended once per day, immutable thereafter. */
  days: BashoAttendanceDay[];
}

/** Historical aggregate persisted on `BashoResult.attendance`. */
export interface BashoAttendanceSummary {
  spectatorCapacity: number;
  ticketedCapacity: number;
  totalTicketsSold: number;
  totalAttendance: number;
  averageDailyAttendance: number;
  averagePaidSellThroughPct: number;
  averageOccupancyPct: number;
  selloutDays: number;
  fullHouseDays: number;
  /** Gross modeled ticket sales in yen — NOT JSA profit. */
  totalGateRevenue: number;
  selloutStreakAtEnd: number;
  fullHouseStreakAtEnd: number;
  /** Consecutive 15/15 sellout tournaments after this basho. */
  selloutBashoStreakAtEnd: number;
  /** The 15 immutable day entries this summary aggregates. */
  days: BashoAttendanceDay[];
}

/**
 * League-wide commercial climate, carried on `WorldState.competition.attendanceState`.
 * Updated once per basho conclusion — never written daily.
 */
export interface LeagueAttendanceState {
  /** Slow commercial climate, 0-100. Drifts at basho conclusion. */
  publicInterest: number;
  /** Gross gate totals of the last up-to-6 completed honbasho, chronological. */
  trailingGateRevenue: number[];
  consecutiveSelloutDays: number;
  consecutiveFullHouseDays: number;
  /** Consecutive 15/15 sellout tournaments. */
  consecutiveSelloutBasho: number;
  /** `${year}-${bashoName}` — idempotency guard against double application. */
  lastInterestUpdateKey?: string;
}
