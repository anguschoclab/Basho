/**
 * probe-population-reconciliation.ts — why does equilibrium undershoot the
 * demographic floor?
 *
 * Genesis is AT capacity (588 = Σ rosterTargets, validated D2). Yet the
 * long-run diagnostics settle the active population ~25-30 below the live
 * target. This probe decomposes the controller dynamics week by week:
 *
 *   - target (live demographic floor, Σ NPC rosterTargets)
 *   - active population
 *   - realized intake (new ids appearing in the active set)
 *   - realized attrition (ids leaving the active set)
 *   - the controller's theoretical gap (target - active) before intake
 *
 * The reconciliation question: does intake ≈ attrition at a level BELOW the
 * target (control-latency undershoot — a purely reactive controller can
 * never close a gap it creates by filling), or is intake < what the gap
 * controller requests (allocation/fulfilment starvation)?
 *
 * Run: bun scripts/measure/probe-population-reconciliation.ts [--weeks 104]
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { computePopulationTarget } from "@/engine/generation/RecruitmentController";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const WEEKS = parseInt(arg("--weeks", "104"), 10);
const SEED = arg("--seed", "e2e-year-of-bashos-v1");

interface WeekRow {
  week: number;
  target: number;
  activeBefore: number;
  activeAfter: number;
  gapBefore: number;
  intake: number;
  attrition: number;
}

async function main() {
  let world = await setupSimWorld(SEED);
  const rows: WeekRow[] = [];

  for (let w = 0; w < WEEKS; w++) {
    const before = new Set(world.activeRikishiIds);
    const targetBefore = computePopulationTarget(world);
    const activeBefore = before.size;
    const gapBefore = Math.max(0, targetBefore - activeBefore);

    world = advanceDaysFast(world, 7, { autonomous: true });

    const after = new Set(world.activeRikishiIds);
    let intake = 0;
    for (const id of after) if (!before.has(id)) intake += 1;
    let attrition = 0;
    for (const id of before) if (!after.has(id)) attrition += 1;

    rows.push({
      week: w,
      target: targetBefore,
      activeBefore,
      activeAfter: after.size,
      gapBefore,
      intake,
      attrition,
    });
  }

  // Steady-state analysis over the second half (post-transient).
  const half = rows.slice(Math.floor(rows.length / 2));
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const avgTarget = avg(half.map((r) => r.target));
  const avgActive = avg(half.map((r) => r.activeAfter));
  const avgGap = avg(half.map((r) => r.gapBefore));
  const avgIntake = avg(half.map((r) => r.intake));
  const avgAttrition = avg(half.map((r) => r.attrition));

  console.log(`population reconciliation over ${WEEKS} weeks (steady state = second half):`);
  console.log(`  target:      avg ${avgTarget.toFixed(1)} (start ${rows[0].target}, end ${rows.at(-1)?.target})`);
  console.log(`  active:      avg ${avgActive.toFixed(1)} (start ${rows[0].activeBefore}, end ${rows.at(-1)?.activeAfter})`);
  console.log(`  undershoot:  avg ${(avgTarget - avgActive).toFixed(1)} below target`);
  console.log(`  gap seen by controller: avg ${avgGap.toFixed(1)}/week`);
  console.log(`  intake realized:        avg ${avgIntake.toFixed(1)}/week`);
  console.log(`  attrition realized:     avg ${avgAttrition.toFixed(1)}/week`);
  console.log("");
  // Verdict decomposition.
  const flowBalance = avgIntake - avgAttrition;
  console.log(`  net flow (intake - attrition): ${flowBalance >= 0 ? "+" : ""}${flowBalance.toFixed(2)}/week`);
  console.log(`  intake as share of controller gap: ${(avgGap > 0 ? (avgIntake / avgGap) * 100 : 0).toFixed(0)}%`);
  if (avgIntake < avgGap * 0.8) {
    console.log("  VERDICT-LEAD: fulfilment starvation — intake well below the computed gap");
  } else if (avgGap < avgAttrition * 0.9) {
    console.log("  VERDICT-LEAD: control latency — gap systematically smaller than attrition");
  } else {
    console.log("  VERDICT-LEAD: mixed — see weekly rows");
  }

  // Trajectory sample — every 13 weeks.
  console.log("\n  wk  target active gap intake attrition");
  for (const r of rows.filter((_, i) => i % 13 === 0)) {
    console.log(
      `  ${String(r.week).padStart(3)} ${String(r.target).padStart(6)} ${String(r.activeAfter).padStart(6)} ${String(r.gapBefore).padStart(4)} ${String(r.intake).padStart(6)} ${String(r.attrition).padStart(9)}`
    );
  }
}

main();
