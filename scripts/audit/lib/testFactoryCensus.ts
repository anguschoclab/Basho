/**
 * AST-level census of test-suite entity factories.
 *
 * Classifies every factory-shaped definition in tests/ — canonical
 * infrastructure, true file-local duplicates, legitimate custom factories,
 * and thin wrappers over canonical factories — plus exact import/call usage
 * of the two canonical factory sources. Deliberately typechecker-free like
 * the quality scanner: counts are exact syntactic facts feeding the factory
 * architecture decision, not judgments about any particular file.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  withSourceFile,
  forEachChild,
  isArrayLiteralExpression,
  isArrowFunction,
  isAsExpression,
  isBlock,
  isCallExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isIdentifier,
  isImportDeclaration,
  isMethodDeclaration,
  isNamedImports,
  isNewExpression,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isReturnStatement,
  isSpreadAssignment,
  isStringLiteral,
  isVariableDeclaration,
  isVariableStatement,
  SyntaxKind,
  type Node,
  type SourceFile,
} from "./ts7ast";

// TS7 node access helpers — see invocationAssertions.ts for the same pattern.
// Guards are not null-safe; always null-check before calling.
type MaybeNode = Node | undefined;
function prop(node: MaybeNode, key: string): MaybeNode {
  return node ? (node as unknown as Record<string, MaybeNode>)[key] : undefined;
}
function argsOf(node: MaybeNode): Node[] {
  return (node as unknown as { arguments?: Node[] })?.arguments ?? [];
}
function paramsOf(node: MaybeNode): Node[] {
  return (node as unknown as { parameters?: Node[] })?.parameters ?? [];
}
function textOf(node: MaybeNode): string {
  return (node as unknown as { text?: string })?.text ?? "";
}
function exprOf(node: MaybeNode): MaybeNode {
  return prop(node, "expression");
}
function nameNodeOf(node: MaybeNode): MaybeNode {
  return prop(node, "name");
}
function bodyOf(node: MaybeNode): MaybeNode {
  return prop(node, "body");
}
function modifiersOf(node: MaybeNode): readonly Node[] {
  return (node as unknown as { modifiers?: readonly Node[] })?.modifiers ?? [];
}

export type FactoryKind =
  | "function-declaration"
  | "arrow-variable"
  | "function-expression-variable"
  | "object-method";

export interface LocalFactoryInfo {
  name: string;
  kind: FactoryKind;
  line: number;
  exported: boolean;
  /** In the canonical factory-name set policed by factoryDiscipline. */
  exactName: boolean;
  /** Body is a single return forwarding to a canonical factory call. */
  wrapper: boolean;
  hasOverridesParam: boolean;
  spreadsOverrides: boolean;
  entityType: string;
}

export interface FileFactoryCensus {
  file: string;
  isCanonicalInfrastructure: boolean;
  localFactories: LocalFactoryInfo[];
  mockFactoryImported: boolean;
  mockFactoryCalls: number;
  engineUtilsImported: boolean;
  engineUtilsFactoryCalls: number;
}

export interface AllowlistCensusEntry {
  file: string;
  stale: boolean;
}

export interface FactoryCensusReport {
  schemaVersion: 1;
  totals: {
    fileCount: number;
    localFactoryDefinitions: number;
    filesWithLocalFactories: number;
    mockFactoryConsumers: number;
    engineUtilsConsumers: number;
    bothConsumers: number;
  };
  files: Record<string, FileFactoryCensus>;
  allowlist: {
    entries: AllowlistCensusEntry[];
    staleCount: number;
  };
}

/** Exact-name factory set — mirrors the scanner's LOCAL_FACTORY_RE names. */
const FACTORY_NAMES = new Set([
  "makeWorld", "makeRikishi", "makeHeya", "mockRikishi", "mockHeya",
  "makeMockWorld", "makeMockHeya", "makeMockRikishi", "createMockWorld",
  "createMockRikishi", "createMockHeya", "createWorld", "createRikishi",
  "createHeya", "makeOyakata", "mockOyakata", "createOyakata", "makeBasho",
  "mockBasho", "createBasho", "makeCandidate", "mockCandidate", "createCandidate",
  "makeProspect", "mockProspect", "createProspect", "makeSponsor", "mockSponsor",
  "createSponsor", "makeStable", "mockStable", "createStable", "makeStaff",
  "mockStaff", "createStaff", "makeGyoji", "mockGyoji", "createGyoji",
  "makeMatch", "makeBout",
]);

/** Canonical engine/utils factory exports (tests/unit/engine/utils.ts). */
const ENGINE_UTILS_FACTORIES = new Set([
  "mockEngineEvent", "mockBashoResult", "mockBoutResult", "mockCareerSnapshot",
  "mockRikishi", "makeMockHeya", "mockOyakata", "mockRetiredSummary",
  "makeMockWorld", "makeMockBasho", "mockHeyaBrandIdentity", "mockHeyaWithBrand",
  "mockKeshoMawashi", "mockYokozunaTsuna", "mockRikishiWithKesho",
  "makeMockWorldWithBrands", "mockPerceptionSnapshot", "mockRikishiPerception",
  "mockTalentPoolState",
]);

const CANONICAL_INFRASTRUCTURE_FILES = new Set([
  // the unified migration target — THE canonical factory infrastructure
  "tests/helpers/utils/factoryCore.ts",
  "tests/helpers/utils/fixtureOverrides.ts",
]);

function inferEntityType(name: string): string {
  let rest = name.replace(/^(?:make|mock|create)/, "");
  rest = rest.replace(/^Mock/, "");
  return rest.length > 0 ? rest[0].toLowerCase() + rest.slice(1) : name;
}

function statementsOf(node: MaybeNode): Node[] {
  return (node as unknown as { statements?: Node[] })?.statements ?? [];
}

/** True when the function body is a single return of a canonical factory call. */
function isWrapperBody(body: MaybeNode): boolean {
  if (!body || !isBlock(body)) return false;
  if (statementsOf(body).length !== 1) return false;
  const statement = statementsOf(body)[0];
  if (!isReturnStatement(statement) || !exprOf(statement)) return false;
  let expr = exprOf(statement) as Node;
  // Unwrap trivial parenthesized/as-wrapped returns
  while (isParenthesizedExpression(expr) || isAsExpression(expr)) expr = exprOf(expr) as Node;
  if (!isCallExpression(expr)) return false;
  const callee = exprOf(expr);
  if (callee && isIdentifier(callee) && ENGINE_UTILS_FACTORIES.has(textOf(callee))) return true;
  if (
    callee &&
    isPropertyAccessExpression(callee) &&
    !!exprOf(callee) &&
    isIdentifier(exprOf(callee) as Node) &&
    textOf(exprOf(callee)) === "MockFactory"
  ) {
    return true;
  }
  return false;
}

function overridesShape(
  params: readonly Node[],
  body: MaybeNode,
): { hasOverridesParam: boolean; spreadsOverrides: boolean } {
  const hasOverridesParam = params.some((p) => {
    const n = nameNodeOf(p);
    return !!n && isIdentifier(n) && /overrides?/i.test(textOf(n));
  });
  let spreadsOverrides = false;
  if (body) {
    const visit = (node: Node): void => {
      const expr = exprOf(node);
      if (
        isSpreadAssignment(node) &&
        expr &&
        isIdentifier(expr) &&
        /overrides?/i.test(textOf(expr))
      ) {
        spreadsOverrides = true;
      }
      forEachChild(node, (child) => {
        visit(child);
        return undefined;
      });
    };
    visit(body);
  }
  return { hasOverridesParam, spreadsOverrides };
}

/** Scan one TS/TSX source string and classify its factory-shaped definitions. Async — TS7 worker protocol. */
export async function censusFactorySource(source: string, fileName = "inline.test.ts"): Promise<FileFactoryCensus> {
  return withSourceFile(fileName, source, (sf) => censusFactorySourceAst(sf, fileName));
}

/** Synchronous scan over an already-parsed source file. SEMANTIC CHANGE from
 * the TS6 version: TS6 exposed parseDiagnostics and this scanner threw on
 * unparseable input. TS7's quick-parse API has no diagnostic surface, and no
 * reliable in-tree proxy exists — zero-width node detection misfires because
 * valid TypeScript legitimately contains zero-width nodes (array-destructuring
 * elisions are zero-width BindingElements) plus TS7 materializes spurious
 * zero-width JSDoc-node artifacts. Investigated and rejected in the zero-TS6
 * migration. Broken input now yields best-effort partial results instead of a
 * hard error. This is safe in practice: every scanned file is a test file that
 * must parse cleanly for vitest to execute it, so corruption fails loudly
 * upstream long before the census runs. */
export function censusFactorySourceAst(sf: SourceFile, fileName = "inline.test.ts"): FileFactoryCensus {
  const normalizedFile = fileName.replaceAll("\\", "/");
  const isCanonicalInfrastructure = CANONICAL_INFRASTRUCTURE_FILES.has(normalizedFile);
  const localFactories: LocalFactoryInfo[] = [];
  let mockFactoryImported = false;
  let mockFactoryCalls = 0;
  let engineUtilsImported = false;
  let engineUtilsFactoryCalls = 0;
  const importedEngineFactoryNames = new Set<string>();

  // Pass 1: imports (needed before call classification).
  for (const statement of sf.statements as unknown as Node[]) {
    const moduleSpecifier = prop(statement, "moduleSpecifier");
    if (!isImportDeclaration(statement) || !moduleSpecifier || !isStringLiteral(moduleSpecifier)) continue;
    const specifier = textOf(moduleSpecifier);
    const clause = prop(statement, "importClause");
    if (!clause) continue;
    const namedBindings = prop(clause, "namedBindings");
    const elements = (namedBindings && isNamedImports(namedBindings))
      ? ((namedBindings as unknown as { elements?: Node[] }).elements ?? [])
      : [];

    if (/MockFactory$/.test(specifier)) {
      if (elements.some((el) => textOf(nameNodeOf(el)) === "MockFactory")) {
        mockFactoryImported = true;
      }
    }
    const isEngineUtilsPath =
      specifier.includes("engine/utils") ||
      specifier === "./utils" ||
      specifier.endsWith("/utils") ||
      specifier === "../utils";
    if (isEngineUtilsPath) {
      for (const el of elements) {
        // import { x as y } — the local binding is el.name, the original is el.propertyName
        const propertyName = prop(el, "propertyName");
        const original = propertyName ? textOf(propertyName) : textOf(nameNodeOf(el));
        if (ENGINE_UTILS_FACTORIES.has(original)) {
          importedEngineFactoryNames.add(textOf(nameNodeOf(el)));
          engineUtilsImported = true;
        }
      }
    }
  }

  const recordFactory = (
    name: string,
    kind: FactoryKind,
    node: Node,
    exported: boolean,
    params: readonly Node[],
    body: MaybeNode,
  ): void => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const shape = overridesShape(params, body);
    localFactories.push({
      name,
      kind,
      line,
      exported,
      exactName: FACTORY_NAMES.has(name),
      wrapper: isWrapperBody(body),
      hasOverridesParam: shape.hasOverridesParam,
      spreadsOverrides: shape.spreadsOverrides,
      entityType: inferEntityType(name),
    });
  };

  const walk = (node: Node): void => {
    if (!isCanonicalInfrastructure) {
      const nodeName = nameNodeOf(node);
      if (isFunctionDeclaration(node) && nodeName) {
        const name = textOf(nodeName);
        const exported = modifiersOf(node).some((m) => m.kind === SyntaxKind.ExportKeyword);
        const body = bodyOf(node);
        if (FACTORY_NAMES.has(name) || isWrapperBody(body)) {
          recordFactory(name, "function-declaration", node, exported, paramsOf(node), body);
        }
      }
      const initializer = prop(node, "initializer");
      if (isVariableDeclaration(node) && nodeName && isIdentifier(nodeName) && initializer) {
        const name = textOf(nodeName);
        const isArrow = isArrowFunction(initializer);
        const isFnExpr = isFunctionExpression(initializer);
        if ((isArrow || isFnExpr) && (FACTORY_NAMES.has(name) || isWrapperBody(bodyOf(initializer)))) {
          const parent = (node as unknown as { parent?: Node }).parent;
          const grandparent = parent ? (parent as unknown as { parent?: Node }).parent : undefined;
          const exported = grandparent && isVariableStatement(grandparent)
            ? modifiersOf(grandparent).some((m) => m.kind === SyntaxKind.ExportKeyword)
            : false;
          recordFactory(
            name,
            isArrow ? "arrow-variable" : "function-expression-variable",
            node,
            exported,
            paramsOf(initializer),
            bodyOf(initializer),
          );
        }
      }
      if (isMethodDeclaration(node) && nodeName && isIdentifier(nodeName) && FACTORY_NAMES.has(textOf(nodeName))) {
        recordFactory(textOf(nodeName), "object-method", node, false, paramsOf(node), bodyOf(node));
      }
    }

    if (isCallExpression(node)) {
      const callee = exprOf(node);
      const calleeExpr = exprOf(callee);
      if (
        callee &&
        isPropertyAccessExpression(callee) &&
        calleeExpr &&
        isIdentifier(calleeExpr) &&
        textOf(calleeExpr) === "MockFactory" &&
        textOf(nameNodeOf(callee)).startsWith("create")
      ) {
        mockFactoryCalls++;
      }
      if (callee && isIdentifier(callee) && importedEngineFactoryNames.has(textOf(callee))) {
        engineUtilsFactoryCalls++;
      }
    }

    forEachChild(node, (child) => {
      walk(child);
      return undefined;
    });
  };
  walk(sf as unknown as Node);

  localFactories.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));

  return {
    file: normalizedFile,
    isCanonicalInfrastructure,
    localFactories,
    mockFactoryImported,
    mockFactoryCalls,
    engineUtilsImported,
    engineUtilsFactoryCalls,
  };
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

/** Extract the factoryDiscipline allowlist entries straight from the gate's AST. Async — TS7 worker protocol. */
export async function extractFactoryDisciplineAllowlist(root: string): Promise<string[]> {
  const gatePath = join(root, "tests/unit/meta/factoryDiscipline.test.ts");
  const source = readFileSync(gatePath, "utf8");
  return withSourceFile(gatePath, source, (sf) => {
    const entries: string[] = [];
    const walk = (node: Node): void => {
      const nodeName = nameNodeOf(node);
      const initializer = prop(node, "initializer");
      const initArgs = argsOf(initializer);
      if (
        isVariableDeclaration(node) &&
        nodeName &&
        isIdentifier(nodeName) &&
        textOf(nodeName) === "ALLOWED_LOCAL_FACTORIES" &&
        initializer &&
        isNewExpression(initializer) &&
        initArgs.length === 1
      ) {
        const arg = initArgs[0];
        if (isArrayLiteralExpression(arg)) {
          for (const el of (arg as unknown as { elements?: Node[] }).elements ?? []) {
            if (isStringLiteral(el)) entries.push(textOf(el));
          }
        }
      }
      forEachChild(node, (child) => {
        walk(child);
        return undefined;
      });
    };
    walk(sf as unknown as Node);
    return entries;
  });
}

/** Census every TS/TSX file owned by tests/ and cross-reference the allowlist. */
export async function censusTestFiles(root = join(import.meta.dirname, "..", "..", "..")): Promise<FactoryCensusReport> {
  const testsDir = join(root, "tests");
  const filePaths = collectTestOwnedFiles(testsDir).sort();
  const files: Record<string, FileFactoryCensus> = {};

  for (const filePath of filePaths) {
    const rel = relative(root, filePath).replaceAll("\\", "/");
    files[rel] = await censusFactorySource(readFileSync(filePath, "utf8"), rel);
  }

  const allowlistRaw = await extractFactoryDisciplineAllowlist(root);
  const entries: AllowlistCensusEntry[] = allowlistRaw.sort().map((entry) => {
    const rel = `tests/${entry}`;
    const census = files[rel];
    const stale = !census || census.localFactories.filter((f) => FACTORY_NAMES.has(f.name)).length === 0;
    return { file: entry, stale };
  });

  const totals = {
    fileCount: filePaths.length,
    localFactoryDefinitions: 0,
    filesWithLocalFactories: 0,
    mockFactoryConsumers: 0,
    engineUtilsConsumers: 0,
    bothConsumers: 0,
  };
  for (const census of Object.values(files)) {
    totals.localFactoryDefinitions += census.localFactories.length;
    if (census.localFactories.length > 0) totals.filesWithLocalFactories++;
    const usesMock = census.mockFactoryImported || census.mockFactoryCalls > 0;
    const usesUtils = census.engineUtilsImported || census.engineUtilsFactoryCalls > 0;
    if (usesMock) totals.mockFactoryConsumers++;
    if (usesUtils) totals.engineUtilsConsumers++;
    if (usesMock && usesUtils) totals.bothConsumers++;
  }

  return {
    schemaVersion: 1,
    totals,
    files,
    allowlist: { entries, staleCount: entries.filter((e) => e.stale).length },
  };
}
