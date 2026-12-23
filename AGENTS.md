# Agent notes for sumo-manager-pro

## Verification commands

- **Typecheck: always use `bun run type-check`.** This runs the native
  TypeScript compiler (`@typescript/native`) in `--build --force` mode and is
  what CI's Type Check & Build Gate runs. Do NOT substitute
  `bunx tsc --noEmit` — it is a different compiler/config surface and has
  passed over real errors that the gate then caught on origin/main (see
  18acaf2f0). Vitest never typechecks at all (esbuild strips types), so green
  tests say nothing about type errors.
- Lint: `bun run lint` (or eslint on changed files for speed).
- Bench: `bun scripts/measure/bench-pipelines.ts` has no CLI args — it
  always overwrites the tracked `docs/audit/perf-current.json`. Copy it
  aside BEFORE the baseline run if you need before/after deltas, restore
  it after measuring, and never measure while the test suite or typecheck
  runs concurrently (sub-ms scenarios are noise-dominated under load).

- Build: `bun run build`.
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
- lint.yml — eslint.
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
