# Invocation assertion classification report

Generated from `scripts/audit/report-invocation-classification.ts`. Classifications: `companion-present` is derived mechanically from same-test evidence; `upgraded` / `legitimate-*` are hand-reviewed overlay entries; `review-needed` must reach zero.

## Totals

- companion-present: 254
- legitimate-cardinality-contract: 21
- review-needed: 5
- total occurrences: 280

## Review-needed inventory (5)

| occurrence | form |
| --- | --- |
| `tests/unit/components/KeshoEditor.test.tsx::clicking a preset applies its colors via the editor::mockSetKeshoConfig` | cardinality-only |
| `tests/unit/electron/mainSecurity.test.ts::will-navigate blocks navigation to foreign origins::event.preventDefault` | cardinality-only |
| `tests/unit/electron/mainSecurity.test.ts::will-navigate blocks unparseable URLs (fail-closed)::event.preventDefault` | cardinality-only |
| `tests/unit/electron/mainSecurity.test.ts::will-attach-webview prevents attachment::event.preventDefault` | cardinality-only |
| `tests/unit/engine/tick/basho.pipeline.test.ts::advanceOneDay during interim does NOT call phase01_basho_bouts::worldEngine.simulateBoutsForDay` | negative-bare |

