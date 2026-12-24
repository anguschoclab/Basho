/**
 * probe-attrition.ts — Youth-dropout + illness-death population diagnostic (W AA16).
 *
 * Runs a 25-year headless sim one year at a time and reports, per year:
 *   - active roster size (activeRikishiIds)
 *   - makuuchi + juryo field sizes (sekitori tournament fields)
 *   - retirements by reason (historicalRikishi summaries) — incl. the new
 *     "Left the sport (youth attrition)" bucket
 *   - deaths in active service (summary.deceased) + illness diagnoses
 *   - mean roster age
 *
 * Usage: bun scripts/sim/probe-attrition.ts [--years=25] [--seed=attrition-a]
 * Output: scripts/sim/probe-attrition-results.txt (appended) + stdout summary
 */
import { primitiveText } from "@/engine/utils/formatters";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { writeFileSync, appendFileSync } from "node:fs";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const YEARS = Number(process.argv.find((a) => a.startsWith("--years="))?.split("=")[1] ?? 25);
const SEED = process.argv.find((a) => a.startsWith("--seed="))?.split("=")[1] ?? "attrition-a";
const OUT = "scripts/sim/probe-attrition-results.txt";

writeFileSync(OUT, `=== attrition probe seed=${SEED} years=${YEARS} ===\n`);

let world = generateInitialWorld(SEED);
const startYear = world.year;
writeFileSync(
  OUT,
  `init: ${world.rikishi.size} rikishi, ${world.heyas.size} heyas, year ${startYear}\n`,
  { flag: "a" } as never
);

const seenRetired = new Set<string>();
let cumDropouts = 0;
let cumDeaths = 0;
let cumOther = 0;
const dropoutAges: number[] = [];
const deathAges: number[] = [];
const deathDivisions: Record<string, number> = {};

for (let y = 0; y < YEARS; y++) {
  const result = runAutoSim(world, {
    duration: { type: "years", count: 1 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  world = result.finalWorld;

  // --- population ---
  let active = 0;
  let makuuchi = 0;
  let juryo = 0;
  let lower = 0;
  let ageSum = 0;
  let kyujo = 0;
  let ill = 0;
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r) continue;
    active++;
    ageSum += world.year - r.birthYear;
    if (r.isKyujo) kyujo++;
    if (r.seriousIllness) ill++;
    if (r.division === "makuuchi") makuuchi++;
    else if (r.division === "juryo") juryo++;
    else lower++;
  }

  // --- retirements / deaths this year (scan the historical summary map) ---
  let dropouts = 0;
  let deaths = 0;
  let other = 0;
  for (const [id, entry] of world.historicalRikishi) {
    if (seenRetired.has(id)) continue;
    const e = entry as unknown as Record<string, unknown>;
    const yr = e.retirementYear as number | undefined;
    if (yr !== world.year) continue;
    seenRetired.add(id);
    const reason = primitiveText(e.retirementReason);
    const deceased = e.deceased === true;
    const birthYear = (e.birthYear as number | undefined) ?? world.year - 30;
    if (deceased) {
      deaths++;
      deathAges.push(world.year - birthYear);
      // Full-rikishi entries carry careerPeakDivision; summaries carry peakDivision.
      const div = primitiveText(e.peakDivision ?? e.careerPeakDivision) || "?";
      deathDivisions[div] = (deathDivisions[div] ?? 0) + 1;
    } else if (reason === "Left the sport (youth attrition)") {
      dropouts++;
      dropoutAges.push(world.year - birthYear);
    } else {
      other++;
    }
  }
  cumDropouts += dropouts;
  cumDeaths += deaths;
  cumOther += other;

  const line =
    `yr ${world.year}: active=${active} maku=${makuuchi} juryo=${juryo} lower=${lower} ` +
    `meanAge=${active ? (ageSum / active).toFixed(1) : "-"} kyujo=${kyujo} ill=${ill} | ` +
    `dropouts=${dropouts} deaths=${deaths} otherRet=${other}`;
  appendFileSync(OUT, line + "\n");
  console.log(line);
}

const avg = (xs: number[]) =>
  xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : "-";
const tail =
  `\n=== totals over ${YEARS}y ===\n` +
  `youth dropouts: ${cumDropouts} (mean age ${avg(dropoutAges)})\n` +
  `deaths in service: ${cumDeaths} (mean age ${avg(deathAges)}) by-peak-div ${JSON.stringify(deathDivisions)}\n` +
  `other retirements: ${cumOther}\n` +
  `final population: ${[...world.activeRikishiIds].length}\n`;
appendFileSync(OUT, tail);
console.log(tail);
