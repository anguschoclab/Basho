/**
 * Stryker suppression scanner.
 *
 * Scans source for `stryker-disable` comments and enforces suppression
 * quality: valid mutator names, mandatory reasons, block forms closed by
 * matching restores. File-wide unexplained suppression is a defect — every
 * suppression must be scoped, named, and justified.
 */

export const VALID_MUTATOR_NAMES = new Set([
  "all",
  "ArithmeticOperator",
  "ArrayDeclaration",
  "ArrowFunction",
  "BlockStatement",
  "BooleanLiteral",
  "ConditionalExpression",
  "EqualityOperator",
  "LogicalOperator",
  "MethodExpression",
  "ObjectLiteral",
  "OptionalChaining",
  "RegexLiteral",
  "StringLiteral",
  "UnaryOperator",
  "UpdateOperator",
]);

export interface SuppressionEntry {
  file: string;
  line: number;
  form: "next-line" | "block";
  mutatorNames: string[];
  reason?: string;
}

export interface SuppressionScan {
  entries: SuppressionEntry[];
  errors: string[];
}

const DISABLE_NEXT_LINE = /^\/\/\s*stryker-disable-next-line\s+(.+)$/;
const DISABLE_BLOCK = /^\/\/\s*stryker-disable\s+(.+)$/;
const RESTORE = /^\/\/\s*stryker-restore\s+(.+)$/;

function parseMutatorsAndReason(
  tail: string,
): { mutatorNames: string[]; reason?: string } {
  const colonIndex = tail.indexOf(":");
  const mutatorPart = (colonIndex === -1 ? tail : tail.slice(0, colonIndex)).trim();
  const reason = colonIndex === -1 ? undefined : tail.slice(colonIndex + 1).trim();
  const mutatorNames = mutatorPart
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  return { mutatorNames, reason };
}

/** Scan one source string for suppression comments and validate them. */
export function scanSuppressions(source: string, fileName: string): SuppressionScan {
  const entries: SuppressionEntry[] = [];
  const errors: string[] = [];
  const lines = source.split("\n");
  const openBlocks: Array<{ line: number; mutatorNames: string[] }> = [];

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();

    const nextLine = DISABLE_NEXT_LINE.exec(trimmed);
    if (nextLine) {
      const { mutatorNames, reason } = parseMutatorsAndReason(nextLine[1]);
      for (const name of mutatorNames) {
        if (!VALID_MUTATOR_NAMES.has(name)) {
          errors.push(`${fileName}:${lineNumber}: unknown mutator "${name}"`);
        }
      }
      if (!reason || reason.length === 0) {
        errors.push(`${fileName}:${lineNumber}: stryker-disable-next-line missing a reason`);
      }
      entries.push({
        file: fileName,
        line: lineNumber + 1,
        form: "next-line",
        mutatorNames,
        reason,
      });
      return;
    }

    const block = DISABLE_BLOCK.exec(trimmed);
    if (block) {
      const { mutatorNames, reason } = parseMutatorsAndReason(block[1]);
      for (const name of mutatorNames) {
        if (!VALID_MUTATOR_NAMES.has(name)) {
          errors.push(`${fileName}:${lineNumber}: unknown mutator "${name}"`);
        }
      }
      if (!reason || reason.length === 0) {
        errors.push(`${fileName}:${lineNumber}: stryker-disable missing a reason`);
      }
      openBlocks.push({ line: lineNumber, mutatorNames });
      entries.push({
        file: fileName,
        line: lineNumber,
        form: "block",
        mutatorNames,
        reason,
      });
      return;
    }

    const restore = RESTORE.exec(trimmed);
    if (restore) {
      const { mutatorNames } = parseMutatorsAndReason(restore[1]);
      const matchIndex = openBlocks.findIndex(
        (open) => open.mutatorNames.some((name) => mutatorNames.includes(name)) || mutatorNames.includes("all"),
      );
      if (matchIndex === -1) {
        errors.push(`${fileName}:${lineNumber}: stryker-restore without a matching disable`);
      } else {
        openBlocks.splice(matchIndex, 1);
      }
    }
  });

  for (const open of openBlocks) {
    errors.push(
      `${fileName}:${open.line}: unclosed stryker-disable block — file-wide unexplained suppression is not allowed; close with stryker-restore`,
    );
  }

  return { entries, errors };
}
