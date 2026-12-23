/**
 * Deep-nesting audit (AST-based).
 *
 * Flags control flow buried 3+ levels deep inside JSX expressions and
 * callbacks — the "deeply nested conditional" class flagged by external
 * review tooling. Extracting named handlers/components keeps JSX readable.
 *
 * A node is a VIOLATION when it is a control-flow STATEMENT (if, switch,
 * loop) and its ancestor chain contains 3+ of:
 *   - arrow functions / function expressions (map callbacks, JSX attr handlers)
 *   - JSX expression containers `{...}`
 *   - IIFE call expressions `{(() => {...})()}`
 *   - other control-flow statements / ternaries / `&&` conditional renders
 *
 * Expression-level conditionals (ternaries, `&&`/`||`) are contributors,
 * not violations — flagging every styling ternary in `cn()` would be noise.
 *
 * Scope: src/components + src/pages (.tsx), excluding test/story files.
 */

import { describe, it, expect } from "vitest";
import {
  withSourceFile,
  SyntaxKind,
  isIfStatement,
  isSwitchStatement,
  isForStatement,
  isForInStatement,
  isForOfStatement,
  isWhileStatement,
  isDoStatement,
  isBinaryExpression,
  isCallExpression,
  isParenthesizedExpression,
  isArrowFunction,
  isFunctionExpression,
  isJsxExpression,
  isConditionalExpression,
  forEachChild,
  type Node,
  type SourceFile,
} from "../../../scripts/audit/lib/ts7ast";
import { readdirSync, readFileSync, existsSync } from "fs";
import { join, relative } from "path";

const SRC_DIR = join(import.meta.dirname, "../../../", "src");
const SCANNED_DIRS = ["components", "pages"];

function findTsxFiles(dir: string): string[] {
  const results: string[] = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findTsxFiles(full));
    } else if (
      entry.name.endsWith(".tsx") &&
      !entry.name.includes(".test.") &&
      !entry.name.includes(".stories.")
    ) {
      results.push(full);
    }
  }
  return results;
}

/** Control-flow statements that can be flagged when deeply buried. */
function isFlaggable(node: Node): boolean {
  return (
    isIfStatement(node) ||
    isSwitchStatement(node) ||
    isForStatement(node) ||
    isForInStatement(node) ||
    isForOfStatement(node) ||
    isWhileStatement(node) ||
    isDoStatement(node)
  );
}

function isAndAndRender(node: Node): boolean {
  return (
    isBinaryExpression(node) &&
    (node as unknown as { operatorToken: { kind: number } }).operatorToken.kind ===
      SyntaxKind.AmpersandAmpersandToken
  );
}

function isIifeCall(node: Node): boolean {
  if (!isCallExpression(node)) return false;
  const expr = (node as unknown as { expression: Node }).expression;
  const callee = isParenthesizedExpression(expr)
    ? (expr as unknown as { expression: Node }).expression
    : expr;
  return isArrowFunction(callee) || isFunctionExpression(callee);
}

/** Ancestor kinds that each add one level of "buried logic" depth. */
function addsNestingDepth(node: Node): boolean {
  return (
    isArrowFunction(node) ||
    isFunctionExpression(node) ||
    isJsxExpression(node) ||
    isFlaggable(node) ||
    isConditionalExpression(node) ||
    isAndAndRender(node) ||
    isIifeCall(node)
  );
}

function nestingDepth(node: Node): number {
  let depth = 0;
  let current = (node as { parent?: Node }).parent;
  while (current) {
    if (addsNestingDepth(current)) depth++;
    current = (current as { parent?: Node }).parent;
  }
  return depth;
}

async function collectViolations(file: string): Promise<string[]> {
  return withSourceFile(file, readFileSync(file, "utf-8"), (source: SourceFile) => {
    const violations: string[] = [];
    const visit = (node: Node): void => {
      if (isFlaggable(node) && nestingDepth(node) >= 3) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        violations.push(`${relative(SRC_DIR, file)}:${line + 1}`);
      }
      forEachChild(node, (child) => {
        visit(child);
        return undefined;
      });
    };
    visit(source as unknown as Node);
    return violations;
  });
}

describe("Deep-nesting audit — no control flow buried 3+ levels in JSX", () => {
  const files = SCANNED_DIRS.flatMap((d) => findTsxFiles(join(SRC_DIR, d)));

  it("no if/loop/switch/ternary nested 3+ deep in JSX callbacks or expressions", async () => {
    const violations: string[] = [];
    for (const file of files) violations.push(...(await collectViolations(file)));
    expect(violations, `Deeply nested conditionals found:\n${violations.join("\n")}`).toEqual([]);
  });
});
