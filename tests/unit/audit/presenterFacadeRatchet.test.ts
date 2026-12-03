/**
 * Presenter facade ratchet — Wave 7 forward-guard.
 *
 * The second-pass validation (plan, "Validation update — second-pass review")
 * found the presenter facades GREW during the campaign: engineAccess 53→73
 * export blocks, uiDigest 44→52, partly because the boundary lint forces every
 * extraction slice to route new module exports through these gateways. Left
 * unguarded, the grab-bag compounds while Waves 6/8 proceed.
 *
 * This ratchet freezes export-block counts at current values. It may only be
 * amended DOWNWARD (consolidation) or with an explicit architecture-decision
 * entry in docs/audit/architecture/architecture-decisions.md. If you arrived
 * here because your slice legitimately needs a new presenter export, prefer
 * extending an existing export block or adding the surface to the correct
 * category facade instead of a new block.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "../../..");

function countExportBlocks(rel: string): number {
  const src = readFileSync(join(ROOT, rel), "utf8");
  return src.split("\n").filter((l) => l.startsWith("export ")).length;
}

// Frozen at the second-pass validation measurement. DOWNWARD-ONLY ratchet.
const FROZEN: Record<string, number> = {
  "src/presenters/engineAccess.ts": 73,
  "src/presenters/uiDigest.ts": 52,
};

describe("presenter facade ratchet", () => {
  for (const [file, frozen] of Object.entries(FROZEN)) {
    it(`${file} does not grow beyond ${frozen} export blocks`, () => {
      const count = countExportBlocks(file);
      expect(
        count,
        `${file} has ${count} export blocks, exceeding the frozen ${frozen}. ` +
          "The facades are documented grab-bags under Wave 7 consolidation — " +
          "extend an existing export block or use the correct category facade. " +
          "This budget may only move downward or with an architecture-decision entry."
      ).toBeLessThanOrEqual(frozen);
    });
  }
});
