/**
 * generate-orphan-catalog.ts
 * ==========================
 * Regenerates `.windsurf/audit/ORPHAN-CATALOG.md` from
 * `baseline-orphans.json` plus the classification maps in
 * `tests/unit/audit/unreferenced-exports.test.ts`.
 *
 * The catalog drifted (177 rendered vs 184 tracked) precisely because it
 * was hand-maintained — J2. It is now a generated artifact: run
 * `bun scripts/audit/audit-orphans.ts --json .windsurf/audit/baseline-orphans.json`
 * first if the baseline changed, then `bun scripts/audit/generate-orphan-catalog.ts`.
 *
 * `generateCatalog()` is pure (reads inputs, returns content — no writes) so
 * `tests/unit/audit/orphanCatalogFreshness.test.ts` can diff it against the
 * committed file without a subprocess.
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "..", "..");
const AUDIT_DIR = join(ROOT, ".windsurf", "audit");
const CATALOG_PATH = join(AUDIT_DIR, "ORPHAN-CATALOG.md");

interface BaselineEntry {
  id: string;
  file: string;
  symbol: string;
  orphanType: string;
  priority: string;
  status: string;
}

/** Extracts a `Record<string, string>` const's entries via balanced-brace
 * scan + `"key": "reason"` regex — the maps are plain string literals. */
function parseStringRecord(source: string, constName: string): Record<string, string> {
  const start = source.indexOf(`const ${constName}: Record<string, string> = {`);
  if (start < 0) return {};
  const open = source.indexOf("{", start);
  let depth = 0;
  let end = open;
  for (; end < source.length; end++) {
    if (source[end] === "{") depth++;
    else if (source[end] === "}") {
      depth--;
      if (depth === 0) break;
    }
  }
  const block = source.slice(open + 1, end);
  const out: Record<string, string> = {};
  const re = /"([^"]+)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) out[m[1]] = m[2];
  return out;
}

/** Domain label = the directory under src/engine (falls back to src/*). */
function domainOf(file: string): string {
  const parts = file.split("/");
  const engineIdx = parts.indexOf("engine");
  if (engineIdx >= 0 && parts[engineIdx + 1]) return parts[engineIdx + 1];
  const srcIdx = parts.indexOf("src");
  return srcIdx >= 0 && parts[srcIdx + 1] ? parts[srcIdx + 1] : parts[0];
}

/** Builds the catalog markdown from raw inputs — pure, no fs reads. */
export function buildCatalog(
  entries: BaselineEntry[],
  intentional: Record<string, string>,
  genuine: Record<string, string>
): string {
  const byDomain = new Map<string, BaselineEntry[]>();
  for (const e of entries) {
    const d = domainOf(e.file);
    const list = byDomain.get(d) ?? [];
    list.push(e);
    byDomain.set(d, list);
  }

  const totalGenuine = entries.filter((e) => e.status === "genuine").length;

  const lines: string[] = [
    "# Orphan Catalog — per-entry verdicts",
    "",
    "*Auto-regenerated from `baseline-orphans.json` + the classification maps in",
    "`tests/unit/audit/unreferenced-exports.test.ts`. Run `bun scripts/audit/audit-orphans.ts`",
    "first, then regenerate this file if the baseline changed.*",
    "",
    `**Legend** — Status: \`intentional\` (kept on purpose, reason in the Verdict column) /`,
    `\`genuine\` (confirmed dead, \`ORPH-####\` tracked). Currently **${totalGenuine} genuine** — the`,
    "burn-down deleted superseded duplicates and wired unique capabilities into live paths.",
    "",
  ];

  for (const [domain, domainEntries] of [...byDomain.entries()].sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    const genuineCount = domainEntries.filter((e) => e.status === "genuine").length;
    lines.push(`## ${domain} — ${domainEntries.length} entries (${genuineCount} genuine)`, "");
    lines.push("| ID | Symbol | Status | What it does | Verdict |");
    lines.push("|---|---|---|---|---|");
    for (const e of [...domainEntries].sort((a, b) => a.id.localeCompare(b.id))) {
      const key = `${e.file}:${e.symbol}`;
      const verdict = intentional[key] ?? genuine[key] ?? "(unclassified)";
      lines.push(`| ${e.id} | \`${e.symbol}\` | ${e.status} | — | ${verdict} |`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

/** Reads the baseline + classification maps and returns the catalog content. */
export function generateCatalog(root = ROOT): {
  content: string;
  total: number;
  genuine: number;
} {
  const baseline = JSON.parse(
    readFileSync(join(root, ".windsurf", "audit", "baseline-orphans.json"), "utf-8")
  ) as { entries: BaselineEntry[] };
  const testSource = readFileSync(
    join(root, "tests", "unit", "audit", "unreferenced-exports.test.ts"),
    "utf-8"
  );
  const intentional = parseStringRecord(testSource, "INTENTIONAL_EXPORTS");
  const genuine = parseStringRecord(testSource, "GENUINE_ORPHANS");
  const content = buildCatalog(baseline.entries, intentional, genuine);
  return {
    content,
    total: baseline.entries.length,
    genuine: baseline.entries.filter((e) => e.status === "genuine").length,
  };
}

// CLI entry — `bun scripts/audit/generate-orphan-catalog.ts`
if (import.meta.main ?? process.argv[1]?.endsWith("generate-orphan-catalog.ts")) {
  const { content, total, genuine } = generateCatalog();
  writeFileSync(CATALOG_PATH, content);
  console.log(`Wrote ${total} entries (${genuine} genuine) → ${CATALOG_PATH}`);
}
