/**
 * skillsAgentsInventory — drift gate between CLAUDE.md's routing tables and
 * the actual skill/agent directories.
 *
 * `.claude/skills/` remains the home of domain/verification skills.
 * `.devin/skills/` is the home of workflow-specific skills. Both roots are
 * authoritative, but they are documented in separate CLAUDE.md tables:
 *
 * 1. Every skill dir has a SKILL.md whose frontmatter `name:` matches the dir.
 * 2. CLAUDE.md's `.claude` and `.devin` skill tables name exactly the dirs in
 *    their corresponding roots — no more, no less.
 * 3. Every agent .md has frontmatter `name:` matching its filename.
 * 4. CLAUDE.md's agents table names exactly the agent files.
 * 5. Backtick-quoted `skill`/agent cross-references inside agent and skill
 *    files resolve to real skills in either root.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");
const CLAUDE_DIR = join(PROJECT_ROOT, ".claude");
const CLAUDE_MD = join(CLAUDE_DIR, "CLAUDE.md");
const CLAUDE_SKILLS_DIR = join(CLAUDE_DIR, "skills");
const DEVIN_SKILLS_DIR = join(PROJECT_ROOT, ".devin", "skills");
const AGENTS_DIR = join(CLAUDE_DIR, "agents");

const claudeMd = readFileSync(CLAUDE_MD, "utf-8");

/** Backtick-quoted names in the first column of table rows within a section. */
function tableNames(section: string): string[] {
  const names: string[] = [];
  for (const line of section.split("\n")) {
    const m = line.match(/^\|\s*`([^`]+)`\s*\|/);
    if (m) names.push(m[1]);
  }
  return names.sort();
}

/** Extracts a `## <header>` section up to the next `## ` or EOF. */
function sectionOf(md: string, header: string): string {
  const start = md.indexOf(`## ${header}`);
  if (start < 0) return "";
  const rest = md.slice(start);
  const next = rest.indexOf("\n## ", 1);
  return next < 0 ? rest : rest.slice(0, next);
}

function frontmatterName(path: string): string | null {
  const src = readFileSync(path, "utf-8");
  const m = src.match(/^---\r?\n[\s\S]*?name:\s*(\S+)/);
  return m ? m[1] : null;
}

function childDirs(path: string): string[] {
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

const claudeSkillDirs = childDirs(CLAUDE_SKILLS_DIR);
const devinSkillDirs = childDirs(DEVIN_SKILLS_DIR);

const agentFiles = readdirSync(AGENTS_DIR)
  .filter((file) => file.endsWith(".md"))
  .map((file) => file.replace(/\.md$/, ""))
  .sort();

function expectSkillRootInventory(skillsDir: string, dirs: string[]): void {
  for (const dir of dirs) {
    const path = join(skillsDir, dir, "SKILL.md");
    expect(existsSync(path), `${dir}/ missing SKILL.md`).toBe(true);
    expect(frontmatterName(path), `${dir}/SKILL.md name: must equal dir name`).toBe(dir);
  }
}

function danglingSkillReferences(files: Array<{ label: string; content: string }>): string[] {
  const skillSet = new Set([...claudeSkillDirs, ...devinSkillDirs]);
  const dangling: string[] = [];
  for (const file of files) {
    for (const match of file.content.matchAll(/`([a-z][a-z0-9-]*)`\s+skill/g)) {
      if (!skillSet.has(match[1])) {
        dangling.push(`${file.label}: references unknown skill \`${match[1]}\``);
      }
    }
  }
  return dangling;
}

describe("skills inventory", () => {
  it("every .claude skill dir has a SKILL.md with matching frontmatter name", () => {
    expectSkillRootInventory(CLAUDE_SKILLS_DIR, claudeSkillDirs);
  });

  it("every .devin skill dir has a SKILL.md with matching frontmatter name", () => {
    expectSkillRootInventory(DEVIN_SKILLS_DIR, devinSkillDirs);
  });

  it("CLAUDE.md .claude skill tables name exactly the .claude skill dirs", () => {
    const skillsSection = sectionOf(claudeMd, "Skills (.claude/skills/)");
    expect(tableNames(skillsSection)).toEqual(claudeSkillDirs);
  });

  it("CLAUDE.md workflow skill table names exactly the .devin skill dirs", () => {
    const workflowSection = sectionOf(claudeMd, "Workflow skills (.devin/skills/)");
    expect(tableNames(workflowSection)).toEqual(devinSkillDirs);
  });

  it("skill cross-references inside skill files resolve across both roots", () => {
    const files = [
      ...claudeSkillDirs.map((dir) => ({
        label: `.claude/${dir}`,
        content: readFileSync(join(CLAUDE_SKILLS_DIR, dir, "SKILL.md"), "utf-8"),
      })),
      ...devinSkillDirs.map((dir) => ({
        label: `.devin/${dir}`,
        content: readFileSync(join(DEVIN_SKILLS_DIR, dir, "SKILL.md"), "utf-8"),
      })),
    ];
    const dangling = danglingSkillReferences(files);
    expect(dangling, dangling.join("\n")).toEqual([]);
  });
});

describe("agents inventory", () => {
  it("every agent file has frontmatter name matching its filename", () => {
    for (const name of agentFiles) {
      expect(
        frontmatterName(join(AGENTS_DIR, `${name}.md`)),
        `${name}.md name: must equal filename`
      ).toBe(name);
    }
  });

  it("CLAUDE.md agents table names exactly the agent files", () => {
    const agentsSection = sectionOf(claudeMd, "Agents (.claude/agents/)");
    expect(tableNames(agentsSection)).toEqual(agentFiles);
  });

  it("agent files reference only real skills in either root", () => {
    const files = agentFiles.map((name) => ({
      label: `${name}.md`,
      content: readFileSync(join(AGENTS_DIR, `${name}.md`), "utf-8"),
    }));
    const dangling = danglingSkillReferences(files);
    expect(dangling, dangling.join("\n")).toEqual([]);
  });
});
