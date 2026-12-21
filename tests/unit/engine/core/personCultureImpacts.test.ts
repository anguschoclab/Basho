import { describe, expect, it } from "vitest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";

describe("person and culture impact operations", () => {
  it("upserts two people and patches two heya culture states without losing either", () => {
    const world = makeMockWorld({ seed: "impact-culture" });
    const p1 = createPersonIdentity({ id: "p1", seed: "s", birthYear: 1990 });
    const p2 = createPersonIdentity({ id: "p2", seed: "s", birthYear: 1991 });
    const impact = createImpactBuilder("test")
      .upsertPersonIdentity(p1)
      .upsertPersonIdentity(p2)
      .patchHeyaCulture("h1", {
        ritualPolicy: { observance: "traditional", weeklyBudgetYen: 1000 },
      })
      .patchHeyaCulture("h2", { ritualPolicy: { observance: "casual", weeklyBudgetYen: 500 } })
      .build();
    const next = resolveImpacts(world, [impact]);
    expect(next.personIdentities?.get("p1")).toEqual(p1);
    expect(next.personIdentities?.get("p2")).toEqual(p2);
    expect(next.narrative.culture?.heyas?.h1?.ritualPolicy?.observance).toBe("traditional");
    expect(next.narrative.culture?.heyas?.h2?.ritualPolicy?.observance).toBe("casual");
    expect(world.personIdentities?.size ?? 0).toBe(0);
  });
});
