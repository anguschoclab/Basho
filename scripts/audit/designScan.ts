/**
 * designScan.ts
 * =============
 * Mechanical design-bible violation scan, shared between:
 *   - CLI inventory output (bun scripts/audit/designScan.ts -> docs/audit/design-violations.csv)
 *   - the tests/unit/audit/designBible.test.ts gate
 *
 * Each rule is a named RegExp scan over production source lines. Rules map to
 * design-bible sections; severity drives Phase 5 fix ordering.
 */

import { readFileSync } from "fs";
import { join, relative } from "path";
import { fileURLToPath } from "url";
import { walkSources } from "./lib/sourceWalk";

const __filename = fileURLToPath(import.meta.url);
const ROOT = join(__filename, "..", "..", "..");
const SRC = join(ROOT, "src");

export interface DesignViolation {
  file: string;
  line: number;
  rule: string;
  severity: "P0" | "P1" | "P2";
  bibleRef: string;
  snippet: string;
}

interface Rule {
  id: string;
  severity: "P0" | "P1" | "P2";
  bibleRef: string;
  pattern: RegExp;
  /** scopes: which top-level src dirs the rule applies to */
  scopes: string[];
  /** skip lines matching this (comments, allowlists) */
  skip?: RegExp;
  /** file paths exempt from this rule (relative-path regex, e.g. canvas literal palette) */
  exempt?: RegExp;
  /** additional pattern that must appear within lookaheadSpan lines (incl. this line).
   *  A function form allows token-aware detection a flat regex cannot express. */
  lookahead?: RegExp | ((window: string) => boolean);
  /** how many lines ahead the lookahead may match */
  lookaheadSpan?: number;
}

/**
 * Numeric-payload detection for the numeric-in-display-font rule (V22-23).
 *
 * The design bible requires every number in a stat block to render in
 * `font-mono tabular-nums`; proportional display type is for prose/headings.
 * A flat regex cannot tell `{cup.startedAtWeek}` (numeric) from `{weekLabel}`
 * (text) — both are bare variables — so detection tokenizes the leading JSX
 * expression: camelCase/snake segments of the member chain are matched
 * case-insensitively against numeric-signal tokens, with text-signal tokens
 * (label/name/title…) suppressing the hit.
 */
const NUMERIC_SIGNAL_TOKENS = new Set([
  "count",
  "total",
  "score",
  "wins",
  "losses",
  "points",
  "amount",
  "yen",
  "funds",
  "fee",
  "price",
  "rate",
  "streak",
  "record",
  "number",
  "length",
  "year",
  "week",
  "power",
  "val",
  "value",
  "ca",
  "stat",
  "stats",
  "strength",
  "speed",
  "stamina",
  "technique",
  "pace",
]);
/** Presence of these tokens marks the payload as prose, not data. */
const TEXT_SIGNAL_TOKENS = new Set(["label", "name", "title", "text", "copy", "ja", "kanji"]);
/** Numeric string formatters — a call to one of these is numeric by contract.
 *  Text formatters (formatRegionLabel, format*Label) are deliberately absent. */
const NUMERIC_FORMATTER_RE =
  /^>\s*\{(?:formatYen|formatYenToMan|formatNumber|formatCurrency|formatPercent|formatCompactNumber)\s*\(/;

function numericPayloadInWindow(window: string): boolean {
  // design-ok: inline documented exemption, same convention as fallback-fabricated-fact.
  if (/design-ok:/.test(window)) return false;

  // Anchor at the close of the opening tag carrying font-display, then analyze
  // only what immediately follows. Scanning the raw window instead would bleed
  // into sibling elements — a static heading (<h3>Registry</h3>) followed by a
  // count badge is not a violation; the numeral must be THIS element's payload.
  const classIdx = window.indexOf("font-display");
  const tagEnd = window.indexOf(">", classIdx);
  if (classIdx === -1 || tagEnd === -1) return false;
  const content = window.slice(tagEnd);

  // Literal numeral payload: >123<, >{42}<, >¥1,000<, >{95}%<
  if (/^>\s*\{?\s*[¥£$%\d][\d,.]*\s*\}?\s*</.test(content)) return true;

  // Numeric formatter call opening the payload: {formatYen(…)}, {x.toFixed(…)}
  if (NUMERIC_FORMATTER_RE.test(content)) return true;
  if (/^>\s*\{[^{}<]{0,80}?\.(?:toFixed|toLocaleString)\s*\(/.test(content)) return true;

  // Leading JSX expression payload — analyze the first {…} expression.
  const m = content.match(/^>\s*\{\s*([^{}<]{1,120}?)\s*\}/);
  if (!m) return false;
  const expr = m[1].trim();

  // Arithmetic ordinal: {i + 1} — leaderboard/draw positions.
  if (/^[a-zA-Z_$][\w$]*\s*\+\s*\d+$/.test(expr)) return true;

  // `.length` terminal anywhere in the payload — a rendered count.
  if (/\.length\s*$/.test(expr)) return true;

  // Tokenize the leading identifier chain (member access incl. optional
  // chaining; the chain ends at the first non-chain character such as "(").
  const chain = expr.match(/^[a-zA-Z_$][\w$?.]*/)?.[0] ?? "";
  const tokens = chain
    .split(/[?.]+/)
    .flatMap((seg) => seg.split(/(?=[A-Z])|_/))
    .map((t) => t.toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return false;
  if (tokens.some((t) => TEXT_SIGNAL_TOKENS.has(t))) return false;
  return tokens.some((t) => NUMERIC_SIGNAL_TOKENS.has(t));
}

const RULES: Rule[] = [
  {
    id: "hex-color",
    severity: "P0",
    bibleRef: "§1.1 colors — tokens only",
    pattern: /#[0-9a-fA-F]{3,8}\b/,
    scopes: ["pages", "components", "state", "hooks", "presenters"],
    skip: /^\s*(\/\/|\*|text-\[10px)/,
  },
  {
    id: "rgb-color",
    severity: "P0",
    bibleRef: "§1.1 colors — tokens only",
    pattern: /\brgba?\s*\(/,
    scopes: ["pages", "components", "state", "hooks", "presenters"],
    skip: /^\s*(\/\/|\*)|rgba?\(\s*var\(--/,
  },
  {
    id: "banned-gradient",
    severity: "P0",
    bibleRef: "§1.3/§3.3 anti-patterns — no decorative gradients",
    pattern:
      /bg-gradient|from-(purple|violet|fuchsia|indigo-5)|via-(purple|violet|fuchsia)|to-(purple|violet|fuchsia)/,
    scopes: ["pages", "components", "state", "hooks", "presenters"],
  },
  {
    id: "glassmorphism",
    severity: "P1",
    bibleRef: "§3.3 anti-patterns — no glassmorphism",
    pattern: /backdrop-blur|bg-white\/[0-9]|bg-black\/[0-9].*blur/,
    scopes: ["pages", "components", "state"],
  },
  {
    id: "banned-font",
    severity: "P0",
    bibleRef: "§2.1 typography — Shippori/Spectral/JetBrains only",
    pattern: /font-sans\b|\bInter\b|\bRoboto\b|system-ui|ui-sans/,
    scopes: ["pages", "components", "state", "hooks"],
    skip: /font-serif-jp|font-display|font-body|font-mono|import |require\(/,
  },
  {
    id: "hardcoded-palette",
    severity: "P0",
    bibleRef: "§1.1 colors — tokens only, no raw palette classes",
    pattern:
      /\b(?:text|bg|border|ring|fill|stroke|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d/,
    scopes: ["pages", "components", "state"],
  },
  {
    id: "italic-numerals",
    severity: "P2",
    bibleRef: "§2.3 data display — numerals never italic",
    // italic class on this line + numeric/rank content within 3 lines
    pattern: /italic/,
    lookahead:
      /\{[^}]*\b(record|wins|losses|score|rank|rankLabel|count|total|avg|points|streak)\b[^}]*\}|font-mono/,
    lookaheadSpan: 3,
    scopes: ["pages", "components"],
  },
  {
    id: "oversized-tracking",
    severity: "P2",
    bibleRef: "§2.2 tracking ≤0.15em",
    pattern: /tracking-\[(0\.(1[6-9]|[2-9])\d*em|[1-9]\d*em|[0-9.]+px)\]/,
    scopes: ["pages", "components"],
  },
  {
    id: "arbitrary-text-size",
    severity: "P1",
    bibleRef: "§2.2 type scale — no arbitrary px sizes",
    pattern: /text-\[(?!10px|11px|12px)\d+(\.\d+)?px\]/,
    scopes: ["pages", "components"],
  },
  {
    id: "generic-pill",
    severity: "P2",
    bibleRef: "§5.x components — no generic pills",
    pattern: /rounded-full.*(badge|status|chip)|badge.*rounded-full/i,
    scopes: ["pages", "components"],
  },
  {
    id: "screaming-copy",
    severity: "P2",
    bibleRef: "§11 writing style — no SCREAMING_SNAKE display copy",
    // requires an underscore — single uppercase words (eyebrows, badges) are the
    // sanctioned mono style; SECTOR_ALPHA-style snake tokens are the violation
    pattern: /["'`>][A-Z][A-Z_]{2,}_[A-Z_]*[A-Z]["'<`]/,
    scopes: ["pages", "components"],
    skip: /import|from |require\(|const |className=|data-testid|key=|id=|type:|sendCommand|command|_SIM|_CMD|aria-|role=|includes\(|===|!==|filterTypes|startsWith|endsWith|\.test\(|match\(/,
  },
  {
    id: "hardcoded-hsl",
    severity: "P0",
    bibleRef: "§2 colors — tokens only, no hardcoded HSL",
    // hsl(222 32% 5%) is a violation; hsl(var(--gold) / 0.4) is not.
    pattern: /\bhsl\(\s*(?!var\s*\()\d/,
    scopes: ["pages", "components", "state", "hooks", "presenters", "constants"],
    skip: /^\s*(\/\/|\/\*|\*)/,
    // drawingPalette is the sanctioned single source of canvas/SVG literals
    exempt: /constants\/ui\/drawingPalette\.ts$/,
  },
  {
    id: "raw-white-black",
    severity: "P0",
    bibleRef: "§2 colors — tokens only, no raw white/black utilities",
    // text-white, bg-black/80, border-white/20, from-black, ring-white/10, etc.
    pattern:
      /\b(?:text|bg|border|ring|fill|stroke|divide|placeholder|accent|caret|shadow|outline|decoration|from|via|to)-(?:white|black)(?:\/\d+)?\b/,
    scopes: ["pages", "components", "state"],
    skip: /^\s*(\/\/|\/\*|\*)/,
  },
  {
    id: "rgba-shadow",
    severity: "P1",
    bibleRef: "§2 colors — tokens only, no raw rgb()/rgba() shadows",
    // no \b — arbitrary classes like shadow-[..._rgba(0,0,0,.5)] are preceded by "_"
    pattern: /[^a-zA-Z]rgba?\(\s*\d|\brgba?\(\s*\d/,
    scopes: ["pages", "components", "state", "hooks", "presenters", "constants"],
    skip: /^\s*(\/\/|\/\*|\*)/,
    exempt: /constants\/ui\/drawingPalette\.ts$/,
  },
  {
    id: "inline-oversized-tracking",
    severity: "P2",
    bibleRef: "§3.3 tracking ≤0.15em",
    // letterSpacing: "0.18em" / letterSpacing="0.2em" / letterSpacing: "1em"
    pattern: /letterSpacing\s*[:=]\s*["'`](?:0?\.(?:1[6-9]|[2-9])|[1-9])\d*em["'`]/,
    scopes: ["pages", "components"],
    skip: /^\s*(\/\/|\/\*|\*)/,
  },
  {
    id: "cosplay-copy",
    severity: "P2",
    bibleRef: "§11 writing style — no HUD-cosplay institutional language",
    // Bare "Intelligence"/"Institution" are banned labels per §11; "Institutional"
    // (JSA/federation domain) is allowed and does not match the \b-word form.
    pattern:
      /\b(?:Control Center|CONTROL CENTER|Institutional Interface|Institutional Grade|Scout Intel|Scouting Intelligence|intelligence network|Intel requested|Perception Intel|COMMAND CENTER|Intelligence|Institution)\b/,
    scopes: ["pages", "components", "constants", "hooks", "engine", "presenters"],
    skip: /^\s*(\/\/|\/\*|\*)|import |from |require\(|templatePath/,
  },
  {
    id: "na-placeholder",
    severity: "P2",
    bibleRef: '§11 writing style — never "N/A"; use — (em dash) for missing data',
    pattern: /\bN\/A\b/,
    scopes: ["pages", "components", "state", "hooks", "presenters"],
    skip: /^\s*(\/\/|\/\*|\*)|import |from |require\(/,
  },
  {
    // Wave 10 item 7 — generalized form of the V22-23 instance pins: numeric
    // stat content inside proportional display type. Detection heuristic: a
    // font-display class line whose element body (same line or next) is a bare
    // number, a yen/percent figure, or a stat-ish variable rendered alone —
    // the shapes that belong in font-mono tabular-nums. Display type stays
    // legal for headings/labels/prose; the lookahead restricts to numeric
    // payloads so prose headlines never fire.
    // V22-23 closure: the regex lookahead missed every real-world shape
    // (member chains, camelCase keywords, formatter calls), so detection moved
    // into numericPayloadInWindow — token-aware, with design-ok exemptions.
    id: "numeric-in-display-font",
    severity: "P1",
    bibleRef: "§3.3 data display — numbers in stat blocks use font-mono tabular-nums",
    pattern: /font-display/,
    lookahead: numericPayloadInWindow,
    lookaheadSpan: 3,
    scopes: ["pages", "components"],
    skip: /^\s*(\/\/|\/\*|\*)|font-mono|tabular-nums/,
  },
  {
    // Wave 10 item 7 — fallback-fact fabrication (the V22-22 class): a missing
    // value coerced to an invented display fact. In fog-of-war UI, an absent
    // paBand/origin/side/rank must render as an honest dash or hidden row,
    // never as "average"/"East"/"Japan"/"unknown" — those assert knowledge the
    // game does not have. Literal-string fallbacks on display paths are the
    // mechanically detectable shape.
    id: "fallback-fabricated-fact",
    severity: "P1",
    bibleRef: "§11 honesty — missing data renders as — or hidden, never an invented value",
    pattern:
      /(\?\?|\|\|)\s*["'`](average|East|West|Japan|balanced|standard|normal)["'`]/,
    scopes: ["pages", "components", "presenters"],
    // design-ok: <reason> on the line documents a legitimate default — e.g. an
    // engine-neutral domain value (missing effortLevel IS standard effort in
    // the engine) or a non-textual visual-generation constant. The exemption
    // requires the justification to exist in source, keeping it auditable.
    skip: /^\s*(\/\/|\/\*|\*)|import |require\(|label[A-Z]|\bi18n\b|design-ok:/,
  },
];

// ─── Walk ────────────────────────────────────────────────────────────────────

function* walk(dir: string): Generator<string> {
  yield* walkSources(dir, {
    skipDirs: ["node_modules", "tests"],
    excludeTestFiles: true,
  });
}

export function scanDesignViolations(): DesignViolation[] {
  const out: DesignViolation[] = [];
  for (const file of walk(SRC)) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    const top = rel.split("/")[1]; // src/<top>/...
    const src = readFileSync(file, "utf8");
    const lines = src.split("\n");
    for (const rule of RULES) {
      if (!rule.scopes.includes(top)) continue;
      if (rule.exempt?.test(rel)) continue;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!rule.pattern.test(line)) continue;
        if (rule.skip?.test(line)) continue;
        if (rule.lookahead) {
          const window = lines.slice(i, i + (rule.lookaheadSpan ?? 1)).join(" ");
          const hit =
            typeof rule.lookahead === "function"
              ? rule.lookahead(window)
              : rule.lookahead.test(window);
          if (!hit) continue;
        }
        out.push({
          file: rel,
          line: i + 1,
          rule: rule.id,
          severity: rule.severity,
          bibleRef: rule.bibleRef,
          snippet: line.trim().slice(0, 120),
        });
      }
    }
  }
  return out;
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const violations = scanDesignViolations();
  const escapeCsv = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const csv = [
    "file,line,rule,severity,bibleRef,snippet",
    ...violations.map(
      (v) =>
        `${v.file},${v.line},${v.rule},${v.severity},${escapeCsv(v.bibleRef)},${escapeCsv(v.snippet)}`
    ),
  ].join("\n");
  const out = join(ROOT, "docs", "audit", "design-violations.csv");
  const { mkdirSync, writeFileSync } = await import("fs");
  mkdirSync(join(out, ".."), { recursive: true });
  writeFileSync(out, csv + "\n");
  const counts = new Map<string, number>();
  for (const v of violations) counts.set(v.rule, (counts.get(v.rule) ?? 0) + 1);
  console.log(
    `${violations.length} violations across ${new Set(violations.map((v) => v.file)).size} files`
  );
  for (const [r, n] of [...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) console.log(`  ${r}: ${n}`);
}
