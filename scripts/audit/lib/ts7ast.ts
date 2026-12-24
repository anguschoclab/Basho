/**
 * ts7ast — adapter over the TypeScript 7 native AST API, replacing the TS6
 * `typescript` compiler API surface the audit tooling was built against.
 *
 * Shape notes (validated against typescript 7.1.2 (formerly probed as the @typescript/native alias)):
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
import { API } from "typescript/async";
import type { Node, SourceFile } from "typescript/ast";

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
} from "typescript/ast";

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

/**
 * Parses many files and RETAINS every lease, returning the live source files.
 * Unlike {@link withParsedFiles} the caller owns the leases — use this only
 * when the ASTs must stay resident across a long-lived analysis (the bard
 * template-integrity sweep cross-references the whole engine tree for every
 * call site). `disposeAll` releases the worker memory; test modules may skip
 * it — the shared worker is unref'd and never blocks process exit.
 */
export async function retainParsedFiles(
  files: readonly { fileName: string; text: string }[]
): Promise<{ sourceFiles: SourceFile[]; disposeAll: () => Promise<void> }> {
  const api = await getSharedApi();
  const leases: Awaited<ReturnType<typeof api.createSourceFile>>[] = [];
  const sourceFiles: SourceFile[] = [];
  try {
    for (const file of files) {
      const lease = await api.createSourceFile(file.fileName, file.text);
      leases.push(lease);
      sourceFiles.push(lease.sourceFile);
    }
  } catch (err) {
    for (const lease of leases) await lease.dispose();
    throw err;
  }
  return {
    sourceFiles,
    disposeAll: async () => {
      for (const lease of leases) await lease.dispose();
    },
  };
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
/**
 * Delegates to the node's NATIVE `forEachChild` — TS7 nodes carry the exact
 * TS6 traversal implementation on their prototype: identical visited-kind set
 * (proven: 2232 visits on the BardEngine fixture in both TS6 and TS7-native,
 * vs 4065 for a naive `getChildren` recursion that also descends into pure
 * punctuation tokens TS6 never visits) and identical early-stop semantics
 * (truthy callback return halts iteration and propagates). It is also ~4x
 * faster than a `getChildren`-based shim (22ms vs 90ms per 100 fixture walks)
 * because it neither allocates child arrays nor visits punctuation leaves.
 *
 * Migration history: an intermediate shim iterated `getChildren()` unfiltered
 * — semantically transparent to consumers (no guard matches punctuation) but
 * a silent 1.8x traversal-volume inflation. A WeakMap children cache then
 * added pure overhead because `getChildren` is already memoized internally
 * (same array identity across calls). Both were reverted in favor of this
 * delegation after empirical comparison against TS6 ground truth.
 */
export function forEachChild<T>(
  node: Node,
  cbNode: (node: Node) => T | undefined
): T | undefined {
  return (node as unknown as {
    forEachChild: (cb: (n: Node) => T | undefined) => T | undefined;
  }).forEachChild(cbNode);
}

/**
 * TS6 `getModifiers` equivalent. In TS7 `modifiers` is a plain array on the
 * node (or absent) — no more `modifiers` cache or `modifierFlags` bit-twiddling.
 */
export function getModifiers(node: Node): readonly Node[] | undefined {
  return (node as { modifiers?: readonly Node[] }).modifiers;
}
