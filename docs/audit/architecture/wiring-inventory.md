# Wiring Inventory

> Status: GENERATED
> Generated: 2026-12-28
> Commit: f880fecea
> Methodology: AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/wiring-inventory-2026-10-08.md

Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.

| Category | Files | Lines |
| --- | --- | --- |
| APP | 6 | 795 |
| UI | 398 | 53163 |
| OTHER | 120 | 14851 |
| ENGINE | 574 | 127803 |
| LIB | 9 | 446 |
| PAGE | 40 | 5813 |
| PRESENTER | 87 | 10325 |
| STATE | 16 | 2513 |
