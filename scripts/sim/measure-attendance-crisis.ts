/**
 * measure-attendance-crisis.ts
 * ============================
 * D10 scenario-seeded crisis-tail harness. The healthy-era harness
 * (measure-attendance.ts) covers the boom calibration only; this harness
 * doctors crisis inputs directly onto genesis worlds and measures the
 * demand/occupancy tail through full in-vivo basho simulation, against the
 * 2011-crisis reference: roughly 48% demand in the deep tail.
 *
 * Crisis levers (all real model inputs):
 *   - league publicInterest written directly on attendanceState
 *   - scandal pressure via league-wide heya scandalScore
 *   - star-power degradation via elite (yokozuna/ozeki) marketability +
 *     kyujo removal, the 2011 texture of a tarnished/vacated elite tier
 *
 * Scenarios form a monotonic grid — healthy control, moderate decline,
 * deep crisis — so the response surface is visible, not just one point.
 *
 * Run: bun scripts/sim/measure-attendance-crisis.ts [seedsPerScenario]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { simulateEntireBasho } from "@/engine/simulation/TournamentSimulator";
import type { WorldState } from "@/engine/types/world";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const SEEDS = Number(process.argv[2] ?? 2) || 2;

interface Scenario {
  name: string;
  interest: number;
  scandalScore: number;
  eliteMarketability: number | undefined; // undefined = leave genesis values
  eliteKyujo: boolean;
  target: string;
}

const SCENARIOS: Scenario[] = [
  {
    name: "healthy-control",
    interest: 90,
    scandalScore: 5,
    eliteMarketability: undefined,
    eliteKyujo: false,
    target: "reference boom — sellouts common",
  },
  {
    name: "moderate-decline",
    interest: 50,
    scandalScore: 30,
    eliteMarketability: 40,
    eliteKyujo: false,
    target: "soft era — no collapse expected",
  },
  {
    name: "deep-crisis-2011",
    interest: 20,
    scandalScore: 70,
    eliteMarketability: 15,
    eliteKyujo: true,
    target: "2011-analog — reference tail ~48% demand",
  },
  {
    // The in-vivo fixed point: sustained scandal-70 crisis converges interest
    // toward ~44 analytically (target = 42 + 0.65*star + 0.25*quality +
    // 0.1*market - 0.15*scandal, crisis inputs ≈ 0/35/35/70). Measuring the
    // demand AT that convergence point tests whether the tail depth problem
    // is the demand model or the input-depth dynamics.
    name: "sustained-crisis-convergence",
    interest: 44,
    scandalScore: 70,
    eliteMarketability: 15,
    eliteKyujo: true,
    target: "analytic in-vivo floor — if ~48%, coefficients are fine and the gap is input depth",
  },
];

function doctorWorld(world: WorldState, scenario: Scenario): WorldState {
  const clone: WorldState = {
    ...world,
    heyas: new Map(world.heyas),
    rikishi: new Map(world.rikishi),
    competition: {
      ...world.competition,
      attendanceState: {
        ...(world.competition.attendanceState ?? {
          publicInterest: scenario.interest,
          trailingGateRevenue: [],
          consecutiveSelloutDays: 0,
          consecutiveFullHouseDays: 0,
          consecutiveSelloutBasho: 0,
        }),
        publicInterest: scenario.interest,
      },
    },
  };
  for (const [id, heya] of clone.heyas) {
    clone.heyas.set(id, { ...heya, scandalScore: scenario.scandalScore });
  }
  for (const [id, r] of clone.rikishi) {
    if (r.rank !== "yokozuna" && r.rank !== "ozeki") continue;
    clone.rikishi.set(id, {
      ...r,
      ...(scenario.eliteMarketability !== undefined
        ? { marketability: scenario.eliteMarketability }
        : {}),
      ...(scenario.eliteKyujo ? { isKyujo: true } : {}),
    });
  }
  return clone;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

console.log(`crisis-tail harness — ${SCENARIOS.length} scenarios x ${SEEDS} seeds`);

for (const scenario of SCENARIOS) {
  const sellThroughs: number[] = [];
  const occupancies: number[] = [];
  const baseDemands: number[] = [];
  for (let s = 0; s < SEEDS; s++) {
    const seed = `crisis-${scenario.name}-${s}`;
    const genesis = generateInitialWorld(seed);
    const world = doctorWorld({ ...genesis, playerHeyaId: undefined }, scenario);
    const result = simulateEntireBasho(world, "hatsu", seed);
    const basho = (result.finalWorld.competition as { basho?: { attendance?: { days?: unknown[] } } })
      ?.basho;
    const days =
      (basho?.attendance?.days as
        | { paidSellThroughPct: number; occupancyPct: number; demandPct: number }[]
        | undefined) ?? [];
    for (const day of days) {
      sellThroughs.push(day.paidSellThroughPct);
      occupancies.push(day.occupancyPct);
    }
    const baseDemand = (basho?.attendance as { baseDemandPct?: number } | undefined)?.baseDemandPct;
    if (baseDemand !== undefined) baseDemands.push(baseDemand);
  }
  sellThroughs.sort((a, b) => a - b);
  occupancies.sort((a, b) => a - b);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  console.log(
    `\n[${scenario.name}] (${scenario.target})` +
      `\n  baseDemandPct mean ${mean(baseDemands).toFixed(1)}` +
      `\n  sell-through: mean ${mean(sellThroughs).toFixed(1)}%  p10 ${percentile(sellThroughs, 10).toFixed(1)}  p50 ${percentile(sellThroughs, 50).toFixed(1)}  p90 ${percentile(sellThroughs, 90).toFixed(1)}` +
      `\n  occupancy:    mean ${mean(occupancies).toFixed(1)}%  p10 ${percentile(occupancies, 10).toFixed(1)}  p50 ${percentile(occupancies, 50).toFixed(1)}  p90 ${percentile(occupancies, 90).toFixed(1)}` +
      `\n  days measured: ${sellThroughs.length}`
  );
}
