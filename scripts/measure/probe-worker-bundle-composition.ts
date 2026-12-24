/**
 * Worker bundle composition measurement — span-attribution of the engine.worker
 * artifact via its sourcemap. Method per docs/audit/d4-worker-bundle-audit.md:
 * source-map eachMapping in GENERATED_ORDER, attributing each generated span to
 * its source module; spans without a source count as runtime helpers.
 *
 * Usage: bunx vite build --sourcemap && bun scripts/measure/probe-worker-bundle-composition.ts
 */
import { readFileSync, readdirSync } from "node:fs";
import { SourceMapConsumer } from "source-map";

const assets = readdirSync("dist/assets");
const workerFile = assets.find(
  (f) => f.startsWith("engine.worker-") && f.endsWith(".js") && !f.endsWith(".map")
);
if (!workerFile) {
  console.error("no engine.worker artifact found — build first");
  process.exit(1);
}
const code = readFileSync(`dist/assets/${workerFile}`, "utf8");
const map = JSON.parse(readFileSync(`dist/assets/${workerFile}.map`, "utf8"));
console.log(`artifact: ${workerFile} = ${code.length} bytes`);

const lines = code.split("\n");
const lineOffsets: number[] = [0];
for (let i = 0; i < lines.length; i++) lineOffsets.push(lineOffsets[i] + lines[i].length + 1);

interface Span {
  source: string | null;
  start: number;
  end: number;
}

async function main(): Promise<void> {
  const consumer = await new SourceMapConsumer(map);
  const spans: Span[] = [];
  let prev: { line: number; col: number; source: string | null } | null = null;
  const ordered: Array<{ line: number; col: number; source: string | null }> = [];
  consumer.eachMapping(
    (m) => {
      ordered.push({
        line: m.generatedLine,
        col: m.generatedColumn,
        source: m.source ?? null,
      });
    },
    null,
    SourceMapConsumer.GENERATED_ORDER
  );
  for (let i = 0; i < ordered.length; i++) {
    const cur = ordered[i];
    const next = ordered[i + 1];
    const start = lineOffsets[cur.line - 1] + cur.col;
    let end: number;
    if (next && next.line === cur.line) {
      end = lineOffsets[next.line - 1] + next.col;
    } else {
      end = lineOffsets[cur.line - 1] + lines[cur.line - 1].length;
    }
    if (end > start) spans.push({ source: cur.source, start, end });
    prev = cur;
  }
  void prev;
  consumer.destroy();

  const perFile = new Map<string, number>();
  let unmapped = 0;
  for (const s of spans) {
    const bytes = s.end - s.start;
    if (!s.source) {
      unmapped += bytes;
      continue;
    }
    perFile.set(s.source, (perFile.get(s.source) ?? 0) + bytes);
  }

  const total = [...perFile.values()].reduce((a, b) => a + b, 0) + unmapped;
  console.log(`attributed: ${(total / 1000).toFixed(0)}kB of ${(code.length / 1000).toFixed(0)}kB; unmapped runtime: ${(unmapped / 1000).toFixed(1)}kB`);

  // aggregate by group
  const groupOf = (src: string): string => {
    const m = src.match(/src\/engine\/([^/]+)/);
    if (m) {
      if (m[1] === "bout" && src.includes("/narrative/")) return "engine/bout/narrative";
      if (m[1] === "bout") return "engine/bout(other)";
      return `engine/${m[1]}`;
    }
    if (src.includes("node_modules")) {
      const nm = src.match(/node_modules\/(@[^/]+\/[^/]+|[^/]+)/);
      return `node_modules/${nm?.[1] ?? "?"}`;
    }
    if (src.includes("src/constants")) return "constants";
    if (src.includes("src/presenters")) return "presenters";
    return "other";
  };

  const perGroup = new Map<string, number>();
  for (const [file, bytes] of perFile) {
    const g = groupOf(file);
    perGroup.set(g, (perGroup.get(g) ?? 0) + bytes);
  }
  console.log("\n== module groups ==");
  for (const [g, bytes] of [...perGroup.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22)) {
    console.log(`  ${(bytes / 1000).toFixed(1)}kB  ${g}`);
  }

  // bout/narrative per-file breakdown — the relocation surface census
  console.log("\n== bout/narrative per-file (the relocation surface) ==");
  let boutNarrTotal = 0;
  const bnRows: Array<[string, number]> = [];
  for (const [file, bytes] of perFile) {
    if (file.includes("engine/bout/narrative/") || file.endsWith("engine/bout/boutNarrative.ts")) {
      bnRows.push([file.split("/").pop() ?? file, bytes]);
      boutNarrTotal += bytes;
    }
  }
  for (const [f, bytes] of bnRows.sort((a, b) => b[1] - a[1])) {
    console.log(`  ${(bytes / 1000).toFixed(1)}kB  ${f}`);
  }
  console.log(`  TOTAL bout-narrative surface: ${(boutNarrTotal / 1000).toFixed(1)}kB`);

  // other relocation-surface files
  console.log("\n== other relocation candidates ==");
  for (const probe of ["eventPresentation", "chainRegistry", "chainService", "narrativeEnrichment", "narrativeContext"]) {
    let sum = 0;
    for (const [file, bytes] of perFile) if (file.includes(probe)) sum += bytes;
    console.log(`  ${(sum / 1000).toFixed(1)}kB  ${probe}`);
  }

  // bard engine + templates presence check
  let bard = 0;
  for (const [file, bytes] of perFile) if (file.includes("engine/bard/")) bard += bytes;
  console.log(`\n  ${(bard / 1000).toFixed(1)}kB  engine/bard (all — incl. BardEngine itself)`);
}
void main();
