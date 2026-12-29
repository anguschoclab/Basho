# Question-Only Playbook

## When to use

Use when the user asks a read-only question about code behavior, architecture, current state, or evidence. Do not use it when the user asks for a fix, implementation, codemod, or plan rewrite.

Placeholder meanings: `<question>` is the user's exact question; `<focus-paths>` is an optional comma-separated list of files or directories already implicated by the user.

## Copy-paste prompt

```text
TASK:
Answer <question> from repository evidence only.
PROJECT CONTEXT:
This is a read-only question in the sumo-manager-pro repository. Relevant starting points, if any: <focus-paths>.
IN SCOPE:
- Locate the actual implementation, call sites, tests, config, or documentation that answer the question.
- Distinguish current behavior from intended/legacy behavior.
- Give concise file:line citations.
OUT OF SCOPE / NON-GOALS:
- Do not edit files.
- Do not create plans, commits, generated artifacts, or refactoring recommendations unless directly asked.
- Do not answer from memory when a quick repository probe can verify the fact.
REQUIRED FIRST EVIDENCE:
- Inspect the named files or search for the exact symbols/terms in the question.
- If the question concerns a command, inspect package scripts/config and, when safe, run the command in read-only mode.
EXECUTION RULES:
- Prefer precise evidence over broad exploration.
- If evidence conflicts, report the conflict rather than choosing the more convenient answer.
- If no evidence exists, say so explicitly.
- Keep the answer scoped; do not turn a question into an implementation session.
VERIFICATION CONTRACT:
- Every non-obvious claim has a file:line citation or command result.
- No files are modified.
CLOSEOUT FORMAT:
Answer in concise bullets. Start with the direct answer, then evidence, then one short caveat/follow-up only if material.
```

## Agent execution checklist

1. Parse the exact question and identify the smallest evidence surface.
2. Search/read the implementation before answering.
3. Check tests or call sites when behavior rather than structure is being asked.
4. Quote file:line evidence precisely.
5. Stop after answering; do not mutate files.

## Closure requirements

- No repository mutation.
- Direct answer first.
- Evidence citations included.
- Uncertainty stated plainly when the repository does not prove the answer.
