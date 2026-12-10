/**
 * generate-orphan-catalog.ts
 * ==========================
 * Regenerates `.devin/audit/ORPHAN-CATALOG.md` from
 * `baseline-orphans.json` plus the classification maps in
 * `tests/unit/audit/unreferenced-exports.test.ts`.
 *
 * The catalog drifted (177 rendered vs 184 tracked) precisely because it
 * was hand-maintained — J2. It is now a generated artifact: run
 * `bun scripts/audit/audit-orphans.ts --json .devin/audit/baseline-orphans.json`
 * first if the baseline changed, then `bun scripts/audit/generate-orphan-catalog.ts`.
 *
 * `generateCatalog()` is pure (reads inputs, returns content — no writes) so
 * `tests/unit/audit/orphanCatalogFreshness.test.ts` can diff it against the
 * committed file without a subprocess.
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "..", "..");
const AUDIT_DIR = join(ROOT, ".devin", "audit");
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

const PRIORITY_ORDER: Record<string, number> = {
  P0: 0,
  P1: 1,
  P2: 2,
  P3: 3,
};

function priorityRank(priority: string): number {
  return PRIORITY_ORDER[priority] ?? Number.MAX_SAFE_INTEGER;
}

function compareCatalogEntries(a: BaselineEntry, b: BaselineEntry): number {
  if (a.status !== b.status) return a.status === "genuine" ? -1 : 1;
  const domainCompare = domainOf(a.file).localeCompare(domainOf(b.file));
  if (domainCompare !== 0) return domainCompare;
  return a.id.localeCompare(b.id);
}

/** Builds the catalog markdown from raw inputs — pure, no fs reads. */
export function buildCatalog(
  entries: BaselineEntry[],
  intentional: Record<string, string>,
  genuine: Record<string, string>
): string {
  const byPriority = new Map<string, BaselineEntry[]>();
  for (const e of entries) {
    const list = byPriority.get(e.priority) ?? [];
    list.push(e);
    byPriority.set(e.priority, list);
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
    "**Ordering** — priority-first (`P0` → `P3`); within each priority, genuine entries",
    "come first, then domain and ORPH id.",
    "",
  ];

  for (const [priority, priorityEntries] of [...byPriority.entries()].sort(
    ([a], [b]) => priorityRank(a) - priorityRank(b) || a.localeCompare(b)
  )) {
    const genuineCount = priorityEntries.filter((e) => e.status === "genuine").length;
    lines.push(`## ${priority} — ${priorityEntries.length} entries (${genuineCount} genuine)`, "");
    lines.push("| ID | Domain | Symbol | Status | What it does | Verdict |");
    lines.push("|---|---|---|---|---|---|");
    for (const e of [...priorityEntries].sort(compareCatalogEntries)) {
      const key = `${e.file}:${e.symbol}`;
      const verdict = intentional[key] ?? genuine[key] ?? "(unclassified)";
      lines.push(`| ${e.id} | ${domainOf(e.file)} | \`${e.symbol}\` | ${e.status} | — | ${verdict} |`);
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
    readFileSync(join(root, ".devin", "audit", "baseline-orphans.json"), "utf-8")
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
