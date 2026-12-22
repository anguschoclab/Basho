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
import ts from "typescript";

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
  // sunset legacy facades — zero remaining consumers, pending deletion
  // (docs/audit/test-factory-architecture-decision.md); retained here so the
  // census does not misclassify their internals as local factories while
  // they await the deletion wave
  "tests/helpers/utils/MockFactory.ts",
  "tests/unit/engine/utils.ts",
]);

function inferEntityType(name: string): string {
  let rest = name.replace(/^(?:make|mock|create)/, "");
  rest = rest.replace(/^Mock/, "");
  return rest.length > 0 ? rest[0].toLowerCase() + rest.slice(1) : name;
}

/** True when the function body is a single return of a canonical factory call. */
function isWrapperBody(body: ts.ConciseBody | undefined, sf: ts.SourceFile): boolean {
  if (!body || !ts.isBlock(body)) return false;
  if (body.statements.length !== 1) return false;
  const statement = body.statements[0];
  if (!ts.isReturnStatement(statement) || !statement.expression) return false;
  let expr: ts.Expression = statement.expression;
  // Unwrap trivial parenthesized/as-wrapped returns
  while (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr)) expr = expr.expression;
  if (!ts.isCallExpression(expr)) return false;
  const callee = expr.expression;
  if (ts.isIdentifier(callee) && ENGINE_UTILS_FACTORIES.has(callee.text)) return true;
  if (
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === "MockFactory"
  ) {
    return true;
  }
  void sf;
  return false;
}

function overridesShape(
  params: ts.NodeArray<ts.ParameterDeclaration>,
  body: ts.ConciseBody | undefined,
  sf: ts.SourceFile,
): { hasOverridesParam: boolean; spreadsOverrides: boolean } {
  const hasOverridesParam = params.some((p) => ts.isIdentifier(p.name) && /overrides?/i.test(p.name.text));
  let spreadsOverrides = false;
  if (body) {
    const visit = (node: ts.Node): void => {
      if (
        ts.isSpreadAssignment(node) &&
        ts.isIdentifier(node.expression) &&
        /overrides?/i.test(node.expression.text)
      ) {
        spreadsOverrides = true;
      }
      ts.forEachChild(node, visit);
    };
    visit(body);
  }
  void sf;
  return { hasOverridesParam, spreadsOverrides };
}

/** Scan one TS/TSX source string and classify its factory-shaped definitions. */
export function censusFactorySource(source: string, fileName = "inline.test.ts"): FileFactoryCensus {
  const scriptKind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, scriptKind);
  // parseDiagnostics is populated at runtime by createSourceFile but is not
  // part of the public SourceFile type surface in modern TypeScript.
  const parseDiagnostics = (sf as unknown as { parseDiagnostics: readonly ts.Diagnostic[] })
    .parseDiagnostics;
  if (parseDiagnostics.length > 0) {
    const first = parseDiagnostics[0];
    throw new Error(
      `testFactoryCensus: unparseable input ${fileName}: ${ts.flattenDiagnosticMessageText(first.messageText, " ")}`,
    );
  }

  const normalizedFile = fileName.replaceAll("\\", "/");
  const isCanonicalInfrastructure = CANONICAL_INFRASTRUCTURE_FILES.has(normalizedFile);
  const localFactories: LocalFactoryInfo[] = [];
  let mockFactoryImported = false;
  let mockFactoryCalls = 0;
  let engineUtilsImported = false;
  let engineUtilsFactoryCalls = 0;
  const importedEngineFactoryNames = new Set<string>();

  // Pass 1: imports (needed before call classification).
  for (const statement of sf.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;
    const clause = statement.importClause;
    if (!clause) continue;

    if (/MockFactory$/.test(specifier)) {
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        if (clause.namedBindings.elements.some((el) => el.name.text === "MockFactory")) {
          mockFactoryImported = true;
        }
      }
    }
    const isEngineUtilsPath =
      specifier.includes("engine/utils") ||
      specifier === "./utils" ||
      specifier.endsWith("/utils") ||
      specifier === "../utils";
    if (isEngineUtilsPath && clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const el of clause.namedBindings.elements) {
        // import { x as y } — the local binding is el.name, the original is el.propertyName
        const original = el.propertyName?.text ?? el.name.text;
        if (ENGINE_UTILS_FACTORIES.has(original)) {
          importedEngineFactoryNames.add(el.name.text);
          engineUtilsImported = true;
        }
      }
    }
  }

  const recordFactory = (
    name: string,
    kind: FactoryKind,
    node: ts.Node,
    exported: boolean,
    params: ts.NodeArray<ts.ParameterDeclaration>,
    body: ts.ConciseBody | undefined,
  ): void => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    const shape = overridesShape(params, body, sf);
    localFactories.push({
      name,
      kind,
      line,
      exported,
      exactName: FACTORY_NAMES.has(name),
      wrapper: isWrapperBody(body, sf),
      hasOverridesParam: shape.hasOverridesParam,
      spreadsOverrides: shape.spreadsOverrides,
      entityType: inferEntityType(name),
    });
  };

  const walk = (node: ts.Node): void => {
    if (!isCanonicalInfrastructure) {
      if (ts.isFunctionDeclaration(node) && node.name) {
        const name = node.name.text;
        const exported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
        if (FACTORY_NAMES.has(name)) {
          recordFactory(name, "function-declaration", node, exported, node.parameters, node.body);
        } else if (isWrapperBody(node.body, sf)) {
          recordFactory(name, "function-declaration", node, exported, node.parameters, node.body);
        }
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        const name = node.name.text;
        const isArrow = ts.isArrowFunction(node.initializer);
        const isFnExpr = ts.isFunctionExpression(node.initializer);
        if ((isArrow || isFnExpr) && (FACTORY_NAMES.has(name) || isWrapperBody(
          (node.initializer as ts.ArrowFunction | ts.FunctionExpression).body,
          sf,
        ))) {
          const fn = node.initializer as ts.ArrowFunction | ts.FunctionExpression;
          const exported = node.parent?.parent && ts.isVariableStatement(node.parent.parent)
            ? node.parent.parent.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false
            : false;
          recordFactory(
            name,
            isArrow ? "arrow-variable" : "function-expression-variable",
            node,
            exported,
            fn.parameters,
            fn.body,
          );
        }
      }
      if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name) && FACTORY_NAMES.has(node.name.text)) {
        recordFactory(node.name.text, "object-method", node, false, node.parameters, node.body);
      }
    }

    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === "MockFactory" &&
        callee.name.text.startsWith("create")
      ) {
        mockFactoryCalls++;
      }
      if (ts.isIdentifier(callee) && importedEngineFactoryNames.has(callee.text)) {
        engineUtilsFactoryCalls++;
      }
    }

    ts.forEachChild(node, walk);
  };
  walk(sf);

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

/** Extract the factoryDiscipline allowlist entries straight from the gate's AST. */
export function extractFactoryDisciplineAllowlist(root: string): string[] {
  const gatePath = join(root, "tests/unit/meta/factoryDiscipline.test.ts");
  const source = readFileSync(gatePath, "utf8");
  const sf = ts.createSourceFile(gatePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const entries: string[] = [];
  const walk = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "ALLOWED_LOCAL_FACTORIES" &&
      node.initializer &&
      ts.isNewExpression(node.initializer) &&
      node.initializer.arguments?.length === 1
    ) {
      const arg = node.initializer.arguments[0];
      if (ts.isArrayLiteralExpression(arg)) {
        for (const el of arg.elements) {
          if (ts.isStringLiteral(el)) entries.push(el.text);
        }
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(sf);
  return entries;
}

/** Census every TS/TSX file owned by tests/ and cross-reference the allowlist. */
export function censusTestFiles(root = join(import.meta.dirname, "..", "..", "..")): FactoryCensusReport {
  const testsDir = join(root, "tests");
  const filePaths = collectTestOwnedFiles(testsDir).sort();
  const files: Record<string, FileFactoryCensus> = {};

  for (const filePath of filePaths) {
    const rel = relative(root, filePath).replaceAll("\\", "/");
    files[rel] = censusFactorySource(readFileSync(filePath, "utf8"), rel);
  }

  const allowlistRaw = extractFactoryDisciplineAllowlist(root);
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
