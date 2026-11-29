# Test Audit Findings — Dead Subject Scan

Generated: 2026-11-29T18:52:08.288Z by `scripts/find-dead-test-subjects.ts`

Scanned 1210 test files; 4 files flagged.

**Review required before deleting anything** — a missing path can be an
intentional regression pin asserting a file was deleted (e.g. menu-core.tsx),
not a stale subject.

| File | Kind | Missing subject | Detail |
|------|------|-----------------|--------|
| `tests/unit/audit/npc-legacy-path.test.ts` | fs-path | `src/engine/npcAI.ts` | readSrcFile target missing |
| `tests/unit/audit/orphan-gaps.test.ts` | fs-path | `src/components/ui/menu-core.tsx` | join(...) resolves to missing path |
| `tests/unit/audit/roster-cap-and-free-agency.test.ts` | fs-path | `src/engine/recruitment/overflow.ts` | readSrcFile target missing |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/engine/_archive` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/engine/systems` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/engine/data` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/utils` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/store` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/contexts` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/tests` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `e2e` | join(...) resolves to missing path |
| `tests/unit/meta/repoStructure.test.ts` | fs-path | `src/engine/_archive/README.md` | join(...) resolves to missing path |
