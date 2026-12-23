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
import {
  withSourceFile,
  forEachChild,
  getLeadingCommentRanges,
  getTrailingCommentRanges,
  SyntaxKind,
  isCallExpression,
  isIdentifier,
  isPropertyAccessExpression,
  isAsExpression,
  isNonNullExpression,
  isParameterDeclaration,
  isVariableDeclaration,
  isPropertyDeclaration,
  isPropertySignatureDeclaration,
  isFunctionDeclaration,
  isMethodDeclaration,
  isArrowFunction,
  isFunctionExpression,
  isGetAccessorDeclaration,
  isSetAccessorDeclaration,
  type Node,
  type SourceFile,
  type CommentRange,
} from "./ts7ast";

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

function isExpectCall(node: Node): boolean {
  const expr = (node as { expression?: Node }).expression;
  return isCallExpression(node) && !!expr && isIdentifier(expr) && (expr as { text?: string }).text === "expect";
}

function invocationMatcher(
  node: Node,
): { name: string; negative: boolean; expectCall: Node } | null {
  const expr = (node as { expression?: Node }).expression;
  if (!expr || !isPropertyAccessExpression(expr)) return null;
  const name = (expr as { name?: { text: string } }).name?.text ?? "";
  let target = (expr as { expression?: Node }).expression as Node;
  let negative = false;
  if (target && isPropertyAccessExpression(target) && (target as { name?: { text: string } }).name?.text === "not") {
    negative = true;
    target = (target as { expression?: Node }).expression as Node;
  }
  if (!target || !isExpectCall(target)) return null;
  return { name, negative, expectCall: target };
}

/** Count expect.any / expect.anything call expressions anywhere inside an argument subtree. */
function countExpectAnyMatchers(root: Node): number {
  let found = 0;
  const visit = (node: Node): void => {
    const expr = (node as { expression?: Node }).expression;
    if (
      isCallExpression(node) &&
      expr &&
      isPropertyAccessExpression(expr) &&
      isIdentifier((expr as { expression?: Node }).expression as Node) &&
      ((expr as { expression?: { text?: string } }).expression?.text === "expect") &&
      ((expr as { name?: { text: string } }).name?.text === "any" ||
        (expr as { name?: { text: string } }).name?.text === "anything")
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

function countTsExpectErrorComments(source: string, sf: SourceFile, counts: QualityCounts): void {
  // AST-trivia extraction: the parser tokenizes strings/templates correctly
  // (unlike a raw regex or a naive scanner pass, which desyncs on template
  // substitutions), so @ts-expect-error text inside string literals or plain
  // template text is never counted, while real comments — including inside
  // template substitution expressions — are. Trailing trivia of one node and
  // leading trivia of the next share positions, so dedupe by range start.
  const commentRanges = new Map<number, CommentRange>();
  const collect = (node: Node): void => {
    for (const range of getLeadingCommentRanges(source, node.getFullStart()) ?? []) {
      commentRanges.set(range.pos, range);
    }
    for (const range of getTrailingCommentRanges(source, node.getEnd()) ?? []) {
      commentRanges.set(range.pos, range);
    }
    forEachChild(node, (child) => {
      collect(child);
      return undefined;
    });
  };
  collect(sf as unknown as Node);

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

function classifyAnyKeyword(node: Node, counts: QualityCounts): void {
  const parent = (node as { parent?: Node }).parent;
  if (!parent) {
    counts.anyTypeReference++;
    return;
  }
  const parentType = (parent as { type?: Node }).type;
  if (isAsExpression(parent) && parentType === node) return; // counted as assertionAny
  if (isParameterDeclaration(parent) && parentType === node) {
    counts.anyParameter++;
    return;
  }
  if (
    (isVariableDeclaration(parent) ||
      isPropertyDeclaration(parent) ||
      isPropertySignatureDeclaration(parent)) &&
    parentType === node
  ) {
    counts.anyVariableOrProperty++;
    return;
  }
  if (
    (isFunctionDeclaration(parent) ||
      isMethodDeclaration(parent) ||
      isArrowFunction(parent) ||
      isFunctionExpression(parent) ||
      isGetAccessorDeclaration(parent) ||
      isSetAccessorDeclaration(parent)) &&
    parentType === node
  ) {
    counts.anyReturn++;
    return;
  }
  counts.anyTypeReference++;
}

/**
 * Scan one TS/TSX source string and return exact syntax-level quality counts.
 * Async — the TS7 worker protocol is async-only under Bun; the walk itself
 * runs synchronously inside the lease scope.
 */
export async function scanTestQualitySource(source: string, fileName = "inline.test.ts"): Promise<QualityCounts> {
  return withSourceFile(fileName, source, (sf) => scanTestQualityAst(source, sf));
}

/** Synchronous walk over an already-parsed source file — shared by the batch scanner. */
export function scanTestQualityAst(source: string, sf: SourceFile): QualityCounts {
  const counts = emptyQualityCounts();
  const narrowedExpressions = new Set<string>();
  const nonNullExpressions = new Set<string>();

  const walk = (node: Node): void => {
    if (node.kind === SyntaxKind.AnyKeyword) classifyAnyKeyword(node, counts);

    if (isAsExpression(node)) {
      const typeNode = (node as { type?: Node }).type;
      const exprNode = (node as { expression?: Node }).expression;
      if (typeNode?.kind === SyntaxKind.AnyKeyword) counts.assertionAny++;
      if (typeNode?.kind === SyntaxKind.NeverKeyword) counts.assertionNever++;
      if (typeNode?.kind === SyntaxKind.UnknownKeyword) {
        const parent = (node as { parent?: Node }).parent;
        const isInnerHalfOfDouble =
          !!parent && isAsExpression(parent) && (parent as { expression?: Node }).expression === node;
        if (!isInnerHalfOfDouble) counts.assertionUnknown++;
      }
      if (
        exprNode &&
        isAsExpression(exprNode) &&
        (exprNode as { type?: Node }).type?.kind === SyntaxKind.UnknownKeyword
      ) {
        counts.unknownDoubleAssertion++;
      }
    }

    if (isNonNullExpression(node)) {
      counts.nonNullAssertion++;
      const inner = (node as { expression?: Node }).expression;
      const expressionText = inner?.getText().replace(/\s+/g, "") ?? "";
      if (narrowedExpressions.has(expressionText)) nonNullExpressions.add(expressionText);
    }

    if (isCallExpression(node)) {
      const callee = (node as { expression?: Node }).expression;
      if (callee && isIdentifier(callee) && (callee as { text?: string }).text === "expect") counts.expectCalls++;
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
          for (const argument of (node as never as { arguments?: Node[] }).arguments ?? []) {
            counts.invocationAnyMatcher += countExpectAnyMatchers(argument);
          }
        } else if (matcher.name === "toBeDefined") {
          counts.toBeDefined++;
          const argument = (matcher.expectCall as never as { arguments?: Node[] }).arguments?.[0];
          if (argument) narrowedExpressions.add(argument.getText().replace(/\s+/g, ""));
        }
      }
    }

    if (isFunctionDeclaration(node)) {
      const fnName = (node as { name?: Node }).name;
      if (fnName && LOCAL_FACTORY_RE.test((fnName as { text?: string }).text ?? "")) {
        counts.localFactoryDefinitions++;
      }
    }
    if (isVariableDeclaration(node)) {
      const declName = (node as { name?: Node }).name;
      const init = (node as { initializer?: Node }).initializer;
      if (
        declName &&
        isIdentifier(declName) &&
        LOCAL_FACTORY_RE.test((declName as { text?: string }).text ?? "") &&
        init &&
        (isArrowFunction(init) || isFunctionExpression(init))
      ) {
        counts.localFactoryDefinitions++;
      }
    }

    forEachChild(node, (child) => {
      walk(child);
      return undefined;
    });
  };

  countTsExpectErrorComments(source, sf, counts);
  walk(sf as unknown as Node);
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
export async function scanTestQualityFiles(root = join(import.meta.dirname, "..", "..", "..")): Promise<TestQualityScan> {
  const testsDir = join(root, "tests");
  const files = collectTestOwnedFiles(testsDir).sort();
  const scanned: Record<string, QualityCounts> = {};
  const totals = emptyQualityCounts();

  for (const file of files) {
    const rel = relative(root, file).replaceAll("\\", "/");
    const text = readFileSync(file, "utf8");
    const counts = await withSourceFile(file, text, (sf) => scanTestQualityAst(text, sf));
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
