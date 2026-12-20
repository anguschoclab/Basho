/**
 * src/engine/utils/objectMerge.ts
 * ================================
 * Deep merge and nested field utilities.
 * Extracted from ImpactBuilder for SRP separation.
 *
 * deepMerge semantics (pinned in tests/unit/engine/utils/objectMerge.test.ts):
 * - Recursion is confined to PLAIN objects (prototype is Object.prototype or
 *   null). Everything else — arrays, Maps, Sets, class instances, Dates —
 *   is wholesale-REPLACED by the source value, never recursed into. The
 *   naive object check corrupted Maps into `{}` because entries are not
 *   own-enumerable properties; basho.standings and preBashoAssessment carry
 *   nested Maps reachable through impact segment channels, so the guard is
 *   load-bearing, not cosmetic.
 * - `undefined` source values overwrite — the explicit-clearing idiom.
 * - The merge never mutates either input; the result shares no object
 *   identity with the target along written paths.
 */

import type { DeepPartial } from "@/engine/types/common";

/** True only for plain objects — the shapes deepMerge is allowed to recurse into. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function deepMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  if (!isPlainObject(target)) return source;
  if (!isPlainObject(source)) return source;

  const output: Record<string, unknown> = { ...target };

  for (const key in source) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      if (isPlainObject(source[key]) && isPlainObject(target[key])) {
        output[key] = deepMerge(
          target[key] as Record<string, unknown>,
          source[key] as Record<string, unknown>
        );
      } else {
        output[key] = source[key];
      }
    }
  }

  return output;
}

/**
 * Apply an entity patch to a complete entity at a type boundary. The patch is
 * already constrained to the entity's shape; this helper centralizes the
 * unavoidable runtime/type reconciliation in one place instead of spreading
 * assertions through callers.
 */
export function mergeEntityPatch<T extends object>(base: T, patch: DeepPartial<NoInfer<T>>): T {
  return deepMerge(base as Record<string, unknown>, patch as Record<string, unknown>) as T;
}

export function setNestedField(
  obj: Record<string, unknown>,
  path: string,
  value: unknown
): Record<string, unknown> {
  const keys = path.split(".");
  const result = { ...obj };
  let current = result as Record<string, unknown>;

  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (!(key in current)) {
      current[key] = {};
    }
    const currentValue = current[key];
    current[key] =
      typeof currentValue === "object" && currentValue !== null ? { ...currentValue } : {};
    current = current[key] as Record<string, unknown>;
  }

  current[keys[keys.length - 1]] = value;
  return result;
}
