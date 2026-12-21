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
import ts from "typescript";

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
  body: ts.ConciseBody;
}

const INVOCATION_MATCHERS = new Set([
  "toHaveBeenCalled",
  "toHaveBeenCalledTimes",
  "toHaveBeenCalledWith",
  "toHaveBeenNthCalledWith",
  "toHaveBeenLastCalledWith",
]);

function isExpectCall(node: ts.Node): node is ts.CallExpression {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "expect";
}

function parseMatcher(
  node: ts.CallExpression,
): { name: string; negative: boolean; expectCall: ts.CallExpression } | null {
  if (!ts.isPropertyAccessExpression(node.expression)) return null;
  const name = node.expression.name.text;
  let target: ts.Expression = node.expression.expression;
  let negative = false;
  if (ts.isPropertyAccessExpression(target) && target.name.text === "not") {
    negative = true;
    target = target.expression;
  }
  if (!isExpectCall(target)) return null;
  return { name, negative, expectCall: target };
}

/** Extract it/test enclosures with positions, names, and parameterized structure. */
function collectTestEnclosures(sf: ts.SourceFile): TestEnclosure[] {
  const enclosures: TestEnclosure[] = [];
  const walk = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      let isTest = false;
      let parameterized = false;
      const callee = node.expression;
      if (ts.isIdentifier(callee) && (callee.text === "it" || callee.text === "test")) {
        isTest = true;
      } else if (
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        (callee.expression.text === "it" || callee.expression.text === "test")
      ) {
        // it.skip / it.only / it.todo — or it.each handled below
        isTest = callee.name.text !== "each";
        if (callee.name.text === "each") {
          // it.each(cases)("name", fn) — this node is the .each(...) head; the
          // outer call wrapping it carries name+fn, handled when walking up.
          isTest = false;
        }
      } else if (
        ts.isCallExpression(callee) &&
        ts.isPropertyAccessExpression(callee.expression) &&
        ts.isIdentifier(callee.expression.expression) &&
        (callee.expression.expression.text === "it" || callee.expression.expression.text === "test") &&
        callee.expression.name.text === "each"
      ) {
        isTest = true;
        parameterized = true;
      }
      if (isTest) {
        const nameArg = node.arguments[0];
        const fnArg = node.arguments.find(
          (a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a),
        );
        if (fnArg && (ts.isArrowFunction(fnArg) || ts.isFunctionExpression(fnArg))) {
          enclosures.push({
            start: fnArg.body.getStart(sf),
            end: fnArg.body.getEnd(),
            name: nameArg && ts.isStringLiteral(nameArg) ? nameArg.text : null,
            parameterized,
            body: fnArg.body,
          });
        }
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(sf);
  return enclosures;
}

function expectAnyCount(root: ts.Node): number {
  let found = 0;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "expect" &&
      (node.expression.name.text === "any" || node.expression.name.text === "anything")
    ) {
      found++;
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/** Extract weak invocation assertions from one source string. */
export function extractInvocationAssertions(source: string, fileName = "inline.test.ts"): InvocationExtraction {
  const scriptKind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, scriptKind);
  const normalizedFile = fileName.replaceAll("\\", "/");
  const enclosures = collectTestEnclosures(sf);

  interface RawMatcher {
    node: ts.CallExpression;
    name: string;
    negative: boolean;
    expectArg: ts.Expression | undefined;
    pos: number;
  }
  const matchers: RawMatcher[] = [];

  const walk = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const parsed = parseMatcher(node);
      if (parsed) {
        matchers.push({
          node,
          name: parsed.name,
          negative: parsed.negative,
          expectArg: parsed.expectCall.arguments[0],
          pos: node.getStart(sf),
        });
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(sf);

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
      for (const arg of m.node.arguments) anyCount += expectAnyCount(arg);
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
      calleeText: m.expectArg ? m.expectArg.getText(sf) : "",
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
export function auditInvocationAssertions(root = join(import.meta.dirname, "..", "..", "..")): InvocationAuditReport {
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
    const extraction = extractInvocationAssertions(readFileSync(filePath, "utf8"), rel);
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
