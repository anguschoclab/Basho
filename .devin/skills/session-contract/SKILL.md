---
name: session-contract
description: Use at the start and close of any non-trivial Devin implementation, validation, measurement, or audit session — establishes exact scope/non-goals, first evidence, verification, shared-tree ownership, issue ledger, live checkpoint cadence, follow-on capture, and controlled closeout dispositions so long flexible sessions do not drift.
---

# Session Contract

Use this skill whenever a session will edit code/docs, validate a plan, execute a playbook, or run long enough to need checkpoints. A question-only lookup can use the lightweight `question-only` playbook instead.

## Non-negotiable opening contract

Before implementation, establish these fields explicitly, either from the user's prompt or by asking the smallest necessary clarifying question:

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

Rules:

- Scope is a list of concrete deliverables, not intent words such as "improve" or "polish".
- Non-goals name adjacent work the agent must not casually absorb.
- Required first evidence means the first command/file/artifact that validates the premise before mutation.
- Verification contract names exact commands and acceptance conditions. Directional goals are not contracts.
- If package scripts, shared files, baselines, or other lanes can collide, ownership and escalation gates belong in execution rules.

## Issue ledger format

When the task tracks multiple findings, use a stable ledger table or list with these columns/fields:

```text
ID | claim/issue | verdict | evidence | disposition | owner/lane | next action
```

Useful verdicts are `APPROVED`, `PARTIAL`, `DISPROVED`, `UNVERIFIED`, and `DEFERRED`. Do not mark a claim approved from vibes, README text, or an unrun command.

## Live checkpoint cadence

For long-running sessions or implementation plans, maintain a `## Live checkpoint — YYYY-MM-DD` block in the active plan with:

- current phase
- HEAD at checkpoint
- owned uncommitted paths
- foreign/tree hazards
- verification state
- exact next action

Checkpoint whenever one of these occurs:

1. a slice or verification lane completes;
2. the tree/branch state materially changes;
3. work pauses or a session nears compaction;
4. a foreign-overlap or user-decision blocker appears;
5. at least once per seven-day span while the plan remains active.

A checkpoint exactly seven days old is fresh; eight days is stale under the registry contract.

## Follow-on capture rules

Capture discovered follow-ons explicitly. Do not silently expand the current scope. Every follow-on gets one of:

- execute now because it is necessary for the current contract;
- defer with trigger and named owner/lane;
- reject as out of scope;
- ask the user because it changes product/process intent or touches foreign state.

Follow-ons should cite concrete files/commands when known. Vague "later" notes are not sufficient for deferral.

## Closeout dispositions

Closeout uses only this controlled vocabulary:

- `fixed`
- `measured-null`
- `accepted-risk`
- `deferred-with-trigger`
- `blocked-user-decision`
- `superseded`

Every material issue, scope item, or residual risk gets one disposition plus evidence. Complete plans must carry a `## Closeout dispositions` or `## Residual dispositions` section before automated closeout is eligible.

## Shared-tree behavior

Pair this skill with `shared-tree-lanes` before staging or committing. If the current task has no code/doc mutation, do not manufacture a commit; evidence and concise closeout are enough.
