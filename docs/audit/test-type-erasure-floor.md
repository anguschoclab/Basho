# Test type-erasure floor — sanctioned seam registry

Enumerates every remaining `as unknown as X` double assertion and
`assertionUnknown` site in `tests/` as of 2026-12-20, with the boundary each
conversion crosses and the surface it omits. This is the floor the
consolidated test-quality plan converges on: every entry must be either a
documented canonical seam (centralized in shared helpers, or in-place where
the seam is inherently file-specific) or a tracked migration target.

**Rule:** new `as unknown` conversions in test files are not acceptable
outside this registry. Put the conversion in a canonical helper
(`tests/helpers/utils/`), document boundary + missing surface, and keep call
sites cast-free.

## Sanctioned canonical seams (documented, centralized)

| File | Count | Boundary | Missing surface |
| --- | --- | --- | --- |
| `tests/helpers/utils/mockWorker.ts` | 2 | node/jsdom globalThis + partial stub → `Worker` interface / worker global surface | full Worker statics, `self` worker-scoop semantics beyond postMessage/onmessage |
| `tests/helpers/utils/domStubs.ts` | 3 | jsdom/React — `File` (128 MiB gate unallocatable), React synthetic `KeyboardEvent` (non-constructible), `CanvasRenderingContext2D` (jsdom canvas null) | all Blob/File members but size+text; ~40 synthetic-event members; ~60 canvas-2d members |
| `tests/setup/setup.ts` | 2 | jsdom — `matchMedia` + `ResizeObserver` unimplemented | change-event dispatch/listener bookkeeping; observation callbacks |
| `tests/unit/engine/utils.ts` | 1 | scripted RNG double → `SeededRNG` class | full class surface beyond `next`/`nextInt`/`fork`/`uuid` |

## Documented in-place seams (inherently file-specific)

| File | Count | Boundary | Reason it cannot centralize |
| --- | --- | --- | --- |
| `tests/unit/components/v7-ui-pins.test.tsx` | 1 | zustand — partial selector implementation → curried `typeof useGameStore` hybrid | the mockImplementation shape is specific to this file's selector usage; vi.mocked replaces the module binding wholesale |

## Tracked migration targets (in foreign in-flight files at measurement time)

| File | Count | Planned migration |
| --- | --- | --- |
| `tests/unit/components/game/boutCardComponents.test.tsx` | 3 | canonical `makeMatchRowData` fixture built on `makeUIRikishi` (plan phase 1B.3) |
| `tests/unit/components/economy/sponsorTierLabels.behavior.test.tsx` | 2 (`as unknown`) | narrow Recharts tooltip capture seam to an explicit structural interface (plan phase 1B.4) |
| `tests/unit/electron/mainSecurity.test.ts` | 1 | inspect on commit of foreign work; likely electron-ipc boundary seam |

## Eliminated in the 2026-12-20 wave

- `workerWritePath.test.ts` (4) → canonical `mockWorkerGlobal()` + sibling cleanup form
- `FinanceCalculator.test.ts` (6) → `MockFactory.createSponsor/createKoenkai/createSponsorPool`; invalid legacy shapes (gold/bronze tiers, `id` for `sponsorId`) removed; vacuous-zero sponsor expectation strengthened to real nonzero income
- `v19Regressions.test.ts` (1) → production `RecoveryTickResult` return type used directly
- `nhkNarrativeGaps.test.ts` (2) → typed `Array.isArray` guards replace payload casts
- `saveload.test.ts` (2) → canonical `stubFileForSizeGate`
- `sonner.test.tsx` (1) → dead duplicate of the centralized setup.ts matchMedia seam removed
- `a11y.test.ts` (1) → canonical `stubKeyboardEvent`
- `boutCanvas/draw.test.ts` (1) → canonical `stubCanvasContext2D`
- `flowActionsPendingTick.test.tsx` (2) → canonical `mockWorker()`
