---
name: write-engine-test
description: Write a test that survives this repo's meta-gates and lands in the right tier. Use whenever adding tests — decides unit/ vs slow/ vs perf/ placement, enforces fixture-factory discipline, the trainingState-Map gotcha, the vmThreads window caveat, timeout/timings budgets, and the no-tautological-assertion rule. A test written the naive way here will fail meta gates even when its assertions pass.
---

# Writing Tests for This Repo

## 1. Pick the right tier

| Tier | Location | Runs via | Belongs here |
|------|----------|----------|--------------|
| Fast unit | `tests/unit/**` (mirrors `src/engine/`) | `bun run test` — every change | Pure logic, single-day ticks, UI components |
| Slow gates | `tests/slow/**` | `bun run test:slow` (needs `bun run build` first) | Subprocess audits (eslint/knip/madge/tsx), build-dependent tests, months/years of simulated time |
| Perf | `tests/perf/**` | `bun run test:perf` | Benchmarks |

**The line that matters:** anything spawning a subprocess, requiring a prior `bun run build`, or simulating months+ of game time does NOT belong in `unit/` — `noSubprocessInUnitTests` and the timings budget will reject it. Full matrix: `docs/TESTING.md`.

## 2. Meta-gates your test must pass (`tests/unit/meta/`)

- `noSubprocessInUnitTests` — no `child_process`, no `runAutoSim`/`generateInitialWorld`+`simulateEntireBasho` pairing in unit/.
- `factoryDiscipline` — only allowlisted factories. Use `tests/helpers/utils/factoryCore.ts` — the canonical construction core (`createRikishiFixture`/`createHeyaFixture`/`createWorldFixture`/`createBashoFixture`/`createOyakataFixture`/`createTalentPoolFixture` plus the relocated singles). The legacy `MockFactory.ts`/`engine/utils.ts` facades are DELETED; reintroducing them fails the ratchet. Don't hand-roll entity literals. Override through `mergeFixture` semantics: plain objects deep-merge, arrays/Maps/Sets/instances replace wholesale, explicit `undefined` clears — write minimal patches. The full architecture decision: `docs/audit/test-factory-architecture-decision.md`.
- `testTimingsBudget` — per-file duration budget vs `docs/audit/test-timings.json`. After legit suite reorgs, regenerate: `bun run test:timings -- fast` (suites: `fast`|`slow`|`perf`|`all`).
- `testTimeoutBudget` — no >5s per-test timeouts in unit/; no `vitest.setTimeout` >30s anywhere. A slow test is a misplaced test — move it, don't raise its timeout.
- `weakAssertionAudit` — assertions must observe real outcomes.

## 3. Determinism & environment rules

- **Seeded RNG only** — `rngFromSeed("test_seed", "subsys", "label")` or `new SeededRNG(...)`. Never `Math.random()`/`Date.now()` in engine code under test.
- **`trainingState` in mock worlds is a `Map`** — `new Map([["heyaId", {...}]])`, not a plain object.
- **vmThreads caveat** — under the vm context, `globalThis.window` is a non-configurable getter. Never `Object.defineProperty`/`delete`/`stubGlobal` the `window` global itself; set properties *on* the existing window or spy its methods.

## 4. Write a real assertion, not a tautology

Asserting properties of a static table (`ALL_OUT.modifier > STANDARD.modifier`) proves nothing and passes forever. Exercise the actual engine path the way production calls it — e.g. pass the tactic to `resolveBout` positionally the way `boutResolver.ts` does, not just via `ctx` — and observe the distribution/outcome. See the `verify-implementation` skill for the empirical-check pattern.

## 5. Seam tests need exact payloads + a wrong-target control

When testing a player-facing seam (click handler, navigation, `sendCommand`,
`dispatch`, `postMessage`): assert exact arguments — never `expect.any(...)`.
Where the defect class is entity/argument confusion, add the control that
fails under it (e.g. assert the adjacent bout/rikishi id was NOT passed).
Worker-command tests assert `CommandResult` status/reason plus an exact world
diff or explicit no-op evidence — not just "the handler ran". Negative bare
`not.toHaveBeenCalled()` assertions are only valid alongside companion
evidence (unchanged state, rejection reason, or a positive control).

Concrete pattern — capture, narrow, then exact-assert:

```typescript
// GOOD: capture the internally-constructed dependency, pin type + payload
const rngArg = vi.mocked(resolve).mock.calls[0][2];
expect(rngArg).toBeInstanceOf(SeededRNG);
expect(handler).toHaveBeenCalledWith({ heyaId: "heya1", severity: "major" });
expect(handler).toHaveBeenCalledTimes(1);
// BAD: expect(handler).toHaveBeenCalledWith(expect.anything(), expect.any(Object))
```

- `expect.any(...)`/`expect.anything()` in invocation assertions is
  scanner-ratcheted at zero — the capture-and-`toBeInstanceOf` form above is
  the metric-clean maximal-strength pattern.
- Cardinality-only assertions (`toHaveBeenCalledTimes` with no argument
  evidence) are legitimate only for verified zero-arg callbacks.
- RTL existence: use `getByRole`/`getByText` (throw when absent) rather than
  `queryBy*` + `toBeDefined`/`toBeTruthy` — `toBeDefined` is a ratcheted
  scanner metric.
- Explicit `any` is enforced in test files (the blanket exemption is gone).
  To lie at an external seam use `malformedInput<T>(partial, "reason")`;
  to narrow a logically-required value use `assertDefined` — both live in
  `tests/helpers/utils/` and are the ratchet-sanctioned escapes.
