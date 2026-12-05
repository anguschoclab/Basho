# Wiring Inventory

> Status: GENERATED
> Generated: 2026-12-05
> Commit: cd7950b71
> Methodology: AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/wiring-inventory-2026-10-08.md

Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.

| Category | Files | Lines |
| --- | --- | --- |
| APP | 6 | 767 |
| UI | 396 | 52386 |
| OTHER | 113 | 12857 |
| ENGINE | 535 | 114434 |
| LIB | 9 | 446 |
| PAGE | 39 | 5736 |
| PRESENTER | 82 | 8899 |
| STATE | 16 | 2436 |
