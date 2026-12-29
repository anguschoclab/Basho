# Sweep Codemod Playbook

## When to use

Use for broad mechanical edits across many files or occurrences: renames, copy normalization, token stripping, pattern conversion, import rewrites, or repetitive structural migration. Always pair this playbook with the existing `safe-codemod` skill; do not duplicate or weaken its discipline.

Placeholder meanings: `<codemod-target>` is the exact pattern/text to change; `<protected-tokens>` lists tokens/contexts that must not change.

## Copy-paste prompt

```text
TASK:
Perform the sweep codemod for <codemod-target> using safe-codemod discipline.
PROJECT CONTEXT:
Protected tokens/contexts include <protected-tokens>. This is a shared-tree repository; stage exact owned paths only.
IN SCOPE:
- Enumerate occurrences and classify them into transform versus keep-set before editing.
- Build a reversible scripted/mechanical transform with occurrence-level protection.
- Verify with exact typecheck/lint/test/run gates appropriate to the touched surface.
OUT OF SCOPE / NON-GOALS:
- No blind global replace.
- No semantic redesign hidden inside the mechanical sweep.
- No foreign files, generated artifacts, or unrelated cleanup.
REQUIRED FIRST EVIDENCE:
- Produce a count/classification sample and explicit keep-set before transformation.
- Confirm the transform target is never used as code in contexts outside the intended edit class.
EXECUTION RULES:
- Invoke and follow the `safe-codemod` skill.
- Prefer AST-aware tooling for code-shaped transforms; use text tools only for prose-shaped transforms.
- Transform in a recoverable slice; if corruption appears, revert to the known-good state and fix the script rather than forward-patching damage.
- Keep identifiers, object keys, enum/comparison values, imports, and numeric separators protected.
VERIFICATION CONTRACT:
- Zero unintended occurrences of the old target in the intended class.
- Keep-set spot checks remain byte- or semantics-identical.
- Typecheck, lint, focused tests, and any affected app/runtime smoke pass.
CLOSEOUT FORMAT:
Report occurrence counts before/after, protected keep-set, verification evidence, residual misses with controlled dispositions, and exact owned paths.
```

## Agent execution checklist

1. Invoke `safe-codemod` immediately.
2. Count and classify occurrences before editing.
3. Build the keep-set explicitly.
4. Create the smallest transform script or controlled edit sequence.
5. Run transform and inspect a diff sample before broad continuation.
6. Verify no code identifiers or protected prose were corrupted.
7. Run required gates and revert/redo cleanly if corruption is detected.

## Closure requirements

- Transform/keep-set counts are reported.
- No forward-patched corruption remains.
- Verification evidence is exact.
- Foreign state was never swept.
