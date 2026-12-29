# Devin Workflow Operating Guide

This guide defines the project-local Devin workflow layer. It exists to reduce scope drift, plan-state drift, shared-tree attribution accidents, and verification ambiguity while preserving flexible long-running sessions in the shared main tree.

## Quickstart command matrix

| Command | Purpose | Typical use |
|---|---|---|
| `bun run devin:doctor` | Check local workflow environment/toolchain without running suites | Environment or dependency behavior is suspect |
| `bun run devin:preflight -- --lane <lane> --own <path>` | Classify owned/foreign git status entries immediately before staging or committing | Every shared-tree commit |
| `bun run devin:workflow` | Run doctor plus advisory plan audit | Start-of-session sanity check |
| `bun run plans:audit` | Scan active/home/repo plan roots and report consistency findings | Plan-state reconciliation |
| `bun run plans:closeout -- <plan-id>` | Dry-run conservative closeout planning for one explicit complete plan | Before any archival apply |

Useful variants:

```bash
bun run plans:audit -- --write
bun run plans:audit -- --strict
bun run plans:audit -- --strict-warnings
bun run plans:closeout -- <plan-id> --apply
```

Generated audit output is written only to `.devin/local/`, which is gitignored machine-local state.

## Session contract requirements

Non-trivial sessions should establish these fields before mutation:

```text
TASK:
PROJECT CONTEXT:
IN SCOPE:
OUT OF SCOPE / NON-GOALS:
REQUIRED FIRST EVIDENCE:
EXECUTION RULES:
VERIFICATION CONTRACT:
CLOSEOUT FORMAT:
```

The important shift is from intent words to executable obligations. A valid contract names concrete artifacts, first evidence, commands, stop conditions, and ownership. If the task is a read-only question, use the narrower question playbook instead of manufacturing implementation scope.

Long-running sessions maintain a live checkpoint in the active plan with current phase, HEAD, owned uncommitted paths, foreign hazards, verification state, and exact next action. Checkpoint when a slice completes, the tree changes materially, a blocker appears, work pauses, or a compaction risk emerges. A checkpoint exactly seven days old is fresh; eight days is stale.

## Plan lifecycle rules

- `~/.devin/plans/` remains the active execution workspace because Devin's plan tool writes and links there.
- `~/.devin/plans/archive/` is the machine-local archive.
- `docs/plans/archive/` is the canonical immutable project archive.
- Archive bytes are historical records. Different bytes are never overwritten because of a filename collision.
- `.devin/local/` is generated local state and must not be committed.

New or resumed plans should carry explicit metadata within the first 40 lines:

```html
<!-- devin-plan
project: sumo-manager-pro
status: active
lane: <kebab-case-lane>
updated: YYYY-MM-DD
-->
```

Valid statuses are `active`, `blocked`, `complete`, and `resumed`. Explicit metadata wins over keyword inference. Legacy plans remain legacy evidence; audit findings are not permission to mutate them.

Automated closeout is intentionally conservative. It is eligible only for an existing active plan whose metadata explicitly says `project: sumo-manager-pro` and `status: complete`, with closeout/residual dispositions present. Always inspect the dry run before applying. Collision-safe filenames use content hashes, and execution aborts if active bytes change before unlinking.

## Shared-tree commit protocol

The shared main tree is intentional. Safety comes from ownership and exact-path operations:

1. Establish the owned paths for the lane before implementation.
2. Run preflight immediately before staging and again before committing.
3. Stage exact owned paths only.
4. Inspect `git diff --cached --name-only` for foreign index entries.
5. Commit explicit paths with pathspecs rather than sweeping the whole index.
6. Never use `git add -A`, `git add .`, or `git commit -a` for lane work.
7. Never restore, delete, reset, or sweep foreign files just because they are uncommitted.

`devin:preflight` classifies porcelain entries as `owned`, `foreign`, or `unknown`. Ownership means exact path or proper `/` directory-prefix match. Renames/copies are owned only when both new and original paths are owned. `stagedForeign` is a halt-and-think signal because a bare commit would sweep another lane's staged work.

If an owned file is already foreign-dirty or foreign-staged — commonly `package.json`, lockfiles, or audit baselines — do not merge into it casually. Continue unrelated owned files if safe, but halt for user signoff before editing or committing the overlapped path.

## Verification matrix guidance

Verification is scope-dependent, but commands must be exact. Typical lanes use:

| Lane | Required evidence |
|---|---|
| Workflow/docs/tooling | Focused tests, full `bun run test`, `bun run type-check`, lint, build, targeted docs/prose gates |
| Bug fix | Reproduction/current-HEAD evidence, red behavioral pin, root-cause fix, focused red-to-green, neighboring tests |
| Gameplay feature | Focused tests, canonical worker command-path evidence, determinism/seed discipline, typecheck/lint/full fast suite |
| Measurement/calibration | Baseline-first artifact, seeds, horizon/sample sizes, pre-registered bands, comparable post-change artifact |
| Sweep codemod | Occurrence counts, explicit keep-set, corruption inspection, typecheck/lint/tests or app smoke |

Do not substitute approximate commands. Vitest does not typecheck; use `bun run type-check` for the canonical native compiler gate. Baseline regeneration is intentional, not incidental: inspect foreign in-flight files before updating quality or timing baselines.

## Playbook routing table

| Situation | Playbook |
|---|---|
| Validate/harden a draft implementation plan | `.devin/playbooks/plan-hardening.md` |
| Read-only question needing concise citations | `.devin/playbooks/question-only.md` |
| Documentation audit/update without production edits | `.devin/playbooks/docs-only-audit.md` |
| Reproducible defect/regression | `.devin/playbooks/bug-fix.md` |
| New gameplay/engine/UI/persistence feature | `.devin/playbooks/feature-implementation.md` |
| Simulation measurement, balance validation, tuning | `.devin/playbooks/measurement-calibration.md` |
| Transcript/screenshot/external claim validation | `.devin/playbooks/external-artifact-triage.md` |
| Large mechanical edit | `.devin/playbooks/sweep-codemod.md` |
| Evidence-backed plan completion/archive | `.devin/playbooks/plan-closeout.md` |

Workflow skills live in `.devin/skills/`: `session-contract`, `shared-tree-lanes`, and `plan-lifecycle`. Domain and verification skills remain in `.claude/skills/`; neither root replaces the other.

## Closeout checklist

Before calling work complete:

1. Re-read the original scope and non-goals.
2. Confirm every implementation slice has evidence or an explicit residual.
3. Run the lane's exact verification contract.
4. Run shared-tree preflight and verify no foreign files are included.
5. Commit only exact owned paths.
6. Update the active plan checkpoint/status.
7. For complete plans, add `## Closeout dispositions` using only:
   - `fixed`
   - `measured-null`
   - `accepted-risk`
   - `deferred-with-trigger`
   - `blocked-user-decision`
   - `superseded`
8. Run `bun run plans:audit`.
9. Inspect `bun run plans:closeout -- <plan-id>` dry-run output before any `--apply`.
10. Confirm archive byte verification after closeout.

Closeout is not a cleanup sweep. Other active plans, archived bytes, foreign in-flight files, and unresolved user decisions remain untouched unless their owner explicitly directs otherwise.
