---
name: more-better
description: Push implementation and simulation throughput higher while raising craft on gameplay feel, sumo rules, and UI honesty—by automating repetitive checks and eliminating workflow overhead.
---

# More Better Workflow for Basho

Use this skill when scaling features, simulation depth, or content across Basho without cutting corners on craft or drowning in manual overhead.

## Core Principles

1. **Automate repetition, protect craft:** Let fast commands, existing skills, and deterministic tests handle routine verification, scaffolding, and mechanical edits so human and model energy goes into bout feel (`bout-combat`, `sim`), sumo authenticity (`banzuke-torikumi`, `manage-stable`, `scout-recruit`, `train-rikishi`), and narrative/UI polish (`edit-bard-templates`, `ui-honesty-audit`).
2. **Design once, parameterize cleanly:** Prefer data-driven config, invariants, and shared helpers over one-off hacks or duplicated logic across simulation phases.
3. **Verify at the right fidelity:** Run targeted domain tests or `sim` during tight iteration loops; run broader checks (`check`, `test`, `verify-implementation`) before finishing a task.
4. **Stay honest about edge cases and UI:** Never mask simulation edge cases or invent UI claims that aren't backed by state (`ui-honesty-audit`, `honest-assessment`).

## Execution Loop

1. **Scope & route:** Identify whether the work is high-craft design/physics/rules or mechanical wiring/testing. Reuse existing project skills and agents instead of reinventing steps.
2. **Build with invariants:** Enforce phase boundaries, deterministic fallbacks, and clear data structures as you write code rather than leaving cleanup for a later audit pass.
3. **Validate fast, then confirm:** Run the fastest relevant test/sim check first; expand to domain/type/lint verification before reporting completion.
4. **Trim overhead:** Leave concise, accurate notes—avoid dumping verbose audit noise or unrequested edits into unrelated files.
