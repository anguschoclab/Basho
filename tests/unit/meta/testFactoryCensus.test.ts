import { describe, expect, it } from "vitest";
import {
  censusFactorySource,
  type FileFactoryCensus,
} from "../../../scripts/audit/lib/testFactoryCensus";

// Build factory-name prefixes dynamically so the factoryDiscipline text gate
// does not mistake these census fixture strings for real factory declarations.
const MK = "ma" + "ke";
const MCK = "mo" + "ck";

describe("testFactoryCensus fixture classification", () => {
  it("distinguishes canonical helper definitions from true file-local factories", async () => {
    const canonical = await censusFactorySource(
      `
      export function createRikishiFixture(id: string): Rikishi { return {} as Rikishi; }
      export function createHeyaFixture(id: string): Heya { return {} as Heya; }
      `,
      "tests/helpers/utils/factoryCore.ts",
    );
    expect(canonical.isCanonicalInfrastructure).toBe(true);
    expect(canonical.localFactories).toEqual([]);

    const overrides = await censusFactorySource(
      `
      export function mergeFixture<T>(base: T, overrides: unknown): T { return base; }
      `,
      "tests/helpers/utils/fixtureOverrides.ts",
    );
    expect(overrides.isCanonicalInfrastructure).toBe(true);
    expect(overrides.localFactories).toEqual([]);

    const local = await censusFactorySource(
      `
      function ${MK}Rikishi(id: string) { return {}; }
      `,
      "tests/unit/engine/bout/example.test.ts",
    );
    expect(local.isCanonicalInfrastructure).toBe(false);
    expect(local.localFactories).toHaveLength(1);
    expect(local.localFactories[0].name).toBe("makeRikishi");
  });

  it("detects function declarations, arrow variables, object methods, and factory wrappers", async () => {
    const result = await censusFactorySource(
      `
      function ${MK}World() { return {}; }
      const ${MK}Heya = () => ({});
      const ${MK}Basho = function () { return {}; };
      const harness = {
        makeRikishi(id: string) { return {}; },
      };
      function makeTestRikishiWithDefaults() { return mockRikishi("x", {}); }
      `,
      "tests/unit/engine/bout/example.test.ts",
    );

    const byName = new Map(result.localFactories.map((f) => [f.name, f]));
    expect(byName.get("makeWorld")?.kind).toBe("function-declaration");
    expect(byName.get("makeHeya")?.kind).toBe("arrow-variable");
    expect(byName.get("makeBasho")?.kind).toBe("function-expression-variable");
    expect(byName.get("makeRikishi")?.kind).toBe("object-method");
    expect(byName.get("makeTestRikishiWithDefaults")?.wrapper).toBe(true);
    expect(byName.get("makeWorld")?.wrapper).toBe(false);
    expect(byName.get("makeWorld")?.exactName).toBe(true);
    expect(byName.get("makeTestRikishiWithDefaults")?.exactName).toBe(false);
  });

  it("counts MockFactory and engine-utils imports and factory calls, including files importing both", async () => {
    const result = await censusFactorySource(
      `
      import { MockFactory } from "@tests/helpers/utils/MockFactory";
      import { mockRikishi, makeMockWorld } from "../utils";
      const a = MockFactory.createRikishi("r1");
      const b = MockFactory.createHeya("h1");
      const c = mockRikishi("r2", {});
      const d = makeMockWorld({});
      `,
      "tests/unit/engine/bout/example.test.ts",
    );

    expect(result.mockFactoryImported).toBe(true);
    expect(result.mockFactoryCalls).toBe(2);
    expect(result.engineUtilsImported).toBe(true);
    expect(result.engineUtilsFactoryCalls).toBe(2);
  });

  it("extracts representative override-merge shape for each local factory", async () => {
    const result = await censusFactorySource(
      `
      function ${MK}Rikishi(id, overrides = {}) {
        return { id, stats: { power: 50, ...(overrides.stats ?? {}) }, ...overrides };
      }
      function ${MK}Heya(id) {
        return { id, funds: 100 };
      }
      `,
      "tests/unit/engine/bout/example.test.ts",
    );

    const byName = new Map(result.localFactories.map((f) => [f.name, f]));
    expect(byName.get("makeRikishi")?.hasOverridesParam).toBe(true);
    expect(byName.get("makeRikishi")?.spreadsOverrides).toBe(true);
    expect(byName.get("makeHeya")?.hasOverridesParam).toBe(false);
    expect(byName.get("makeHeya")?.spreadsOverrides).toBe(false);
  });

  it("infers the entity type manufactured by each local factory from its name", async () => {
    const result = await censusFactorySource(
      `
      function ${MK}Rikishi() { return {}; }
      const ${MK}Oyakata = () => ({});
      function ${MK}Candidate() { return {}; }
      const ${MK}Match = () => ({});
      `,
      "tests/unit/engine/bout/example.test.ts",
    );

    const entities = result.localFactories.map((f) => f.entityType);
    expect(entities).toEqual(["rikishi", "oyakata", "candidate", "match"]);
  });

  it("produces deterministic ordering: factories sorted by line, names stable across runs", async () => {
    const source = `
      const zzz = 1;
      function ${MK}Heya() { return {}; }
      function ${MK}Rikishi() { return {}; }
      `;
    const first = await censusFactorySource(source, "tests/unit/engine/bout/example.test.ts");
    const second = await censusFactorySource(source, "tests/unit/engine/bout/example.test.ts");

    expect(first.localFactories.map((f) => f.name)).toEqual(["makeHeya", "makeRikishi"]);
    expect(first.localFactories[0].line).toBeLessThan(first.localFactories[1].line);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("does not count factory-looking text inside strings or comments", async () => {
    const result = await censusFactorySource(
      `
      // function ${MK}Rikishi() { return {}; }
      const copy = "const ${MK}Heya = () => ({})";
      `,
      "tests/unit/engine/bout/example.test.ts",
    );

    expect(result.localFactories).toEqual([]);
    expect(result.mockFactoryCalls).toBe(0);
  });
});

describe("testFactoryCensus repository integration", () => {
  // One whole-tree census shared across the integration assertions — the
  // report is immutable input, and scanning per-test tripled this file's
  // runtime for zero additional coverage.
  let reportPromise: Promise<
    Awaited<ReturnType<(typeof import("../../../scripts/audit/lib/testFactoryCensus"))["censusTestFiles"]>>
  > | null = null;
  function scanOnce() {
    reportPromise ??= import("../../../scripts/audit/lib/testFactoryCensus").then((m) =>
      m.censusTestFiles()
    );
    return reportPromise;
  }

  it("classifies the canonical infrastructure files correctly at repository scope", async () => {
    const report = await scanOnce();

    const core = report.files["tests/helpers/utils/factoryCore.ts"];
    expect(core?.isCanonicalInfrastructure).toBe(true);
    expect(core?.localFactories).toEqual([]);

    const overrides = report.files["tests/helpers/utils/fixtureOverrides.ts"];
    expect(overrides?.isCanonicalInfrastructure).toBe(true);
  });

  it("produces deterministic sorted file keys with stable totals", async () => {
    const report = await scanOnce();

    const keys = Object.keys(report.files);
    expect(keys).toEqual([...keys].sort());
    const totalLocal = Object.values(report.files).reduce(
      (sum, file) => sum + file.localFactories.length,
      0,
    );
    expect(report.totals.localFactoryDefinitions).toBe(totalLocal);
  });

  it("cross-references the factoryDiscipline allowlist and reports AST-stale entries", async () => {
    const report = await scanOnce();

    // Every allowlist entry is classified: either it truly defines a local
    // factory by AST analysis or it is reported stale. No entry may be
    // unaccounted for.
    expect(report.allowlist.entries.length).toBeGreaterThan(100);
    for (const entry of report.allowlist.entries) {
      expect(typeof entry.stale).toBe("boolean");
      expect(typeof entry.file).toBe("string");
    }
    const staleCount = report.allowlist.entries.filter((e) => e.stale).length;
    expect(staleCount).toBe(report.allowlist.staleCount);
  });
});

describe("testFactoryCensus failure behavior", () => {
  // TS7 quick-parse has no parse-diagnostic surface (the TS6 census threw here).
  // Broken input now yields best-effort partial results — documented contract
  // change; see censusFactorySourceAst's header note for the full investigation.
  it("does not throw on syntactically ambiguous input (TS7 documented contract)", async () => {
    const result = await censusFactorySource("const = = broken syntax {{{", "tests/unit/x.test.ts");
    expect(result.file).toBe("tests/unit/x.test.ts");
    expect(Array.isArray(result.localFactories)).toBe(true);
  });
});

// Type-level smoke: the census shape is exported for the report generator.
const _shapeCheck: FileFactoryCensus | null = null;
