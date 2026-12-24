/**
 * probe-sanction-trap.ts
 * ======================
 * Commit 8b measurement instrument — repaired 2026-12-24 for the
 * nightly-triage calibration lane.
 *
 * The closure autopsy (Commit 8) found every closing stable had been
 * complianceState=sanctioned for 95-406 weeks (2-8 YEARS) — vs the real-world
 * months-scale cleanup-or-dissolution cadence (Miyagino folded within a year).
 * Persistently sanctioned stables are excluded from heir-loan rescue by
 * design, so the sanction state is the effective closure conveyor.
 *
 * Repair notes (2026-12-24 triage):
 *  - FLOW now reads WELFARE_DIAG counter deltas (process-lifetime monotonic)
 *    instead of scanning the rolling event log, which trims events within
 *    months and silently loses mid-window episodes.
 *  - SAMPLING is per-basho (6/year) instead of year-end-only. Year-end
 *    sampling missed episodes that resolve inside one calendar year and
 *    mis-measured episode minRisk (Kokonoe exited despite a sampled minRisk
 *    of 56 — its true dip below the 45 lift threshold happened mid-year).
 *  - ENTRY-CAUSE signatures captured at detection time: negligence /
 *    serious-injury / scandal classification per episode.
 *  - INPUT DECOMPOSITION: weekly welfare delta reasons per trapped stable,
 *    plus protect/rebuild focus coverage of injured rikishi — the two
 *    branch-discriminating measurements for the calibration lane.
 *
 * Falsifiable questions this probe answers:
 *  1. PREVALENCE — what share of the league sits in each compliance state
 *     over time? Is sanction a rare edge or a mass condition?
 *  2. FLOW — sanction entries vs exits (sanctions_lifted). Does ANY stable
 *     ever leave sanction once it enters?
 *  3. TRAJECTORY — welfareRisk of sanctioned stables sampled per basho:
 *     does risk EVER approach the ≤45 lift threshold?
 *  4. EPISODES — per sanction episode: entry window, exit window, duration,
 *     min risk while sanctioned, entry-cause signature, wealth at entry.
 *  5. RATCHET TEST — of stables entering sanction, what fraction exit
 *     within 52 weeks / ever? A one-way ratchet shows ~0%.
 *  6. INPUTS — what keeps trapped stables pinned: the weekly delta
 *     decomposition (austerity/facilities/scandal/injury/negligence vs
 *     regression), and whether injured rikishi in harsh-training stables
 *     carry protect/rebuild focus.
 *
 * Usage: bun scripts/measure/probe-sanction-trap.ts [years=3] [seed]
 */

import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { HEIRLOAN_DIAG } from "@/engine/legacy/heirLoans";
import { WELFARE_DIAG } from "@/engine/tick/phases/welfare/transitions";
import {
  calculateWeeklyWelfareDelta,
  computeInjuryPressure,
} from "@/engine/welfare/WelfareCalculations";
import { WelfareService } from "@/engine/welfare/WelfareService";
import { SCANDAL_WELFARE_THRESHOLD } from "@/constants/engine/welfare";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

interface Episode {
  heya: string;
  entryLabel: string;
  exitLabel: string | null;
  weeksInStateAtLastSeen: number;
  minRiskWhileSanctioned: number;
  fundsAtEntry: number;
  rosterAtEntry: number;
  recQualityAtEntry: number;
  runwayAtEntry: string;
  entryCause: string;
}

interface BashoSample {
  label: string;
  sanctioned: number;
  investigation: number;
  watch: number;
  compliant: number;
  heyas: number;
  entries: number;
  exits: number;
  injuredMinor: number;
  injuredModerate: number;
  injuredSerious: number;
  active: number;
}

const years = Number(process.argv[2] ?? 3);
const seed = process.argv[3] ?? "sim-25yr-diagnostic-v2";
const BASHO_PER_YEAR = 6;

function bashoLabel(world: WorldState): string {
  return `y${world.year}w${String(world.calendar?.currentWeek ?? 0).padStart(2, "0")}`;
}

/** Classify the live-violation signature of a stable at entry-detection time. */
function entryCauseSignature(world: WorldState, heya: Heya): string {
  const { seriousCount, negligenceCount } = computeInjuryPressure(world, heya);
  const causes: string[] = [];
  if (negligenceCount > 0) causes.push(`negligence(${negligenceCount})`);
  if (seriousCount > 0) causes.push(`serious(${seriousCount})`);
  if ((heya.scandalScore ?? 0) >= SCANDAL_WELFARE_THRESHOLD) {
    causes.push(`scandal(${Math.round(heya.scandalScore ?? 0)})`);
  }
  return causes.length > 0 ? causes.join("+") : "NONE-VISIBLE(environmental?)";
}

/** Count injured rikishi with/without protect-or-rebuild focus coverage. */
function focusCoverage(world: WorldState, heya: Heya): { injured: number; protected: number } {
  const ts = world.training?.heyaStates?.get(heya.id);
  const focusMap = new Map<string, string>();
  ts?.focusSlots?.forEach((f) => focusMap.set(f.rikishiId, f.focusType));
  let injured = 0;
  let protectedCount = 0;
  for (const id of heya.rikishiIds ?? []) {
    const r = world.rikishi.get(id);
    if (!r || r.isRetired) continue;
    const isInjured = r.injured || r.injuryStatus?.isInjured;
    if (!isInjured) continue;
    injured++;
    const ft = focusMap.get(id);
    if (ft === "protect" || ft === "rebuild") protectedCount++;
  }
  return { injured, protected: protectedCount };
}

async function main() {
  let world: WorldState = await setupSimWorld(seed);
  console.log(`═══ SANCTION-TRAP PROBE (${years} years, seed ${seed}) ═══`);
  console.log(`initial heyas: ${world.heyas.size}`);

  const bashoSamples: BashoSample[] = [];
  const episodes = new Map<string, Episode>();
  const completedEpisodes: Episode[] = [];
  const riskSamplesWhileSanctioned: number[] = [];

  let prevEntries = WELFARE_DIAG.sanctioned_entries ?? 0;
  let prevExits = WELFARE_DIAG.sanctions_lifted ?? 0;

  const totalBasho = years * BASHO_PER_YEAR;
  for (let b = 0; b < totalBasho; b++) {
    const r = runAutoSim(world, {
      duration: { type: "basho", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = r.finalWorld;

    // ── flow from monotonic DIAG counters (rolling-log-proof) ──
    const nowEntries = WELFARE_DIAG.sanctioned_entries ?? 0;
    const nowExits = WELFARE_DIAG.sanctions_lifted ?? 0;
    const entries = nowEntries - prevEntries;
    const exits = nowExits - prevExits;
    prevEntries = nowEntries;
    prevExits = nowExits;

    // ── league injury prevalence ──
    // Phantom split: a healed rikishi (scalar `injured` false) whose
    // injuryStatus.isInjured survives the deep-merge clear still reads as
    // injured to welfare. Tracking phantoms separately validates the
    // RecoveryService clear-shape fix in vivo — post-fix sims must hold
    // phantom prevalence at zero while real injuries turn over.
    let minor = 0;
    let moderate = 0;
    let serious = 0;
    let phantom = 0;
    for (const id of world.activeRikishiIds) {
      const ri = world.rikishi.get(id);
      if (!ri) continue;
      if (!ri.injured && ri.injuryStatus?.isInjured) phantom++;
      const isInjured = ri.injured || ri.injuryStatus?.isInjured;
      if (!isInjured) continue;
      const sev = ri.injuryStatus?.severity ?? "minor";
      if (sev === "serious") serious++;
      else if (sev === "moderate") moderate++;
      else minor++;
    }

    // ── compliance distribution ──
    const dist: Record<string, number> = {};
    for (const [, heya] of world.heyas) {
      const cs = heya.welfareState?.complianceState ?? "unknown";
      dist[cs] = (dist[cs] ?? 0) + 1;
    }

    const label = bashoLabel(world);
    bashoSamples.push({
      label,
      sanctioned: dist.sanctioned ?? 0,
      investigation: dist.investigation ?? 0,
      watch: dist.watch ?? 0,
      compliant: dist.compliant ?? 0,
      heyas: world.heyas.size,
      entries,
      exits,
      injuredMinor: minor,
      injuredModerate: moderate,
      injuredSerious: serious,
      active: world.activeRikishiIds.size,
    });

    // ── episode tracking at basho granularity ──
    for (const [, heya] of world.heyas) {
      const ws = heya.welfareState;
      if (!ws) continue;
      const key = heya.name;
      const sanctioned = ws.complianceState === "sanctioned";
      const open = episodes.get(key);
      if (sanctioned && !open) {
        episodes.set(key, {
          heya: key,
          entryLabel: label,
          exitLabel: null,
          weeksInStateAtLastSeen: ws.weeksInState ?? 0,
          minRiskWhileSanctioned: ws.welfareRisk ?? 100,
          fundsAtEntry: heya.funds ?? 0,
          rosterAtEntry: heya.rikishiIds?.length ?? 0,
          recQualityAtEntry: heya.facilities?.recovery ?? 50,
          runwayAtEntry: heya.runwayBand ?? "unknown",
          entryCause: entryCauseSignature(world, heya),
        });
      } else if (sanctioned && open) {
        open.weeksInStateAtLastSeen = Math.max(open.weeksInStateAtLastSeen, ws.weeksInState ?? 0);
        open.minRiskWhileSanctioned = Math.min(open.minRiskWhileSanctioned, ws.welfareRisk ?? 100);
        riskSamplesWhileSanctioned.push(ws.welfareRisk ?? 100);
      } else if (!sanctioned && open) {
        open.exitLabel = label;
        completedEpisodes.push(open);
        episodes.delete(key);
      }
    }

    console.log(
      `${label}: compliant=${dist.compliant ?? 0} watch=${dist.watch ?? 0} inv=${dist.investigation ?? 0} ` +
        `SANCT=${dist.sanctioned ?? 0}/${world.heyas.size} | flow +${entries}/−${exits} | ` +
        `inj m${minor}/M${moderate}/S${serious} phantom=${phantom} of ${world.activeRikishiIds.size}`
    );
  }

  // ── aggregate: prevalence trajectory ──
  console.log(`\n── SANCTIONED SHARE BY BASHO ──`);
  for (const s of bashoSamples) {
    const pct = Math.round((s.sanctioned / Math.max(1, s.heyas)) * 100);
    console.log(`${s.label}: ${s.sanctioned}/${s.heyas} (${pct}%) | +${s.entries}/−${s.exits}`);
  }
  const totalEntries = bashoSamples.reduce((a, s) => a + s.entries, 0);
  const totalExits = bashoSamples.reduce((a, s) => a + s.exits, 0);
  console.log(`TOTAL FLOW: +${totalEntries} entries / −${totalExits} exits over ${years}y`);

  // ── episodes ──
  console.log(`\n── SANCTION EPISODES (completed) ──`);
  for (const ep of completedEpisodes) {
    console.log(
      `${ep.heya}: ${ep.entryLabel} → ${ep.exitLabel} | weeksInState~${ep.weeksInStateAtLastSeen} ` +
        `minRisk=${ep.minRiskWhileSanctioned} | entry: ${ep.entryCause} | ` +
        `funds=${Math.round(ep.fundsAtEntry / 1e6)}M runway=${ep.runwayAtEntry} roster=${ep.rosterAtEntry} recQ=${ep.recQualityAtEntry}`
    );
  }
  console.log(`\n── SANCTION EPISODES STILL OPEN AT END ──`);
  let neverExited = 0;
  for (const [, ep] of episodes) {
    neverExited++;
    console.log(
      `${ep.heya}: entered ${ep.entryLabel} NEVER EXITED | weeksInState~${ep.weeksInStateAtLastSeen} ` +
        `minRisk=${ep.minRiskWhileSanctioned} | entry: ${ep.entryCause} | ` +
        `funds=${Math.round(ep.fundsAtEntry / 1e6)}M runway=${ep.runwayAtEntry} roster=${ep.rosterAtEntry} recQ=${ep.recQualityAtEntry}`
    );
  }
  const totalEpisodes = completedEpisodes.length + neverExited;
  console.log(
    `\n══ RATCHET VERDICT: ${completedEpisodes.length} exits / ${totalEpisodes} episodes ` +
      `(${totalEpisodes > 0 ? Math.round((completedEpisodes.length / totalEpisodes) * 100) : 0}% ever exit) ══`
  );

  // ── risk distribution while sanctioned (basho-granularity samples) ──
  if (riskSamplesWhileSanctioned.length > 0) {
    const risks = [...riskSamplesWhileSanctioned].sort((a, b) => a - b);
    const belowLift = risks.filter((r) => r <= 45).length;
    console.log(
      `\n── RISK WHILE SANCTIONED (per-basho samples) ──\nn=${risks.length} | ` +
        `p10=${risks[Math.floor(risks.length * 0.1)]} p50=${risks[Math.floor(risks.length * 0.5)]} ` +
        `p90=${risks[Math.floor(risks.length * 0.9)]} | samples ≤ lift-threshold 45: ${belowLift} ` +
        `(${Math.round((belowLift / risks.length) * 100)}%)`
    );
  }

  // ── input decomposition for trapped stables (final state) ──
  console.log(`\n── TRAPPED-STABLE INPUT DECOMPOSITION (final state) ──`);
  const rows: string[] = [];
  for (const [, heya] of world.heyas) {
    const ws = heya.welfareState;
    if (!ws) continue;
    if (ws.complianceState !== "sanctioned" && ws.complianceState !== "investigation") continue;
    const state = WelfareService.ensureHeyaWelfareState(heya);
    const { delta, reasons } = calculateWeeklyWelfareDelta(world, heya, state);
    const focus = focusCoverage(world, heya);
    const ts = world.training?.heyaStates?.get(heya.id);
    rows.push(
      `${heya.name} [${ws.complianceState}] risk=${Math.round(ws.welfareRisk)} delta=${delta} | ` +
        `${state.activeDiet}/${ts?.activeProfile?.intensity ?? "?"}/${ts?.activeProfile?.recovery ?? "?"} ` +
        `runway=${heya.runwayBand ?? "?"} recQ=${heya.facilities?.recovery ?? "?"} ` +
        `injured=${focus.injured} protected=${focus.protected} scandal=${Math.round(heya.scandalScore ?? 0)} | ` +
        `${reasons.join("|")}`
    );
  }
  rows.sort();
  for (const row of rows) console.log(row);

  // ── heir-loan funnel (deferred Commit-8 verification) ──
  const funnel = Object.entries(HEIRLOAN_DIAG)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
  console.log(`\nheir-loan funnel: ${funnel}`);
  console.log(`welfare diag: sanctioned_entries=${WELFARE_DIAG.sanctioned_entries ?? 0} sanctions_lifted=${WELFARE_DIAG.sanctions_lifted ?? 0}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
