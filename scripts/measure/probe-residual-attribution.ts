/**
 * probe-residual-attribution.ts — attribute the unexplained residual channel
 * in heya cash flows, the gating measurement prescribed by
 * docs/audit/heya-economy-structural-analysis.md before lever design.
 *
 * Context: the weekly-breakdown probe shows operating income is positive
 * nearly everywhere, yet the canonical diagnostic reproduces escalating then
 * chronic insolvency. Actual funds deltas diverge from explained operating
 * channels by roughly -0.9M/week average — money leaves through channels
 * OUTSIDE the weekly FinanceCalculator model + food + rank overhead. This
 * probe measures WHAT those channels are by correlating weekly residuals
 * with observable state changes per heya:
 *
 *   - facility level purchases (investment spend, cost from multiplier table)
 *   - loan balance movements (new loans = cash in; repayment = cash out)
 *   - infrastructure commissioning (new keys in heya.infrastructure)
 *   - youth academy presence/investment changes
 *   - remainder = truly unexplained (fines, jungyo, staff signing, mergers…)
 *
 * Questions answered:
 *  1. What fraction of the negative residual does each channel account for?
 *  2. For heyas that actually reach insolvency (funds < 0), what does the
 *     lifetime attribution look like — investment ratchet, loan spiral, or
 *     something else entirely?
 *  3. Does the residual for quiet weeks (no observable state change) vanish —
 *     i.e. is the accounting model otherwise complete?
 *
 * Run: bun scripts/measure/probe-residual-attribution.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import {
  DIET_COSTS,
  SEKITORI_OVERHEAD_MONTHLY,
  NON_SEKITORI_OVERHEAD_MONTHLY,
} from "@/constants/engine/economic";
import { DIET_COST_STANDARD } from "@/constants/engine/economyExtended";
import { FACILITY_UPGRADE_BASE_COST, FACILITY_UPGRADE_COST_MULTIPLIERS } from "@/constants/engine/facilities";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

interface WeekObs {
  heyaId: string;
  year: number;
  week: number;
  funds: number;
  fundsDelta: number | null;
  explained: number;
  residual: number | null;
  facLevelsBought: number;
  facSpendEst: number;
  loanBalDelta: number;
  loanCount: number;
  infraCount: number;
  infraKeysNew: number;
  academyPresent: boolean;
  rosterSize: number;
  sekitori: number;
}

function facLevelCost(level: number): number {
  let cost = FACILITY_UPGRADE_BASE_COST;
  if (level >= FACILITY_UPGRADE_COST_MULTIPLIERS.LEVEL_40)
    cost = FACILITY_UPGRADE_BASE_COST * FACILITY_UPGRADE_COST_MULTIPLIERS.MULTIPLIER_40;
  if (level >= FACILITY_UPGRADE_COST_MULTIPLIERS.LEVEL_60)
    cost = FACILITY_UPGRADE_BASE_COST * FACILITY_UPGRADE_COST_MULTIPLIERS.MULTIPLIER_60;
  if (level >= FACILITY_UPGRADE_COST_MULTIPLIERS.LEVEL_80)
    cost = FACILITY_UPGRADE_BASE_COST * FACILITY_UPGRADE_COST_MULTIPLIERS.MULTIPLIER_80;
  return cost;
}

function facSum(heya: Heya): number {
  const f = heya.facilities ?? ({} as Record<string, number>);
  return (f.training ?? 0) + (f.recovery ?? 0) + (f.nutrition ?? 0);
}

function facSpendForLevels(heya: Heya, prevSum: number): number {
  // Estimate what the observed level increase cost using per-level pricing.
  // Approximation: attribute the delta against current average level pricing.
  const curSum = facSum(heya);
  const delta = curSum - prevSum;
  if (delta <= 0) return 0;
  const avgLevel = curSum / 3;
  return delta * facLevelCost(Math.floor(avgLevel));
}

function loanBalanceSum(heya: Heya): number {
  return (heya.activeLoans ?? []).reduce((s, l) => s + (l.remainingBalance ?? 0), 0);
}

function infraCountOf(heya: Heya): number {
  return Object.keys(heya.infrastructure ?? {}).length;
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

function sekitoriCount(world: WorldState, heya: Heya): number {
  let n = 0;
  for (const rid of new Set(heya.rikishiIds ?? [])) {
    const r = world.rikishi.get(rid);
    if (r && RANK_HIERARCHY[r.rank]?.isSekitori) n++;
  }
  return n;
}

async function main() {
  const years = Number(process.argv[2] ?? 6);
  const seed = process.argv[3] ?? "probe-residual-v1";
  let world = await setupSimWorld(seed);

  const obs: WeekObs[] = [];
  const prev = new Map<
    string,
    { funds: number; facSum: number; loanBal: number; infraCount: number }
  >();

  const weeks = years * 52;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      world = advanceOneDay({
        ...world,
        runtime: { ...world.runtime, autonomousSim: true },
      });
    }
    for (const [heyaId, heya] of world.heyas) {
      const fin = calculateHeyaWeeklyFinances(heya, world);
      const explained =
        fin.revenue - fin.expenses - weeklyFoodCost(world, heya) - weeklyRankOverhead(world, heya);
      const p = prev.get(heyaId);
      const curFac = facSum(heya);
      const curLoan = loanBalanceSum(heya);
      const curInfra = infraCountOf(heya);
      const fundsDelta = p !== undefined ? heya.funds - p.funds : null;
      obs.push({
        heyaId,
        year: world.year,
        week: w,
        funds: heya.funds,
        fundsDelta,
        explained,
        residual: fundsDelta !== null ? fundsDelta - explained : null,
        facLevelsBought: p !== undefined ? Math.max(0, curFac - p.facSum) : 0,
        facSpendEst: p !== undefined ? facSpendForLevels(heya, p.facSum) : 0,
        loanBalDelta: p !== undefined ? curLoan - p.loanBal : 0,
        loanCount: (heya.activeLoans ?? []).length,
        infraCount: curInfra,
        infraKeysNew: p !== undefined ? Math.max(0, curInfra - p.infraCount) : 0,
        academyPresent: !!heya.youthAcademy,
        rosterSize: new Set(heya.rikishiIds ?? []).size,
        sekitori: sekitoriCount(world, heya),
      });
      prev.set(heyaId, { funds: heya.funds, facSum: curFac, loanBal: curLoan, infraCount: curInfra });
    }
  }

  const fmt = (n: number) => `¥${Math.round(n).toLocaleString()}`;

  console.log(`\n═══ RESIDUAL ATTRIBUTION (${years} years, seed ${seed}) ═══`);

  const withResid = obs.filter((o) => o.residual !== null);
  const totalResid = withResid.reduce((s, o) => s + (o.residual ?? 0), 0);
  console.log(
    `\npopulation: ${withResid.length} heya-weeks, total residual ${fmt(totalResid)} (mean ${fmt(totalResid / withResid.length)}/wk)`
  );

  // Channel split: mutually exclusive-ish tagging. A week can have several.
  const facWeeks = withResid.filter((o) => o.facLevelsBought > 0);
  const loanDownWeeks = withResid.filter((o) => o.loanBalDelta < -1000);
  const loanUpWeeks = withResid.filter((o) => o.loanBalDelta > 1000);
  const infraWeeks = withResid.filter((o) => o.infraKeysNew > 0);
  const quietWeeks = withResid.filter(
    (o) => o.facLevelsBought === 0 && Math.abs(o.loanBalDelta) <= 1000 && o.infraKeysNew === 0
  );

  const rep = (label: string, rows: WeekObs[]) => {
    if (rows.length === 0) {
      console.log(`  ${label}: no weeks observed`);
      return;
    }
    const resid = rows.reduce((s, o) => s + (o.residual ?? 0), 0);
    const delta = rows.reduce((s, o) => s + (o.fundsDelta ?? 0), 0);
    console.log(
      `  ${label}: n=${rows.length} (${((rows.length / withResid.length) * 100).toFixed(0)}%) | residual total ${fmt(resid)} mean ${fmt(resid / rows.length)}/wk | actual funds delta mean ${fmt(delta / rows.length)}/wk`
    );
  };

  console.log("\n── residual by week type (weeks can overlap categories) ──");
  rep("facility-purchase weeks", facWeeks);
  rep("loan-repayment weeks (balance down)", loanDownWeeks);
  rep("loan-issuance weeks (balance up)", loanUpWeeks);
  rep("infrastructure-commissioning weeks", infraWeeks);
  rep("quiet weeks (no observable investment/loan/infra)", quietWeeks);

  // Do facility purchases explain their weeks' residuals?
  if (facWeeks.length > 0) {
    const residSum = facWeeks.reduce((s, o) => s + (o.residual ?? 0), 0);
    const spendSum = facWeeks.reduce((s, o) => s + o.facSpendEst, 0);
    console.log(
      `\n  facility weeks: est. spend ${fmt(spendSum)} vs residual ${fmt(residSum)} — coverage ${((spendSum / Math.max(1, -residSum)) * 100).toFixed(0)}% of negative residual`
    );
  }

  // Insolvency stories: heyas that ever hit funds < 0
  const insolventIds = new Set<string>();
  for (const o of obs) if (o.funds < 0) insolventIds.add(o.heyaId);
  console.log(`\n── insolvent-heyas lifetime attribution (${insolventIds.size} heyas) ──`);
  for (const id of [...insolventIds].slice(0, 8)) {
    const rows = obs.filter((o) => o.heyaId === id && o.residual !== null);
    if (rows.length === 0) continue;
    const residSum = rows.reduce((s, o) => s + (o.residual ?? 0), 0);
    const facSpend = rows.reduce((s, o) => s + o.facSpendEst, 0);
    const loanRepayWeeks = rows.filter((o) => o.loanBalDelta < -1000).length;
    const loanIssueWeeks = rows.filter((o) => o.loanBalDelta > 1000).length;
    const facWeeksN = rows.filter((o) => o.facLevelsBought > 0).length;
    const infraNew = rows.reduce((s, o) => s + o.infraKeysNew, 0);
    const quiet = rows.filter(
      (o) => o.facLevelsBought === 0 && Math.abs(o.loanBalDelta) <= 1000 && o.infraKeysNew === 0
    );
    const quietResid = quiet.reduce((s, o) => s + (o.residual ?? 0), 0);
    const minFunds = Math.min(...rows.map((o) => o.funds));
    const maxRoster = Math.max(...rows.map((o) => o.rosterSize));
    const maxSek = Math.max(...rows.map((o) => o.sekitori));
    console.log(
      `  ${id}: minFunds ${fmt(minFunds)} roster≤${maxRoster} sek≤${maxSek} | residual ${fmt(residSum)} total`
    );
    console.log(
      `    fac-purchase weeks ${facWeeksN} spend~${fmt(facSpend)} | loan repay/issue weeks ${loanRepayWeeks}/${loanIssueWeeks} | infra commissioned ${infraNew} | quiet-week residual ${fmt(quietResid)}`
    );
  }

  // Solvent comparison cohort
  const solventRows = withResid.filter((o) => !insolventIds.has(o.heyaId));
  const insolventRows = withResid.filter((o) => insolventIds.has(o.heyaId));
  const meanResid = (rows: WeekObs[]) =>
    rows.length ? rows.reduce((s, o) => s + (o.residual ?? 0), 0) / rows.length : 0;
  const meanExplained = (rows: WeekObs[]) =>
    rows.length ? rows.reduce((s, o) => s + o.explained, 0) / rows.length : 0;
  console.log(`\n── solvent vs ever-insolvent cohort means ──`);
  console.log(
    `  solvent cohort (${solventRows.length}w): mean explained ${fmt(meanExplained(solventRows))}/wk, mean residual ${fmt(meanResid(solventRows))}/wk`
  );
  console.log(
    `  ever-insolvent cohort (${insolventRows.length}w): mean explained ${fmt(meanExplained(insolventRows))}/wk, mean residual ${fmt(meanResid(insolventRows))}/wk`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
