/**
 * Classification layer over the invocation-assertion audit.
 *
 * Every negative-bare and cardinality-only occurrence must carry a committed
 * classification. Companion-present is derived mechanically from the audit
 * extraction; everything else comes from the hand-reviewed overlay in
 * docs/audit/invocation-assertion-classification.json, keyed line-independently
 * by `file::testName::calleeText`.
 */
import type { InvocationOccurrence } from "./invocationAssertions";

export type InvocationClassification =
  | "upgraded"
  | "companion-present"
  | "legitimate-zero-arg-contract"
  | "legitimate-cardinality-contract"
  | "review-needed";

export interface OverlayEntry {
  classification: Exclude<InvocationClassification, "review-needed">;
  justification?: string;
}

export interface ClassificationOverlay {
  entries?: Record<string, OverlayEntry>;
}

export interface ClassifiedOccurrence {
  key: string;
  classification: InvocationClassification;
  justification?: string;
}

export interface MergedClassification {
  classified: ClassifiedOccurrence[];
  totals: Partial<Record<InvocationClassification, number>>;
  staleOverlayKeys: string[];
  errors: string[];
}

export function occurrenceKey(occ: Pick<InvocationOccurrence, "file" | "testName" | "calleeText">): string {
  return `${occ.file}::${occ.testName ?? "(unknown)"}::${occ.calleeText}`;
}

/** Classify one occurrence: overlay first, then mechanical companion evidence. */
export function classifyOccurrence(
  occ: InvocationOccurrence,
  overlay: ClassificationOverlay,
): ClassifiedOccurrence {
  const key = occurrenceKey(occ);
  const entry = overlay.entries?.[key];
  if (entry) {
    return { key, classification: entry.classification, justification: entry.justification };
  }
  const c = occ.companions;
  const polarityComplete = occ.form === "cardinality-only" && !occ.negative && c.negativeControl;
  if (c.positiveControl || c.stateEvidence || c.exactArgs || polarityComplete) {
    return { key, classification: "companion-present" };
  }
  return { key, classification: "review-needed" };
}

/** Merge audit occurrences with the overlay, surfacing stale keys and malformed entries. */
export function mergeClassification(
  occurrences: InvocationOccurrence[],
  overlay: ClassificationOverlay,
): MergedClassification {
  const classified = occurrences.map((occ) => classifyOccurrence(occ, overlay));
  const totals: Partial<Record<InvocationClassification, number>> = {};
  const errors: string[] = [];
  const presentKeys = new Set<string>();

  for (const item of classified) {
    totals[item.classification] = (totals[item.classification] ?? 0) + 1;
    presentKeys.add(item.key);
    if (
      (item.classification === "legitimate-zero-arg-contract" ||
        item.classification === "legitimate-cardinality-contract") &&
      (!item.justification || item.justification.trim().length === 0)
    ) {
      errors.push(`${item.key}: legitimate-* classification requires a justification`);
    }
  }

  const staleOverlayKeys = Object.keys(overlay.entries ?? {})
    .filter((key) => !presentKeys.has(key))
    .sort();

  return { classified, totals, staleOverlayKeys, errors };
}
