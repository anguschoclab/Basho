import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { getYouthAcademy } from "@/engine/recruitment/YouthAcademyService";

async function main() {
  const years = Number(process.argv[2] ?? 6);
  let world = await setupSimWorld(process.argv[3] ?? "probe-academy");
  console.log(`\n═══ ACADEMY PIPELINE (${years} years) ═══`);
  console.log(`year  academies  prospects  totalGraduated(cum)`);
  for (let y = 0; y < years; y++) {
    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;
    let academies = 0, prospects = 0, graduated = 0;
    for (const [, heya] of world.heyas) {
      const a = getYouthAcademy(heya);
      if (!a) continue;
      academies++;
      prospects += a.prospects.length;
      graduated += a.totalGraduated;
    }
    console.log(`${world.year}  ${String(academies).padEnd(10)}${String(prospects).padEnd(11)}${graduated}`);
  }
}
await main();
