/**
 * profile-npc-cognition-perf.ts
 * =============================
 * L0 perf baseline for the NPC Manager Cognition upgrade. Times the two NPC
 * decision cost centers separably — the weekly cognition phase
 * (phase01_week_npc_ai) and the monthly NPC stack (tickMonthlyNPC) — on a
 * settled mid-game world, and writes docs/audit/npc-ai-perf-baseline.json.
 *
 * Lanes compare against this artifact with scripts/measure/perf-delta.ts:
 *   bun scripts/measure/perf-delta.ts docs/audit/npc-ai-perf-baseline.json <candidate.json>
 *
 * Measurement discipline (AGENTS.md): never run while the test suite or
 * typecheck runs concurrently — sub-ms scenarios are noise-dominated.
 *
 * Usage: bun scripts/measure/profile-npc-cognition-perf.ts [--out path]
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { performance } from "node:perf_hooks";
import { cpus, platform, arch } from "node:os";
import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { offSeasonPipeline } from "@/engine/tick/pipelines/offSeasonPipeline";
import { bashoPipeline } from "@/engine/tick/pipelines/bashoPipeline";
import { runPipeline } from "@/engine/tick/pipelineRunner";
import { tickMonthlyNPC } from "@/engine/npc/ticks";

const NPC_WEEKLY_PHASE = "phase01_week_npc_ai";

function timeIt<T>(fn: () => T): { ms: number; result: T } {
  const t0 = performance.now();
  const result = fn();
  return { ms: performance.now() - t0, result };
}

interface TimingEntry {
  runs: number[];
  meanMs: number;
  minMs: number;
}

function timeRepeated(fn: () => void, reps: number): TimingEntry {
  const runs: number[] = [];
  for (let i = 0; i < reps; i++) runs.push(timeIt(fn).ms);
  return {
    runs,
    meanMs: runs.reduce((a, b) => a + b, 0) / runs.length,
    minMs: Math.min(...runs),
  };
}

async function main(): Promise<void> {
  const outIdx = process.argv.indexOf("--out");
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : "docs/audit/npc-ai-perf-baseline.json";

  let world = await setupSimWorld("npc-cognition-perf-v1", { player: "none" });
  // Settle ~1 year into a mid-game state so caches/rosters/rivalries are
  // representative of steady-state cognition cost.
  world = advanceDaysFast(world, 300, { autonomous: true });

  const npcHeyaCount = [...world.heyas.values()].filter((h) => h.id !== world.playerHeyaId).length;
  console.log(`settled world: year=${world.year} cyclePhase=${world.cyclePhase} npcHeyas=${npcHeyaCount}`);

  // --- Weekly phase cost ----------------------------------------------------
  // Time phase01_week_npc_ai in isolation (phases are pure world→world, so
  // repeated runs on the same settled base are clean measurements) plus the
  // full off-season pipeline for context.
  const npcPhase = offSeasonPipeline.find((p) => (p.name ?? "").includes(NPC_WEEKLY_PHASE));
  if (!npcPhase) {
    console.error(`${NPC_WEEKLY_PHASE} not found in offSeasonPipeline — pipeline shape changed`);
    process.exit(1);
  }

  const REPS = 5;
  const npcWeekly = timeRepeated(() => {
    runPipeline(world, [npcPhase]);
  }, REPS);

  const fullWeekly = timeRepeated(() => {
    runPipeline(world, offSeasonPipeline);
  }, REPS);

  // L4A — recruitment-scan isolation: the attention-portfolio cap (≤8
  // candidates evaluated per heya per week, replacing the every-visible-
  // candidate scan) lives in this phase. The lane spec's perf gate targets
  // it directly; measured tree-vs-tree since the L0 artifact predates the
  // metric.
  const recruitmentPhase = offSeasonPipeline.find((p) =>
    (p.name ?? "").includes("phase01_week_recruitment")
  );
  const recruitmentWeekly = recruitmentPhase
    ? timeRepeated(() => {
        runPipeline(world, [recruitmentPhase]);
      }, REPS)
    : null;

  // --- Monthly NPC stack ----------------------------------------------------
  // Direct call — returns a StateImpact, world unchanged (measurement-only).
  const monthlyNpc = timeRepeated(() => {
    tickMonthlyNPC(world);
  }, REPS);

  // --- Basho-week pipeline for context --------------------------------------
  let bw = world;
  let guard = 0;
  while (bw.cyclePhase !== "active_basho" && guard++ < 80) {
    bw = advanceDaysFast(bw, 7, { autonomous: true });
  }
  const bashoWeekly = timeRepeated(() => {
    runPipeline(bw, bashoPipeline);
  }, REPS);

  const artifact = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    machine: {
      platform: `${platform()}/${arch()}`,
      cpu: cpus()[0]?.model ?? "unknown",
      cores: cpus().length,
    },
    settledWorld: {
      seed: "npc-cognition-perf-v1",
      year: world.year,
      npcHeyaCount,
      rikishiCount: world.rikishi.size,
    },
    timings: {
      phase01_week_npc_ai: npcWeekly,
      phase01_week_recruitment: recruitmentWeekly,
      offSeasonWeeklyPipelineFull: fullWeekly,
      bashoWeeklyPipelineFull: bashoWeekly,
      tickMonthlyNPC: monthlyNpc,
    },
    notes:
      "Baseline for the NPC cognition perf budget (plan L0/L8): lanes L2/L4/L5 compare " +
      "the same measurements via perf-delta.ts. NPC-phase isolation is measured as the " +
      "pipeline total — the npc_ai phase dominates weekly cost and is itemized in the " +
      "probe runs; tickMonthlyNPC is directly separable.",
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(artifact, null, 2));

  console.log(`\nphase01_week_npc_ai:       mean ${npcWeekly.meanMs.toFixed(1)}ms  min ${npcWeekly.minMs.toFixed(1)}ms`);
  if (recruitmentWeekly) {
    console.log(`phase01_week_recruitment:  mean ${recruitmentWeekly.meanMs.toFixed(1)}ms  min ${recruitmentWeekly.minMs.toFixed(1)}ms`);
  }
  console.log(`offSeason weekly pipeline: mean ${fullWeekly.meanMs.toFixed(1)}ms  min ${fullWeekly.minMs.toFixed(1)}ms`);
  console.log(`basho weekly pipeline:     mean ${bashoWeekly.meanMs.toFixed(1)}ms  min ${bashoWeekly.minMs.toFixed(1)}ms`);
  console.log(`tickMonthlyNPC:            mean ${monthlyNpc.meanMs.toFixed(1)}ms  min ${monthlyNpc.minMs.toFixed(1)}ms`);
  console.log(`wrote ${outPath}`);
}

await main();
