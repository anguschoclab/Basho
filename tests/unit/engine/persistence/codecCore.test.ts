import { describe, it, expect } from "vitest";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import {
  SaveValidationError,
  arr,
  bool,
  enumOf,
  excluded,
  jsonOpaque,
  literal,
  mapOf,
  nullable,
  num,
  obj,
  opt,
  rec,
  setOf,
  str,
  union,
} from "@/engine/persistence/codec/core";

/**
 * Codec combinator semantics — the Wave 5 persistence keystone.
 * These pins define honest validation: wrong types, missing required fields,
 * unknown keys, non-finite numbers, and invalid enums all reject loudly with
 * JSON paths. No invention, no tolerance.
 */

describe("codec core — primitives", () => {
  it("str round-trips and rejects non-strings", () => {
    expect(str.decode(str.encode("abc", "") as string, "")).toBe("abc");
    expect(() => str.decode(5, "x")).toThrow(SaveValidationError);
    expect(() => str.decode(5, "x")).toThrow(/expected string/);
    expect(() => str.decode(null, "x")).toThrow(/got null/);
  });

  it("num rejects non-finite values at both ends", () => {
    expect(num.decode(num.encode(3.5, "") as number, "")).toBe(3.5);
    expect(() => num.encode(NaN, "p")).toThrow(/finite number at encode/);
    expect(() => num.encode(Infinity, "p")).toThrow(/finite number at encode/);
    expect(() => num.decode(NaN, "p")).toThrow(/finite number/);
    expect(() => num.decode("3", "p")).toThrow(/expected finite number, got string/);
  });

  it("bool rejects non-booleans", () => {
    expect(bool.decode(true, "")).toBe(true);
    expect(() => bool.decode(1, "x")).toThrow(/expected boolean, got number/);
  });

  it("enumOf validates membership", () => {
    const phase = enumOf(["interim", "active_basho"] as const);
    expect(phase.decode("interim", "")).toBe("interim");
    expect(() => phase.decode("bogus", "cyclePhase")).toThrow(
      /expected one of \[interim\|active_basho\]/
    );
    expect(() =>
      phase.encode(malformedInput<"interim" | "active_basho">("bogus", "encode must reject out-of-union values"), "p")
    ).toThrow(SaveValidationError);
  });

  it("literal validates constant fields", () => {
    const v = literal("1.0.0");
    expect(v.decode("1.0.0", "")).toBe("1.0.0");
    expect(() => v.decode("2.0.0", "version")).toThrow(/expected literal/);
  });
});

describe("codec core — composites", () => {
  it("arr validates item shape with indexed paths", () => {
    const codec = arr(num);
    expect(codec.decode([1, 2], "")).toEqual([1, 2]);
    expect(() => codec.decode([1, "x"], "list")).toThrow(/list\[1\]/);
    expect(() => codec.decode({}, "list")).toThrow(/expected array, got object/);
  });

  it("rec encodes keys sorted regardless of insertion order", () => {
    const codec = rec(num);
    const a = codec.encode({ b: 1, a: 2, c: 3 }, "");
    expect(Object.keys(a as Record<string, number>)).toEqual(["a", "b", "c"]);
    const roundTripped = codec.decode(JSON.parse(JSON.stringify(a)), "");
    expect(roundTripped).toEqual({ a: 2, b: 1, c: 3 });
    expect(() => codec.decode([1], "r")).toThrow(/expected record/);
  });

  it("mapOf round-trips Maps as sorted records with canonical ordering", () => {
    const codec = mapOf(str);
    const m = new Map([
      ["z", "last"],
      ["a", "first"],
    ]);
    const encoded = codec.encode(m, "") as Record<string, string>;
    expect(Object.keys(encoded)).toEqual(["a", "z"]);
    const decoded = codec.decode(encoded, "");
    expect(decoded instanceof Map).toBe(true);
    expect([...decoded.keys()]).toEqual(["a", "z"]);
    expect(decoded.get("z")).toBe("last");
    expect(() =>
      codec.encode(malformedInput<Map<string, string>>({ a: "x" }, "plain object where the codec expects a Map"), "p")
    ).toThrow(/expected Map at encode/);
  });

  it("setOf round-trips Sets as arrays", () => {
    const codec = setOf(str, true);
    const encoded = codec.encode(new Set(["b", "a"]), "");
    expect(encoded).toEqual(["a", "b"]);
    const decoded = codec.decode(["a", "b"], "");
    expect(decoded instanceof Set).toBe(true);
    expect(decoded.has("a")).toBe(true);
  });

  it("jsonOpaque passes free-form data but rejects non-JSON shapes", () => {
    expect(jsonOpaque.decode({ nested: { deep: [1, "x", null] } }, "")).toEqual({
      nested: { deep: [1, "x", null] },
    });
    expect(() => jsonOpaque.encode(new Map(), "p")).toThrow(/unencoded Map/);
    expect(() => jsonOpaque.encode({ bad: NaN }, "p")).toThrow(/non-finite number/);
    expect(() => jsonOpaque.decode({ fn: undefined }, "p")).not.toThrow(); // undefined members drop in JSON
  });
});

describe("codec core — object codec exhaustiveness", () => {
  interface Sample {
    id: string;
    count: number;
    flag?: boolean;
    note?: string;
    derived?: number;
    maybeNull: string | null;
  }

  const sampleCodec = obj<Sample>()({
    id: str,
    count: num,
    flag: opt(bool),
    note: opt(str),
    derived: excluded("test derived"),
    maybeNull: nullable(str),
  });

  it("round-trips a fully-populated object", () => {
    const value: Sample = { id: "x", count: 3, flag: true, note: "n", maybeNull: null };
    const encoded = sampleCodec.encode(value, "") as Record<string, unknown>;
    expect(encoded).toEqual({ id: "x", count: 3, flag: true, note: "n", maybeNull: null });
    expect("derived" in encoded).toBe(false);
    expect(sampleCodec.decode(encoded, "")).toEqual({ ...value, derived: undefined });
  });

  it("optional absence round-trips as absence — no invention", () => {
    const value: Sample = { id: "x", count: 0, maybeNull: "s" };
    const encoded = sampleCodec.encode(value, "") as Record<string, unknown>;
    expect("flag" in encoded).toBe(false);
    expect("note" in encoded).toBe(false);
    const decoded = sampleCodec.decode(encoded, "");
    expect("flag" in decoded).toBe(false);
    expect(decoded.id).toBe("x");
  });

  it("missing required field rejects with the field path", () => {
    expect(() => sampleCodec.decode({ count: 1, maybeNull: null }, "root")).toThrow(
      /root\.id.*required field absent/
    );
  });

  it("unknown key rejects — within a version the shape is exact", () => {
    expect(() =>
      sampleCodec.decode({ id: "x", count: 1, maybeNull: null, hacker: 1 }, "root")
    ).toThrow(/root\.hacker.*unknown key/);
  });

  it("wrong-typed field rejects with the nested path", () => {
    expect(() =>
      sampleCodec.decode({ id: "x", count: "one", maybeNull: null }, "root")
    ).toThrow(/root\.count/);
  });

  it("excluded field present in input rejects — foreign tooling wrote it", () => {
    expect(() =>
      sampleCodec.decode({ id: "x", count: 1, maybeNull: null, derived: 5 }, "root")
    ).toThrow(/excluded derived field present/);
  });

  it("nullable accepts null but still requires presence", () => {
    expect(() => sampleCodec.decode({ id: "x", count: 1 }, "root")).toThrow(/maybeNull/);
    const decoded = sampleCodec.decode({ id: "x", count: 1, maybeNull: null }, "");
    expect(decoded.maybeNull).toBeNull();
  });

  it("encode rejects missing required values rather than writing a corrupt save", () => {
    expect(() => sampleCodec.encode(malformedInput<Sample>({ count: 1, maybeNull: null }, "missing required id — encode must reject rather than write a corrupt save"), "p")).toThrow(
      /p\.id.*required field undefined at encode/
    );
  });

  it("encode emits keys in spec declaration order for deterministic output", () => {
    const value: Sample = { id: "x", count: 1, flag: true, note: "n", maybeNull: null };
    const encoded = sampleCodec.encode(value, "") as Record<string, unknown>;
    expect(Object.keys(encoded)).toEqual(["id", "count", "flag", "note", "maybeNull"]);
  });
});

describe("codec core — union", () => {
  it("first clean decode wins; rejects when no variant matches", () => {
    const u = union<string | number>([str, num], "stringOrNumber");
    expect(u.decode("x", "")).toBe("x");
    expect(u.decode(5, "")).toBe(5);
    expect(() => u.decode(true, "p")).toThrow(/no stringOrNumber variant matches/);
  });
});

describe("codec core — determinism", () => {
  it("byte output is independent of input key/insertion order", () => {
    interface Rec {
      a: number;
      b: Record<string, number>;
    }
    const codec = obj<Rec>()({ a: num, b: rec(num) });
    const first = JSON.stringify(codec.decode({ a: 1, b: { x: 1, y: 2 } }, ""));
    // decode key order differs — byte output must not
    const second = JSON.stringify(codec.decode({ b: { y: 2, x: 1 }, a: 1 }, ""));
    const enc1 = codec.encode(JSON.parse(first), "");
    const enc2 = codec.encode(JSON.parse(second), "");
    expect(JSON.stringify(enc1)).toBe(JSON.stringify(enc2));
  });
});
