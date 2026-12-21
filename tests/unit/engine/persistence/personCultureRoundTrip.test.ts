import { describe, expect, it } from "vitest";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { stringifySave, parseSave } from "@/engine/persistence/collectionCodec";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import type { SerializedWorldState } from "@/engine/types/save";

describe("person/culture serialization", () => {
  it("round-trips person registry and culture state through the save boundary", () => {
    const world = makeMockWorld({ seed: "serialize-culture" });
    world.personIdentities = new Map([
      ["p1", createPersonIdentity({ id: "p1", seed: "s", birthYear: 1990 })],
    ]);
    world.narrative.culture = {
      version: 1,
      heyas: { h1: { ritualPolicy: { observance: "casual", weeklyBudgetYen: 1000 } } },
    };
    // Codec-era boundary: the world crosses through serializeWorld (strict
    // encode), JSON text, parseSave, and deserializeWorld (strict decode) —
    // the same path a real save file takes.
    const text = stringifySave(SerializationService.serializeWorld(world));
    const revived = SerializationService.deserializeWorld(parseSave(text) as SerializedWorldState);
    expect(revived.personIdentities?.get("p1")?.birthDate).toEqual({
      year: 1990,
      month: world.personIdentities.get("p1")!.birthDate.month,
      day: world.personIdentities.get("p1")!.birthDate.day,
    });
    expect(revived.narrative.culture?.heyas?.h1?.ritualPolicy?.weeklyBudgetYen).toBe(1000);
  });

  it("serializes and deserializes the current schema without synthesizing missing identities", () => {
    const world = makeMockWorld({ seed: "serialize-schema" });
    world.personIdentities = new Map();
    const serialized = SerializationService.serializeWorld(world);
    const revived = SerializationService.deserializeWorld(serialized);
    expect(revived.personIdentities).toBeInstanceOf(Map);
    expect(revived.personIdentities?.size).toBe(0);
  });
});
