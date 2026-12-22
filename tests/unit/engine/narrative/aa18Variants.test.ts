/**
 * W AA18 — misc press/retirement variants: counterfactual contender,
 * twilight assessment, bubble watch, namesake/media-star/never-rose.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { BardEngine } from "@/engine/bard/BardEngine";
import { PostBashoPressService } from "@/engine/narrative/PostBashoPressService";
import { generateRetirementNarrative } from "@/engine/lifecycle/retirementNarrative";
import { createRikishiFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import { makeBoutResult } from "@tests/helpers/boutTestHelpers";

beforeAll(async () => {
  await BardEngine.loadDomains();
});

const champ = () =>
  createRikishiFixture("champ", {
    division: "makuuchi",
    rank: "maegashira",
    currentBashoWins: 13,
    currentBashoLosses: 2,
  });

const baseCtx = {
  yushoId: "champ",
  junYushoIds: [],
  bashoName: "kyushu",
  year: 2025,
};

describe("counterfactual_contender", () => {
  it("fires for a re-entered rikishi unbeaten since return within the window", () => {
    const c = champ();
    const contender = createRikishiFixture("cf1", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 12,
      currentBashoLosses: 3,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", c],
        ["cf1", contender],
      ]),
      year: 2025,
      activeRikishiIds: new Set(["champ", "cf1"]),
      currentBasho: createBashoFixture({
        reenteredOnDay: { cf1: 6 },
        matches: [
          { boutId: "m7", day: 7, eastRikishiId: "e7", westRikishiId: "w7", result: makeBoutResult({ loserRikishiId: "someone-else" }) },
          { boutId: "m10", day: 10, eastRikishiId: "e10", westRikishiId: "w10", result: makeBoutResult({ loserRikishiId: "another" }) },
        ],
      }),
    });
    const lines = PostBashoPressService.generatePressConference(world, baseCtx);
    expect(lines.some((l) => /slipped away|cost me the race/i.test(l.text))).toBe(true);
  });

  it("stays silent when the rikishi lost after his return", () => {
    const c = champ();
    const contender = createRikishiFixture("cf2", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 12,
      currentBashoLosses: 3,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", c],
        ["cf2", contender],
      ]),
      year: 2025,
      activeRikishiIds: new Set(["champ", "cf2"]),
      currentBasho: createBashoFixture({
        reenteredOnDay: { cf2: 6 },
        matches: [{ boutId: "m12", day: 12, eastRikishiId: "e12", westRikishiId: "w12", result: makeBoutResult({ loserRikishiId: "cf2" }) }],
      }),
    });
    const lines = PostBashoPressService.generatePressConference(world, baseCtx);
    // Counterfactual phrasing only — the champion's boilerplate can say "injury".
    expect(lines.some((l) => /slipped away|cost me the race/i.test(l.text))).toBe(false);
  });
});

describe("twilight_assessment", () => {
  it("fires for a 31+ veteran in decline", () => {
    const c = champ();
    const vet = createRikishiFixture("vet", {
      division: "makuuchi",
      rank: "maegashira",
      birthYear: 1993,
      declinePhase: "twilight",
      currentBashoWins: 7,
      currentBashoLosses: 8,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", c],
        ["vet", vet],
      ]),
      year: 2025,
      activeRikishiIds: new Set(["champ", "vet"]),
    });
    const lines = PostBashoPressService.generatePressConference(world, baseCtx);
    expect(lines.some((l) => /my level|injury-free|grateful|don't dream/i.test(l.text))).toBe(true);
  });
});

describe("bubble_watch", () => {
  it("fires for a heavy make-koshi (headed down vs lucky escape)", () => {
    const c = champ();
    const down = createRikishiFixture("bub1", {
      division: "juryo",
      rank: "juryo",
      currentBashoWins: 2,
      currentBashoLosses: 13,
    });
    const escape = createRikishiFixture("bub2", {
      division: "juryo",
      rank: "juryo",
      currentBashoWins: 7,
      currentBashoLosses: 11,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", c],
        ["bub1", down],
        ["bub2", escape],
      ]),
      year: 2025,
      activeRikishiIds: new Set(["champ", "bub1", "bub2"]),
    });
    const lines = PostBashoPressService.generatePressConference(world, baseCtx);
    const texts = lines.map((l) => l.text).join("\n");
    expect(/long fall|drop is coming/i.test(texts)).toBe(true);
    expect(/lucky escape|survived on the bubble/i.test(texts)).toBe(true);
  });
});

describe("retirement variants", () => {
  it("namesake_expectation fires when a namesake retires below sekitori", () => {
    const r = createRikishiFixture("ns", {
      division: "makushita",
      rank: "makushita",
      careerPeakDivision: "makushita",
      shikonaInheritedFrom: "Takanohana",
      careerWins: 120,
      careerLosses: 80,
    });
    const world = createWorldFixture({ rikishi: new Map([["ns", r]]), year: 2030 });
    const lines = generateRetirementNarrative(r, world, "s1");
    expect(lines.some((l) => /Takanohana|name/i.test(l.text) && l.section === "legacy")).toBe(true);
  });

  it("never_rose fires for a 10+ year cellar lifer", () => {
    const r = createRikishiFixture("nr", {
      division: "jonidan",
      rank: "jonidan",
      careerPeakDivision: "jonidan",
      birthYear: 2000,
      careerWins: 200,
      careerLosses: 150,
    });
    const world = createWorldFixture({ rikishi: new Map([["nr", r]]), year: 2040 });
    const lines = generateRetirementNarrative(r, world, "s2");
    expect(lines.some((l) => /basement|lower tiers|persistence|years/i.test(l.text))).toBe(true);
  });
});

describe("uranai post-basho press texture", () => {
  it("references a recent reading without claiming fortune caused results", () => {
    const c = champ();
    const cultural = createRikishiFixture("cultural", {
      division: "makuuchi",
      rank: "maegashira",
      personId: "p-cultural",
      currentBashoWins: 8,
      currentBashoLosses: 7,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", c],
        ["cultural", cultural],
      ]),
      year: 2025,
      activeRikishiIds: new Set(["champ", "cultural"]),
    });
    world.narrative.culture = {
      version: 1,
      heyas: {
        [cultural.heyaId]: {
          readings: {
            reading1: {
              actionKey: "reading1",
              personId: "p-cultural",
              date: { year: 2025, month: 1, day: 1 },
              kind: "ritual",
              ritual: "goma",
              sentiment: "auspicious",
              headline: "Goma fire ritual",
              detail: "A fire ritual frames the burning away of obstacles.",
            },
          },
        },
      },
    };
    const lines = PostBashoPressService.generatePressConference(world, baseCtx);
    const culturalLines = lines.filter((l) => l.id.includes("press-uranai-cultural"));
    expect(culturalLines).toHaveLength(1);
    expect(culturalLines[0].text).toContain("Goma fire ritual");
    expect(culturalLines[0].text).toMatch(
      /not (win|a promise)|never a substitute|decided on the dohyo|not fortune/i
    );
  });
});
