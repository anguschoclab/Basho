/**
 * measure-culture-overhead.ts
 * ===========================
 * Paired A/B measurement of the runtime cost of the Uranai/culture system.
 *
 * The harness archives HEAD, overlays any uncommitted worktree changes into
 * one isolated source tree, copies that tree, and patches one copy into a
 * culture-ablated variant. It then interleaves control/ablated timings in one
 * process. Pairing and order alternation reduce machine noise; both trees come
 * from the same source so unrelated code cannot confound the delta. The
 * ablation is measurement-only and never touches the real working tree.
 *
 * Run: bun scripts/measure/measure-culture-overhead.ts
 * Smoke: bun scripts/measure/measure-culture-overhead.ts --weekly-runs=2 --basho-runs=1
 */

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, platform, arch, cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const outputPath = join(repoRoot, "docs", "audit", "culture-overhead.json");

interface EngineImpl {
  generateInitialWorld: (seed: string) => unknown;
  advanceOneDay: (world: unknown) => unknown;
  runAutoSim: (world: unknown, opts: Record<string, unknown>) => { finalWorld: unknown };
}

interface ScenarioResult {
  scenario: string;
  runs: number;
  controlP50Ms: number;
  ablatedP50Ms: number;
  controlMeanMs: number;
  ablatedMeanMs: number;
  overheadAtP50Pct: number;
  medianPairedOverheadPct: number;
  meanPairedOverheadPct: number;
  medianPairedDeltaMs: number;
}

function numericArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const arg = process.argv.find((value) => value.startsWith(prefix));
  if (!arg) return fallback;
  const parsed = Number(arg.slice(prefix.length));
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`Invalid ${name}: ${arg}`);
  return Math.floor(parsed);
}

function stringArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? fallback;
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.floor(sorted.length * p)] ?? sorted[sorted.length - 1] ?? 0;
}

function stats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    p50: percentile(sorted, 0.5),
    p99: percentile(sorted, 0.99),
    mean: samples.reduce((sum, value) => sum + value, 0) / Math.max(1, samples.length),
  };
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function git(args: string[], cwd = repoRoot): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function extractHeadArchive(destination: string, archivePath: string): void {
  mkdirSync(destination, { recursive: true });
  execFileSync("tar", ["-xf", archivePath, "-C", destination]);
  symlinkSync(join(repoRoot, "node_modules"), join(destination, "node_modules"), "dir");
}

function nullSeparatedGit(args: string[]): string[] {
  const output = execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  return output.split("\0").filter((path) => path.length > 0);
}

function overlayWorktreeChanges(destination: string): string[] {
  const tracked = nullSeparatedGit(["diff", "--name-only", "--no-renames", "-z", "HEAD"]);
  const untracked = nullSeparatedGit(["ls-files", "--others", "--exclude-standard", "-z"]);
  const changed = [...new Set([...tracked, ...untracked])];
  for (const relativePath of changed) {
    const source = join(repoRoot, relativePath);
    const target = join(destination, relativePath);
    if (existsSync(source)) {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target);
    } else {
      rmSync(target, { force: true });
    }
  }
  return changed;
}

function replaceOnce(path: string, before: string, after: string): void {
  const source = readFileSync(path, "utf8");
  if (!source.includes(before))
    throw new Error(`Ablation patch target missing in ${path}: ${before.slice(0, 100)}`);
  writeFileSync(path, source.replace(before, after));
}

/** Patch the copied tree into a culture-ablated measurement variant. */
function ablateCultureTree(root: string, groups: Set<string>): void {
  if (groups.has("daily"))
    writeFileSync(
      join(root, "src/engine/tick/phases/phase01_culture_date.ts"),
      `import { createEmptyImpact } from "@/engine/core/StateImpact";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";

export function phase01_culture_date(world: WorldState): StateImpact {
  void world;
  return createEmptyImpact({ source: "perf-ablation.culture-date" });
}
`
    );

  if (groups.has("interactions"))
    replaceOnce(
      join(root, "src/engine/uranai/interactionResponses.ts"),
      "): void {\n  const aPid = a.personId;",
      "): void {\n  return;\n  const aPid = a.personId;"
    );
  if (groups.has("interactions"))
    replaceOnce(
      join(root, "src/engine/uranai/interactionResponses.ts"),
      "export function queueStaffServiceResponses(\n  builder: ImpactBuilder,\n  world: WorldState,\n  heyaId: string\n): void {\n",
      "export function queueStaffServiceResponses(\n  builder: ImpactBuilder,\n  world: WorldState,\n  heyaId: string\n): void {\n  return;\n"
    );

  if (groups.has("effects"))
    replaceOnce(
      join(root, "src/engine/uranai/effectApplication.ts"),
      "export function applyCulturalBoutEffect(world: WorldState | undefined, rikishi: Rikishi): Rikishi {\n",
      "export function applyCulturalBoutEffect(world: WorldState | undefined, rikishi: Rikishi): Rikishi {\n  return rikishi;\n"
    );
  if (groups.has("effects"))
    replaceOnce(
      join(root, "src/engine/uranai/effectApplication.ts"),
      "export function culturalTrainingMultiplier(world: WorldState, rikishi: Rikishi): number {\n",
      "export function culturalTrainingMultiplier(world: WorldState, rikishi: Rikishi): number {\n  return 1;\n"
    );

  if (groups.has("npc"))
    replaceOnce(
      join(root, "src/engine/npc/agents/CulturalAgent.ts"),
      "export function spawnCulturalAgent(ctx: CulturalAgentContext): CulturalAgentResult {\n",
      "export function spawnCulturalAgent(ctx: CulturalAgentContext): CulturalAgentResult {\n  return { shouldAct: false, reasoning: [] };\n"
    );

  if (groups.has("narrative"))
    replaceOnce(
      join(root, "src/engine/uranai/narrativeReadings.ts"),
      "): CulturalReading | undefined {\n",
      "): CulturalReading | undefined {\n  return undefined;\n"
    );
}

async function importEngine(root: string): Promise<EngineImpl> {
  const url = (rel: string) => pathToFileURL(join(root, rel)).href;
  const [generation, tick, autosim, bard] = await Promise.all([
    import(url("src/engine/generation/WorldFactory.ts")),
    import(url("src/engine/tick/tickDaily.ts")),
    import(url("src/engine/simulation/AutoSimService.ts")),
    import(url("src/engine/bard/BardEngine.ts")),
  ]);
  await bard.BardEngine.loadDomains();
  return {
    generateInitialWorld: generation.generateInitialWorld,
    advanceOneDay: tick.advanceOneDay,
    runAutoSim: autosim.runAutoSim,
  };
}

function prepareInterimWorld(engine: EngineImpl, seed: string): unknown {
  const generated = engine.generateInitialWorld(seed) as {
    cyclePhase: string;
    runtime: Record<string, unknown>;
  };
  // Hold the world in a long interim so the measured week is a genuine
  // training/staff week rather than the opening basho transition. Worldgen
  // otherwise enters hatsu almost immediately, which means the first bench
  // week never exercises the interaction-completion paths being measured.
  let world = {
    ...generated,
    cyclePhase: "interim",
    runtime: {
      ...generated.runtime,
      interimDaysRemaining: 60,
      postBashoDays: undefined,
    },
  };
  // Two untimed setup weeks establish sparring/mentor assignments and complete
  // the first interaction week. The next timed week is therefore steady-state:
  // per-person compatibility profiles are already warm, while completions,
  // staff service, cultural expiry/receipts, NPC cultural evaluation, and
  // training multipliers all fire again.
  for (let i = 0; i < 14; i += 1) world = engine.advanceOneDay(world) as typeof world;
  return world;
}

function collectGarbage(): void {
  (globalThis as { Bun?: { gc?: (full?: boolean) => void } }).Bun?.gc?.(true);
}

function timeSteadyOffseasonWeek(engine: EngineImpl, seed: string): number {
  let world = prepareInterimWorld(engine, seed);
  collectGarbage();
  const t0 = performance.now();
  for (let i = 0; i < 7; i += 1) world = engine.advanceOneDay(world);
  return performance.now() - t0;
}

function timeAutosimBasho(engine: EngineImpl, seed: string): number {
  const world = engine.generateInitialWorld(seed);
  collectGarbage();
  const t0 = performance.now();
  engine.runAutoSim(world, {
    duration: { type: "basho", count: 1 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  return performance.now() - t0;
}

function measureScenario(
  scenario: string,
  runs: number,
  control: EngineImpl,
  ablated: EngineImpl,
  timed: (engine: EngineImpl, seed: string) => number
): ScenarioResult {
  const controlSamples: number[] = [];
  const ablatedSamples: number[] = [];
  const pairedDeltaMs: number[] = [];
  const pairedOverheadPct: number[] = [];

  for (let i = 0; i < runs; i += 1) {
    const seed = `culture-overhead-${scenario}-${i}`;
    let controlMs: number;
    let ablatedMs: number;
    if (i % 2 === 0) {
      controlMs = timed(control, seed);
      ablatedMs = timed(ablated, seed);
    } else {
      ablatedMs = timed(ablated, seed);
      controlMs = timed(control, seed);
    }
    controlSamples.push(controlMs);
    ablatedSamples.push(ablatedMs);
    const delta = controlMs - ablatedMs;
    pairedDeltaMs.push(delta);
    pairedOverheadPct.push((delta / controlMs) * 100);
  }

  const controlStats = stats(controlSamples);
  const ablatedStats = stats(ablatedSamples);
  const deltaStats = stats(pairedDeltaMs);
  const pctStats = stats(pairedOverheadPct);
  return {
    scenario,
    runs,
    controlP50Ms: round1(controlStats.p50),
    ablatedP50Ms: round1(ablatedStats.p50),
    controlMeanMs: round1(controlStats.mean),
    ablatedMeanMs: round1(ablatedStats.mean),
    overheadAtP50Pct: round1(((controlStats.p50 - ablatedStats.p50) / controlStats.p50) * 100),
    medianPairedOverheadPct: round1(pctStats.p50),
    meanPairedOverheadPct: round1(pctStats.mean),
    medianPairedDeltaMs: round1(deltaStats.p50),
  };
}

async function main(): Promise<void> {
  const weeklyRuns = numericArg("weekly-runs", 20);
  const bashoRuns = numericArg("basho-runs", 6);
  const ablationGroups = new Set(
    stringArg("ablate", "daily,interactions,effects,npc,narrative").split(",").filter(Boolean)
  );
  const head = git(["rev-parse", "HEAD"]);
  const tempRoot = mkdtempSync(join(tmpdir(), "basho-culture-overhead-"));

  try {
    const archivePath = join(tempRoot, "head.tar");
    const controlRoot = join(tempRoot, "control");
    const ablatedRoot = join(tempRoot, "ablated");
    execFileSync("git", ["archive", "--format=tar", `--output=${archivePath}`, "HEAD"], {
      cwd: repoRoot,
    });
    extractHeadArchive(controlRoot, archivePath);
    const overlaidFiles = overlayWorktreeChanges(controlRoot);
    cpSync(controlRoot, ablatedRoot, { recursive: true, verbatimSymlinks: true });
    ablateCultureTree(ablatedRoot, ablationGroups);

    const [control, ablated] = await Promise.all([
      importEngine(controlRoot),
      importEngine(ablatedRoot),
    ]);

    // Warm both module graphs and JIT paths before measuring. These runs are
    // deliberately not sampled.
    timeSteadyOffseasonWeek(control, "culture-overhead-warm-control");
    timeSteadyOffseasonWeek(ablated, "culture-overhead-warm-ablated");

    const results = [];
    if (weeklyRuns > 0)
      results.push(
        measureScenario(
          "steady_offseason_week",
          weeklyRuns,
          control,
          ablated,
          timeSteadyOffseasonWeek
        )
      );
    if (bashoRuns > 0)
      results.push(measureScenario("autosim_basho", bashoRuns, control, ablated, timeAutosimBasho));

    const report = {
      timestamp: new Date().toISOString(),
      commit: head,
      environment: {
        platform: platform(),
        arch: arch(),
        cpu: cpus()[0]?.model ?? "unknown",
      },
      methodology: {
        comparison:
          "same-source control vs culture-ablated copy, paired seeds, alternating execution order; source is HEAD plus any uncommitted worktree overlay",
        overlaidWorktreeFiles: overlaidFiles,
        ablationGroups: [...ablationGroups].sort(),
        ablatedRuntimePaths: [
          "phase01_culture_date",
          "mentor/sparring/degeiko/staff interaction compatibility responses",
          "cultural bout and training effect application",
          "NPC CulturalAgent decisions",
          "cultural-reading interview/press lookups",
        ],
        caveat:
          "Measures marginal runtime cost conditional on canonical person identities still existing. World-generation, serialization memory, and residual civil-date infrastructure costs are outside this ablation. The steady-offseason scenario intentionally uses a long-interim measurement fixture so training/staff interaction completions are actually exercised.",
      },
      results,
    };

    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
    for (const result of results) {
      console.log(
        `${result.scenario}: control p50 ${result.controlP50Ms}ms vs ablated ${result.ablatedP50Ms}ms; ` +
          `overhead at p50 ${result.overheadAtP50Pct}%, median paired ${result.medianPairedOverheadPct}% ` +
          `(median delta ${result.medianPairedDeltaMs}ms, runs=${result.runs})`
      );
    }
    console.log(`Culture-overhead report written to: ${outputPath}`);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  await main();
}
