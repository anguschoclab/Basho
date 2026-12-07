/**
 * probe-sekitori-roi.ts — measure what a sekitori actually earns his heya in
 * the live sim, quantifying the "sekitori inversion" documented in
 * docs/audit/heya-economy-structural-analysis.md.
 *
 * Static arithmetic says the prestige→band→income coupling pays at most
 * ~¥68k/month per prestige point in smooth terms while sekitori overhead
 * costs ¥75k+/point for maegashira and ¥87.5k/point for juryo — meaning only
 * sanyaku-heavy elite rosters can profit from success. This probe measures
 * the ACTUAL coupling in situ:
 *
 *  1. Income decomposition (koenkai / sponsorTier / gate / subsidy) grouped
 *     by sekitori-count bucket — does income actually rise with sekitori?
 *  2. Prestige vs band tracking — does the band machinery keep up, or lag?
 *  3. Member counts per band in practice (the sponsor-tier income driver).
 *  4. Net weekly position per sekitori profile — which profiles are positive.
 *  5. Per-rank marginal table: median net weekly funds flow for heyas whose
 *     sekitori corps is dominated by each rank class.
 *
 * Run: bun scripts/measure/probe-sekitori-roi.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { runPostBashoInstitutionalSteps } from "@/engine/core/SimulationRunner";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

interface WeekSample {
  sekitori: number;
  sanyaku: number; // sekiwake+komusubi+yokozuna+ozeki
  juryoOnly: number;
  prestige: number;
  band: string;
  members: number;
  memberTierIncome: number; // weekly
  koenkaiIncome: number; // weekly
  gate: number;
  subsidy: number;
  revenue: number;
  expenses: number;
  sekOverhead: number; // weekly
}

const PRESTIGE_WEIGHTS: Record<string, number> = {
  yokozuna: 40,
  ozeki: 30,
  sekiwake: 20,
  komusubi: 15,
  maegashira: 8,
  juryo: 4,
};

function prestigeOf(world: WorldState, heya: Heya): { prestige: number; sekitori: number; sanyaku: number; juryoOnly: number } {
  let prestige = 0;
  let sekitori = 0;
  let sanyaku = 0;
  let juryoOnly = 0;
  for (const rid of new Set(heya.rikishiIds ?? [])) {
    const r = world.rikishi.get(rid);
    if (!r) continue;
    const w = PRESTIGE_WEIGHTS[r.rank] ?? 0;
    prestige += w;
    if (RANK_HIERARCHY[r.rank]?.isSekitori) {
      sekitori++;
      if (w >= 15) sanyaku++;
      else if (r.rank === "juryo") juryoOnly++;
    }
  }
  return { prestige: Math.min(prestige, 100), sekitori, sanyaku, juryoOnly };
}

async function main() {
  const years = Number(process.argv[2] ?? 3);
  const seed = process.argv[3] ?? "probe-sekitori-roi";
  let world = await setupSimWorld(seed);

  const samples: WeekSample[] = [];
  const bandByPrestige = new Map<string, number>(); // band -> count of weeks at prestige>=55 for lag check
  let bandMismatchWeeks = 0;
  let totalWeeks = 0;

  const weeks = years * 52;
  // Mirror the canonical basho-end sequence: pure advanceOneDay ticks never
  // invoke runPostBashoInstitutionalSteps (sponsor churn + koenkai band
  // adjustment) — in the live game the interactive endBasho action runs them
  // and AutoSim calls them explicitly. Without this the probe measures a
  // dead ladder regardless of whether the machinery works.
  let prevPhase: string = world.cyclePhase;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      world = advanceOneDay({
        ...world,
        runtime: { ...world.runtime, autonomousSim: true },
      });
      if (world.cyclePhase === "post_basho" && prevPhase === "active_basho") {
        world = runPostBashoInstitutionalSteps(world);
      }
      prevPhase = world.cyclePhase;
    }

    for (const [, heya] of world.heyas) {
      const fin = calculateHeyaWeeklyFinances(heya, world);
      const { prestige, sekitori, sanyaku, juryoOnly } = prestigeOf(world, heya);
      const koenkai = world.economy.sponsorPool?.koenkais?.get(heya.koenkaiId ?? "");
      const members = koenkai?.members.length ?? 0;
      const inc = fin.income as unknown as Record<string, number>;
      const out = fin.outgoings as unknown as Record<string, number>;

      const targetBand =
        prestige >= 80 ? "powerful" : prestige >= 55 ? "strong" : prestige >= 30 ? "moderate" : prestige >= 10 ? "weak" : "none";
      totalWeeks++;
      if ((heya.koenkaiBand ?? "none") !== targetBand) bandMismatchWeeks++;
      const key = `${heya.koenkaiBand ?? "none"}|${targetBand}`;
      bandByPrestige.set(key, (bandByPrestige.get(key) ?? 0) + 1);

      samples.push({
        sekitori,
        sanyaku,
        juryoOnly,
        prestige,
        band: heya.koenkaiBand ?? "none",
        members,
        memberTierIncome: inc.sponsorTier ?? 0,
        koenkaiIncome: inc.koenkai ?? 0,
        gate: inc.gateDistribution ?? 0,
        subsidy: inc.jsaSubsidy ?? 0,
        revenue: fin.revenue,
        expenses: fin.expenses,
        sekOverhead: out.rankOverhead ?? 0,
      });
    }
  }

  // ── aggregation ──
  console.log(`\n═══ SEKITORI ROI (${years} years, seed ${seed}) ═══`);
  console.log(`${samples.length} heya-weeks | band≠prestige-target weeks: ${bandMismatchWeeks}/${totalWeeks} (${((100 * bandMismatchWeeks) / Math.max(totalWeeks, 1)).toFixed(0)}% lag/mismatch)`);

  const buckets = new Map<string, WeekSample[]>();
  for (const s of samples) {
    const key = `${s.sekitori}sek`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(s);
    else buckets.set(key, [s]);
  }

  console.log(`\n── income decomposition by sekitori count (weekly means, ¥) ──`);
  console.log(`bucket      n     koenkai   memberTier   gate    subsidy  revenue  expenses    net    sekOh    members`);
  const sortedEntries = [...buckets.entries()].sort(([a], [b]) => parseInt(a) - parseInt(b));
  for (const [key, rows] of sortedEntries) {
    const m = (fn: (s: WeekSample) => number) => Math.round(rows.reduce((a, s) => a + fn(s), 0) / rows.length);
    const members = (rows.reduce((a, s) => a + s.members, 0) / rows.length).toFixed(1);
    console.log(
      `${key.padEnd(8)} ${String(rows.length).padEnd(6)}${String(m((s) => s.koenkaiIncome)).padEnd(10)}${String(m((s) => s.memberTierIncome)).padEnd(13)}${String(m((s) => s.gate)).padEnd(9)}${String(m((s) => s.subsidy)).padEnd(9)}${String(m((s) => s.revenue)).padEnd(9)}${String(m((s) => s.expenses)).padEnd(10)}${String(m((s) => s.revenue - s.expenses)).padEnd(9)}${String(m((s) => s.sekOverhead)).padEnd(9)}${members}`
    );
  }

  // ── sanyaku vs journeyman composition at fixed sekitori counts ──
  console.log(`\n── composition effect: 4-6 sekitori heyas split by sanyaku share ──`);
  const mid = samples.filter((s) => s.sekitori >= 4 && s.sekitori <= 6);
  const elite = mid.filter((s) => s.sanyaku >= 2);
  const journeymen = mid.filter((s) => s.sanyaku === 0);
  const report = (label: string, rows: WeekSample[]) => {
    if (!rows.length) return console.log(`${label}: no samples`);
    const m = (fn: (s: WeekSample) => number) => Math.round(rows.reduce((a, s) => a + fn(s), 0) / rows.length);
    console.log(
      `${label} (n=${rows.length}): revenue ${m((s) => s.revenue)}/wk, expenses ${m((s) => s.expenses)}/wk, net ${m((s) => s.revenue - s.expenses)}/wk | koenkai ${m((s) => s.koenkaiIncome)} memberTier ${m((s) => s.memberTierIncome)} | mean prestige ${m((s) => s.prestige)} members ${(rows.reduce((a, s) => a + s.members, 0) / rows.length).toFixed(1)}`
    );
  };
  report("elite (2+ sanyaku)   ", elite);
  report("journeymen (0 sanyaku)", journeymen);

  // ── band distribution vs prestige ──
  console.log(`\n── actual-band vs prestige-target cross-tab (top cells) ──`);
  const cells = [...bandByPrestige.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  for (const [key, count] of cells) {
    console.log(`  actual|target ${key}: ${count} weeks (${((100 * count) / totalWeeks).toFixed(1)}%)`);
  }

  // ── zero-sekitori baseline for reference ──
  const zero = buckets.get("0sek") ?? [];
  if (zero.length) {
    const m = (fn: (s: WeekSample) => number) => Math.round(zero.reduce((a, s) => a + fn(s), 0) / zero.length);
    console.log(`\nbaseline 0-sekitori heya: revenue ${m((s) => s.revenue)}/wk expenses ${m((s) => s.expenses)}/wk net ${m((s) => s.revenue - s.expenses)}/wk`);
  }
}

await main();
