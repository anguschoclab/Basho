import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../../../");
const PLAYBOOKS_DIR = join(ROOT, ".devin", "playbooks");
const SKILLS_DIR = join(ROOT, ".devin", "skills");
const GUIDE_PATH = join(ROOT, "docs", "devin-workflow.md");

const REQUIRED_PLAYBOOKS = [
  "plan-hardening.md",
  "question-only.md",
  "docs-only-audit.md",
  "bug-fix.md",
  "feature-implementation.md",
  "measurement-calibration.md",
  "external-artifact-triage.md",
  "sweep-codemod.md",
  "plan-closeout.md",
] as const;

const REQUIRED_SECTIONS = [
  "## When to use",
  "## Copy-paste prompt",
  "## Agent execution checklist",
  "## Closure requirements",
] as const;

const REQUIRED_PROMPT_LABELS = [
  "TASK:",
  "PROJECT CONTEXT:",
  "IN SCOPE:",
  "OUT OF SCOPE / NON-GOALS:",
  "REQUIRED FIRST EVIDENCE:",
  "EXECUTION RULES:",
  "VERIFICATION CONTRACT:",
  "CLOSEOUT FORMAT:",
] as const;

const REQUIRED_SKILLS = ["session-contract", "shared-tree-lanes", "plan-lifecycle"] as const;

function readRepoFile(path: string): string {
  return readFileSync(path, "utf-8");
}

function positionsInOrder(content: string, tokens: readonly string[]): boolean {
  const positions = tokens.map((token) => content.indexOf(token));
  return positions.every((position) => position >= 0) &&
    positions.every((position, index) => index === 0 || position > positions[index - 1]);
}

describe("Devin workflow playbooks", () => {
  it("all required playbook files exist", () => {
    const missing = REQUIRED_PLAYBOOKS.filter((file) => !existsSync(join(PLAYBOOKS_DIR, file)));
    expect(missing).toEqual([]);
    expect(existsSync(join(PLAYBOOKS_DIR, "README.md"))).toBe(true);
  });

  it("every non-README playbook contains the exact required H2 sections in order", () => {
    const failures: string[] = [];
    for (const file of REQUIRED_PLAYBOOKS) {
      const path = join(PLAYBOOKS_DIR, file);
      if (!existsSync(path)) continue;
      const content = readRepoFile(path);
      if (!positionsInOrder(content, REQUIRED_SECTIONS)) failures.push(file);
    }
    expect(failures).toEqual([]);
  });

  it("every non-README playbook has exactly one text prompt block with required labels in order", () => {
    const failures: string[] = [];
    for (const file of REQUIRED_PLAYBOOKS) {
      const path = join(PLAYBOOKS_DIR, file);
      if (!existsSync(path)) continue;
      const content = readRepoFile(path);
      const blocks = [...content.matchAll(/```text\r?\n([\s\S]*?)```/g)];
      if (blocks.length !== 1) {
        failures.push(`${file}: expected one text prompt block, found ${blocks.length}`);
        continue;
      }
      const prompt = blocks[0][1];
      if (!positionsInOrder(prompt, REQUIRED_PROMPT_LABELS)) {
        failures.push(`${file}: prompt labels missing or out of order`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("README lists every playbook filename exactly once", () => {
    const path = join(PLAYBOOKS_DIR, "README.md");
    expect(existsSync(path)).toBe(true);
    if (!existsSync(path)) return;
    const content = readRepoFile(path);
    const failures = REQUIRED_PLAYBOOKS.filter((file) => content.split(file).length - 1 !== 1);
    expect(failures).toEqual([]);
  });
});

describe("Devin workflow skills", () => {
  it("all three workflow skill directories exist with matching frontmatter names", () => {
    const missing: string[] = [];
    for (const skill of REQUIRED_SKILLS) {
      const path = join(SKILLS_DIR, skill, "SKILL.md");
      if (!existsSync(path)) {
        missing.push(`${skill}: missing SKILL.md`);
        continue;
      }
      const content = readRepoFile(path);
      if (!content.startsWith("---\n") || !content.includes(`name: ${skill}\n`)) {
        missing.push(`${skill}: frontmatter name mismatch`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("there are exactly the three initial workflow skill directories", () => {
    expect(existsSync(SKILLS_DIR)).toBe(true);
    if (!existsSync(SKILLS_DIR)) return;
    const dirs = readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(dirs).toEqual([...REQUIRED_SKILLS].sort());
  });
});

describe("Devin workflow guide", () => {
  it("mentions all five workflow package commands", () => {
    expect(existsSync(GUIDE_PATH)).toBe(true);
    if (!existsSync(GUIDE_PATH)) return;
    const content = readRepoFile(GUIDE_PATH);
    for (const command of [
      "devin:doctor",
      "devin:preflight",
      "devin:workflow",
      "plans:audit",
      "plans:closeout",
    ]) {
      expect(content).toContain(command);
    }
  });
});
