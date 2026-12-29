export interface RawGitStatusEntry {
  path: string;
  originalPath: string | null;
  indexStatus: string;
  worktreeStatus: string;
  kind: "tracked" | "renamed-or-copied" | "unmerged" | "untracked" | "ignored";
}

export interface LanePreflightReport {
  schemaVersion: 1;
  generatedAt: string;
  lane: string | null;
  ownPrefixes: string[];
  branch: {
    oid: string | null;
    head: string | null;
    upstream: string | null;
    ahead: number | null;
    behind: number | null;
  };
  entries: Array<{
    path: string;
    originalPath: string | null;
    indexStatus: string;
    worktreeStatus: string;
    kind: "tracked" | "renamed-or-copied" | "unmerged" | "untracked" | "ignored";
    ownership: "owned" | "foreign" | "unknown";
    staged: boolean;
  }>;
  counts: {
    owned: number;
    foreign: number;
    unknown: number;
    stagedForeign: number;
  };
  warnings: string[];
}

export interface ParsedGitStatus {
  branch: LanePreflightReport["branch"];
  entries: RawGitStatusEntry[];
  warnings: string[];
}

function emptyBranch(): LanePreflightReport["branch"] {
  return { oid: null, head: null, upstream: null, ahead: null, behind: null };
}

function xyAreValid(xy: string): boolean {
  return xy.length === 2;
}

function malformed(warnings: string[], record: string, reason: string): void {
  warnings.push(`malformed porcelain record (${reason}): ${record.slice(0, 120)}`);
}

export function parseGitStatusPorcelainV2Z(input: string): ParsedGitStatus {
  const branch = emptyBranch();
  const entries: RawGitStatusEntry[] = [];
  const warnings: string[] = [];
  const fields = input.split("\0");

  for (let index = 0; index < fields.length; index += 1) {
    const record = fields[index];
    if (!record) continue;

    if (record.startsWith("#")) {
      if (record.startsWith("# branch.oid ")) {
        branch.oid = record.slice("# branch.oid ".length) || null;
      } else if (record.startsWith("# branch.head ")) {
        branch.head = record.slice("# branch.head ".length) || null;
      } else if (record.startsWith("# branch.upstream ")) {
        branch.upstream = record.slice("# branch.upstream ".length) || null;
      } else if (record.startsWith("# branch.ab ")) {
        const match = record.match(/^# branch\.ab \+(\d+) -(\d+)$/);
        if (match) {
          branch.ahead = Number(match[1]);
          branch.behind = Number(match[2]);
        } else {
          warnings.push(`malformed branch.ab header: ${record}`);
        }
      }
      continue;
    }

    if (record.startsWith("? ")) {
      entries.push({
        path: record.slice(2),
        originalPath: null,
        indexStatus: "?",
        worktreeStatus: "?",
        kind: "untracked",
      });
      continue;
    }

    if (record.startsWith("! ")) {
      entries.push({
        path: record.slice(2),
        originalPath: null,
        indexStatus: "!",
        worktreeStatus: "!",
        kind: "ignored",
      });
      continue;
    }

    if (record.startsWith("1 ")) {
      const parts = record.split(" ");
      if (parts.length < 9 || !xyAreValid(parts[1] ?? "")) {
        malformed(warnings, record, "ordinary entry needs 8 fields before path");
        continue;
      }
      const xy = parts[1];
      entries.push({
        path: parts.slice(8).join(" "),
        originalPath: null,
        indexStatus: xy[0],
        worktreeStatus: xy[1],
        kind: "tracked",
      });
      continue;
    }

    if (record.startsWith("2 ")) {
      const parts = record.split(" ");
      if (parts.length < 10 || !xyAreValid(parts[1] ?? "")) {
        malformed(warnings, record, "rename/copy entry needs 9 fields before path");
        continue;
      }
      const originalPath = fields[index + 1] ?? null;
      if (originalPath === null || originalPath === "") {
        malformed(warnings, record, "rename/copy entry missing original path field");
      } else {
        index += 1;
      }
      const xy = parts[1];
      entries.push({
        path: parts.slice(9).join(" "),
        originalPath: originalPath || null,
        indexStatus: xy[0],
        worktreeStatus: xy[1],
        kind: "renamed-or-copied",
      });
      continue;
    }

    if (record.startsWith("u ")) {
      const parts = record.split(" ");
      if (parts.length < 11 || !xyAreValid(parts[1] ?? "")) {
        malformed(warnings, record, "unmerged entry needs 10 fields before path");
        continue;
      }
      const xy = parts[1];
      entries.push({
        path: parts.slice(10).join(" "),
        originalPath: null,
        indexStatus: xy[0],
        worktreeStatus: xy[1],
        kind: "unmerged",
      });
      continue;
    }

    malformed(warnings, record, "unknown record kind");
  }

  return { branch, entries, warnings };
}

function normalizeGitPath(path: string): string {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//, "");
  return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

function pathIsOwned(path: string, ownPrefixes: string[]): boolean {
  const normalizedPath = normalizeGitPath(path);
  return ownPrefixes.some((rawPrefix) => {
    const prefix = normalizeGitPath(rawPrefix);
    return normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`);
  });
}

export function classifyGitStatusEntries(
  entries: RawGitStatusEntry[],
  ownPrefixes: string[]
): LanePreflightReport["entries"] {
  return entries.map((entry) => {
    const currentOwned = pathIsOwned(entry.path, ownPrefixes);
    const originalOwned = entry.originalPath === null || pathIsOwned(entry.originalPath, ownPrefixes);
    const owned = currentOwned && originalOwned;
    const ownership = ownPrefixes.length === 0 ? "unknown" : owned ? "owned" : "foreign";
    return {
      ...entry,
      path: normalizeGitPath(entry.path),
      originalPath: entry.originalPath === null ? null : normalizeGitPath(entry.originalPath),
      ownership,
      staged: entry.indexStatus !== "." && entry.indexStatus !== "?" && entry.indexStatus !== "!",
    };
  });
}

export function buildLanePreflightReport(
  parsed: ParsedGitStatus,
  options: { lane: string | null; ownPrefixes: string[]; now: Date }
): LanePreflightReport {
  const entries = classifyGitStatusEntries(parsed.entries, options.ownPrefixes);
  const owned = entries.filter((entry) => entry.ownership === "owned").length;
  const foreign = entries.filter((entry) => entry.ownership === "foreign").length;
  const unknown = entries.filter((entry) => entry.ownership === "unknown").length;
  const stagedForeign = entries.filter((entry) => entry.ownership === "foreign" && entry.staged).length;
  return {
    schemaVersion: 1,
    generatedAt: options.now.toISOString(),
    lane: options.lane,
    ownPrefixes: [...options.ownPrefixes],
    branch: parsed.branch,
    entries,
    counts: { owned, foreign, unknown, stagedForeign },
    warnings: [...parsed.warnings],
  };
}

export function renderLanePreflightHuman(report: LanePreflightReport): string {
  const lines = [
    `Lane preflight${report.lane ? ` — ${report.lane}` : ""}`,
    `branch: ${report.branch.head ?? "(unknown)"} upstream=${report.branch.upstream ?? "none"} ahead=${report.branch.ahead ?? "?"} behind=${report.branch.behind ?? "?"}`,
    `entries: owned=${report.counts.owned} foreign=${report.counts.foreign} unknown=${report.counts.unknown} staged foreign=${report.counts.stagedForeign}`,
  ];
  const stagedForeign = report.entries.filter((entry) => entry.ownership === "foreign" && entry.staged);
  if (stagedForeign.length > 0) {
    lines.push("staged foreign files:");
    for (const entry of stagedForeign) lines.push(`  ${entry.path}`);
  }
  const foreign = report.entries.filter((entry) => entry.ownership === "foreign");
  if (foreign.length > 0) {
    lines.push("foreign files:");
    for (const entry of foreign) lines.push(`  ${entry.path}`);
  }
  const unknown = report.entries.filter((entry) => entry.ownership === "unknown");
  if (unknown.length > 0) {
    lines.push("unknown files (no --own prefixes supplied):");
    for (const entry of unknown) lines.push(`  ${entry.path}`);
  }
  if (report.warnings.length > 0) {
    lines.push("parse warnings:");
    for (const warning of report.warnings) lines.push(`  ${warning}`);
  }
  lines.push("commit with exact paths; never sweep the whole index or foreign files.");
  return `${lines.join("\n")}\n`;
}
