/**
 * ts7ast — adapter over the TypeScript 7 native AST API, replacing the TS6
 * `typescript` compiler API surface the audit tooling was built against.
 *
 * Shape notes (validated against @typescript/native 7.1.2):
 * - Parsing is async: `api.createSourceFile` returns a Promise of a
 *   RetainedSourceFile — `{ sourceFile, dispose() }`. Disposal is mandatory;
 *   the adapter scopes every lease to its callback.
 * - Nodes are full-featured: getText/getStart/getEnd/getFullStart/getChildren,
 *   `parent` pointers, `modifiers` as a plain array. No wrapper layer needed.
 * - `forEachChild` does not exist in TS7. The shim below iterates
 *   `node.getChildren()` filtered to real AST nodes (kind >= FirstNode),
 *   which excludes tokens but includes the SyntaxList modifier wrappers —
 *   recursion therefore reaches the same node set TS6's forEachChild visited.
 * - A single API worker is shared process-wide. The spawned worker is unref'd
 *   so it never holds the host process open; `closeTs7Api()` is available for
 *   scripts that want deterministic teardown.
 *
 * Contract: tests/unit/audit/ts7ast.test.ts pins every exported facility.
 */
import { API } from "@typescript/native/async";
import type { Node, SourceFile } from "@typescript/native/ast";

// ---------------------------------------------------------------------------
// Pure re-exports — guards and utilities are signature-compatible with TS6.
// ---------------------------------------------------------------------------
export {
  SyntaxKind,
  getLeadingCommentRanges,
  getTrailingCommentRanges,
  getJSDocTags,
  getAllJSDocTags,
  getJSDocParameterTags,
  isCallExpression,
  isVariableStatement,
  isVariableDeclaration,
  isFunctionDeclaration,
  isFunctionExpression,
  isArrowFunction,
  isMethodDeclaration,
  isParameterDeclaration,
  isPropertySignatureDeclaration,
  isPropertyAssignment,
  isAsExpression,
  isNonNullExpression,
  isIdentifier,
  isStringLiteral,
  isImportDeclaration,
  isExportDeclaration,
  isExportAssignment,
  isNamedExports,
  isNamedImports,
  isNamespaceImport,
  isNamespaceExport,
  canHaveModifiers,
  isClassDeclaration,
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  isEnumDeclaration,
  isModuleDeclaration,
  isObjectLiteralExpression,
  isArrayLiteralExpression,
  isTemplateLiteral,
  isNoSubstitutionTemplateLiteral,
  isPropertyAccessExpression,
  isElementAccessExpression,
  isBinaryExpression,
  isConditionalExpression,
  isAwaitExpression,
  isAssertionExpression,
  isParenthesizedExpression,
  isSpreadElement,
  isReturnStatement,
  isBlock,
  isSourceFile,
  isCaseClause,
  isDefaultClause,
  isClassExpression,
  isConstructorDeclaration,
  isDoStatement,
  isForInStatement,
  isForOfStatement,
  isForStatement,
  isGetAccessorDeclaration,
  isSetAccessorDeclaration,
  isIfStatement,
  isJsxExpression,
  isLiteralTypeNode,
  isModuleBlock,
  isNewExpression,
  isNumericLiteral,
  isObjectBindingPattern,
  isParenthesizedTypeNode,
  isPropertyDeclaration,
  isSatisfiesExpression,
  isShorthandPropertyAssignment,
  isSpreadAssignment,
  isSwitchStatement,
  isTemplateExpression,
  isTypeLiteralNode,
  isTypeReferenceNode,
  isUnionTypeNode,
  isWhileStatement,
  type Node,
  type SourceFile,
  type Modifier,
  type CommentRange,
  type JSDocTag,
  type Identifier,
  type Statement,
} from "@typescript/native/ast";

// ---------------------------------------------------------------------------
// Shared API worker with lease hygiene.
// ---------------------------------------------------------------------------

let sharedApi: API | null = null;
let sharedApiInit: Promise<API> | null = null;

interface Unrefable {
  unref?: () => void;
}

/** Unref the worker child process + its stdio so it cannot hold the host open. */
function unrefWorker(api: API): void {
  const client = (api as unknown as { client?: { process?: Unrefable & { stdin?: Unrefable; stdout?: Unrefable; stderr?: Unrefable } } }).client;
  const proc = client?.process;
  if (!proc?.unref) return;
  proc.unref();
  proc.stdin?.unref?.();
  proc.stdout?.unref?.();
  proc.stderr?.unref?.();
}

async function getSharedApi(): Promise<API> {
  if (sharedApi) return sharedApi;
  if (!sharedApiInit) {
    sharedApiInit = (async () => {
      const api = new API();
      // Force the worker to spawn so the unref below lands on a live process.
      const warmup = await api.createSourceFile("__ts7ast_warmup__.ts", "");
      await warmup.dispose();
      unrefWorker(api);
      sharedApi = api;
      return api;
    })();
  }
  return sharedApiInit;
}

/**
 * Closes the shared API worker. Scripts should call this before exit for
 * deterministic teardown; tests may rely on the unref'd worker instead.
 */
export async function closeTs7Api(): Promise<void> {
  const api = sharedApi;
  sharedApi = null;
  sharedApiInit = null;
  if (api) await api.close();
}

// ---------------------------------------------------------------------------
// Scoped parsing entry points — every lease is disposed inside the scope.
// ---------------------------------------------------------------------------

/**
 * Parses `text` as `fileName` (the extension selects the script kind — use
 * `.tsx` for JSX sources) and runs `cb` against the source file. The parse
 * lease is disposed when the callback completes, even if it throws.
 */
export async function withSourceFile<T>(
  fileName: string,
  text: string,
  cb: (sf: SourceFile) => T | Promise<T>
): Promise<T> {
  const api = await getSharedApi();
  const lease = await api.createSourceFile(fileName, text);
  try {
    return await cb(lease.sourceFile);
  } finally {
    await lease.dispose();
  }
}

/**
 * Parses many files and collects per-file callback results, disposing each
 * lease as it completes. Files are parsed sequentially — the worker is a
 * single process and parallel RPCs would serialize anyway.
 */
export async function withParsedFiles<T>(
  files: readonly { fileName: string; text: string }[],
  cb: (sf: SourceFile, file: { fileName: string; text: string }) => T | Promise<T>
): Promise<T[]> {
  const results: T[] = [];
  for (const file of files) {
    results.push(await withSourceFile(file.fileName, file.text, (sf) => cb(sf, file)));
  }
  return results;
}

// ---------------------------------------------------------------------------
// TS6 compatibility shims.
// ---------------------------------------------------------------------------

/**
 * Visits the direct children of `node`, mirroring TS6 `forEachChild` traversal
 * semantics. Two deliberate deviations from a naive kind filter, both required
 * for behavioral parity:
 *
 *  1. Keyword type nodes MUST be visited: `any`/`never`/`unknown` type positions
 *     are AST nodes whose kinds sit inside the token range (AnyKeyword = 132 <
 *     LastToken = 166). Filtering by kind silently drops them — the quality
 *     scanner's any-census depends on reaching them.
 *  2. Punctuation/operator tokens ARE visited here where TS6 never reached
 *     them. They are childless leaves that match no consumer's node-kind
 *     logic, so the traversal result is identical — and the SyntaxList
 *     modifiers wrapper means recursion reaches modifiers exactly as before.
 *
 * Iteration stops early when the callback returns a truthy value, which is
 * then returned — same contract as TS6.
 */
export function forEachChild<T>(
  node: Node,
  cbNode: (node: Node) => T | undefined
): T | undefined {
  for (const child of node.getChildren()) {
    const result = cbNode(child);
    if (result) return result;
  }
  return undefined;
}

/**
 * TS6 `getModifiers` equivalent. In TS7 `modifiers` is a plain array on the
 * node (or absent) — no more `modifiers` cache or `modifierFlags` bit-twiddling.
 */
export function getModifiers(node: Node): readonly Node[] | undefined {
  return (node as { modifiers?: readonly Node[] }).modifiers;
}
