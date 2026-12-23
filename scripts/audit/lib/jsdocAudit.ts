/**
 * jsdocAudit — JSDoc quality scanner on the TS7 AST adapter, replacing the
 * ts-morph check-jsdoc implementation (which was silently broken: discovery
 * scanned zero files). Contract: tests/unit/audit/jsdocAudit.test.ts.
 *
 * Detects, per documented function-like node:
 *  1. param-mismatch   — @param names absent from the real signature
 *  2. boilerplate-returns / boilerplate-param — auto-generated filler text
 *  3. empty-jsdoc      — comment blocks with neither body text nor tags
 *
 * Allowances carried over from the original intent: dotted names
 * (options.foo) match their root parameter, destructured parameters are
 * exempt from name matching, rest parameters match by identifier, and
 * undocumented functions are never flagged.
 */
import {
  withSourceFile,
  forEachChild,
  getJSDocTags,
  getLeadingCommentRanges,
  isIdentifier,
  SyntaxKind,
  type Node,
  type SourceFile,
} from "./ts7ast";

export interface JsdocIssue {
  file: string;
  line: number;
  kind: "param-mismatch" | "boilerplate-returns" | "boilerplate-param" | "empty-jsdoc";
  detail: string;
}

const BOILERPLATE_RETURNS = /^\s*@returns?\s+the\s+(result|value)\.?\s*$/i;
const BOILERPLATE_PARAM = /^\s*@param\s+\S+\s+-?\s*the\s+\S+\s*\.?\s*$/i;

const FUNCTION_LIKE = new Set<number>([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.FunctionExpression,
  SyntaxKind.ArrowFunction,
  SyntaxKind.Constructor,
  SyntaxKind.GetAccessor,
  SyntaxKind.SetAccessor,
]);

interface ParamHost {
  parameters?: readonly Node[];
  name?: Node;
}

/** Declared parameter names, excluding destructured binding patterns. */
function paramNamesOf(node: Node): string[] {
  const params = (node as unknown as ParamHost).parameters ?? [];
  const names: string[] = [];
  for (const p of params) {
    const name = (p as unknown as ParamHost).name;
    if (name && isIdentifier(name)) {
      names.push((name as { text?: string }).text ?? "");
    }
  }
  return names.filter(Boolean);
}

function ownerNameOf(node: Node): string {
  if (node.kind === SyntaxKind.Constructor) return "constructor";
  const name = (node as unknown as ParamHost).name;
  if (name && isIdentifier(name)) return (name as { text?: string }).text ?? "<anonymous>";
  return "<anonymous>";
}

/** Raw jsdoc comment texts immediately leading the node. */
function jsdocTextsOf(sf: SourceFile, node: Node): string[] {
  const ranges = getLeadingCommentRanges(sf.text, node.getFullStart()) ?? [];
  return ranges
    .filter((r) => sf.text.slice(r.pos, r.pos + 3) === "/**")
    .map((r) => sf.text.slice(r.pos, r.end));
}

/**
 * Arrow/function expressions documented above their `const` declaration carry
 * no leading comments of their own — the jsdoc attaches to the variable
 * statement. getJSDocTags is host-aware internally; comment ranges are not,
 * so the raw-text scan must resolve the same host.
 */
function resolveJsdocHost(node: Node): Node {
  if (node.kind !== SyntaxKind.ArrowFunction && node.kind !== SyntaxKind.FunctionExpression) {
    return node;
  }
  let cur: Node | undefined = (node as { parent?: Node }).parent;
  while (cur && (cur.kind === SyntaxKind.VariableDeclaration || cur.kind === SyntaxKind.VariableDeclarationList)) {
    cur = (cur as { parent?: Node }).parent;
  }
  return cur && cur.kind === SyntaxKind.VariableStatement ? cur : node;
}

function scanFunctionLike(sf: SourceFile, node: Node, file: string, issues: JsdocIssue[]): void {
  const host = resolveJsdocHost(node);
  const docs = jsdocTextsOf(sf, host);
  if (docs.length === 0) return;

  const owner = ownerNameOf(node);
  const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const realParams = paramNamesOf(node);
  const tags = getJSDocTags(node);

  for (const text of docs) {
    // Boilerplate scan — strip the leading " * " ornament per line.
    for (const rawLine of text.split("\n")) {
      const l = rawLine.replace(/^\s*\*\s?/, "").trim();
      if (BOILERPLATE_RETURNS.test(l)) {
        issues.push({ file, line, kind: "boilerplate-returns", detail: `${owner}: "${l}"` });
      } else if (BOILERPLATE_PARAM.test(l)) {
        issues.push({ file, line, kind: "boilerplate-param", detail: `${owner}: "${l}"` });
      }
    }

    // Empty-jsdoc: no body text lines and no tags.
    const body = text
      .replace(/\/\*\*|\*\//g, "")
      .split("\n")
      .map((l) => l.replace(/^\s*\*\s?/, ""))
      .filter((l) => l.trim() && !l.trim().startsWith("@"));
    if (body.length === 0 && tags.length === 0) {
      issues.push({ file, line, kind: "empty-jsdoc", detail: owner });
    }
  }

  // param-mismatch — dotted names (options.foo) match their root segment.
  if (realParams.length > 0) {
    for (const tag of tags) {
      if (tag.kind !== SyntaxKind.JSDocParameterTag) continue;
      const nameNode = (tag as unknown as { name?: Node }).name;
      if (!nameNode) continue;
      const fullName = nameNode.getText();
      const root = fullName.split(".")[0];
      if (!realParams.includes(root)) {
        issues.push({
          file,
          line,
          kind: "param-mismatch",
          detail: `${owner}: @param "${fullName}" not in signature (${realParams.join(", ")})`,
        });
      }
    }
  }
}

/**
 * Scans one in-memory source file and returns every JSDoc issue found.
 * Async because the TS7 worker protocol is async-only under Bun.
 */
export async function scanJsdocIssues(source: string, filePath = "unknown.ts"): Promise<JsdocIssue[]> {
  const issues: JsdocIssue[] = [];
  await withSourceFile(filePath, source, (sf) => {
    const visit = (node: Node): void => {
      if (FUNCTION_LIKE.has(node.kind)) {
        scanFunctionLike(sf, node, filePath, issues);
      }
      forEachChild(node, (child) => {
        visit(child);
        return undefined;
      });
    };
    visit(sf as unknown as Node);
  });
  return issues;
}
