/**
 * Contract test for the ts7ast adapter (scripts/audit/lib/ts7ast.ts) — the
 * TypeScript 7 native API replacement for the TS6 `typescript` compiler API
 * used by the audit tooling. Authored RED before the adapter exists
 * (zero-TS6 migration, Phase 0); must go green in Phase 3 and stay green.
 *
 * Every facility pinned here is load-bearing for at least one consumer:
 * guards, forEachChild/getModifiers shims, parent chains, comment ranges,
 * position/text accessors, JSDoc extraction, batch parsing, lease discipline.
 */
import { describe, it, expect } from "vitest";
import {
  withSourceFile,
  withParsedFiles,
  forEachChild,
  getModifiers,
  isCallExpression,
  isVariableStatement,
  isFunctionDeclaration,
  isParameterDeclaration,
  isPropertySignatureDeclaration,
  isAsExpression,
  isNonNullExpression,
  isIdentifier,
  isStringLiteral,
  isImportDeclaration,
  isExportDeclaration,
  isNamedExports,
  SyntaxKind,
  getLeadingCommentRanges,
  getTrailingCommentRanges,
  getJSDocTags,
} from "../../../scripts/audit/lib/ts7ast";

const BASIC_SRC = `export const x: number = 1;
function foo(a: number, _b: string): number { return a; }
export default class Bar {
  method(): void {}
}
// leading comment
const y = foo(1, "s"); // trailing comment
`;

describe("ts7ast adapter contract", () => {
  it("withSourceFile parses TS source and exposes statements", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      expect(sf.statements.length).toBeGreaterThanOrEqual(4);
    });
  });

  it("guards classify nodes correctly", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      expect(isVariableStatement(sf.statements[0])).toBe(true);
      expect(isFunctionDeclaration(sf.statements[1])).toBe(true);
      expect(isVariableStatement(sf.statements[3])).toBe(true);
      expect(isCallExpression(sf.statements[0])).toBe(false);
    });
  });

  it("SyntaxKind enum values match the TS6 numbering the tooling depends on", () => {
    // These numeric values are TS6-compatible; audit logic compares kinds directly.
    expect(SyntaxKind.AnyKeyword).toBe(132);
    expect(SyntaxKind.ExportKeyword).toBe(94);
    expect(SyntaxKind.VariableStatement).toBe(244);
    expect(SyntaxKind.FunctionDeclaration).toBe(263);
  });

  it("forEachChild shim visits direct children", async () => {
    await withSourceFile("probe.ts", "const x = 1;", (sf) => {
      let children = 0;
      forEachChild(sf, () => children++);
      expect(children).toBeGreaterThanOrEqual(1); // at least the variable statement
    });
  });

  it("getModifiers shim returns export/default modifiers", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      const varStmt = sf.statements[0];
      const mods = getModifiers(varStmt) ?? [];
      expect(mods.some((m) => m.kind === SyntaxKind.ExportKeyword)).toBe(true);

      const classDecl = sf.statements[2];
      const classMods = getModifiers(classDecl) ?? [];
      const kinds = classMods.map((m) => m.kind);
      expect(kinds).toContain(SyntaxKind.ExportKeyword);
      expect(kinds).toContain(SyntaxKind.DefaultKeyword);
    });
  });

  it("parent chains are intact from deep nodes to the source file", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      const varStmt = sf.statements[0];
      const decl = (varStmt as never as { declarationList: { declarations: { parent: unknown }[] } })
        .declarationList.declarations[0];
      expect(decl.parent).toBeDefined();
      let node: { kind?: number; parent?: { kind: number; parent?: unknown } | undefined } =
        decl as never;
      let depth = 0;
      while (node.parent) {
        node = node.parent as typeof node;
        depth++;
        if (depth > 10) break;
      }
      expect(node.kind).toBe(SyntaxKind.SourceFile);
    });
  });

  it("position accessors work: getStart/getEnd/getText/getFullStart", async () => {
    await withSourceFile("probe.ts", "const x = 42;", (sf) => {
      const stmt = sf.statements[0];
      expect(stmt.getText()).toBe("const x = 42;");
      expect(typeof stmt.getStart()).toBe("number");
      expect(typeof stmt.getEnd()).toBe("number");
      expect(typeof stmt.getFullStart()).toBe("number");
    });
  });

  it("getLineAndCharacterOfPosition maps offsets to lines", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      const stmt = sf.statements[1]; // function foo — line index 1
      const { line } = sf.getLineAndCharacterOfPosition(stmt.getStart());
      expect(line).toBe(1);
    });
  });

  it("leading and trailing comment ranges are discoverable from raw text positions", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      const text = sf.text;
      const varY = sf.statements[3]; // const y — preceded by "// leading comment"
      const leading = getLeadingCommentRanges(text, varY.getFullStart()) ?? [];
      expect(leading.length).toBeGreaterThanOrEqual(1);
      const leadingText = text.slice(leading[0].pos, leading[0].end);
      expect(leadingText).toContain("leading comment");

      const trailing = getTrailingCommentRanges(text, varY.getEnd()) ?? [];
      expect(trailing.length).toBeGreaterThanOrEqual(1);
      const trailingText = text.slice(trailing[0].pos, trailing[0].end);
      expect(trailingText).toContain("trailing comment");
    });
  });

  it("as/non-null expressions are classified", async () => {
    await withSourceFile("probe.ts", "const a = {} as any;\nconst b = x!;\n", (sf) => {
      const asDecl = (sf.statements[0] as never as { declarationList: { declarations: { initializer: unknown }[] } })
        .declarationList.declarations[0];
      expect(isAsExpression(asDecl.initializer as never)).toBe(true);
      const nnDecl = (sf.statements[1] as never as { declarationList: { declarations: { initializer: unknown }[] } })
        .declarationList.declarations[0];
      expect(isNonNullExpression(nnDecl.initializer as never)).toBe(true);
    });
  });

  it("identifier and string literal classification", async () => {
    await withSourceFile("probe.ts", 'import { z } from "mod";', (sf) => {
      const imp = sf.statements[0];
      expect(isImportDeclaration(imp)).toBe(true);
      const spec = (imp as never as { moduleSpecifier: unknown }).moduleSpecifier;
      expect(isStringLiteral(spec as never)).toBe(true);
    });
  });

  it("export declaration / named exports classification", async () => {
    await withSourceFile("probe.ts", "export { a, b as c };", (sf) => {
      expect(isExportDeclaration(sf.statements[0])).toBe(true);
      const clause = (sf.statements[0] as never as { exportClause: unknown }).exportClause;
      expect(isNamedExports(clause as never)).toBe(true);
    });
  });

  it("isParameterDeclaration renamed guard works", async () => {
    await withSourceFile("probe.ts", BASIC_SRC, (sf) => {
      const fn = sf.statements[1] as never as { parameters: unknown[] };
      expect(fn.parameters.length).toBe(2);
      expect(isParameterDeclaration(fn.parameters[0] as never)).toBe(true);
    });
  });

  it("isPropertySignatureDeclaration renamed guard works", async () => {
    await withSourceFile("probe.ts", "interface I { a: number; }", (sf) => {
      const members = (sf.statements[0] as never as { members: unknown[] }).members;
      expect(isPropertySignatureDeclaration(members[0] as never)).toBe(true);
    });
  });

  it("JSDoc tags are extractable from function declarations", async () => {
    const src = `/**
 * Does a thing.
 * @param alpha the first
 * @param beta the second
 * @returns the result
 */
function documented(alpha: number, beta: string): number { return alpha; }
`;
    await withSourceFile("probe.ts", src, (sf) => {
      const tags = getJSDocTags(sf.statements[0]);
      const tagNames = tags.map((t) => (t as { tagName: { text: string } }).tagName.text);
      expect(tagNames).toContain("param");
      expect(tagNames).toContain("returns");
    });
  });

  it("TSX script kind parses JSX", async () => {
    await withSourceFile("probe.tsx", "const el = <div className=\"x\">hi</div>;", (sf) => {
      expect(sf.statements.length).toBe(1);
    });
  });

  it("isIdentifier distinguishes identifiers from keywords", async () => {
    await withSourceFile("probe.ts", "const x = 1;", (sf) => {
      const decl = (sf.statements[0] as never as { declarationList: { declarations: { name: unknown }[] } })
        .declarationList.declarations[0];
      expect(isIdentifier(decl.name as never)).toBe(true);
    });
  });

  it("batch parsing handles many files with correct per-file results", async () => {
    const files = Array.from({ length: 25 }, (_, i) => ({
      fileName: `batch${i}.ts`,
      text: `export const v${i} = ${i};`,
    }));
    const results = await withParsedFiles(files, (sf, file) => {
      const stmt = sf.statements[0];
      return { file: file.fileName, text: stmt.getText() };
    });
    expect(results).toHaveLength(25);
    expect(results[7].file).toBe("batch7.ts");
    expect(results[7].text).toBe("export const v7 = 7;");
  });

  it("leases do not leak across many sequential parses", async () => {
    // Smoke: a few hundred parse+dispose cycles must complete without resource
    // exhaustion — the adapter disposes leases inside the callback scope.
    for (let i = 0; i < 200; i++) {
      await withSourceFile("leak.ts", `const z${i} = ${i};`, (sf) => {
        expect(sf.statements.length).toBe(1);
      });
    }
  });
});
