import { describe, expect, it } from "vitest";
import { emitSekitoriPresser } from "@/engine/banzuke/publish/sekitoriPresser";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { MovementEvent } from "@/engine/types/banzuke";

const PROMO: MovementEvent = {
  rikishiId: "r1",
  kind: "promotion",
  from: "makushita 3",
  to: "juryo 14",
  isSekitoriPromotion: true,
  description: "promotion to juryo 14",
};

function run(world: ReturnType<typeof createWorldFixture>, events = [PROMO]) {
  const builder = createImpactBuilder("test");
  emitSekitoriPresser(world, events, builder);
  const impact = builder.build();
  const pressers = (impact.events ?? []).filter((e) => e.data?.status === "sekitori_presser");
  return pressers;
}

describe("emitSekitoriPresser — W AA11", () => {
  it("emits a presser event for a sekitori promotion with quote + master", () => {
    const heya = createHeyaFixture("h1", { oyakataId: "o1" });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1", name: "Master Fuji" });
    const r = createRikishiFixture("r1", { heyaId: "h1", division: "juryo", shikona: "Newsekitori" });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
    });
    const pressers = run(world);
    expect(pressers).toHaveLength(1);
    const text = (pressers[0].data!.narrative as { text: string }[]).map((l) => l.text).join("\n");
    expect(text).toMatch(/Newsekitori/);
    expect(text).toMatch(/Master Fuji/);
  });

  it("skips non-sekitori promotions", () => {
    const r = createRikishiFixture("r1", { division: "makuuchi" });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const notSekitori = { ...PROMO, isSekitoriPromotion: false } as MovementEvent;
    expect(run(world, [notSekitori])).toHaveLength(0);
  });

  it("emits father_coach when the promotee inherited a name", () => {
    const r = createRikishiFixture("r1", {
      division: "juryo",
      isSonOfStablemaster: true,
      shikonaInheritedFrom: "Kaminari",
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const text = (run(world)[0].data!.narrative as { text: string }[])
      .map((l) => l.text)
      .join("\n");
    expect(text).toMatch(/father|name/i);
  });

  it("emits pledge_honored when a pledge was made (AA13)", () => {
    const r = createRikishiFixture("r1", {
      division: "juryo",
      pledge: { goal: "sekitori", madeYear: 2026, madeBasho: "natsu" },
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const text = (run(world)[0].data!.narrative as { text: string }[])
      .map((l) => l.text)
      .join("\n");
    expect(text).toMatch(/pledge|promise|vow/i);
  });

  it("emits sibling_pair + brother_pace when a sibling is already sekitori", () => {
    const bro = createRikishiFixture("sib1", {
      division: "juryo",
      shikona: "Brofuji",
      careerHistory: [
        {
          id: "c1",
          bashoId: "hatsu-2025",
          month: 1,
          bashoName: "hatsu",
          year: 2025,
          isYusho: false,
          isJunYusho: false,
          division: "juryo",
          wins: 8,
          losses: 7,
          absences: 0,
          rank: "juryo",
          rankNumber: 10,
          side: "east",
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 140,
          momentum: 0,
        },
      ],
    });
    const r = createRikishiFixture("r1", { division: "juryo", siblingIds: ["sib1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r],
        ["sib1", bro],
      ]),
    });
    const text = (run(world)[0].data!.narrative as { text: string }[])
      .map((l) => l.text)
      .join("\n");
    expect(text).toMatch(/Brofuji|sibling|brother/i);
  });

  it("emits brother_pace with the exact sekitoriDebutBashoCount — not the window-capped careerHistory length (W AB0)", () => {
    const bro = createRikishiFixture("sib1", {
      division: "juryo",
      shikona: "Brofuji",
      sekitoriDebutBashoCount: 11,
    });
    const r = createRikishiFixture("r1", { division: "juryo", siblingIds: ["sib1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r],
        ["sib1", bro],
      ]),
    });
    const text = (run(world)[0].data!.narrative as { text: string }[])
      .map((l) => l.text)
      .join("\n");
    expect(text).toMatch(/11 basho|took 11/);
  });

  it("suppresses brother_pace entirely when the sibling's debut count is absent — never a wrong number", () => {
    const bro = createRikishiFixture("sib1", {
      division: "juryo",
      shikona: "Brofuji",
      careerHistory: [
        {
          id: "c1",
          bashoId: "hatsu-2025",
          month: 1,
          bashoName: "hatsu",
          year: 2025,
          isYusho: false,
          isJunYusho: false,
          division: "juryo",
          wins: 8,
          losses: 7,
          absences: 0,
          rank: "juryo",
          rankNumber: 10,
          side: "east",
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 140,
          momentum: 0,
        },
      ],
    });
    const r = createRikishiFixture("r1", { division: "juryo", siblingIds: ["sib1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r],
        ["sib1", bro],
      ]),
    });
    const text = (run(world)[0].data!.narrative as { text: string }[])
      .map((l) => l.text)
      .join("\n");
    // sibling_pair line still fires, but the pace comparison must not —
    // careerHistory length is window-capped at 6 and would be a wrong number.
    expect(text).toMatch(/Brofuji/);
    expect(text).not.toMatch(/took \d+ basho|\d+ basho to get here/);
  });
});
