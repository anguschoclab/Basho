import { describe, expect, it } from "vitest";
import {
  envDoctorExitCode,
  inspectEnvironment,
  parseWorktreeListPorcelain,
  type EnvDoctorInput,
  type EnvDoctorReport,
} from "../../../scripts/devin/lib/envDoctorCore";

const ENV_HOME = "/home/test";
const ENV_ROOT = "/home/test/Documents/GitHub/sumo-manager-pro";
const ENV_REAL_NODE_MODULES = "/home/test/local-node-modules/sumo-manager-pro/node_modules";
const EXECUTABLE = { exists: true, executable: true };
const MISSING = { exists: false, executable: false };

const BASE_ENV_INPUT: EnvDoctorInput = {
  root: ENV_ROOT,
  home: ENV_HOME,
  now: new Date("2026-12-29T00:00:00.000Z"),
  nodeModules: {
    exists: true,
    isSymlink: true,
    realpath: ENV_REAL_NODE_MODULES,
  },
  binaries: {
    typescript: EXECUTABLE,
    vitestPackage: EXECUTABLE,
    vitestBin: EXECUTABLE,
    playwrightBin: EXECUTABLE,
    playwrightCli: EXECUTABLE,
    oxlint: EXECUTABLE,
  },
  packageJsonText: JSON.stringify({
    scripts: { "type-check": "node node_modules/typescript/bin/tsc --build --force" },
  }),
  worktreeList: {
    ok: true,
    output: [
      `worktree ${ENV_ROOT}`,
      "HEAD 0000000000000000000000000000000000000000",
      "branch refs/heads/main",
      "",
    ].join("\n"),
  },
};

function fixture(overrides: Partial<EnvDoctorInput> = {}): EnvDoctorInput {
  return { ...structuredClone(BASE_ENV_INPUT), ...overrides };
}

function row(report: EnvDoctorReport, id: string) {
  const found = report.rows.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`missing row ${id}`);
  return found;
}

describe("parseWorktreeListPorcelain", () => {
  it("extracts only worktree paths in order", () => {
    expect(
      parseWorktreeListPorcelain(
        [
          "worktree /repo/main",
          "HEAD abc",
          "branch refs/heads/main",
          "",
          "worktree /tmp/probe repo",
          "HEAD def",
          "detached",
          "",
        ].join("\n")
      )
    ).toEqual(["/repo/main", "/tmp/probe repo"]);
  });
});

describe("inspectEnvironment", () => {
  it("accepts the correct iCloud symlink layout with exact summary", () => {
    const report = inspectEnvironment(fixture());
    expect(report.rows.map((candidate) => candidate.id)).toEqual([
      "node_modules.presence",
      "node_modules.layout",
      "typescript.binary",
      "vitest.binary",
      "playwright.binary",
      "oxlint.binary",
      "typecheck.script",
      "worktree.tmp",
    ]);
    expect(report.rows.every((candidate) => candidate.status === "ok")).toBe(true);
    expect(report.summary).toEqual({ ok: 8, warn: 0, fail: 0, skip: 0 });
    expect(envDoctorExitCode(report)).toBe(0);
  });

  it("missing node_modules cascades to exactly six fail rows in the clean fixture", () => {
    const input = fixture({
      nodeModules: { exists: false, isSymlink: false, realpath: null },
      binaries: {
        typescript: MISSING,
        vitestPackage: MISSING,
        vitestBin: MISSING,
        playwrightBin: MISSING,
        playwrightCli: MISSING,
        oxlint: MISSING,
      },
    });
    const report = inspectEnvironment(input);
    expect(report.summary).toEqual({ ok: 2, warn: 0, fail: 6, skip: 0 });
    expect(row(report, "node_modules.presence").status).toBe("fail");
    expect(row(report, "node_modules.layout").status).toBe("fail");
    expect(envDoctorExitCode(report)).toBe(1);
  });

  it("real directory node_modules inside Documents fails only layout", () => {
    const report = inspectEnvironment(
      fixture({
        nodeModules: { exists: true, isSymlink: false, realpath: `${ENV_ROOT}/node_modules` },
      })
    );
    expect(row(report, "node_modules.layout").status).toBe("fail");
    expect(report.summary).toEqual({ ok: 7, warn: 0, fail: 1, skip: 0 });
  });

  it("wrong symlink target fails only layout", () => {
    const report = inspectEnvironment(
      fixture({
        nodeModules: { exists: true, isSymlink: true, realpath: "/home/test/wrong/node_modules" },
      })
    );
    expect(row(report, "node_modules.layout").status).toBe("fail");
    expect(report.summary).toEqual({ ok: 7, warn: 0, fail: 1, skip: 0 });
  });

  it("outside Documents skips layout while other checks still run", () => {
    const report = inspectEnvironment(fixture({ root: "/home/test/Other/sumo-manager-pro" }));
    expect(row(report, "node_modules.layout").status).toBe("skip");
    expect(row(report, "typescript.binary").status).toBe("ok");
    expect(report.summary).toEqual({ ok: 7, warn: 0, fail: 0, skip: 1 });
  });

  it("Documents-other is not treated as inside iCloud", () => {
    const report = inspectEnvironment(fixture({ root: "/home/test/Documents-other/sumo-manager-pro" }));
    expect(row(report, "node_modules.layout").status).toBe("skip");
  });

  it("exact canonical typecheck script is required", () => {
    const good = inspectEnvironment(fixture());
    expect(row(good, "typecheck.script").status).toBe("ok");
    const bad = inspectEnvironment(
      fixture({
        packageJsonText: JSON.stringify({ scripts: { "type-check": "bunx tsc --noEmit" } }),
      })
    );
    expect(row(bad, "typecheck.script").status).toBe("fail");
  });

  it("missing or non-executable binaries fail their rows", () => {
    const input = fixture();
    input.binaries.typescript = { exists: true, executable: false };
    input.binaries.vitestBin = MISSING;
    input.binaries.playwrightCli = MISSING;
    input.binaries.oxlint = MISSING;
    const report = inspectEnvironment(input);
    expect(row(report, "typescript.binary").status).toBe("fail");
    expect(row(report, "vitest.binary").status).toBe("fail");
    expect(row(report, "playwright.binary").status).toBe("fail");
    expect(row(report, "oxlint.binary").status).toBe("fail");
  });

  it("tmp worktrees are warnings rather than failures", () => {
    const input = fixture();
    input.worktreeList = {
      ok: true,
      output: [
        `worktree ${ENV_ROOT}`,
        "HEAD 0000000000000000000000000000000000000000",
        "",
        "worktree /tmp/worktree-probe",
        "HEAD 1111111111111111111111111111111111111111",
        "",
        "worktree /private/tmp/another-probe",
        "HEAD 2222222222222222222222222222222222222222",
        "",
      ].join("\n"),
    };
    const report = inspectEnvironment(input);
    expect(row(report, "worktree.tmp").status).toBe("warn");
    expect(report.summary).toEqual({ ok: 7, warn: 1, fail: 0, skip: 0 });
    expect(envDoctorExitCode(report)).toBe(0);
  });

  it("invalid or unreadable package json fails only typecheck.script", () => {
    for (const packageJsonText of [null, "not json"] as const) {
      const report = inspectEnvironment(fixture({ packageJsonText }));
      expect(row(report, "typecheck.script").status).toBe("fail");
      expect(report.summary).toEqual({ ok: 7, warn: 0, fail: 1, skip: 0 });
    }
  });

  it("git worktree invocation failure fails worktree.tmp", () => {
    const report = inspectEnvironment(
      fixture({ worktreeList: { ok: false, error: "git unavailable" } })
    );
    expect(row(report, "worktree.tmp").status).toBe("fail");
    expect(row(report, "worktree.tmp").message).toContain("git unavailable");
  });

  it("summary counts always match row statuses and exit code is fail-driven", () => {
    const report = inspectEnvironment(fixture());
    const counts = { ok: 0, warn: 0, fail: 0, skip: 0 };
    for (const candidate of report.rows) counts[candidate.status] += 1;
    expect(report.summary).toEqual(counts);
    expect(envDoctorExitCode(report)).toBe(0);
    expect(
      envDoctorExitCode({
        ...report,
        rows: [{ ...row(report, "node_modules.presence"), status: "fail" }, ...report.rows.slice(1)],
      })
    ).toBe(1);
  });
});
