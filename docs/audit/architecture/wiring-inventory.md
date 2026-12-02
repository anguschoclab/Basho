# Wiring Inventory

> Status: GENERATED
> Generated: 2026-12-02
> Commit: 5a6b5fe5a
> Methodology: AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/wiring-inventory-2026-10-08.md

Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.

| Category | Files | Lines |
| --- | --- | --- |
| APP | 6 | 767 |
| UI | 392 | 51526 |
| OTHER | 113 | 12692 |
| ENGINE | 489 | 104668 |
| LIB | 9 | 447 |
| PAGE | 39 | 5951 |
| PRESENTER | 80 | 8553 |
| STATE | 16 | 2373 |
