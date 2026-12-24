/**
 * probe-sanction-attribution.ts
 * =============================
 * Write-attribution anatomy: for stables trapped in the sanctioned state,
 * decompose weekly welfareRisk movement into (a) the applied welfare delta
 * and (b) EXTERNAL writes, then correlate the external component with event
 * volume by mechanism — agency incidents, scandal rulings, crisis/chain
 * events. The anatomy probe established that strongly-negative applied
 * deltas (−5..−15/wk) never converge because +5..+25/wk of external pressure
 * opposes them; this probe identifies WHICH mechanism carries that pressure,
 * since the levers differ radically by source.
 *
 * Method: weekly autosim stepping; event-log cursor diffed each week and
 * bucketed per tracked heya; risk movement compared against the prospective
 * delta decomposition. Read-only measurement.
 *
 * Usage: bun scripts/measure/probe-sanction-attribution.ts [years=2] [seed]
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import { calculateWeeklyWelfareDelta } from "@/engine/welfare/WelfareCalculations";

const years = Number(process.argv[2] ?? 2);
const seed = process.argv[3] ?? "succession-sanction-recovery-seed";
const WEEKS_WINDOW = 60;
const MAX_TRACKED = 4;

interface BucketCounts {
  unrestIncidents: number;
  scandalRulings: number;
  requestDenied: number;
  requestGranted: number;
  crisisEvents: number;
  chainEvents: number;
  otherHeyaEvents: number;
}

function classify(ev: EngineEvent, b: BucketCounts): void {
  const status = (ev.data as Record<string, unknown> | undefined)?.status;
  const incident = (ev.data as Record<string, unknown> | undefined)?.incident;
  if (ev.type === "WELFARE_COMPLIANCE" && status === "stable_unrest") b.unrestIncidents++;
  else if (ev.type === "GOVERNANCE_RULING" && incident !== "crisis_resolved") b.scandalRulings++;
  else if (status === "request_denied") b.requestDenied++;
  else if (status === "request_granted") b.requestGranted++;
  else if (ev.type === "NARRATIVE_CRISIS_TRIGGERED" || incident === "crisis_resolved") b.crisisEvents++;
  else if (ev.type === "CHAIN_STAGE_RESOLVED") b.chainEvents++;
  else b.otherHeyaEvents++;
}

function emptyBuckets(): BucketCounts {
  return {
    unrestIncidents: 0,
    scandalRulings: 0,
    requestDenied: 0,
    requestGranted: 0,
    crisisEvents: 0,
    chainEvents: 0,
    otherHeyaEvents: 0,
  };
}

async function main() {
  await BardEngine.loadDomains();
  let world: WorldState = generateInitialWorld(seed);
  console.log(`═══ SANCTION WRITE-ATTRIBUTION PROBE (${years}y, seed ${seed}) ═══`);

  const totalWeeks = years * 52;
  const tracked = new Map<
    string,
    { name: string; entryWeek: number; rows: string[]; totals: BucketCounts; extSum: number; weeks: number }
  >();
  let week = world.calendar?.currentWeek ?? 0;
  const startWeek = week;
  let eventCursor = 0;
  const lastRisk = new Map<string, number>();
  const lastDelta = new Map<string, number>();

  while (week - startWeek < totalWeeks) {
    world = runAutoSim(world, {
      duration: { type: "weeks", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    }).finalWorld;
    week = world.calendar?.currentWeek ?? week + 1;

    const log = world.narrative?.events?.log ?? [];
    if (log.length < eventCursor) eventCursor = 0; // log trimmed — resync
    const fresh = log.slice(eventCursor) as EngineEvent[];
    eventCursor = log.length;

    for (const [id, heya] of world.heyas) {
      if (heya.welfareState?.complianceState === "sanctioned" && !tracked.has(id) && tracked.size < MAX_TRACKED) {
        tracked.set(id, {
          name: heya.name,
          entryWeek: week,
          rows: [],
          totals: emptyBuckets(),
          extSum: 0,
          weeks: 0,
        });
        console.log(`\n▶ ENTRY w${week}: ${heya.name} risk=${Math.round(heya.welfareState?.welfareRisk ?? 0)}`);
      }
    }

    for (const [id, t] of tracked) {
      const heya = world.heyas.get(id);
      if (!heya?.welfareState) continue;
      const elapsed = week - t.entryWeek;
      if (elapsed < 0 || elapsed > WEEKS_WINDOW) continue;

      const buckets = emptyBuckets();
      for (const ev of fresh) {
        const evHeya = ev.heyaId ?? (ev.data as Record<string, unknown> | undefined)?.heyaId;
        if (evHeya === id) classify(ev, buckets);
      }
      for (const k of Object.keys(buckets) as Array<keyof BucketCounts>) t.totals[k] += buckets[k];

      const risk = Math.round(heya.welfareState.welfareRisk);
      const prev = lastRisk.get(id);
      const { delta } = calculateWeeklyWelfareDelta(world, heya, heya.welfareState);
      // External pressure inference: over the elapsed week, applied deltas sum
      // to roughly last week's prospective delta; external writes explain the gap.
      let extStr = "";
      if (prev !== undefined) {
        const expected = prev + (lastDelta.get(id) ?? 0);
        const external = risk - expected;
        t.extSum += external;
        t.weeks++;
        extStr = ` ext=${external >= 0 ? "+" : ""}${external}`;
      }
      lastRisk.set(id, risk);
      lastDelta.set(id, delta);

      const cs = heya.welfareState.complianceState;
      t.rows.push(
        `  w${week} +${elapsed}: risk=${risk} Δprospective${delta >= 0 ? "+" : ""}${delta}${extStr} [${cs}] ` +
          `unrest=${buckets.unrestIncidents} scandal=${buckets.scandalRulings} denied=${buckets.requestDenied} ` +
          `granted=${buckets.requestGranted} crisis=${buckets.crisisEvents} chain=${buckets.chainEvents}`
      );
      if (cs !== "sanctioned" && elapsed > 0) {
        console.log(`■ EXIT w${week}: ${t.name} → ${cs}`);
        t.entryWeek = Number.MAX_SAFE_INTEGER;
      }
    }
  }

  for (const [, t] of tracked) {
    console.log(`\n── ${t.name} (entry w${t.entryWeek === Number.MAX_SAFE_INTEGER ? "exited" : t.entryWeek}) ──`);
    for (const row of t.rows) console.log(row);
    const avgExt = t.weeks > 0 ? (t.extSum / t.weeks).toFixed(1) : "?";
    console.log(
      `  TOTALS over window: unrest=${t.totals.unrestIncidents} scandalRulings=${t.totals.scandalRulings} ` +
        `denied=${t.totals.requestDenied} granted=${t.totals.requestGranted} crisis=${t.totals.crisisEvents} ` +
        `chain=${t.totals.chainEvents} | avg external pressure ${avgExt}/wk`
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
