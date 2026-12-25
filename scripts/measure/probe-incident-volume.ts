/**
 * probe-incident-volume.ts
 * ========================
 * W4 measurement instrument — league-wide grievance-incident volume.
 *
 * The stress-system activation (W4) wires form-driven stress accrual into
 * the weekly agency evaluation. The D23 safety architecture guarantees
 * stress alone cannot trigger incidents (shouldEscalate ALSO requires
 * deniedCount ≥ 1), but the interaction is restlessness-mediated — high
 * form-stress lowers the denial count needed to cross restlessness ≥ 80.
 * The mandatory gate is therefore empirical: league-wide incident volume
 * post-change must stay bounded against this pre-change baseline.
 *
 * Method: faithful weekly stepping; scan the event-log tail each week for
 * the two incident signatures the agency escalation writes —
 *   1. reportScandal "minor" with the misconduct narrative (discipline path)
 *   2. WELFARE_COMPLIANCE status "stable_unrest" reason "ignored_requests"
 * Weekly scanning beats the rolling-log trim: events cannot be trimmed
 * before we count them. Also tracks stress distribution league-wide so the
 * stress-equilibrium side of the activation is measurable in the same pass.
 *
 * Usage: bun scripts/measure/probe-incident-volume.ts [years=3] [seed]
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import type { WorldState } from "@/engine/types/world";

const years = Number(process.argv[2] ?? 3);
const seed = process.argv[3] ?? "sim-25yr-diagnostic-v2";
const WEEKS_PER_YEAR = 52;

interface EngineEvent {
  type?: string;
  category?: string;
  data?: { status?: string; reason?: string };
}

/** Welfare-path incident: the compliance event the escalation logs. Custom
 * fields nest under `data` in EngineEvent. */
function isWelfareIncident(e: EngineEvent): boolean {
  return e.data?.status === "stable_unrest" && e.data?.reason === "ignored_requests";
}

function eventTail(world: WorldState): EngineEvent[] {
  return (world.narrative?.events?.log ?? []) as EngineEvent[];
}

/** Scandal-path incidents leave GovernanceRulings whose reason embeds the
 * exact misconduct string the escalation passes to reportScandal. */
const SCANDAL_INCIDENT_MARKER = "repeated grievances ignored";
function countScandalIncidents(world: WorldState): number {
  let n = 0;
  for (const ruling of world.economy?.governanceLog ?? []) {
    if ((ruling.reason ?? "").includes(SCANDAL_INCIDENT_MARKER)) n++;
  }
  return n;
}

async function main() {
  let world: WorldState = await setupSimWorld(seed);
  console.log(`═══ INCIDENT-VOLUME PROBE (${years} years, seed ${seed}) ═══`);

  let welfarePath = 0;
  let seen = 0; // events already counted — scan tail beyond this index
  let prevScandalCount = 0;
  let scandalPath = 0;
  const stressSamples: number[] = [];
  const highStressCounts: number[] = [];

  const totalWeeks = years * WEEKS_PER_YEAR;
  for (let w = 0; w < totalWeeks; w++) {
    world = advanceDaysFaithful(world, 7);

    const log = eventTail(world);
    // The log trims from the front — if it shrank since last week our index
    // is stale; rescan conservatively from the max overlap. Since we scan
    // weekly the trim can never pass us: worst case we recount nothing.
    if (seen > log.length) seen = 0;
    for (let i = seen; i < log.length; i++) {
      if (isWelfareIncident(log[i])) welfarePath++;
    }
    seen = log.length;

    // Scandal-path incidents: cumulative governance-log count delta.
    const scNow = countScandalIncidents(world);
    scandalPath += Math.max(0, scNow - prevScandalCount);
    prevScandalCount = Math.max(prevScandalCount, scNow);

    // Weekly stress distribution across active rikishi.
    let hi = 0;
    for (const id of world.activeRikishiIds) {
      const r = world.rikishi.get(id);
      if (!r) continue;
      const s = r.behavior?.stress ?? 0;
      stressSamples.push(s);
      if (s >= 70) hi++;
    }
    highStressCounts.push(hi);

    if ((w + 1) % 26 === 0) {
      console.log(
        `w${w + 1}: incidents cumulative=${scandalPath + welfarePath} (scandal=${scandalPath} welfare=${welfarePath}) | highStress(≥70)=${hi}`
      );
    }
  }

  const incidents = scandalPath + welfarePath;
  const perYear = incidents / years;
  const sorted = [...stressSamples].sort((a, b) => a - b);
  const p = (q: number) => sorted[Math.floor(sorted.length * q)] ?? 0;
  const meanHigh = highStressCounts.reduce((a, b) => a + b, 0) / Math.max(1, highStressCounts.length);
  console.log(`\n══ INCIDENT VOLUME: ${incidents} over ${years}y = ${perYear.toFixed(1)}/year league-wide ══`);
  console.log(`path split: scandal=${scandalPath} welfare=${welfarePath}`);
  console.log(
    `stress distribution (all weekly samples n=${sorted.length}): ` +
      `p50=${p(0.5)} p90=${p(0.9)} p99=${p(0.99)} max=${sorted[sorted.length - 1] ?? 0}`
  );
  console.log(`rikishi at stress≥70: mean ${meanHigh.toFixed(1)}/week (of ~${world.activeRikishiIds.size} active)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
