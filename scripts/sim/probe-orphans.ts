/**
 * probe-orphans.ts — find who orphans rikishi (heyaId → missing heya).
 *
 * v5 diagnostic: 53 orphans spawn at the first merger wave (~Y3), then
 * drain to 4 as they retire. The merger union fix transfers roster
 * rikishi — this probe catches whoever's left and reports the dead
 * heya's closure record (mergedInto / closureReason) plus the rikishi's
 * state (division, custody, kyujo, banzukeGai) to identify the path.
 *
 * Usage: bun scripts/sim/probe-orphans.ts [years=6]
 */
import { primitiveText } from "@/engine/utils/formatters";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";

const years = parseInt(process.argv[2] ?? "6", 10);
console.warn = () => {};
let world = generateInitialWorld("probe-orphans");
world = { ...world, playerHeyaId: undefined };

const reported = new Set<string>();

for (let y = 0; y < years; y++) {
  world = runAutoSim(world, {
    duration: { type: "years", count: 1 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  }).finalWorld;
  const orphans = [...world.rikishi.values()].filter(
    (r) => !r.isRetired && r.heyaId && !world.heyas.has(r.heyaId)
  );
  const fresh = orphans.filter((r) => !reported.has(r.id));
  console.log(
    `yr ${world.year}: orphans=${orphans.length}` + (fresh.length ? ` (+${fresh.length} new)` : "")
  );
  for (const r of fresh) {
    reported.add(r.id);
    const closed = world.closedHeyas?.get(r.heyaId);
    const rx = r as unknown as Record<string, unknown>;
    console.log(
      `  ORPHAN ${r.id} "${r.shikona}" heyaId=${r.heyaId}` +
        ` div=${r.division} kyujo=${r.isKyujo ?? false}` +
        ` custody=${primitiveText(rx.inCustodyOf) || "—"} joined=${primitiveText(r.joinedHeyaDate)}` +
        ` | dead-heya record: ${closed ? `mergedInto=${closed.mergedInto} reason=${closed.closureReason} roster_n=${closed.rikishiIds?.length ?? "?"}` : "NO closedHeyas entry"}`
    );
  }
}
console.log(`done — ${reported.size} unique orphans across ${years} years`);
