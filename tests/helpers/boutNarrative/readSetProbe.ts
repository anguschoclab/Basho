/**
 * readSetProbe.ts — deep-proxy read-logging instrumentation for the bout
 * narrative input-surface oracle.
 *
 * Wraps generation inputs in recursive proxies that log every property path
 * read. If generation only reads paths inside the declared snapshot schema,
 * capturing exactly those paths at bout time is sufficient for bit-identical
 * render-side regeneration BY CONSTRUCTION — the schema's teeth are this
 * instrumentation rather than mutation/nulling guesswork.
 *
 * Maps/Sets/Dates pass through unwrapped (recorded as container reads at the
 * access point); arrays and plain objects recurse.
 */

export type ReadSet = Map<string, number>;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function wrapReadLogger<T>(obj: T, path: string, reads: ReadSet, depth = 0): T {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object" && typeof obj !== "function") return obj;
  if (obj instanceof Map || obj instanceof Set || obj instanceof Date) {
    reads.set(path, (reads.get(path) ?? 0) + 1);
    return obj;
  }
  if (depth > 14) return obj;

  return new Proxy(obj as object, {
    get(target, prop, receiver) {
      if (typeof prop === "symbol") return Reflect.get(target, prop, receiver);
      const childPath = path ? `${path}.${prop}` : prop;
      reads.set(childPath, (reads.get(childPath) ?? 0) + 1);
      const value = Reflect.get(target, prop, receiver);
      if (Array.isArray(value) || isPlainObject(value)) {
        return wrapReadLogger(value, childPath, reads, depth + 1);
      }
      if (value instanceof Map || value instanceof Set) {
        const containerKey = `${childPath}[[container]]`;
        reads.set(containerKey, (reads.get(containerKey) ?? 0) + 1);
      }
      return value;
    },
  }) as T;
}

/**
 * Match a read path against the schema prefix list. A path matches when it
 * equals a prefix or descends from one (`prefix.`). Array-method artifacts
 * of the proxy instrumentation itself (`.length/.constructor/.filter/…`)
 * are normalized away before matching — they witness the array read, which
 * the parent path already recorded.
 */
export function pathMatchesSchema(path: string, schemaPrefixes: readonly string[]): boolean {
  for (const prefix of schemaPrefixes) {
    if (path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`)) {
      return true;
    }
    // Intermediate-container access: reading `world.competition` carries no
    // information beyond what reads beneath it reveal — and those are logged
    // against the child paths individually. Covered when the read path is a
    // strict ancestor of a schema entry.
    if (prefix.startsWith(`${path}.`)) {
      return true;
    }
  }
  return false;
}

/** Paths the proxy itself introduces — never schema violations. */
const INSTRUMENTATION_ARTIFACTS = /\.(constructor|length|filter|some|find|forEach|map|every|reduce|keys|values|entries|at|includes|indexOf|slice|join|push)(\.\d+|\.\w+)*$/;

export function collectViolations(reads: ReadSet, schemaPrefixes: readonly string[]): string[] {
  const violations: string[] = [];
  for (const path of reads.keys()) {
    if (INSTRUMENTATION_ARTIFACTS.test(path)) continue;
    if (!pathMatchesSchema(path, schemaPrefixes)) violations.push(path);
  }
  return violations.sort();
}
