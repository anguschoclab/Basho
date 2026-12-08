/**
 * Common utility types shared across all domains.
 */

export type Id = string;

/**
 * Recursive partial for immutable patch/update channels. Arrays, Maps, and
 * Sets are replacement atoms; plain object fields may be partially updated.
 */
export type DeepPartial<T> = T extends ReadonlyMap<infer _K, infer _V>
  ? T
  : T extends ReadonlySet<infer _V>
    ? T
    : T extends readonly unknown[]
      ? T
      : T extends object
        ? { [K in keyof T]?: DeepPartial<T[K]> }
        : T;

/** Type representing id map. */
export type IdMap<T> = { [key: string]: T | undefined };

/** Type representing id map runtime. */
export type IdMapRuntime<T> = Map<string, T>;
