import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

const root = "/Users/amauricia/Documents/GitHub/sumo-manager-pro";

// Verification-only config modeled on vitest.slow.config.ts (proven to boot
// on this machine): react plugin only — NO tailwind vite plugin (it scans the
// whole source tree at boot and stalls on iCloud-evicted files) and NO
// fsModuleCache (the other stall vector). Test correctness is unaffected:
// the tailwind plugin only matters for CSS processing, which jsdom tests
// do not exercise.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(`${root}/src`, import.meta.url)),
      "@tests": fileURLToPath(new URL(`${root}/tests`, import.meta.url)),
    },
  },
  test: {
    root,
    environment: "jsdom",
    setupFiles: [`${root}/tests/setup/setup.ts`],
    exclude: [
      ...configDefaults.exclude,
      "tests/e2e/**",
      ".claude/**",
      "**/*.e2e.test.ts",
      "tests/perf/**",
      "tests/slow/**",
      ".stryker-tmp/**",
    ],
    testTimeout: 30000,
    fileParallelism: false,
    fsModuleCache: false,
    maxWorkers: 1,
    pool: "vmThreads",
    server: {
      deps: {
        inline: ["seedrandom"],
      },
    },
  },
});
