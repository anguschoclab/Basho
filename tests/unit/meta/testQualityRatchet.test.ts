import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "@tests/helpers/fsScan";
import {
  compareQualityFileCounts,
  scanTestQualityFiles,
  type QualityCounts,
} from "../../../scripts/audit/lib/testQualityScanner";

const BASELINE_PATH = join(REPO_ROOT, "docs/audit/test-quality-baseline.json");

interface StoredBaseline {
  files: Record<string, QualityCounts>;
}

function loadBaseline(): StoredBaseline {
  if (!existsSync(BASELINE_PATH)) {
    throw new Error(
      "docs/audit/test-quality-baseline.json is missing — generate it with `bun run test:quality:update` after scanner tests are green",
    );
  }
  return JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as StoredBaseline;
}

describe("test quality ratchet", () => {
  it("exactly matches the committed test-owned-code quality baseline", async () => {
    const baseline = loadBaseline();
    const current = await scanTestQualityFiles();
    const diff = compareQualityFileCounts(baseline.files, current.files);

    const lines = [
      ...diff.increases.map(
        (d) => `INCREASE ${d.file} ${d.key}: ${d.before} -> ${d.after}`,
      ),
      ...diff.decreases.map(
        (d) => `DECREASE ${d.file} ${d.key}: ${d.before} -> ${d.after} (regenerate baseline after reviewing the cleanup)`,
      ),
      ...diff.newFiles.map((file) => `NEW ${file} (regenerate baseline)`),
      ...diff.missingFiles.map((file) => `STALE ${file} (regenerate baseline)`),
    ];

    expect(
      lines,
      `test-quality baseline mismatch — inspect the diff, then regenerate intentionally with \`bun run test:quality:update\`:\n${lines.join("\n")}`,
    ).toEqual([]);
  });
});
