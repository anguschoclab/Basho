/**
 * probe-mega-stable.ts — measure the post-merger capacity-decay defect:
 * does an absorber's roster stay permanently elevated (backfilled up to the
 * inflated rosterTarget as absorbed men retire), or does it glide back
 * toward base as the absorbed generation exits?
 *
 * Defect mechanism (pre-repair): executeMerger sets
 *   target.rosterTarget = currentTarget + transferredCount
 * as a lump elevation with no decay. Recruitment backfills up to the
 * inflated target forever, so every merger permanently raises the league's
 * concentration — persistent 30-40+ rosters that never normalize
 * (real-world: Isegahama was 37 right after the Miyagino absorption but
 * 33 two years on and gliding down — no backfill-to-inflated-capacity).
 *
 * Detection is dual-regime so the same probe measures both sides of the
 * repair: pre-repair the absorption signature is a rosterTarget jump (the
 * lump mutation was the only mid-game writer); post-repair rosterTarget is
 * immutable and the signature is absorbedRikishiIds appearing on the heya.
 * For each detected absorption we follow the absorber's roster size and
 * target ratio year by year.
 *
 * Run: bun scripts/measure/probe-mega-stable.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";

function absorbedCount(heya: { absorbedRikishiIds?: string[] }): number {
  return heya.absorbedRikishiIds?.length ?? 0;
}

interface Absorption {
  heyaName: string;
  year: number;
  targetBefore: number;
  targetAfter: number;
  rosterAtMerger: number;
  /** roster size observed each year after the merger, keyed by offset */
  trajectory: Map<number, number>;
  targetTrajectory: Map<number, number>;
}

async function main() {
  const years = Number(process.argv[2] ?? 10);
  const seed = process.argv[3] ?? "sim-25yr-diagnostic-v2";
  let world = await setupSimWorld(seed);

  console.log(`\n═══ MEGA-STABLE CAPACITY PROBE (${years} years, seed ${seed}) ═══`);

  const absorptions: Absorption[] = [];
  const prevTargets = new Map<string, number>();
  const openAbsorptions = new Map<string, Absorption>(); // heyaId -> record

  const prevAbsorbed = new Map<string, number>();
  for (const [id, heya] of world.heyas) {
    prevTargets.set(id, getHeyaRosterTarget(heya));
    prevAbsorbed.set(id, absorbedCount(heya));
  }

  console.log(`year  heyas  maxRoster  r30plus  r35plus  absorptions(cumulative)`);

  for (let y = 0; y < years; y++) {
    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    // Detect absorptions: pre-repair the signature is a rosterTarget jump;
    // post-repair rosterTarget is immutable and the signature is the
    // absorbedRikishiIds list appearing/growing on a surviving heya.
    for (const [id, heya] of world.heyas) {
      const t = getHeyaRosterTarget(heya);
      const before = prevTargets.get(id);
      const rosterSize = new Set(heya.rikishiIds ?? []).size;
      const absorbedJump = absorbedCount(heya) > (prevAbsorbed.get(id) ?? 0);
      if ((before !== undefined && t > before) || absorbedJump) {
        const rec: Absorption = {
          heyaName: heya.name,
          year: world.year,
          // Post-repair the roster target is immutable, so a first-year
          // absorbedJump-only detection has no distinct "before" — the
          // honest display is the current target on both sides.
          targetBefore: before ?? t,
          targetAfter: t,
          rosterAtMerger: rosterSize,
          trajectory: new Map([[0, rosterSize]]),
          targetTrajectory: new Map([[0, t]]),
        };
        absorptions.push(rec);
        openAbsorptions.set(id, rec);
      }
      prevTargets.set(id, t);
      prevAbsorbed.set(id, absorbedCount(heya));
    }
    // Heyas that vanished: drop tracking (their absorptions are closed).
    for (const id of [...openAbsorptions.keys()]) {
      if (!world.heyas.has(id)) openAbsorptions.delete(id);
    }

    // Follow open absorptions.
    for (const [id, rec] of openAbsorptions) {
      const heya = world.heyas.get(id);
      if (!heya) continue;
      const offset = world.year - rec.year;
      if (offset > 0) {
        rec.trajectory.set(offset, new Set(heya.rikishiIds ?? []).size);
        rec.targetTrajectory.set(offset, getHeyaRosterTarget(heya));
      }
    }

    let maxRoster = 0;
    let r30 = 0;
    let r35 = 0;
    for (const [, heya] of world.heyas) {
      const size = new Set(heya.rikishiIds ?? []).size;
      if (size > maxRoster) maxRoster = size;
      if (size >= 30) r30++;
      if (size >= 35) r35++;
    }
    console.log(
      `${world.year}  ${String(world.heyas.size).padEnd(7)}${String(maxRoster).padEnd(11)}${String(r30).padEnd(9)}${String(r35).padEnd(9)}${absorptions.length}`
    );
  }

  console.log(`\n── absorption trajectories (roster size by years-after-merger; target in parens) ──`);
  for (const a of absorptions) {
    const parts: string[] = [];
    const offsets = [...a.trajectory.keys()].sort((x, y) => x - y);
    for (const off of offsets) {
      parts.push(`+${off}y:${a.trajectory.get(off)}(${a.targetTrajectory.get(off) ?? "?"})`);
    }
    console.log(
      `  ${a.heyaName} absorbed in ${a.year}: target ${a.targetBefore}→${a.targetAfter}, roster@merger ${a.rosterAtMerger} — ${parts.join(" ")}`
    );
  }

  // Summary verdict data: mean roster/target ratio of absorbers 3+ years post-merger.
  const ratios: number[] = [];
  for (const a of absorptions) {
    const r3 = a.trajectory.get(3);
    const t3 = a.targetTrajectory.get(3);
    if (r3 !== undefined && t3) ratios.push(r3 / t3);
  }
  if (ratios.length > 0) {
    ratios.sort((x, y) => x - y);
    console.log(
      `\nabsorber roster/target ratio 3y post-merger: n=${ratios.length} p50=${ratios[Math.floor(ratios.length / 2)].toFixed(2)} max=${ratios[ratios.length - 1].toFixed(2)}`
    );
    console.log(`(ratio pinned near 1.0 = permanent mega-stable backfill; gliding down = healthy decay)`);
  } else {
    console.log(`\nno absorptions survived 3+ years in window — extend years`);
  }
}

await main();
