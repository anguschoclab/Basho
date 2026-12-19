/**
 * probe-demographic-funnel.ts — measure the demographic replacement loop:
 * does intake keep pace with retirement, and how is the roster distribution
 * across heyas evolving?
 *
 * Context: the 10-year diagnostic shows active rikishi declining ~691→595
 * (~10/year net loss) and succession_no_heir as the dominant heya-closure
 * cause. Closures are downstream of roster thinness. The replacement loop is
 * designed to self-stabilize (computeReplacementGap → allocateVacancies),
 * so a persistent decline means either the candidate SUPPLY can't fill the
 * vacancies, or signings don't convert, or the population target itself
 * ratchets down with closures.
 *
 * Measured per year:
 *  1. Active population, population target, replacement gap
 *  2. Retirements (historical-map delta) and intake (new-rookie count)
 *  3. Roster distribution: how many heyas below half their roster target
 *     (the succession-collapse zone)
 *  4. Rookie intake distribution — which heyas absorb the newcomers
 *
 * Run: bun scripts/measure/probe-demographic-funnel.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { computePopulationTarget, computeReplacementGap, getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";

async function main() {
  const years = Number(process.argv[2] ?? 5);
  const seed = process.argv[3] ?? "probe-demo";
  let world = await setupSimWorld(seed);

  console.log(`\n═══ DEMOGRAPHIC FUNNEL (${years} years, seed ${seed}) ═══`);
  console.log(`year  active  target  gap  retired/yr  intake/yr  heyas<thin  meanRoster  bigRoster(25+)`);

  let prevHistorical = world.historicalRikishi?.size ?? 0;
  let prevHeyaIds = new Set(world.heyas.keys());
  let closuresCum = 0;
  let foundingsCum = 0;

  for (let y = 0; y < years; y++) {
    const before = world.activeRikishiIds.size;
    const beforeIds = new Set(world.activeRikishiIds);

    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    const active = world.activeRikishiIds.size;
    const target = computePopulationTarget(world);
    const gap = computeReplacementGap(world);
    const histNow = world.historicalRikishi?.size ?? 0;
    const retired = histNow - prevHistorical;
    prevHistorical = histNow;

    // Intake = active ids that were not active at year start and not in the initial roster
    let intake = 0;
    for (const rid of world.activeRikishiIds) {
      if (!beforeIds.has(rid)) intake++;
    }

    let thin = 0;
    let totalRoster = 0;
    let big = 0;
    for (const [, heya] of world.heyas) {
      const size = new Set(heya.rikishiIds ?? []).size;
      totalRoster += size;
      const t = getHeyaRosterTarget(heya);
      if (size <= t / 2) thin++;
      if (size >= 25) big++;
    }

    const nowHeyaIds = new Set(world.heyas.keys());
    let closedNow = 0;
    for (const id of prevHeyaIds) if (!nowHeyaIds.has(id)) closedNow++;
    let foundedNow = 0;
    for (const id of nowHeyaIds) if (!prevHeyaIds.has(id)) foundedNow++;
    prevHeyaIds = nowHeyaIds;
    closuresCum += closedNow;
    foundingsCum += foundedNow;

    const mean = (totalRoster / Math.max(world.heyas.size, 1)).toFixed(1);
    console.log(
      `${world.year}  ${String(active).padEnd(8)}${String(target).padEnd(8)}${String(gap).padEnd(5)}${String(retired).padEnd(12)}${String(intake).padEnd(11)}${String(thin).padEnd(10)}${mean.padEnd(11)}${big}  (heyas=${world.heyas.size} closed+${closuresCum} founded+${foundingsCum}, prevActive=${before})`
    );
  }

  // Per-heya roster distribution at end
  const sizes: number[] = [];
  for (const [, heya] of world.heyas) sizes.push(new Set(heya.rikishiIds ?? []).size);
  sizes.sort((a, b) => a - b);
  console.log(`\nroster size distribution: min=${sizes[0]} p25=${sizes[Math.floor(sizes.length * 0.25)]} med=${sizes[Math.floor(sizes.length / 2)]} p75=${sizes[Math.floor(sizes.length * 0.75)]} max=${sizes[sizes.length - 1]}`);
}

await main();
