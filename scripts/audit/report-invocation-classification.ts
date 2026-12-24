/**
 * Generate the invocation-assertion classification artifact:
 *
 *   bun scripts/audit/report-invocation-classification.ts
 *
 * Reads docs/audit/invocation-assertion-classification.json (hand-reviewed
 * overlay) and writes docs/audit/invocation-classification-report.md —
 * per-classification totals plus the review-needed inventory. Exit 1 when
 * any occurrence remains review-needed, so this doubles as the phase gate.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { auditInvocationAssertions, type InvocationOccurrence } from "./lib/invocationAssertions";
import {
  mergeClassification,
  occurrenceKey,
  type ClassificationOverlay,
} from "./lib/invocationClassification";

const ROOT = join(import.meta.dirname, "..", "..");
const OVERLAY_PATH = join(ROOT, "docs/audit/invocation-assertion-classification.json");
const REPORT_PATH = join(ROOT, "docs/audit/invocation-classification-report.md");

const overlay: ClassificationOverlay = existsSync(OVERLAY_PATH)
  ? JSON.parse(readFileSync(OVERLAY_PATH, "utf8"))
  : { entries: {} };

const audit = await auditInvocationAssertions(ROOT);
const allOccurrences: InvocationOccurrence[] = Object.values(audit.files).flatMap((f) => f.occurrences);
const merged = mergeClassification(allOccurrences, overlay);

const lines: string[] = [];
lines.push("# Invocation assertion classification report");
lines.push("");
lines.push("Generated from `scripts/audit/report-invocation-classification.ts`. Classifications: `companion-present` is derived mechanically from same-test evidence; `upgraded` / `legitimate-*` are hand-reviewed overlay entries; `review-needed` must reach zero.");
lines.push("");
lines.push("## Totals");
lines.push("");
for (const [classification, count] of Object.entries(merged.totals).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
  lines.push(`- ${classification}: ${count}`);
}
lines.push(`- total occurrences: ${allOccurrences.length}`);
lines.push("");

if (merged.errors.length > 0) {
  lines.push("## Overlay errors");
  lines.push("");
  for (const err of merged.errors) lines.push(`- ${err}`);
  lines.push("");
}
if (merged.staleOverlayKeys.length > 0) {
  lines.push("## Stale overlay keys (occurrence no longer exists — remove or re-key)");
  lines.push("");
  for (const key of merged.staleOverlayKeys) lines.push(`- \`${key}\``);
  lines.push("");
}

const reviewNeeded = merged.classified.filter((c) => c.classification === "review-needed");
lines.push(`## Review-needed inventory (${reviewNeeded.length})`);
lines.push("");
lines.push("| occurrence | form |");
lines.push("| --- | --- |");
const occByKey = new Map(allOccurrences.map((o) => [occurrenceKey(o), o]));
for (const item of reviewNeeded) {
  const occ = occByKey.get(item.key);
  lines.push(`| \`${item.key}\` | ${occ?.form ?? "?"} |`);
}
lines.push("");

writeFileSync(REPORT_PATH, `${lines.join("\n")}\n`);
console.log(
  `classification report written — companion-present: ${merged.totals["companion-present"] ?? 0}, ` +
    `upgraded: ${merged.totals.upgraded ?? 0}, legitimate: ${(merged.totals["legitimate-zero-arg-contract"] ?? 0) + (merged.totals["legitimate-cardinality-contract"] ?? 0)}, ` +
    `review-needed: ${reviewNeeded.length}, stale keys: ${merged.staleOverlayKeys.length}, errors: ${merged.errors.length}`,
);
if (reviewNeeded.length > 0 || merged.errors.length > 0) process.exit(1);
