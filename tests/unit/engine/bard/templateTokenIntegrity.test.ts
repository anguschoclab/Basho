import { describe, it, expect, beforeAll } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, basename } from "node:path";
import {
  retainParsedFiles,
  forEachChild,
  isAsExpression,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isCaseClause,
  isConditionalExpression,
  isConstructorDeclaration,
  isDefaultClause,
  isElementAccessExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isArrowFunction,
  isGetAccessorDeclaration,
  isIdentifier,
  isLiteralTypeNode,
  isMethodDeclaration,
  isNoSubstitutionTemplateLiteral,
  isNumericLiteral,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isParenthesizedExpression,
  isParenthesizedTypeNode,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isPropertySignatureDeclaration,
  isSatisfiesExpression,
  isSetAccessorDeclaration,
  isShorthandPropertyAssignment,
  isSourceFile,
  isSpreadAssignment,
  isStringLiteral,
  isTemplateExpression,
  isTypeAliasDeclaration,
  isTypeLiteralNode,
  isTypeReferenceNode,
  isUnionTypeNode,
  isVariableDeclaration,
  SyntaxKind,
  type Node,
  type SourceFile,
} from "../../../../scripts/audit/lib/ts7ast";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngFromSeed } from "@/engine/core/rng";

// ─── TS7 node access helpers ────────────────────────────────────────────────
// TS7 nodes are opaque typed objects; guards are not null-safe. These helpers
// keep the extraction logic readable without per-site structural casts.
type MaybeNode = Node | undefined;
function prop(node: MaybeNode, key: string): MaybeNode {
  return node ? (node as unknown as Record<string, MaybeNode>)[key] : undefined;
}
function nodesProp(node: MaybeNode, key: string): Node[] {
  return ((node as unknown as Record<string, Node[] | undefined>)?.[key]) ?? [];
}
function argsOf(node: MaybeNode): Node[] {
  return nodesProp(node, "arguments");
}
function paramsOf(node: MaybeNode): Node[] {
  return nodesProp(node, "parameters");
}
function propsOf(node: MaybeNode): Node[] {
  return nodesProp(node, "properties");
}
function elementsOf(node: MaybeNode): Node[] {
  return nodesProp(node, "elements");
}
function membersOf(node: MaybeNode): Node[] {
  return nodesProp(node, "members");
}
function typesOf(node: MaybeNode): Node[] {
  return nodesProp(node, "types");
}
function spansOf(node: MaybeNode): Node[] {
  return nodesProp(node, "templateSpans");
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
function initOf(node: MaybeNode): MaybeNode {
  return prop(node, "initializer");
}
function typeNodeOf(node: MaybeNode): MaybeNode {
  return prop(node, "type");
}
function parentOf(node: MaybeNode): MaybeNode {
  return node ? (node as unknown as { parent?: Node }).parent : undefined;
}
function kindOf(node: MaybeNode, key: string): number {
  return (prop(node, key) as unknown as { kind?: number })?.kind ?? 0;
}

/**
 * Exhaustive template-integrity sweep.
 *
 * Parses every src/engine/**.ts file with the TypeScript compiler and finds
 * each `BardEngine.resolve(...)` call site, extracting:
 *   - the path expression: literal strings; template literals with resolvable
 *     segments (identifier bindings, parameter literal-unions, Record literal
 *     element access) become concrete candidate paths; unresolved segments
 *     become `[^.]+` wildcards enumerated against the domain leaf index; and
 *   - the context keys the production caller supplies (top-level object-
 *     literal keys; "bag" when the context is a caller-built NarrativeContext).
 *
 * Every resolved path is then exercised across many seeds and asserted:
 *   - resolution never returns an empty/[MISSING:] result,
 *   - no unresolved %TOKEN% leaks into output.
 *
 * Extraction happens at test time, so new/changed call sites are covered
 * automatically. A site the extractor cannot classify fails the sweep instead
 * of silently dropping coverage.
 */

const ENGINE_DIR = join(__dirname, "../../../../src/engine");
const DOMAINS_DIR = join(ENGINE_DIR, "bard/domains");

// ---------------------------------------------------------------------------
// Domain leaf enumeration
// ---------------------------------------------------------------------------

function collectLeaves(domain: string, node: unknown, parts: string[], out: Set<string>): void {
  if (Array.isArray(node)) {
    if (node.some((e) => typeof e === "string")) out.add(`${domain}.${parts.join(".")}`);
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      collectLeaves(domain, v, [...parts, k], out);
    }
    return;
  }
  if (typeof node === "string" && parts.length > 0) {
    out.add(`${domain}.${parts.join(".")}`);
  }
}

const ALL_LEAVES = new Set<string>();
for (const file of readdirSync(DOMAINS_DIR).filter((f) => f.endsWith(".json"))) {
  const domain = basename(file, ".json");
  collectLeaves(domain, JSON.parse(readFileSync(join(DOMAINS_DIR, file), "utf-8")), [], ALL_LEAVES);
}

// ---------------------------------------------------------------------------
// Source index (parsed once)
// ---------------------------------------------------------------------------

// TS7 parsing is async-only, so the engine-wide source index is built with a
// top-level await — a vitest collection pattern already used elsewhere in this
// repo's suite (tests/unit/engine/worker/). Everything downstream of the await
// is the same synchronous extraction as the TS6 version.
function collectEnginePaths(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") walkDir2(full, out);
    } else if (entry.name.endsWith(".ts") && !entry.name.includes(".test.")) {
      out.push(full);
    }
  }
  return out;
}
// alias kept separate so the recursion above reads identically to the TS6 original
const walkDir2 = collectEnginePaths;

const enginePaths = collectEnginePaths(ENGINE_DIR);
const { sourceFiles } = await retainParsedFiles(
  enginePaths.map((p) => ({ fileName: p, text: readFileSync(p, "utf-8") })),
);

function forEachNode(root: Node, visit: (n: Node) => void): void {
  visit(root);
  forEachChild(root, (c) => {
    forEachNode(c, visit);
    return undefined;
  });
}

/** All string literals in `type X = "a" | "b"` alias declarations across sources. */
const typeUnionLiteralsCache = new Map<string, string[]>();
function typeUnionLiterals(alias: string): string[] {
  const cached = typeUnionLiteralsCache.get(alias);
  if (cached) return cached;
  const out: string[] = [];
  for (const sf of sourceFiles) {
    forEachNode(sf as unknown as Node, (n) => {
      if (isTypeAliasDeclaration(n) && textOf(nameNodeOf(n)) === alias) {
        const tn = typeNodeOf(n);
        if (tn) forEachNode(tn, (t) => {
          const lit = prop(t, "literal");
          if (isLiteralTypeNode(t) && lit && isStringLiteral(lit)) out.push(textOf(lit));
        });
      }
    });
  }
  typeUnionLiteralsCache.set(alias, out);
  return out;
}

/**
 * `name: "lit"` / `name: \`tpl\`` property-assignment initializers across all
 * sources — covers named-args call conventions (e.g. `templatePath: "…"`) and
 * config-map entries (e.g. narrativeEventMap `titlePath`/`summaryPath`).
 */
const propertyLiteralValuesCache = new Map<string, string[]>();
function propertyLiteralValues(name: string): string[] {
  const cached = propertyLiteralValuesCache.get(name);
  if (cached) return cached;
  const out: string[] = [];
  for (const sf of sourceFiles) {
    forEachNode(sf as unknown as Node, (n) => {
      const nn = nameNodeOf(n);
      const init = initOf(n);
      if (
        isPropertyAssignment(n) &&
        nn &&
        (isIdentifier(nn) || isStringLiteral(nn)) &&
        textOf(nn) === name &&
        init &&
        isStringLiteral(init)
      ) {
        out.push(textOf(init));
      }
    });
  }
  propertyLiteralValuesCache.set(name, out);
  return out;
}

/** Object literal bound to an identifier (module-level const or local decl). */
const objectLiteralForCache = new Map<string, MaybeNode>();
function objectLiteralFor(name: string): MaybeNode {
  if (objectLiteralForCache.has(name)) return objectLiteralForCache.get(name);
  for (const sf of sourceFiles) {
    let found: MaybeNode;
    forEachNode(sf as unknown as Node, (n) => {
      const nn = nameNodeOf(n);
      const init = initOf(n);
      if (
        !found &&
        isVariableDeclaration(n) &&
        nn &&
        isIdentifier(nn) &&
        textOf(nn) === name &&
        init &&
        isObjectLiteralExpression(init)
      ) {
        found = init;
      }
    });
    if (found) {
      objectLiteralForCache.set(name, found);
      return found;
    }
  }
  objectLiteralForCache.set(name, undefined);
  return undefined;
}

// ---------------------------------------------------------------------------
// Path-spec extraction
// ---------------------------------------------------------------------------

interface PathSpec {
  /** literal paths written in source — asserted to resolve */
  literals: string[];
  /** paths computed from unions/map values — filtered to existing leaves */
  computed: string[];
  /** wildcard patterns — enumerated against the leaf index */
  patterns: RegExp[];
}

const EMPTY_SPEC: PathSpec = { literals: [], computed: [], patterns: [] };

function mergeSpec(...specs: (PathSpec | undefined)[]): PathSpec {
  const out: PathSpec = { literals: [], computed: [], patterns: [] };
  for (const s of specs) {
    if (!s) continue;
    out.literals.push(...s.literals);
    out.computed.push(...s.computed);
    out.patterns.push(...s.patterns);
  }
  return out;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isFunctionLike(n: Node): boolean {
  return (
    isFunctionDeclaration(n) ||
    isFunctionExpression(n) ||
    isArrowFunction(n) ||
    isMethodDeclaration(n) ||
    isConstructorDeclaration(n) ||
    isGetAccessorDeclaration(n) ||
    isSetAccessorDeclaration(n)
  );
}

function enclosingFunction(node: Node): MaybeNode {
  let cur = parentOf(node);
  while (cur) {
    if (isFunctionLike(cur) || isSourceFile(cur)) return cur;
    cur = parentOf(cur);
  }
  return undefined;
}

function enclosingBlock(node: Node): MaybeNode {
  let cur = parentOf(node);
  while (cur) {
    if (isBlock(cur) || isSourceFile(cur) || isCaseClause(cur) || isDefaultClause(cur))
      return cur;
    cur = parentOf(cur);
  }
  return undefined;
}

function isAncestor(ancestor: Node, node: Node): boolean {
  let cur = parentOf(node);
  while (cur) {
    if (cur === ancestor) return true;
    cur = parentOf(cur);
  }
  return false;
}

/** Union literals from a TypeNode ("a" | "b" | Alias). */
function literalsFromTypeNode(t: MaybeNode): string[] {
  if (!t) return [];
  if (isUnionTypeNode(t)) return typesOf(t).flatMap(literalsFromTypeNode);
  const lit = prop(t, "literal");
  if (isLiteralTypeNode(t) && lit && isStringLiteral(lit)) return [textOf(lit)];
  if (isParenthesizedTypeNode(t)) return literalsFromTypeNode(typeNodeOf(t));
  const typeName = prop(t, "typeName");
  if (isTypeReferenceNode(t) && typeName && isIdentifier(typeName)) {
    return typeUnionLiterals(textOf(typeName));
  }
  return [];
}

/**
 * Literals for `name` when it arrives via a function parameter —
 * either a positional param `name: "a" | "b"`, a destructured prop
 * `({ name }: { name: "a" | "b" })`, or a `const { name } = args` where
 * `args` is a param annotated `{ name: "a" | "b" }`.
 */
function paramUnionLiterals(scope: Node, name: string): string[] {
  let fn: MaybeNode = scope;
  while (fn && !isFunctionLike(fn)) fn = parentOf(fn);
  if (!fn || !isFunctionLike(fn)) return [];
  for (const p of paramsOf(fn)) {
    const pName = nameNodeOf(p);
    // positional param
    if (pName && isIdentifier(pName) && textOf(pName) === name) {
      const lits = literalsFromTypeNode(typeNodeOf(p));
      if (lits.length) return lits;
    }
    // destructured param: ({ name }: { name: union })
    if (pName && isObjectBindingPattern(pName)) {
      const elem = elementsOf(pName).find((e) => {
        const en = nameNodeOf(e);
        return !!en && isIdentifier(en) && textOf(en) === name;
      });
      const pType = typeNodeOf(p);
      if (elem && pType && isTypeLiteralNode(pType)) {
        const member = membersOf(pType).find((m) => {
          const mn = nameNodeOf(m);
          return (
            isPropertySignatureDeclaration(m) &&
            !!mn &&
            (isIdentifier(mn) || isStringLiteral(mn)) &&
            textOf(mn) === name
          );
        });
        const lits = literalsFromTypeNode(member ? typeNodeOf(member) : undefined);
        if (lits.length) return lits;
      }
    }
  }
  return [];
}

/** All string literals inside a map object's property values (any depth). */
function mapValueLiterals(obj: Node, memberName?: string): string[] {
  const out: string[] = [];
  for (const propNode of propsOf(obj)) {
    if (!isPropertyAssignment(propNode)) continue;
    const init = initOf(propNode);
    if (memberName !== undefined) {
      // collect `memberName: "lit"` inside nested entry objects
      if (init) forEachNode(init, (n) => {
        const nn = nameNodeOf(n);
        const nInit = initOf(n);
        if (
          isPropertyAssignment(n) &&
          nn &&
          (isIdentifier(nn) || isStringLiteral(nn)) &&
          textOf(nn) === memberName &&
          nInit &&
          isStringLiteral(nInit)
        ) {
          out.push(textOf(nInit));
        }
      });
    } else if (init && isStringLiteral(init)) {
      out.push(textOf(init));
    }
  }
  return out;
}

interface ScopeBindings {
  /** every VariableDeclaration of `name` in scope, unordered — position/block filters applied per query */
  decls: Node[];
  /** every assignment right-hand side to `name` directly in scope — position/scope filters applied per query */
  assigns: { node: Node; right: Node }[];
}
const scopeBindingsCache = new WeakMap<Node, Map<string, ScopeBindings>>();

/** All bindings of `name` anywhere under `scope` — position-independent, hence cacheable. */
function collectScopeBindings(scope: Node, name: string): ScopeBindings {
  let byName = scopeBindingsCache.get(scope);
  if (!byName) {
    byName = new Map();
    scopeBindingsCache.set(scope, byName);
  }
  const cached = byName.get(name);
  if (cached) return cached;
  const bindings: ScopeBindings = { decls: [], assigns: [] };
  forEachNode(scope, (n) => {
    const nn = nameNodeOf(n);
    if (
      isVariableDeclaration(n) &&
      nn &&
      isIdentifier(nn) &&
      textOf(nn) === name
    ) {
      bindings.decls.push(n);
    }
    const left = prop(n, "left");
    if (
      isBinaryExpression(n) &&
      kindOf(n, "operatorToken") === SyntaxKind.EqualsToken &&
      left &&
      isIdentifier(left) &&
      textOf(left) === name
    ) {
      const right = prop(n, "right");
      if (right) bindings.assigns.push({ node: n, right });
    }
  });
  byName.set(name, bindings);
  return bindings;
}

function identSpec(name: string, callNode: Node, seen: Set<string>): PathSpec | undefined {
  if (seen.has(name)) return undefined;
  seen.add(name);
  const callStart = callNode.getStart();

  // Walk scope chain looking for the binding.
  let scope = enclosingFunction(callNode);
  while (scope) {
    const collected = collectScopeBindings(scope, name);
    // Per-query position/block filtering — exactly the TS6 semantics, but the
    // expensive walk is amortized across every query sharing (scope, name).
    const decls: Node[] = [];
    const assigns: Node[] = [];
    for (const n of collected.decls) {
      if (n === callNode) continue;
      if (n.getStart() >= callStart) continue;
      const block = enclosingBlock(n);
      // the decl's block must contain the call (block-scoped binding)
      if (block && isAncestor(block, callNode)) decls.push(n);
    }
    for (const { node, right } of collected.assigns) {
      if (node === callNode) continue;
      if (node.getStart() >= callStart) continue;
      if (node.getEnd() <= callStart && enclosingFunction(node) === scope) assigns.push(right);
    }
    if (decls.length || assigns.length) {
      const spec: PathSpec = { literals: [], computed: [], patterns: [] };
      // nearest decl's initializer — copy before sorting, the cached array is shared
      decls.sort((a, b) => b.getStart() - a.getStart());
      const firstInit = initOf(decls[0]);
      if (firstInit) {
        const s = exprSpec(firstInit, callNode, seen);
        mergeInto(spec, s);
      }
      for (const a of assigns) mergeInto(spec, exprSpec(a, callNode, seen));
      if (spec.literals.length || spec.computed.length || spec.patterns.length) return spec;
    }
    // parameter unions / destructured props
    const paramLits = paramUnionLiterals(scope, name);
    if (paramLits.length) return { literals: [], computed: paramLits, patterns: [] };
    scope = enclosingFunction(scope);
  }

  // `const { name } = args` where args is a param with a literal-typed prop
  scope = enclosingFunction(callNode);
  while (scope) {
    let resolved: PathSpec | undefined;
    forEachNode(scope, (n) => {
      if (resolved || n.getStart() >= callStart) return;
      const nn = nameNodeOf(n);
      const init = initOf(n);
      if (
        isVariableDeclaration(n) &&
        nn &&
        isObjectBindingPattern(nn) &&
        elementsOf(nn).some((e) => {
          const en = nameNodeOf(e);
          return !!en && isIdentifier(en) && textOf(en) === name;
        }) &&
        init &&
        isIdentifier(init)
      ) {
        resolved = {
          literals: [],
          computed: paramPropLiterals(scope as Node, textOf(init), name),
          patterns: [],
        };
      }
    });
    if (resolved?.computed.length) return resolved;
    scope = enclosingFunction(scope);
  }

  // Named-args convention / config maps: `name: "lit"` anywhere.
  const propLits = propertyLiteralValues(name);
  if (propLits.length) return { literals: [], computed: propLits, patterns: [] };

  return undefined;
}

function paramPropLiterals(scope: Node, paramName: string, propName: string): string[] {
  let fn: MaybeNode = scope;
  while (fn && !isFunctionLike(fn)) fn = parentOf(fn);
  if (!fn || !isFunctionLike(fn)) return [];
  for (const p of paramsOf(fn)) {
    const pName = nameNodeOf(p);
    const pType = typeNodeOf(p);
    if (
      pName &&
      isIdentifier(pName) &&
      textOf(pName) === paramName &&
      pType &&
      isTypeLiteralNode(pType)
    ) {
      const member = membersOf(pType).find((m) => {
        const mn = nameNodeOf(m);
        return (
          isPropertySignatureDeclaration(m) &&
          !!mn &&
          (isIdentifier(mn) || isStringLiteral(mn)) &&
          textOf(mn) === propName
        );
      });
      const lits = literalsFromTypeNode(member ? typeNodeOf(member) : undefined);
      if (lits.length) return lits;
    }
  }
  return [];
}

function mergeInto(target: PathSpec, src: PathSpec | undefined): void {
  if (!src) return;
  target.literals.push(...src.literals);
  target.computed.push(...src.computed);
  target.patterns.push(...src.patterns);
}

function exprSpec(expr: Node, callNode: Node, seen: Set<string>): PathSpec | undefined {
  if (isStringLiteral(expr) || isNoSubstitutionTemplateLiteral(expr)) {
    return { literals: [textOf(expr)], computed: [], patterns: [] };
  }
  if (
    isParenthesizedExpression(expr) ||
    isAsExpression(expr) ||
    isSatisfiesExpression(expr)
  ) {
    const inner = exprOf(expr);
    return inner ? exprSpec(inner, callNode, seen) : undefined;
  }
  if (
    expr.kind === SyntaxKind.NullKeyword ||
    expr.kind === SyntaxKind.UndefinedKeyword ||
    (isIdentifier(expr) && textOf(expr) === "undefined")
  ) {
    return EMPTY_SPEC; // conditional null branch — no candidate
  }
  if (isConditionalExpression(expr)) {
    const whenTrue = prop(expr, "whenTrue");
    const whenFalse = prop(expr, "whenFalse");
    return mergeSpec(
      whenTrue ? exprSpec(whenTrue, callNode, seen) : undefined,
      whenFalse ? exprSpec(whenFalse, callNode, seen) : undefined
    );
  }
  if (isTemplateExpression(expr)) {
    const spans = spansOf(expr);
    const headText = textOf(prop(expr, "head"));
    // Try to resolve every span to literal sets → cartesian literals.
    const slotSpecs: (PathSpec | undefined)[] = spans.map((span) => {
      const se = exprOf(span);
      return se ? exprSpec(se, callNode, new Set(seen)) : undefined;
    });
    const allResolved = slotSpecs.every(
      (s) => s && s.patterns.length === 0 && s.literals.length + s.computed.length > 0
    );
    const spanTail = (i: number): string => textOf(prop(spans[i], "literal"));
    if (allResolved) {
      let combos: string[] = [headText];
      for (let i = 0; i < slotSpecs.length; i++) {
        const vals = [...(slotSpecs[i] as PathSpec).literals, ...(slotSpecs[i] as PathSpec).computed];
        const tail = spanTail(i);
        const next: string[] = [];
        for (const c of combos) for (const v of vals) next.push(c + v + tail);
        combos = next;
      }
      return { literals: [], computed: combos, patterns: [] };
    }
    // Partial substitution into the regex: resolved spans contribute
    // alternations; unresolved spans become [^.]+ wildcards.
    let srcOut = `^${escapeRe(headText)}`;
    for (let i = 0; i < spans.length; i++) {
      const s = slotSpecs[i];
      const vals = s ? [...s.literals, ...s.computed] : [];
      srcOut += vals.length ? `(?:${vals.map(escapeRe).join("|")})` : `[^.]+`;
      srcOut += escapeRe(spanTail(i));
    }
    return { literals: [], computed: [], patterns: [new RegExp(`${srcOut}$`)] };
  }
  if (isIdentifier(expr)) {
    return identSpec(textOf(expr), callNode, seen);
  }
  if (isElementAccessExpression(expr)) {
    // `map[key]` — harvest all leaf string literals from the map's object literal.
    const mapExpr = exprOf(expr);
    if (mapExpr && isIdentifier(mapExpr)) {
      const obj = objectLiteralFor(textOf(mapExpr));
      if (obj) {
        return { literals: [], computed: mapValueLiterals(obj), patterns: [] };
      }
    }
    return undefined;
  }
  if (isPropertyAccessExpression(expr)) {
    // `x.member` where x = mapExpr[key] → collect `member` values from map entries.
    const obj = exprOf(expr);
    const member = textOf(nameNodeOf(expr));
    if (obj && isIdentifier(obj)) {
      // resolve obj's binding for an element access
      const declInit = findDeclInit(textOf(obj), callNode);
      if (declInit && isElementAccessExpression(declInit)) {
        const mapExpr = exprOf(declInit);
        if (mapExpr && isIdentifier(mapExpr)) {
          const lit = objectLiteralFor(textOf(mapExpr));
          if (lit) {
            return { literals: [], computed: mapValueLiterals(lit, member), patterns: [] };
          }
        }
      }
    }
    const lits = propertyLiteralValues(member);
    if (lits.length) return { literals: [], computed: lits, patterns: [] };
    return undefined;
  }
  if (
    isBinaryExpression(expr) &&
    kindOf(expr, "operatorToken") === SyntaxKind.QuestionQuestionToken
  ) {
    const left = prop(expr, "left");
    const right = prop(expr, "right");
    return mergeSpec(
      left ? exprSpec(left, callNode, seen) : undefined,
      right ? exprSpec(right, callNode, seen) : undefined
    );
  }
  return undefined;
}

/** Nearest in-scope initializer for an identifier declared before `callNode`. */
function findDeclInit(name: string, callNode: Node): MaybeNode {
  const callStart = callNode.getStart();
  let scope = enclosingFunction(callNode);
  while (scope) {
    let best: MaybeNode;
    forEachNode(scope, (n) => {
      const nn = nameNodeOf(n);
      const block = enclosingBlock(n);
      if (
        isVariableDeclaration(n) &&
        nn &&
        isIdentifier(nn) &&
        textOf(nn) === name &&
        n.getStart() < callStart &&
        block &&
        isAncestor(block, callNode)
      ) {
        if (!best || n.getStart() > best.getStart()) best = n;
      }
    });
    if (best) return initOf(best);
    scope = enclosingFunction(scope);
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Call-site scan
// ---------------------------------------------------------------------------

interface CallSite {
  spec: PathSpec;
  ctxKeys: string[] | null; // null = caller-built bag context
  loc: string;
}

const callSites: CallSite[] = [];
const unresolvable: string[] = [];

function extractCtxKeys(expr: MaybeNode): string[] | null {
  if (!expr) return [];
  if (isParenthesizedExpression(expr)) return extractCtxKeys(exprOf(expr));
  if (!isObjectLiteralExpression(expr)) return null;
  const keys: string[] = [];
  let bag = false;
  for (const propNode of propsOf(expr)) {
    if (isSpreadAssignment(propNode)) {
      bag = true;
      continue;
    }
    if (isShorthandPropertyAssignment(propNode)) {
      keys.push(textOf(nameNodeOf(propNode)));
      continue;
    }
    if (isPropertyAssignment(propNode)) {
      const n = nameNodeOf(propNode);
      if (n && (isIdentifier(n) || isStringLiteral(n) || isNumericLiteral(n))) {
        keys.push(textOf(n));
      }
    }
  }
  return bag ? null : keys;
}

for (const sf of sourceFiles) {
  const sfFileName = (sf as unknown as { fileName: string }).fileName;
  forEachNode(sf as unknown as Node, (node) => {
    const callee = exprOf(node);
    const calleeObj = exprOf(callee);
    if (
      isCallExpression(node) &&
      callee &&
      isPropertyAccessExpression(callee) &&
      calleeObj &&
      calleeObj.getText() === "BardEngine" &&
      textOf(nameNodeOf(callee)) === "resolve"
    ) {
      const loc = `${basename(sfFileName)}:${
        sf.getLineAndCharacterOfPosition(node.getStart()).line + 1
      }`;
      const pathExpr = argsOf(node)[1];
      if (!pathExpr) return;
      const spec = exprSpec(pathExpr, node, new Set());
      const ctxKeys = extractCtxKeys(argsOf(node)[2]);
      if (!spec || (!spec.literals.length && !spec.computed.length && !spec.patterns.length)) {
        // numeric kind — TS7 exposes no SyntaxKind reverse map; diagnostic only
        unresolvable.push(`${loc} — kind ${pathExpr.kind}`);
      } else {
        callSites.push({ spec, ctxKeys, loc });
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Expand specs to concrete (path, context) rows
// ---------------------------------------------------------------------------

/**
 * Keys real callers pass inside `ctx:`/`data:`/`context:` object literals, plus
 * object-literal args to EventBus.* factories — the true caller surface for
 * caller-built NarrativeContext bags (supplements the documented key list).
 */
function bagContextKeys(): string[] {
  const keys = new Set<string>();
  const addObj = (o: Node): void => {
    for (const p of propsOf(o)) {
      if (isSpreadAssignment(p)) continue;
      const n =
        isPropertyAssignment(p) || isShorthandPropertyAssignment(p) ? nameNodeOf(p) : undefined;
      if (n && (isIdentifier(n) || isStringLiteral(n) || isNumericLiteral(n))) {
        keys.add(textOf(n));
      }
    }
  };
  for (const sf of sourceFiles) {
    forEachNode(sf as unknown as Node, (n) => {
      const nn = nameNodeOf(n);
      const init = initOf(n);
      if (isPropertyAssignment(n) && init && isObjectLiteralExpression(init)) {
        const name = nn && (isIdentifier(nn) || isStringLiteral(nn)) ? textOf(nn) : "";
        if (name === "ctx" || name === "context" || name === "data") addObj(init);
      }
      const callee = exprOf(n);
      const calleeObj = exprOf(callee);
      if (
        isCallExpression(n) &&
        callee &&
        isPropertyAccessExpression(callee) &&
        calleeObj &&
        calleeObj.getText() === "EventBus"
      ) {
        for (const a of argsOf(n)) {
          if (isObjectLiteralExpression(a)) addObj(a);
        }
      }
    });
  }
  return [...keys];
}

/**
 * Superset context for caller-built NarrativeContext bags (EventBus factories,
 * HeadlineGenerator, narrativeEventMap consumers). Only keys that real callers
 * or EventBus.enrichEventContext() supply — the enrichment guarantees
 * heya/heyaname/oyakata/shikona/winner/loser/east/west names; documented
 * caller fields (factory jsdocs + test ctxs) cover the rest.
 */
const BAG_CONTEXT: Record<string, string> = {};
for (const k of [
  "shikona",
  "heya",
  "heyaname",
  "stable",
  "oyakata",
  "winner",
  "loser",
  "east",
  "west",
  "rival",
  "rikishiId",
  "heyaId",
  "stableId",
  "oyakataId",
  "winnerId",
  "loserId",
  "winnerRikishiId",
  "loserRikishiId",
  "eastRikishiId",
  "westRikishiId",
  "rivalId",
  "rikishiRivalId",
  "status",
  "incident",
  "reason",
  "day",
  "week",
  "month",
  "year",
  "amount",
  "score",
  "heat",
  "severity",
  "type",
  "axis",
  "newLevel",
  "oldMood",
  "newMood",
  "intensity",
  "reasoning",
  "strategy",
  "winnerName",
  "loserName",
  "kimarite",
  "kimariteName",
  "upset",
  "isKinboshi",
  "dayInBasho",
  "basho",
  "bashoName",
  "division",
  "rank",
  "title",
  "summary",
  "count",
  "total",
  "prize",
  "prizeName",
  "heyaName",
  "oyakataName",
  "location",
  "from",
  "to",
  "name",
  "attr",
  "SHIKONA",
  "HEYA",
  "HEYA_NAME",
  "HEYANAME",
  "WINNER",
  "LOSER",
  "KIMARITE",
  "EAST",
  "WEST",
  "EAST_NAME",
  "WEST_NAME",
  "DAY",
  "WINS",
  "LOSSES",
  "STREAK",
  "COUNT",
  "RIVAL",
  "P1",
  "P2",
  "OPPONENT",
  "OPPONENT_RANK",
  "MILESTONE",
  "AGE",
  "STATUS",
  "REASON",
  "AREA",
  "SEVERITY",
  "RANK",
  "DIVISION",
  "AMOUNT",
  "WEEK",
  "MONTH",
  "YEAR",
  "TITLE",
  "TYPE",
  "RESULT",
  "NAME",
  "LABEL",
  "CHAMPION",
  "PRIZE_NAME",
  "TARGET",
  "MONTHS",
  "ORIGIN",
  "BASHO",
  "ORDINAL",
  "ORDINAL_WORD",
  "N",
  "LEADER",
  "OYAKATA",
  "OYAKATA_NAME",
  "ILLNESS",
  "COUNT",
  "CHAIRMAN",
  "SIBLING",
  "INHERITED",
  ...bagContextKeys(),
]) {
  BAG_CONTEXT[k] = "X";
}

interface Row {
  path: string;
  context: Record<string, string>;
  loc: string;
}

const rows = new Map<string, Row>();
const guardedAbsent: string[] = [];

/**
 * Narrow value domains for unresolved template-literal spans whose runtime
 * values are known but not statically expressible as the wildcard `[^.]+`
 * implies — e.g. `post_bout.${loserDecline.replace("-","_")}` only produces the
 * three decline leaves, and `combat.phases.finish.${result.awardFact}` only
 * the two award facts. Keyed by the generated regex source.
 */
const PATTERN_HINTS: Record<string, string[]> = {
  "^post_bout\\.[^.]+$": ["early_decline", "late_decline", "twilight"],
  "^combat\\.phases\\.finish\\.[^.]+$": ["kinboshi", "ginboshi"],
};

function addRow(path: string, ctxKeys: string[] | null, loc: string): void {
  let context = BAG_CONTEXT;
  if (ctxKeys !== null) {
    context = {};
    for (const k of ctxKeys) context[k] = "X";
  }
  const key = `${path}::${Object.keys(context).sort().join(",")}`;
  if (!rows.has(key)) rows.set(key, { path, context, loc });
}

for (const site of callSites) {
  const candidates: { path: string; mustExist: boolean }[] = [
    ...site.spec.literals.map((path) => ({ path, mustExist: true })),
    ...site.spec.computed.map((path) => ({ path, mustExist: false })),
  ];
  for (const re of site.spec.patterns) {
    const hint = PATTERN_HINTS[re.source];
    if (hint) {
      for (const v of hint) {
        const path = re.source
          .replace(/^\^/, "")
          .replace(/\$$/, "")
          .replace(/\[\^\.\]\+/, v)
          .replace(/\\([.])/g, "$1");
        candidates.push({ path, mustExist: true });
      }
      continue;
    }
    let matches = [...ALL_LEAVES].filter((p) => re.test(p));
    if (matches.length === 0) {
      const relaxed = new RegExp(re.source.replace(/\[\^\.\]\+/g, ".*"));
      matches = [...ALL_LEAVES].filter((p) => relaxed.test(p));
    }
    if (matches.length === 0) {
      unresolvable.push(`${site.loc} — pattern ${re} matched no domain leaf`);
    }
    for (const p of matches) candidates.push({ path: p, mustExist: false });
  }
  for (const { path, mustExist } of candidates) {
    if (mustExist || ALL_LEAVES.has(path)) {
      addRow(path, site.ctxKeys, site.loc);
    } else {
      guardedAbsent.push(`${path} (${site.loc})`);
    }
  }
}

/**
 * Content-only paths with no production call site (documented in
 * consolidation-verdict-v8.md) — swept explicitly so their exclusion from
 * call-site coverage is intentional.
 */
const CONTENT_ONLY: Row[] = ["Tokyo", "Osaka", "Nagoya", "Fukuoka"].flatMap((city) => [
  { path: `world.venues.${city}.closing`, context: { DAY: "5" }, loc: "content-only" },
]);

const SEEDS = 40;

describe("bard domain template token integrity", () => {
  const files = readdirSync(DOMAINS_DIR).filter((f) => f.endsWith(".json"));
  expect(files.length).toBeGreaterThan(0);

  beforeAll(async () => {
    await BardEngine.loadDomains();
  });

  for (const file of files) {
    it(`${file}: parses as valid JSON`, () => {
      expect(() => JSON.parse(readFileSync(join(DOMAINS_DIR, file), "utf-8"))).not.toThrow();
    });
  }

  it("every BardEngine.resolve call site was classifiable", () => {
    expect(unresolvable).toEqual([]);
  });

  for (const { path, context, loc } of [...rows.values(), ...CONTENT_ONLY]) {
    it(`${path} resolves with no unresolved tokens (${loc})`, () => {
      const unresolved: string[] = [];
      const missing: string[] = [];
      for (let i = 0; i < SEEDS; i++) {
        const rng = rngFromSeed(`token-integrity-${i}`, "test", path);
        const res = BardEngine.resolve(rng, path, context);
        if (!res.text || res.text.includes("[MISSING:")) {
          missing.push(`seed ${i}: ${res.text}`);
        } else if (/%[A-Z_]+%|\{\{[a-zA-Z0-9_]+\}\}/.test(res.text)) {
          unresolved.push(`seed ${i}: ${res.text}`);
        }
      }
      expect(missing, "unresolved/missing template").toEqual([]);
      expect(unresolved, "tokens leaked into output").toEqual([]);
    });
  }
});
