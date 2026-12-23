/**
 * AST extraction of weak invocation assertions for the seam-honesty audit.
 *
 * Reports every negative-bare (`not.toHaveBeenCalled`) and cardinality-only
 * (`toHaveBeenCalledTimes`) invocation assertion with its enclosing test,
 * sibling assertions inside the same logical test block, and companion
 * evidence classification. The output is review evidence, not automatic
 * proof of legitimacy or guilt.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  withSourceFile,
  forEachChild,
  isCallExpression,
  isIdentifier,
  isPropertyAccessExpression,
  isArrowFunction,
  isFunctionExpression,
  isStringLiteral,
  type Node,
  type SourceFile,
} from "./ts7ast";

// ─── TS7 node access helpers ────────────────────────────────────────────────
// TS7 nodes are opaque typed objects; these accessors keep the extraction
// logic readable without per-site structural casts. Guards in TS7 are not
// null-safe (they read .kind unconditionally) — always null-check first.
type MaybeNode = Node | undefined;

function prop(node: MaybeNode, key: string): MaybeNode {
  return node ? (node as unknown as Record<string, MaybeNode>)[key] : undefined;
}
function argsOf(node: MaybeNode): Node[] {
  return (node as unknown as { arguments?: Node[] })?.arguments ?? [];
}
function textOf(node: MaybeNode): string {
  return (node as unknown as { text?: string })?.text ?? "";
}
function nameNodeOf(node: MaybeNode): MaybeNode {
  return prop(node, "name");
}
function exprOf(node: MaybeNode): MaybeNode {
  return prop(node, "expression");
}


export type WeakForm = "negative-bare" | "cardinality-only";

export interface SiblingMatcher {
  matcher: string;
  negative: boolean;
}

export interface CompanionEvidence {
  /** A positive invocation assertion exists in the same test (same or other mock). */
  positiveControl: boolean;
  /** A negative invocation assertion exists in the same test — the exact
   *  alternative-invocation control for positive cardinality assertions. */
  negativeControl: boolean;
  /** A non-invocation sibling assertion exists (state/return/rejection evidence). */
  stateEvidence: boolean;
  /** An exact-args invocation assertion exists in the same test. */
  exactArgs: boolean;
  siblingAssertionCount: number;
}

export interface InvocationOccurrence {
  file: string;
  line: number;
  form: WeakForm;
  matcher: string;
  negative: boolean;
  calleeText: string;
  testName: string | null;
  parameterized: boolean;
  siblingMatchers: SiblingMatcher[];
  companions: CompanionEvidence;
}

export interface AnyMatcherOccurrence {
  file: string;
  line: number;
  matcher: string;
  testName: string | null;
}

export interface InvocationExtraction {
  file: string;
  occurrences: InvocationOccurrence[];
  anyMatcherOccurrences: AnyMatcherOccurrence[];
}

interface TestEnclosure {
  start: number;
  end: number;
  name: string | null;
  parameterized: boolean;
  body: Node;
}

const INVOCATION_MATCHERS = new Set([
  "toHaveBeenCalled",
  "toHaveBeenCalledTimes",
  "toHaveBeenCalledWith",
  "toHaveBeenNthCalledWith",
  "toHaveBeenLastCalledWith",
]);

function isExpectCall(node: MaybeNode): boolean {
  const expr = exprOf(node);
  return !!node && isCallExpression(node) && !!expr && isIdentifier(expr) && textOf(expr) === "expect";
}

function parseMatcher(
  node: Node,
): { name: string; negative: boolean; expectCall: Node } | null {
  const expr = exprOf(node);
  if (!expr || !isPropertyAccessExpression(expr)) return null;
  const name = textOf(nameNodeOf(expr));
  let target = exprOf(expr);
  let negative = false;
  if (target && isPropertyAccessExpression(target) && textOf(nameNodeOf(target)) === "not") {
    negative = true;
    target = exprOf(target);
  }
  if (!target || !isExpectCall(target)) return null;
  return { name, negative, expectCall: target };
}

/** Extract it/test enclosures with positions, names, and parameterized structure. */
function collectTestEnclosures(sf: SourceFile): TestEnclosure[] {
  const enclosures: TestEnclosure[] = [];
  const walk = (node: Node): void => {
    if (isCallExpression(node)) {
      let isTest = false;
      let parameterized = false;
      const callee = exprOf(node);
      if (callee && isIdentifier(callee) && (textOf(callee) === "it" || textOf(callee) === "test")) {
        isTest = true;
      } else if (
        callee &&
        isPropertyAccessExpression(callee) &&
        !!exprOf(callee) &&
        isIdentifier(exprOf(callee) as Node) &&
        (textOf(exprOf(callee)) === "it" || textOf(exprOf(callee)) === "test")
      ) {
        // it.skip / it.only / it.todo — or it.each handled below
        isTest = textOf(nameNodeOf(callee)) !== "each";
        if (textOf(nameNodeOf(callee)) === "each") {
          // it.each(cases)("name", fn) — this node is the .each(...) head; the
          // outer call wrapping it carries name+fn, handled when walking up.
          isTest = false;
        }
      } else if (
        callee &&
        isCallExpression(callee) &&
        !!exprOf(callee) &&
        isPropertyAccessExpression(exprOf(callee) as Node) &&
        !!exprOf(exprOf(callee)) &&
        isIdentifier(exprOf(exprOf(callee)) as Node) &&
        (textOf(exprOf(exprOf(callee))) === "it" || textOf(exprOf(exprOf(callee))) === "test") &&
        textOf(nameNodeOf(exprOf(callee))) === "each"
      ) {
        isTest = true;
        parameterized = true;
      }
      if (isTest) {
        const args = argsOf(node);
        const nameArg = args[0];
        const fnArg = args.find(
          (a) => isArrowFunction(a) || isFunctionExpression(a),
        );
        if (fnArg && (isArrowFunction(fnArg) || isFunctionExpression(fnArg))) {
          const body = prop(fnArg, "body") as Node;
          enclosures.push({
            start: body.getStart(),
            end: body.getEnd(),
            name: nameArg && isStringLiteral(nameArg) ? textOf(nameArg) : null,
            parameterized,
            body,
          });
        }
      }
    }
    forEachChild(node, (child) => {
      walk(child);
      return undefined;
    });
  };
  walk(sf as unknown as Node);
  return enclosures;
}

function expectAnyCount(root: Node): number {
  let found = 0;
  const visit = (node: Node): void => {
    const expr = exprOf(node);
    const inner = exprOf(expr);
    if (
      isCallExpression(node) &&
      expr &&
      isPropertyAccessExpression(expr) &&
      inner &&
      isIdentifier(inner) &&
      textOf(inner) === "expect" &&
      (textOf(nameNodeOf(expr)) === "any" || textOf(nameNodeOf(expr)) === "anything")
    ) {
      found++;
    }
    forEachChild(node, (child) => {
      visit(child);
      return undefined;
    });
  };
  visit(root);
  return found;
}

/** Extract weak invocation assertions from one source string. Async — the TS7 worker protocol is async-only under Bun. */
export async function extractInvocationAssertions(source: string, fileName = "inline.test.ts"): Promise<InvocationExtraction> {
  return withSourceFile(fileName, source, (sf) => extractInvocationAssertionsAst(source, sf, fileName));
}

/** Synchronous extraction over an already-parsed source file. */
export function extractInvocationAssertionsAst(_source: string, sf: SourceFile, fileName = "inline.test.ts"): InvocationExtraction {
  const normalizedFile = fileName.replaceAll("\\", "/");
  const enclosures = collectTestEnclosures(sf);

  interface RawMatcher {
    node: Node;
    name: string;
    negative: boolean;
    expectArg: Node | undefined;
    pos: number;
  }
  const matchers: RawMatcher[] = [];

  const walk = (node: Node): void => {
    if (isCallExpression(node)) {
      const parsed = parseMatcher(node);
      if (parsed) {
        matchers.push({
          node,
          name: parsed.name,
          negative: parsed.negative,
          expectArg: argsOf(parsed.expectCall)[0],
          pos: node.getStart(),
        });
      }
    }
    forEachChild(node, (child) => {
      walk(child);
      return undefined;
    });
  };
  walk(sf as unknown as Node);

  const enclosureFor = (pos: number): TestEnclosure | null => {
    let best: TestEnclosure | null = null;
    for (const enc of enclosures) {
      if (pos >= enc.start && pos <= enc.end) {
        if (!best || enc.start >= best.start) best = enc;
      }
    }
    return best;
  };

  const occurrences: InvocationOccurrence[] = [];
  const anyMatcherOccurrences: AnyMatcherOccurrence[] = [];

  for (const m of matchers) {
    const enc = enclosureFor(m.pos);
    const line = sf.getLineAndCharacterOfPosition(m.pos).line + 1;

    if (
      (m.name === "toHaveBeenCalledWith" ||
        m.name === "toHaveBeenNthCalledWith" ||
        m.name === "toHaveBeenLastCalledWith") &&
      !m.negative
    ) {
      let anyCount = 0;
      for (const arg of argsOf(m.node)) anyCount += expectAnyCount(arg);
      if (anyCount > 0) {
        anyMatcherOccurrences.push({
          file: normalizedFile,
          line,
          matcher: m.name,
          testName: enc?.name ?? null,
        });
      }
      continue;
    }

    const isNegativeBare = m.name === "toHaveBeenCalled" && m.negative;
    const isCardinalityOnly = m.name === "toHaveBeenCalledTimes";
    if (!isNegativeBare && !isCardinalityOnly) continue;

    const siblings: SiblingMatcher[] = [];
    if (enc) {
      for (const other of matchers) {
        if (other === m) continue;
        if (other.pos >= enc.start && other.pos <= enc.end) {
          siblings.push({ matcher: other.name, negative: other.negative });
        }
      }
    }
    siblings.sort((a, b) => a.matcher.localeCompare(b.matcher) || Number(a.negative) - Number(b.negative));

    const positiveControl = siblings.some(
      (sib) => INVOCATION_MATCHERS.has(sib.matcher) && !sib.negative,
    );
    const negativeControl = siblings.some(
      (sib) => INVOCATION_MATCHERS.has(sib.matcher) && sib.negative,
    );
    const exactArgs = siblings.some(
      (sib) =>
        sib.matcher === "toHaveBeenCalledWith" ||
        sib.matcher === "toHaveBeenNthCalledWith" ||
        sib.matcher === "toHaveBeenLastCalledWith",
    );
    const stateEvidence = siblings.some((sib) => !INVOCATION_MATCHERS.has(sib.matcher));

    occurrences.push({
      file: normalizedFile,
      line,
      form: isNegativeBare ? "negative-bare" : "cardinality-only",
      matcher: m.name,
      negative: m.negative,
      calleeText: m.expectArg ? m.expectArg.getText() : "",
      testName: enc?.name ?? null,
      parameterized: enc?.parameterized ?? false,
      siblingMatchers: siblings,
      companions: {
        positiveControl,
        negativeControl,
        stateEvidence,
        exactArgs,
        siblingAssertionCount: siblings.length,
      },
    });
  }

  occurrences.sort((a, b) => a.line - b.line || a.calleeText.localeCompare(b.calleeText));
  anyMatcherOccurrences.sort((a, b) => a.line - b.line);

  return { file: normalizedFile, occurrences, anyMatcherOccurrences };
}

function collectTestOwnedFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectTestOwnedFiles(full, out);
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

export interface InvocationAuditReport {
  schemaVersion: 1;
  totals: {
    negativeBare: number;
    cardinalityOnly: number;
    invocationAnyMatcher: number;
    withPositiveControl: number;
    withStateEvidence: number;
    withExactArgs: number;
    isolated: number;
  };
  files: Record<string, InvocationExtraction>;
}

/** Extract across every TS/TSX file owned by tests/. */
export async function auditInvocationAssertions(root = join(import.meta.dirname, "..", "..", "..")): Promise<InvocationAuditReport> {
  const testsDir = join(root, "tests");
  const filePaths = collectTestOwnedFiles(testsDir).sort();
  const files: Record<string, InvocationExtraction> = {};
  const totals = {
    negativeBare: 0,
    cardinalityOnly: 0,
    invocationAnyMatcher: 0,
    withPositiveControl: 0,
    withStateEvidence: 0,
    withExactArgs: 0,
    isolated: 0,
  };

  for (const filePath of filePaths) {
    const rel = relative(root, filePath).replaceAll("\\", "/");
    const extraction = await extractInvocationAssertions(readFileSync(filePath, "utf8"), rel);
    if (extraction.occurrences.length === 0 && extraction.anyMatcherOccurrences.length === 0) continue;
    files[rel] = extraction;
    for (const occ of extraction.occurrences) {
      if (occ.form === "negative-bare") totals.negativeBare++;
      else totals.cardinalityOnly++;
      if (occ.companions.positiveControl) totals.withPositiveControl++;
      if (occ.companions.stateEvidence) totals.withStateEvidence++;
      if (occ.companions.exactArgs) totals.withExactArgs++;
      if (occ.companions.siblingAssertionCount === 0) totals.isolated++;
    }
    totals.invocationAnyMatcher += extraction.anyMatcherOccurrences.length;
  }

  return { schemaVersion: 1, totals, files };
}
