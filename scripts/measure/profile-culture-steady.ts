/**
 * profile-culture-steady.ts
 * =========================
 * CPU-profiling target for the steady-state off-season cultural hot path.
 * Intentionally small: generate one world, hold it in interim, warm two weeks,
 * then advance several more weeks so profilers capture the steady weekly path.
 *
 * Run: NODE_OPTIONS="--cpu-prof --cpu-prof-dir=/tmp/basho-prof" npx tsx scripts/measure/profile-culture-steady.ts
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { WorldState } from "@/engine/types/world";

async function main(): Promise<void> {
  await BardEngine.loadDomains();
  const generated = generateInitialWorld("culture-profile-steady");
  let world: WorldState = {
    ...generated,
    cyclePhase: "interim",
    runtime: { ...generated.runtime, interimDaysRemaining: 90, postBashoDays: undefined },
  };
  for (let i = 0; i < 14; i += 1) world = advanceOneDay(world);
  for (let i = 0; i < 35; i += 1) world = advanceOneDay(world);
  console.log(`profile complete: day=${world.dayIndexGlobal}`);
}

if (import.meta.main) await main();
