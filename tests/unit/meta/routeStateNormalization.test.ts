/**
 * routeStateNormalization.test.ts — Wave 7 Slice E ratchet.
 *
 * Every page must render honest feedback when world state is unavailable —
 * the canonical patterns are `<LoadingPanel>` (world still loading from the
 * worker) or `<EmptyState>` (domain data legitimately absent). The two
 * anti-patterns this ratchet forbids at page level:
 *
 *   1. `return null` on a world guard — a blank screen with zero feedback.
 *   2. Plain-text fallback divs ("No world loaded", "No game loaded") —
 *      unstyled one-offs diverging from the house pattern.
 *
 * useMemo-internal early returns (`if (!world) return []`) are legitimate
 * and not scanned — only top-level guard position is checked: a bare
 * `return null` within 8 lines following an `if (!world` line that starts
 * at page-body indentation (two spaces).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { findFiles, SRC, normalizePathSlashes } from "@tests/helpers/fsScan";

const PAGES_DIR = join(SRC, "pages");

function scanBareNullGuards(): string[] {
  const hits: string[] = [];
  for (const file of findFiles(PAGES_DIR, { exclude: /\.(test|spec)\./ })) {
    const src = readFileSync(file, "utf8");
    const lines = src.split("\n");
    lines.forEach((line, i) => {
      // page-level world guards only: two-space indent, not inside useMemo
      if (/^ {2}if \(!world/.test(line)) {
        const window = lines.slice(i, i + 8).join("\n");
        if (/^\s*return null;?\s*$/m.test(window.split("if")[0] ?? "") || / {2}if \(!world[^\n]*return null;/.test(line)) {
          hits.push(`${normalizePathSlashes(file)}:${i + 1} bare-null world guard`);
        } else if (/^ {2}if \(!world[^)]*\)[^{]*return null;/.test(line)) {
          hits.push(`${normalizePathSlashes(file)}:${i + 1} bare-null world guard`);
        }
      }
      // same-line form: if (!world) return null;
      if (/^ {2}if \(!world[^)]*\)\s*return null;/.test(line)) {
        hits.push(`${normalizePathSlashes(file)}:${i + 1} bare-null world guard`);
      }
    });
  }
  return [...new Set(hits)];
}

function scanPlaintextFallbacks(): string[] {
  const hits: string[] = [];
  for (const file of findFiles(PAGES_DIR, { exclude: /\.(test|spec)\./ })) {
    const src = readFileSync(file, "utf8");
    const lines = src.split("\n");
    lines.forEach((line, i) => {
      // Bare element-text fallbacks only — EmptyState title/description props are
      // the sanctioned pattern and use the same phrases legitimately.
      if (/No world loaded|No game loaded/.test(line) && !/(title|description)\s*=/.test(line) && !/<\w+State/.test(line)) {
        hits.push(`${normalizePathSlashes(file)}:${i + 1} plain-text no-world fallback`);
      }
    });
  }
  return hits;
}

describe("route-state normalization", () => {
  it("no page renders a bare-null screen on missing world", () => {
    expect(scanBareNullGuards()).toEqual([]);
  });

  it("no page uses plain-text no-world fallbacks (use LoadingPanel/EmptyState)", () => {
    expect(scanPlaintextFallbacks()).toEqual([]);
  });
});
