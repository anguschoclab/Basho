import { createHash } from "node:crypto";
import {
  constants,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

export type PlanLocation = "active" | "homeArchive" | "repoArchive";
export type PlanProject = "sumo-manager-pro" | "foreign" | "unknown";
export type PlanStatus = "active" | "blocked" | "complete" | "resumed" | "unknown";
export type FindingSeverity = "error" | "warning" | "info";

export interface PlanRecord {
  id: string;
  fileName: string;
  path: string;
  location: PlanLocation;
  sha256: string;
  bytes: number;
  title: string | null;
  project: PlanProject;
  projectEvidence: "metadata" | "path" | "keyword" | "none";
  status: PlanStatus;
  statusEvidence: "metadata" | "status-section" | "none";
  checkpoint: {
    present: boolean;
    date: string | null;
    ageDays: number | null;
  };
  hasDispositionSection: boolean;
}

export interface PlanFinding {
  severity: FindingSeverity;
  code: string;
  planId: string | null;
  message: string;
  paths: string[];
}

export interface PlanRegistryAudit {
  schemaVersion: 1;
  generatedAt: string;
  roots: {
    activeDir: string;
    homeArchiveDir: string;
    repoArchiveDir: string;
  };
  totals: {
    records: number;
    errors: number;
    warnings: number;
    infos: number;
  };
  records: PlanRecord[];
  findings: PlanFinding[];
}

export interface PlanRoots {
  activeDir: string;
  homeArchiveDir: string;
  repoArchiveDir: string;
  megaplanPath: string;
  backlogPath: string;
}

export interface DevinPlanMetadata {
  project?: PlanProject;
  status?: Exclude<PlanStatus, "unknown">;
  lane?: string;
  updated?: string;
}

export type DevinPlanMetadataParse =
  | { found: false }
  | { found: true; valid: true; metadata: DevinPlanMetadata }
  | { found: true; valid: false; reason: string };

export interface CloseoutAction {
  type:
    | "copy-to-repo-archive"
    | "already-archived"
    | "move-to-home-archive"
    | "delete-redundant-active"
    | "abort";
  from: string;
  to: string | null;
  reason: string;
}

export interface CloseoutPlan {
  schemaVersion: 1;
  planId: string;
  activePath: string;
  activeSha256: string;
  repoArchivePath: string;
  homeArchivePath: string;
  actions: CloseoutAction[];
  /** Machine-readable error codes, never prose sentences. */
  errors: string[];
}

export interface CloseoutExecutionResult extends CloseoutPlan {
  executed: true;
  actionResults: Array<{
    actionIndex: number;
    type: CloseoutAction["type"];
    status: "done" | "skipped" | "failed";
    error: string | null;
  }>;
}

interface FileBytes {
  path: string;
  bytes: Buffer;
  sha256: string;
}

const PLAN_FILE_RE = /^plan-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const PLAN_ID_RE = /^plan-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUMO_MARKER_RE =
  /\b(?:rikishi|basho|heya|banzuke|kimarite|sumo-manager-pro)\b|docs\/plans\/(?:deferred-sumo-backlog|megaplan)\.md/i;
const FOREIGN_MARKER_RE =
  /studio-boss|stable-lords|gallop|movie-studio|horse-racing|starMeter|player-studio|industry\.scandals/i;
const CHECKPOINT_RE = /^##\s+Live checkpoint\s+[—–-]\s+(\d{4}-\d{2}-\d{2})\s*$/gm;
const DISPOSITION_KEYWORDS = [
  "fixed",
  "measured-null",
  "accepted-risk",
  "deferred-with-trigger",
  "blocked-user-decision",
  "superseded",
] as const;

function sha256Bytes(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseDevinPlanMetadata(source: string): DevinPlanMetadataParse {
  const firstForty = source.split(/\r?\n/).slice(0, 40).join("\n");
  const start = firstForty.indexOf("<!-- devin-plan");
  if (start < 0) return { found: false };
  const end = firstForty.indexOf("-->", start);
  if (end < 0) return { found: true, valid: false, reason: "missing-close" };

  const body = firstForty.slice(start + "<!-- devin-plan".length, end);
  const metadata: DevinPlanMetadata = {};
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const separator = line.indexOf(":");
    if (separator < 0) return { found: true, valid: false, reason: `malformed-line:${line}` };
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (key === "project") {
      if (value !== "sumo-manager-pro" && value !== "foreign" && value !== "unknown") {
        return { found: true, valid: false, reason: "invalid-project" };
      }
      metadata.project = value;
    } else if (key === "status") {
      if (value !== "active" && value !== "blocked" && value !== "complete" && value !== "resumed") {
        return { found: true, valid: false, reason: "invalid-status" };
      }
      metadata.status = value;
    } else if (key === "lane") {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
        return { found: true, valid: false, reason: "invalid-lane" };
      }
      metadata.lane = value;
    } else if (key === "updated") {
      if (!isValidCalendarDate(value)) {
        return { found: true, valid: false, reason: "invalid-updated" };
      }
      metadata.updated = value;
    }
  }
  return { found: true, valid: true, metadata };
}

function titleOf(source: string): string | null {
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^#\s+(.+)\s*$/);
    if (match) return match[1].trim();
  }
  return null;
}

function headingLevel(line: string): number {
  const match = line.match(/^#+/);
  return match ? match[0].length : 0;
}

function inferStatus(source: string): PlanStatus {
  const lines = source.split(/\r?\n/).slice(0, 160);
  let section: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/^#{2,4}\s+.*\bstatus\b.*$/i.test(line)) continue;
    const level = headingLevel(line);
    const body: string[] = [];
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const candidate = lines[cursor];
      if (/^#{2,4}\s/.test(candidate) && headingLevel(candidate) <= level) break;
      body.push(candidate);
    }
    section = body.join("\n").toLowerCase();
    break;
  }

  if (section !== null) {
    if (section.includes("resumed")) return "resumed";
    if (section.includes("decision required") || section.includes("blocked")) return "blocked";
    if (
      section.includes("campaign complete") ||
      section.includes("implementation complete") ||
      section.includes("closeout complete") ||
      section.includes("closed") ||
      section.includes("archived")
    ) {
      return "complete";
    }
    if (section.includes("implementation not started")) return "active";
    return "unknown";
  }

  return lines.join("\n").toLowerCase().includes("implementation not started") ? "active" : "unknown";
}

function checkpointOf(source: string, now: Date): PlanRecord["checkpoint"] {
  let latest: string | null = null;
  for (const match of source.matchAll(CHECKPOINT_RE)) {
    const date = match[1];
    if (!isValidCalendarDate(date)) continue;
    if (latest === null || date > latest) latest = date;
  }
  if (latest === null) return { present: false, date: null, ageDays: null };
  const ageDays = Math.floor(
    (now.getTime() - new Date(`${latest}T00:00:00.000Z`).getTime()) / 86_400_000
  );
  return { present: true, date: latest, ageDays };
}

function hasDispositionSection(source: string): boolean {
  const heading = source.match(/^##\s+(?:Closeout dispositions|Residual dispositions)\s*$/im);
  if (!heading || heading.index === undefined) return false;
  const rest = source.slice(heading.index + heading[0].length);
  const nextHeading = rest.search(/^##\s/m);
  const section = nextHeading < 0 ? rest : rest.slice(0, nextHeading);
  return DISPOSITION_KEYWORDS.some((keyword) =>
    new RegExp(`\\b${keyword}\\b`, "i").test(section)
  );
}

function classifyProject(
  source: string,
  metadata: DevinPlanMetadata | null
): Pick<PlanRecord, "project" | "projectEvidence"> & { conflicting: boolean } {
  if (metadata?.project) {
    return { project: metadata.project, projectEvidence: "metadata", conflicting: false };
  }
  const sumoMatch = source.match(SUMO_MARKER_RE)?.[0] ?? null;
  const foreignMatch = source.match(FOREIGN_MARKER_RE)?.[0] ?? null;
  if (sumoMatch !== null && foreignMatch !== null) {
    return { project: "unknown", projectEvidence: "none", conflicting: true };
  }
  if (sumoMatch !== null) {
    return {
      project: "sumo-manager-pro",
      projectEvidence: sumoMatch.includes("/") ? "path" : "keyword",
      conflicting: false,
    };
  }
  if (foreignMatch !== null) {
    return {
      project: "foreign",
      projectEvidence: foreignMatch.includes("/") ? "path" : "keyword",
      conflicting: false,
    };
  }
  return { project: "unknown", projectEvidence: "none", conflicting: false };
}

function recordFromBytes(fileBytes: FileBytes, fileName: string, location: PlanLocation, now: Date): {
  record: PlanRecord;
  findings: PlanFinding[];
} {
  const source = fileBytes.bytes.toString("utf-8");
  const id = fileName.replace(/\.md$/, "");
  const metadataParse = parseDevinPlanMetadata(source);
  const validMetadata = metadataParse.found && metadataParse.valid ? metadataParse.metadata : null;
  const projectInfo = classifyProject(source, validMetadata);
  const inferredStatus = validMetadata?.status ? null : inferStatus(source);
  const status = validMetadata?.status ?? inferredStatus ?? "unknown";
  const checkpoint = checkpointOf(source, now);
  const dispositions = hasDispositionSection(source);
  const findings: PlanFinding[] = [];

  if (metadataParse.found && !metadataParse.valid) {
    findings.push({
      severity: "warning",
      code: "malformed-metadata",
      planId: id,
      message: `Malformed devin-plan metadata: ${metadataParse.reason}`,
      paths: [fileBytes.path],
    });
  }
  if (location === "active" && validMetadata === null) {
    findings.push({
      severity: "warning",
      code: "missing-metadata",
      planId: id,
      message: "Active plan has no valid devin-plan metadata block",
      paths: [fileBytes.path],
    });
  }
  if (location === "active" && projectInfo.project === "foreign") {
    findings.push({
      severity: "warning",
      code: "foreign-active",
      planId: id,
      message: "Active plan appears to belong to a foreign project",
      paths: [fileBytes.path],
    });
  }
  if (location === "active" && projectInfo.project === "unknown") {
    findings.push({
      severity: "warning",
      code: "unknown-project-active",
      planId: id,
      message: "Active plan project classification is unknown",
      paths: [fileBytes.path],
    });
  }
  if (projectInfo.conflicting) {
    findings.push({
      severity: "warning",
      code: "conflicting-project-markers",
      planId: id,
      message: "Plan contains both sumo and foreign project markers",
      paths: [fileBytes.path],
    });
  }

  const explicitActiveOrResumed =
    validMetadata?.status === "active" || validMetadata?.status === "resumed";
  if (location === "active" && explicitActiveOrResumed && !checkpoint.present) {
    findings.push({
      severity: "warning",
      code: "missing-checkpoint",
      planId: id,
      message: "Explicit active/resumed plan has no live checkpoint",
      paths: [fileBytes.path],
    });
  }
  if (
    location === "active" &&
    explicitActiveOrResumed &&
    checkpoint.present &&
    checkpoint.ageDays !== null &&
    checkpoint.ageDays > 7
  ) {
    findings.push({
      severity: "warning",
      code: "stale-checkpoint",
      planId: id,
      message: `Live checkpoint is ${checkpoint.ageDays} days old`,
      paths: [fileBytes.path],
    });
  }

  if (
    validMetadata?.project === "sumo-manager-pro" &&
    validMetadata.status === "complete" &&
    !dispositions
  ) {
    findings.push({
      severity: "warning",
      code: "complete-without-dispositions",
      planId: id,
      message: "Complete sumo plan lacks closeout/residual dispositions",
      paths: [fileBytes.path],
    });
  }

  return {
    record: {
      id,
      fileName,
      path: fileBytes.path,
      location,
      sha256: fileBytes.sha256,
      bytes: fileBytes.bytes.byteLength,
      title: titleOf(source),
      project: projectInfo.project,
      projectEvidence: projectInfo.projectEvidence,
      status,
      statusEvidence: validMetadata?.status ? "metadata" : inferredStatus !== null ? "status-section" : "none",
      checkpoint,
      hasDispositionSection: dispositions,
    },
    findings,
  };
}

function scanRoot(dir: string, location: PlanLocation, now: Date): {
  records: PlanRecord[];
  findings: PlanFinding[];
} {
  let names: string[];
  try {
    names = readdirSync(dir)
      .filter((name) => PLAN_FILE_RE.test(name))
      .sort();
  } catch (error) {
    if (errorCode(error) === "ENOENT") return { records: [], findings: [] };
    return {
      records: [],
      findings: [
        {
          severity: "error",
          code: "unreadable-root",
          planId: null,
          message: `Cannot enumerate plan root: ${errorMessage(error)}`,
          paths: [dir],
        },
      ],
    };
  }

  const records: PlanRecord[] = [];
  const findings: PlanFinding[] = [];
  for (const fileName of names) {
    const path = join(dir, fileName);
    try {
      const bytes = readFileSync(path);
      const fileBytes = { path, bytes, sha256: sha256Bytes(bytes) };
      const scanned = recordFromBytes(fileBytes, fileName, location, now);
      records.push(scanned.record);
      findings.push(...scanned.findings);
    } catch (error) {
      const home = location === "homeArchive";
      findings.push({
        severity: home ? "warning" : "error",
        code: home ? "unreadable-home-archive" : "unreadable-plan",
        planId: fileName.replace(/\.md$/, ""),
        message: `Cannot read plan file: ${errorMessage(error)}`,
        paths: [path],
      });
    }
  }
  return { records, findings };
}

function readReference(path: string): string {
  try {
    return readFileSync(path, "utf-8");
  } catch {
    return "";
  }
}

function severityRank(severity: FindingSeverity): number {
  if (severity === "error") return 0;
  if (severity === "warning") return 1;
  return 2;
}

function locationRank(location: PlanLocation): number {
  if (location === "active") return 0;
  if (location === "homeArchive") return 1;
  return 2;
}

function isExplicitCompleteSumo(record: PlanRecord): boolean {
  return (
    record.project === "sumo-manager-pro" &&
    record.status === "complete" &&
    record.statusEvidence === "metadata"
  );
}

function addCopyComparisonFindings(
  records: PlanRecord[],
  findings: PlanFinding[],
  referenceText: string
): void {
  const repoRecords = records.filter((record) => record.location === "repoArchive");
  const repoHashes = new Set(repoRecords.map((record) => record.sha256));
  const byFileName = new Map<string, PlanRecord[]>();
  for (const record of records) {
    const group = byFileName.get(record.fileName) ?? [];
    group.push(record);
    byFileName.set(record.fileName, group);
  }

  for (const group of byFileName.values()) {
    const active = group.find((record) => record.location === "active") ?? null;
    const home = group.find((record) => record.location === "homeArchive") ?? null;
    const repo = group.find((record) => record.location === "repoArchive") ?? null;

    if (active && repoHashes.has(active.sha256)) {
      findings.push({
        severity: "info",
        code: "archive-byte-verified",
        planId: active.id,
        message: "Active plan bytes are present in the repo archive",
        paths: [active.path],
      });
    }
    if (active && repo && active.sha256 !== repo.sha256 && !repoHashes.has(active.sha256)) {
      if (!isExplicitCompleteSumo(active)) {
        findings.push({
          severity: "warning",
          code: "active-archive-diverged",
          planId: active.id,
          message: "Active and repo archive share a filename with different bytes",
          paths: [active.path, repo.path],
        });
      }
    }
    if (home && repo && home.sha256 !== repo.sha256) {
      findings.push({
        severity: "warning",
        code: "archive-diverged",
        planId: repo.id,
        message: "Home and repo archives share a filename with different bytes",
        paths: [home.path, repo.path],
      });
    }
    if (active && !home && !repo) {
      findings.push({
        severity: "info",
        code: "active-only",
        planId: active.id,
        message: "Plan exists only in the active root",
        paths: [active.path],
      });
    }
    if (!active && home && !repo) {
      findings.push({
        severity: "info",
        code: "home-archive-only",
        planId: home.id,
        message: "Plan exists only in the home archive",
        paths: [home.path],
      });
    }
    if (!active && !home && repo) {
      findings.push({
        severity: "info",
        code: "repo-archive-only",
        planId: repo.id,
        message: "Plan exists only in the repo archive",
        paths: [repo.path],
      });
    }
  }

  for (const active of records.filter((record) => record.location === "active")) {
    if (isExplicitCompleteSumo(active) && !repoHashes.has(active.sha256)) {
      findings.push({
        severity: "error",
        code: "complete-active-unarchived",
        planId: active.id,
        message: "Explicit complete sumo plan has no byte-identical repo archive",
        paths: [active.path],
      });
    }
  }

  for (const repo of repoRecords) {
    if (repo.project === "foreign") {
      findings.push({
        severity: "warning",
        code: "foreign-repo-archive",
        planId: repo.id,
        message: "Repo archive contains a foreign-project plan",
        paths: [repo.path],
      });
    }
    if (!referenceText.includes(repo.fileName)) {
      findings.push({
        severity: "warning",
        code: "archive-unindexed",
        planId: repo.id,
        message: "Repo archive basename is not indexed in megaplan or deferred backlog",
        paths: [repo.path],
      });
    }
  }
}

export function scanPlanRegistry(roots: PlanRoots, options: { now: Date }): PlanRegistryAudit {
  const active = scanRoot(roots.activeDir, "active", options.now);
  const homeArchive = scanRoot(roots.homeArchiveDir, "homeArchive", options.now);
  const repoArchive = scanRoot(roots.repoArchiveDir, "repoArchive", options.now);
  const records = [...active.records, ...homeArchive.records, ...repoArchive.records];
  const findings = [...active.findings, ...homeArchive.findings, ...repoArchive.findings];
  const referenceText = `${readReference(roots.megaplanPath)}\n${readReference(roots.backlogPath)}`;
  addCopyComparisonFindings(records, findings, referenceText);

  records.sort((a, b) => {
    const byName = a.fileName.localeCompare(b.fileName);
    return byName !== 0 ? byName : locationRank(a.location) - locationRank(b.location);
  });
  findings.sort((a, b) => {
    const bySeverity = severityRank(a.severity) - severityRank(b.severity);
    if (bySeverity !== 0) return bySeverity;
    const byCode = a.code.localeCompare(b.code);
    if (byCode !== 0) return byCode;
    return (a.paths[0] ?? "").localeCompare(b.paths[0] ?? "");
  });

  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.filter((finding) => finding.severity === "warning").length;
  const infos = findings.filter((finding) => finding.severity === "info").length;
  return {
    schemaVersion: 1,
    generatedAt: options.now.toISOString(),
    roots: {
      activeDir: roots.activeDir,
      homeArchiveDir: roots.homeArchiveDir,
      repoArchiveDir: roots.repoArchiveDir,
    },
    totals: {
      records: records.length,
      errors,
      warnings,
      infos,
    },
    records,
    findings,
  };
}

function markdownCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replaceAll("|", "\\|");
}

function findingLines(findings: PlanFinding[]): string[] {
  if (findings.length === 0) return ["None."];
  return findings.map(
    (finding) => `- \`${finding.code}\` — ${finding.message} (${finding.paths.join(", ")})`
  );
}

export function renderPlanRegistryMarkdown(audit: PlanRegistryAudit): string {
  const errors = audit.findings.filter((finding) => finding.severity === "error");
  const warnings = audit.findings.filter((finding) => finding.severity === "warning");
  const infos = audit.findings.filter((finding) => finding.severity === "info");
  const activeCount = audit.records.filter((record) => record.location === "active").length;
  const homeCount = audit.records.filter((record) => record.location === "homeArchive").length;
  const repoCount = audit.records.filter((record) => record.location === "repoArchive").length;
  const lines = [
    "# Devin plan registry audit",
    "",
    `Generated: ${audit.generatedAt}`,
    "",
    "## Summary",
    "",
    `- Active records: ${activeCount}`,
    `- Home archive records: ${homeCount}`,
    `- Repo archive records: ${repoCount}`,
    `- Errors: ${audit.totals.errors}`,
    `- Warnings: ${audit.totals.warnings}`,
    `- Info: ${audit.totals.infos}`,
    "",
    "## Errors",
    "",
    ...findingLines(errors),
    "",
    "## Warnings",
    "",
    ...findingLines(warnings),
    "",
    "## Info",
    "",
    ...findingLines(infos),
    "",
    "## Records",
    "",
    "| file | location | project | status | sha256 | bytes |",
    "|---|---|---|---|---:|---:|",
  ];
  for (const record of audit.records) {
    lines.push(
      `| ${markdownCell(record.fileName)} | ${record.location} | ${record.project} | ${record.status} | ${record.sha256} | ${record.bytes} |`
    );
  }
  return `${lines.join("\n")}\n`;
}

function fileBytesOrNull(path: string): FileBytes | null {
  try {
    const bytes = readFileSync(path);
    return { path, bytes, sha256: sha256Bytes(bytes) };
  } catch {
    return null;
  }
}

function archiveFilesOrNull(dir: string): FileBytes[] | null {
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => PLAN_FILE_RE.test(name)).sort();
  } catch (error) {
    if (errorCode(error) === "ENOENT") return [];
    return null;
  }
  const files: FileBytes[] = [];
  for (const name of names) {
    const file = fileBytesOrNull(join(dir, name));
    if (file) files.push(file);
  }
  return files;
}

function abortCloseout(
  planId: string,
  activePath: string,
  activeSha256: string,
  repoArchivePath: string,
  homeArchivePath: string,
  errors: string[]
): CloseoutPlan {
  return {
    schemaVersion: 1,
    planId,
    activePath,
    activeSha256,
    repoArchivePath,
    homeArchivePath,
    actions: [
      {
        type: "abort",
        from: activePath,
        to: null,
        reason: errors.join(","),
      },
    ],
    errors,
  };
}

export function createCloseoutPlan(roots: PlanRoots, planIdInput: string): CloseoutPlan {
  const planId = planIdInput.replace(/\.md$/, "");
  const activePath = join(roots.activeDir, `${planId}.md`);
  const initialRepoPath = join(roots.repoArchiveDir, `${planId}.md`);
  const initialHomePath = join(roots.homeArchiveDir, `${planId}.md`);
  if (!PLAN_ID_RE.test(planId)) {
    return abortCloseout(planId, activePath, "", initialRepoPath, initialHomePath, ["invalid-plan-id"]);
  }

  const activeFile = fileBytesOrNull(activePath);
  if (!activeFile) {
    return abortCloseout(planId, activePath, "", initialRepoPath, initialHomePath, [
      "active-plan-not-found",
    ]);
  }

  const errors: string[] = [];
  const source = activeFile.bytes.toString("utf-8");
  const metadataParse = parseDevinPlanMetadata(source);
  if (!metadataParse.found || !metadataParse.valid) {
    errors.push("closeout-metadata-invalid");
  } else {
    if (metadataParse.metadata.project !== "sumo-manager-pro") {
      errors.push("closeout-project-not-sumo");
    }
    if (metadataParse.metadata.status !== "complete") {
      errors.push("closeout-status-not-complete");
    }
    if (!hasDispositionSection(source)) {
      errors.push("closeout-missing-dispositions");
    }
  }

  const sha8 = activeFile.sha256.slice(0, 8);
  const repoFiles = archiveFilesOrNull(roots.repoArchiveDir);
  if (repoFiles === null) errors.push("closeout-repo-archive-unreadable");
  const identicalRepo = repoFiles?.find((file) => file.sha256 === activeFile.sha256) ?? null;

  let repoArchivePath = initialRepoPath;
  if (identicalRepo) {
    repoArchivePath = identicalRepo.path;
  } else if (existsSync(initialRepoPath)) {
    repoArchivePath = join(roots.repoArchiveDir, `${planId}-closeout-${sha8}.md`);
    const collision = fileBytesOrNull(repoArchivePath);
    if (collision && collision.sha256 !== activeFile.sha256) {
      errors.push("archive-target-collision");
    }
  }

  let homeArchivePath = join(roots.homeArchiveDir, basename(repoArchivePath));
  let homeActionType: CloseoutAction["type"] = "move-to-home-archive";
  const existingHome = fileBytesOrNull(homeArchivePath);
  if (existingHome && existsSync(homeArchivePath)) {
    if (existingHome.sha256 === activeFile.sha256) {
      homeActionType = "delete-redundant-active";
    } else {
      homeArchivePath = join(roots.homeArchiveDir, `${planId}-home-${sha8}.md`);
      const alternate = fileBytesOrNull(homeArchivePath);
      if (alternate && existsSync(homeArchivePath)) {
        if (alternate.sha256 === activeFile.sha256) {
          homeActionType = "delete-redundant-active";
        } else {
          errors.push("home-target-collision");
        }
      }
    }
  }

  if (errors.length > 0) {
    return abortCloseout(planId, activePath, activeFile.sha256, repoArchivePath, homeArchivePath, errors);
  }

  return {
    schemaVersion: 1,
    planId,
    activePath,
    activeSha256: activeFile.sha256,
    repoArchivePath,
    homeArchivePath,
    actions: [
      identicalRepo
        ? {
            type: "already-archived",
            from: activePath,
            to: repoArchivePath,
            reason: "repo archive already contains identical bytes",
          }
        : {
            type: "copy-to-repo-archive",
            from: activePath,
            to: repoArchivePath,
            reason: "archive exact active bytes immutably",
          },
      {
        type: homeActionType,
        from: activePath,
        to: homeArchivePath,
        reason:
          homeActionType === "delete-redundant-active"
            ? "home archive already contains identical bytes"
            : "move active plan into local home archive",
      },
    ],
    errors: [],
  };
}

function initialExecutionResult(plan: CloseoutPlan): CloseoutExecutionResult {
  return {
    ...plan,
    executed: true,
    actionResults: plan.actions.map((action, actionIndex) => ({
      actionIndex,
      type: action.type,
      status: "skipped",
      error: null,
    })),
  };
}

function failExecution(
  result: CloseoutExecutionResult,
  actionIndex: number,
  code: string
): CloseoutExecutionResult {
  const target = result.actionResults[actionIndex];
  if (target) {
    target.status = "failed";
    target.error = code;
  }
  return result;
}

function finishAction(result: CloseoutExecutionResult, actionIndex: number): void {
  const target = result.actionResults[actionIndex];
  if (target) target.status = "done";
}

function activeStillMatches(plan: CloseoutPlan): boolean {
  const current = fileBytesOrNull(plan.activePath);
  return current?.sha256 === plan.activeSha256;
}

function copyActiveExclusively(plan: CloseoutPlan, target: string): void {
  copyFileSync(plan.activePath, target, constants.COPYFILE_EXCL);
  const copied = fileBytesOrNull(target);
  if (copied?.sha256 !== plan.activeSha256) {
    try {
      unlinkSync(target);
    } catch {
      // Best-effort cleanup of the file created by this invocation.
    }
    throw new Error("copy-hash-mismatch");
  }
}

function moveActiveToHome(plan: CloseoutPlan): void {
  mkdirSync(dirname(plan.homeArchivePath), { recursive: true });
  if (existsSync(plan.homeArchivePath)) {
    const existing = fileBytesOrNull(plan.homeArchivePath);
    if (existing?.sha256 !== plan.activeSha256) throw new Error("home-target-exists");
  } else {
    try {
      linkSync(plan.activePath, plan.homeArchivePath);
    } catch (error) {
      if (errorCode(error) === "EXDEV") {
        copyFileSync(plan.activePath, plan.homeArchivePath, constants.COPYFILE_EXCL);
      } else {
        throw error;
      }
    }
  }
  const copied = fileBytesOrNull(plan.homeArchivePath);
  if (copied?.sha256 !== plan.activeSha256) throw new Error("home-copy-hash-mismatch");
  if (!activeStillMatches(plan)) throw new Error("active-changed-during-closeout");
  unlinkSync(plan.activePath);
}

export function executeCloseoutPlan(plan: CloseoutPlan): CloseoutExecutionResult {
  const result = initialExecutionResult(plan);
  if (plan.errors.length > 0) return result;

  const activeFile = fileBytesOrNull(plan.activePath);
  if (!activeFile || activeFile.sha256 !== plan.activeSha256) {
    return failExecution(result, 0, "active-changed-during-closeout");
  }

  for (const action of plan.actions) {
    const resultIndex = action.type === "abort" ? 0 : plan.actions.indexOf(action);
    try {
      if (action.type === "copy-to-repo-archive") {
        mkdirSync(dirname(plan.repoArchivePath), { recursive: true });
        copyActiveExclusively(plan, plan.repoArchivePath);
      } else if (action.type === "already-archived") {
        const archived = fileBytesOrNull(plan.repoArchivePath);
        if (archived?.sha256 !== plan.activeSha256) throw new Error("repo-archive-missing");
      } else if (action.type === "move-to-home-archive") {
        moveActiveToHome(plan);
      } else if (action.type === "delete-redundant-active") {
        const archived = fileBytesOrNull(plan.homeArchivePath);
        if (archived?.sha256 !== plan.activeSha256) throw new Error("home-archive-mismatch");
        if (!activeStillMatches(plan)) throw new Error("active-changed-during-closeout");
        unlinkSync(plan.activePath);
      }
      finishAction(result, resultIndex);
    } catch (error) {
      const code = error instanceof Error && error.message.includes("-") ? error.message : errorCode(error) || errorMessage(error);
      return failExecution(result, resultIndex, code);
    }
  }
  return result;
}
