/**
 * nhatnguyetRenderStubs.ts — build-time stubs for the @nhatnguyet rendering
 * modules (bat-tu/dist/ve-svg.js, bat-tu/dist/van-ban.js).
 *
 * Why this exists: the engine uses only the pure calculation surface of the
 * bazi/lunar libraries (castBaZi, toLunar, solarTerms), but those functions
 * live behind `export *` barrel chains that also pull the SVG chart renderer
 * (~23kB raw) and the prose text renderer (~9kB raw) into every bundle.
 * Rolldown does not tree-shake unused star-re-exported modules even when
 * declared side-effect-free (verified 2026-12-22), and the packages' exports
 * maps block deep imports, so vite.config.ts aliases the two rendering
 * modules here instead.
 *
 * Nothing in the engine calls these render functions (verified by grep and
 * by the fact that the calculation API never invokes them — they back the
 * separate renderBaziSvg/chartToText exports). If that ever changes, the
 * tripwire error below surfaces immediately at runtime rather than silently
 * rendering nothing.
 */

function renderStubTripwire(): never {
  throw new Error(
    "@nhatnguyet render module invoked but aliased to a stub — the engine " +
      "bundles only the calculation surface. Remove the alias in vite.config.ts " +
      "if chart rendering is ever needed."
  );
}

export const veBatTuSvg = renderStubTripwire;
export const renderBaziSvg = renderStubTripwire;
export const chartToText = renderStubTripwire;
export const baZiToText = renderStubTripwire;
export const SOURCE_LINE = {};
