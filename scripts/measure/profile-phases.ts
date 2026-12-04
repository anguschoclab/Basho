/**
 * profile-phases.ts — per-phase timing harness.
 * Generates a world, advances to a weekly gate in each cyclePhase, and times
 * every pipeline phase individually. Scratch tool — not committed.
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast, advanceOneDay } from "@/engine/tick/tickDaily";
import { offSeasonPipeline } from "@/engine/tick/pipelines/offSeasonPipeline";
import { bashoPipeline } from "@/engine/tick/pipelines/bashoPipeline";
import { runPipeline } from "@/engine/tick/pipelineRunner";
import type { PipelinePhase } from "@/engine/tick/pipelineRunner";
import type { WorldState } from "@/engine/types/world";
import { BardEngine } from "@/engine/bard/BardEngine";
import { performance } from "node:perf_hooks";

function timePhases(world: WorldState, phases: PipelinePhase[], label: string) {
  let w = world;
  const rows: [string, number][] = [];
  for (const p of phases) {
    const t0 = performance.now();
    w = runPipeline(w, [p]);
    rows.push([p.name || "anon", performance.now() - t0]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((s, r) => s + r[1], 0);
  console.log(`\n=== ${label} (total ${total.toFixed(1)}ms) ===`);
  for (const [name, ms] of rows) console.log(`  ${ms.toFixed(2).padStart(8)}ms  ${name}`);
}

async function main() {
  await BardEngine.loadDomains();
  let world = generateInitialWorld("bolt-profile-v1");
  world = { ...world, playerHeyaId: world.heyas.keys().next().value };

  console.log(`rikishi=${world.rikishi.size} heyas=${world.heyas.size}`);

  // Advance ~1 year fast to get a "settled" mid-game world, off-season
  world = advanceDaysFast(world, 300, { autonomous: true });
  console.log(`cyclePhase=${world.cyclePhase} year=${world.year}`);

  // Warm + measure off-season pipeline (run on whatever non-basho phase we're in)
  const offWorld = world.cyclePhase === "active_basho" ? world : world;
  timePhases(offWorld, offSeasonPipeline, "offSeasonPipeline x1 (post-warm)");
  timePhases(offWorld, offSeasonPipeline, "offSeasonPipeline x2");

  // Get a basho world
  let bw = world;
  let g = 0;
  while (bw.cyclePhase !== "active_basho" && g++ < 80)
    bw = advanceDaysFast(bw, 7, { autonomous: true });
  console.log(`\nbasho world: cyclePhase=${bw.cyclePhase} day=${bw.competition.basho?.day}`);
  // advance a couple of days into the basho so matches exist
  bw = advanceOneDay(bw, { autonomous: true, skipDailyMicroPhases: true });
  timePhases(bw, bashoPipeline, "bashoPipeline x1");
  timePhases(bw, bashoPipeline, "bashoPipeline x2");
}
main();
