# Plan Hardening Playbook

## When to use

Use when the user supplies a draft implementation plan and asks for validation, spec-driven-development readiness, or conversion into autonomous execution instructions. The output is one updated execution-ready plan, not a separate review essay.

Placeholder meanings: `<plan-file>` is the draft plan path; `<validation-focus>` names any special systems, lanes, or constraints the user emphasized.

## Copy-paste prompt

```text
TASK:
Validate and harden <plan-file> into an execution-ready implementation plan.
PROJECT CONTEXT:
This is the sumo-manager-pro repository unless evidence in the plan proves otherwise. Treat <validation-focus> as a priority lens, but validate the whole draft.
IN SCOPE:
- Read the draft end-to-end and inspect the actual code/config/test infrastructure it depends on.
- Approve, partially approve, or disprove material claims with concrete evidence.
- Convert directional guidance into exact contracts: schemas, commands, filenames, constants, edge cases, failure modes, test fixtures, and acceptance gates.
- Integrate corrections directly into the draft plan.
OUT OF SCOPE / NON-GOALS:
- Do not implement the plan during validation.
- Do not mutate existing active or archived plan files other than the supplied draft.
- Do not broaden scope into unrelated refactors or gameplay tuning.
REQUIRED FIRST EVIDENCE:
- Read the complete draft.
- Inspect the current git status and the exact files/scripts/tests named by the draft before accepting its assumptions.
EXECUTION RULES:
- Use a verdict ledger with APPROVED / PARTIAL / DISPROVED / UNVERIFIED / DEFERRED.
- Explicitly separate measured facts from time-dependent observations.
- Preserve immutable historical artifacts; never propose overwriting different archive bytes.
- Require strict test-first scheduling for implementation behavior.
- Include vertical-slice wiring and player/NPC parity checks where gameplay behavior is in scope.
- Include measurement/balance evidence where simulation behavior is in scope.
- Include shared-tree ownership, preflight, exact-path commit, and foreign-overlap escalation gates.
- Use the controlled closeout disposition vocabulary.
VERIFICATION CONTRACT:
- The updated plan names exact commands, artifact schemas, red-first test files, acceptance thresholds, and baseline-regeneration gates.
- Every proposed command must exist in package/config evidence or be marked as a new deliverable.
- The final plan must state what is out of scope and when the agent must halt for user signoff.
CLOSEOUT FORMAT:
Return the single updated plan file content/path plus a concise list of the highest-impact corrections. Do not produce a separate standalone report unless the user explicitly asks.
```

## Agent execution checklist

1. Read the draft and all linked files; do not infer intent from the title alone.
2. Run read-only probes for commands, scripts, config keys, CI invocations, directory layout, and current plan state.
3. Test any ambiguous command exactly as written before approving it.
4. Convert vague words such as "robust", "near the top", "reasonable", or "safe" into executable predicates.
5. Pin unit tests as concrete inputs/fixtures/expected outputs and require red-state capture before implementation.
6. Pin artifact schemas and deterministic ordering wherever files are generated.
7. Define ownership, foreign-overlap behavior, stop conditions, and escalation gates.
8. Identify time-dependent evidence that must not become a fixed fixture.
9. Rewrite the plan in place with a validation record and implementation slices.
10. Re-read the final plan for internal consistency before asking for approval.

## Closure requirements

- The draft itself is updated; no separate report substitutes for it.
- Every major claim has a verdict and evidence or is removed.
- Exact verification commands are validated or explicitly marked as newly introduced.
- Test-first scheduling precedes implementation.
- Closeout uses `fixed`, `measured-null`, `accepted-risk`, `deferred-with-trigger`, `blocked-user-decision`, or `superseded` for residual items.
