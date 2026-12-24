/**
 * probe-event-presentation.ts
 * ===========================
 * Measures residual presentation-fallback noise in the player-visible event
 * stream: events whose title/summary fell through the full fallback chain
 * (producer text -> description -> eventPresentation policy) to the bare
 * humanized type ("Lifecycle Event | Lifecycle Event." — the Dec-5 firehose).
 *
 * Usage: bun scripts/measure/probe-event-presentation.ts [--days N] [--seed S]
 *        bun scripts/measure/probe-event-presentation.ts --mode autosim [--basho N]
 *
 * Modes:
 *   fast (default) — advanceDaysFast day chunks. Measures the firehose class
 *     (weekly/interim events). NOTE: advanceDaysFast never completes a basho
 *     (verified 2026-12-22: 546 fast days produce zero banzuke publications,
 *     zero basho results), so publication-cascade offenders — banzuke
 *     movement, kyujo return, degeiko completion, pressers — are invisible
 *     in this mode by construction.
 *   autosim — runAutoSim in 2-week steps. The only headless harness that
 *     drives the full loop: interims, basho completion, banzuke publication.
 *     Required for the D17 offender class. A basho cycle is ~9-10 weeks, so
 *     --basho 3 steps 30 weeks.
 *
 * Reports:
 *   - count + share of bare-type titles, grouped by type/status (the fix list)
 *   - count of type-derived summaries ("<Type>." / "<Type>: <shikona>.")
 *   - importance distribution per category (the notable/minor filter must
 *     discriminate — a uniform distribution means the filter is dead)
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { runAutoSim } from "@/engine/simulation/AutoSimService";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const MODE = arg("--mode", "fast");
const DAYS = parseInt(arg("--days", "42"), 10);
const BASHO = parseInt(arg("--basho", "3"), 10);
const SEED = arg("--seed", "e2e-year-of-bashos-v1");

/** Mirror of ImpactResolver's private humanizeEventType. */
function humanize(type: string): string {
  return type
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

async function main() {
  let world = await setupSimWorld(SEED);
  // Cumulative scan: the live log rotates at MAX_LIVE_EVENT_LOG (~1 basho of
  // volume), so reading only the final world samples whatever window survived
  // — banzuke publications and interim periods roll off and their offenders
  // become invisible. Scanning every chunk and dedupe-by-id counts every
  // event that was ever live at a chunk boundary. (Events produced AND
  // rotated inside a single 7-day chunk are missed — bounded small: a basho
  // day produces ~700 events, well under the 10k cap.)
  type LogEntry = (typeof world.narrative.events.log)[number];
  const seen = new Map<string, LogEntry>();
  const harvest = () => {
    for (const e of world.narrative.events.log) {
      if (!seen.has(e.id)) seen.set(e.id, e);
    }
  };
  harvest();
  let horizonLabel: string;
  if (MODE === "autosim") {
    // 2-week steps so nothing rotates out of the live log between harvests.
    const steps = BASHO * 5;
    for (let i = 0; i < steps; i++) {
      const result = runAutoSim(world, {
        duration: { type: "weeks", count: 2 },
        stopConditions: [],
        verbosity: "minimal",
        delegationPolicy: "balanced",
        observerMode: true,
      });
      world = result.finalWorld;
      harvest();
    }
    horizonLabel = `${BASHO} basho (autosim, ${steps * 2} weeks)`;
  } else {
    for (let chunk = 0; chunk < Math.ceil(DAYS / 7); chunk++) {
      world = advanceDaysFast(world, 7, { autonomous: true });
      harvest();
    }
    horizonLabel = `${DAYS} days (fast)`;
  }

  const log = [...seen.values()];
  let bareTitles = 0;
  let typeDerivedSummaries = 0;
  const bareByKey = new Map<string, number>();
  const bareExamples = new Map<string, string>();
  const importanceByCategory = new Map<string, Map<string, number>>();

  for (const e of log) {
    const label = humanize(e.type);
    const status = typeof e.data?.status === "string" ? (e.data.status as string) : "-";
    const isBareTitle = e.title === label;
    if (isBareTitle) {
      bareTitles++;
      const key = `${e.type}/${status}`;
      bareByKey.set(key, (bareByKey.get(key) ?? 0) + 1);
      if (!bareExamples.has(key)) bareExamples.set(key, `${e.title} | ${e.summary}`);
    }
    if (e.summary === `${label}.` || e.summary?.startsWith(`${label}: `)) {
      typeDerivedSummaries++;
    }
    const cat = e.category ?? "?";
    let imp = importanceByCategory.get(cat);
    if (!imp) {
      imp = new Map();
      importanceByCategory.set(cat, imp);
    }
    const impKey = e.importance ?? "undefined";
    imp.set(impKey, (imp.get(impKey) ?? 0) + 1);
  }

  console.log(`events over ${horizonLabel}: ${log.length}`);
  console.log(
    `bare-type titles: ${bareTitles} (${((bareTitles / Math.max(1, log.length)) * 100).toFixed(1)}%)`
  );
  console.log(`type-derived summaries: ${typeDerivedSummaries}`);
  if (bareByKey.size > 0) {
    console.log("\nbare-title offenders (type/status: count — example):");
    for (const [key, n] of [...bareByKey.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${key}: ${n} — ${bareExamples.get(key)}`);
    }
  }
  console.log("\nimportance distribution by category:");
  for (const [cat, imp] of [...importanceByCategory.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const parts = [...imp.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, n]) => `${k}=${n}`);
    console.log(`  ${cat}: ${parts.join(" ")}`);
  }
}

void main();
