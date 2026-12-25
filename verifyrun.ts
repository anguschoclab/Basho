/**
 * verifyrun.ts — emergency verification runner for the iCloud-eviction
 * environment. Vitest cannot boot because large parts of node_modules are
 * evicted to dataless placeholders and fileproviderd is not materializing
 * them. The engine dependency chain IS materialized (the census probe runs
 * fine), so this runner executes vitest-style test files under bun by
 * redirecting the "vitest" specifier to verifyshim.ts.
 *
 * NOT a permanent part of the repo — delete when the environment heals.
 *
 * Usage: bun verifyrun.ts <test-file> [<test-file>...] [--isolate-kimarite]
 *   --isolate-kimarite empties KIMARITE_STRATEGIES before loading test files
 *   (equivalent to the vi.mock physics-isolation seam — the array is a shared
 *   reference, so mutation reproduces the mock's effect on the engine).
 */

import { cases, beforeEachHooks } from "./verifyshim.ts";

// Redirect "vitest" imports to the shim before any test file loads.
Bun.plugin({
  name: "vitest-shim-redirect",
  setup(build) {
    build.onResolve({ filter: /^vitest$/ }, () => ({
      path: `${import.meta.dir}/verifyshim.ts`,
    }));
  },
});

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const isolate = args.includes("--isolate-kimarite");
  const files = args.filter((a) => !a.startsWith("--"));

  // Mirror tests/setup/setup.ts's critical warmup: pre-load BardEngine
  // domains so resolve/has work synchronously in narrative tests. (The DOM
  // stubs in setup.ts are jsdom-only and irrelevant for engine tests.)
  const { BardEngine } = await import("./src/engine/bard/BardEngine.ts");
  await BardEngine.loadDomains();

  if (isolate) {
    const mod = await import("./src/engine/bout/kimarite/kimariteStrategies.ts");
    (mod.KIMARITE_STRATEGIES as unknown[]).length = 0;
    console.log("[verifyrun] KIMARITE_STRATEGIES emptied for physics isolation");
  }

  for (const f of files) {
    const path = f.startsWith("/") ? f : `${import.meta.dir}/${f}`;
    await import(path);
  }

  let pass = 0;
  let fail = 0;
  for (const c of cases) {
    for (const hook of beforeEachHooks) hook();
    const label = `${c.suite.join(" > ")} > ${c.name}`;
    try {
      await c.fn();
      pass++;
      console.log(`  ok    ${label}`);
    } catch (e) {
      fail++;
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`  FAIL  ${label}: ${msg}`);
    }
  }
  console.log(`\n${pass} passed, ${fail} failed, ${cases.length} total`);
  if (fail > 0) process.exit(1);
}

await main();
