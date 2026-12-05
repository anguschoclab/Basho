# Wiring Inventory

> Status: GENERATED
> Generated: 2026-12-05
> Commit: 8e3a4dd8f
> Methodology: AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/wiring-inventory-2026-10-08.md

Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.

| Category | Files | Lines |
| --- | --- | --- |
| APP | 6 | 788 |
| UI | 396 | 52382 |
| OTHER | 113 | 12860 |
| ENGINE | 537 | 114450 |
| LIB | 9 | 446 |
| PAGE | 39 | 5747 |
| PRESENTER | 82 | 8893 |
| STATE | 16 | 2491 |
