import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../../../");
const ARCH_DIR = join(ROOT, "docs", "audit", "architecture");
const SRC = join(ROOT, "src");

const CANONICAL_DOCS = [
  "README.md",
  "wiring-inventory.md",
  "subsystem-service-map.md",
  "phase-dependency-graph.md",
  "worker-command-surface.md",
  "worldstate-field-matrix.md",
  "vertical-slice-matrix.md",
  "route-surface-matrix.md",
  "presenter-boundary-matrix.md",
  "duplicate-divergence-ledger.md",
  "architecture-decisions.md",
];

const MACHINE_DATA = [
  "module-inventory.json",
  "worker-commands.json",
  "worldstate-fields.json",
  "routes.json",
  "presenter-imports.json",
  "phase-inventory.json",
];

const RETIRED_ACTIVE_ROOT_DOCS = [
  "wiring-inventory.md",
  "subsystem-service-map.md",
  "phase-dependency-graph.md",
  "worker-command-surface.md",
];

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(ARCH_DIR, "data", name), "utf-8")) as T;
}

function commandTypes(): string[] {
  const src = readFileSync(join(SRC, "engine/worker/types.ts"), "utf-8");
  const responseTypes = new Set([
    "READY",
    "TICK_COMPLETED",
    "DIGEST_UPDATED",
    "WORLD_UPDATED",
    "ERROR",
    "PROGRESS",
    "PERF_TRACE",
  ]);
  const all = [...src.matchAll(/type:\s*"([A-Z_]+)"/g)].map((m) => m[1]);
  return [...new Set(all)].filter((t) => !responseTypes.has(t)).sort();
}

function worldStateFields(): string[] {
  const source = readFileSync(join(SRC, "engine/types/world.ts"), "utf-8");
  const start = source.indexOf("export interface WorldState {");
  if (start === -1) throw new Error("WorldState interface not found");
  const end = source.indexOf("\n}", start);
  const body = source.slice(start, end);
  const fields = new Set<string>();
  for (const line of body.split("\n")) {
    const m = /^ {2}([_a-zA-Z][_a-zA-Z0-9]*)\??:/.exec(line);
    if (m) fields.add(m[1]);
  }
  return [...fields].sort();
}

describe("architecture baseline canonical artifacts", () => {
  it("canonical markdown documents exist", () => {
    const missing = CANONICAL_DOCS.filter((doc) => !existsSync(join(ARCH_DIR, doc)));
    expect(missing, `Missing canonical architecture docs: ${missing.join(", ")}`).toEqual([]);
  });

  it("machine-readable inventories exist and parse", () => {
    const missing = MACHINE_DATA.filter((doc) => !existsSync(join(ARCH_DIR, "data", doc)));
    expect(missing, `Missing architecture data files: ${missing.join(", ")}`).toEqual([]);
    for (const doc of MACHINE_DATA) {
      expect(() => readJson(doc), `${doc} must be valid JSON`).not.toThrow();
    }
  });

  it("canonical docs carry baseline metadata", () => {
    for (const doc of CANONICAL_DOCS) {
      const content = readFileSync(join(ARCH_DIR, doc), "utf-8");
      expect(content, `${doc} missing status`).toMatch(/status:\s*(ACTIVE-BASELINE|GENERATED)/i);
      expect(content, `${doc} missing verified/generated date`).toMatch(
        /(verified|generated):\s*\d{4}-\d{2}-\d{2}/i
      );
      expect(content, `${doc} missing commit`).toMatch(/commit:\s*[0-9a-f]{7,40}/i);
      expect(content, `${doc} missing methodology`).toMatch(/methodology:/i);
    }
  });

  it("README indexes every canonical document and data file", () => {
    const readme = readFileSync(join(ARCH_DIR, "README.md"), "utf-8");
    const missing = [...CANONICAL_DOCS.slice(1), ...MACHINE_DATA.map((d) => `data/${d}`)].filter(
      (doc) => !readme.includes(doc)
    );
    expect(missing, `README does not index: ${missing.join(", ")}`).toEqual([]);
  });

  it("worker command inventory exactly matches the EngineCommand union", () => {
    const inventory = readJson<{ commands: Array<{ type: string }> }>("worker-commands.json");
    expect(inventory.commands.map((c) => c.type).sort()).toEqual(commandTypes());
  });

  it("WorldState field inventory exactly matches direct WorldState properties", () => {
    const inventory = readJson<{ fields: Array<{ name: string }> }>("worldstate-fields.json");
    expect(inventory.fields.map((f) => f.name).sort()).toEqual(worldStateFields());
  });

  it("stale active-root architecture snapshots have been retired", () => {
    const stillActive = RETIRED_ACTIVE_ROOT_DOCS.filter((doc) =>
      existsSync(join(ROOT, "docs", "audit", doc))
    );
    expect(
      stillActive,
      `Superseded architecture snapshots still active at docs/audit root: ${stillActive.join(", ")}`
    ).toEqual([]);
  });

  it("canonical and archive index docs do not reference the obsolete .windsurf audit location", () => {
    const files = [
      ...CANONICAL_DOCS.map((doc) => join(ARCH_DIR, doc)),
      join(ROOT, "docs", "audit", "archive", "README.md"),
    ].filter(existsSync);
    const offenders = files.filter((file) =>
      readFileSync(file, "utf-8").includes(".windsurf/audit")
    );
    expect(offenders, `Obsolete .windsurf/audit references: ${offenders.join(", ")}`).toEqual([]);
  });
});
