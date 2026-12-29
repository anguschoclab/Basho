# Devin Playbooks

Playbooks are copy-paste session starters plus execution/closure checklists. Choose the narrowest one that matches the task; combine only when the user explicitly asks for a compound lane.

| Playbook | Use for |
|---|---|
| `plan-hardening.md` | SDD validation and conversion of a draft into executable contracts |
| `question-only.md` | read-only questions that need concise file:line evidence |
| `docs-only-audit.md` | documentation/process audits that must not alter production behavior |
| `bug-fix.md` | reproducible defects with red-first behavioral pins |
| `feature-implementation.md` | gameplay, engine, UI, persistence, or command-path additions |
| `measurement-calibration.md` | simulation measurement, balance validation, and tuning decisions |
| `external-artifact-triage.md` | validating pasted transcripts, screenshots, IDE claims, or external diagnostics |
| `sweep-codemod.md` | broad mechanical edits routed through safe-codemod discipline |
| `plan-closeout.md` | evidence-backed completion and immutable archival of active plans |

The common session contract labels are mandatory in every non-README prompt. Replace every angle-bracket placeholder before sending a prompt; the surrounding playbook explains what each placeholder means.
