/**
 * patchDiff.ts
 * ============
 * Minimal-patch computation for the write-volume extinction arc (D6).
 *
 * `diffToPatch(next, base)` computes the smallest deep-union patch that
 * reconstructs `next` when merged over `base`, returning `undefined` when
 * the two are content-identical (no write needed at all).
 *
 * Semantics — matched exactly to the entity-patch merge channel:
 *
 * - **Plain objects recurse per key of `next`.** Keys absent from `next`
 *   are never written — deep-union never deletes by omission, so absent
 *   keys preserve base either way. Keys explicitly valued `undefined`
 *   write when base differs, carrying the same clear semantics a full
 *   write has under entity-patch merge.
 * - **Arrays, Maps, class instances, and primitives are atoms** — they
 *   wholesale-replace under merge, so they are written whole whenever not
 *   content-equal. Arrays compare by deep content (rebuild pipelines mint
 *   fresh array references for identical content); Maps and class
 *   instances compare by reference (conservative — a false positive costs
 *   one write, a false negative would corrupt state).
 *
 * Degenerate edge, accepted: nested keys explicitly valued `undefined`
 * whose base is also undefined/absent are never written — under merge
 * semantics an undefined leaf is indistinguishable from an absent one in
 * every consumer read path (`??`/`||` coercion), and canonical
 * serialization drops undefined keys.
 *
 * The verifier of record for every producer conversion using this helper
 * is the paired byte-equivalence harness
 * (scripts/measure/probe-training-patch-equivalence.ts): deep-union merge
 * of the minimal patch over base reproduces identical leaf values by
 * construction, and the harness proves it in vivo.
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  return Object.getPrototypeOf(value) === Object.prototype;
}

/** Deep content equality over plain data: plain objects recurse, arrays
 *  compare element-wise, everything else by strict equality. */
export function deepContentEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => deepContentEqual(v, b[i]))
    );
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => key in b && deepContentEqual(a[key], b[key]));
}

/**
 * Compute the minimal patch reconstructing `next` over `base`, or
 * `undefined` when content-identical. The return type is loose by design —
 * callers cast into their entity's DeepPartial shape at the write site.
 */
export function diffToPatch(next: unknown, base: unknown): unknown {
  if (deepContentEqual(next, base)) return undefined;

  if (!isPlainObject(next)) {
    // Differing atom — primitive, array, Map, class instance (wholesale-
    // replace under merge), or an explicit-undefined clear. Written whole.
    return next;
  }

  const baseObj = isPlainObject(base) ? base : undefined;
  const patch: Record<string, unknown> = {};
  let changed = false;
  for (const key of Object.keys(next)) {
    const nextVal = next[key];
    const baseVal = baseObj?.[key];
    if (deepContentEqual(nextVal, baseVal)) continue;
    if (nextVal === undefined) {
      // Explicit clear — base is defined here (otherwise deepContentEqual
      // would have caught it), and entity-patch merge honors undefined
      // as deletion.
      patch[key] = undefined;
      changed = true;
      continue;
    }
    const leafDiff = diffToPatch(nextVal, baseVal);
    if (leafDiff !== undefined) {
      patch[key] = leafDiff;
      changed = true;
    }
  }
  return changed ? patch : undefined;
}
