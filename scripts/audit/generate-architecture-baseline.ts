/**
 * generate-architecture-baseline.ts
 * =================================
 * Regenerates the canonical architecture baseline in docs/audit/architecture/.
 * The markdown files are human entry points; exhaustive rows live in data/*.json.
 */
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..", "..");
const SRC = join(ROOT, "src");
const OUT = join(ROOT, "docs", "audit", "architecture");
const DATA = join(OUT, "data");
const DATE = new Date().toISOString().slice(0, 10);
const COMMIT = execSync("git rev-parse --short HEAD", { cwd: ROOT, encoding: "utf-8" }).trim();
const REFRESH = "bun scripts/audit/generate-architecture-baseline.ts";

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if ([".ts", ".tsx"].includes(extname(entry))) out.push(path);
  }
  return out;
}

const srcFiles = walk(SRC).sort();
const allText = new Map(srcFiles.map((f) => [f, readFileSync(f, "utf-8")]));

function sourceText(file: string): string {
  const text = allText.get(file);
  if (text === undefined) throw new Error(`source text not indexed: ${file}`);
  return text;
}

const rel = (f: string) => relative(ROOT, f).replaceAll("\\", "/");
const lineCount = (s: string) => (s.length ? s.split("\n").length - (s.endsWith("\n") ? 1 : 0) : 0);

function categoryOf(path: string): string {
  const r = rel(path);
  if (r.startsWith("src/engine/")) return "ENGINE";
  if (r.startsWith("src/presenters/")) return "PRESENTER";
  if (r.startsWith("src/pages/")) return "PAGE";
  if (r.startsWith("src/components/")) return "UI";
  if (r.startsWith("src/state/")) return "STATE";
  if (r.startsWith("src/app/")) return "APP";
  if (r.startsWith("src/lib/")) return "LIB";
  return "OTHER";
}

function domainOf(path: string): string {
  const parts = rel(path).split("/");
  return parts[2] ?? parts[1] ?? "root";
}

const moduleInventory = srcFiles.map((file) => {
  const text = sourceText(file);
  return {
    path: rel(file),
    category: categoryOf(file),
    domain: domainOf(file),
    lines: lineCount(text),
    importCount: (text.match(/^import\s/gm) ?? []).length,
    exportCount: (text.match(/^export\s/gm) ?? []).length,
  };
});

const RESPONSE_TYPES = new Set([
  "READY",
  "TICK_COMPLETED",
  "DIGEST_UPDATED",
  "WORLD_UPDATED",
  "ERROR",
  "PROGRESS",
  "PERF_TRACE",
]);
const workerTypes = readFileSync(join(SRC, "engine/worker/types.ts"), "utf-8");
const commandTypes = [
  ...new Set([...workerTypes.matchAll(/type:\s*"([A-Z_]+)"/g)].map((m) => m[1])),
]
  .filter((t) => !RESPONSE_TYPES.has(t))
  .sort();

function filesContaining(needle: string, filter: (path: string) => boolean = () => true): string[] {
  return srcFiles
    .filter((f) => filter(rel(f)) && sourceText(f).includes(needle))
    .map(rel)
    .sort();
}

function dispatchWindows(text: string): string[] {
  const windows: string[] = [];
  for (const match of text.matchAll(/(?:sendCommand|postMessage)\s*\(/g)) {
    windows.push(text.slice(match.index, (match.index ?? 0) + 1200));
  }
  return windows;
}

const dispatchWindowsByFile = new Map(
  srcFiles.map((file) => [rel(file), dispatchWindows(sourceText(file))])
);

const commands = commandTypes.map((type) => {
  const literal = `"${type}"`;
  const references = filesContaining(literal);
  const handlerFiles = references.filter((f) => f.startsWith("src/engine/worker/"));
  const dispatchFiles = references.filter(
    (f) =>
      !f.startsWith("src/engine/worker/") &&
      (sourceText(join(ROOT, f)).includes("sendCommand(") ||
        sourceText(join(ROOT, f)).includes("postMessage("))
  );
  const exactDispatchFiles = [...dispatchWindowsByFile.entries()]
    .filter(
      ([file, windows]) =>
        !file.startsWith("src/engine/worker/") && windows.some((w) => w.includes(literal))
    )
    .map(([file]) => file)
    .sort();
  const npcFiles = references.filter((f) => f.startsWith("src/engine/npc/"));
  const presenterFiles = references.filter((f) => f.startsWith("src/presenters/"));
  const validationSignals = handlerFiles.flatMap((file) => {
    const text = sourceText(join(ROOT, file));
    const signals: string[] = [];
    for (const needle of ["playerHeyaId", "isPlayerOwned", "if (!", "return false", "warn("]) {
      if (text.includes(needle)) signals.push(needle);
    }
    return signals;
  });
  return {
    type,
    references,
    handlerFiles,
    dispatchFiles,
    exactDispatchFiles,
    npcFiles,
    presenterFiles,
    validationSignals: [...new Set(validationSignals)],
    status:
      handlerFiles.length === 0
        ? "NO_HANDLER_REFERENCE"
        : exactDispatchFiles.length > 0
          ? "HAS_EXACT_DISPATCH"
          : dispatchFiles.length > 0
            ? "HAS_INDIRECT_DISPATCH_CANDIDATE"
            : "NO_KNOWN_DISPATCH_SITE",
  };
});

function interfaceFields(path: string, name: string): string[] {
  const source = readFileSync(path, "utf-8");
  const start = source.indexOf(`export interface ${name} {`);
  if (start < 0) throw new Error(`${name} not found in ${path}`);
  const end = source.indexOf("\n}", start);
  const fields = new Set<string>();
  for (const line of source.slice(start, end).split("\n")) {
    const m = /^ {2}([_a-zA-Z][_a-zA-Z0-9]*)\??:/.exec(line);
    if (m) fields.add(m[1]);
  }
  return [...fields].sort();
}

const worldFieldNames = interfaceFields(join(SRC, "engine/types/world.ts"), "WorldState");
const serializedNames = new Set(
  interfaceFields(join(SRC, "engine/types/save.ts"), "SerializedWorldState")
);
const saveTypeSource = readFileSync(join(SRC, "engine/types/save.ts"), "utf-8");
const nonPersistedBlock = saveTypeSource.slice(
  saveTypeSource.indexOf("export const NON_PERSISTED_WORLD_FIELDS"),
  saveTypeSource.indexOf("\n};", saveTypeSource.indexOf("export const NON_PERSISTED_WORLD_FIELDS"))
);
const nonPersistedNames = new Set(
  [...nonPersistedBlock.matchAll(/^ {2}([_a-zA-Z][_a-zA-Z0-9]*)\??:/gm)].map((m) => m[1])
);
const worldFields = worldFieldNames.map((name) => {
  const directRefs = filesContaining(name).filter((f) => f !== "src/engine/types/world.ts");
  const writerRefs = directRefs.filter((f) => {
    const text = sourceText(join(ROOT, f));
    return (
      text.includes(`world.${name} =`) ||
      (text.includes(`worldFields`) && text.includes(name)) ||
      (text.includes(`updateWorldField`) && text.includes(`"${name}"`))
    );
  });
  const presenterRefs = directRefs.filter((f) => f.startsWith("src/presenters/"));
  const uiRefs = directRefs.filter(
    (f) => f.startsWith("src/components/") || f.startsWith("src/pages/")
  );
  return {
    name,
    persisted: serializedNames.has(name),
    deliberatelyNonPersisted: nonPersistedNames.has(name),
    referenceCount: directRefs.length,
    writerCandidates: writerRefs,
    readerCandidates: directRefs.filter((f) => !writerRefs.includes(f)).slice(0, 100),
    presenterRefs,
    uiRefs,
    classification: nonPersistedNames.has(name)
      ? "DELIBERATELY_NON_PERSISTED"
      : name.startsWith("_")
        ? "RUNTIME_OR_TRANSIENT_CANDIDATE"
        : serializedNames.has(name)
          ? "PERSISTED_CANDIDATE"
          : "UNCLASSIFIED",
  };
});

const routesSource = readFileSync(join(SRC, "app/routes.tsx"), "utf-8");
const routes = [...routesSource.matchAll(/path:\s*"([^"]+)"/g)].map((m, index) => ({
  index,
  literalPath: m[1],
  source: "src/app/routes.tsx",
}));

const presenterImports = srcFiles
  .filter((f) => rel(f).startsWith("src/components/") || rel(f).startsWith("src/pages/"))
  .flatMap((file) => {
    const text = sourceText(file);
    return [...text.matchAll(/^import\s+([^;]+?)\s+from\s+"(@\/engine\/[^"]+)";?$/gm)].map((m) => ({
      file: rel(file),
      specifier: m[2],
      clause: m[1].trim(),
      typeOnly: /^\s*type\s/.test(m[1].trim()),
    }));
  });

const phaseFiles = walk(join(SRC, "engine/tick/phases"))
  .map((file) => ({
    path: rel(file),
    name: basename(file).replace(/\.tsx?$/, ""),
    lines: lineCount(sourceText(file)),
    references: filesContaining(basename(file).replace(/\.tsx?$/, "")).filter(
      (f) => f !== rel(file)
    ),
  }))
  .sort((a, b) => a.path.localeCompare(b.path));

const serviceFiles = srcFiles.filter((f) => /Service\.tsx?$/.test(f));
const services = serviceFiles.map((file) => {
  const base = basename(file).replace(/\.tsx?$/, "");
  const refs = filesContaining(base).filter((f) => f !== rel(file));
  return {
    service: base,
    path: rel(file),
    domain: domainOf(file),
    lines: lineCount(sourceText(file)),
    tickRefs: refs.filter((f) => f.startsWith("src/engine/tick/")),
    workerRefs: refs.filter((f) => f.startsWith("src/engine/worker/")),
    presenterRefs: refs.filter((f) => f.startsWith("src/presenters/")),
    otherRefs: refs.filter(
      (f) =>
        !f.startsWith("src/engine/tick/") &&
        !f.startsWith("src/engine/worker/") &&
        !f.startsWith("src/presenters/")
    ),
  };
});

const domains = [
  ...new Set(moduleInventory.filter((m) => m.category === "ENGINE").map((m) => m.domain)),
].sort();
const verticalSlices = domains.map((domain) => {
  const files = moduleInventory.filter((m) => m.category === "ENGINE" && m.domain === domain);
  const commandCount = commands.filter(
    (c) =>
      c.handlerFiles.some((f) => f.includes(`/${domain}/`)) ||
      c.references.some((f) => f.includes(`/engine/${domain}/`))
  ).length;
  const serviceCount = services.filter((s) => s.domain === domain).length;
  const eventRefs = filesContaining("logEngineEvent").filter((f) =>
    f.startsWith(`src/engine/${domain}/`)
  ).length;
  return {
    domain,
    fileCount: files.length,
    serviceCount,
    commandCount,
    eventRefFiles: eventRefs,
    verdict: "SEEDED_REQUIRES_ROW_VERIFICATION",
    evidence:
      "generated inventory counts only; complete L1/L2/L3 verification remains a Wave 9 task",
  };
});

function meta(status: string, methodology: string, supersedes = "none"): string {
  return `> Status: ${status}\n> Generated: ${DATE}\n> Commit: ${COMMIT}\n> Methodology: ${methodology}\n> Refresh: \`${REFRESH}\`\n> Supersedes: ${supersedes}\n\n`;
}

function writeJson(name: string, value: unknown): void {
  writeFileSync(join(DATA, name), `${JSON.stringify(value, null, 2)}\n`);
}

function writeDoc(
  name: string,
  title: string,
  methodology: string,
  body: string,
  supersedes?: string
): void {
  writeFileSync(
    join(OUT, name),
    `# ${title}\n\n${meta("GENERATED", methodology, supersedes)}${body}`
  );
}

function mdTable(headers: string[], rows: string[][]): string {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
    "",
  ].join("\n");
}

function generate(): void {
  mkdirSync(DATA, { recursive: true });
  writeJson("module-inventory.json", { generated: DATE, commit: COMMIT, files: moduleInventory });
  writeJson("worker-commands.json", { generated: DATE, commit: COMMIT, commands });
  writeJson("worldstate-fields.json", { generated: DATE, commit: COMMIT, fields: worldFields });
  writeJson("routes.json", { generated: DATE, commit: COMMIT, routes });
  writeJson("presenter-imports.json", {
    generated: DATE,
    commit: COMMIT,
    imports: presenterImports,
  });
  writeJson("phase-inventory.json", { generated: DATE, commit: COMMIT, phases: phaseFiles });

  const categoryRows = Object.entries(
    moduleInventory.reduce<Record<string, { files: number; lines: number }>>((acc, m) => {
      acc[m.category] ??= { files: 0, lines: 0 };
      acc[m.category].files++;
      acc[m.category].lines += m.lines;
      return acc;
    }, {})
  ).map(([category, v]) => [category, String(v.files), String(v.lines)]);

  writeFileSync(
    join(OUT, "README.md"),
    `# Architecture Baseline\n\n${meta("ACTIVE-BASELINE", "Canonical index generated by scripts/audit/generate-architecture-baseline.ts; row-level manual verdicts remain explicitly marked.")}This is the single active architecture baseline for future refactoring work. Historical point-in-time inventories live under \`docs/audit/archive/\` and are not current truth.\n\n## Canonical documents\n\n- [wiring-inventory.md](wiring-inventory.md)\n- [subsystem-service-map.md](subsystem-service-map.md)\n- [phase-dependency-graph.md](phase-dependency-graph.md)\n- [worker-command-surface.md](worker-command-surface.md)\n- [worldstate-field-matrix.md](worldstate-field-matrix.md)\n- [vertical-slice-matrix.md](vertical-slice-matrix.md)\n- [route-surface-matrix.md](route-surface-matrix.md)\n- [presenter-boundary-matrix.md](presenter-boundary-matrix.md)\n- [duplicate-divergence-ledger.md](duplicate-divergence-ledger.md)\n- [architecture-decisions.md](architecture-decisions.md)\n\n## Machine-readable data\n\n- [data/module-inventory.json](data/module-inventory.json)\n- [data/worker-commands.json](data/worker-commands.json)\n- [data/worldstate-fields.json](data/worldstate-fields.json)\n- [data/routes.json](data/routes.json)\n- [data/presenter-imports.json](data/presenter-imports.json)\n- [data/phase-inventory.json](data/phase-inventory.json)\n\n## Current scale\n\n${mdTable(["Category", "Files", "Lines"], categoryRows)}\n`
  );

  writeDoc(
    "wiring-inventory.md",
    "Wiring Inventory",
    "AST-light source scan: every src TS/TSX file is inventoried; generated rows are evidence inputs, not automatic deletion verdicts.",
    `Exhaustive file rows live in [data/module-inventory.json](data/module-inventory.json). Do not delete solely from generated counts; use the merge/characterize/delete pipeline in the master plan.\n\n${mdTable(["Category", "Files", "Lines"], categoryRows)}`,
    "docs/audit/archive/wiring-inventory-2026-10-08.md"
  );

  writeDoc(
    "subsystem-service-map.md",
    "Subsystem Service Map",
    "Service filename scan plus exact basename references across tick, worker, presenter, and other source files.",
    `${mdTable(
      ["Service", "Domain", "Path", "Tick refs", "Worker refs", "Presenter refs", "Other refs"],
      services.map((s) => [
        `\`${s.service}\``,
        s.domain,
        `\`${s.path}\``,
        String(s.tickRefs.length),
        String(s.workerRefs.length),
        String(s.presenterRefs.length),
        String(s.otherRefs.length),
      ])
    )}`,
    "docs/audit/archive/subsystem-service-map-c2.md"
  );

  writeDoc(
    "phase-dependency-graph.md",
    "Phase Dependency Graph",
    "Generated inventory of tick phase files and textual references; semantic dependency edges still require the Wave 6 contract pass.",
    `The executable pipeline order remains defined in \`src/engine/tick/tickDaily.ts\` and \`src/engine/tick/pipelines/\`. This generated inventory is the current file baseline, not yet a complete semantic dependency proof.\n\n${mdTable(
      ["Phase file", "Lines", "Reference count"],
      phaseFiles.map((p) => [`\`${p.path}\``, String(p.lines), String(p.references.length)])
    )}`,
    "docs/audit/archive/phase-dependency-graph-c1.md"
  );

  writeDoc(
    "worker-command-surface.md",
    "Worker Command Surface",
    "Exact extraction of type literals from engine/worker/types.ts, filtered against worker response types, plus textual dispatch/handler evidence.",
    `${mdTable(
      [
        "Command",
        "Status",
        "Handler refs",
        "Exact dispatch",
        "Indirect candidates",
        "NPC refs",
        "Validation signals",
      ],
      commands.map((c) => [
        `\`${c.type}\``,
        c.status,
        String(c.handlerFiles.length),
        c.exactDispatchFiles.map((f) => `\`${f}\``).join("<br>") || "—",
        c.dispatchFiles.map((f) => `\`${f}\``).join("<br>") || "—",
        String(c.npcFiles.length),
        c.validationSignals.join(", ") || "—",
      ])
    )}`,
    "docs/audit/archive/worker-command-surface-c3.md"
  );

  writeDoc(
    "worldstate-field-matrix.md",
    "WorldState Field Matrix",
    "Direct-property extraction from WorldState plus persist/exclude and textual read/write candidate scan.",
    `${mdTable(
      ["Field", "Class", "Persisted", "Refs", "Writer candidates", "Presenter refs", "UI refs"],
      worldFields.map((f) => [
        `\`${f.name}\``,
        f.classification,
        f.persisted ? "yes" : "no",
        String(f.referenceCount),
        String(f.writerCandidates.length),
        String(f.presenterRefs.length),
        String(f.uiRefs.length),
      ])
    )}`
  );

  writeDoc(
    "vertical-slice-matrix.md",
    "Vertical Slice Matrix",
    "Generated per-engine-domain inventory counts. These rows are seeds for manual L1/L2/L3 verification, not final surfacing verdicts.",
    `${mdTable(
      ["Domain", "Files", "Services", "Command refs", "Event-ref files", "Verdict", "Evidence"],
      verticalSlices.map((v) => [
        v.domain,
        String(v.fileCount),
        String(v.serviceCount),
        String(v.commandCount),
        String(v.eventRefFiles),
        v.verdict,
        v.evidence,
      ])
    )}`
  );

  writeDoc(
    "route-surface-matrix.md",
    "Route Surface Matrix",
    "Raw path-literal extraction from src/app/routes.tsx. Nested path composition and render smoke coverage require the strengthened route gate.",
    `${mdTable(
      ["#", "Route literal", "Source"],
      routes.map((r) => [String(r.index), `\`${r.literalPath}\``, `\`${r.source}\``])
    )}`
  );

  const runtimeImports = presenterImports.filter((i) => !i.typeOnly);
  writeDoc(
    "presenter-boundary-matrix.md",
    "Presenter Boundary Matrix",
    "Import scan of components/pages importing @/engine modules; type-only imports are separated from runtime/value candidates.",
    `Runtime/value import candidates are the boundary review queue; type-only imports are currently allowed by the boundary convention.\n\n${mdTable(
      ["Kind", "Count"],
      [
        ["type-only", String(presenterImports.length - runtimeImports.length)],
        ["runtime/value candidates", String(runtimeImports.length)],
      ]
    )}\n\n## Runtime/value candidates\n\n${mdTable(
      ["File", "Specifier", "Clause"],
      runtimeImports.map((i) => [
        `\`${i.file}\``,
        `\`${i.specifier}\``,
        `\`${i.clause.replaceAll("|", "\\|")}\``,
      ])
    )}`
  );

  writeDoc(
    "duplicate-divergence-ledger.md",
    "Duplicate and Divergence Ledger",
    "Seeded from validated plan evidence. Literal duplicate exports are already zero; this ledger tracks semantic review work.",
    `${mdTable(
      ["Candidate", "Current verdict", "Required next step"],
      [
        [
          "sponsor tier labels/economics",
          "OPEN",
          "characterize both paths; merge unique behavior; migrate consumers",
        ],
        [
          "rank/division ordering/display",
          "OPEN",
          "inventory canonical helpers and UI display variants",
        ],
        ["rivalry heat bands", "OPEN", "equivalence-test before consolidation"],
        ["kachi-koshi/kachi-nokori logic", "OPEN", "verify V22-26 and canonicalize"],
        [
          "finance/NPC parity calculators",
          "OPEN",
          "compare player/NPC calculations; shared-rule calculator where required",
        ],
        [
          "uiDigest/engineAccess/worldAccess overlap",
          "OPEN",
          "narrow presenter API after boundary decision",
        ],
        [
          "test factories/mock builders",
          "OPEN",
          "migrate through sanctioned helpers after characterization",
        ],
      ]
    )}`
  );

  writeDoc(
    "architecture-decisions.md",
    "Architecture Decisions",
    "Append-only decision log seeded from the validated refactoring plan. New decisions must include evidence and reversibility/migration notes.",
    `${mdTable(
      ["ID", "Decision", "Status", "Evidence"],
      [
        [
          "ADR-001",
          "worker remains canonical engine owner",
          "ACTIVE",
          "worker command path + import boundary",
        ],
        [
          "ADR-002",
          "interactive basho uses a formally isolated main-thread session adapter for animation",
          "ACTIVE",
          "bashoSlice; animation continuity constraint; worldSyncMachine lease facts",
        ],
        [
          "ADR-003",
          "worker remains canonical owner; UI mutations are a checked-out interactive-session lease that must be ordered back before ticks",
          "ACTIVE",
          "uiWorldRevision ordering pins + revisioned LOAD_WORLD acknowledgement",
        ],
        [
          "ADR-004",
          "zero-save-backcompatibility is allowed, but deterministic round-trip integrity remains mandatory",
          "ACTIVE",
          "save version gate + saveLoadIntegrity",
        ],
        [
          "ADR-005",
          "world synchronization must be an explicit serializable state machine, not emergent refs/booleans",
          "ACTIVE",
          "gameStore-owned worldSyncMachine; pendingTick/queuedTick/simPaused booleans deleted; dispatchSyncEvent sole mutation path",
        ],
        [
          "ADR-006",
          "save schema is an explicit compile-enforced codec layer; corrupt input rejects honestly — no sanitizers, backfills, or silent repairs",
          "ACTIVE",
          "persistence/codec exhaustiveness-by-construction; SaveValidationError paths; JSON-boundary collection tripwire; derived avatars/transientContext rebuilt at load; save v1.26.0",
        ],
        [
          "ADR-007",
          "UI reaches engine only through intentional presenter modules (types/format/constants/reads/interactive/actions/utils); entities carrying fog-hidden fields must cross as projections, type-only raw contracts otherwise",
          "ACTIVE",
          "presenterBoundary contract (zero engine value-imports in pages/components/hooks); dissolved engineAccess/worldAccess/uiModels grab-bags; npcFog audit extended to pages/ with talentSeed leaks routed through perceivedTalentSeed",
        ],
      ]
    )}`
  );
}

generate();
console.log(`Architecture baseline generated at ${relative(ROOT, OUT)} for commit ${COMMIT}`);
