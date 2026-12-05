// Entity-update volume probe — reads counters accumulated in globalThis by
// temporary instrumentation inside applyEntityUpdates (impactFieldApplication.ts).
//
// To use: instrument the non-nested merge loop of applyEntityUpdates with the
// recipe documented in docs/audit/perf-current.json or the plan file
// (count updates.size per config.impactField into globalThis.__UPDVOL, and the
// no-op ratio into globalThis.__NOOP), run this probe, then restore the file.
// ES module namespaces are frozen — monkey-patching the export does NOT work,
// which is why the instrumentation must live in the source temporarily.
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";

interface UpdVol {
  chains: number;
  entries: number;
  byField: Record<string, number>;
}
interface NoopCount {
  total: number;
  noop: number;
}

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let i = 0; i < 365 * 2; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });

const g = (globalThis as unknown as { __UPDVOL?: UpdVol }).__UPDVOL ?? {
  chains: 0,
  entries: 0,
  byField: {},
};
console.log("chains/yr:", (g.chains / 2).toFixed(0), "entries/yr:", (g.entries / 2).toFixed(0));
const top = Object.entries(g.byField)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8);
console.log("byField/yr:", top.map(([k, v]) => `${k}=${Math.round(v / 2)}`).join(" "));
const n = (globalThis as unknown as { __NOOP?: NoopCount }).__NOOP;
if (n && n.total > 0) {
  console.log("noop-ratio:", ((100 * n.noop) / n.total).toFixed(1) + "%", `(${n.noop}/${n.total})`);
} else {
  console.log("noop-ratio: no instrumentation present — see file header");
}
