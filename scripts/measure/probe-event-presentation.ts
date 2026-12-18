/**
 * probe-event-presentation.ts
 * ===========================
 * Measures residual presentation-fallback noise in the player-visible event
 * stream: events whose title/summary fell through the full fallback chain
 * (producer text -> description -> eventPresentation policy) to the bare
 * humanized type ("Lifecycle Event | Lifecycle Event." — the Dec-5 firehose).
 *
 * Usage: bun scripts/measure/probe-event-presentation.ts [--days N] [--seed S]
 *
 * Reports:
 *   - count + share of bare-type titles, grouped by type/status (the fix list)
 *   - count of type-derived summaries ("<Type>." / "<Type>: <shikona>.")
 *   - importance distribution per category (the notable/minor filter must
 *     discriminate — a uniform distribution means the filter is dead)
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFast } from "@/engine/tick/tickDaily";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const DAYS = parseInt(arg("--days", "42"), 10);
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
  for (let chunk = 0; chunk < Math.ceil(DAYS / 7); chunk++) {
    world = advanceDaysFast(world, 7, { autonomous: true });
  }

  const log = world.narrative.events.log;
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

  console.log(`events over ${DAYS} days: ${log.length}`);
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
  for (const [cat, imp] of [...importanceByCategory.entries()].sort()) {
    const parts = [...imp.entries()].sort().map(([k, n]) => `${k}=${n}`);
    console.log(`  ${cat}: ${parts.join(" ")}`);
  }
}

main();
