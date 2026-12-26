import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import { join } from "path";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");

/**
 * NPC Manager Cognition L0 — probe harness determinism gate. The behavior
 * probe is the measurement foundation every cognition lane asserts against;
 * if its metrics are not byte-identical across identical double runs, every
 * lane assertion built on it is noise. `--self-check` runs the same seed
 * twice in-process and compares serialized seed metrics.
 */
describe("npc-ai-behavior probe determinism", () => {
  it("probe metrics are byte-identical across a double run (1-year horizon)", () => {
    let stdout = "";
    let exitCode = 0;
    try {
      stdout = execSync("bun scripts/sim/probe-npc-ai-behavior.ts --self-check", {
        cwd: PROJECT_ROOT,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
        timeout: 590_000,
      });
    } catch (err: unknown) {
      exitCode = (err as { status?: number }).status ?? 1;
      stdout = `${(err as { stdout?: string }).stdout ?? ""}${(err as { stderr?: string }).stderr ?? ""}`;
    }
    expect(exitCode, `probe self-check diverged:\n${stdout}`).toBe(0);
    expect(stdout).toContain("SELF-CHECK PASS");
  }, 600_000);
});
