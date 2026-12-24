/**
 * probe-sanction-trap.ts
 * ======================
 * Commit 8b measurement instrument.
 *
 * The closure autopsy (Commit 8) found every closing stable had been
 * complianceState=sanctioned for 95-406 weeks (2-8 YEARS) — vs the real-world
 * months-scale cleanup-or-dissolution cadence (Miyagino folded within a year).
 * Persistently sanctioned stables are excluded from heir-loan rescue by
 * design, so the sanction state is the effective closure conveyor.
 *
 * Falsifiable questions this probe answers:
 *  1. PREVALENCE — what share of the league sits in each compliance state
 *     over time? Is sanction a rare edge or a mass condition?
 *  2. FLOW — sanction entries vs exits (sanctions_lifted) per year. Does
 *     ANY stable ever leave sanction once it enters?
 *  3. TRAJECTORY — welfareRisk of sanctioned stables sampled monthly:
 *     does risk EVER approach the ≤45 lift threshold?
 *  4. EPISODES — per sanction episode: entry week, exit week (if any),
 *     duration, min risk reached while sanctioned, facilities quality,
 *     funds, roster at entry.
 *  5. RATCHET TEST — of stables entering sanction, what fraction exit
 *     within 52 weeks / ever? A one-way ratchet shows ~0%.
 *
 * Also folds in the deferred Commit-8 verification: HEIRLOAN_DIAG counters
 * read at each year boundary over the full 10-year window (the board-exit
 * wave only starts 2032+ in this seed, which the 6-year funnel probe
 * missed).
 *
 * Usage: bun scripts/measure/probe-sanction-trap.ts [years=10] [seed]
 */

import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { HEIRLOAN_DIAG } from "@/engine/legacy/heirLoans";
import type { WorldState } from "@/engine/types/world";

interface SanctionedSample {
  year: number;
  month: number;
  heya: string;
  risk: number;
  weeksInState: number;
  funds: number;
  roster: number;
  recQuality: number;
  nutQuality: number;
  scandal: number;
}

interface Episode {
  heya: string;
  entryYear: number;
  exitYear: number | null;
  weeksInStateAtLastSeen: number;
  minRiskWhileSanctioned: number;
  fundsAtEntry: number;
  rosterAtEntry: number;
  recQualityAtEntry: number;
}

const years = Number(process.argv[2] ?? 10);
const seed = process.argv[3] ?? "sim-25yr-diagnostic-v2";

async function main() {
  let world: WorldState = await setupSimWorld(seed);
  const initialHeyas = world.heyas.size;
  console.log(`═══ SANCTION-TRAP PROBE (${years} years, seed ${seed}) ═══`);
  console.log(`initial heyas: ${initialHeyas}`);

  const distByYear: Record<string, number>[] = [];
  const samples: SanctionedSample[] = [];
  const episodes = new Map<string, Episode>(); // keyed by heya name (one episode tracked at a time per heya)
  const completedEpisodes: Episode[] = [];
  const flowByYear: { entries: number; exits: number }[] = [];

  // Track event-log scan position by id (rolling buffer — position shifts).
  let scannedEventIds = new Set<string>();
  let monthCounter = 0;

  for (let y = 0; y < years; y++) {
    const r = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = r.finalWorld;

    // ── compliance distribution at year end ──
    const dist: Record<string, number> = {};
    for (const [, heya] of world.heyas) {
      const cs = heya.welfareState?.complianceState ?? "unknown";
      dist[cs] = (dist[cs] ?? 0) + 1;
    }
    distByYear.push(dist);

    // ── flow tally from events: entries (status=sanctioned) / exits (sanctions_lifted) ──
    const log = world.narrative?.events?.log ?? [];
    let entries = 0;
    let exits = 0;
    const nextScanned = new Set<string>();
    for (const ev of log) {
      if (ev.type !== "WELFARE_COMPLIANCE") {
        nextScanned.add(ev.id);
        continue;
      }
      const status = (ev.data as Record<string, unknown> | undefined)?.status;
      if (!scannedEventIds.has(ev.id)) {
        if (status === "sanctioned") entries++;
        if (status === "sanctions_lifted") exits++;
      }
      nextScanned.add(ev.id);
    }
    scannedEventIds = nextScanned;
    flowByYear.push({ entries, exits });

    // ── episode tracking: entries detected by state transition to sanctioned ──
    for (const [, heya] of world.heyas) {
      const ws = heya.welfareState;
      if (!ws) continue;
      const key = heya.name;
      const sanctioned = ws.complianceState === "sanctioned";
      const open = episodes.get(key);
      if (sanctioned && !open) {
        episodes.set(key, {
          heya: key,
          entryYear: world.year,
          exitYear: null,
          weeksInStateAtLastSeen: ws.weeksInState ?? 0,
          minRiskWhileSanctioned: ws.welfareRisk ?? 100,
          fundsAtEntry: heya.funds ?? 0,
          rosterAtEntry: heya.rikishiIds?.length ?? 0,
          recQualityAtEntry: heya.facilities?.recovery ?? 50,
        });
      } else if (sanctioned && open) {
        open.weeksInStateAtLastSeen = Math.max(open.weeksInStateAtLastSeen, ws.weeksInState ?? 0);
        open.minRiskWhileSanctioned = Math.min(open.minRiskWhileSanctioned, ws.welfareRisk ?? 100);
      } else if (!sanctioned && open) {
        open.exitYear = world.year;
        completedEpisodes.push(open);
        episodes.delete(key);
      }
    }

    // ── sanctioned-population samples (year-end granularity) ──
    for (const [, heya] of world.heyas) {
      const ws = heya.welfareState;
      if (ws?.complianceState !== "sanctioned") continue;
      samples.push({
        year: world.year,
        month: monthCounter,
        heya: heya.name,
        risk: ws.welfareRisk ?? -1,
        weeksInState: ws.weeksInState ?? 0,
        funds: heya.funds ?? 0,
        roster: heya.rikishiIds?.length ?? 0,
        recQuality: heya.facilities?.recovery ?? 50,
        nutQuality: heya.facilities?.nutrition ?? 50,
        scandal: heya.scandalScore ?? 0,
      });
    }
    monthCounter += 12;

    // ── HEIRLOAN_DIAG snapshot (board-trigger verification over the full window) ──
    const funnel = Object.entries(HEIRLOAN_DIAG)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${k}=${v}`)
      .join(" ");
    console.log(
      `y${world.year} dist compliant=${dist.compliant ?? 0} watch=${dist.watch ?? 0} ` +
        `investigation=${dist.investigation ?? 0} sanctioned=${dist.sanctioned ?? 0} ` +
        `(n=${world.heyas.size}) | flow entries=${entries} exits=${exits} | funnel: ${funnel}`
    );
  }

  // ── aggregate analysis ──
  console.log(`\n── LEAGUE-WIDE COMPLIANCE DISTRIBUTION BY YEAR ──`);
  distByYear.forEach((d, i) => {
    const total = Object.values(d).reduce((a, b) => a + b, 0);
    console.log(
      `y${2026 + i}: compliant=${d.compliant ?? 0} watch=${d.watch ?? 0} inv=${d.investigation ?? 0} ` +
        `SANCTIONED=${d.sanctioned ?? 0}/${total} (${Math.round(((d.sanctioned ?? 0) / Math.max(1, total)) * 100)}%)`
    );
  });

  console.log(`\n── SANCTION FLOW (entries vs exits per year) ──`);
  flowByYear.forEach((f, i) => console.log(`y${2026 + i}: +${f.entries} entries / −${f.exits} exits`));
  const totalEntries = flowByYear.reduce((a, f) => a + f.entries, 0);
  const totalExits = flowByYear.reduce((a, f) => a + f.exits, 0);
  console.log(`TOTAL: +${totalEntries} entries / −${totalExits} exits over ${years}y`);

  console.log(`\n── SANCTION EPISODES (completed) ──`);
  for (const ep of completedEpisodes) {
    console.log(
      `${ep.heya}: entered y${ep.entryYear} exited y${ep.exitYear} | weeksInState~${ep.weeksInStateAtLastSeen} ` +
        `minRisk=${ep.minRiskWhileSanctioned} | at entry: funds=${Math.round(ep.fundsAtEntry / 1e6)}M ` +
        `roster=${ep.rosterAtEntry} recQ=${ep.recQualityAtEntry}`
    );
  }
  console.log(`\n── SANCTION EPISODES STILL OPEN AT END (never exited) ──`);
  let neverExited = 0;
  for (const [, ep] of episodes) {
    neverExited++;
    console.log(
      `${ep.heya}: entered y${ep.entryYear} NEVER EXITED | weeksInState~${ep.weeksInStateAtLastSeen} ` +
        `minRisk=${ep.minRiskWhileSanctioned} | at entry: funds=${Math.round(ep.fundsAtEntry / 1e6)}M ` +
        `roster=${ep.rosterAtEntry} recQ=${ep.recQualityAtEntry}`
    );
  }

  const totalEpisodes = completedEpisodes.length + neverExited;
  console.log(
    `\n══ RATCHET VERDICT: ${completedEpisodes.length} exits / ${totalEpisodes} episodes ` +
      `(${totalEpisodes > 0 ? Math.round((completedEpisodes.length / totalEpisodes) * 100) : 0}% ever exit) ══`
  );

  console.log(`\n── SANCTIONED-POPULATION RISK DISTRIBUTION (year-end samples) ──`);
  if (samples.length > 0) {
    const risks = samples.map((s) => s.risk).sort((a, b) => a - b);
    const weeks = samples.map((s) => s.weeksInState).sort((a, b) => a - b);
    const belowLift = samples.filter((s) => s.risk <= 45).length;
    console.log(
      `n=${samples.length} stable-years | risk p10=${risks[Math.floor(risks.length * 0.1)]} ` +
        `p50=${risks[Math.floor(risks.length * 0.5)]} p90=${risks[Math.floor(risks.length * 0.9)]} | ` +
        `samples at/below lift-threshold 45: ${belowLift} (${Math.round((belowLift / samples.length) * 100)}%)`
    );
    console.log(
      `weeksInState p50=${weeks[Math.floor(weeks.length * 0.5)]} p90=${weeks[Math.floor(weeks.length * 0.9)]} ` +
        `max=${weeks[weeks.length - 1]}`
    );
    const recQ = samples.map((s) => s.recQuality).sort((a, b) => a - b);
    console.log(`recovery-facility quality of sanctioned: p50=${recQ[Math.floor(recQ.length * 0.5)]}`);
  } else {
    console.log("no sanctioned stable-years observed");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
