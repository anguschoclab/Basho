/**
 * codecValidation.test.ts
 *
 * Codec-era honesty pins — the inverse of the tolerance era these replace.
 *
 * Wave 5 deleted the sanitizers that silently repaired corrupt saves:
 * invalid ranks were coerced to jonokuchi, missing economics numbers were
 * invented as 0, duplicate IDs were silently deduped, missing career fields
 * were backfilled. Every one of those inventions papered over corruption
 * with fabricated data. The codec architecture replaces them with honest
 * validation:
 *
 *   - Corrupt input REJECTS with a path-aware SaveValidationError.
 *   - Legitimately absent optional fields round-trip as absent — never
 *     invented into existence.
 *   - Present-but-incomplete data (e.g. economics missing numerics) rejects.
 *   - Arrays pass through faithfully — no silent dedupe mutations.
 *   - Valid engine-produced entities round-trip byte-exactly.
 */
import { describe, it, expect } from "vitest";
import { rikishiCodec } from "@/engine/persistence/codec/rikishiCodec";
import { heyaCodec } from "@/engine/persistence/codec/entities";
import { SaveValidationError } from "@/engine/persistence/codec/core";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, mockEngineEvent } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

function encodeThenDecode(r: Rikishi): Rikishi {
  return rikishiCodec.decode(rikishiCodec.encode(r, "r"), "r");
}

describe("codec validation — honest rejection of corrupt input", () => {
  it("rejects an invalid rank string instead of coercing it", () => {
    const r = createRikishiFixture("r1", {});
    const corrupt = { ...r, rank: "bogus_rank" };
    expect(() =>
      rikishiCodec.encode(malformedInput<Rikishi>(corrupt, "bogus_rank must be rejected, not coerced"), "r")
    ).toThrow(SaveValidationError);
    // Decode-side rejection too — a hand-corrupted save hits the same wall.
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as Record<
      string,
      unknown
    >;
    wire.rank = "bogus_rank";
    expect(() => rikishiCodec.decode(wire, "r")).toThrow(SaveValidationError);
  });

  it("rejects missing required fields with a path-aware error", () => {
    const r = createRikishiFixture("r1", {});
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as Record<
      string,
      unknown
    >;
    delete wire.careerWins;
    expect(() => rikishiCodec.decode(wire, "r")).toThrow(/careerWins/);
  });

  it("rejects wrong-typed fields", () => {
    const r = createRikishiFixture("r1", {});
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as Record<
      string,
      unknown
    >;
    wire.careerWins = "many";
    expect(() => rikishiCodec.decode(wire, "r")).toThrow(SaveValidationError);
  });

  it("rejects unknown keys — save shape must match this version's codec", () => {
    const r = createRikishiFixture("r1", {});
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as Record<
      string,
      unknown
    >;
    wire.legacyBackfilledField = 42;
    expect(() => rikishiCodec.decode(wire, "r")).toThrow(/unknown key/);
  });

  it("rejects present-but-incomplete economics rather than inventing numbers", () => {
    // The tolerance era filled missing economics numerics with 0. A partial
    // economics object is corrupt — it must reject, not be repaired.
    const r = createRikishiFixture("r1", {});
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as Record<
      string,
      unknown
    >;
    if (wire.economics && typeof wire.economics === "object") {
      delete (wire.economics as Record<string, unknown>).careerKenshoWon;
      expect(() => rikishiCodec.decode(wire, "r")).toThrow(/careerKenshoWon/);
    }
  });

  it("rejects a world whose rikishi carries an invalid rank (integration)", () => {
    const world = createWorldFixture({ seed: "codec-validation" });
    const r = createRikishiFixture("r-bad", {});
    world.rikishi.set("r-bad", r);
    world.activeRikishiIds.add("r-bad");

    const serialized = SerializationService.serializeWorld(world);
    const wire = JSON.parse(JSON.stringify(serialized)) as {
      rikishi: Record<string, Record<string, unknown>>;
    };
    wire.rikishi["r-bad"].rank = "invalid_rank";

    expect(() => SerializationService.deserializeWorld(malformedInput<ReturnType<typeof SerializationService.serializeWorld>>(wire, "hand-corrupted save wire — invalid_rank must be rejected"))).toThrow(
      SaveValidationError
    );
  });
});

describe("codec validation — absence is preserved, never invented", () => {
  it("absent optional economics round-trips as absent", () => {
    const r = createRikishiFixture("r1", {});
    delete (r as { economics?: unknown }).economics;
    const loaded = encodeThenDecode(r);
    expect(loaded.economics).toBeUndefined();
  });

  it("absent optional scalar fields round-trip as absent", () => {
    const r = createRikishiFixture("r1", {});
    delete (r as { debutYear?: unknown }).debutYear;
    delete (r as { talentSeed?: unknown }).talentSeed;
    const loaded = encodeThenDecode(r);
    expect(loaded.debutYear).toBeUndefined();
    expect(loaded.talentSeed).toBeUndefined();
    // The load path must not invent consecutiveBashoFought either.
    expect(loaded.consecutiveBashoFought).toBeUndefined();
  });

  it("avatar identity is stripped from the save and deterministically rebuilt", () => {
    const r = createRikishiFixture("r1", {});
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as Record<
      string,
      unknown
    >;
    expect("avatarConfig" in wire, "avatarConfig must not persist — it is derived").toBe(false);
  });
});

describe("codec validation — fidelity, no silent mutation", () => {
  it("arrays pass through faithfully — no silent dedupe", () => {
    // The tolerance era deduped ID arrays in place. The codec neither repairs
    // nor mutates: what is written is what comes back. (Duplicate IDs are a
    // cross-reference integrity concern, not a shape-validation concern.)
    const r = createRikishiFixture("r1", { favoredKimarite: ["yorikiri", "yorikiri"] });
    const loaded = encodeThenDecode(r);
    expect(loaded.favoredKimarite).toEqual(["yorikiri", "yorikiri"]);
  });

  it("encode does not mutate the source entity", () => {
    const r = createRikishiFixture("r1", {});
    const snapshot = JSON.parse(JSON.stringify(r));
    rikishiCodec.encode(r, "r");
    expect(JSON.parse(JSON.stringify(r))).toEqual(snapshot);
  });

  it("a valid factory rikishi round-trips exactly", () => {
    const r = createRikishiFixture("r1", {});
    const loaded = encodeThenDecode(r);
    const { avatarConfig: _a, ...restExpected } = r;
    const { avatarConfig: _b, ...restActual } = loaded;
    expect(restActual).toEqual(restExpected);
  });

  it("a valid factory heya round-trips exactly", () => {
    const h = createHeyaFixture("h1", {});
    const loaded = heyaCodec.decode(heyaCodec.encode(h, "h"), "h");
    expect(loaded).toEqual(h);
  });

  it("populated absorbedRikishiIds survives the round-trip — merger capacity decay is save-safe", () => {
    const h = createHeyaFixture("h1", {});
    h.absorbedRikishiIds = ["absorbed-a", "absorbed-b", "absorbed-c"];
    const loaded = heyaCodec.decode(heyaCodec.encode(h, "h"), "h");
    expect(loaded).toEqual(h);
  });

  it("event data severity survives the world save round-trip — the payload is opaque by design", () => {
    // Pin (not a migration test): severity-aware injury importance threads
    // `severity` through event data, which the codec declares free-form
    // jsonOpaque. This guards the no-migration-needed invariant.
    const world = createWorldFixture();
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mockEngineEvent({
          type: "LIFECYCLE_EVENT",
          data: { status: "injury_bout", severity: "serious", rikishiId: "r1", score: 6 },
        }),
      ],
    };
    const serialized = SerializationService.serializeWorld(world);
    const loaded = SerializationService.deserializeWorld(serialized);
    const ev = loaded?.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(ev?.data?.severity).toBe("serious");
    expect(ev?.data?.score).toBe(6);
  });
});

describe("momentum codec — canonical [-5,+5] range validation (D25)", () => {
  it("boundary values exactly −5 and +5 round-trip", () => {
    for (const m of [-5, 5, 0, -0.3, 1.234567]) {
      const r = createRikishiFixture("r-mom", { momentum: m });
      expect(encodeThenDecode(r).momentum).toBe(m);
    }
  });

  it("out-of-band momentum rejects at BOTH encode and decode", () => {
    for (const m of [5.000001, -5.000001, 50, -50]) {
      const r = createRikishiFixture("r-mom-bad", { momentum: m });
      expect(() => rikishiCodec.encode(r, "r")).toThrow(SaveValidationError);
      const valid = createRikishiFixture("r-mom-wire", { momentum: 0 });
      const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(valid, "r"))) as Record<
        string,
        unknown
      >;
      wire.momentum = m;
      expect(() => rikishiCodec.decode(wire, "r")).toThrow(SaveValidationError);
    }
  });

  it("malformed nested career-history momentum reports a path containing careerHistory and momentum", () => {
    const r = createRikishiFixture("r-hist", {
      careerHistory: [
        {
          id: "snap-1",
          bashoId: "2025-1",
          year: 2025,
          month: 1,
          bashoName: "hatsu",
          rank: "maegashira",
          division: "makuuchi",
          rankNumber: 5,
          side: "east",
          wins: 8,
          losses: 7,
          absences: 0,
          isYusho: false,
          isJunYusho: false,
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 150,
          momentum: 0,
        },
      ],
    });
    const wire = JSON.parse(JSON.stringify(rikishiCodec.encode(r, "r"))) as {
      careerHistory: Array<Record<string, unknown>>;
    };
    wire.careerHistory[0].momentum = 50; // legacy-corrupt nested value
    let caught: unknown;
    try {
      rikishiCodec.decode(wire, "r");
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(SaveValidationError);
    expect(String((caught as Error).message)).toMatch(/careerHistory/);
    expect(String((caught as Error).message)).toMatch(/momentum/);
  });
});
