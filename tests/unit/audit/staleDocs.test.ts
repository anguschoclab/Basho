import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { findFiles } from "@tests/helpers/fsScan";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");
const DOCS_DIR = join(PROJECT_ROOT, "docs");
const CLAUDE_DIR = join(PROJECT_ROOT, ".claude");
const README = join(PROJECT_ROOT, "README.md");
const PKG_SCRIPTS = new Set(
  Object.keys(
    (
      JSON.parse(readFileSync(join(PROJECT_ROOT, "package.json"), "utf-8")) as {
        scripts?: Record<string, string>;
      }
    ).scripts ?? {}
  )
);

describe("L1.2: stale documentation audit", () => {
  it("README.md exists", () => {
    expect(existsSync(README), "README.md not found at project root").toBe(true);
  });

  it("docs/ directory exists", () => {
    expect(existsSync(DOCS_DIR), "docs/ directory not found").toBe(true);
  });

  it("no markdown files reference deleted scripts or non-existent paths", () => {
    const mdFiles = [README, ...findFiles(DOCS_DIR, { exts: [".md"] })];
    const staleRefs: string[] = [];

    for (const mdFile of mdFiles) {
      if (!existsSync(mdFile)) continue;
      const content = readFileSync(mdFile, "utf-8");
      const scriptRefs = content.match(/`bun run \S+`/g) || [];
      for (const ref of scriptRefs) {
        const scriptName = ref.replace(/`bun run /, "").replace(/`/, "");
        if (scriptName.startsWith("src/")) {
          const fullPath = join(PROJECT_ROOT, scriptName);
          if (!existsSync(fullPath)) {
            staleRefs.push(`${mdFile}: references non-existent script '${scriptName}'`);
          }
        }
      }
    }

    expect(staleRefs, `Stale documentation references:\n${staleRefs.join("\n")}`).toEqual([]);
  });

  it("audit reports in docs/audit/ have staleness annotations if methodology is superseded", () => {
    const auditDocsDir = join(DOCS_DIR, "audit");
    if (!existsSync(auditDocsDir)) return;

    const auditMdFiles = findFiles(auditDocsDir, { exts: [".md"] });
    const missing: string[] = [];

    for (const mdFile of auditMdFiles) {
      const content = readFileSync(mdFile, "utf-8");
      const mentionsRegex = /regex|grep|Grepped/i;
      const hasStalenessNotice = /STALENESS NOTICE|superseded|retained for historical/i.test(
        content
      );
      if (mentionsRegex.test(content) && !hasStalenessNotice) {
        missing.push(
          `${mdFile}: references regex/grep methodology but has no staleness annotation`
        );
      }
    }

    expect(missing, `Audit reports missing staleness annotations:\n${missing.join("\n")}`).toEqual(
      []
    );
  });

  it(".claude/ docs reference real scripts and paths", () => {
    // CLAUDE.md, agents, and skills are read cold by every agent — dead
    // `bun run` refs or stale file paths there send every session chasing
    // ghosts. Only `.claude/` markdown is scanned here.
    const claudeMdFiles = [
      join(CLAUDE_DIR, "CLAUDE.md"),
      ...findFiles(join(CLAUDE_DIR, "agents"), { exts: [".md"] }),
      ...findFiles(join(CLAUDE_DIR, "skills"), { exts: [".md"] }),
    ].filter(existsSync);

    const stale: string[] = [];

    for (const mdFile of claudeMdFiles) {
      const rel = mdFile
        .replaceAll("\\", "/")
        .replace(PROJECT_ROOT.replaceAll("\\", "/") + "/", "");
      const content = readFileSync(mdFile, "utf-8");

      // `bun run <script>` — must exist in package.json scripts
      for (const m of content.matchAll(/`bun run ([a-zA-Z0-9:_-]+)`/g)) {
        if (!PKG_SCRIPTS.has(m[1])) {
          stale.push(`${rel}: \`bun run ${m[1]}\` is not a package.json script`);
        }
      }

      // `bun scripts/<path>` — must exist on disk
      for (const m of content.matchAll(/`bun (scripts\/[^\s`]+)`/g)) {
        if (!existsSync(join(PROJECT_ROOT, m[1]))) {
          stale.push(`${rel}: references missing \`${m[1]}\``);
        }
      }

      // Inline-code repo paths — must exist (skip glob/format placeholders)
      for (const m of content.matchAll(
        /`((?:src|tests|scripts|docs|\.claude|\.devin|electron)\/[^\s`]+)`/g
      )) {
        const p = m[1];
        if (/[{*}<>$%]|\.\.\.?$/.test(p)) continue;
        const clean = p.replace(/[.,;:)\]]+$/, "");
        if (!existsSync(join(PROJECT_ROOT, clean))) {
          stale.push(`${rel}: references missing path \`${clean}\``);
        }
      }
    }

    expect(stale, `Stale .claude/ references:\n${stale.join("\n")}`).toEqual([]);
  });
});
