/**
 * probe-heya-economy.ts — decompose actual heya income/expense flows in the
 * live sim, validating the structural analysis in
 * docs/audit/heya-economy-structural-analysis.md.
 *
 * The static analysis shows every rikishi below komusubi is a structural cost
 * center on the subsidy-vs-overhead channel, and that koenkai band is the
 * decisive income variable. This probe measures what ACTUALLY flows through
 * heyas in a multi-year autonomous sim: it samples calculateHeyaWeeklyFinances
 * (the canonical breakdown source — read-only, same inputs the tick uses) plus
 * the daily-food channel, then aggregates income/expense lines grouped by
 * koenkai band and sekitori-count bucket.
 *
 * Questions answered:
 *  1. Which income lines dominate in practice — is the koenkai spread as
 *     decisive as the static analysis suggests?
 *  2. Are low-sekitori heyas structurally negative before or after the
 *     recruitment clamp?
 *  3. Does the sekitori-overhead drag show up in measured net flows?
 *  4. How large is the daily-food channel relative to the weekly burn?
 *
 * Run: bun scripts/measure/probe-heya-economy.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { DIET_COSTS, SEKITORI_OVERHEAD_MONTHLY, NON_SEKITORI_OVERHEAD_MONTHLY } from "@/constants/engine/economic";
import { DIET_COST_STANDARD } from "@/constants/engine/economyExtended";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

interface HeyaSample {
  heyaId: string;
  year: number;
  band: string;
  sekitori: number;
  rosterSize: number;
  funds: number;
  income: Record<string, number>;
  outgoings: Record<string, number>;
  revenue: number;
  expenses: number;
  foodWeekly: number;
  sekOverheadWeekly: number;
  fundsDelta: number | null;
}

function sekitoriCount(world: WorldState, heya: Heya): number {
  let n = 0;
  for (const rid of new Set(heya.rikishiIds ?? [])) {
    const r = world.rikishi.get(rid);
    if (r && RANK_HIERARCHY[r.rank]?.isSekitori) n++;
  }
  return n;
}

function weeklyFoodCost(world: WorldState, heya: Heya): number {
  let daily = 0;
  for (const rid of new Set(heya.rikishiIds ?? [])) {
    const diet = world.rikishi.get(rid)?.diet ?? "maintenance";
    daily += DIET_COSTS[diet] ?? DIET_COST_STANDARD;
  }
  return daily * 7;
}

function weeklyRankOverhead(world: WorldState, heya: Heya): number {
  let monthly = 0;
  for (const rid of new Set(heya.rikishiIds ?? [])) {
    const r = world.rikishi.get(rid);
    if (!r) continue;
    const info = RANK_HIERARCHY[r.rank];
    monthly += info?.isSekitori
      ? SEKITORI_OVERHEAD_MONTHLY[r.rank as keyof typeof SEKITORI_OVERHEAD_MONTHLY] ?? 0
      : NON_SEKITORI_OVERHEAD_MONTHLY;
  }
  return monthly / 4;
}

function sekBucket(n: number): string {
  if (n === 0) return "0-sekitori";
  if (n <= 2) return "1-2-sekitori";
  if (n <= 4) return "3-4-sekitori";
  return "5+-sekitori";
}

async function main() {
  const years = Number(process.argv[2] ?? 2);
  const seed = process.argv[3] ?? "probe-heya-economy-v1";
  let world = await setupSimWorld(seed);

  const samples: HeyaSample[] = [];
  const prevFunds = new Map<string, number>();
  const weeks = years * 52;
  for (let w = 0; w < weeks; w++) {
    // Canonical per-day advance — advanceDaysFast skips daily micro-phases
    // (food, sponsor accrual) outside active basho, which inflates heya
    // wealth and invalidates the funds trajectory (V-probe artifact, fixed).
    for (let d = 0; d < 7; d++) {
      world = advanceOneDay({
        ...world,
        runtime: { ...world.runtime, autonomousSim: true },
      });
    }
    for (const [heyaId, heya] of world.heyas) {
      const fin = calculateHeyaWeeklyFinances(heya, world);
      const prev = prevFunds.get(heyaId);
      samples.push({
        heyaId,
        year: world.year,
        band: heya.koenkaiBand ?? "none",
        sekitori: sekitoriCount(world, heya),
        rosterSize: new Set(heya.rikishiIds ?? []).size,
        funds: heya.funds,
        income: { ...fin.income },
        outgoings: { ...fin.outgoings },
        revenue: fin.revenue,
        expenses: fin.expenses,
        foodWeekly: weeklyFoodCost(world, heya),
        sekOverheadWeekly: weeklyRankOverhead(world, heya),
        fundsDelta: prev !== undefined ? heya.funds - prev : null,
      });
      prevFunds.set(heyaId, heya.funds);
    }
    if ((w + 1) % 52 === 0) console.error(`… year ${world.year} sampled`);
  }

  const INCOME_LINES = ["koenkai", "jsaSubsidy", "sponsorTier", "jsaGrant", "gateDistribution", "oyakataSalary"];
  const EXPENSE_LINES = ["facilityUpkeep", "staffUpkeep", "fixedOverhead", "recruitment", "infrastructureUpkeep"];

  function report(title: string, keyFn: (s: HeyaSample) => string, keyOrder: string[]) {
    console.log(`\n═══ ${title} ═══`);
    const groups = new Map<string, HeyaSample[]>();
    for (const s of samples) {
      const k = keyFn(s);
      let arr = groups.get(k);
      if (!arr) {
        arr = [];
        groups.set(k, arr);
      }
      arr.push(s);
    }
    for (const k of keyOrder) {
      const rows = groups.get(k);
      if (!rows?.length) continue;
      const avg = (f: (s: HeyaSample) => number) => rows.reduce((a, s) => a + f(s), 0) / rows.length;
      const negShare = rows.filter((s) => s.revenue - s.expenses - s.foodWeekly < 0).length / rows.length;
      console.log(`\n── ${k} (n=${rows.length} heya-weeks, share of time net-negative incl. food: ${(negShare * 100).toFixed(0)}%)`);
      console.log(`   roster avg ${avg((s) => s.rosterSize).toFixed(1)}, funds avg ¥${(avg((s) => s.funds) / 1e6).toFixed(1)}M`);
      console.log(`   revenue ¥${avg((s) => s.revenue).toFixed(0)}/wk, burn ¥${avg((s) => s.expenses).toFixed(0)}/wk, food ¥${avg((s) => s.foodWeekly).toFixed(0)}/wk`);
      console.log(`   NET incl food: ¥${(avg((s) => s.revenue) - avg((s) => s.expenses) - avg((s) => s.foodWeekly)).toFixed(0)}/wk`);
      console.log(`   rank-overhead channel ¥${avg((s) => s.sekOverheadWeekly).toFixed(0)}/wk`);
      const withDelta = rows.filter((s) => s.fundsDelta !== null);
      if (withDelta.length) {
        const avgDelta = withDelta.reduce((a, s) => a + (s.fundsDelta ?? 0), 0) / withDelta.length;
        const explained = avg((s) => s.revenue) - avg((s) => s.expenses) - avg((s) => s.foodWeekly) - avg((s) => s.sekOverheadWeekly);
        console.log(`   ACTUAL funds delta ¥${avgDelta.toFixed(0)}/wk vs explained channels ¥${explained.toFixed(0)}/wk — unexplained residual ¥${(avgDelta - explained).toFixed(0)}/wk (loans, investment, one-offs)`);
      }
      const inc = INCOME_LINES.map((l) => `${l} ¥${avg((s) => s.income[l] ?? 0).toFixed(0)}`).join(" | ");
      const exp = EXPENSE_LINES.map((l) => `${l} ¥${avg((s) => s.outgoings[l] ?? 0).toFixed(0)}`).join(" | ");
      console.log(`   income:  ${inc}`);
      console.log(`   expense: ${exp}`);
    }
  }

  // per-year trajectory — is the starvation late-era?
  console.log("\n═══ PER-YEAR TRAJECTORY (all heyas) ═══");
  const byYear = new Map<number, HeyaSample[]>();
  for (const s of samples) {
    let yearRows = byYear.get(s.year);
    if (!yearRows) {
      yearRows = [];
      byYear.set(s.year, yearRows);
    }
    yearRows.push(s);
  }
  for (const [y, rows] of [...byYear.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const avg = (f: (s: HeyaSample) => number) => rows.reduce((a, s) => a + f(s), 0) / rows.length;
    const withDelta = rows.filter((s) => s.fundsDelta !== null);
    const avgDelta = withDelta.length ? withDelta.reduce((a, s) => a + (s.fundsDelta ?? 0), 0) / withDelta.length : 0;
    const negShare = rows.filter((s) => s.revenue - s.expenses - s.foodWeekly - s.sekOverheadWeekly < 0).length / rows.length;
    console.log(`${y}: funds avg ¥${(avg((s) => s.funds) / 1e6).toFixed(1)}M | delta ¥${avgDelta.toFixed(0)}/wk | operating-net (incl food+rankOh) ¥${(avg((s) => s.revenue) - avg((s) => s.expenses) - avg((s) => s.foodWeekly) - avg((s) => s.sekOverheadWeekly)).toFixed(0)}/wk | net-neg share ${(negShare * 100).toFixed(0)}%`);
  }

  report("BY KOENKAI BAND", (s) => s.band, ["powerful", "strong", "moderate", "weak", "none"]);
  report("BY SEKITORI COUNT", (s) => sekBucket(s.sekitori), ["5+-sekitori", "3-4-sekitori", "1-2-sekitori", "0-sekitori"]);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
