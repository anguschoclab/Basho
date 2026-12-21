import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

/**
 * Mutation-run vitest config — extends the fast-suite surface but excludes
 * the meta gates (`tests/unit/meta/**`). Meta tests are repository-state
 * audits (quality ratchet, timings budget, factory discipline), not
 * behavioral unit tests: they assert things about the committed tree, so
 * inside a mutation sandbox they fail for reasons orthogonal to any mutant —
 * and no mutant in production logic can be meaningfully "killed" by them.
 * Excluding them is what makes per-test coverage attribution honest.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@tests": fileURLToPath(new URL("./tests", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup/setup.ts"],
    exclude: [
      ...configDefaults.exclude,
      "tests/e2e/**",
      ".claude/**",
      "**/*.e2e.test.ts",
      "tests/perf/**",
      "tests/slow/**",
      "tests/unit/meta/**",
      "tests/unit/audit/**",
      ".stryker-tmp/**",
    ],
    testTimeout: 30000,
    fileParallelism: true,
    fsModuleCache: true,
    pool: "vmThreads",
    server: {
      deps: {
        inline: ["seedrandom"],
      },
    },
  },
});
