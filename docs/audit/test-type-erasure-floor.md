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

(None — the 2026-12-24 D19 wave migrated all three; see below.)

## Eliminated in the 2026-12-24 D19 wave

- `boutCardComponents.test.tsx` (3) → canonical `makeMatchRowData` fixture
  (`tests/helpers/utils/makeMatchRowData.ts`) built on `makeUIRikishi` with
  zero casts; type-dishonesty harvest corrected — the fixtures passed
  `heatBand: "cold"`, not a valid `RivalryHeatBand`, surviving only behind
  the cast and silently rendering nothing; migration uses `null`.
- `BoutCard.test.tsx` local factories → same canonical fixture; removed
  from the factoryDiscipline allowlist in the same commit.
- `sponsorTierLabels.behavior.test.tsx` (1 `assertionUnknown`) → tooltip
  capture seam narrowed to an explicit structural union +
  type-guarded capture; zero casts.
- `mainSecurity.test.ts` (1) → the `vi.fn()` constructor wrapping was pure
  cargo (tests never assert anything about the constructor); replaced with
  a plain constructor function via `Object.assign` — zero casts.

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
