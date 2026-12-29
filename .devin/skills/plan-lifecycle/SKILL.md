---
name: plan-lifecycle
description: Use when creating, validating, checkpointing, auditing, resuming, or closing Devin execution plans — defines the active/home-archive/repo-archive truth model, metadata/checkpoint/disposition contracts, plans:audit usage, byte-immutable closeout and collision behavior, and safe resume semantics.
---

# Plan Lifecycle

The lifecycle exists to keep machine-local active plans and immutable project history consistent without moving active work into the repository.

## Truth model

- `~/.devin/plans/` is the active execution workspace used by Devin `write_plan` links.
- `~/.devin/plans/archive/` is the machine-local home archive.
- `docs/plans/archive/` is the canonical immutable project archive.
- Archived bytes are historical records. Never overwrite a different archived file just because it has the same basename.
- `.devin/local/` is machine-local generated state and is never committed.

Do not move, close, rewrite, or “fix” another plan merely because it looks stale. Classification evidence is advisory; ownership belongs to the lane/user.

## Metadata block

New or resumed plans should carry this HTML comment within the first 40 lines, conventionally after the generated title/summary:

```html
<!-- devin-plan
project: sumo-manager-pro
status: active
lane: <kebab-case-lane>
updated: YYYY-MM-DD
-->
```

Values are lowercase. Explicit metadata wins over keyword inference. Valid statuses are `active`, `blocked`, `complete`, and `resumed`; projects are `sumo-manager-pro`, `foreign`, and `unknown`.

Active/resumed plans need `## Live checkpoint — YYYY-MM-DD`. Exactly seven days old is fresh; eight days is stale. Complete sumo plans need `## Closeout dispositions` or `## Residual dispositions` containing at least one controlled disposition keyword.

## Audit command

Run:

```bash
bun run plans:audit
```

Useful variants:

```bash
bun run plans:audit -- --write
bun run plans:audit -- --strict
bun run plans:audit -- --strict-warnings
```

`--write` creates `.devin/local/plan-registry.md` and `.devin/local/plan-registry.json`. Audit is advisory by default because legacy plan anomalies are expected. `--strict` exits nonzero on error findings; `--strict-warnings` also treats warnings as failures. A nonzero adoption result is a reconciliation signal, not license to mutate foreign plans.

## Closeout eligibility

Automated closeout is eligible only when all are true:

1. the active file exists;
2. metadata explicitly says `project: sumo-manager-pro`;
3. metadata explicitly says `status: complete`;
4. closeout/residual dispositions are present.

Always inspect the dry run first:

```bash
bun run plans:closeout -- <plan-id>
```

Only after reviewing actions should an apply run be considered:

```bash
bun run plans:closeout -- <plan-id> --apply
```

## Immutable archive and collision behavior

- No repo collision: closeout copies exact active bytes to `docs/plans/archive/<plan-id>.md`.
- Same-name different repo bytes: the target becomes `<stem>-closeout-<sha8>.md`.
- Byte-identical content already anywhere in the repo archive: no second repo copy is needed.
- Home archive normally receives the same selected filename.
- Occupied same-name home bytes: target becomes `<stem>-home-<sha8>.md` or the active file is deleted as redundant if the target already has identical bytes.
- Occupied collision-safe targets with different bytes abort. The tool never overwrites them.
- If active bytes change between planning and execution, closeout aborts before unlinking.

Legacy plans are not automatically eligible. Add explicit metadata and dispositions first, deliberately.

## Resume semantics

A resumed plan must update metadata `status` to `resumed`, refresh `updated`, and maintain a live checkpoint. If it later closes, the old archive snapshot remains immutable; new bytes receive a collision-safe filename rather than replacing history.

## Closeout evidence

A plan is not complete because its prose says “done”. Completion evidence should name focused tests, full verification commands, commit hashes when applicable, and residual dispositions using only `fixed`, `measured-null`, `accepted-risk`, `deferred-with-trigger`, `blocked-user-decision`, or `superseded`.
