import { describe, expect, it } from "vitest";
import {
  buildLanePreflightReport,
  classifyGitStatusEntries,
  parseGitStatusPorcelainV2Z,
  renderLanePreflightHuman,
} from "../../../scripts/devin/lib/gitStatus";

const NOW = new Date("2026-12-29T00:00:00.000Z");
const H0 = "0".repeat(40);
const H1 = "1".repeat(40);
const BRANCH_HEADERS =
  [
    `# branch.oid ${H0}`,
    "# branch.head main",
    "# branch.upstream origin/main",
    "# branch.ab +2 -1",
  ].join("\0") + "\0";
const ORDINARY_UNSTAGED =
  `1 .M N... 100644 100644 100644 ${H0} ${H1} src/a.ts\0`;
const ORDINARY_STAGED =
  `1 M. N... 100644 100644 100644 ${H0} ${H1} src/staged file.ts\0`;
const RENAME =
  `2 R. N... 100644 100644 100644 ${H0} ${H1} R100 src/new name.ts\0src/old.ts\0`;
const UNTRACKED = "? scripts/devin/new tool.ts\0";
const UNMERGED =
  `u UU N... 100644 100644 100644 100644 ${H0} ${H1} ${H0} src/conflict.ts\0`;
const BASELINE = BRANCH_HEADERS + ORDINARY_UNSTAGED + ORDINARY_STAGED + RENAME + UNTRACKED;

describe("parseGitStatusPorcelainV2Z", () => {
  it("parses the combined baseline fixture exactly", () => {
    const parsed = parseGitStatusPorcelainV2Z(BASELINE);
    expect(parsed.branch).toEqual({
      oid: H0,
      head: "main",
      upstream: "origin/main",
      ahead: 2,
      behind: 1,
    });
    expect(parsed.entries).toHaveLength(4);
    expect(parsed.entries[0]).toEqual({
      path: "src/a.ts",
      originalPath: null,
      indexStatus: ".",
      worktreeStatus: "M",
      kind: "tracked",
    });
    expect(parsed.entries[1]).toEqual({
      path: "src/staged file.ts",
      originalPath: null,
      indexStatus: "M",
      worktreeStatus: ".",
      kind: "tracked",
    });
    expect(parsed.entries[2]).toEqual({
      path: "src/new name.ts",
      originalPath: "src/old.ts",
      indexStatus: "R",
      worktreeStatus: ".",
      kind: "renamed-or-copied",
    });
    expect(parsed.entries[3]).toEqual({
      path: "scripts/devin/new tool.ts",
      originalPath: null,
      indexStatus: "?",
      worktreeStatus: "?",
      kind: "untracked",
    });
    expect(parsed.warnings).toEqual([]);
  });

  it("parses the exact unmerged fixture without consuming a following record", () => {
    const parsed = parseGitStatusPorcelainV2Z(UNMERGED + UNTRACKED);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0]).toEqual({
      path: "src/conflict.ts",
      originalPath: null,
      indexStatus: "U",
      worktreeStatus: "U",
      kind: "unmerged",
    });
    expect(parsed.entries[1]?.kind).toBe("untracked");
  });

  it("parses an ignored record when present in input", () => {
    const parsed = parseGitStatusPorcelainV2Z("! node_modules\0");
    expect(parsed.entries[0]).toEqual({
      path: "node_modules",
      originalPath: null,
      indexStatus: "!",
      worktreeStatus: "!",
      kind: "ignored",
    });
  });

  it("preserves spaces in ordinary, rename, and untracked paths", () => {
    const parsed = parseGitStatusPorcelainV2Z(BASELINE);
    expect(parsed.entries.map((entry) => entry.path)).toContain("src/staged file.ts");
    expect(parsed.entries.map((entry) => entry.path)).toContain("src/new name.ts");
    expect(parsed.entries.map((entry) => entry.path)).toContain("scripts/devin/new tool.ts");
  });

  it("turns malformed records into warnings and continues with later valid records", () => {
    const parsed = parseGitStatusPorcelainV2Z(`1 bad\0${UNTRACKED}`);
    expect(parsed.warnings.length).toBeGreaterThan(0);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.path).toBe("scripts/devin/new tool.ts");
  });

  it("turns malformed branch.ab into a warning and null ahead/behind", () => {
    const parsed = parseGitStatusPorcelainV2Z("# branch.ab nope\0" + UNTRACKED);
    expect(parsed.branch.ahead).toBeNull();
    expect(parsed.branch.behind).toBeNull();
    expect(parsed.warnings.length).toBeGreaterThan(0);
  });
});

describe("classifyGitStatusEntries", () => {
  it("classifies rename ownership only when both new and original paths are owned", () => {
    const parsed = parseGitStatusPorcelainV2Z(RENAME);
    const foreign = classifyGitStatusEntries(parsed.entries, ["src/new name.ts"]);
    expect(foreign[0]?.ownership).toBe("foreign");
    const owned = classifyGitStatusEntries(parsed.entries, ["src"]);
    expect(owned[0]?.ownership).toBe("owned");
  });

  it("matches exact paths or proper directory boundaries only", () => {
    const entries = [
      {
        path: "src/engine/npc/foo.ts",
        originalPath: null,
        indexStatus: ".",
        worktreeStatus: "M",
        kind: "tracked" as const,
      },
      {
        path: "src/engine/npcfoo.ts",
        originalPath: null,
        indexStatus: ".",
        worktreeStatus: "M",
        kind: "tracked" as const,
      },
    ];
    const classified = classifyGitStatusEntries(entries, ["src/engine/npc"]);
    expect(classified.map((entry) => entry.ownership)).toEqual(["owned", "foreign"]);
    const exact = classifyGitStatusEntries(entries, ["src/engine/npcfoo.ts"]);
    expect(exact.map((entry) => entry.ownership)).toEqual(["foreign", "owned"]);
  });

  it("uses unknown rather than foreign when no own prefixes are supplied", () => {
    const parsed = parseGitStatusPorcelainV2Z(BASELINE);
    const report = buildLanePreflightReport(parsed, {
      lane: "workflow-os",
      ownPrefixes: [],
      now: NOW,
    });
    expect(report.entries.every((entry) => entry.ownership === "unknown")).toBe(true);
    expect(report.counts).toEqual({ owned: 0, foreign: 0, unknown: 4, stagedForeign: 0 });
  });

  it("counts only staged foreign entries in stagedForeign", () => {
    const entries = [
      {
        path: "src/unstaged.ts",
        originalPath: null,
        indexStatus: ".",
        worktreeStatus: "M",
        kind: "tracked" as const,
      },
      {
        path: "src/staged.ts",
        originalPath: null,
        indexStatus: "M",
        worktreeStatus: ".",
        kind: "tracked" as const,
      },
    ];
    const classified = classifyGitStatusEntries(entries, ["src/owned"]);
    expect(classified[0]?.staged).toBe(false);
    expect(classified[1]?.staged).toBe(true);
    const report = buildLanePreflightReport(
      { branch: parseGitStatusPorcelainV2Z("").branch, entries, warnings: [] },
      { lane: null, ownPrefixes: ["src/owned"], now: NOW }
    );
    expect(report.counts.stagedForeign).toBe(1);
  });

  it("owns untracked directory entries by directory prefix", () => {
    const entries = [
      {
        path: "scripts/devin/",
        originalPath: null,
        indexStatus: "?",
        worktreeStatus: "?",
        kind: "untracked" as const,
      },
    ];
    expect(classifyGitStatusEntries(entries, ["scripts/devin"])[0]?.ownership).toBe("owned");
  });
});

describe("renderLanePreflightHuman", () => {
  it("includes staged foreign paths and exact-path commit guidance", () => {
    const parsed = parseGitStatusPorcelainV2Z(ORDINARY_STAGED);
    const report = buildLanePreflightReport(parsed, {
      lane: "workflow-os",
      ownPrefixes: ["scripts/devin"],
      now: NOW,
    });
    const rendered = renderLanePreflightHuman(report);
    expect(rendered).toContain("src/staged file.ts");
    expect(rendered).toContain("exact paths");
    expect(rendered).toContain("staged foreign");
  });
});
