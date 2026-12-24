import { defineConfig, configDefaults } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// Verification-only config for pure-logic (node-environment) tests — NO
// jsdom (its package is iCloud-evicted and stalls boot), no tailwind, no
// fsModuleCache, no setup file. Only suitable for tests that never touch
// DOM APIs.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@tests": fileURLToPath(new URL("./tests", import.meta.url)),
    },
  },
  test: {
    environment: "node",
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
