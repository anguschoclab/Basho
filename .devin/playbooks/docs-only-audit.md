# Docs-Only Audit Playbook

## When to use

Use when auditing, reconciling, or editing documentation, plans, audits, or process guidance without changing production/runtime behavior. Production discoveries are routed to the backlog or a separate lane, not fixed opportunistically.

Placeholder meanings: `<docs-scope>` is the file, directory, or documentation system under review; `<audit-question>` is the exact consistency or coverage question.

## Copy-paste prompt

```text
TASK:
Audit <docs-scope> for <audit-question> and update only documentation-scoped artifacts if requested.
PROJECT CONTEXT:
This is a docs-only lane in sumo-manager-pro. Production/source files are evidence inputs, not edit targets.
IN SCOPE:
- Compare documentation claims with current code, tests, commands, and git evidence.
- Mark stale, correct, partial, or unverifiable documentation claims.
- Edit docs only when the user explicitly asked for updates.
- Route production defects or behavior gaps to a follow-on ledger/backlog entry.
OUT OF SCOPE / NON-GOALS:
- No production fixes, refactors, generated baselines, dependency changes, or gameplay tuning.
- No cleanup of foreign in-flight files.
- No archival mutation of immutable historical documents.
REQUIRED FIRST EVIDENCE:
- Read the target docs and inspect at least one current code/test/config source for each material claim before changing prose.
EXECUTION RULES:
- Keep the lane reversible and narrow.
- Use exact commands/paths in updated docs.
- Prefer explicit dated evidence over timeless-sounding claims.
- Do not use documentation edits to hide unresolved drift; report it.
VERIFICATION CONTRACT:
- Run the smallest relevant docs/inventory/prose test or typo check when docs are edited.
- No production files are modified.
CLOSEOUT FORMAT:
Summarize corrected claims, unresolved drift, and routed follow-ons with controlled dispositions.
```

## Agent execution checklist

1. Define the documentation scope and whether edits are authorized.
2. Validate claims against current source/tests/config before editing.
3. Separate "documentation wrong" from "production behavior wrong".
4. Route production issues to follow-ons instead of fixing them.
5. Update only owned docs paths.
6. Run targeted documentation gates and prose checks.

## Closure requirements

- No production/runtime diff.
- Documentation changes cite the evidence model they now reflect.
- Unresolved or out-of-scope discoveries use controlled dispositions.
- Shared-tree commit uses exact owned paths if a commit is requested.
