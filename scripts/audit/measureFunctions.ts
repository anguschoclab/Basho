/**
 * measureFunctions.ts
 * ===================
 * AST-grade function/object size inventory for the refactor campaign.
 *
 * Uses the TypeScript compiler API (no regex heuristics) to classify every
 * function-like declaration and every large const object/array literal in
 * production source, then emits a CSV sorted by LOC descending.
 *
 * Usage: bun scripts/measureFunctions.ts [--threshold N] [--out path] [--json path]
 *
 * Kinds reported:
 *   function  - FunctionDeclaration
 *   arrow     - ArrowFunction bound to a variable/property
 *   fn-expr   - named or anonymous FunctionExpression
 *   method    - class/object MethodDeclaration (incl. ctor/get/set)
 *   const-obj - VariableDeclaration initialized to {...}
 *   const-arr - VariableDeclaration initialized to [...]
 */

import { mkdirSync, writeFileSync, readFileSync } from "fs";
import { join, relative } from "path";
import { fileURLToPath } from "url";
import {
  withSourceFile,
  forEachChild,
  getModifiers,
  SyntaxKind,
  isVariableDeclaration,
  isVariableStatement,
  isIdentifier,
  isPropertyAssignment,
  isPropertySignatureDeclaration,
  isBinaryExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isArrowFunction,
  isMethodDeclaration,
  isClassDeclaration,
  isClassExpression,
  isGetAccessorDeclaration,
  isSetAccessorDeclaration,
  isConstructorDeclaration,
  isObjectLiteralExpression,
  isArrayLiteralExpression,
  isSourceFile,
  isBlock,
  isModuleBlock,
  type Node,
  type SourceFile,
} from "./lib/ts7ast";
import { walkSources } from "./lib/sourceWalk";

const __filename = fileURLToPath(import.meta.url);
const ROOT = join(__filename, "..", "..", "..");
const SRC = join(ROOT, "src");
const DEFAULT_OUT = join(ROOT, "docs", "audit", "function-lengths.csv");

export interface Measurement {
  file: string;
  symbol: string;
  kind: string;
  startLine: number;
  endLine: number;
  loc: number;
  exported: boolean;
}

// ─── File walk ───────────────────────────────────────────────────────────────

function walk(dir: string, out: string[] = []): string[] {
  out.push(
    ...walkSources(dir, {
      skipDirs: ["node_modules", "tests"],
      excludeTestFiles: true,
    })
  );
  return out;
}

// ─── Naming ──────────────────────────────────────────────────────────────────

function nodeName(node: Node, sf: SourceFile): string {
  // VariableDeclaration parent → variable name
  // NOTE TS7 migration: guards are not null-safe — parent must be checked first.
  const parent = (node as { parent?: Node }).parent;
  if (parent && isVariableDeclaration(parent)) {
    const name = (parent as { name?: Node }).name;
    if (name && isIdentifier(name)) return (name as { text: string }).text;
  }
  if (parent && (isPropertyAssignment(parent) || isPropertySignatureDeclaration(parent))) {
    return ((parent as { name?: Node }).name as Node).getText();
  }
  if (parent && isBinaryExpression(parent)) {
    return ((parent as { left?: Node }).left as Node).getText();
  }
  const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
  return `anonymous@${line + 1}`;
}

function hasExportModifier(node: Node): boolean {
  // climbs to the declaration that might carry `export`
  let n: Node | undefined = node;
  while (n) {
    if (
      isFunctionDeclaration(n) ||
      isVariableStatement(n) ||
      isClassDeclaration(n) ||
      isMethodDeclaration(n)
    ) {
      return !!getModifiers(n)?.some((m) => m.kind === SyntaxKind.ExportKeyword);
    }
    n = (n as { parent?: Node }).parent;
    if (n && (isSourceFile(n) || isBlock(n) || isModuleBlock(n))) break;
  }
  return false;
}

// ─── Measurement ─────────────────────────────────────────────────────────────

async function measure(file: string, threshold: number): Promise<Measurement[]> {
  const text = readFileSync(file, "utf8");
  return withSourceFile(file, text, (sf) => measureAst(file, sf, threshold));
}

/** Synchronous measurement over an already-parsed source file. */
function measureAst(file: string, sf: SourceFile, threshold: number): Measurement[] {
  const rel = relative(ROOT, file).replaceAll("\\", "/");
  const results: Measurement[] = [];

  const locOf = (node: Node): { start: number; end: number; loc: number } => {
    const start = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const end = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
    return { start, end, loc: end - start + 1 };
  };

  const push = (node: Node, kind: string, name: string) => {
    const { start, end, loc } = locOf(node);
    if (loc < threshold) return;
    results.push({
      file: rel,
      symbol: name,
      kind,
      startLine: start,
      endLine: end,
      loc,
      exported: hasExportModifier(node),
    });
  };

  const visit = (node: Node): void => {
    if (isFunctionDeclaration(node)) {
      const body = (node as { body?: Node }).body;
      if (body) {
        const fnName = (node as { name?: { text: string } }).name;
        const name = fnName?.text ?? `anonymous@${locOf(node).start}`;
        push(node, "function", name);
      }
    } else if (isArrowFunction(node)) {
      push(node, "arrow", nodeName(node, sf));
    } else if (isFunctionExpression(node)) {
      const fnName = (node as { name?: { text: string } }).name;
      push(node, "fn-expr", fnName?.text ?? nodeName(node, sf));
    } else if (
      isMethodDeclaration(node) ||
      isGetAccessorDeclaration(node) ||
      isSetAccessorDeclaration(node) ||
      isConstructorDeclaration(node)
    ) {
      const body = (node as { body?: Node }).body;
      if (body) {
        const parent = (node as { parent?: Node }).parent;
        const cls =
          parent && (isClassDeclaration(parent) || isClassExpression(parent))
            ? ((parent as { name?: { text: string } }).name?.text ?? "<class>")
            : "";
        const raw = isConstructorDeclaration(node)
          ? "constructor"
          : ((node as { name?: Node }).name as Node).getText();
        push(node, "method", cls ? `${cls}.${raw}` : raw);
      }
    } else if (isVariableDeclaration(node)) {
      const init = (node as { initializer?: Node }).initializer;
      const declName = (node as { name?: Node }).name as Node;
      if (init && isObjectLiteralExpression(init)) {
        push(init, "const-obj", declName.getText());
      } else if (init && isArrayLiteralExpression(init)) {
        push(init, "const-arr", declName.getText());
      }
    }
    forEachChild(node, (child) => {
      visit(child);
      return undefined;
    });
  };
  visit(sf as unknown as Node);
  return results;
}

// ─── Public API (importable by tests) ────────────────────────────────────────

export async function scanFunctions(threshold = 40): Promise<Measurement[]> {
  const files = walk(SRC);
  const all: Measurement[] = [];
  for (const f of files) all.push(...(await measure(f, threshold)));
  all.sort((a, b) => b.loc - a.loc);
  return all;
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

function dirname_safe(p: string): string {
  const idx = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return idx > 0 ? p.slice(0, idx) : ".";
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const THRESHOLD = Number(opt("--threshold") ?? "40");
  const OUT = opt("--out") ?? DEFAULT_OUT;
  const JSON_OUT = opt("--json");

  const all = await scanFunctions(THRESHOLD);
  const escapeCsv = (s: string) =>
    s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  const csv = [
    "file,symbol,kind,startLine,endLine,loc,exported",
    ...all.map(
      (m) =>
        `${m.file},${escapeCsv(m.symbol)},${m.kind},${m.startLine},${m.endLine},${m.loc},${m.exported}`
    ),
  ].join("\n");

  mkdirSync(dirname_safe(OUT), { recursive: true });
  writeFileSync(OUT, csv + "\n");

  if (JSON_OUT) {
    mkdirSync(dirname_safe(JSON_OUT), { recursive: true });
    writeFileSync(
      JSON_OUT,
      JSON.stringify(
        { generatedAt: new Date().toISOString(), threshold: THRESHOLD, entries: all },
        null,
        2
      )
    );
  }

  const byKind = new Map<string, number>();
  for (const m of all) byKind.set(m.kind, (byKind.get(m.kind) ?? 0) + 1);
  const over = (n: number) => all.filter((m) => m.loc >= n);
  console.log(`measured entries -> ${all.length} >= ${THRESHOLD} LOC`);
  for (const [k, n] of [...byKind].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) console.log(`  ${k}: ${n}`);
  console.log(`entries >=150 LOC: ${over(150).length}`);
  console.log(
    `  functions/arrows/methods >=150: ${over(150).filter((m) => m.kind !== "const-obj" && m.kind !== "const-arr").length}`
  );
  console.log(
    `  const-obj/const-arr >=150: ${over(150).filter((m) => m.kind === "const-obj" || m.kind === "const-arr").length}`
  );
  console.log(`wrote ${relative(ROOT, OUT)}`);
}
