import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@tests": fileURLToPath(new URL("./tests", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup/setup.ts"],
    include: ["tests/perf/**"],
    exclude: [...configDefaults.exclude, "tests/e2e/**", ".claude/**", "**/*.e2e.test.ts"],
    testTimeout: 300000,
    pool: "vmThreads",
    // Wall-clock budget measurements must not share CPU with other test files —
    // parallel execution makes the budgets noise-sensitive (observed: cultural
    // compatibility pins failing at 1.8x budget under full-suite parallelism,
    // passing with 4-5x headroom in isolation). Serial files cost ~113s total;
    // measurement honesty is the entire point of this suite.
    fileParallelism: false,
    server: {
      deps: {
        inline: ["seedrandom"],
      },
    },
  },
});
