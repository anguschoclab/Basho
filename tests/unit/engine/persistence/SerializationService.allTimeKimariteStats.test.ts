import { describe, it, expect } from "vitest";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

describe("SerializationService — allTimeKimariteStats round-trip", () => {
  it("preserves allTimeKimariteStats through a serialize/deserialize round-trip", () => {
    const world = makeMockWorld({
      globalKimariteStats: { yorikiri: 40, uwatenage: 10 },
      allTimeKimariteStats: { yorikiri: 400, uwatenage: 120, tsutaezori: 2 },
    });

    const serialized = SerializationService.serializeWorld(world);
    expect(serialized.history!.allTimeKimariteStats).toEqual({
      yorikiri: 400,
      uwatenage: 120,
      tsutaezori: 2,
    });

    const deserialized = SerializationService.deserializeWorld(serialized);
    expect(deserialized.history!.allTimeKimariteStats).toEqual({
      yorikiri: 400,
      uwatenage: 120,
      tsutaezori: 2,
    });
    // Era stats are untouched by the new field.
    expect(deserialized.history.globalKimariteStats).toEqual({ yorikiri: 40, uwatenage: 10 });
  });

  it("absent stays absent — load never invents the optional field (Wave 5: pre-1.8.0 saves are rejected at the version gate, so there is no obsolete shape to tolerate)", () => {
    const world = makeMockWorld({});
    const serialized = SerializationService.serializeWorld(world);
    delete serialized.history!.allTimeKimariteStats;

    const deserialized = SerializationService.deserializeWorld(serialized);
    expect(deserialized.history!.allTimeKimariteStats).toBeUndefined();
  });
});
