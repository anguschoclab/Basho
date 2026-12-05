/**
 * Presenter module ratchet — Wave 7 consolidation guard.
 *
 * History: the pre-Wave-7 facades (engineAccess/uiDigest) grew monotonically
 * because the boundary lint forced every extraction slice to route new module
 * exports through the grab-bag gateways. Wave 7 dissolved the grab-bags into
 * intentional modules with coherent surfaces (types/format/constants/reads/
 * interactive/actions/utils), keeping uiDigest only as the digest gateway.
 *
 * This ratchet pins two invariants:
 *   1. The dissolved grab-bag barrels stay deleted — no resurrection.
 *   2. The intentional modules' export-block counts may only move DOWNWARD
 *      (consolidation) or with an explicit architecture-decision entry in
 *      docs/audit/architecture/architecture-decisions.md. If you arrived here
 *      because your slice legitimately needs a new presenter export, prefer
 *      extending an existing export block in the correct category module.
 */

import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "../../..");

function countExportBlocks(rel: string): number {
  const src = readFileSync(join(ROOT, rel), "utf8");
  return src.split("\n").filter((l) => l.startsWith("export ")).length;
}

const DISSOLVED = [
  "src/presenters/engineAccess.ts",
  "src/presenters/worldAccess.ts",
  "src/presenters/uiModels.ts",
  "src/presenters/uiFormatters.ts",
  "src/presenters/uiUtilities.ts",
  "src/presenters/entityLinks.ts",
  "src/presenters/uiDigestTypes.ts",
];

// Frozen at the Wave 7 Slice A consolidation measurement. DOWNWARD-ONLY.
const FROZEN: Record<string, number> = {
  "src/presenters/types.ts": 42,
  "src/presenters/format.ts": 16,
  "src/presenters/constants.ts": 11,
  "src/presenters/reads.ts": 46,
  "src/presenters/interactive.ts": 6,
  "src/presenters/actions.ts": 1,
  "src/presenters/utils.ts": 4,
  "src/presenters/uiDigest.ts": 52,
};

describe("presenter module ratchet", () => {
  it("dissolved grab-bag barrels stay deleted", () => {
    for (const rel of DISSOLVED) {
      expect(
        existsSync(join(ROOT, rel)),
        `${rel} has been resurrected. The Wave 7 intentional modules ` +
          "(types/format/constants/reads/interactive/actions/utils) are the " +
          "sanctioned homes — add exports there, never recreate the grab-bag."
      ).toBe(false);
    }
  });

  for (const [file, frozen] of Object.entries(FROZEN)) {
    it(`${file} does not grow beyond ${frozen} export blocks`, () => {
      const count = countExportBlocks(file);
      expect(
        count,
        `${file} has ${count} export blocks, exceeding the frozen ${frozen}. ` +
          "Extend an existing export block or use the correct category module. " +
          "This budget may only move downward or with an architecture-decision entry."
      ).toBeLessThanOrEqual(frozen);
    });
  }
});
