/**
 * lensUnification.test.ts — L1 red-test gate for unified financial truth
 * (plan-d4440296c7a233a4 §3 C2 rule 2, §4 L1).
 *
 * Static grep-guard mirroring the repo's existing static-guard patterns
 * (noTs6Dependency et al.): the four approximate burn-estimate constants must
 * have ZERO references in src/engine decision paths after the lens
 * unification. The constants themselves are deleted in L1 — this guard
 * prevents silent reintroduction.
 *
 * Also guards the dead "cautious" runway-band literal: canonical bands are
 * secure/comfortable/tight/critical/desperate, so no runwayBand comparison
 * may ever reference "cautious". (WelfareRiskBand legitimately uses the same
 * word for a different axis — the guard is scoped to runwayBand comparisons.)
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findFiles, SRC } from "@tests/helpers/fsScan";

const ENGINE_DIR = join(SRC, "engine");

const DELETED_BURN_CONSTANTS = [
  "MONTHLY_BURN_PER_RIKISHI",
  "NPC_RIKISHI_BURN_ESTIMATE_MONTHLY",
  "NPC_FACILITY_BURN_MULTIPLIER",
  "NPC_FALLBACK_MONTHLY_BURN_ESTIMATE",
] as const;

function engineFiles(): string[] {
  return findFiles(ENGINE_DIR, { exclude: /\.(test|spec)\./ });
}

describe("lens unification — deleted approximate burn constants", () => {
  for (const constantName of DELETED_BURN_CONSTANTS) {
    it(`${constantName} has zero references in src/engine decision paths`, () => {
      const offenders: string[] = [];
      for (const file of engineFiles()) {
        const content = readFileSync(file, "utf-8");
        if (content.includes(constantName)) {
          offenders.push(file.replace(/^.*src\/engine\//, "src/engine/"));
        }
      }
      expect(offenders, `${constantName} still referenced in: ${offenders.join(", ")}`).toEqual([]);
    });
  }

  it("MIN_OPERATING_RESERVE flat ¥5M floor is gone from the NPC executor", () => {
    const offenders: string[] = [];
    for (const file of engineFiles()) {
      if (readFileSync(file, "utf-8").includes("MIN_OPERATING_RESERVE")) {
        offenders.push(file.replace(/^.*src\/engine\//, "src/engine/"));
      }
    }
    expect(offenders, `MIN_OPERATING_RESERVE still referenced in: ${offenders.join(", ")}`).toEqual(
      []
    );
  });

  it("calculateHeyaWeeklyFinances is imported in npc decision paths ONLY by the canonical assessment builder", () => {
    // C2 rule 1 enforcement: every NPC decision lens must derive financial
    // truth through buildFinanceAssessment — a direct calculator import in a
    // decision module is a competing derivation path by construction.
    const npcDir = join(ENGINE_DIR, "npc");
    const offenders: string[] = [];
    for (const file of findFiles(npcDir, { exclude: /\.(test|spec)\./ })) {
      if (file.endsWith("cognition/stateAssessment.ts")) continue;
      const content = readFileSync(file, "utf-8");
      if (/import[\s\S]{0,200}calculateHeyaWeeklyFinances/.test(content)) {
        offenders.push(file.replace(/^.*src\/engine\//, "src/engine/"));
      }
    }
    expect(
      offenders,
      `direct calculator import bypasses the canonical assessment in: ${offenders.join(", ")}`
    ).toEqual([]);
  });

  it("no runwayBand comparison references the dead cautious literal", () => {
    const offenders: string[] = [];
    const pattern = /runwayBand\s*[=!]==?\s*"cautious"/;
    for (const file of engineFiles()) {
      if (pattern.test(readFileSync(file, "utf-8"))) {
        offenders.push(file.replace(/^.*src\/engine\//, "src/engine/"));
      }
    }
    expect(
      offenders,
      `dead cautious runway-band comparison survives in: ${offenders.join(", ")}`
    ).toEqual([]);
  });
});
