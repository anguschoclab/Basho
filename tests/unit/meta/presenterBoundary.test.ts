/**
 * presenterBoundary.test.ts — Wave 7 boundary contract gate.
 *
 * The UI↔engine boundary contract (ADR-007 candidate):
 *
 *   1. UI layers (pages/, components/, hooks/) must NEVER import engine
 *      VALUES directly. All runtime engine interaction flows through the
 *      presenter layer's intentional modules. Type-only imports are legal —
 *      they are erased at compile time and create no runtime coupling
 *      (item-3 decision: raw entity types are acceptable read-only contracts).
 *
 *   2. The presenter layer exposes intentional API modules — types,
 *      selectors, projections, actions, format — not broad pass-through
 *      barrels of engine internals.
 *
 * Written RED against 18 measured violations (11 component/page files,
 * 7 hooks). Each restructuring slice shrinks the violation set to zero;
 * the test then ratchets — violations must never regress.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { findFiles, SRC } from "@tests/helpers/fsScan";

const UI_DIRS = ["src/pages", "src/components", "src/hooks"];

// Matches `import … from "@/engine/…"` statements including multi-line bodies.
const IMPORT_RE = /import\s+(type\s+)?(?:\{([^}]*)\}|(\w+))\s+from\s+"@\/(engine\/[^"]+)"/gs;

interface Violation {
  file: string;
  names: string;
  module: string;
}

function scanEngineValueImports(): Violation[] {
  const violations: Violation[] = [];
  for (const dir of UI_DIRS) {
    for (const file of findFiles(join(SRC, "..", dir))) {
      const src = readFileSync(file, "utf-8");
      for (const m of src.matchAll(IMPORT_RE)) {
        const [, isType, names, defaultName, mod] = m;
        if (isType) continue;
        const imported = (names ?? "")
          .split(",")
          .map((n) => n.trim())
          .filter((n) => n.length > 0 && !n.startsWith("type "));
        if (defaultName || imported.length > 0) {
          violations.push({
            file: file.replace(/^.*?(src[\\/])/u, "$1"),
            names: defaultName ?? imported.join(", "),
            module: mod,
          });
        }
      }
    }
  }
  return violations;
}

describe("Wave 7 — UI/engine boundary contract", () => {
  it("UI layers import zero engine VALUES (runtime coupling ratchet)", () => {
    const violations = scanEngineValueImports();
    const report = violations
      .map((v) => `  ${v.file}: ${v.names} ← ${v.module}`)
      .join("\n");
    expect(
      violations,
      `${violations.length} direct engine value-imports in UI layers — route through presenters:\n${report}`
    ).toEqual([]);
  });

  it("presenter layer exposes the intentional API modules", () => {
    const required = [
      "src/presenters/types.ts",
      "src/presenters/selectors.ts",
      "src/presenters/actions.ts",
      "src/presenters/format.ts",
    ];
    const missing = required.filter((f) => !existsSync(join(SRC, "..", f)));
    expect(missing, `missing intentional presenter modules: ${missing.join(", ")}`).toEqual([]);
    expect(
      existsSync(join(SRC, "..", "src/presenters/projections")),
      "projections/ directory must exist"
    ).toBe(true);
  });

  it("no pass-through barrel re-exporting engine modules wholesale exists", () => {
    // engineAccess.ts was the canonical anti-pattern: a barrel whose only
    // content is `export { X } from "@/engine/…"` lines, giving UI unmediated
    // access to engine machinery. Intentional modules may re-export narrow
    // sanctioned subsets, but a file that is ONLY barrel lines is forbidden.
    const candidates = ["src/presenters/engineAccess.ts", "src/presenters/worldAccess.ts"];
    const surviving = candidates.filter((f) => existsSync(join(SRC, "..", f)));
    expect(
      surviving,
      `pass-through barrels must be dissolved into intentional modules: ${surviving.join(", ")}`
    ).toEqual([]);
  });
});
