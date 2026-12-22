/** Snapshot size + capture cost measurement. */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { resolveBout } from "@/engine/bout/boutResolver";
import type { BashoState } from "@/engine/types/basho";
import { captureNarrativeSnapshot } from "@/engine/bout/narrativeSnapshot";
import type { BoutContext } from "@/engine/bout/boutPhysics";

let world = generateInitialWorld("size-probe");
for (let i = 0; i < 60 && world.cyclePhase !== "active_basho"; i++) world = advanceOneDay(world);
const basho = world.competition.basho as BashoState;
const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured).filter((r) => r.division === "makuuchi");

const sizes: Array<{ snap: number; pbp: number }> = [];
const N = 20;
const t0 = performance.now();
for (let n = 0; n < N; n++) {
  const east = roster[(n * 2) % roster.length];
  const west = roster[(n * 2 + 1) % roster.length];
  const bout = { id: `sz-${n}`, rikishiEastId: east.id, rikishiWestId: west.id, day: 5 } as BoutContext;
  const { result } = resolveBout(bout, east, west, basho, undefined, world);
  const snapBytes = JSON.stringify(captureNarrativeSnapshot(result, east, west, basho, world)).length;
  const pbpBytes = JSON.stringify(result.pbpLines ?? []).length;
  sizes.push({ snap: snapBytes, pbp: pbpBytes });
}
const totalMs = performance.now() - t0;
const avgSnap = sizes.reduce((a, s) => a + s.snap, 0) / sizes.length;
const avgPbp = sizes.reduce((a, s) => a + s.pbp, 0) / sizes.length;
const maxSnap = Math.max(...sizes.map((s) => s.snap));
console.log(`avg snapshot: ${Math.round(avgSnap)} bytes | max ${maxSnap} | avg pbpLines: ${Math.round(avgPbp)} bytes`);
console.log(`ratio snap/pbp: ${(avgSnap / Math.max(avgPbp, 1)).toFixed(2)}`);
console.log(`resolveBout+capture total: ${(totalMs / N).toFixed(2)}ms per bout`);
// per-basho projection: ~600 sekitori bouts per basho day * 15 days across divisions — say 40+32+... use realistic count
console.log(`per-basho projection (estimate 650 bouts): snapshot adds ~${Math.round((avgSnap * 650) / 1024)}kB serialized`);
