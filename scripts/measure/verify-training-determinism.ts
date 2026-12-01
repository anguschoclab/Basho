/**
 * verify-training-determinism.ts — full-state determinism check.
 *
 * 1) Advances a world into the off-season (interim/post_basho weeks where
 *    phase01_week_training actually runs in offSeasonPipeline).
 * 2) Serializes the ENTIRE world (Maps/Sets → sorted arrays) and SHA-256s it.
 * 3) Also hashes the raw StateImpact from one isolated applyWeeklyTraining
 *    call — the direct unit under change.
 *
 * Run before/after the change; hashes must match exactly.
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { applyWeeklyTraining } from "@/engine/training/TrainingService";
import { BardEngine } from "@/engine/bard/BardEngine";
import { createHash } from "node:crypto";

function hash(v: unknown): string {
  const json = JSON.stringify(v, (_k, val) => {
    if (val instanceof Map)
      return { __map: [...val.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))) };
    if (val instanceof Set) return { __set: [...val].sort() };
    return val;
  });
  return createHash("sha256").update(json).digest("hex").slice(0, 24);
}

async function main() {
  await BardEngine.loadDomains();
  let world = generateInitialWorld("bolt-determinism-v1");
  world = { ...world, playerHeyaId: world.heyas.keys().next().value };

  // Push through the first basho into the off-season (autonomous fast path
  // runs weekly gates incl. training weeks).
  world = advanceDaysFast(world, 80, { autonomous: true });
  console.log(`phase=${world.cyclePhase} day=${world.dayIndexGlobal} week=${world.week}`);

  // Keep advancing until we're outside a basho (training-pipeline weeks).
  let g = 0;
  while (world.cyclePhase === "active_basho" && g++ < 40) {
    world = advanceDaysFast(world, 7, { autonomous: true });
  }
  console.log(`off-season reached: phase=${world.cyclePhase} day=${world.dayIndexGlobal}`);

  // Direct impact comparison — the exact function under change.
  const impact = applyWeeklyTraining(world);
  console.log(`impactHash=${hash(impact)}`);

  // Full-world comparison after several more off-season weeks of training.
  world = advanceDaysFast(world, 42, { autonomous: true });
  console.log(`worldHash=${hash(world)}`);
}
main();
