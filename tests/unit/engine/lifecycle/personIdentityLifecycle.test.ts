import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { processRetireeOyakataConversion } from "@/engine/lifecycle/retireeOyakataConversion";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { buildRetiredRikishiSummary } from "@/engine/lifecycle/buildRetiredRikishiSummary";
import { hireStaff } from "@/engine/economy/staff";
import { DynastyService } from "@/engine/legacy/DynastyService";

describe("person identity lifecycle continuity", () => {
  it("carries the same canonical person identity from active rikishi into oyakata conversion", () => {
    const person = createPersonIdentity({ id: "p-life", seed: "lifecycle", birthYear: 1980 });
    const retiree = mockRikishi("r-life", {
      heyaId: "h1",
      rank: "ozeki",
      division: "makuuchi",
      birthYear: person.birthDate.year,
      birthMonth: person.birthDate.month,
      birthDay: person.birthDate.day,
      careerWins: 500,
      nationality: "Japan",
      personId: "p-life",
    });
    const heya = mockHeya("h1", { rikishiIds: ["r-life"] });
    const world = makeMockWorld({
      year: 2025,
      rikishi: new Map([["r-life", retiree]]),
      heyas: new Map([["h1", heya]]),
      personIdentities: new Map([["p-life", person]]),
      economy: { myosekiMarket: { stocks: {}, history: [] } },
    });
    const builder = createImpactBuilder("test");
    processRetireeOyakataConversion(world, retiree, builder);
    const next = resolveImpacts(world, [builder.build()]);
    const converted = Array.from(next.oyakata.values()).find((o) => o.formerRikishiId === "r-life");
    expect(converted?.personId).toBe("p-life");
  });

  it("mints canonical identity when NPC or player stable hires a named staff member", () => {
    const heya = mockHeya("h-staff", { funds: 10_000_000 });
    const world = makeMockWorld({ heyas: new Map([["h-staff", heya]]) });
    const impact = hireStaff(world, "h-staff", "scout");
    const next = resolveImpacts(world, [impact]);
    const hired = Array.from(next.staff.values())[0];
    expect(hired?.personId).toBeTruthy();
    expect(typeof next.personIdentities?.get(hired!.personId!)).toBe("object");
  });

  it("keeps personId on archived retired career summaries", () => {
    const rikishi = mockRikishi("r-archive", {
      personId: "p-archive",
      birthYear: 1980,
      retirementYear: 2025,
      retirementReason: "age",
      careerHistory: [],
    });
    const summary = buildRetiredRikishiSummary(rikishi);
    expect(summary.personId).toBe("p-archive");
  });
  it("preserves rikishi person identity through heir succession and mints trustee identity when heirless", () => {
    const person = createPersonIdentity({ id: "p-heir", seed: "succession", birthYear: 1985 });
    const successor = mockRikishi("r-heir", {
      heyaId: "h-succession",
      rank: "ozeki",
      division: "makuuchi",
      birthYear: 1985,
      personId: "p-heir",
    });
    const oldOyakata = MockFactory.createOyakata("o-old", { heyaId: "h-succession", age: 66 });
    const heya = mockHeya("h-succession", {
      oyakataId: "o-old",
      rikishiIds: ["r-heir"],
    });
    const world = makeMockWorld({
      seed: "succession-identity",
      year: 2025,
      heyas: new Map([["h-succession", heya]]),
      oyakata: new Map([["o-old", oldOyakata]]),
      rikishi: new Map([["r-heir", successor]]),
      activeRikishiIds: new Set(["r-heir"]),
      personIdentities: new Map([["p-heir", person]]),
      economy: { myosekiMarket: { stocks: {}, history: [] } },
    });
    const next = resolveImpacts(world, [
      DynastyService.triggerSuccession(world, "h-succession", "r-heir"),
    ]);
    const heirOyakata = next.oyakata.get("oyakata_promoted_r-heir");
    expect(heirOyakata?.personId).toBe("p-heir");

    const trusteeImpact = DynastyService.triggerSuccessionWithGeneric(
      world,
      "h-succession",
      "oyakata_trustee_h_2025"
    );
    const trusteeNext = resolveImpacts(world, [trusteeImpact]);
    const trustee = trusteeNext.oyakata.get("oyakata_trustee_h_2025");
    expect(trustee?.personId).toBeTruthy();
    expect(typeof trusteeNext.personIdentities?.get(trustee!.personId!)).toBe("object");
  });
});
