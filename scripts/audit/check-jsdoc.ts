/**
 * Scans the codebase for JSDoc issues:
 *  1. @param tags whose name doesn't match any real parameter
 *  2. Auto-generated boilerplate docs (@returns The result., "@param x - The X.", etc.)
 *  3. @param tags with redundant type annotations that contradict TS types
 * Run: bun scripts/audit/check-jsdoc.ts
 *
 * Zero-TS6 migration: the ts-morph original scanned through a tsconfig
 * project and reported "0 issues in 0 files" after file-discovery drift —
 * silently vacuous. This runner is glob-explicit: the same file scope
 * (src + scripts + tests/e2e + electron) with no tsconfig dependency, over
 * the typechecker-free jsdocAudit scanner (TS7 AST adapter).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scanJsdocIssues, type JsdocIssue } from "./lib/jsdocAudit";
import { walkSources } from "./lib/sourceWalk";

const ROOT = join(import.meta.dirname, "..", "..");

function collectFiles(): string[] {
  const files: string[] = [];
  for (const scope of ["src", "scripts", "electron"]) {
    files.push(
      ...walkSources(join(ROOT, scope), {
        skipDirs: ["node_modules", "__tests__"],
        excludeTestFiles: true,
        excludeDeclarations: true,
      })
    );
  }
  files.push(
    ...walkSources(join(ROOT, "tests", "e2e"), {
      skipDirs: ["node_modules"],
      excludeDeclarations: true,
    })
  );
  return [...new Set(files)].sort();
}

const files = collectFiles();
const issues: JsdocIssue[] = [];
for (const file of files) {
  issues.push(...(await scanJsdocIssues(readFileSync(file, "utf8"), file)));
}

const byFile = new Map<string, JsdocIssue[]>();
for (const i of issues) {
  const arr = byFile.get(i.file) ?? [];
  arr.push(i);
  byFile.set(i.file, arr);
}
for (const [file, list] of [...byFile.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
  console.log(file);
  for (const i of list) console.log(`  L${i.line} [${i.kind}] ${i.detail}`);
}
console.log(`\n${issues.length} issue(s) in ${byFile.size} file(s) across ${files.length} scanned`);
