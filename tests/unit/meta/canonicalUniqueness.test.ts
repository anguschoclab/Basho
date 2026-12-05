/**
 * canonicalUniqueness.test.ts — Wave 8 uniqueness-evidence ratchet.
 *
 * The wave's exit criterion: zero known non-unique duplicate implementations;
 * surviving lookalikes have explicit uniqueness evidence. The behavioral side
 * is pinned by tests/unit/audit/dedup-characterization.test.ts (canonical
 * truth tables) and duplicateExportGate.test.ts (zero-tolerance export-name
 * collisions). This ratchet pins the *structural* side for the surfaces Wave 8
 * consolidated — duplication of these exact shapes was the historical failure
 * mode, and without a scan it silently re-grows:
 *
 *   1. DIVISION_ORDER — hand-rolled full-order division arrays were scattered
 *      across pages/presenters/components until the canonical constant landed
 *      in engine/banzuke/rankHierarchy.ts. Any new 4+-division literal array
 *      outside the canonical file is a re-duplication.
 *
 *   2. DIVISION_LABELS — the capitalized label map was re-defined in
 *      DivisionRecordsCard. Any new makuuchi:"Makuuchi" keyed map outside the
 *      canonical file is a re-duplication. (Narrative-prose label tables like
 *      stakes.ts's "the top division" are a different register — not scanned.)
 *
 *   3. Rivalry heat bands — the cold/warm/hot/inferno parallel scale was the
 *      original semantic divergence (audit H4/R1); after consolidation the
 *      one-line wrapper indirections were deleted outright. Re-introducing a
 *      wrapper (`getHeatBand`/`getDisplayHeatBand`) or a parallel band-name
 *      scale is forbidden — consumers call toRivalryHeatBand directly.
 *
 *   4. Worker command plumbing — the standard shape lives in
 *      commands/standard.ts. Handlers that re-implement the exact boilerplate
 *      (`resolveImpacts` + `syncAndDigest` + the no-world rejection tail in a
 *      single function body) outside the divergent-allowlist are migration
 *      stragglers. Divergent handlers (direct mutation, mid-mutation
 *      validation, conditional sync, result-based rejection) are allowlisted
 *      explicitly — the list may only shrink.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { findFiles, SRC, normalizePathSlashes } from "@tests/helpers/fsScan";

function productionFiles(dir: string): string[] {
  return findFiles(join(SRC, dir), { exclude: /\.(test|spec)\./ });
}

function scan(files: string[], pattern: RegExp): string[] {
  const hits: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    if (pattern.test(src)) hits.push(normalizePathSlashes(file));
  }
  return hits;
}

describe("canonical uniqueness — Wave 8 anti-re-duplication ratchet", () => {
  it("no hand-rolled full-order division arrays outside the canonical home", () => {
    // A literal array starting makuuchi→juryo→makushita is division-order
    // duplication regardless of trailing length. The canonical file itself
    // and pre-existing partial-order subset logic (2-3 divisions, different
    // semantics) are not matched.
    const offenders = scan(
      [...productionFiles("pages"), ...productionFiles("components"), ...productionFiles("presenters")],
      /\[\s*"makuuchi"\s*,\s*"juryo"\s*,\s*"makushita"/
    );
    expect(offenders).toEqual([]);
  });

  it("no duplicate capitalized division-label maps", () => {
    const offenders = scan(
      [...productionFiles("pages"), ...productionFiles("components"), ...productionFiles("presenters")],
      /makuuchi:\s*"Makuuchi"/
    );
    expect(offenders).toEqual([]);
  });

  it("no rivalry heat-band wrappers or parallel scales", () => {
    const offenders = scan(
      [...productionFiles("components"), ...productionFiles("pages"), ...productionFiles("presenters")],
      /export function (getHeatBand|getDisplayHeatBand)\b/
    );
    expect(offenders).toEqual([]);
    // The original divergent scale's band names must never reappear as
    // rivalry-band vocabulary.
    const parallelScale = scan(
      [...productionFiles("components"), ...productionFiles("pages")],
      /"(inferno|cold|warm|hot)"\s*:.*heat|heat.*:\s*"(inferno)"/i
    );
    expect(parallelScale).toEqual([]);
  });

  it("worker command handlers use standardCommand rather than re-implementing the boilerplate", () => {
    // Handlers legitimately staying explicit — divergent behavior the helper
    // deliberately does not capture (documented in commands/standard.ts).
    // Ratcheted: entries may be removed as handlers migrate or are
    // refactored onto the impact pipeline, never added.
    const DIVERGENT_ALLOWLIST = new Set([
      "engine/worker/commands/culture.ts", // commitCulturalAction rejection semantics — internally consolidated
      "engine/worker/commands/lifecycle.ts", // tick/init orchestration — not the impact pattern
      "engine/worker/commands/meta.ts", // acceptExhibition/goOnHoliday/triggerSuccession — tick orchestration + conditional sync
      "engine/worker/commands/recruitment.ts", // result-based rejection + ERROR posting (4 handlers)
      "engine/worker/commands/heya.ts", // setHeyaDiet direct mutation; assignMentor mid-mutation validation; setTsukebito sequential resolve loop; PLAYER_FOUND_STABLE conditional sync
    ]);

    const files = findFiles(join(SRC, "engine/worker/commands"), {
      exclude: /(types|standard)\.ts$/,
    });
    const stragglers: string[] = [];
    for (const file of files) {
      const rel = normalizePathSlashes(file).replace(/^.*src\//, "");
      const src = readFileSync(file, "utf8");
      // The boilerplate signature: a resolveImpacts call AND a syncAndDigest
      // call AND the literal no-world rejection in the same file, while the
      // file migrates nothing onto the helper. Files using standardCommand
      // for their standard handlers pass even when divergent handlers remain
      // — those are covered by the allowlist or are residual stragglers
      // counted below.
      const hasBoilerplate =
        src.includes("resolveImpacts(rt.world") &&
        src.includes('return { status: "rejected", reason: "no world loaded" };');
      const usesHelper = src.includes("standardCommand(") || src.includes("standardCommand<");
      if (hasBoilerplate && !usesHelper && !DIVERGENT_ALLOWLIST.has(rel)) {
        stragglers.push(rel);
      }
    }
    expect(stragglers).toEqual([]);
  });
});
