/**
 * probe-sanction-anatomy.ts
 * =========================
 * Weekly-resolution anatomy of sanction episodes: what actually happens to a
 * trapped stable's welfare risk week by week, and which inputs interrupt
 * convergence. The sanction-trap probe's per-basho sampling + final-state
 * decomposition established THAT episodes don't resolve; this probe shows
 * WHY — oscillating inputs (injury/negligence sawtooth, diet flip-flops,
 * NPC behavior changes) vs structurally insufficient convergence margin.
 *
 * Method: autosim forward in weekly steps; once a stable enters the
 * sanctioned state, log every week's risk/delta/reasons plus the behavioral
 * context (diet, intensity, recovery, injured count, scandal) for the
 * following WEEKS_WINDOW weeks. Continues simulating to capture re-spikes
 * and late entries. Read-only measurement — no production behavior changed.
 *
 * Usage: bun scripts/measure/probe-sanction-anatomy.ts [years=2] [seed]
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { calculateWeeklyWelfareDelta } from "@/engine/welfare/WelfareCalculations";

const years = Number(process.argv[2] ?? 2);
const seed = process.argv[3] ?? "succession-sanction-recovery-seed";
const WEEKS_WINDOW = 60;
const MAX_TRACKED = 3;

function behavioralContext(world: WorldState, heya: Heya): string {
  const ts = world.training?.heyaStates?.get(heya.id);
  const intensity = ts?.activeProfile.intensity ?? "balanced";
  const recovery = ts?.activeProfile.recovery ?? "normal";
  const diet = heya.welfareState?.activeDiet ?? "maintenance";
  let injured = 0;
  let serious = 0;
  for (const id of heya.rikishiIds ?? []) {
    const r = world.rikishi.get(id);
    if (!r || r.isRetired) continue;
    if (r.injured || r.injuryStatus?.isInjured) {
      injured++;
      if (r.injuryStatus?.severity === "serious") serious++;
    }
  }
  const runway = heya.runwayBand ?? "?";
  return (
    `${diet}/${intensity}/${recovery} inj=${injured}(S${serious}) ` +
    `scandal=${Math.round(heya.scandalScore ?? 0)} runway=${runway}`
  );
}

async function main() {
  await BardEngine.loadDomains();
  let world: WorldState = generateInitialWorld(seed);
  console.log(`═══ SANCTION ANATOMY PROBE (${years}y, seed ${seed}) ═══`);

  const totalWeeks = years * 52;
  const tracked = new Map<string, { name: string; entryWeek: number; log: string[] }>();
  let week = world.calendar?.currentWeek ?? 0;
  const startWeek = week;

  while (week - startWeek < totalWeeks) {
    world = runAutoSim(world, {
      duration: { type: "weeks", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    }).finalWorld;
    week = world.calendar?.currentWeek ?? week + 1;

    // Detect new sanctioned entries.
    for (const [id, heya] of world.heyas) {
      const cs = heya.welfareState?.complianceState;
      if (cs === "sanctioned" && !tracked.has(id) && tracked.size < MAX_TRACKED) {
        tracked.set(id, { name: heya.name, entryWeek: week, log: [] });
        console.log(
          `\n▶ ENTRY w${week}: ${heya.name} | risk=${Math.round(heya.welfareState?.welfareRisk ?? 0)} | ` +
            behavioralContext(world, heya)
        );
      }
    }

    // Weekly series for tracked stables.
    for (const [id, t] of tracked) {
      const heya = world.heyas.get(id);
      if (!heya) continue;
      const ws = heya.welfareState;
      if (!ws) continue;
      const elapsed = week - t.entryWeek;
      if (elapsed < 0 || elapsed > WEEKS_WINDOW) continue;
      const { delta, reasons } = calculateWeeklyWelfareDelta(world, heya, ws);
      const cs = ws.complianceState ?? "?";
      const line =
        `  w${week} +${elapsed}: risk=${Math.round(ws.welfareRisk)} Δ${delta >= 0 ? "+" : ""}${delta} [${cs}] ` +
        `${behavioralContext(world, heya)} | ${reasons.join(" ") || "(no inputs)"}`;
      t.log.push(line);
      if (cs !== "sanctioned" && elapsed > 0) {
        console.log(`■ EXIT w${week}: ${t.name} after ${elapsed}w → ${cs}`);
        t.entryWeek = Number.MAX_SAFE_INTEGER; // stop logging this stable
      }
    }
  }

  for (const [, t] of tracked) {
    console.log(`\n── ${t.name} weekly series (entry w${t.entryWeek === Number.MAX_SAFE_INTEGER ? "exited" : t.entryWeek}) ──`);
    for (const line of t.log) console.log(line);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
