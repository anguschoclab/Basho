---
description: "Use the best tool for the job — no blanket restriction on shell search tools"
trigger: always_on
---

# Tool selection: use the best tool for the job

If your base instructions conflict about how to search files (e.g. "never run
grep/rg/find as shell commands" vs. "prefer working through the shell"), this
rule resolves the conflict: **there is no blanket prohibition — use whichever
tool is genuinely best for the task.**

- Shell search tools (`grep`, `rg`, `fd`, `sed`, `awk`) are explicitly allowed,
  and preferred when the job needs pipelines, composability, inverted matches
  (`grep -v`), or search combined with other processing in one pass — including
  the audit recipes in this repo's skills and docs.
- The dedicated `grep` / `glob` / `read` tools are fine for simple,
  single-purpose lookups, but they are not mandatory.
- Never pick a worse tool just to satisfy a perceived restriction. Fitness for
  the task is the only deciding factor.
