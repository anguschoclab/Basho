import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  createCloseoutPlan,
  executeCloseoutPlan,
  parseDevinPlanMetadata,
  renderPlanRegistryMarkdown,
  scanPlanRegistry,
  type PlanLocation,
  type PlanRoots,
} from "../../../scripts/devin/lib/planRegistryCore";

const NOW = new Date("2026-12-29T00:00:00.000Z");

const VALID_METADATA_PLAN = [
  "# Fixture plan",
  "",
  "Generated fixture summary.",
  "",
  "<!-- devin-plan",
  "project: sumo-manager-pro",
  "status: active",
  "lane: workflow-os",
  "updated: 2026-12-29",
  "-->",
  "",
  "## Live checkpoint — 2026-12-29",
  "",
  "- Current phase: fixture",
  "- HEAD: fixture",
  "- Owned uncommitted paths: none",
  "- Foreign/tree hazards: none",
  "- Verification state: fixture",
  "- Exact next action: fixture",
  "",
  "## Closeout dispositions",
  "",
  "- fixed: fixture closeout evidence",
  "",
].join("\n");

const COMPLETE_METADATA_PLAN = VALID_METADATA_PLAN.replace(
  "status: active",
  "status: complete"
);
const CLOSEOUT_SOURCE = `${COMPLETE_METADATA_PLAN}\ncloseout-byte-fixture\n`;

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "plan-registry-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function writeFixture(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function rootsFor(base: string): PlanRoots {
  return {
    activeDir: join(base, "active"),
    homeArchiveDir: join(base, "home-archive"),
    repoArchiveDir: join(base, "repo-archive"),
    megaplanPath: join(base, "megaplan.md"),
    backlogPath: join(base, "backlog.md"),
  };
}

function dirForLocation(roots: PlanRoots, location: PlanLocation): string {
  if (location === "active") return roots.activeDir;
  if (location === "homeArchive") return roots.homeArchiveDir;
  return roots.repoArchiveDir;
}

function writePlanFixture(
  roots: PlanRoots,
  location: PlanLocation,
  fileName: string,
  source: string
): string {
  const path = join(dirForLocation(roots, location), fileName);
  writeFixture(path, source);
  return path;
}

function scanFixture(roots: PlanRoots) {
  return scanPlanRegistry(roots, { now: NOW });
}

function findingCodes(roots: PlanRoots): string[] {
  return scanFixture(roots).findings.map((finding) => finding.code);
}

function sha256(source: string): string {
  return createHash("sha256").update(source).digest("hex");
}

describe("parseDevinPlanMetadata", () => {
  it("parses valid metadata within the first 40 lines after generated title/summary", () => {
    expect(parseDevinPlanMetadata(VALID_METADATA_PLAN)).toEqual({
      found: true,
      valid: true,
      metadata: {
        project: "sumo-manager-pro",
        status: "active",
        lane: "workflow-os",
        updated: "2026-12-29",
      },
    });
  });

  it("ignores metadata whose opening marker is after line 40", () => {
    const lines = ["# Late metadata"];
    while (lines.length < 40) lines.push("filler");
    lines.push("<!-- devin-plan", "project: sumo-manager-pro", "-->");
    expect(parseDevinPlanMetadata(lines.join("\n"))).toEqual({ found: false });
  });

  it("rejects impossible dates and invalidates the entire metadata block", () => {
    const source = VALID_METADATA_PLAN.replace("updated: 2026-12-29", "updated: 2026-02-31");
    const parsed = parseDevinPlanMetadata(source);
    expect(parsed).toMatchObject({ found: true, valid: false });
  });

  it("rejects uppercase recognized values", () => {
    const source = VALID_METADATA_PLAN.replace("status: active", "status: ACTIVE");
    expect(parseDevinPlanMetadata(source)).toMatchObject({ found: true, valid: false });
  });

  it("ignores unknown keys for forward compatibility", () => {
    const source = VALID_METADATA_PLAN.replace(
      "updated: 2026-12-29",
      "updated: 2026-12-29\nfutureKey: anything"
    );
    expect(parseDevinPlanMetadata(source)).toMatchObject({ found: true, valid: true });
  });

  it("marks an opening marker without a close inside 40 lines malformed", () => {
    const source = ["# Fixture", "", "<!-- devin-plan", "project: sumo-manager-pro"].join("\n");
    expect(parseDevinPlanMetadata(source)).toMatchObject({ found: true, valid: false });
  });
});

describe("scanPlanRegistry classification and status", () => {
  it("explicit metadata project/status wins over contradictory keywords", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    const source = VALID_METADATA_PLAN.replace(
      "project: sumo-manager-pro",
      "project: foreign"
    ).concat("\nrikishi basho heya\n");
    writePlanFixture(roots, "active", "plan-explicit0000000.md", source);

    const audit = scanFixture(roots);
    expect(audit.records[0]).toMatchObject({
      project: "foreign",
      projectEvidence: "metadata",
      status: "active",
      statusEvidence: "metadata",
    });
    expect(findingCodes(roots)).not.toContain("conflicting-project-markers");
  });

  it("classifies sumo and foreign marker families conservatively", () => {
    const cases = [
      { body: "rikishi", project: "sumo-manager-pro" },
      { body: "starMeter", project: "foreign" },
      { body: "player-studio", project: "foreign" },
      { body: "industry.scandals", project: "foreign" },
    ] as const;
    for (const testCase of cases) {
      const base = tempDir();
      const roots = rootsFor(base);
      writeFixture(roots.megaplanPath, "");
      writeFixture(roots.backlogPath, "");
      writePlanFixture(roots, "active", "plan-marker000000000.md", `# Marker\n\n${testCase.body}\n`);
      expect(scanFixture(roots).records[0]?.project).toBe(testCase.project);
    }
  });

  it("classifies conflicting markers as unknown and emits the conflict warning", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-conflict0000000.md", "# Conflict\n\nrikishi starMeter\n");
    expect(scanFixture(roots).records[0]).toMatchObject({
      project: "unknown",
      projectEvidence: "none",
    });
    expect(findingCodes(roots)).toContain("conflicting-project-markers");
  });

  it("does not infer complete from the bare word outside a status heading", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(
      roots,
      "active",
      "plan-prose0000000000.md",
      "# Prose\n\nThe controlled vocabulary includes complete.\n"
    );
    expect(scanFixture(roots).records[0]?.status).toBe("unknown");
  });

  it("infers active from implementation-not-started in a status heading", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(
      roots,
      "active",
      "plan-status000000000.md",
      "# Status fixture\n\n## Status\n\nANALYSIS COMPLETE — implementation NOT started.\n"
    );
    expect(scanFixture(roots).records[0]).toMatchObject({
      status: "active",
      statusEvidence: "status-section",
    });
  });

  it("uses blocked before complete when status-section phrases conflict", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(
      roots,
      "active",
      "plan-precedence00000.md",
      "# Status fixture\n\n## Implementation status\n\nCampaign complete, but one measurement remains blocked.\n"
    );
    expect(scanFixture(roots).records[0]?.status).toBe("blocked");
  });
});

describe("scanPlanRegistry findings and rendering", () => {
  it("byte-identical active/repo copies produce archive-byte-verified without divergence", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "plan-same00000000000.md");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-same00000000000.md", VALID_METADATA_PLAN);
    writePlanFixture(roots, "repoArchive", "plan-same00000000000.md", VALID_METADATA_PLAN);
    const codes = findingCodes(roots);
    expect(codes).toContain("archive-byte-verified");
    expect(codes).not.toContain("active-archive-diverged");
  });

  it("different active/repo bytes produce active-archive-diverged for a non-complete plan", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "plan-diverged0000000.md");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-diverged0000000.md", VALID_METADATA_PLAN);
    writePlanFixture(roots, "repoArchive", "plan-diverged0000000.md", `${VALID_METADATA_PLAN}\nold\n`);
    expect(findingCodes(roots)).toContain("active-archive-diverged");
  });

  it("explicit complete sumo active without byte-identical repo archive is an error", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-complete0000000.md", COMPLETE_METADATA_PLAN);
    expect(findingCodes(roots)).toContain("complete-active-unarchived");
  });

  it("explicit complete sumo active without dispositions emits the disposition warning", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    const withoutDispositions = COMPLETE_METADATA_PLAN.replace(
      "## Closeout dispositions\n\n- fixed: fixture closeout evidence\n",
      ""
    );
    writePlanFixture(roots, "active", "plan-nodispositions0.md", withoutDispositions);
    expect(findingCodes(roots)).toContain("complete-without-dispositions");
  });

  it("missing metadata warns only for active plans, not archived legacy files", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-activelegacy000.md", "# Legacy active\n");
    writePlanFixture(roots, "repoArchive", "plan-reploegacy00000.md", "# Legacy archive\n");
    const codes = findingCodes(roots);
    expect(codes.filter((code) => code === "missing-metadata")).toHaveLength(1);
  });

  it("checkpoint age exactly 7 days is fresh and 8 days is stale", () => {
    for (const [date, stale] of [
      ["2026-12-22", false],
      ["2026-12-21", true],
    ] as const) {
      const base = tempDir();
      const roots = rootsFor(base);
      writeFixture(roots.megaplanPath, "");
      writeFixture(roots.backlogPath, "");
      const source = VALID_METADATA_PLAN.replace("## Live checkpoint — 2026-12-29", `## Live checkpoint — ${date}`);
      writePlanFixture(roots, "active", "plan-checkpoint000000.md", source);
      const audit = scanFixture(roots);
      expect(audit.records[0]?.checkpoint.ageDays).toBe(stale ? 8 : 7);
      expect(findingCodes(roots).includes("stale-checkpoint")).toBe(stale);
    }
  });

  it("repo archive basename absent from both reference documents is unindexed", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "repoArchive", "plan-unindexed000000.md", "# Archived\n");
    expect(findingCodes(roots)).toContain("archive-unindexed");
  });

  it("missing roots are empty rather than errors", () => {
    const audit = scanFixture(rootsFor(tempDir()));
    expect(audit.records).toEqual([]);
    expect(audit.findings).toEqual([]);
  });

  it("a file used as a scan root emits unreadable-root and other roots still scan", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    const fileRoot = join(base, "not-a-directory");
    writeFixture(fileRoot, "x");
    roots.activeDir = fileRoot;
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "repoArchive", "plan-stillscan00000.md", "# Archive\n");
    const codes = findingCodes(roots);
    expect(codes).toContain("unreadable-root");
    expect(scanFixture(roots).records.some((record) => record.location === "repoArchive")).toBe(true);
  });

  it("a directory masquerading as a home archive plan emits unreadable-home-archive warning", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    const dir = join(roots.homeArchiveDir, "plan-unreadable0000.md");
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o700);
    expect(findingCodes(roots)).toContain("unreadable-home-archive");
  });

  it("findings sort by severity, code, then first path deterministically", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-complete0000000.md", COMPLETE_METADATA_PLAN);
    const audit = scanFixture(roots);
    expect(audit.findings.map((finding) => finding.severity)).toEqual(
      [...audit.findings.map((finding) => finding.severity)].sort((a, b) => {
        const rank = { error: 0, warning: 1, info: 2 } as const;
        return rank[a] - rank[b];
      })
    );
    expect(audit.findings[0]?.severity).toBe("error");
  });

  it("renders the exact markdown section order, None placeholders, and full hashes", () => {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    writePlanFixture(roots, "active", "plan-render000000000.md", VALID_METADATA_PLAN);
    const audit = scanFixture(roots);
    const markdown = renderPlanRegistryMarkdown(audit);
    const sections = [
      "# Devin plan registry audit",
      "## Summary",
      "## Errors",
      "## Warnings",
      "## Info",
      "## Records",
    ];
    const positions = sections.map((section) => markdown.indexOf(section));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(markdown).toContain("None.");
    expect(markdown).toContain(sha256(VALID_METADATA_PLAN));
  });
});

describe("closeout planning and execution", () => {
  function closeoutRoots(): { base: string; roots: PlanRoots } {
    const base = tempDir();
    const roots = rootsFor(base);
    writeFixture(roots.megaplanPath, "");
    writeFixture(roots.backlogPath, "");
    return { base, roots };
  }

  it("refuses a missing active plan with exact error and one abort action", () => {
    const { roots } = closeoutRoots();
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    expect(plan.errors).toEqual(["active-plan-not-found"]);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.type).toBe("abort");
  });

  it("refuses a valid active plan whose status is not complete", () => {
    const { roots } = closeoutRoots();
    writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", VALID_METADATA_PLAN);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    expect(plan.errors).toEqual(["closeout-status-not-complete"]);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.type).toBe("abort");
  });

  it("uses the original filename and exact action order when no collision exists", () => {
    const { roots } = closeoutRoots();
    writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa.md");
    expect(plan.errors).toEqual([]);
    expect(plan.repoArchivePath.endsWith(join("repo-archive", "plan-aaaaaaaaaaaaaaaa.md"))).toBe(true);
    expect(plan.actions.map((action) => action.type)).toEqual([
      "copy-to-repo-archive",
      "move-to-home-archive",
    ]);
  });

  it("uses the deterministic closeout suffix when same-name repo bytes differ", () => {
    const { roots } = closeoutRoots();
    writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    writePlanFixture(roots, "repoArchive", "plan-aaaaaaaaaaaaaaaa.md", "old archive\n");
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    const suffix = sha256(CLOSEOUT_SOURCE).slice(0, 8);
    expect(plan.repoArchivePath.endsWith(`plan-aaaaaaaaaaaaaaaa-closeout-${suffix}.md`)).toBe(true);
  });

  it("treats byte-identical content under any repo archive filename as already archived", () => {
    const { roots } = closeoutRoots();
    writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    writePlanFixture(roots, "repoArchive", "plan-other000000000000.md", CLOSEOUT_SOURCE);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    expect(plan.actions[0]?.type).toBe("already-archived");
    expect(plan.actions.some((action) => action.type === "copy-to-repo-archive")).toBe(false);
  });

  it("uses the deterministic home suffix when the home target is occupied by different bytes", () => {
    const { roots } = closeoutRoots();
    writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    writePlanFixture(roots, "homeArchive", "plan-aaaaaaaaaaaaaaaa.md", "different home\n");
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    const suffix = sha256(CLOSEOUT_SOURCE).slice(0, 8);
    expect(plan.homeArchivePath.endsWith(`plan-aaaaaaaaaaaaaaaa-home-${suffix}.md`)).toBe(true);
  });

  it("uses delete-redundant-active when the home target is already byte-identical", () => {
    const { roots } = closeoutRoots();
    writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    writePlanFixture(roots, "homeArchive", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    expect(plan.actions.map((action) => action.type)).toEqual([
      "copy-to-repo-archive",
      "delete-redundant-active",
    ]);
  });

  it("executes a clean closeout, preserving exact bytes and removing the active file", () => {
    const { roots } = closeoutRoots();
    const activePath = writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    const result = executeCloseoutPlan(plan);
    expect(result.actionResults.every((action) => action.status === "done")).toBe(true);
    expect(existsSync(activePath)).toBe(false);
    expect(readFileSync(plan.repoArchivePath, "utf-8")).toBe(CLOSEOUT_SOURCE);
    expect(readFileSync(plan.homeArchivePath, "utf-8")).toBe(CLOSEOUT_SOURCE);
  });

  it("does not overwrite a repo target that appears between planning and execution", () => {
    const { roots } = closeoutRoots();
    const activePath = writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    writeFixture(plan.repoArchivePath, "foreign concurrent archive\n");
    const result = executeCloseoutPlan(plan);
    expect(result.actionResults.some((action) => action.status === "failed")).toBe(true);
    expect(existsSync(activePath)).toBe(true);
    expect(readFileSync(plan.repoArchivePath, "utf-8")).toBe("foreign concurrent archive\n");
  });

  it("aborts without unlinking when the active hash no longer matches the plan", () => {
    const { roots } = closeoutRoots();
    const activePath = writePlanFixture(roots, "active", "plan-aaaaaaaaaaaaaaaa.md", CLOSEOUT_SOURCE);
    const plan = createCloseoutPlan(roots, "plan-aaaaaaaaaaaaaaaa");
    const stalePlan = { ...plan, activeSha256: "0".repeat(64) };
    const result = executeCloseoutPlan(stalePlan);
    expect(result.actionResults[0]?.error).toBe("active-changed-during-closeout");
    expect(existsSync(activePath)).toBe(true);
    expect(existsSync(plan.repoArchivePath)).toBe(false);
  });
});
