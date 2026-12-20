/**
 * engine-reviewer.ts
 * ==================
 * Static analysis tool to review engine code for determinism violations,
 * RNG convention breaches, and tick pipeline correctness.
 */

import { readFileSync } from "fs";
import { join } from "path";
import { walkSources } from "./lib/sourceWalk";

export interface Violation {
  file: string;
  line: number;
  type: string;
  description: string;
}

const ENGINE_DIR = join(__dirname, "../../src/engine");

/** Strip string/comment contents so they don't trigger heuristic checks. */
function stripLiteralAndComments(raw: string): string {
  return raw
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/`(?:\\.|[^`\\])*`/g, "``")
    .replace(/\/\/.*/, "");
}

function pushViolation(
  violations: Violation[],
  filePath: string,
  lineNum: number,
  type: string,
  description: string
): void {
  violations.push({
    file: filePath.replace(__dirname + "/", ""),
    line: lineNum,
    type,
    description,
  });
}

export function reviewSource(content: string, filePath: string): Violation[] {
  const violations: Violation[] = [];
  const lines = content.split("\n");

  lines.forEach((rawLine, index) => {
    const lineNum = index + 1;
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
      return;
    }

    const line = stripLiteralAndComments(rawLine);

    // Check 1: Math.random() usage (only in real code, not comments/strings)
    if (/\bMath\.random\(\)/.test(line) && !line.trim().startsWith("//")) {
      pushViolation(
        violations,
        filePath,
        lineNum,
        "RNG Convention Breach",
        "Math.random() used - must use rngForWorld(), rngFromSeed(), or new SeededRNG()"
      );
    }

    // Check 2: Dead function calls
    if (/\bprocessHeyaFinances\(\)/.test(line) || /\btickWeekEconomics\(\)/.test(line)) {
      pushViolation(
        violations,
        filePath,
        lineNum,
        "Dead Function Call",
        /\bprocessHeyaFinances\(\)/.test(line)
          ? "processHeyaFinances() is deprecated"
          : "tickWeekEconomics() is deprecated"
      );
    }

    // Check 3: Incorrect generateGovernanceHeadline call signature
    if (/\bgenerateGovernanceHeadline\(/.test(line) && !line.includes("{")) {
      pushViolation(
        violations,
        filePath,
        lineNum,
        "Incorrect Call Signature",
        "generateGovernanceHeadline must use named-arg object, not positional arguments"
      );
    }

    // Check 4: BardEngine token mismatches
    if (/(%HEYA_NAME%|%HEYA%)/.test(line)) {
      pushViolation(
        violations,
        filePath,
        lineNum,
        "BardEngine Token Mismatch",
        "Token mismatch detected - check BardEngine token conventions"
      );
    }

    // @world-builder annotation marks intentional world mutations (world
    // creation, lazy init); shared by Check 5 and Check 6 below.
    const hasWorldBuilderAnnotation = rawLine.includes("@world-builder");

    // Check 5: Uuid-label-collision candidates (V14-R01). Seeded-RNG labels
    // that repeat within one world lifetime mint colliding ids/streams. Flag
    // (a) labels interpolating ONLY the year — a per-tick call then collides —
    // and (b) constant label literals shared across multiple call sites.
    // Single-site constant labels are fine (one fresh stream per site).
    // `// @rng-fixed` marks an intentional repeating label.
    if (
      !rawLine.includes("@rng-fixed") &&
      /\b(rngFromSeed|rngForWorld|getSystemRNG)\s*\(/.test(rawLine)
    ) {
      const callMatch = rawLine.match(/\b(?:rngFromSeed|rngForWorld|getSystemRNG)\s*\(([^)\n]*)\)/);
      const parts = (callMatch?.[1] ?? "").split(",");
      if (parts.length >= 3) {
        const labelArg = parts.slice(2).join(",").trim();
        const isLit = (s: string) => /^("[^"]*"|'[^']*'|`[^`$]*`|\d+)$/.test(s.trim());
        // Year-scoped only: every ${...} interpolation in the label mentions
        // `year` and nothing else — per-tick callers mint the same stream.
        const hasYearInterp = /\$\{[^}]*\byear\b[^}]*\}/i.test(labelArg);
        const withoutYear = labelArg.replace(/\$\{[^}]*\byear\b[^}]*\}/gi, "");
        const yearOnlyLabel = hasYearInterp && !withoutYear.includes("${");
        // Fully static: seed+subsystem+label all literals — every call replays
        // the identical stream, so uuid() mints collide by construction.
        const fullyStatic = isLit(parts[0]) && isLit(parts[1]) && isLit(labelArg);
        if (yearOnlyLabel) {
          pushViolation(
            violations,
            filePath,
            lineNum,
            "RNG Label Collision Risk",
            "Seeded-RNG label is year-scoped only — calls more than once per year collide. Add a day/week/entity discriminator or mark intentional with // @rng-fixed"
          );
        } else if (fullyStatic) {
          pushViolation(
            violations,
            filePath,
            lineNum,
            "RNG Label Collision Risk",
            "Seeded-RNG identity is fully static (constant seed+subsystem+label) — every call replays the same stream. Add a discriminator or mark intentional with // @rng-fixed"
          );
        }
      }
    }

    // Check 6: Potential mutable state leaks
    // We look for actual assignment or mutating method calls on a world.* member,
    // not comparisons, destructuring, or safe reads.
    const hasWorldMutation =
      /\bworld(?:\.[A-Za-z_$][\w$]*(?:\[[^\]]+\])?)+\s*(?:(?:\+|-|\*|\/)?|\*\*|%)?=(?![=>])/.test(
        line
      ) ||
      /\bworld(?:\.[A-Za-z_$][\w$]*(?:\[[^\]]+\])?)+\.(?:push|delete|splice|set|shift|unshift|pop|sort|reverse)\s*\(/.test(
        line
      );

    if (
      hasWorldMutation &&
      !hasWorldBuilderAnnotation &&
      !line.includes("structuredClone") &&
      !line.includes("builder") &&
      !line.includes("updateWorldField")
    ) {
      pushViolation(
        violations,
        filePath,
        lineNum,
        "Potential Mutable State Leak",
        "Direct mutation of world state - consider using structuredClone or ImpactBuilder"
      );
    }

    // Check 7: whole-collection worldField writes (§3 extinction). Entity
    // collections are absent from WritableWorldFields, so a literal write
    // only survives a cast — scan for the literal regardless of type tricks.
    if (
      /\bupdateWorldField\(\s*["'](?:staff|rikishi|heyas|oyakata|personIdentities)["']/.test(rawLine)
    ) {
      pushViolation(
        violations,
        filePath,
        lineNum,
        "Whole-Collection WorldField Write",
        "Entity collections are not worldField-writable (WritableWorldFields narrowing) — use the per-entity update channel (staffUpdates/rikishiUpdates/heyaUpdates/oyakataUpdates/personIdentityUpserts)"
      );
    }
  });

  // Check 8: flat-standings scans (§3 extinction). basho.standings is one flat
  // table across every division, and divisions fight structurally different
  // tournaments — min/max/leader computations over the flat table compare
  // incomparable formats. Multi-line analysis: find for-of iterations over a
  // standings-ish expression, then inspect a window for max/leader
  // computation without division scoping. `@standings-whole-table`
  // annotates legitimate whole-table passes (integrity audits, rebuilds).
  const scanWindow = 10;
  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index];
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) continue;
    const line = stripLiteralAndComments(rawLine);
    if (!/\bfor\s*\([^)]*\bof\b[^)]*\b[Ss]tandings\b/.test(line)) continue;

    const windowStart = Math.max(0, index - 3);
    const windowEnd = Math.min(lines.length, index + scanWindow);
    const rawWindowText = lines.slice(windowStart, windowEnd).join("\n");
    const windowLines = lines.slice(windowStart, windowEnd).map((l) => stripLiteralAndComments(l));
    const windowText = windowLines.join("\n");

    if (rawWindowText.includes("@standings-whole-table")) continue;
    if (/\bdivision\b/i.test(windowText)) continue;

    const comparesAgainstMax = /\bwins\s*>\s*(?:maxWins|bestWins|leaderWins|max|best)\b/.test(
      windowText
    );
    const assignsMaxVar = /\b(?:maxWins|bestWins|leaderWins)\s*=\s*[^=]/.test(windowText);
    const mentionsWins = /\.wins\b/.test(windowText);
    if (comparesAgainstMax || (assignsMaxVar && mentionsWins)) {
      pushViolation(
        violations,
        filePath,
        index + 1,
        "Flat Standings Scan",
        "min/max/leader computation iterates the flat cross-division standings table without division scoping — use scopedStandings helpers or annotate legitimate whole-table passes with @standings-whole-table"
      );
    }
  }

  // Check 8b: sort-based flat leaderboard construction — the same defect in
  // its second shape. `[...standings.entries()]` / `Array.from(standings…)`
  // materialized then sorted by wins builds a cross-division ranking without
  // any for-of loop, evading Check 8. Detection: a materialization of a
  // standings-ish map's entries/values, a `.sort(` within the lookahead
  // window, and a wins comparison — unless division scoping or the
  // annotation appears in the window.
  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index];
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) continue;
    const line = stripLiteralAndComments(rawLine);
    const materializes =
      /\.\.\.\s*[A-Za-z0-9_.?()]*[Ss]tandings\s*\?\.\s*entries\(\)|\.\.\.\s*[A-Za-z0-9_.]*[Ss]tandings\.entries\(\)|Array\.from\([^)]*[Ss]tandings[^)]*\.entries\(\)|Array\.from\([^)]*[Ss]tandings\s*\?\?\s*new Map/.test(
        line
      );
    if (!materializes) continue;

    const windowStart = Math.max(0, index - 3);
    const windowEnd = Math.min(lines.length, index + scanWindow);
    const rawWindowText = lines.slice(windowStart, windowEnd).join("\n");
    const windowText = lines
      .slice(windowStart, windowEnd)
      .map((l) => stripLiteralAndComments(l))
      .join("\n");

    if (rawWindowText.includes("@standings-whole-table")) continue;
    if (/\bdivision\b/i.test(windowText)) continue;

    const sortsByWins =
      /\.sort\(/.test(windowText) && /\b\w+\.wins\b|\bb\.wins\b|\ba\.wins\b/.test(windowText);
    if (sortsByWins) {
      pushViolation(
        violations,
        filePath,
        index + 1,
        "Flat Standings Scan",
        "sort-based leaderboard construction materializes the flat cross-division standings table without division scoping — use scopedStandings helpers or annotate legitimate whole-table passes with @standings-whole-table"
      );
    }
  }

  return violations;
}

function checkFile(filePath: string, violations: Violation[]) {
  // Skip test files for static analysis; tests are allowed to construct partial/throwaway states.
  if (filePath.endsWith(".test.ts") || filePath.endsWith(".spec.ts")) {
    return;
  }
  const content = readFileSync(filePath, "utf-8");
  violations.push(...reviewSource(content, filePath));
}

function scanDirectory(dir: string, violations: Violation[]) {
  // .ts only (matches the old walker — .tsx was never scanned here);
  // test files stay IN scope, only node_modules/__tests__ dirs are pruned.
  for (const filePath of walkSources(dir, {
    extensions: [".ts"],
    skipDirs: ["node_modules", "__tests__"],
  })) {
    checkFile(filePath, violations);
  }
}

function main() {
  const violations: Violation[] = [];

  console.log("=== Engine Code Review ===\n");
  console.log("Scanning engine code for violations...\n");

  scanDirectory(ENGINE_DIR, violations);

  if (violations.length === 0) {
    console.log("✅ No violations found!\n");
    console.log("Engine code follows all conventions:");
    console.log("  ✓ Uses seeded RNG (no Math.random)");
    console.log("  ✓ No dead function calls");
    console.log("  ✓ Correct call signatures");
    console.log("  ✓ Proper BardEngine tokens");
    console.log("  ✓ No mutable state leaks");
  } else {
    console.log(`⚠️  Found ${violations.length} violation(s):\n`);

    violations.forEach((v, i) => {
      console.log(`${i + 1}. ${v.type}`);
      console.log(`   File: ${v.file}:${v.line}`);
      console.log(`   ${v.description}\n`);
    });

    console.log("=== Summary ===");
    console.log(`Total violations: ${violations.length}`);
    console.log("\nPlease fix these violations to ensure engine determinism and correctness.");
  }

  process.exit(violations.length > 0 ? 1 : 0);
}

if (import.meta.main) {
  main();
}
