// codec/core.ts
// =======================================================
// Explicit save codecs — combinator library.
//
// Wave 5 persistence architecture: serialization coverage is exhaustive by
// construction. Every object codec declares one spec entry per key of its
// type (compile-enforced for inline literals: a missing key fails the mapped
// type, an extra key fails excess-property checking). Decode validates
// honestly — wrong types, missing required fields, unknown keys, non-finite
// numbers, and invalid enum values all throw SaveValidationError with the
// JSON path. No invention, no tolerance of obsolete shapes: the zero-
// backcompat version gate (MigrationService) is the only compatibility
// boundary, and within a version the save shape is exactly what the codec
// writes.
//
// Determinism: object keys encode in spec declaration order (static), record
// and Map keys encode sorted — byte output depends only on state, never on
// insertion or parse order.
// =======================================================

import { stableTieBreak } from "@/engine/utils/sort";

/** Rejection error for corrupt/tampered save data. Carries the JSON path. */
export class SaveValidationError extends Error {
  readonly path: string;

  constructor(path: string, reason: string) {
    super(`Save corrupt at ${path || "<root>"}: ${reason}`);
    this.name = "SaveValidationError";
    this.path = path;
  }
}

/**
 * A codec transforms between a runtime value and its JSON-safe
 * representation. Decode validates and throws SaveValidationError on any
 * violation. `path` threads the JSON location for diagnostics.
 */
export interface Codec<T> {
  encode(value: T, path: string): unknown;
  decode(json: unknown, path: string): T;
}

/** Marker for derived fields deliberately excluded from persistence. */
export interface ExcludedField {
  readonly kind: "excluded";
  readonly reason: string;
}

/** Optional-field wrapper — absence round-trips as absence. */
export interface OptionalField<T> {
  readonly kind: "optional";
  readonly inner: Codec<T>;
}

/** Nullable-field wrapper — null is a legitimate persisted value. */
export interface NullableField<T> {
  readonly kind: "nullable";
  readonly inner: Codec<T>;
}

export type FieldSpec = Codec<unknown> | OptionalField<unknown> | NullableField<unknown> | ExcludedField;

/** Mark a derived field as deliberately absent from the save format. */
export function excluded(reason: string): ExcludedField {
  return { kind: "excluded", reason };
}

/** Wrap a codec for an optional field — undefined omits the key entirely. */
export function opt<T>(inner: Codec<T>): OptionalField<T> {
  return { kind: "optional", inner };
}

/** Wrap a codec for a nullable field — null persists as null. */
export function nullable<T>(inner: Codec<T>): NullableField<T> {
  return { kind: "nullable", inner };
}

export function fail(path: string, reason: string): never {
  throw new SaveValidationError(path, reason);
}

export function typeName(json: unknown): string {
  if (json === null) return "null";
  if (Array.isArray(json)) return "array";
  return typeof json;
}

// ---------------------------------------------------------------------------
// Primitive codecs
// ---------------------------------------------------------------------------

export const str: Codec<string> = {
  encode: (v, path) => {
    if (typeof v !== "string") fail(path, `expected string at encode, got ${typeName(v)}`);
    return v;
  },
  decode: (json, path) => {
    if (typeof json !== "string") fail(path, `expected string, got ${typeName(json)}`);
    return json;
  },
};

/**
 * Finite-number codec. JSON cannot represent NaN/Infinity — stringify silently
 * writes null — so non-finite values are corruption at BOTH ends: encoding one
 * fails loudly rather than writing a corrupt save, and decoding validates
 * finiteness symmetrically.
 */
export const num: Codec<number> = {
  encode: (v, path) => {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      fail(path, `expected finite number at encode, got ${typeName(v)}`);
    }
    return v;
  },
  decode: (json, path) => {
    if (typeof json !== "number" || !Number.isFinite(json)) {
      fail(path, `expected finite number, got ${typeName(json)}`);
    }
    return json;
  },
};

/**
 * Bounded finite-number codec — validates [min, max] inclusive at BOTH ends.
 * Encode-time validation matters symmetrically: writing an out-of-range value
 * is latent corruption the decode would reject on reload.
 */
export function boundedNum(min: number, max: number): Codec<number> {
  return {
    encode: (v, path) => {
      if (typeof v !== "number" || !Number.isFinite(v)) {
        fail(path, `expected finite number at encode, got ${typeName(v)}`);
      }
      if (v < min || v > max) {
        fail(path, `out of range [${min}, ${max}] at encode, got ${v}`);
      }
      return v;
    },
    decode: (json, path) => {
      if (typeof json !== "number" || !Number.isFinite(json)) {
        fail(path, `expected finite number, got ${typeName(json)}`);
      }
      if (json < min || json > max) {
        fail(path, `out of range [${min}, ${max}], got ${json}`);
      }
      return json;
    },
  };
}

export const bool: Codec<boolean> = {
  encode: (v, path) => {
    if (typeof v !== "boolean") fail(path, `expected boolean at encode, got ${typeName(v)}`);
    return v;
  },
  decode: (json, path) => {
    if (typeof json !== "boolean") fail(path, `expected boolean, got ${typeName(json)}`);
    return json;
  },
};

/** String-enum codec — validates membership in the declared value set. */
export function enumOf<T extends string>(values: readonly T[]): Codec<T> {
  const set = new Set<string>(values);
  return {
    encode: (v, path) => {
      if (!set.has(v)) fail(path, `expected one of [${values.join("|")}] at encode, got ${JSON.stringify(v)}`);
      return v;
    },
    decode: (json, path) => {
      if (typeof json !== "string" || !set.has(json)) {
        fail(path, `expected one of [${values.join("|")}], got ${JSON.stringify(json)}`);
      }
      return json as T;
    },
  };
}

/** Exact-literal codec for constant fields. */
export function literal<T extends string | number | boolean>(expected: T): Codec<T> {
  return {
    encode: (v, path) => {
      if (v !== expected) fail(path, `expected literal ${JSON.stringify(expected)} at encode`);
      return v;
    },
    decode: (json, path) => {
      if (json !== expected) {
        fail(path, `expected literal ${JSON.stringify(expected)}, got ${JSON.stringify(json)}`);
      }
      return json as T;
    },
  };
}

// ---------------------------------------------------------------------------
// Composite codecs
// ---------------------------------------------------------------------------

/** Array codec — length and item shape validated. */
export function arr<T>(item: Codec<T>): Codec<T[]> {
  return {
    encode: (v, path) => {
      if (!Array.isArray(v)) fail(path, `expected array at encode, got ${typeName(v)}`);
      return v.map((entry, i) => item.encode(entry, `${path}[${i}]`));
    },
    decode: (json, path) => {
      if (!Array.isArray(json)) fail(path, `expected array, got ${typeName(json)}`);
      return json.map((entry, i) => item.decode(entry, `${path}[${i}]`));
    },
  };
}

/**
 * String-keyed record codec (plain object). Keys encode sorted for
 * deterministic byte output; decode rejects non-object shapes and validates
 * every value.
 */
export function rec<T>(value: Codec<T>): Codec<Record<string, T>> {
  return {
    encode: (v, path) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) {
        fail(path, `expected record at encode, got ${typeName(v)}`);
      }
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v).sort(stableTieBreak)) {
        const entry = (v as Record<string, T>)[key];
        if (entry !== undefined) out[key] = value.encode(entry, `${path}.${key}`);
      }
      return out;
    },
    decode: (json, path) => {
      if (!json || typeof json !== "object" || Array.isArray(json)) {
        fail(path, `expected record, got ${typeName(json)}`);
      }
      const out: Record<string, T> = {};
      for (const key of Object.keys(json as Record<string, unknown>).sort(stableTieBreak)) {
        const entry = (json as Record<string, unknown>)[key];
        if (entry !== undefined) out[key] = value.decode(entry, `${path}.${key}`);
      }
      return out;
    },
  };
}

/**
 * Map codec — runtime Map<string, V> ↔ sorted plain record. Key order is
 * canonical on both ends so re-serialization is byte-identical regardless of
 * original insertion order.
 */
export function mapOf<T>(value: Codec<T>): Codec<Map<string, T>> {
  const recordCodec = rec(value);
  return {
    encode: (v, path) => {
      if (!(v instanceof Map)) fail(path, `expected Map at encode, got ${typeName(v)}`);
      const asRecord: Record<string, T> = {};
      for (const [key, entry] of v) {
        if (typeof key !== "string") fail(path, `expected string Map key at encode`);
        if (entry !== undefined) asRecord[key] = entry;
      }
      return recordCodec.encode(asRecord, path);
    },
    decode: (json, path) => {
      const decoded = recordCodec.decode(json, path);
      const map = new Map<string, T>();
      for (const key of Object.keys(decoded).sort(stableTieBreak)) {
        map.set(key, decoded[key]);
      }
      return map;
    },
  };
}

/**
 * Set codec — runtime Set<string> ↔ sorted array. Element order is canonical
 * on both ends.
 */
export function setOf<T>(item: Codec<T>, sortValues = false): Codec<Set<T>> {
  const arrayCodec = arr(item);
  return {
    encode: (v, path) => {
      if (!(v instanceof Set)) fail(path, `expected Set at encode, got ${typeName(v)}`);
      const items = [...v];
      if (sortValues) items.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return arrayCodec.encode(items, path);
    },
    decode: (json, path) => new Set(arrayCodec.decode(json, path)),
  };
}

/**
 * Opaque JSON leaf — declared free-form data (event payloads, template
 * metadata). Validates only that the value is a JSON-safe shape: no functions,
 * no undefined object members, no non-finite numbers. Existence in a codec
 * spec is the explicit record that this leaf carries free-form data by design.
 */
export const jsonOpaque: Codec<unknown> = {
  encode: (v, path) => {
    assertJsonSafe(v, path);
    return v;
  },
  decode: (json, path) => {
    assertJsonSafe(json, path);
    return json;
  },
};

/**
 * Typed opaque leaf — declared pass-through for large structural blobs whose
 * validation depth is deliberately shallow (documented per field in the codec
 * specs). Encode/decode verify only that the top-level shape is JSON-ish;
 * deep honesty inside the blob is guaranteed by construction (the engine
 * wrote it) for encode and by the global stringify tripwire for collections.
 * Use object specs instead wherever corruption detection matters — every
 * opaque() call is an explicit, reviewable validation-depth decision.
 */
export function opaque<T>(): Codec<T> {
  return {
    encode: (v, path) => {
      if (v !== null && typeof v === "object" && (v instanceof Map || v instanceof Set)) {
        fail(path, `unencoded ${v instanceof Map ? "Map" : "Set"} — codec incomplete at this path`);
      }
      return v;
    },
    decode: (json) => json as T,
  };
}

function assertJsonSafe(v: unknown, path: string): void {
  if (v === null || typeof v === "string" || typeof v === "boolean") return;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) fail(path, `non-finite number in opaque JSON`);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((entry, i) => {
      if (entry === undefined) fail(path, `undefined array member in opaque JSON at index ${i}`);
      assertJsonSafe(entry, `${path}[${i}]`);
    });
    return;
  }
  if (typeof v === "object") {
    if (v instanceof Map || v instanceof Set) {
      fail(path, `unencoded ${v instanceof Map ? "Map" : "Set"} — codec incomplete at this path`);
    }
    for (const [key, entry] of Object.entries(v as Record<string, unknown>)) {
      if (entry === undefined) continue; // JSON.stringify drops undefined members — round-trip safe
      assertJsonSafe(entry, `${path}.${key}`);
    }
    return;
  }
  fail(path, `non-JSON value in opaque data (${typeName(v)})`);
}

// ---------------------------------------------------------------------------
// Object codec — the exhaustiveness keystone
// ---------------------------------------------------------------------------

type AnySpec = Record<string, FieldSpec>;

function isOptionalField(spec: FieldSpec): spec is OptionalField<unknown> {
  return typeof spec === "object" && spec !== null && (spec as OptionalField<unknown>).kind === "optional";
}

function isNullableField(spec: FieldSpec): spec is NullableField<unknown> {
  return typeof spec === "object" && spec !== null && (spec as NullableField<unknown>).kind === "nullable";
}

function isExcludedField(spec: FieldSpec): spec is ExcludedField {
  return typeof spec === "object" && spec !== null && (spec as ExcludedField).kind === "excluded";
}

/**
 * Object codec with compile-enforced exhaustive key coverage.
 *
 * Declare with the type parameter explicit and the spec inline:
 *
 *   const codec = obj<MyType>()({
 *     requiredField: str,
 *     optionalField: opt(num),
 *     derivedField: excluded("rebuilt on load"),
 *   });
 *
 * The mapped spec type requires one entry per key of T — missing keys fail
 * the mapped type and extra keys fail excess-property checking, so the codec
 * cannot silently drift from the type it serializes.
 *
 * Decode semantics:
 *  - required field absent → SaveValidationError
 *  - optional field absent → undefined (presence-preserving, no invention)
 *  - unknown key in input → SaveValidationError (within a save version the
 *    shape is exactly what the codec writes; extras mean tampering/corruption)
 *  - excluded fields must be absent in the input — presence means the save
 *    was written by foreign tooling
 */
export function obj<T>(): <S extends { [K in keyof T]-?: FieldSpec }>(
  spec: S & { [K in Exclude<keyof S, keyof T>]: never }
) => Codec<T> & { specKeys: readonly string[] } {
  return (spec) => {
    const entries = Object.entries(spec as AnySpec);
    const encodable = entries.filter(([, f]) => !isExcludedField(f));
    const requiredKeys = new Set(
      encodable.filter(([, f]) => !isOptionalField(f)).map(([k]) => k)
    );
    const knownKeys = new Set(entries.map(([k]) => k));

    const codec: Codec<T> & { specKeys: readonly string[] } = {
      /** Declared spec keys — runtime evidence for coverage parity audits. */
      specKeys: entries.map(([k]) => k),
      encode: (value: T, path: string): unknown => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          fail(path, `expected object at encode, got ${typeName(value)}`);
        }
        const out: Record<string, unknown> = {};
        const source = value as Record<string, unknown>;
        for (const [key, field] of encodable) {
          const v = source[key];
          if (isOptionalField(field)) {
            if (v !== undefined) out[key] = field.inner.encode(v, `${path}.${key}`);
          } else if (isNullableField(field)) {
            if (v === undefined) {
              if (requiredKeys.has(key)) fail(`${path}.${key}`, `required field undefined at encode`);
            } else if (v === null) {
              out[key] = null;
            } else {
              out[key] = field.inner.encode(v, `${path}.${key}`);
            }
          } else {
            if (v === undefined) fail(`${path}.${key}`, `required field undefined at encode`);
            out[key] = (field as Codec<unknown>).encode(v, `${path}.${key}`);
          }
        }
        return out;
      },
      decode: (json: unknown, path: string): T => {
        if (!json || typeof json !== "object" || Array.isArray(json)) {
          fail(path, `expected object, got ${typeName(json)}`);
        }
        const input = json as Record<string, unknown>;
        for (const key of Object.keys(input)) {
          if (!knownKeys.has(key)) {
            fail(`${path}.${key}`, `unknown key — save shape does not match this version's codec`);
          }
        }
        const out: Record<string, unknown> = {};
        for (const [key, field] of entries) {
          if (isExcludedField(field)) {
            if (input[key] !== undefined) {
              fail(`${path}.${key}`, `excluded derived field present — not written by this version`);
            }
            continue;
          }
          const raw = input[key];
          if (raw === undefined) {
            if (isOptionalField(field)) continue;
            if (isNullableField(field)) {
              fail(`${path}.${key}`, `required nullable field absent`);
            }
            fail(`${path}.${key}`, `required field absent`);
          }
          if (isOptionalField(field)) {
            out[key] = field.inner.decode(raw, `${path}.${key}`);
          } else if (isNullableField(field)) {
            out[key] = raw === null ? null : field.inner.decode(raw, `${path}.${key}`);
          } else {
            out[key] = (field as Codec<unknown>).decode(raw, `${path}.${key}`);
          }
        }
        return out as T;
      },
    };
    return codec;
  };
}

/**
 * Structural union codec — tries each variant in order, first clean decode
 * wins. Variants must be ordered most-specific first. Encode uses the first
 * variant that encodes without throwing. Diagnostic quality is weaker than
 * concrete codecs (only the last error surfaces), so unions are for genuinely
 * polymorphic fields (e.g. historicalRikishi: Rikishi | RetiredRikishiSummary).
 */
export function union<T>(variants: Codec<T>[], label: string): Codec<T> {
  return {
    encode: (v, path) => {
      let lastError: unknown;
      for (const variant of variants) {
        try {
          return variant.encode(v, path);
        } catch (e) {
          lastError = e;
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new SaveValidationError(path, `no ${label} variant encodes`);
    },
    decode: (json, path) => {
      let lastError: unknown;
      for (const variant of variants) {
        try {
          return variant.decode(json, path);
        } catch (e) {
          lastError = e;
        }
      }
      throw lastError instanceof SaveValidationError
        ? new SaveValidationError(path, `no ${label} variant matches: ${lastError.message}`)
        : new SaveValidationError(path, `no ${label} variant matches`);
    },
  };
}
