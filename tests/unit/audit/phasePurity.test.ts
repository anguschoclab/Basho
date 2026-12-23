import { describe, it, expect } from "vitest";
import { join } from "path";
import { readFileSync } from "node:fs";
import {
  withSourceFile,
  forEachChild,
  isBinaryExpression,
  isCallExpression,
  isIdentifier,
  isPropertyAccessExpression,
  SyntaxKind,
  type Node,
  type SourceFile,
} from "../../../scripts/audit/lib/ts7ast";
import { findFiles, SRC as SRC_DIR } from "@tests/helpers/fsScan";

const PHASES_DIR = join(SRC_DIR, "engine/tick/phases");

function findTsFiles(dir: string): string[] {
  return findFiles(dir, { exts: [".ts"], exclude: /\.test\.ts$/ });
}

// TS7 node access helpers — guards are not null-safe; null-check first.
type MaybeNode = Node | undefined;
function prop(node: MaybeNode, key: string): MaybeNode {
  return node ? (node as unknown as Record<string, MaybeNode>)[key] : undefined;
}
function exprOf(node: MaybeNode): MaybeNode {
  return prop(node, "expression");
}
function textOf(node: MaybeNode): string {
  return (node as unknown as { text?: string })?.text ?? "";
}
function nameNodeOf(node: MaybeNode): MaybeNode {
  return prop(node, "name");
}
function kindOfProp(node: MaybeNode, key: string): number {
  return (prop(node, key) as unknown as { kind?: number })?.kind ?? 0;
}

function isWorldIdentifier(node: MaybeNode): boolean {
  return !!node && isIdentifier(node) && textOf(node) === "world";
}

function isBuilderCall(node: Node): boolean {
  const text = node.getText();
  return (
    text.includes("builder.") ||
    text.includes("ImpactBuilder") ||
    text.includes("builder.updateWorldField")
  );
}

/** Unwrap a property-access chain to its root object expression. */
function rootOfAccessChain(node: MaybeNode): MaybeNode {
  let expr = node;
  while (expr && isPropertyAccessExpression(expr)) {
    expr = exprOf(expr);
  }
  return expr;
}

function checkExpressionAssignment(node: Node): string | null {
  const left = prop(node, "left");
  const right = prop(node, "right");
  if (!left || !right) return null;

  if (isBuilderCall(left) || isBuilderCall(right)) return null;

  if (isPropertyAccessExpression(left) && isWorldIdentifier(rootOfAccessChain(left))) {
    return `direct assignment: ${node.getText()}`;
  }
  return null;
}

const MUTATING_METHODS = new Set([
  "push",
  "splice",
  "pop",
  "shift",
  "unshift",
  "fill",
  "sort",
  "reverse",
]);

function checkCallExpression(node: Node): string | null {
  const expr = exprOf(node);
  if (!expr || !isPropertyAccessExpression(expr)) return null;
  const methodName = textOf(nameNodeOf(expr));
  if (!MUTATING_METHODS.has(methodName)) return null;

  const obj = exprOf(expr);
  if (isWorldIdentifier(rootOfAccessChain(obj))) {
    return `mutating call: ${node.getText()}`;
  }
  return null;
}

function scanSource(sf: SourceFile, relativePath: string, violations: string[]): void {
  const lineOf = (node: Node): number =>
    sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node: Node): void => {
    if (isBinaryExpression(node) && kindOfProp(node, "operatorToken") === SyntaxKind.EqualsToken) {
      const violation = checkExpressionAssignment(node);
      if (violation) violations.push(`${relativePath}:${lineOf(node)}: ${violation}`);
    }
    if (isCallExpression(node)) {
      const violation = checkCallExpression(node);
      if (violation) violations.push(`${relativePath}:${lineOf(node)}: ${violation}`);
    }
    forEachChild(node, (child) => {
      visit(child);
      return undefined;
    });
  };
  visit(sf as unknown as Node);
}

describe("L4.1: phase purity — no direct world.* mutations outside builder (AST-based)", () => {
  it("tick phases do not directly assign to world.* properties (must use ImpactBuilder)", async () => {
    const phaseFiles = findTsFiles(PHASES_DIR);
    const violations: string[] = [];

    for (const filePath of phaseFiles) {
      const relativePath = filePath.replace(SRC_DIR + "/", "");
      await withSourceFile(filePath, readFileSync(filePath, "utf8"), (sf) => {
        scanSource(sf, relativePath, violations);
      });
    }

    expect(
      violations.length,
      `Direct world.* mutations in tick phases:\n${violations.join("\n")}`
    ).toEqual(0);
  });
});
