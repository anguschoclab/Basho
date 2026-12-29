# Bug-Fix Playbook

## When to use

Use for a concrete reproducible defect, regression, incorrect invariant, or failing behavior in existing functionality. If the bug report is speculative or externally sourced, first use `external-artifact-triage` to validate it.

Placeholder meanings: `<bug-id-or-description>` identifies the defect; `<suspected-paths>` is an optional list of implicated files/systems.

## Copy-paste prompt

```text
TASK:
Fix <bug-id-or-description> with a red-first behavioral pin and minimal root-cause correction.
PROJECT CONTEXT:
This is sumo-manager-pro. Initial suspects, if supplied: <suspected-paths>.
IN SCOPE:
- Reproduce or evidence the bug at current HEAD before editing.
- Add a focused failing test/pin that expresses correct behavior.
- Trace the root cause through the canonical engine/UI/test path.
- Implement the smallest safe fix and verify it.
OUT OF SCOPE / NON-GOALS:
- No unrelated refactors, formatting sweeps, dependency updates, or gameplay tuning.
- Do not weaken assertions, delete coverage, or tune expected values merely to make the pin green.
- Do not touch foreign in-flight files.
REQUIRED FIRST EVIDENCE:
- Capture current behavior with a focused test, diagnostic command, or deterministic fixture before implementation.
- Record the exact red command and failure output/location.
EXECUTION RULES:
- Strict red-first: write the behavioral pin before the fix.
- Prefer invariants and exact outputs over shallow shape assertions.
- Use seeded deterministic inputs where engine behavior is involved.
- If the suspected defect is not reproducible, classify the evidence and halt or narrow scope rather than speculative patching.
- Maintain canonical command paths and persistence semantics.
VERIFICATION CONTRACT:
- Focused test must move from red to green.
- Run the affected neighboring tests plus `bun run type-check` and relevant lint/test gates for the scope.
- No regressions in the full fast suite when the change is complete.
CLOSEOUT FORMAT:
Report root cause, red evidence, fix, verification commands/results, residual risk dispositions, and exact owned paths committed.
```

## Agent execution checklist

1. Reproduce or disprove the report at current HEAD.
2. Identify the canonical behavior contract, not just the crash site.
3. Write the failing pin before implementation.
4. Capture red output and keep it available for closeout.
5. Implement the minimal fix at the root cause.
6. Check edge cases created by the same defect class.
7. Run focused then broader verification.
8. Use preflight and exact-path commits.

## Closure requirements

- Red-to-green evidence is explicit.
- Root cause is stated in terms of mechanism, not symptoms.
- No unrelated files or foreign state are included.
- Residuals use controlled closeout dispositions.
