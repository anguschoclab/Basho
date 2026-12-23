/**
 * Generate the invocation-assertion audit artifacts:
 *
 *   bun scripts/audit/report-invocation-assertions.ts
 *
 * Writes docs/audit/invocation-assertion-audit.json (exact machine data) and
 * docs/audit/invocation-assertion-audit.md (review surface). The artifact is
 * evidence for reviewed classification — it does not auto-prove legitimacy.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { auditInvocationAssertions, type InvocationAuditReport } from "./lib/invocationAssertions";

const ROOT = join(import.meta.dirname, "..", "..");

function renderMarkdown(report: InvocationAuditReport): string {
  const lines: string[] = [];
  lines.push("# Invocation assertion audit");
  lines.push("");
  lines.push("Generated from `scripts/audit/report-invocation-assertions.ts`. Every negative-bare and cardinality-only invocation assertion in tests/, with companion-evidence classification. Review evidence, not automatic proof of legitimacy.");
  lines.push("");
  lines.push("## Totals");
  lines.push("");
  lines.push(`- negative-bare: ${report.totals.negativeBare}`);
  lines.push(`- cardinality-only: ${report.totals.cardinalityOnly}`);
  lines.push(`- invocationAnyMatcher (expect.any/anything in With-assertions): ${report.totals.invocationAnyMatcher}`);
  lines.push(`- with positive invocation control in same test: ${report.totals.withPositiveControl}`);
  lines.push(`- with state/return sibling evidence: ${report.totals.withStateEvidence}`);
  lines.push(`- with exact-args sibling evidence: ${report.totals.withExactArgs}`);
  lines.push(`- isolated (zero sibling assertions — highest-risk): ${report.totals.isolated}`);
  lines.push("");
  lines.push("## Isolated occurrences (no companion evidence in the same test)");
  lines.push("");
  lines.push("| file | line | form | callee | test |");
  lines.push("| --- | --- | --- | --- | --- |");
  const isolated = Object.values(report.files).flatMap((f) =>
    f.occurrences.filter((o) => o.companions.siblingAssertionCount === 0),
  );
  for (const occ of isolated.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) {
    lines.push(`| \`${occ.file}\` | ${occ.line} | ${occ.form} | \`${occ.calleeText}\` | ${occ.testName ?? "(unknown)"} |`);
  }
  lines.push("");
  lines.push("## invocationAnyMatcher occurrences");
  lines.push("");
  lines.push("| file | line | matcher | test |");
  lines.push("| --- | --- | --- | --- |");
  const anyOccs = Object.values(report.files).flatMap((f) => f.anyMatcherOccurrences);
  for (const occ of anyOccs.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) {
    lines.push(`| \`${occ.file}\` | ${occ.line} | ${occ.matcher} | ${occ.testName ?? "(unknown)"} |`);
  }
  lines.push("");
  lines.push("## Per-file concentration");
  lines.push("");
  lines.push("| file | negative-bare | cardinality-only | isolated |");
  lines.push("| --- | --- | --- | --- |");
  const rows = Object.entries(report.files)
    .map(([file, f]) => ({
      file,
      nb: f.occurrences.filter((o) => o.form === "negative-bare").length,
      co: f.occurrences.filter((o) => o.form === "cardinality-only").length,
      iso: f.occurrences.filter((o) => o.companions.siblingAssertionCount === 0).length,
    }))
    .sort((a, b) => b.nb + b.co - (a.nb + a.co) || a.file.localeCompare(b.file));
  for (const row of rows) {
    lines.push(`| \`${row.file}\` | ${row.nb} | ${row.co} | ${row.iso} |`);
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

const report = await auditInvocationAssertions(ROOT);
writeFileSync(join(ROOT, "docs/audit/invocation-assertion-audit.json"), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(ROOT, "docs/audit/invocation-assertion-audit.md"), renderMarkdown(report));
console.log(
  `invocation audit written — ${report.totals.negativeBare} negative-bare, ` +
    `${report.totals.cardinalityOnly} cardinality-only, ${report.totals.invocationAnyMatcher} any-matchers, ` +
    `${report.totals.isolated} isolated`,
);
