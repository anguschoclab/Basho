/**
 * probe-boundary-growth.ts — measure whether year/month-boundary tick cost
 * GROWS over a multi-year horizon.
 *
 * The documented residual: boundary days fold monthly/yearly work (JSA
 * salaries, aging, records, Hall of Fame, era drift) into a weekly tick, and
 * some of that work scales with accumulated history (event log length,
 * retired-rikishi population, records tables). A single-year probe cannot
 * distinguish a constant boundary premium from compounding growth — this
 * probe runs three years and reports per-year boundary vs non-boundary
 * per-day cost.
 *
 * Methodology: advance day-by-day with advanceDaysFast(world, 1) so each
 * day's cost is individually attributable. Days are classified boundary when
 * transientContext.boundaries flagged a month/year boundary fold-in. We time
 * with performance.now() and aggregate mean/max per class per year.
 *
 * Run: bun scripts/measure/probe-boundary-growth.ts [years]
 */
import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFast } from "@/engine/tick/tickDaily";

interface DaySample {
  year: number;
  ms: number;
  boundary: boolean;
}

async function main() {
  const yearsTarget = Number(process.argv[2] ?? 3);
  const seed = "probe-boundary-growth-v1";
  let world = await setupSimWorld(seed);

  const samples: DaySample[] = [];
  // 3 years ≈ 1095 days. advanceDaysFast chunks are capped at 365, so we
  // advance one day at a time — slow but precisely attributable.
  const totalDays = yearsTarget * 365;
  for (let d = 0; d < totalDays; d++) {
    const t0 = performance.now();
    world = advanceDaysFast(world, 1, { autonomous: true });
    const ms = performance.now() - t0;
    const b = world.transientContext?.boundaries;
    samples.push({
      year: world.year,
      ms,
      boundary: !!(b?.monthBoundary || b?.yearBoundary),
    });
    if ((d + 1) % 365 === 0) {
      console.log(`… year ${world.year} complete (day ${world.dayIndexGlobal})`);
    }
  }

  console.log("\nyear | class        | n    | mean ms | max ms | p95 ms");
  console.log("-----+--------------+------+---------+--------+-------");
  const years = [...new Set(samples.map((s) => s.year))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const y of years) {
    for (const cls of [false, true]) {
      const rows = samples.filter((s) => s.year === y && s.boundary === cls).map((s) => s.ms);
      if (rows.length === 0) continue;
      rows.sort((a, b) => a - b);
      const mean = rows.reduce((a, v) => a + v, 0) / rows.length;
      const p95 = rows[Math.floor(rows.length * 0.95)];
      console.log(
        `${y} | ${cls ? "boundary    " : "non-boundary"} | ${String(rows.length).padEnd(4)} | ${mean.toFixed(2).padEnd(7)} | ${rows[rows.length - 1].toFixed(2).padEnd(6)} | ${p95.toFixed(2)}`
      );
    }
  }

  // Growth verdict: compare boundary-day mean in the final year vs the first.
  const first = years[0];
  const last = years[years.length - 1];
  const meanBoundary = (y: number) => {
    const rows = samples.filter((s) => s.year === y && s.boundary).map((s) => s.ms);
    return rows.length ? rows.reduce((a, v) => a + v, 0) / rows.length : 0;
  };
  const growth = meanBoundary(last) / Math.max(meanBoundary(first), 0.001);
  console.log(
    `\nboundary-day mean growth year${first}→year${last}: ${growth.toFixed(2)}x ` +
      `(${meanBoundary(first).toFixed(2)}ms → ${meanBoundary(last).toFixed(2)}ms)`
  );
  console.log(
    growth < 1.5
      ? "VERDICT: boundary cost is flat — the premium is a constant amortized fold-in, not compounding growth."
      : "VERDICT: boundary cost GROWS with history — investigate scaling in yearly/monthly boundary phases."
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
