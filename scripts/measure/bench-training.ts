/**
 * bench-training.ts — median wall-clock for applyWeeklyTraining on a
 * mid-game world. Run before/after the change.
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { applyWeeklyTraining } from "@/engine/training/TrainingService";
import { phase01_week_training } from "@/engine/tick/phases/phase01_week_training";
import { BardEngine } from "@/engine/bard/BardEngine";
import { performance } from "node:perf_hooks";

async function main() {
  await BardEngine.loadDomains();
  let world = generateInitialWorld("bolt-profile-v1");
  world = { ...world, playerHeyaId: world.heyas.keys().next().value };
  world = advanceDaysFast(world, 300, { autonomous: true });
  console.log(`rikishi=${world.rikishi.size} heyas=${world.heyas.size}`);

  const bench = (label: string, fn: () => unknown, n = 30) => {
    for (let i = 0; i < 5; i++) fn(); // warmup
    const samples: number[] = [];
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      fn();
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const p50 = samples[Math.floor(n / 2)];
    const mean = samples.reduce((s, v) => s + v, 0) / n;
    console.log(`${label}: p50=${p50.toFixed(2)}ms mean=${mean.toFixed(2)}ms n=${n}`);
  };

  bench("applyWeeklyTraining", () => applyWeeklyTraining(world));
  bench("phase01_week_training", () => phase01_week_training(world));
}
main();
