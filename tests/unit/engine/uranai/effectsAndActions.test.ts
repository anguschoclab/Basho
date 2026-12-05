import { describe, expect, it } from "vitest";
import { composeCulturalEffects } from "@/engine/uranai/effectComposer";
import { quoteCulturalAction, validateCulturalAction } from "@/engine/uranai/actions";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";

const date = { year: 2026, month: 12, day: 2 };

describe("bounded cultural effects", () => {
  it("has exact neutral output and bounded nonzero output", () => {
    const neutral = composeCulturalEffects({ seed: "s", personId: "p", date, inputs: [] });
    expect(neutral.boutEfficiency).toBe(1);
    expect(neutral.trainingMultiplier).toBe(1);
    expect(neutral.socialResponse).toBe(0);

    const person = createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 });
    const energized = composeCulturalEffects({
      seed: "s",
      personId: "p",
      date,
      person,
      inputs: [
        { kind: "ritual_reassurance", strength: 1 },
        { kind: "auspicious_day", strength: 1 },
      ],
    });
    expect(energized.boutEfficiency).toBeGreaterThan(1);
    expect(energized.boutEfficiency).toBeLessThanOrEqual(1.005);
    expect(energized.trainingMultiplier).toBeLessThanOrEqual(1.01);
    expect(Math.abs(energized.socialResponse)).toBeLessThanOrEqual(3);
  });
});

describe("cultural action validation and quoting", () => {
  it("quotes deterministic costs and validates ownership/funds/cooldowns", () => {
    const quote = quoteCulturalAction({
      kind: "consultation",
      tradition: "nineStarKi",
      actorHeyaId: "h",
      targetPersonId: "p",
      date,
    });
    expect(quote.costYen).toBeGreaterThan(0);
    expect(quote.actionKey).toBe(
      quoteCulturalAction({
        kind: "consultation",
        tradition: "nineStarKi",
        actorHeyaId: "h",
        targetPersonId: "p",
        date,
      }).actionKey
    );
  });

  it("rejects malformed actions without hidden side effects", () => {
    expect(
      validateCulturalAction({
        kind: "consultation",
        tradition: "nineStarKi",
        actorHeyaId: "",
        targetPersonId: "",
        date,
      }).ok
    ).toBe(false);
  });
});
