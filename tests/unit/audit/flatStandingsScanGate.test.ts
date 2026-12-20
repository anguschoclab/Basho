/**
 * Flat-standings scan gate — tree-wide enforcement (§3 wave, test-first RED).
 *
 * Applies the engine-reviewer "Flat Standings Scan" rule across every source
 * root that consumes basho standings — src/engine, src/presenters,
 * src/components, src/pages — and asserts the only surviving violations are
 * the explicitly allowlisted legitimate whole-table iterations. RED today:
 * the live consumers (LowerDivisionSwiss, planOutcomes, KihakuService,
 * SwissAlgorithm.phaseContenders, BashoWidget, computeStandingsEvolution)
 * scan flat. Turns green when slice 6 division-scopes them.
 *
 * Legitimate whole-table iterations (integrity audits, full-table rebuilds,
 * per-rikishi scans that never compute a leader) either carry the
 * `@standings-whole-table` annotation or an allowlist entry here with a
 * justification.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, type Dirent } from "fs";
import { join, relative } from "path";
import { reviewSource } from "../../../scripts/audit/engine-reviewer";

const SRC_DIR = join(import.meta.dirname, "../../../", "src");
const ROOTS = ["engine", "presenters", "components", "pages"];

/**
 * Explicit allowlist — path-relative-to-src plus line-free matching (the
 * violation's file+type is matched, not its line, so edits don't churn the
 * list). Every entry must justify why a whole-table pass is correct.
 * Empty by design: legitimate passes carry the annotation instead.
 */
const ALLOWLIST: Array<{ fileFragment: string; justification: string }> = [];

function findTsFiles(dir: string): string[] {
  const results: string[] = [];
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findTsFiles(fullPath));
    } else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx") &&
      !entry.name.endsWith(".d.ts")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("flat-standings scan gate — tree-wide enforcement", () => {
  it("no unscoped min/max/leader computation iterates the flat standings table", () => {
    const violations: string[] = [];
    for (const root of ROOTS) {
      for (const file of findTsFiles(join(SRC_DIR, root))) {
        const content = readFileSync(file, "utf-8");
        for (const v of reviewSource(content, file)) {
          if (v.type !== "Flat Standings Scan") continue;
          const rel = relative(SRC_DIR, file);
          if (ALLOWLIST.some((a) => rel.includes(a.fileFragment))) continue;
          violations.push(`${rel}:${v.line} — ${v.description}`);
        }
      }
    }
    expect(
      violations,
      `flat standings scans must be division-scoped or explicitly justified:\n${violations.join("\n")}`
    ).toEqual([]);
  });
});
