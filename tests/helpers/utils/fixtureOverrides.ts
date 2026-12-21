/**
 * Fixture-specific deep override semantics.
 *
 * Unlike production object merges, test fixtures need class instances, Maps,
 * Sets, and arrays treated as replacement atoms. Only plain objects are
 * recursively merged. Present `undefined` is explicit: it clears the key.
 */

type PlainObject = Record<string, unknown>;

export type FixtureOverrides<T> = T extends ReadonlyMap<infer _K, infer _V>
  ? T
  : T extends ReadonlySet<infer _V>
    ? T
    : T extends readonly unknown[]
      ? T
      : T extends object
        ? { [K in keyof T]?: FixtureOverrides<T[K]> }
        : T;

function isPlainObject(value: unknown): value is PlainObject {
  if (typeof value !== "object" || value === null) return false;
  const prototype = Object.getPrototypeOf(value) as object | null;
  return prototype === Object.prototype || prototype === null;
}

function mergeUnknown(base: unknown, override: unknown): unknown {
  if (override === undefined) return undefined;
  if (!isPlainObject(base) || !isPlainObject(override)) return override;

  const merged: PlainObject = { ...base };
  for (const [key, overrideValue] of Object.entries(override)) {
    merged[key] = key in base ? mergeUnknown(base[key], overrideValue) : overrideValue;
  }
  return merged;
}

/**
 * Return a fixture with plain-object overrides deeply merged into `base`.
 *
 * TESTED FIXTURE INFRASTRUCTURE: the terminal `as T` is the single sanctioned
 * generic cast in the fixture system — `mergeUnknown` operates on erased
 * plain objects and the `FixtureOverrides<T>` input type is what actually
 * constrains callers. The merge semantics themselves (replacement atoms,
 * undefined-clears, deep plain-object merge) are pinned exhaustively in
 * tests/unit/helpers/fixtureOverrides.test.ts. Do not widen this cast or
 * copy it into test files — construct fixtures through typed factory
 * contracts instead.
 */
export function mergeFixture<T>(base: T, overrides: FixtureOverrides<T> = {} as FixtureOverrides<T>): T {
  return mergeUnknown(base, overrides) as T;
}
