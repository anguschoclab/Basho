import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { BardEngine } from "@/engine/bard/BardEngine";

// count rng constructions per day by monkeypatching seedrandom's call sites:
// instrument via the rng module counters instead — simplest: count seed-string
// hashing by wrapping rngForWorld/rngFromSeed is invasive; instead measure the
// share of day cost in construction indirectly: compare a normal day cost to
// the measured flat ~14.5ms and multiply by construction rate observed in a
// sampling profile. Lightweight proxy: count rngFromSeed/rngForWorld invocations
// with a prototype-free counter injected through module state.
const rngMod = await import("@/engine/core/rng");
let constructions = 0;
const origForWorld = rngMod.rngForWorld;
const origFromSeed = rngMod.rngFromSeed;
// @ts-expect-error test instrumentation
if (rngMod.__setConstructionCounter) rngMod.__setConstructionCounter(() => constructions++);
await BardEngine.loadDomains();
let world: any = generateInitialWorld("probe-rng-vol");
world = { ...world, playerHeyaId: world.heyas.keys().next().value };
// measure boundary vs non-boundary day cost across a year boundary
const samples: { day: number; ms: number; boundary: boolean }[] = [];
for (let d = 0; d < 400; d++) {
  const before = world.dayIndexGlobal;
  const t = performance.now();
  world = advanceOneDay(world);
  const ms = performance.now() - t;
  const month = Math.floor((before % 360) / 30);
  const dayInMonth = before % 30;
  samples.push({ day: before, ms, boundary: dayInMonth === 0 || before % 360 === 0 });
}
const nonB = samples.filter((s) => !s.boundary).map((s) => s.ms);
const b = samples.filter((s) => s.boundary).map((s) => s.ms);
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`non-boundary avg ${avg(nonB).toFixed(2)}ms (n=${nonB.length})`);
console.log(`boundary   avg ${b.length ? avg(b).toFixed(2) : "n/a"}ms (n=${b.length})`);
const sortedB = [...b].sort((x, y) => x - y);
if (sortedB.length > 4) console.log(`boundary first-vs-last half: ${avg(sortedB.slice(0, Math.floor(sortedB.length/2))).toFixed(2)} vs ${avg(sortedB.slice(Math.floor(sortedB.length/2))).toFixed(2)}`);
