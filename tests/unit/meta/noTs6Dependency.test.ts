/**
 * No-TS6 invariant (zero-TS6 migration).
 *
 * Final form (Phase 5): the repo carries no TypeScript 6 anywhere — not as a
 * direct dependency, not through typescript-eslint/ts-morph/stryker-checker,
 * and no first-party file imports the classic `typescript` compiler API or
 * ts-morph.
 *
 * Transitional mechanics:
 * - the two end-state assertions are `it.fails` — they pass while the migration
 *   is incomplete and START FAILING the moment the end state is reached,
 *   forcing the `.fails` modifier to be removed in the same commit that
 *   finishes the migration. Self-tightening, no silent staleness.
 * - the ratchet assertions are live now: importer counts may only shrink.
 *
 * Ratchet baselines captured pre-migration:
 *   TS_IMPORTERS:      8 files importing `from "typescript"`
 *   TSMORPH_IMPORTERS: 2 files importing ts-morph
 *   FORBIDDEN_DEPS:    11 eslint/ts-morph/stryker-checker ecosystem packages
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findFiles, REPO_ROOT } from "@tests/helpers/fsScan";

const ROOT = join(import.meta.dirname, "..", "..", "..");

const FORBIDDEN_DEV_DEPS = [
  "typescript-eslint",
  "@typescript-eslint/eslint-plugin",
  "@typescript-eslint/parser",
  "eslint",
  "@eslint/js",
  "eslint-plugin-react-hooks",
  "eslint-plugin-react-refresh",
  "eslint-plugin-react-compiler",
  "ts-morph",
  "@stryker-mutator/typescript-checker",
  "globals",
];
const FORBIDDEN_DEPS_BASELINE = 11;
const TS_IMPORTERS_BASELINE = 8;
const TSMORPH_IMPORTERS_BASELINE = 2;

function packageJson(): { devDependencies?: Record<string, string>; dependencies?: Record<string, string> } {
  return JSON.parse(readFileSync(join(ROOT, "package.json"), "utf-8"));
}

function forbiddenDepsPresent(): string[] {
  const pkg = packageJson();
  return FORBIDDEN_DEV_DEPS.filter((dep) => pkg.devDependencies?.[dep]);
}

function countImporters(specifier: string): number {
  // In-process scan — the unit-suite speed guard forbids subprocesses here.
  const pattern = new RegExp(`from\\s+["']${specifier.replace(/-/g, "\\-")}["']`);
  let count = 0;
  for (const root of ["scripts", "tests", "src", "electron"]) {
    for (const file of findFiles(join(REPO_ROOT, root))) {
      if (file.endsWith("noTs6Dependency.test.ts")) continue; // self-match guard
      if (pattern.test(readFileSync(file, "utf-8"))) count++;
    }
  }
  return count;
}

describe("no-TS6 dependency invariant", () => {
  it('END STATE (reached in the canonical TS7 switch): the direct "typescript" dependency, if present, is v7 or later', () => {
    const pkg = packageJson();
    const spec = pkg.devDependencies?.typescript ?? pkg.dependencies?.typescript;
    if (!spec) return;
    const major = spec.match(/(\d+)\./)?.[1];
    expect(
      major && Number(major) >= 7,
      `typescript spec '${spec}' is below v7 — the TS6 sidecar is forbidden`
    ).toBeTruthy();
  });

  it("END STATE (reached in the oxlint cutover): zero forbidden TS6-ecosystem dev dependencies", () => {
    const present = forbiddenDepsPresent();
    expect(present).toEqual([]);
  });

  it("ratchet: forbidden dependency count does not increase", () => {
    expect(forbiddenDepsPresent().length).toBeLessThanOrEqual(FORBIDDEN_DEPS_BASELINE);
  });

  it('ratchet: files importing the classic "typescript" API do not increase', () => {
    expect(countImporters("typescript")).toBeLessThanOrEqual(TS_IMPORTERS_BASELINE);
  });

  it('ratchet: files importing "ts-morph" do not increase', () => {
    expect(countImporters("ts-morph")).toBeLessThanOrEqual(TSMORPH_IMPORTERS_BASELINE);
  });

  it("stryker.config.mjs does not reference forbidden TS6-ecosystem packages", () => {
    // The package.json scan above does not cover the mutation-toolchain
    // config surface: @stryker-mutator/typescript-checker was removed from
    // devDependencies in the zero-TS6 migration, but a stale plugins-array
    // reference survived in stryker.config.mjs (inert only because
    // checkers: [] never activates it). Pin the absence so the dead
    // reference cannot be reintroduced.
    const config = readFileSync(join(ROOT, "stryker.config.mjs"), "utf-8");
    const referenced = FORBIDDEN_DEV_DEPS.filter((dep) => config.includes(dep));
    expect(referenced).toEqual([]);
  });
});
