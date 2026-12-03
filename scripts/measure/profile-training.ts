/**
 * profile-training.ts — drill into phase01_week_training internals.
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { TrainingService } from "@/engine/training/TrainingService";
import { BloodlineService } from "@/engine/legacy/BloodlineService";
import { applyMentorshipBonuses } from "@/engine/training/MentorshipService";
import { applyWeeklySparring } from "@/engine/training/SparringService";
import { applyWeeklyDegeiko } from "@/engine/training/DegeikoService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { sequenceImpacts, mergeImpacts } from "@/engine/core/impactMerge";
import { EntityCollection } from "@/engine/core/EntityCollection";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { WorldState } from "@/engine/types/world";
import { performance } from "node:perf_hooks";

function t<T>(label: string, fn: () => T): T {
  const t0 = performance.now();
  const r = fn();
  console.log(`  ${(performance.now() - t0).toFixed(2).padStart(8)}ms  ${label}`);
  return r;
}

async function main() {
  await BardEngine.loadDomains();
  let world = generateInitialWorld("bolt-profile-v1");
  world = { ...world, playerHeyaId: world.heyas.keys().next().value };
  world = advanceDaysFast(world, 300, { autonomous: true });
  console.log(`rikishi=${world.rikishi.size} heyas=${world.heyas.size} phase=${world.cyclePhase}`);

  for (let iter = 0; iter < 3; iter++) {
    console.log(`\n=== iter ${iter} ===`);
    // Each producer alone (against the same base world)
    t("TrainingService.applyWeeklyTraining", () => TrainingService.applyWeeklyTraining(world));
    t("BloodlineService.applyHeritageBonus", () => BloodlineService.applyHeritageBonus(world));
    t("applyMentorshipBonuses", () => applyMentorshipBonuses(world));
    t("applyWeeklySparring", () => applyWeeklySparring(world));
    t("applyWeeklyDegeiko", () => applyWeeklyDegeiko(world));

    const { impacts, world: w0 } = t("sequenceImpacts(5)", () =>
      sequenceImpacts(world, [
        (w: WorldState) => TrainingService.applyWeeklyTraining(w),
        (w: WorldState) => BloodlineService.applyHeritageBonus(w),
        (w: WorldState) => applyMentorshipBonuses(w),
        (w: WorldState) => applyWeeklySparring(w),
        (w: WorldState) => applyWeeklyDegeiko(w),
      ])
    );

    const active = t("getActiveRikishi", () => EntityCollection.getActiveRikishi(w0));
    console.log(`    active=${active.length}`);
    t("resolveImpacts(w0, [dummy 1 impact])", () => resolveImpacts(w0, impacts.slice(0, 1)));
    t("mergeImpacts(all)", () => mergeImpacts(impacts));
  }
}
main();
