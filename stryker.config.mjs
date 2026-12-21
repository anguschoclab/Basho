// @ts-check
/**
 * Stryker configuration — Phase 5B spike candidate.
 *
 * Scope is deliberately probe-sized: one small pure-logic module with a
 * direct property-test file. The spike validates toolchain viability
 * (vmThreads interplay, jsdom, path aliases, per-test selection, checker
 * cost) before any shard-scale rollout. `run-mutation-shard.ts` gates
 * shard invocation on this file existing — it now does, but shard use is
 * NOT validated until docs/audit/mutation-testing-spike.md records the
 * measurements.
 *
 * @type {import('@stryker-mutator/api/core').PartialStrykerOptions}
 */
export default {
  mutate: ["src/lib/sortUtils.ts", "src/engine/tick/conditionTick.ts"],
  testRunner: "vitest",
  vitest: {
    configFile: "vitest.mutation.config.ts",
    related: true,
  },
  coverageAnalysis: "perTest",
  // checkers: ["typescript"] — spike finding: dry-run compilation fails on TS2883
  // inference-portability errors in tests/helpers/* that bun run type-check
  // never surfaces (different compiler surface). Evaluated separately.
  checkers: [],
  tsconfigFile: "tsconfig.json",
  reporters: ["json", "html", "progress", "clear-text"],
  htmlReporter: {
    fileName: "reports/mutation/mutation-report.html",
  },
  incremental: true,
  incrementalFile: "reports/mutation/mutation-incremental.json",
  jsonReporter: {
    fileName: "reports/mutation/mutation-report.json",
  },
  ignorePatterns: [
    "dist-electron",
    "dist",
    "dist-ssr",
    "out",
    "coverage",
    "playwright-report",
    "test-results",
    "reports",
    "resources",
    ".stryker-tmp",
  ],
  concurrency: 2,
  timeoutMS: 20000,
  timeoutFactor: 2.5,
  disableTypeChecks: false,
  ignoreStatic: false,
  plugins: [
    "@stryker-mutator/vitest-runner",
    "@stryker-mutator/typescript-checker",
  ],
  thresholds: {
    high: 80,
    low: 60,
    break: null,
  },
};
