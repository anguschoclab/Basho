/**
 * duplicateExports.ts — scan production sources for exported-name collisions.
 *
 * An exported name counts as a "definition" when the file introduces the
 * binding: `export const/fn/class/interface/type/enum Name`, `export default
 * named`, `export * as ns`, or `export { Name }` where Name is declared
 * locally in that file. Re-exports (`export { X } from`, or `export { X }`
 * where X was imported) are recorded separately so barrel/facade modules do
 * not produce false collisions.
 *
 * Migrated to the TS7 native AST adapter (ts7ast) — scanning is async because
 * the TS7 worker protocol is async-only under Bun.
 */
import { join, relative } from "node:path";
import { readFileSync } from "node:fs";
import {
  withSourceFile,
  SyntaxKind,
  canHaveModifiers,
  getModifiers,
  isVariableStatement,
  isFunctionDeclaration,
  isClassDeclaration,
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  isEnumDeclaration,
  isModuleDeclaration,
  isIdentifier,
  isImportDeclaration,
  isNamedImports,
  isNamespaceImport,
  isExportDeclaration,
  isNamespaceExport,
  isNamedExports,
  type Node,
  type SourceFile,
  type Identifier,
} from "./lib/ts7ast";
import { walkSources } from "./lib/sourceWalk";

export interface ExportSite {
  /** path relative to repo root */
  file: string;
  name: string;
  /** value | type | reexport — reexports never count as definitions */
  kind: "value" | "type" | "reexport";
}

const VALUE_KINDS = new Set<number>([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.ClassDeclaration,
  SyntaxKind.EnumDeclaration,
]);

const SKIP_DIRS = ["node_modules", "tests", "__tests__"];

function walk(dir: string, out: string[] = []): string[] {
  out.push(
    ...walkSources(dir, {
      skipDirs: SKIP_DIRS,
      excludeTestFiles: true,
      excludeDeclarations: true,
    })
  );
  return out;
}

function isExported(node: Node): boolean {
  const mods = canHaveModifiers(node) ? (getModifiers(node) ?? []) : [];
  return mods.some((m) => m.kind === SyntaxKind.ExportKeyword);
}

/** Collect names of bindings declared locally at top level (for export-list disambiguation). */
function localTopLevelNames(sf: SourceFile): Set<string> {
  const names = new Set<string>();
  for (const stmt of sf.statements) {
    if (isVariableStatement(stmt)) {
      for (const d of (stmt as unknown as { declarationList: { declarations: { name: Node }[] } }).declarationList.declarations) {
        if (isIdentifier(d.name)) names.add((d.name as Identifier).text);
      }
    } else if (
      isFunctionDeclaration(stmt) ||
      isClassDeclaration(stmt) ||
      isInterfaceDeclaration(stmt) ||
      isTypeAliasDeclaration(stmt) ||
      isEnumDeclaration(stmt) ||
      isModuleDeclaration(stmt)
    ) {
      const name = (stmt as unknown as { name?: Node }).name;
      if (name && isIdentifier(name)) names.add((name as Identifier).text);
    }
  }
  return names;
}

function importedNames(sf: SourceFile): Set<string> {
  const names = new Set<string>();
  for (const stmt of sf.statements) {
    if (!isImportDeclaration(stmt)) continue;
    const c = (stmt as unknown as { importClause?: { name?: Identifier; namedBindings?: Node } }).importClause;
    if (!c) continue;
    if (c.name) names.add(c.name.text);
    const b = c.namedBindings;
    if (b && isNamedImports(b)) {
      for (const el of (b as unknown as { elements: { name: Identifier }[] }).elements) names.add(el.name.text);
    } else if (b && isNamespaceImport(b)) {
      names.add((b as unknown as { name: Identifier }).name.text);
    }
  }
  return names;
}

async function scanFile(root: string, file: string): Promise<ExportSite[]> {
  const rel = relative(root, file);
  const text = readFileSync(file, "utf-8");
  return withSourceFile(file, text, (sf) => {
    const out: ExportSite[] = [];
    const locals = localTopLevelNames(sf);
    const imports = importedNames(sf);

    const push = (name: string, kind: ExportSite["kind"]) => out.push({ file: rel, name, kind });

    for (const stmt of sf.statements) {
      // export { a, b as c } [from '...']
      if (isExportDeclaration(stmt)) {
        const decl = stmt as unknown as {
          isTypeOnly?: boolean;
          moduleSpecifier?: Node;
          exportClause?: Node;
        };
        if (decl.isTypeOnly && decl.moduleSpecifier) continue; // type re-export
        if (decl.moduleSpecifier) {
          // `export * as ns from` → ns is a value re-export binding; `export {X} from` → re-export
          if (decl.exportClause && isNamespaceExport(decl.exportClause)) {
            push((decl.exportClause as unknown as { name: Identifier }).name.text, "reexport");
          } else if (decl.exportClause && isNamedExports(decl.exportClause)) {
            for (const el of (decl.exportClause as unknown as { elements: { name: Identifier }[] }).elements)
              push(el.name.text, "reexport");
          }
          continue;
        }
        if (decl.exportClause && isNamedExports(decl.exportClause)) {
          for (const el of (decl.exportClause as unknown as {
            elements: { name: Identifier; propertyName?: Identifier }[];
          }).elements) {
            const local = el.propertyName?.text ?? el.name.text;
            if (imports.has(local)) push(el.name.text, "reexport");
            else if (locals.has(local)) {
              // local binding exported via list — classify by declaration kind
              push(el.name.text, classifyLocal(sf, local));
            }
          }
        }
        continue;
      }

      if (!isExported(stmt)) continue;

      // export default …
      const mods = canHaveModifiers(stmt) ? (getModifiers(stmt) ?? []) : [];
      const isDefault = mods.some((m) => m.kind === SyntaxKind.DefaultKeyword);
      if (isDefault) {
        const name = (stmt as unknown as { name?: Node }).name;
        if (name && isIdentifier(name)) {
          push((name as Identifier).text, stmtIsType(stmt) ? "type" : "value");
        }
        continue; // anonymous defaults / expression defaults are not name collisions
      }

      if (isVariableStatement(stmt)) {
        for (const d of (stmt as unknown as { declarationList: { declarations: { name: Node }[] } }).declarationList.declarations) {
          if (isIdentifier(d.name)) push((d.name as Identifier).text, "value");
        }
      } else if (isInterfaceDeclaration(stmt) || isTypeAliasDeclaration(stmt)) {
        const name = (stmt as unknown as { name?: Identifier }).name;
        if (name) push(name.text, "type");
      } else if (
        isFunctionDeclaration(stmt) ||
        isClassDeclaration(stmt) ||
        isEnumDeclaration(stmt) ||
        isModuleDeclaration(stmt)
      ) {
        const name = (stmt as unknown as { name?: Identifier }).name;
        if (name) {
          push(name.text, VALUE_KINDS.has(stmt.kind) ? "value" : "type");
        }
      }
    }
    return out;
  });
}

/** Classify a local top-level binding as value or type. */
function classifyLocal(sf: SourceFile, name: string): "value" | "type" {
  for (const stmt of sf.statements) {
    if (isInterfaceDeclaration(stmt) || isTypeAliasDeclaration(stmt)) {
      if ((stmt as unknown as { name: Identifier }).name.text === name) return "type";
    }
  }
  return "value";
}

function stmtIsType(stmt: Node): boolean {
  return isInterfaceDeclaration(stmt) || isTypeAliasDeclaration(stmt);
}

export interface Collision {
  name: string;
  /** files that define the name */
  definitions: ExportSite[];
  hasValueDef: boolean;
}

export async function scanDuplicateExports(root: string = process.cwd()): Promise<{
  collisions: Collision[];
  allExports: ExportSite[];
}> {
  const srcDir = join(root, "src");
  const allExports: ExportSite[] = [];
  for (const file of walk(srcDir)) allExports.push(...(await scanFile(root, file)));

  const defs = new Map<string, ExportSite[]>();
  for (const site of allExports) {
    if (site.kind === "reexport") continue;
    const list = defs.get(site.name) ?? [];
    list.push(site);
    defs.set(site.name, list);
  }

  const collisions: Collision[] = [];
  for (const [name, list] of defs) {
    const files = new Set(list.map((s) => s.file));
    if (files.size <= 1) continue;
    collisions.push({
      name,
      definitions: list,
      hasValueDef: list.some((s) => s.kind === "value"),
    });
  }
  collisions.sort((a, b) => a.name.localeCompare(b.name));
  return { collisions, allExports };
}

/** Const uniqueness within a subtree (e.g. constants/engine): same const name in 2+ files. */
export async function scanConstDuplicates(root: string, subtree: string): Promise<Map<string, string[]>> {
  const dir = join(root, subtree);
  const decls = new Map<string, string[]>();
  for (const file of walk(dir)) {
    const text = readFileSync(file, "utf-8");
    await withSourceFile(file, text, (sf) => {
      for (const stmt of sf.statements) {
        if (!isVariableStatement(stmt) || !isExported(stmt)) continue;
        for (const d of (stmt as unknown as { declarationList: { declarations: { name: Node }[] } }).declarationList.declarations) {
          if (!isIdentifier(d.name)) continue;
          const rel = relative(root, file);
          const list = decls.get((d.name as Identifier).text) ?? [];
          if (!list.includes(rel)) list.push(rel);
          decls.set((d.name as Identifier).text, list);
        }
      }
    });
  }
  const dupes = new Map<string, string[]>();
  for (const [name, files] of decls) if (files.length > 1) dupes.set(name, files);
  return dupes;
}
