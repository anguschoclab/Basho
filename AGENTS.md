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
- Unfinished foreign files (in-flight edits, untracked probes in
  scripts/ or tests/slow/) belong to their owners — leave them in place.
- Before pushing, check `git log origin/main..HEAD` so you know exactly which
  commits ride along.
