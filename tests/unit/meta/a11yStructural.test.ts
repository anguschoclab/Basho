/**
 * a11yStructural.test.ts — Wave 7 Slice F ratchet.
 *
 * The measured a11y baseline (2026-12-07): keyboard activation is universal
 * (all 24 role="button" files carry handlers + tabIndex), aria-labels live
 * correctly in shared components (118 usages), the shell has a skip link and
 * a `<main id="main-content">` landmark. The structural invariants this
 * ratchet pins so the baseline cannot regress:
 *
 *   1. AppLayout keeps its skip-to-main-content link (WCAG 2.4.1).
 *   2. MainContentPane keeps the `<main id="main-content">` landmark.
 *   3. AppSidebar keeps a navigation landmark with an accessible name.
 *   4. Every `role="button"` element carries tabIndex + a keyboard
 *      activation path (onKeyDown / activationKeyHandler) — non-button
 *      clickables must stay keyboard-operable (WCAG 2.1.1).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { findFiles, SRC, normalizePathSlashes } from "@tests/helpers/fsScan";

function readSrc(rel: string): string {
  return readFileSync(join(SRC, rel), "utf8");
}

describe("a11y structural invariants", () => {
  it("AppLayout keeps the skip-to-main-content link", () => {
    const src = readSrc("components/layout/AppLayout.tsx");
    expect(src).toContain('href="#main-content"');
    expect(src).toContain("Skip to main content");
  });

  it("MainContentPane renders a <main> landmark with id=main-content", () => {
    const src = readSrc("components/layout/MainContentPane.tsx");
    expect(src).toMatch(/<main[\s\S]*?id="main-content"/);
  });

  it("AppSidebar carries a named navigation landmark", () => {
    const src = readSrc("components/layout/AppSidebar.tsx");
    // either a native <nav> or role="navigation", with an accessible name
    const hasLandmark = /<nav[\s>]/.test(src) || /role="navigation"/.test(src);
    const hasName = /aria-label(ledby)?=/.test(src);
    expect(hasLandmark && hasName).toBe(true);
  });

  it("every role=\"button\" usage stays keyboard-operable", () => {
    const violations: string[] = [];
    for (const file of [
      ...findFiles(join(SRC, "components"), { exclude: /\.(test|spec)\./ }),
      ...findFiles(join(SRC, "pages"), { exclude: /\.(test|spec)\./ }),
    ]) {
      const src = readFileSync(file, "utf8");
      if (!src.includes('role="button"')) continue;
      const hasTabIndex = /tabIndex/.test(src);
      const hasKeyboard = /onKeyDown|activationKeyHandler/.test(src);
      if (!hasTabIndex || !hasKeyboard) {
        violations.push(
          `${normalizePathSlashes(file)}: role="button" without ${!hasTabIndex ? "tabIndex" : "keyboard handler"}`
        );
      }
    }
    expect(violations).toEqual([]);
  });
});
