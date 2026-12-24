/**
 * probe-attrition-seeds.ts
 * ========================
 * Multi-seed replication of the attritionThroughput slow-test measurement.
 * The test is single-seed deterministic; post-D23-lever it measured 6.8%
 * (band floor 7%) vs 8.0% pre-lever on the same seed. Single-seed deltas in
 * this engine are vulnerable to rng-stream divergence noise (the incident
 * machine consumed hundreds of seeded draws per week pre-fix; removing that
 * consumption shifts every downstream Bernoulli stream), so the honest
 * discriminator is cross-seed variance: if seeds spread wider than the
 * delta, the marginal crossing is noise-class, not mechanism.
 *
 * Usage: bun scripts/measure/probe-attrition-seeds.ts <seed> [years=3]
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { BardEngine } from "@/engine/bard/BardEngine";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import type { WorldState } from "@/engine/types/world";

const seed = process.argv[2] ?? "attrition-throughput-seed";
const YEARS = Number(process.argv[3] ?? 3);

function countHistorical(w: WorldState): number {
  return w.historicalRikishi?.size ?? 0;
}

async function main() {
  await BardEngine.loadDomains();
  let w = generateInitialWorld(seed);
  const startHistorical = countHistorical(w);
  const snaps: { year: number; active: number; historicalCount: number }[] = [];
  for (let y = 0; y < YEARS; y++) {
    w = advanceDaysFaithful(w, 365);
    snaps.push({
      year: w.year,
      active: w.activeRikishiIds.size,
      historicalCount: countHistorical(w) - startHistorical,
    });
  }
  const retirementsWindow = snaps[YEARS - 1].historicalCount - snaps[0].historicalCount;
  const windowYears = YEARS - 1;
  const meanActive = snaps.slice(1).reduce((s, y) => s + y.active, 0) / windowYears;
  const annualRate = retirementsWindow / windowYears / meanActive;
  console.log(
    `SEED ${seed}: ${retirementsWindow} retirements over ${windowYears}y, ` +
      `mean active ${meanActive.toFixed(0)}, annual rate ${(annualRate * 100).toFixed(2)}%`
  );
  for (const s of snaps) {
    console.log(`  y${s.year}: active=${s.active} cumulativeRetirements=${s.historicalCount}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
