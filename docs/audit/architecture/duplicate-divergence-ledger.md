# Duplicate and Divergence Ledger

> Status: GENERATED, hand-corrected 2026-12-22 (rows verified against current truth with dated evidence; four of seven rows closed)
> Generated: 2026-12-05
> Commit: 4ea055fe6
> Methodology: Seeded from validated plan evidence. Literal duplicate exports are already zero; this ledger tracks semantic review work.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| Candidate | Current verdict | Required next step |
| --- | --- | --- |
| sponsor tier labels/economics | OPEN — unverified since 2026-12-05 seed | characterize both paths; merge unique behavior; migrate consumers |
| rank/division ordering/display | OPEN — unverified since 2026-12-05 seed | inventory canonical helpers and UI display variants |
| rivalry heat bands | OPEN — unverified since 2026-12-05 seed; surface check 2026-12-22 shows a single canonical `toRivalryHeatBand` export in descriptorBands.ts but the rivalry lane is under active refactor — verify after it settles | equivalence-test before consolidation |
| kachi-koshi/kachi-nokori logic | ✅ CANONICALIZED 2026-12-22 — the three literal `wins > losses` re-implementations now route through the canonical `isKachiKoshi` in banzukeHelpers (almanac/career.ts, governance/services/YokozunaService.ts, economy/KachiNokoriService.ts). DISCLOSED edge-case delta: literal and canonical are mathematically identical when absences count against the record (canonical `wins >= floor(fights/2)+1` ⟺ `wins > losses+absences` under complete accounting), so the change is behavior-preserving except in the partial-participation edge (e.g. 7-2-6), where canonical is STRICTER — the real-world-correct direction (kyujo cannot credit kachi-koshi on a majority of completed bouts only). Verified: typecheck exit 0, owning suites 159/159 green (ydcAccountability, kachiNokori, almanac, governance-surface, serviceObjects). | none — row closed |
| finance/NPC parity calculators | ✅ CLOSED 2026-12-22 on architecture evidence — single canonical breakdown source (`FinanceCalculator`/`calculateHeyaWeeklyFinances`); `NPCFinanceCalculator` is a wrapper around it, not a parallel implementation; `tests/unit/engine/npc/npcFinanceParity.test.ts` parity infrastructure exists and is current (updated 2026-12-22) | none — row closed |
| uiDigest/engineAccess/worldAccess overlap | ✅ MOOT 2026-12-22 — the question is factually obsolete: `engineAccess.ts`, `worldAccess.ts`, `uiModels.ts` and the other grab-bag barrels were deleted in the Wave-7 presenter restructure (`37b67bd97`, 2026-12-05), replaced by seven intentional modules (types/format/constants/reads/interactive/actions/utils) | none — row closed |
| test factories/mock builders | ✅ RESOLVED 2026-12-22 — the factory migration program completed with the deletion endgame (`631cfc0dc`): legacy facades MockFactory.ts/utils.ts deleted, canonical factoryCore+fixtureResidents finalized, anti-backsliding ratchet `8151bc482` in place | none — row closed |
