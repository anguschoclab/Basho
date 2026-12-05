/**
 * Wave 4 command-result migration ratchet.
 *
 * Every one of the 71 worker commands must eventually return a CommandResult
 * so validation failures are observable instead of silent no-ops. Migration
 * proceeds one domain file at a time; this ratchet pins exactly which files
 * are fully migrated. Migrating a file without updating this test fails;
 * the UNMIGRATED list may only shrink.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const COMMANDS_DIR = join(process.cwd(), "src/engine/worker/commands");

const DOMAIN_FILES = [
  "meta.ts",
  "lifecycle.ts",
  "recruitment.ts",
  "governance.ts",
  "heya.ts",
  "economy.ts",
] as const;

/** Files whose every handler returns CommandResult. May only grow. */
const MIGRATED_FILES = [
  "meta.ts",
  "lifecycle.ts",
  "governance.ts",
  "economy.ts",
  "recruitment.ts",
  "heya.ts",
];

function handlerKeys(source: string): string[] {
  // Handler entries are indented 4 spaces inside the returned object literal.
  return [...source.matchAll(/^ {4}([A-Z][A-Z_]+):/gm)].map((m) => m[1]);
}

describe("command-result migration ratchet", () => {
  it("every handler in a migrated file returns CommandResult", () => {
    for (const file of MIGRATED_FILES) {
      const source = readFileSync(join(COMMANDS_DIR, file), "utf-8");
      const keys = handlerKeys(source);
      expect(keys.length, `${file} should define handlers`).toBeGreaterThan(0);
      const appliedReturns = (source.match(/status: "applied"/g) ?? []).length;
      // Wave 8: handlers consolidated onto standardCommand have no literal
      // applied return in-file — the helper itself returns CommandResult on
      // every path (it cannot forget), which is strictly stronger than the
      // hand-written boilerplate this ratchet originally measured. Count
      // helper-backed handlers as compliant alongside literal returns.
      const helperBacked = (source.match(/standardCommand\s*[<(]/g) ?? []).length;
      const compliant = appliedReturns + helperBacked;
      // Every handler must have at least one applied return; gates add the
      // rejected returns on top. Rejections without applications are impossible.
      expect(
        compliant,
        `${file}: ${keys.length} handlers but only ${compliant} compliant returns (${appliedReturns} literal + ${helperBacked} helper-backed) — migration incomplete`
      ).toBeGreaterThanOrEqual(keys.length);
    }
  });

  it("unmigrated domain files are exactly the documented remainder", () => {
    const unmigrated = DOMAIN_FILES.filter((f) => !MIGRATED_FILES.includes(f));
    expect(unmigrated).toEqual([]);
  });

  it("lifecycle migrated handlers cover their full command surface", () => {
    const source = readFileSync(join(COMMANDS_DIR, "lifecycle.ts"), "utf-8");
    expect(handlerKeys(source).sort()).toEqual(
      [
        "LOAD_WORLD",
        "PAUSE_SIM",
        "RESUME_SIM",
        "START_WORLD",
        "TICK_DAY",
        "TICK_MULTIPLE_DAYS",
      ].sort()
    );
  });

  it("migrated files still cover their full command surface", () => {
    // meta.ts owns exactly these 11 commands — a handler dropped during
    // migration would silently remove the command from the worker surface.
    const source = readFileSync(join(COMMANDS_DIR, "meta.ts"), "utf-8");
    expect(handlerKeys(source).sort()).toEqual(
      [
        "ACCEPT_EXHIBITION",
        "ADVANCE_TUTORIAL_STEP",
        "BOOKMARK_ENTITY",
        "COMPLETE_TUTORIAL",
        "DECLINE_EXHIBITION",
        "FINISH_EXHIBITION",
        "GO_ON_HOLIDAY",
        "SET_TUTORIAL_FLAG",
        "TRIGGER_SUCCESSION",
        "UNBOOKMARK_ENTITY",
        "UPDATE_BOOKMARK_NOTE",
      ].sort()
    );
  });
});
