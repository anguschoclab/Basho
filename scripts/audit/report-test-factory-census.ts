/**
 * Generate the test-factory census artifacts:
 *
 *   bun scripts/audit/report-test-factory-census.ts
 *
 * Writes docs/audit/test-factory-census.json (exact machine data) and
 * docs/audit/test-factory-census.md (human review surface). Deterministic
 * output: sorted files, sorted factories, stable formatting.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { censusTestFiles, type FactoryCensusReport } from "./lib/testFactoryCensus";

const ROOT = join(import.meta.dirname, "..", "..");

function renderMarkdown(report: FactoryCensusReport): string {
  const lines: string[] = [];
  lines.push("# Test factory census");
  lines.push("");
  lines.push(`Generated from \`scripts/audit/report-test-factory-census.ts\` — exact AST-level classification of factory-shaped definitions in tests/.`);
  lines.push("");
  lines.push("## Totals");
  lines.push("");
  lines.push(`- files scanned: ${report.totals.fileCount}`);
  lines.push(`- factory-shaped definitions (exact-name + wrappers): ${report.totals.localFactoryDefinitions}`);
  lines.push(`- files with local factories: ${report.totals.filesWithLocalFactories}`);
  lines.push(`- MockFactory consumers: ${report.totals.mockFactoryConsumers}`);
  lines.push(`- engine/utils consumers: ${report.totals.engineUtilsConsumers}`);
  lines.push(`- consumers of both: ${report.totals.bothConsumers}`);
  lines.push("");
  lines.push("## Allowlist cross-reference");
  lines.push("");
  lines.push(`- entries: ${report.allowlist.entries.length}`);
  lines.push(`- AST-stale entries: ${report.allowlist.staleCount}`);
  if (report.allowlist.staleCount > 0) {
    lines.push("");
    lines.push("| stale entry |");
    lines.push("| --- |");
    for (const entry of report.allowlist.entries.filter((e) => e.stale)) {
      lines.push(`| \`${entry.file}\` |`);
    }
  }
  lines.push("");
  lines.push("## Files with local factories");
  lines.push("");
  lines.push("| file | exact-name | wrappers | entity types | MockFactory calls | engine/utils calls |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  const rows = Object.values(report.files)
    .filter((f) => f.localFactories.length > 0)
    .sort((a, b) => b.localFactories.length - a.localFactories.length || a.file.localeCompare(b.file));
  for (const file of rows) {
    const exact = file.localFactories.filter((f) => f.exactName).length;
    const wrappers = file.localFactories.filter((f) => !f.exactName && f.wrapper).length;
    const entities = [...new Set(file.localFactories.map((f) => f.entityType))].sort().join(", ");
    lines.push(
      `| \`${file.file}\` | ${exact} | ${wrappers} | ${entities} | ${file.mockFactoryCalls} | ${file.engineUtilsFactoryCalls} |`,
    );
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

const report = await censusTestFiles(ROOT);
writeFileSync(join(ROOT, "docs/audit/test-factory-census.json"), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(ROOT, "docs/audit/test-factory-census.md"), renderMarkdown(report));
console.log(
  `factory census written — ${report.totals.fileCount} files, ` +
    `${report.totals.localFactoryDefinitions} factory-shaped definitions in ${report.totals.filesWithLocalFactories} files, ` +
    `${report.allowlist.staleCount} stale allowlist entries`,
);
