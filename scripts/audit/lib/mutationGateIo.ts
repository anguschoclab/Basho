/**
 * IO helpers for the mutation gate: collect production source files that
 * carry stryker suppression comments.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface SourceFileContent {
  file: string;
  source: string;
}

/** All committed production sources containing a stryker-disable marker. */
export function collectSourceFilesWithSuppressions(root: string): SourceFileContent[] {
  const files = execFileSync("git", ["ls-files", "src/"], { cwd: root })
    .toString()
    .split("\n")
    .filter((line) => line.endsWith(".ts") || line.endsWith(".tsx"));
  const out: SourceFileContent[] = [];
  for (const rel of files) {
    const source = readFileSync(join(root, rel), "utf8");
    if (source.includes("stryker-disable")) {
      out.push({ file: rel, source });
    }
  }
  return out;
}
