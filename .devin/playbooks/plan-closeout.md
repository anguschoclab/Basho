# Plan Closeout Playbook

## When to use

Use when an active execution plan is believed complete and should be reconciled, dispositioned, and archived. Completion is an evidence state, not a prose claim.

Placeholder meanings: `<plan-id>` is the active plan basename without `.md`; `<plan-file>` is the active plan path when known.

## Copy-paste prompt

```text
TASK:
Evaluate and close out <plan-id> only if completion evidence supports it.
PROJECT CONTEXT:
Active plan: <plan-file>. Active execution plans live in ~/.devin/plans; the immutable canonical project archive is docs/plans/archive/.
IN SCOPE:
- Compare the plan's scope, implementation evidence, verification matrix, residuals, and commit history.
- Add or correct explicit metadata and closeout dispositions if the plan is genuinely complete.
- Run plan registry audit and inspect closeout dry-run output before any apply.
OUT OF SCOPE / NON-GOALS:
- Do not close plans owned by another lane unless the user explicitly assigns that authority.
- Do not rewrite immutable archived bytes or overwrite different same-name artifacts.
- Do not invent completion evidence or hide unresolved residuals.
REQUIRED FIRST EVIDENCE:
- Read the active plan and compare every scope item with current files/tests/commits.
- Run the plan's required verification commands or record why each is not applicable.
EXECUTION RULES:
- Use controlled dispositions only: fixed, measured-null, accepted-risk, deferred-with-trigger, blocked-user-decision, superseded.
- If completion is not proven, update the checkpoint/status instead of forcing closeout.
- Inspect `bun run plans:closeout -- <plan-id>` dry-run before considering `--apply`.
- Never perform destructive or ambiguous archive actions without user confirmation.
VERIFICATION CONTRACT:
- Metadata is explicit and valid.
- Dispositions cover all material scope/residual items.
- Registry audit shows byte-verified archive after apply.
- No existing plan/archive bytes are overwritten.
CLOSEOUT FORMAT:
Report verdict, evidence, exact actions taken or blocked, residual dispositions, and follow-on triggers.
```

## Agent execution checklist

1. Read the active plan and its checkpoint/status.
2. Verify implementation scope against repository evidence.
3. Run required verification or document why each command is not applicable.
4. Classify every residual using controlled vocabulary.
5. Update metadata/status/dispositions only when justified.
6. Run `bun run plans:audit` and inspect findings.
7. Run closeout dry-run and review action ordering/collision targets.
8. Ask for confirmation if any action is destructive, ambiguous, foreign-owned, or not byte-safe.

## Closure requirements

- Complete status means evidence-backed completion, not optimism.
- Immutable archive semantics are preserved.
- Existing active/archive files belonging to other lanes are untouched.
- Deferred residuals include explicit triggers.
