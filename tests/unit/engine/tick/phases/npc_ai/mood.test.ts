import { createOyakataFixture as mockOyakata } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { assertDefined } from "@tests/helpers/assertions";
import { processOyakataMood } from "@/engine/tick/phases/npc_ai/mood";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { Oyakata } from "@/engine/types/oyakata";
import type { NPCWeeklyDecision } from "@/engine/npc/npcTypes";
import { createEmptyImpact } from "@/engine/core/StateImpact";

function makeOyakata(mood: Oyakata["mood"] = "content"): Oyakata {
  return {
    ...mockOyakata("o1", { heyaId: "h1", archetype: "nurturer" }),
    mood,
  };
}

function makeDecision(mood?: NPCWeeklyDecision["mood"]): NPCWeeklyDecision {
  return {
    heyaId: "h1",
    archetype: "nurturer",
    trainingIntensity: "balanced",
    trainingFocus: "neutral",
    recovery: "normal",
    scoutingPriority: "passive",
    individualProtects: [],
    individualDevelops: [],
    individualPushes: [],
    reasoning: [],
    mood,
    impact: createEmptyImpact({ source: "test" }),
  };
}

describe("Bug L: processOyakataMood does not mutate input oyakata", () => {
  it("returns new mood without mutating the original oyakata", () => {
    const oyakata = makeOyakata("content");
    const builder = createImpactBuilder("test");
    const decision = makeDecision("frustrated");

    const result = processOyakataMood(oyakata, decision, "h1", builder);

    // Original oyakata should NOT be mutated
    expect(oyakata.mood).toBe("content");
    // Result should be the new mood
    expect(result).toBe("frustrated");
  });

  it("returns same mood when decision has no mood", () => {
    const oyakata = makeOyakata("content");
    const builder = createImpactBuilder("test");
    const decision = makeDecision(undefined);

    const result = processOyakataMood(oyakata, decision, "h1", builder);

    expect(result).toBe("content");
    expect(oyakata.mood).toBe("content");
  });

  it("logs mood shift event when mood changes", () => {
    const oyakata = makeOyakata("content");
    const builder = createImpactBuilder("test");
    const decision = makeDecision("frustrated");

    processOyakataMood(oyakata, decision, "h1", builder);
    const impact = builder.build();
    const moodEvent = impact.events?.find((e) => e.type === "OYAKATA_MOOD_SHIFT");
    expect(assertDefined(moodEvent).data?.newMood).toBe("frustrated");
  });

  it("does not log mood shift event when mood is the same", () => {
    const oyakata = makeOyakata("content");
    const builder = createImpactBuilder("test");
    const decision = makeDecision("content");

    processOyakataMood(oyakata, decision, "h1", builder);
    const impact = builder.build();
    const moodEvent = impact.events?.find((e) => e.type === "OYAKATA_MOOD_SHIFT");
    expect(moodEvent).toBeUndefined();
  });

  it("defaults to 'content' when oyakata has no mood field (undefined)", () => {
    const oyakata: Oyakata = { ...makeOyakata(), mood: undefined };
    const builder = createImpactBuilder("test");
    const decision = makeDecision("frustrated");

    const result = processOyakataMood(oyakata, decision, "h1", builder);

    expect(result).toBe("frustrated");
    const impact = builder.build();
    const moodEvent = impact.events?.find((e) => e.type === "OYAKATA_MOOD_SHIFT");
    expect(moodEvent?.data?.oldMood).toBe("content");
    expect(moodEvent?.data?.newMood).toBe("frustrated");
  });

  it("logs OYAKATA_MOOD_SHIFT event with correct oldMood, newMood, and heyaId", () => {
    const oyakata = makeOyakata("content");
    const builder = createImpactBuilder("test");
    const decision = makeDecision("frustrated");

    processOyakataMood(oyakata, decision, "h1", builder);
    const impact = builder.build();
    const moodEvent = impact.events?.find((e) => e.type === "OYAKATA_MOOD_SHIFT");

    expect(moodEvent?.data?.oldMood).toBe("content");
    expect(moodEvent?.data?.newMood).toBe("frustrated");
    expect(moodEvent?.heyaId).toBe("h1");
  });

  it("logs mood shift correctly for non-default transition (frustrated to inspired)", () => {
    const oyakata = makeOyakata("frustrated");
    const builder = createImpactBuilder("test");
    const decision = makeDecision("inspired");

    const result = processOyakataMood(oyakata, decision, "h1", builder);

    expect(result).toBe("inspired");
    const impact = builder.build();
    const moodEvent = impact.events?.find((e) => e.type === "OYAKATA_MOOD_SHIFT");
    expect(moodEvent?.data?.oldMood).toBe("frustrated");
    expect(moodEvent?.data?.newMood).toBe("inspired");
  });
});
