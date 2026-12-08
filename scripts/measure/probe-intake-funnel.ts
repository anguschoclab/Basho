/**
 * probe-intake-funnel.ts — measure the recruitment conversion funnel using the
 * engine's built-in INTAKE_DIAG counters.
 *
 * Context: the demographic funnel probe (probe-demographic-funnel.ts) showed
 * population converging toward target with intake collapsing to 10-24/yr even
 * as retirements accelerate to ~57/yr. Hidden-reserve supply is cap-driven
 * (800 total, topped up fortnightly), so generation is not the constraint —
 * the bottleneck is in the conversion chain: hidden → visible → bid → signed
 * → materialized. INTAKE_DIAG already instruments every stage; this probe
 * dumps per-year deltas.
 *
 * Run: bun scripts/measure/probe-intake-funnel.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { INTAKE_DIAG } from "@/engine/generation/TalentPoolNPCRecruitment";

async function main() {
  const years = Number(process.argv[2] ?? 3);
  const seed = process.argv[3] ?? "probe-intake";
  let world = await setupSimWorld(seed);

  console.log(`\n═══ INTAKE FUNNEL (${years} years, seed ${seed}) ═══`);

  let prevDiag: Record<string, number> = {};
  for (let y = 0; y < years; y++) {
    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    const delta: Record<string, number> = {};
    for (const [k, v] of Object.entries(INTAKE_DIAG)) {
      const d = v - (prevDiag[k] ?? 0);
      if (d !== 0) delta[k] = d;
    }
    prevDiag = { ...INTAKE_DIAG };

    const keys = Object.keys(delta).sort();
    console.log(`\n── year ${world.year} (active=${world.activeRikishiIds.size}) ──`);
    for (const k of keys) console.log(`  ${k}: ${delta[k]}`);
  }
}

await main();
