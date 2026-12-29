# Agent notes for sumo-manager-pro

## Environment layout: node_modules lives outside iCloud

`node_modules` in this worktree is a **symlink** to
`~/local-node-modules/sumo-manager-pro/node_modules` — deliberately. The
repo sits inside iCloud-synced `~/Documents`, and iCloud eviction of the
dependency tree (dataless placeholders + fileproviderd saturation) made
vitest unbootable for a full day on 2026-12-24. The nested layout
(`…/sumo-manager-pro/node_modules`) is required, not cosmetic: node
realpaths the symlink and module resolution needs a `node_modules`-named
component in the real path. `bun install` preserves the symlink (verified)
— do not "repair" the symlink back into a real directory, and do not move
the tree with plain `mv` across the iCloud boundary (it copies file-by-file
and re-downloads dataless entries). If the tree ever needs recreating:
`mkdir -p ~/local-node-modules/sumo-manager-pro/node_modules` then
`bun install` — warm-cache install is seconds.

## Verification commands

- **Typecheck: always use `bun run type-check`.** This runs the native
  TypeScript compiler (`typescript` v7 — the canonical package; the
  `@typescript/native` alias was removed in the zero-TS6 migration) in
  `--build --force` mode and is
  what CI's Type Check & Build Gate runs. Do NOT substitute
  `bunx tsc --noEmit` — it is a different compiler/config surface and has
  passed over real errors that the gate then caught on origin/main (see
  18acaf2f0). Vitest never typechecks at all (esbuild strips types), so green
  tests say nothing about type errors.
- Lint: `bun run lint` — oxlint with the tsrs type-aware backend
  (`.oxlintrc.json` at repo root). The eslint ecosystem was removed in the
  zero-TS6 migration; do not reintroduce it. Config shape is guarded by
  tests/unit/meta/lintConfigDrift.test.ts — critically, `plugins` MUST be
  declared or typescript/react rules silently produce zero findings.
  oxlint and tsrs versions must move together (type-aware backend pairing).
- Bench: `bun scripts/measure/bench-pipelines.ts` has no CLI args — it
  always overwrites the tracked `docs/audit/perf-current.json`. Copy it
  aside BEFORE the baseline run if you need before/after deltas, restore
  it after measuring, and never measure while the test suite or typecheck
  runs concurrently (sub-ms scenarios are noise-dominated under load).

- Build: `bun run build`.
- Zero-TS6 invariant: nothing in the repo may depend on TypeScript 6 or the
  classic compiler API — no `ts-morph`, no `@typescript-eslint/*`, no
  `@stryker-mutator/typescript-checker`, no `from "typescript"` v6-style API
  imports in first-party code. AST tooling uses `scripts/audit/lib/ts7ast.ts`
  (typescript v7 async API). Guarded by tests/unit/meta/noTs6Dependency.test.ts.
- Test-quality ratchet: `bun run test:quality` scans the worktree and compares
  against `docs/audit/test-quality-baseline.json`. Regenerate intentionally
  with `bun run test:quality:update`. When regenerating, pin entries for
  foreign in-flight files to their exact HEAD-scanned values — otherwise
  uncommitted improvements get baked in and CI (scanning the committed file)
  fails. Scan HEAD content with `scanTestQualitySource` from
  `scripts/audit/lib/testQualityScanner.ts`, not regex approximations.
- Test timings baseline: regenerate with the timings update script before
  committing new test files, or the timings meta-test fails.

## CI gates (workflows in .github/workflows/)

- typecheck.yml — native tsc + production build. Fast (~40s-2min).
- lint.yml — oxlint (type-aware).
- perf-gate.yml — benchmarks S1-S4. S3_year shows 10-40% run-to-run variance
  on shared runners against a 15% regression threshold: intermittent
  false-fails are expected infrastructure noise, verify against multiple runs
  before treating as real.
- e2e.yml — long-running; gets auto-cancelled when superseded by newer pushes.

## Commit/sync etiquette

- Multiple parallel workstreams operate in this tree. Never `git add -A` /
  `git commit -a`. Stage exact paths only, and check `git status` before and
  after staging — edits made after an earlier `git add` are not in the commit.
- **Foreign streams stage files too.** `git commit` sweeps the ENTIRE index,
  including files another workstream staged for their own in-progress commit.
  Before committing, diff the index against your intended list:
  `git diff --cached --name-only` — if it contains anything you did not stage,
  either restore the foreign staged state after your commit, or prefer
  `git commit -m ... -- <paths>` with explicit pathspecs, which bypasses the
  index entirely for everything except the named paths.
- Unfinished foreign files (in-flight edits, untracked probes in
  scripts/ or tests/slow/) belong to their owners — leave them in place.
- Before pushing, check `git log origin/main..HEAD` so you know exactly which
  commits ride along.

## Devin workflow automation

- Run `bun run devin:doctor` when environment verification is suspect.
- Run `bun run devin:preflight` before staging/committing in the shared tree.
- Run `bun run plans:audit` for plan-state reconciliation.
- Use `bun run plans:closeout -- <plan-id>` dry-run before any `--apply`.
- Never sweep foreign files.

## Impact composition rules (§3 defect-class extinction)

- Batch composition is **deep union**: entity updates and segment-channel
  plain-object values deep-merge across impacts and inside one builder.
  Disjoint nested subfields compose; write **minimal patches** (only the
  subfields you actually change) — they are now safe end-to-end.
- Arrays/Maps/class instances always wholesale-replace. Two writers pushing
  different arrays to the same entity key in one batch lose the first write
  — the array-collision warning (`lossy array write`) fires in logs.
- Same-leaf writes off the same frozen base are inherently ambiguous (no
  merge policy can arbitrate) — use `sequenceImpacts` for dependent
  computation. The four progressive-composition patterns are documented in
  `src/engine/core/impactMerge.ts`'s header.
- Reading base state inside a batch loop while your own writes sit queued is
  the frozen-base defect class. Use `builder.effectiveHeya/effectiveRikishi/
  queued*/isQueuedForDeletion` — never hand-roll
  `builder.build().entities?.…get(id)` reads.
- Entity collections (staff/rikishi/heyas/oyakata/personIdentities) are not
  writable through `worldFields` at all — use the per-entity update channels.
- `basho.standings` is one flat table across every division, and divisions
  fight different-length tournaments. Any min/max/leader scan must be
  division-scoped (`scopedStandings` helpers); the engine-reviewer scan gate
  flags flat scans outside `@standings-whole-table` annotations.
- Deletion-by-omission only works at segment-channel apply time, never in
  entity patches or batch merges — write explicit `undefined` to clear.
