/**
 * handWriterScan.ts
 * =======================================================
 * Static scanner for producer hand-written event text — impact-queued events
 * whose data payload carries `title:`/`summary:` keys (which take precedence
 * over central resolution in ImpactResolver's fallback chain). Shared between
 * the inventory gate test and measurement scripts.
 *
 * Scan method: for each `logEvent(` call site in src/engine, extract the
 * argument list by balanced-delimiter scanning (string/comment/template
 * aware), split top-level arguments, and inspect the data argument (3rd
 * positional) for depth-1 `title:`/`summary:` keys in an inline object
 * literal. Variable-referenced data payloads are not statically visible —
 * the corpus runtime cross-check covers that gap.
 */
import { readFileSync } from "fs";
import { join, relative } from "path";
import { findFiles, SRC } from "@tests/helpers/fsScan";

/** Extract balanced-delimited span starting at `open` index of `text`. */
function extractBalanced(text: string, open: number): string | null {
  const pairs: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
  if (!pairs[text[open]]) return null;
  let depth = 0;
  let i = open;
  const stack: string[] = [];
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      i++;
      while (i < text.length) {
        if (text[i] === "\\") {
          i += 2;
          continue;
        }
        if (text[i] === quote) break;
        i++;
      }
      i++;
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (pairs[ch]) {
      stack.push(pairs[ch]);
      depth++;
    } else if (ch === ")" || ch === "}" || ch === "]") {
      const expected = stack.pop();
      depth--;
      if (ch !== expected) return null;
      if (depth === 0) return text.slice(open, i + 1);
    }
    i++;
  }
  return null;
}

/** Split an argument-list span `(a, b, c)` into top-level arguments. */
function splitTopLevelArgs(span: string): string[] {
  const inner = span.slice(1, -1);
  const args: string[] = [];
  let depth = 0;
  let current = "";
  let i = 0;
  while (i < inner.length) {
    const ch = inner[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      current += ch;
      i++;
      while (i < inner.length) {
        current += inner[i];
        if (inner[i] === "\\") {
          current += inner[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (inner[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === "(" || ch === "{" || ch === "[") depth++;
    if (ch === ")" || ch === "}" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      args.push(current.trim());
      current = "";
      i++;
      continue;
    }
    current += ch;
    i++;
  }
  if (current.trim()) args.push(current.trim());
  return args;
}

/** Depth-1 keys of an inline object literal, or null if not an object literal. */
function depthOneKeys(objLiteral: string): string[] | null {
  const trimmed = objLiteral.trim();
  if (!trimmed.startsWith("{")) return null;
  const keys: string[] = [];
  let depth = 0;
  let i = 1;
  let keyStart = -1;
  while (i < trimmed.length - 1) {
    const ch = trimmed[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      i++;
      while (i < trimmed.length && trimmed[i] !== quote) {
        if (trimmed[i] === "\\") i++;
        i++;
      }
    } else if (ch === "{" || ch === "[" || ch === "(") {
      depth++;
    } else if (ch === "}" || ch === "]" || ch === ")") {
      depth--;
    } else if (depth === 0 && /[A-Za-z_$]/.test(ch) && keyStart === -1) {
      keyStart = i;
    } else if (depth === 0 && ch === ":" && keyStart !== -1) {
      keys.push(trimmed.slice(keyStart, i).trim());
      keyStart = -1;
    } else if (depth === 0 && ch === ",") {
      keyStart = -1;
    }
    i++;
  }
  return keys;
}

export interface HandWriterEntry {
  file: string;
  keys: string[];
}

/** Scan all of src/engine for impact-queued events with hand-written data text. */
export function scanHandWrittenEventText(): HandWriterEntry[] {
  const engineDir = join(SRC, "engine");
  const files = findFiles(engineDir, { exts: [".ts"], exclude: /\.(test|spec)\./ });
  const out: HandWriterEntry[] = [];
  for (const file of files) {
    const content = readFileSync(file, "utf-8");
    const keysFound = new Set<string>();
    let idx = 0;
    while (true) {
      const hit = content.indexOf("logEvent(", idx);
      if (hit === -1) break;
      idx = hit + "logEvent(".length;
      const openParen = hit + "logEvent".length;
      const span = extractBalanced(content, openParen);
      if (!span) continue;
      const args = splitTopLevelArgs(span);
      if (args.length < 3) continue;
      const keys = depthOneKeys(args[2]);
      if (!keys) continue;
      if (keys.includes("title")) keysFound.add("data.title");
      if (keys.includes("summary")) keysFound.add("data.summary");
    }
    if (keysFound.size > 0) {
      out.push({ file: relative(SRC, file).replaceAll("\\", "/"), keys: [...keysFound].sort() });
    }
  }
  return out.sort((a, b) => a.file.localeCompare(b.file));
}
