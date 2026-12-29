---
name: shared-tree-lanes
description: Use before staging, committing, or trusting tree state in this shared main worktree — classifies owned versus foreign porcelain entries with devin:preflight, handles foreign-index hazards safely, prescribes exact-path commits, and defines when to halt rather than restore, sweep, or adopt another lane's state.
---

# Shared-Tree Lane Safety

This project intentionally keeps multiple workstreams in one main tree. That is workable only when staging and committing are treated as ownership operations, never as whole-tree cleanup.

## Preflight command

Run immediately before staging and again before committing:

```bash
bun run devin:preflight -- --lane <lane-name> \
  --own <owned-path-or-prefix> \
  --own <another-owned-path-or-prefix>
```

Add `--format json` when the classification must be preserved. If the package script is unavailable in an older checkout, the direct equivalent is:

```bash
bun scripts/devin/lanePreflight.ts --lane <lane-name> --own <owned-path-or-prefix>
```

Ownership is repository-root-relative. A prefix owns itself and descendants at a proper `/` boundary only: `src/engine/npc` owns `src/engine/npc/foo.ts` but not `src/engine/npcfoo.ts`. Renames/copies are owned only when both the new and original paths are owned.

## Reading the report

- `owned` entries are eligible for exact-path staging/committing.
- `foreign` entries belong to another lane. Leave them in place.
- `unknown` means no `--own` prefixes were supplied; it does not mean foreign.
- `stagedForeign` is the critical hazard: another lane has already put files in the index.

Parser warnings mean malformed or unusual porcelain input. Investigate rather than assuming the tree is clean.

## Foreign-index hazard

`git commit` without path restrictions sweeps the entire index, including foreign staged files. Before committing always compare the intended owned set with:

```bash
git diff --cached --name-only
```

If foreign files are staged, do not unstage or restore them without their owner's consent. Preferred commit pattern for tracked files already in the index:

```bash
git commit -F <message-file> -- <exact-owned-path-1> <exact-owned-path-2>
```

For newly created files, first stage exact paths:

```bash
git add -- <exact-owned-path>
```

Then commit with explicit pathspecs. Never use `git add -A`, `git add .`, or `git commit -a` for workflow work in this tree.

## Package and baseline overlaps

If an owned path is also foreign-dirty or foreign-staged, halt for user signoff before editing or committing that path. The usual examples are `package.json`, `bun.lock`, audit baselines, and files being actively modified by another lane. Unrelated owned files may continue, but the overlapped slice is blocked.

## When to halt

Halt instead of proceeding when:

- resolving foreign state would require `restore`, `reset`, `stash`, deletion, or overwriting bytes you do not own;
- the same file needs both your change and uncommitted foreign edits;
- the index contains staged foreign files and you are unsure whether explicit pathspec commit semantics are safe for the intended operation;
- ownership is ambiguous because no owned-path list was established;
- a worktree or branch operation would affect another lane.

Leaving foreign files untouched is correct. They are evidence of parallel work, not dirt to be cleaned.
