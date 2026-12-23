/**
 * Lint config shape and drift guard (zero-TS6 migration). Authored RED before
 * .oxlintrc.json exists; must go green in Phase 2 and stay green.
 *
 * Guards two failure modes:
 *  1. The silent-plugins failure (V7): react/typescript rules produce ZERO
 *     findings when the plugin is not declared — a config that looks green
 *     while linting nothing. Shape assertions here are the fast layer; the
 *     slow positive-control test is the end-to-end layer.
 *  2. Engine-dir drift: the UI import boundary uses an explicit deny list
 *     (negation-free because of the upstream negation-bleed bug). A NEW
 *     engine subdirectory added without updating the list silently escapes
 *     the architectural boundary. This test makes that impossible.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const CONFIG_PATH = join(ROOT, ".oxlintrc.json");

interface OxlintOverride {
  files?: string[];
  plugins?: string[];
  rules?: Record<string, unknown>;
}

interface OxlintConfig {
  plugins?: string[];
  rules?: Record<string, unknown>;
  ignorePatterns?: string[];
  overrides?: OxlintOverride[];
}

function loadConfig(): OxlintConfig {
  return JSON.parse(readFileSync(CONFIG_PATH, "utf-8")) as OxlintConfig;
}

function ruleSeverity(entry: unknown): string | null {
  if (typeof entry === "string") return entry;
  if (Array.isArray(entry) && typeof entry[0] === "string") return entry[0];
  return null;
}

function findUiOverride(config: OxlintConfig): OxlintOverride | undefined {
  return config.overrides?.find(
    (ov) =>
      ov.files?.some((f) => f.includes("src/components")) &&
      ov.rules &&
      "no-restricted-imports" in (ov.rules ?? {})
  );
}

function denyListGroups(config: OxlintConfig): string[] {
  const ui = findUiOverride(config);
  const rule = ui?.rules?.["no-restricted-imports"];
  if (!Array.isArray(rule) || typeof rule[1] !== "object" || rule[1] === null) return [];
  const patterns = (rule[1] as { patterns?: { group?: string[] }[] }).patterns ?? [];
  return patterns.flatMap((p) => p.group ?? []);
}

describe("oxlint config shape", () => {
  it(".oxlintrc.json exists at repo root", () => {
    expect(existsSync(CONFIG_PATH)).toBe(true);
  });

  it("declares typescript and react plugins (silent-noop guard)", () => {
    const config = loadConfig();
    const declared = new Set([...(config.plugins ?? [])]);
    for (const ov of config.overrides ?? []) {
      for (const p of ov.plugins ?? []) declared.add(p);
    }
    expect(declared.has("typescript")).toBe(true);
    expect(declared.has("react")).toBe(true);
  });

  it("no-restricted-imports config contains no negated patterns (upstream bleed bug)", () => {
    const config = loadConfig();
    for (const group of denyListGroups(config)) {
      expect(group.startsWith("!")).toBe(false);
    }
  });

  it("every engine subdirectory except types is covered by the UI deny list", () => {
    const engineDir = join(ROOT, "src", "engine");
    const subdirs = readdirSync(engineDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .filter((name) => name !== "types");
    const groups = denyListGroups(loadConfig());
    for (const dir of subdirs) {
      const covered =
        groups.includes(`@/engine/${dir}`) ||
        groups.includes(`@/engine/${dir}/**/*`) ||
        groups.includes(`@/engine/${dir}/**`);
      expect(covered, `engine subdirectory '${dir}' missing from deny list`).toBe(true);
    }
  });

  it("typescript/no-explicit-any is error in the base layer and not weakened in test overrides", () => {
    const config = loadConfig();
    const baseRule =
      config.rules?.["typescript/no-explicit-any"] ?? config.rules?.["no-explicit-any"];
    // base rules may live inside the ts/tsx override rather than top level
    const tsOverride = config.overrides?.find((ov) =>
      ov.files?.some((f) => f.includes("**/*.{ts,tsx}"))
    );
    const effective = baseRule ?? tsOverride?.rules?.["typescript/no-explicit-any"] ?? tsOverride?.rules?.["no-explicit-any"];
    expect(ruleSeverity(effective)).toBe("error");

    const testOverride = config.overrides?.find(
      (ov) =>
        ov.files?.some((f) => f.includes(".test.")) &&
        (("typescript/no-explicit-any" in (ov.rules ?? {})) || ("no-explicit-any" in (ov.rules ?? {})))
    );
    expect(testOverride).toBeUndefined();
  });

  it("ignore list ports the eslint exclusions", () => {
    const config = loadConfig();
    const ignores = config.ignorePatterns ?? [];
    for (const required of ["dist", "node_modules", ".stryker-tmp", "src/**/__audit_test__/**"]) {
      expect(ignores).toContain(required);
    }
  });
});
