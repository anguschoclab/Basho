// bench-autosim-hash.ts — cross-version verification + timing harness.
// Built for the Commit-13 rivalry dead-write elimination; reusable for any
// engine change that claims semantic preservation.
// Runs a 1-year autosim, prints wall time, full-serialization hash, and a
// hash with the event log stripped (event ids embed log positions, so they
// noise-shift across the dedup edit even when semantics are identical).
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { createHash } from "crypto";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const t0 = Date.now();
let world = generateInitialWorld("c13-verify-v1");
world = { ...world, playerHeyaId: undefined };
const result = runAutoSim(world, {
  duration: { type: "years", count: 1 },
  stopConditions: [],
  verbosity: "minimal",
  delegationPolicy: "balanced",
  observerMode: true,
});
const wall = (Date.now() - t0) / 1000;
const serialized = SerializationService.serializeWorld(result.finalWorld);
const full = JSON.stringify(serialized);
const clone = JSON.parse(full);
if (clone.narrative?.events) {
  delete clone.narrative.events;
}
if (clone.events) delete clone.events;
const stripped = JSON.stringify(clone);
// event-canonical: same stream with position-dependent ids stripped
type EvRecord = Record<string, unknown> & { id?: string; causalEventId?: string };
const narr = (result.finalWorld as { narrative?: { events?: { log?: EvRecord[] } } }).narrative;
const evts = (narr?.events?.log ?? []).map((e) => {
  const { id: _id, causalEventId: _cid, ...rest } = e;
  return rest;
});
const evCanon = JSON.stringify(evts);
const rsNarr = (result.finalWorld as { narrative?: { rivalriesState?: { pairs?: Record<string, unknown> } } }).narrative;
const pairs = rsNarr?.rivalriesState?.pairs ?? {};
console.log(`wall: ${wall.toFixed(1)}s`);
console.log(`hash-full:     ${createHash("sha256").update(full).digest("hex").slice(0, 32)}  bytes=${full.length}`);
console.log(`hash-noevents: ${createHash("sha256").update(stripped).digest("hex").slice(0, 32)}`);
console.log(`hash-eventscanon: ${createHash("sha256").update(evCanon).digest("hex").slice(0, 32)} count=${evts.length}`);
const evSorted = JSON.stringify([...evts].map((e) => JSON.stringify(e)).sort());
console.log(`hash-evsorted: ${createHash("sha256").update(evSorted).digest("hex").slice(0, 32)}`);
import { writeFileSync } from "fs";
writeFileSync(process.env.EVDUMP ?? "/tmp/evdump.json", JSON.stringify(evts));
console.log(`pairs: ${Object.keys(pairs).length}`);
