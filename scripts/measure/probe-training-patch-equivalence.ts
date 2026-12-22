/**
 * probe-training-patch-equivalence.ts
 * ===================================
 * One-off semantic-equivalence harness for the D6-residual producer-side
 * minimal-patch conversion in MentorshipService.applyMentorshipBonuses and
 * SparringService.applyWeeklySparring (2026-12-22).
 *
 * Method: same fixture as probe-write-volume.ts (genesis world, 14-day
 * warmup, forced long interim so every week is an offseason week — the
 * window where mentorship bleed and sparring growth fire weekly), advanced
 * 4 weeks, then canonical serialization via SerializationService. The
 * minimal-patch conversion is content-equivalent by construction IF the
 * only difference is unwritten self-write leaves (deep-union merge restores
 * them to identical values). The one edge where skipping a write could
 * diverge: the finiteOr(cur, 50) fallback previously NORMALIZED an
 * undefined stat leaf to a defined 50-write; if any real rikishi carries
 * undefined stats leaves, pre/post serializations diverge. Byte-identical
 * output across the paired runs therefore proves both the patch algebra
 * and the undefined-stats edge harmless in practice.
 *
 * Usage pattern (paired):
 *   1. run with the converted producers in the worktree → hash A
 *   2. temporarily restore HEAD versions of the two service files → hash B
 *   3. restore the conversion; byte-identical hashes prove equivalence
 *
 * Run: bun scripts/measure/probe-training-patch-equivalence.ts [--weeks=4] [--seed=write-volume-v1]
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { createHash } from "node:crypto";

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
  const arg = process.argv.find((value) => value.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : fallback;
}

async function main(): Promise<void> {
  const weeks = numericArg("weeks", 4);
  const seed = stringArg("seed", "write-volume-v1");

  let world = await setupSimWorld(seed, { player: "first" });
  world = {
    ...world,
    cyclePhase: "interim",
    interimDaysRemaining: 60 + weeks * 7,
  } as typeof world;

  // Warmup mirroring probe-write-volume.ts so the measured window starts
  // from the same state.
  for (let i = 0; i < 14; i += 1) world = advanceOneDay(world);
  for (let day = 0; day < weeks * 7; day += 1) world = advanceOneDay(world);

  const serialized = JSON.stringify(SerializationService.serializeWorld(world));
  const hash = createHash("sha256").update(serialized).digest("hex");
  console.log(`weeks=${weeks} seed=${seed}`);
  console.log(`serialization bytes: ${serialized.length}`);
  console.log(`sha256: ${hash}`);
}

await main();
