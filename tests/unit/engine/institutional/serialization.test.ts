/**
 * WS5 — Institutional state persistence.
 */

import { describe, it, expect } from "vitest";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

describe("institutional state round-trip", () => {
  it("oyakata.tenure survives save/load", () => {
    const world = makeMockWorld();
    world.oyakata.set(
      "o1",
      MockFactory.createOyakata("o1", {
        heyaId: "h1",
        age: 55,
        yearsInCharge: 4,
        tenure: {
          startedYear: 2,
          bashoServed: 7,
          championships: 1,
          sekitoriProduced: 2,
          sanyakuProduced: 1,
          ozekiProduced: 0,
          yokozunaProduced: 0,
          insolvencyEvents: 0,
          majorScandals: 1,
          forcedMergers: 0,
        },
      })
    );
    const back = SerializationService.deserializeWorld(SerializationService.serializeWorld(world));
    expect(back.oyakata.get("o1")!.tenure).toEqual(world.oyakata.get("o1")!.tenure);
  });

  it("heya.legacyModifier and world.factionPostures survive save/load", () => {
    const world = makeMockWorld();
    const h = mockHeya("h1", {});
    h.legacyModifier = { planFamilyBias: "rebuilding", bashoRemaining: 2 };
    world.heyas.set("h1", h);
    world.economy.factionPostures = {
      Dewanoumi: { posture: "coordinated_pressure", targetHeyaId: "h-x", setWeek: 9 },
    };
    const back = SerializationService.deserializeWorld(SerializationService.serializeWorld(world));
    expect(back.heyas.get("h1")!.legacyModifier).toEqual(h.legacyModifier);
    expect(back.economy.factionPostures).toEqual(world.economy.factionPostures);
  });
});
