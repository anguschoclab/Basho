# Wiring Inventory

> Status: GENERATED
> Generated: 2026-12-05
> Commit: a00cf403e
> Methodology: AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/wiring-inventory-2026-10-08.md

Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.

| Category | Files | Lines |
| --- | --- | --- |
| APP | 6 | 788 |
| UI | 395 | 52573 |
| OTHER | 113 | 12879 |
| ENGINE | 538 | 114254 |
| LIB | 9 | 446 |
| PAGE | 39 | 5726 |
| PRESENTER | 83 | 8960 |
| STATE | 16 | 2491 |
