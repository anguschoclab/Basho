/**
 * probe-insolvency.ts — measure income/expense structure driving year-1 heya insolvency.
 * Runs the autosim for two years, then dumps the FinanceCalculator breakdown
 * for every heya, sorted by funds, with league aggregates.
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import type { WorldState } from "@/engine/types/world";

const SEED = "sim-25yr-diagnostic-v2";

function sekitoriCount(world: WorldState, rikishiIds: string[]): number {
  let n = 0;
  for (const id of rikishiIds) {
    const r = world.rikishi.get(id);
    if (r && (r.division === "makuuchi" || r.division === "juryo")) n++;
  }
  return n;
}

async function main() {
  const world = generateInitialWorld(SEED);
  console.log("=== worldgen funds ===");
  const start = [...world.heyas.values()].map((h) => h.funds);
  console.log(
    `start avg=${Math.round(start.reduce((a, b) => a + b, 0) / start.length) / 1e6}M min=${Math.min(...start) / 1e6}M`
  );

  // simulate two years (the year-2 squeeze window)
  const simmed = runAutoSim(world, {
    duration: { type: "years", count: 2 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  const w = simmed.finalWorld;
  console.log("\n=== after 2 years ===");

  const rows: string[] = [];
  let insolventCount = 0;
  const leagueIncome = {
    koenkai: 0,
    jsaSubsidy: 0,
    sponsorTier: 0,
    jsaGrant: 0,
    gateDistribution: 0,
    oyakataSalary: 0,
  };
  const leagueOut = {
    facilityUpkeep: 0,
    staffUpkeep: 0,
    fixedOverhead: 0,
    recruitment: 0,
    infrastructureUpkeep: 0,
  };

  const heyas = [...w.heyas.values()].sort((a, b) => a.funds - b.funds);
  for (const h of heyas) {
    const fin = calculateHeyaWeeklyFinances(h, w);
    const sek = sekitoriCount(w, h.rikishiIds ?? []);
    const roster = (h.rikishiIds ?? []).length;
    const net = fin.revenue - fin.expenses;
    if (h.funds < 0) insolventCount++;
    for (const k of Object.keys(leagueIncome) as (keyof typeof leagueIncome)[])
      leagueIncome[k] += fin.income[k] ?? 0;
    for (const k of Object.keys(leagueOut) as (keyof typeof leagueOut)[])
      leagueOut[k] += fin.outgoings[k] ?? 0;
    rows.push(
      `${h.funds < 0 ? "INSOLVENT" : "         "} ${h.name.padEnd(16)} ${String(roster).padStart(2)}r/${sek}sek funds=${(h.funds / 1e6).toFixed(1)}M net=${Math.round(net / 1000)}k/wk | inc: koenkai=${Math.round(fin.income.koenkai / 1000)} subsid=${Math.round(fin.income.jsaSubsidy / 1000)} spons=${Math.round(fin.income.sponsorTier / 1000)} grant=${Math.round(fin.income.jsaGrant / 1000)} gate=${Math.round(fin.income.gateDistribution / 1000)} oyak=${Math.round(fin.income.oyakataSalary / 1000)} | out: facil=${Math.round(fin.outgoings.facilityUpkeep / 1000)} staff=${Math.round(fin.outgoings.staffUpkeep / 1000)} ovh=${Math.round(fin.outgoings.fixedOverhead / 1000)} infra=${Math.round((fin.outgoings.infrastructureUpkeep ?? 0) / 1000)}`
    );
  }
  console.log(rows.slice(0, 20).join("\n"));
  console.log(`\ninsolvent: ${insolventCount}/${heyas.length}`);
  console.log("\n=== league weekly aggregates (¥k) ===");
  console.log(
    "income:",
    Object.entries(leagueIncome)
      .map(([k, v]) => `${k}=${Math.round(v / 1000)}`)
      .join(" ")
  );
  console.log(
    "outgoings:",
    Object.entries(leagueOut)
      .map(([k, v]) => `${k}=${Math.round(v / 1000)}`)
      .join(" ")
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
