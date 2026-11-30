/**
 * skillsAgentsInventory — drift gate between CLAUDE.md's routing tables and
 * the actual `.claude/skills/` + `.claude/agents/` directories.
 *
 * The routing table is the entrypoint contract: if a skill or agent is
 * added/removed/renamed without updating CLAUDE.md, agents burn cycles
 * deciding or follow dead pointers. This test fails on any divergence:
 *
 * 1. Every skill dir has a SKILL.md whose frontmatter `name:` matches the dir.
 * 2. CLAUDE.md's three skill tables name exactly the skill dirs — no more,
 *    no less.
 * 3. Every agent .md has frontmatter `name:` matching its filename.
 * 4. CLAUDE.md's agents table names exactly the agent files.
 * 5. Backtick-quoted `skill`/agent cross-references inside agent and skill
 *    files resolve to real skills (e.g. "the `sim` skill").
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");
const CLAUDE_DIR = join(PROJECT_ROOT, ".claude");
const CLAUDE_MD = join(CLAUDE_DIR, "CLAUDE.md");
const SKILLS_DIR = join(CLAUDE_DIR, "skills");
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

const skillDirs = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const agentFiles = readdirSync(AGENTS_DIR)
  .filter((f) => f.endsWith(".md"))
  .map((f) => f.replace(/\.md$/, ""))
  .sort();

describe("skills inventory", () => {
  it("every skill dir has a SKILL.md with matching frontmatter name", () => {
    for (const dir of skillDirs) {
      const path = join(SKILLS_DIR, dir, "SKILL.md");
      expect(existsSync(path), `${dir}/ missing SKILL.md`).toBe(true);
      expect(frontmatterName(path), `${dir}/SKILL.md name: must equal dir name`).toBe(dir);
    }
  });

  it("CLAUDE.md skill tables name exactly the skill dirs", () => {
    const skillsSection = sectionOf(claudeMd, "Skills (.claude/skills/)");
    expect(tableNames(skillsSection)).toEqual(skillDirs);
  });

  it("skill cross-references inside skill files resolve", () => {
    const skillSet = new Set(skillDirs);
    const dangling: string[] = [];
    for (const dir of skillDirs) {
      const path = join(SKILLS_DIR, dir, "SKILL.md");
      const src = readFileSync(path, "utf-8");
      // `name` immediately followed by " skill" / "(see `name`)" style refs
      for (const m of src.matchAll(/`([a-z][a-z0-9-]*)`\s+skill/g)) {
        if (!skillSet.has(m[1])) {
          dangling.push(`${dir}: references unknown skill \`${m[1]}\``);
        }
      }
      // "the `x` skill catalogs them" covered above; also catch "`x` skill)" variants already handled by the regex
    }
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

  it("agent files reference only real skills", () => {
    const skillSet = new Set(skillDirs);
    const dangling: string[] = [];
    for (const name of agentFiles) {
      const src = readFileSync(join(AGENTS_DIR, `${name}.md`), "utf-8");
      for (const m of src.matchAll(/`([a-z][a-z0-9-]*)`\s+skill/g)) {
        if (!skillSet.has(m[1])) {
          dangling.push(`${name}.md: references unknown skill \`${m[1]}\``);
        }
      }
    }
    expect(dangling, dangling.join("\n")).toEqual([]);
  });
});
