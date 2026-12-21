/**
 * Syntax-level census of test-suite quality signals.
 *
 * Deliberately typechecker-free: the fast meta gate can parse and walk the
 * whole tests/ tree in well under a second, while semantic analysis belongs
 * in slower audit tooling. Counts are exact syntactic facts, not judgments
 * about whether a particular assertion is legitimate.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

export interface QualityCounts {
  assertionAny: number;
  assertionNever: number;
  assertionUnknown: number;
  unknownDoubleAssertion: number;
  anyParameter: number;
  anyVariableOrProperty: number;
  anyReturn: number;
  anyTypeReference: number;
  tsExpectError: number;
  tsExpectErrorWithoutReason: number;
  nonNullAssertion: number;
  positiveBareToHaveBeenCalled: number;
  negativeBareToHaveBeenCalled: number;
  cardinalityOnlyInvocation: number;
  argumentCheckedInvocation: number;
  invocationAnyMatcher: number;
  toBeDefined: number;
  toBeDefinedRedundantNarrowing: number;
  expectCalls: number;
  soleToBeDefinedFile: number;
  localFactoryDefinitions: number;
}

export const QUALITY_COUNT_KEYS = [
  "assertionAny",
  "assertionNever",
  "assertionUnknown",
  "unknownDoubleAssertion",
  "anyParameter",
  "anyVariableOrProperty",
  "anyReturn",
  "anyTypeReference",
  "tsExpectError",
  "tsExpectErrorWithoutReason",
  "nonNullAssertion",
  "positiveBareToHaveBeenCalled",
  "negativeBareToHaveBeenCalled",
  "cardinalityOnlyInvocation",
  "argumentCheckedInvocation",
  "invocationAnyMatcher",
  "toBeDefined",
  "toBeDefinedRedundantNarrowing",
  "expectCalls",
  "soleToBeDefinedFile",
  "localFactoryDefinitions",
] as const satisfies readonly (keyof QualityCounts)[];

export interface TestQualityScan {
  schemaVersion: 1;
  scope: {
    root: "tests";
    fileCount: number;
  };
  totals: QualityCounts;
  files: Record<string, QualityCounts>;
}

export interface QualityCountChange {
  file: string;
  key: keyof QualityCounts;
  before: number;
  after: number;
}

export interface QualityComparison {
  increases: QualityCountChange[];
  decreases: QualityCountChange[];
  newFiles: string[];
  missingFiles: string[];
}

export function emptyQualityCounts(): QualityCounts {
  return {
    assertionAny: 0,
    assertionNever: 0,
    assertionUnknown: 0,
    unknownDoubleAssertion: 0,
    anyParameter: 0,
    anyVariableOrProperty: 0,
    anyReturn: 0,
    anyTypeReference: 0,
    tsExpectError: 0,
    tsExpectErrorWithoutReason: 0,
    nonNullAssertion: 0,
    positiveBareToHaveBeenCalled: 0,
    negativeBareToHaveBeenCalled: 0,
    cardinalityOnlyInvocation: 0,
    argumentCheckedInvocation: 0,
    invocationAnyMatcher: 0,
    toBeDefined: 0,
    toBeDefinedRedundantNarrowing: 0,
    expectCalls: 0,
    soleToBeDefinedFile: 0,
    localFactoryDefinitions: 0,
  };
}

const LOCAL_FACTORY_RE =
  /^(?:makeWorld|makeRikishi|makeHeya|mockRikishi|mockHeya|makeMockWorld|makeMockHeya|makeMockRikishi|createMockWorld|createMockRikishi|createMockHeya|createWorld|createRikishi|createHeya|makeOyakata|mockOyakata|createOyakata|makeBasho|mockBasho|createBasho|makeCandidate|mockCandidate|createCandidate|makeProspect|mockProspect|createProspect|makeSponsor|mockSponsor|createSponsor|makeStable|mockStable|createStable|makeStaff|mockStaff|createStaff|makeGyoji|mockGyoji|createGyoji|makeMatch|makeBout)$/;

function isExpectCall(node: ts.Node): node is ts.CallExpression {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "expect";
}

function invocationMatcher(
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

/** Count expect.any / expect.anything call expressions anywhere inside an argument subtree. */
function countExpectAnyMatchers(root: ts.Node): number {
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

function countTsExpectErrorComments(source: string, sf: ts.SourceFile, counts: QualityCounts): void {
  // AST-trivia extraction: the parser tokenizes strings/templates correctly
  // (unlike a raw regex or a naive scanner pass, which desyncs on template
  // substitutions), so @ts-expect-error text inside string literals or plain
  // template text is never counted, while real comments — including inside
  // template substitution expressions — are. Trailing trivia of one node and
  // leading trivia of the next share positions, so dedupe by range start.
  const commentRanges = new Map<number, ts.CommentRange>();
  const collect = (node: ts.Node): void => {
    for (const range of ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []) {
      commentRanges.set(range.pos, range);
    }
    for (const range of ts.getTrailingCommentRanges(source, node.getEnd()) ?? []) {
      commentRanges.set(range.pos, range);
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);

  for (const range of commentRanges.values()) {
    const comment = source.slice(range.pos, range.end);
    let offset = 0;
    while (true) {
      const index = comment.indexOf("@ts-expect-error", offset);
      if (index < 0) break;
      counts.tsExpectError++;
      const after = comment
        .slice(index + "@ts-expect-error".length)
        .replace(/\*\/\s*$/, "")
        .trim();
      if (!after) counts.tsExpectErrorWithoutReason++;
      offset = index + "@ts-expect-error".length;
    }
  }
}

function classifyAnyKeyword(node: ts.Node, counts: QualityCounts): void {
  const parent = node.parent;
  if (!parent) {
    counts.anyTypeReference++;
    return;
  }
  if (ts.isAsExpression(parent) && parent.type === node) return; // counted as assertionAny
  if (ts.isParameter(parent) && parent.type === node) {
    counts.anyParameter++;
    return;
  }
  if (
    (ts.isVariableDeclaration(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isPropertySignature(parent)) &&
    parent.type === node
  ) {
    counts.anyVariableOrProperty++;
    return;
  }
  if (
    (ts.isFunctionDeclaration(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isArrowFunction(parent) ||
      ts.isFunctionExpression(parent) ||
      ts.isGetAccessorDeclaration(parent) ||
      ts.isSetAccessorDeclaration(parent)) &&
    parent.type === node
  ) {
    counts.anyReturn++;
    return;
  }
  counts.anyTypeReference++;
}

/** Scan one TS/TSX source string and return exact syntax-level quality counts. */
export function scanTestQualitySource(source: string, fileName = "inline.test.ts"): QualityCounts {
  const counts = emptyQualityCounts();
  const scriptKind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, scriptKind);
  const narrowedExpressions = new Set<string>();
  const nonNullExpressions = new Set<string>();

  const walk = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.AnyKeyword) classifyAnyKeyword(node, counts);

    if (ts.isAsExpression(node)) {
      if (node.type.kind === ts.SyntaxKind.AnyKeyword) counts.assertionAny++;
      if (node.type.kind === ts.SyntaxKind.NeverKeyword) counts.assertionNever++;
      if (node.type.kind === ts.SyntaxKind.UnknownKeyword) {
        const isInnerHalfOfDouble =
          ts.isAsExpression(node.parent) && node.parent.expression === node;
        if (!isInnerHalfOfDouble) counts.assertionUnknown++;
      }
      if (
        ts.isAsExpression(node.expression) &&
        node.expression.type.kind === ts.SyntaxKind.UnknownKeyword
      ) {
        counts.unknownDoubleAssertion++;
      }
    }

    if (ts.isNonNullExpression(node)) {
      counts.nonNullAssertion++;
      const expressionText = node.expression.getText(sf).replace(/\s+/g, "");
      if (narrowedExpressions.has(expressionText)) nonNullExpressions.add(expressionText);
    }

    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === "expect") counts.expectCalls++;
      const matcher = invocationMatcher(node);
      if (matcher) {
        if (matcher.name === "toHaveBeenCalled") {
          if (matcher.negative) counts.negativeBareToHaveBeenCalled++;
          else counts.positiveBareToHaveBeenCalled++;
        } else if (matcher.name === "toHaveBeenCalledTimes") {
          counts.cardinalityOnlyInvocation++;
        } else if (
          matcher.name === "toHaveBeenCalledWith" ||
          matcher.name === "toHaveBeenNthCalledWith" ||
          matcher.name === "toHaveBeenLastCalledWith"
        ) {
          counts.argumentCheckedInvocation++;
          for (const argument of node.arguments) {
            counts.invocationAnyMatcher += countExpectAnyMatchers(argument);
          }
        } else if (matcher.name === "toBeDefined") {
          counts.toBeDefined++;
          const argument = matcher.expectCall.arguments[0];
          if (argument) narrowedExpressions.add(argument.getText(sf).replace(/\s+/g, ""));
        }
      }
    }

    if (ts.isFunctionDeclaration(node) && node.name && LOCAL_FACTORY_RE.test(node.name.text)) {
      counts.localFactoryDefinitions++;
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      LOCAL_FACTORY_RE.test(node.name.text) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      counts.localFactoryDefinitions++;
    }

    ts.forEachChild(node, walk);
  };

  countTsExpectErrorComments(source, sf, counts);
  walk(sf);
  counts.toBeDefinedRedundantNarrowing = nonNullExpressions.size;
  counts.soleToBeDefinedFile =
    counts.expectCalls > 0 && counts.expectCalls === counts.toBeDefined ? 1 : 0;
  return counts;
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

function addCounts(total: QualityCounts, file: QualityCounts): void {
  for (const key of QUALITY_COUNT_KEYS) total[key] += file[key];
}

/** Scan every TS/TSX file owned by tests/, including helper/setup/fixture modules. */
export function scanTestQualityFiles(root = join(import.meta.dirname, "..", "..", "..")): TestQualityScan {
  const testsDir = join(root, "tests");
  const files = collectTestOwnedFiles(testsDir).sort();
  const scanned: Record<string, QualityCounts> = {};
  const totals = emptyQualityCounts();

  for (const file of files) {
    const rel = relative(root, file).replaceAll("\\", "/");
    const counts = scanTestQualitySource(readFileSync(file, "utf8"), file);
    scanned[rel] = counts;
    addCounts(totals, counts);
  }

  return {
    schemaVersion: 1,
    scope: { root: "tests", fileCount: files.length },
    totals,
    files: scanned,
  };
}

/** Compare exact per-file baselines. Any mismatch is explicit and reviewable. */
export function compareQualityFileCounts(
  baselineFiles: Record<string, QualityCounts>,
  currentFiles: Record<string, QualityCounts>,
): QualityComparison {
  const increases: QualityCountChange[] = [];
  const decreases: QualityCountChange[] = [];
  const baselineNames = new Set(Object.keys(baselineFiles));
  const currentNames = new Set(Object.keys(currentFiles));
  const newFiles = [...currentNames].filter((file) => !baselineNames.has(file)).sort();
  const missingFiles = [...baselineNames].filter((file) => !currentNames.has(file)).sort();

  for (const file of [...baselineNames].filter((name) => currentNames.has(name)).sort()) {
    for (const key of QUALITY_COUNT_KEYS) {
      const before = baselineFiles[file][key];
      const after = currentFiles[file][key];
      if (after > before) increases.push({ file, key, before, after });
      else if (after < before) decreases.push({ file, key, before, after });
    }
  }

  return { increases, decreases, newFiles, missingFiles };
}
