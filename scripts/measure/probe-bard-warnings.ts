// Census re-verification: after the preload fixes, a headless sim day should
// produce ZERO BardEngine "No options found" warnings.
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { BardEngine } from "@/engine/bard/BardEngine";

let warnings = 0;
const origWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("No options found")) warnings++;
  origWarn(...args);
};
await BardEngine.loadDomains();
let world: any = generateInitialWorld("probe-bard-census");
world = { ...world, playerHeyaId: world.heyas.keys().next().value };
for (let d = 0; d < 30; d++) world = advanceOneDay(world);
console.warn = origWarn;
console.log(`bard "No options found" warnings across 30 simulated days: ${warnings}`);
