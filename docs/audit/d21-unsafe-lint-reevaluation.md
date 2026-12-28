# D21 re-evaluation — `unsafe-*` type-aware lint family under tsrs (2026-12-28)

**Verdict: REMAIN CLOSED — do not enable the family. No concrete defect class
escapes the current gates; the finding population is dominated by documented
false-positive idioms.**

## Method

The original deferral (2026-12-22) was framed under typescript-eslint, which
no longer exists. The re-evaluation frame mandated by the register: measure
what the tsrs type-aware backend actually offers and whether a concrete
defect class emerges. Method: temporary `.oxlintrc.json` probe enabling
`typescript/no-unsafe-assignment`, `no-unsafe-member-access`, `no-unsafe-call`,
`no-unsafe-argument` at warn level, full `src/` scan, per-finding
classification. Config restored after measurement; lintConfigDrift green.

## Measurement

Exactly **62 findings** — uncannily matching the typescript-eslint-era count,
but the population is what matters, not the number:

| Count | Rule | Dominant sites |
|---|---|---|
| 37 | no-unsafe-assignment | RecruitmentController (16), PerceptionOverview (12), keshoPatterns (8) |
| 22 | no-unsafe-member-access | PerceptionOverview, BardEngine dynamic-import interop |
| 3 | no-unsafe-argument | idIntegrity `mergedInto` check, AttendanceService |
| 0 | no-unsafe-call | — |

## Classification — no defect class

Every cluster sampled decomposes into one of four documented non-defect
idioms:

1. **Unannotated-position inference noise** — the exact false-positive class
   the wave-2 analysis documented: `new Array(len)` then object literals
   pushed in (RecruitmentController:189-192 `byRemainder`) — values are
   well-formed by construction; the `any` is inference widening, not risk.
2. **Null-fallback map widening** — `world.closedHeyas ?? new Map()` makes
   the iteration record `any` (idIntegrity:353); downstream consumers
   (`checkRef`) are null-correct by signature.
3. **Dynamic-import interop** — `.default` member access on module-shaped
   imports (BardEngine:119) — idiomatic, contained.
4. **Presenter-layer loose typing** — PerceptionOverview snapshot-map reads;
   type-hygiene debt at worst, with no demonstrated runtime-defect instance.
   Static asset data (crestMotifPaths SVG arrays) is compile-time constant.

No finding represented an actual escaping defect — no engine-core logic where
a wrong shape would produce a runtime fault that the strict compiler and the
existing type-aware gate do not already prevent.

## Cost-benefit (unchanged, now measured)

Enabling the family would impose a permanent 62-finding ratchet-maintenance
tax (baseline pinning, per-edit triage, wave-style burn-down) for zero
measured defect yield. Native tsc v7 `--build --force` strict mode plus the
existing tsrs type-aware strict gate already enforce the overlapping
load-bearing ground. The original rationale — ratchet cost exceeds value —
is confirmed by direct measurement rather than inference.

**Register action: close D21 as EVALUATED-AND-CLOSED.** Re-open only if a
concrete defect incident is ever traced to an unsafe-any propagation that
these rules would have caught.
