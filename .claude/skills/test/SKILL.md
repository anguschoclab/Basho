---
name: test
description: Runs the test suites — fast unit suite (default gate), domain-filtered runs, and coverage. Points at slow/perf/e2e tiers for heavier checks.
disable-model-invocation: true
---

# test — the testing entrypoint

## Fast unit suite (the default gate — run on every change)

```bash
bun run test
```

Executes the fast unit tests in `tests/unit/**` — the standard gate for every change and every PR.

NOTE: `bun test` invokes Bun's native test runner — it does NOT run vitest. Always use `bun run test` or `bunx vitest run`.

## Domain-filtered runs

Run tests for one engine domain without the full suite:

```bash
bun run test -- tests/unit/engine/{domain}
```

Tests live under `tests/unit/engine/` (mirroring `src/engine/`). Examples:

```bash
bun run test -- tests/unit/engine/banzuke        # promotion logic, ranking
bun run test -- tests/unit/engine/matchmaking    # torikumi pairing
bun run test -- tests/unit/engine/lifecycle      # retirement, injuries
bun run test -- tests/unit/engine/bout           # bout physics
bun run test -- tests/unit/engine/economy        # finances
bun run test -- tests/unit/engine/governance     # JSA rulings
bun run test -- tests/unit/engine/ai tests/unit/engine/npc   # NPC AI (see ai-agent skill for filter groups incl. parity)
bun run test -- tests/unit/engine/recruitment    # scouting/recruitment
bun run test -- tests/unit/audit                 # structural/meta audit gates
```

Or pass a single file or substring filter: `bunx vitest run tests/unit/engine/banzuke/promotionLogic.test.ts`

## Coverage

```bash
bun run test:coverage
```

Fast unit suite with v8 coverage reporting. Thresholds (ratchet floor, enforced in `vitest.config.ts`): lines 73%, branches 61%, functions 64%, statements 75%.

## Heavier tiers (adhoc / CI — not every change)

| Command | Suite | When |
|---------|-------|------|
| `bun run test:slow` | Slow gates (`tests/slow/**` — subprocess audits, long sims, bundle budget) | Adhoc / nightly CI; needs `bun run build` first |
| `bun run test:perf` | Perf benchmarks (`tests/perf/**`) | Adhoc |
| `bun run test:all` | All three vitest suites | Pre-release verification |
| `bun run test:e2e:smoke` / `:soak` | Playwright browser tiers | See the `e2e` skill |
| `bun run test:timings -- <suite>` | Regenerate `docs/audit/test-timings.json` | After adding/removing test files (meta gate `testTimingsBudget`) |

For sim/diagnostic harnesses see the `sim` skill. For writing tests that survive the meta gates see `write-engine-test`.
