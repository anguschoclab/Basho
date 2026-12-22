/**
 * probe-minimal-patch-upside.ts
 * =============================
 * What-if experiment for the D6 step-4 resolver decision: measures the
 * wall-clock upside of converting `phase01_daily_welfare` from full-object
 * patches (`const next = { ...r }; …; updateRikishi(id, next)` — ~188 leaves
 * per rikishi per day, 98.9% no-op per probe-write-volume.ts) to mutation-
 * surface-only patches (the 5 keys the phase can ever change: descriptor,
 * weight, stats, fatigue, condition).
 *
 * Methodology mirrors measure-culture-overhead.ts: archive HEAD, overlay
 * uncommitted worktree changes, copy the tree, patch the copy. Both trees
 * are same-source, so nothing else can confound the delta. Two gates:
 *
 *   1. SEMANTIC-EQUIVALENCE GATE (must pass or the experiment is invalid):
 *      same seed advanced through both engines for a multi-week horizon must
 *      produce byte-identical canonical serializations. Minimal patches are
 *      content-equivalent by construction (unwritten leaves merged to the
 *      same values), so any divergence means the mutation-surface analysis
 *      missed a write.
 *   2. Paired interleaved timing of the steady-offseason-week fixture, same
 *      preparation as the culture harness.
 *
 * Measurement-only — never touches the real working tree.
 *
 * Run: bun scripts/measure/probe-minimal-patch-upside.ts [--weekly-runs=20]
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

interface EngineImpl {
  generateInitialWorld: (seed: string) => unknown;
  advanceOneDay: (world: unknown) => unknown;
}

function numericArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const arg = process.argv.find((value) => value.startsWith(prefix));
  if (!arg) return fallback;
  const parsed = Number(arg.slice(prefix.length));
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`Invalid ${name}: ${arg}`);
  return Math.floor(parsed);
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.floor(sorted.length * p)] ?? sorted[sorted.length - 1] ?? 0;
}

function stats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    p50: percentile(sorted, 0.5),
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

/**
 * Patch the copied tree's welfare phase to emit mutation-surface-only
 * patches. The mutation surface was enumerated by direct read of the phase:
 * exactly descriptor/weight/stats/fatigue/condition are ever assigned on
 * the clone — every other leaf in the full-object patch is a same-value
 * rewrite. Semantic content of the resolved state is unchanged; only the
 * patch breadth (and thus merge traversal/allocation cost) differs.
 */
function applyMinimalPatchVariant(root: string): void {
  const phasePath = join(root, "src/engine/tick/phases/phase01_daily_welfare.ts");
  const source = readFileSync(phasePath, "utf8");
  const before = "    builder.updateRikishi(id, next);";
  const after = `    builder.updateRikishi(id, {
      descriptor: next.descriptor,
      weight: next.weight,
      stats: next.stats,
      fatigue: next.fatigue,
      condition: next.condition,
    } as Parameters<typeof builder.updateRikishi>[1]);`;
  if (!source.includes(before))
    throw new Error("minimal-patch experiment target missing in welfare phase");
  writeFileSync(phasePath, source.replace(before, after));
}

async function importEngine(root: string): Promise<EngineImpl & {
  serializeWorld: (world: unknown) => unknown;
}> {
  const url = (rel: string) => pathToFileURL(join(root, rel)).href;
  const [generation, tick, bard, serialization] = await Promise.all([
    import(url("src/engine/generation/WorldFactory.ts")),
    import(url("src/engine/tick/tickDaily.ts")),
    import(url("src/engine/bard/BardEngine.ts")),
    import(url("src/engine/persistence/SerializationService.ts")),
  ]);
  await bard.BardEngine.loadDomains();
  return {
    generateInitialWorld: generation.generateInitialWorld,
    advanceOneDay: tick.advanceOneDay,
    serializeWorld: (world) => serialization.SerializationService.serializeWorld(world),
  };
}

function prepareInterimWorld(engine: EngineImpl, seed: string): unknown {
  const generated = engine.generateInitialWorld(seed) as {
    cyclePhase: string;
    runtime: Record<string, unknown>;
  };
  let world = {
    ...generated,
    cyclePhase: "interim",
    runtime: {
      ...generated.runtime,
      interimDaysRemaining: 60,
      postBashoDays: undefined,
    },
  };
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

async function main(): Promise<void> {
  const weeklyRuns = numericArg("weekly-runs", 20);
  const scratch = mkdtempSync(join(tmpdir(), "minimal-patch-upside-"));
  const head = git(["rev-parse", "HEAD"]);
  console.log(`minimal-patch upside experiment at ${head.slice(0, 9)} (scratch: ${scratch})`);

  // 1. Archive HEAD into the control tree, overlay worktree changes.
  const controlRoot = join(scratch, "control");
  const archivePath = join(scratch, "head.tar");
  execFileSync("git", ["archive", "-o", archivePath, "HEAD"], { cwd: repoRoot });
  extractHeadArchive(controlRoot, archivePath);
  const overlaid = overlayWorktreeChanges(controlRoot);
  const engineOverlays = overlaid.filter((f) => f.startsWith("src/"));
  if (engineOverlays.length > 0) {
    console.log(`note: engine-source overlays present: ${engineOverlays.join(", ")}`);
  }

  // 2. Copy control tree → variant tree, apply the minimal-patch variant.
  const variantRoot = join(scratch, "variant");
  cpSync(controlRoot, variantRoot, {
    recursive: true,
    verbatimSymlinks: true,
    dereference: false,
  });
  applyMinimalPatchVariant(variantRoot);

  const control = await importEngine(controlRoot);
  const variant = await importEngine(variantRoot);

  // 3. SEMANTIC-EQUIVALENCE GATE — byte-identical canonical serialization
  //    after a multi-week horizon through both engines.
  const gateSeed = "minimal-patch-equivalence-gate";
  let controlWorld = prepareInterimWorld(control, gateSeed);
  let variantWorld = prepareInterimWorld(variant, gateSeed);
  for (let i = 0; i < 28; i += 1) {
    controlWorld = control.advanceOneDay(controlWorld);
    variantWorld = variant.advanceOneDay(variantWorld);
  }
  const controlSerialization = JSON.stringify(control.serializeWorld(controlWorld));
  const variantSerialization = JSON.stringify(variant.serializeWorld(variantWorld));
  if (controlSerialization !== variantSerialization) {
    let idx = 0;
    while (
      idx < Math.min(controlSerialization.length, variantSerialization.length) &&
      controlSerialization[idx] === variantSerialization[idx]
    )
      idx++;
    console.error(`EQUIVALENCE GATE FAILED — divergence at byte ${idx}:`);
    console.error(`  control: ...${controlSerialization.slice(Math.max(0, idx - 80), idx + 80)}...`);
    console.error(`  variant: ...${variantSerialization.slice(Math.max(0, idx - 80), idx + 80)}...`);
    console.error("The mutation-surface analysis missed a write — timing results would be meaningless.");
    rmSync(scratch, { recursive: true, force: true });
    process.exit(1);
  }
  console.log(
    `equivalence gate PASS — 4-week horizon byte-identical (${controlSerialization.length} bytes)`
  );

  // 4. Paired interleaved timing.
  const controlSamples: number[] = [];
  const variantSamples: number[] = [];
  const pairedDeltaMs: number[] = [];
  for (let i = 0; i < weeklyRuns; i += 1) {
    const seed = `minimal-patch-week-${i}`;
    let controlMs: number;
    let variantMs: number;
    if (i % 2 === 0) {
      controlMs = timeSteadyOffseasonWeek(control, seed);
      variantMs = timeSteadyOffseasonWeek(variant, seed);
    } else {
      variantMs = timeSteadyOffseasonWeek(variant, seed);
      controlMs = timeSteadyOffseasonWeek(control, seed);
    }
    controlSamples.push(controlMs);
    variantSamples.push(variantMs);
    pairedDeltaMs.push(controlMs - variantMs);
  }
  const controlStats = stats(controlSamples);
  const variantStats = stats(variantSamples);
  const deltaStats = stats(pairedDeltaMs);

  console.log(`\n=== minimal-patch upside: steady offseason week, ${weeklyRuns} paired runs ===`);
  console.log(
    `control p50 ${round1(controlStats.p50)}ms vs variant p50 ${round1(variantStats.p50)}ms — ` +
      `reduction at p50 ${round1(((controlStats.p50 - variantStats.p50) / controlStats.p50) * 100)}%`
  );
  console.log(
    `median paired delta ${round1(deltaStats.p50)}ms ` +
      `(${round1((deltaStats.p50 / controlStats.p50) * 100)}% of control week), ` +
      `mean paired delta ${round1(deltaStats.mean)}ms`
  );
  console.log(
    `environment: ${platform()}/${arch()} ${cpus()[0]?.model ?? "unknown"} — absolute ms are machine-local, paired deltas are the portable signal`
  );

  rmSync(scratch, { recursive: true, force: true });
}

main().catch((err) => {
  console.error("probe-minimal-patch-upside failed:", err);
  process.exit(1);
});
