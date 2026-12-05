/**
 * probe-succession.ts — oyakata succession audit over a 25-yr autosim.
 *
 * Answers the two questions the year-snapshot line can't:
 *   1. How many of the ~45 heyas changed ownership (master succession),
 *      split by succession kind: heir takeover, trustee fallback,
 *      board-mandated ouster, founder chair.
 *   2. Is the JSA mandatory-retirement age (65) actually enforced — the
 *      distribution of outgoing-master ages should cluster at 65 with a
 *      jun-toshiyori-expiry tail, not smear past it.
 *
 * Method: diff heya.oyakataId year-over-year. A change where the heya
 * survives = ownership change; a change to an `oyakata_trustee_*` id =
 * the no-heir fallback path. Retired-master ages come from the oyakata
 * registry at the moment the transition is detected (retirees stay in
 * the map as elders).
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";

const SEED = process.argv.includes("--seed")
  ? process.argv[process.argv.indexOf("--seed") + 1]
  : "diag-25yr-v1";
const YEARS = process.argv.includes("--duration")
  ? Number(process.argv[process.argv.indexOf("--duration") + 1])
  : 25;

interface Transition {
  year: number;
  heyaName: string;
  outName: string;
  outAge: number;
  inId: string;
  kind: "heir" | "trustee" | "unknown";
}

const world = generateInitialWorld(SEED);
let currentWorld = world;
const prevMasters = new Map<string, string>();
const heyaNameById = new Map<string, string>();
const transitions: Transition[] = [];
/** heyaId set still alive at each year — ownership-change rate uses the surviving set. */
const survivorsByYear: Set<string>[] = [];

for (const [id, h] of currentWorld.heyas) {
  if (h.oyakataId) prevMasters.set(id, h.oyakataId);
  heyaNameById.set(id, h.name);
}

for (let yr = 0; yr < YEARS; yr++) {
  const result = runAutoSim(currentWorld, {
    duration: { type: "years", count: 1 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  currentWorld = result.finalWorld;
  const year = currentWorld.year;

  const alive = new Set<string>();
  for (const [hid, h] of currentWorld.heyas) {
    alive.add(hid);
    heyaNameById.set(hid, h.name);
    const prev = prevMasters.get(hid);
    if (h.oyakataId && prev && h.oyakataId !== prev) {
      const out = currentWorld.oyakata?.get(prev);
      // Succession removes the outgoing master from the oyakata registry on
      // most paths, so `out` is usually undefined — the INCOMING id is the
      // reliable signal: trustees are `oyakata_trustee_*`, everything else
      // is a real promoted heir.
      const kind: Transition["kind"] = h.oyakataId.includes("trustee") ? "trustee" : "heir";
      transitions.push({
        year,
        heyaName: h.name,
        outName: out?.name ?? prev,
        outAge: out?.age ?? -1,
        inId: h.oyakataId,
        kind,
      });
    }
    if (h.oyakataId) prevMasters.set(hid, h.oyakataId);
  }
  survivorsByYear.push(alive);
  console.log(`Y${year} | heyas=${alive.size} | cumulative transitions=${transitions.length}`);
}

// ── Report ────────────────────────────────────────────────────────────
const finalHeyaIds = new Set(currentWorld.heyas.keys());
const changedHeyas = new Set(transitions.map((t) => t.heyaName));
const outAges = transitions.map((t) => t.outAge).filter((a) => a > 0);
const heirTakes = transitions.filter((t) => t.kind === "heir");
const trustees = transitions.filter((t) => t.kind === "trustee");
const over65 = outAges.filter((a) => a > 65);
const under65 = outAges.filter((a) => a < 65);

console.log(`\n${"═".repeat(70)}`);
console.log(`  SUCCESSION AUDIT — ${YEARS}y`);
console.log(`${"═".repeat(70)}`);
console.log(`Heyas alive at end: ${finalHeyaIds.size}`);
console.log(
  `Ownership changes total: ${transitions.length} across ${changedHeyas.size} distinct heyas`
);
console.log(
  `  heir successions: ${heirTakes.length} | trustee fallbacks: ${trustees.length} | unknown: ${transitions.length - heirTakes.length - trustees.length}`
);
console.log(
  `Heyas never changing master (of end-state set): ${finalHeyaIds.size - changedHeyas.size}`
);
if (outAges.length) {
  outAges.sort((a, b) => a - b);
  const med = outAges[Math.floor(outAges.length / 2)];
  console.log(
    `\nOutgoing master ages: n=${outAges.length} min=${outAges[0]} med=${med} max=${outAges[outAges.length - 1]}`
  );
  console.log(
    `  at exactly 65: ${outAges.filter((a) => a === 65).length} | under 65: ${under65.length} | OVER 65: ${over65.length}${over65.length ? "  <-- 65-rule leak" : ""}`
  );
}
console.log(`\nTransitions:`);
for (const t of transitions) {
  console.log(
    `  ${t.year} ${t.heyaName.padEnd(20)} ${t.outName} (age ${t.outAge}) -> ${t.kind} [${t.inId.slice(0, 24)}]`
  );
}

// ── Legacy-ledger coverage: every transition should land on heya.lineage ──
let tenureTotal = 0;
let emptyLedger = 0;
let openTenures = 0;
for (const h of currentWorld.heyas.values()) {
  const l = h.lineage ?? [];
  tenureTotal += l.length;
  if (!l.length) emptyLedger++;
  openTenures += l.filter((t) => t.endYear === undefined).length;
}
console.log(
  `\nLegacy ledger: ${tenureTotal} tenures | ${emptyLedger} heyas with empty lineage | ${openTenures} open tenures`
);
const heirLoans = (currentWorld.narrative.events?.log ?? []).filter(
  (e) => (e.data as { incident?: string } | undefined)?.incident === "heir_loan"
).length;
console.log(`Heir loans fired: ${heirLoans}`);
for (const h of currentWorld.heyas.values()) {
  const l = h.lineage ?? [];
  if (l.length > 1) {
    console.log(
      `  ${h.name.padEnd(20)} ${l.map((t) => `${t.name}(${t.startYear}-${t.endYear ?? "…"}${t.notes ? `:${t.notes}` : ""})`).join(" -> ")}`
    );
  }
}
