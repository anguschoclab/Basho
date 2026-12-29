# Feature Implementation Playbook

## When to use

Use for new gameplay, engine, UI, persistence, narrative, or workflow-facing functionality. Use the narrowest vertical slice that proves the feature end-to-end rather than a broad speculative buildout.

Placeholder meanings: `<feature-name>` is the feature; `<feature-contract>` is the user-visible behavior and constraints; `<lane>` is the shared-tree lane name.

## Copy-paste prompt

```text
TASK:
Implement <feature-name> as a narrow, verified vertical slice.
PROJECT CONTEXT:
Feature contract: <feature-contract>. Shared-tree lane: <lane>.
IN SCOPE:
- Define exact types/constants/edge cases and test contracts before implementation.
- Implement the smallest complete path from engine truth to any required worker command, persistence, presenter projection, and UI surfacing.
- Add focused tests at each necessary layer.
- Include player/NPC parity assessment when the feature is an action or information channel.
OUT OF SCOPE / NON-GOALS:
- No unrelated cleanup, broad balance retuning, dependency churn, or speculative future extensibility.
- Do not add engine-mutating actions to reducer slices when the worker command path is canonical.
- Do not bypass persistence, fog-of-war, determinism, or seed discipline for convenience.
REQUIRED FIRST EVIDENCE:
- Inspect the nearest existing analogous feature and its tests before choosing patterns.
- Write or update red tests that express the feature contract before implementation.
EXECUTION RULES:
- Use the canonical EngineCommand union → worker handler → resolveImpacts/syncAndDigest → sendCommand path for player-triggered engine mutations.
- Use seeded RNG only; never Math.random().
- Put tunable values in the appropriate constants module rather than scattering magic numbers.
- Update persistence/schema deliberately when world truth changes; otherwise state why no schema change is needed.
- Surface player-visible truth through presenters/UI and NPC-reachable actions through the weekly AI/perception channel where applicable.
- Use exact-path staging and lane preflight in the shared tree.
VERIFICATION CONTRACT:
- Focused tests red before implementation and green after.
- Run neighboring tests, `bun run type-check`, lint, and the full fast suite before close.
- Run simulation/determinism or measurement gates when gameplay truth changes.
CLOSEOUT FORMAT:
Report implemented vertical slice, parity decision, persistence decision, verification evidence, residuals with controlled dispositions, and exact commit paths.
```

## Agent execution checklist

1. Find an analogous feature and copy architectural intent, not just syntax.
2. Write the contract tests first and capture red evidence.
3. Implement types/constants/core behavior.
4. Wire canonical command or read path deliberately.
5. Project/surface UI truth without leaking hidden information.
6. Assess and test player/NPC parity when applicable.
7. Verify persistence compatibility or intentional migration behavior.
8. Run focused and broader verification before committing exact paths.

## Closure requirements

- The feature is reachable end-to-end or the missing layer is an explicit residual.
- Determinism/seed use is verified where relevant.
- Player/NPC parity is explicit: implemented, not applicable, or deferred with trigger.
- Verification evidence names exact commands.
- Closeout dispositions use the controlled vocabulary.
