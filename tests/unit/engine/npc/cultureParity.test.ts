import { describe, expect, it } from "vitest";
import { evaluateCulturalActionEligibility } from "@/engine/uranai/actions";

describe("NPC cultural parity", () => {
  it("uses the same eligibility result for player and NPC intent", () => {
    const input = {
      heyaId: "h",
      targetPersonId: "p",
      funds: 10000,
      cooldownActive: false,
      scheduled: false,
    };
    expect(evaluateCulturalActionEligibility({ ...input, actor: "player" })).toEqual(
      evaluateCulturalActionEligibility({ ...input, actor: "npc" })
    );
  });
});
