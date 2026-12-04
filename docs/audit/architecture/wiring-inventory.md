# Wiring Inventory

> Status: GENERATED
> Generated: 2026-12-04
> Commit: 1120e6bbb
> Methodology: AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/wiring-inventory-2026-10-08.md

Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.

| Category | Files | Lines |
| --- | --- | --- |
| APP | 6 | 767 |
| UI | 394 | 52030 |
| OTHER | 113 | 12718 |
| ENGINE | 526 | 110967 |
| LIB | 9 | 447 |
| PAGE | 39 | 5952 |
| PRESENTER | 82 | 8805 |
| STATE | 16 | 2431 |
