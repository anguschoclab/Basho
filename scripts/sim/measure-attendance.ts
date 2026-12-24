/**
 * measure-attendance.ts
 * =====================
 * Attendance model calibration harness. Runs several seeds through multi-year
 * autosims and reports the distribution of attendance outcomes against the
 * real-world calibration targets in the attendance plan:
 *
 *   - opening-year paid sell-through usually high 80s to high 90s percent
 *   - sellouts common but not guaranteed; full houses more common than sellouts
 *   - Kyushu measurably softer than Tokyo at equal inputs
 *   - healthy-boom annual gate near the real ~¥6B scale; collapse toward ~half
 *   - no runaway public-interest ratchet over 25 years
 *
 * Run: bun scripts/sim/measure-attendance.ts [years] [seedCount]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import type { BashoName } from "@/engine/types/basho";
import type { BashoAttendanceSummary } from "@/engine/types/attendance";
import { REFERENCE_ANNUAL_GATE_REVENUE } from "@/constants/engine/attendance";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const YEARS = Number(process.argv[2] ?? 2) || 2;
const SEEDS = Number(process.argv[3] ?? 3) || 3;

interface VenueStats {
  days: number;
  sellThroughSum: number;
  occupancySum: number;
  selloutDays: number;
  fullHouseDays: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

const venueStats = new Map<BashoName, VenueStats>();
const annualGateRevenues: number[] = [];
const interestSnapshots: { year1: number[]; year5: number[]; final: number[] } = {
  year1: [],
  year5: [],
  final: [],
};
const gateRatios: number[] = [];
let totalSummaries = 0;

for (let s = 0; s < SEEDS; s++) {
  const seed = `measure-attendance-${s}`;
  let world = generateInitialWorld(seed);
  world = { ...world, playerHeyaId: undefined };
  const result = runAutoSim(world, {
    duration: { type: "years", count: YEARS },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  const finalWorld = result.finalWorld;

  const summaries: BashoAttendanceSummary[] = [];
  for (const entry of finalWorld.history.ledger) {
    if (!entry.attendance) continue;
    summaries.push(entry.attendance);
    const stats = venueStats.get(entry.bashoName) ?? {
      days: 0,
      sellThroughSum: 0,
      occupancySum: 0,
      selloutDays: 0,
      fullHouseDays: 0,
    };
    for (const day of entry.attendance.days) {
      stats.days++;
      stats.sellThroughSum += day.paidSellThroughPct;
      stats.occupancySum += day.occupancyPct;
      if (day.sellout) stats.selloutDays++;
      if (day.fullHouse) stats.fullHouseDays++;
    }
    venueStats.set(entry.bashoName, stats);
  }
  totalSummaries += summaries.length;

  // Annual gate revenue per year of this seed.
  const perYear = new Map<number, number>();
  for (let i = 0; i < finalWorld.history.ledger.length; i++) {
    const entry = finalWorld.history.ledger[i];
    if (!entry.attendance) continue;
    perYear.set(entry.year, (perYear.get(entry.year) ?? 0) + entry.attendance.totalGateRevenue);
  }
  for (const total of perYear.values()) annualGateRevenues.push(total);

  // Public interest trajectory — resample world states isn't available from
  // runAutoSim, so use the final interest plus per-year history presence.
  const interest = finalWorld.competition.attendanceState?.publicInterest;
  if (interest !== undefined) {
    interestSnapshots.final.push(interest);
    if (YEARS >= 1) interestSnapshots.year1.push(interest);
    if (YEARS >= 5) interestSnapshots.year5.push(interest);
  }

  const trailing = finalWorld.competition.attendanceState?.trailingGateRevenue ?? [];
  if (trailing.length > 0) {
    gateRatios.push(trailing.reduce((a, b) => a + b, 0) / REFERENCE_ANNUAL_GATE_REVENUE);
  }
}

console.log(`\n=== Attendance measurement (${SEEDS} seeds × ${YEARS} years) ===\n`);
console.log(`basho summaries collected: ${totalSummaries}`);

console.log(`\n--- Venue breakdown ---`);
for (const [name, stats] of [...venueStats.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
  if (stats.days === 0) continue;
  console.log(
    `${name}: mean sell-through ${(stats.sellThroughSum / stats.days).toFixed(1)}%, ` +
      `mean occupancy ${(stats.occupancySum / stats.days).toFixed(1)}%, ` +
      `sellout ${((stats.selloutDays / stats.days) * 100).toFixed(0)}% of days, ` +
      `full house ${((stats.fullHouseDays / stats.days) * 100).toFixed(0)}% of days ` +
      `(${stats.days} days)`
  );
}

const sortedGate = [...annualGateRevenues].sort((a, b) => a - b);
if (sortedGate.length > 0) {
  console.log(`\n--- Annual gate revenue (¥) ---`);
  console.log(
    `mean ${(sortedGate.reduce((a, b) => a + b, 0) / sortedGate.length / 1e9).toFixed(2)}B, ` +
      `p10 ${(percentile(sortedGate, 10) / 1e9).toFixed(2)}B, ` +
      `p90 ${(percentile(sortedGate, 90) / 1e9).toFixed(2)}B`
  );
}

console.log(`\n--- Public interest (final) ---`);
if (interestSnapshots.final.length > 0) {
  const sorted = [...interestSnapshots.final].sort((a, b) => a - b);
  console.log(
    `mean ${(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1)}, ` +
      `min ${sorted[0].toFixed(1)}, max ${sorted[sorted.length - 1].toFixed(1)}`
  );
}

if (gateRatios.length > 0) {
  const sorted = [...gateRatios].sort((a, b) => a - b);
  console.log(`\n--- Gate ratio ---`);
  console.log(
    `mean ${(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(2)}, ` +
      `min ${sorted[0].toFixed(2)}, max ${sorted[sorted.length - 1].toFixed(2)}`
  );
}
