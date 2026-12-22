import { describe, it, expect } from "vitest";
import { PostBashoPressService } from "@/engine/narrative/PostBashoPressService";
import { createRikishiFixture, createWorldFixture, mockCareerSnapshot } from "@tests/helpers/utils/factoryCore";

describe("PostBashoPressService — Champion Press Conference", () => {
  it("generates press lines for a yusho champion", () => {
    const champion = createRikishiFixture("champ1", {
      shikona: "Champion A",
      rank: "ozeki",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
      careerHistory: [],
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ1", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ1",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    expect(lines.length).toBeGreaterThan(0);
    const hasChampionLine = lines.some((l) => l.text.includes("Champion A"));
    expect(hasChampionLine).toBe(true);
  });

  it("generates walking_wounded lines when champion is injured", () => {
    const champion = createRikishiFixture("champ2", {
      shikona: "Hurt Champ",
      rank: "ozeki",
      division: "makuuchi",
      currentBashoWins: 13,
      currentBashoLosses: 2,
      injured: true,
      heyaId: "heya-1",
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ2", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ2",
      junYushoIds: [],
      bashoName: "nagoya",
      year: 2025,
    });

    const hasWalkingWounded = lines.some(
      (l) => l.text.includes("Hurt Champ") && l.id.includes("-ww")
    );
    expect(hasWalkingWounded).toBe(true);

    const hasClinic = lines.some((l) => l.text.includes("Hurt Champ") && l.id.includes("-clinic"));
    expect(hasClinic).toBe(true);
  });

  it("generates growth lines for young champions (few makuuchi appearances)", () => {
    const champion = createRikishiFixture("champ3", {
      shikona: "Young Champ",
      rank: "maegashira",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
      careerHistory: [mockCareerSnapshot({ division: "makuuchi" })],
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ3", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ3",
      junYushoIds: [],
      bashoName: "aki",
      year: 2025,
    });

    const hasGrowth = lines.some((l) => l.text.includes("Young Champ") && l.id.includes("-growth"));
    expect(hasGrowth).toBe(true);
  });

  it("does NOT generate growth lines for veteran champions (10+ makuuchi appearances)", () => {
    const careerHistory = Array.from({ length: 12 }, (_, i) => mockCareerSnapshot({ id: `snap-${i}`, division: "makuuchi" }));
    const champion = createRikishiFixture("champ4", {
      shikona: "Vet Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 15,
      currentBashoLosses: 0,
      heyaId: "heya-1",
      careerHistory,
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ4", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ4",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasGrowth = lines.some((l) => l.id.includes("-growth"));
    expect(hasGrowth).toBe(false);
  });

  it("always generates title_parade line for champion", () => {
    const champion = createRikishiFixture("champ5", {
      shikona: "Parade Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ5", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ5",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasParade = lines.some((l) => l.id.includes("-parade"));
    expect(hasParade).toBe(true);
  });
});

describe("PostBashoPressService — Prize Winners", () => {
  it("generates fought_match_not_situation line for prize winners", () => {
    const champion = createRikishiFixture("champ10", {
      shikona: "Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });
    const prizeWinner = createRikishiFixture("prize1", {
      shikona: "Prize Fighter",
      rank: "maegashira",
      division: "makuuchi",
      currentBashoWins: 11,
      currentBashoLosses: 4,
      heyaId: "heya-2",
      birthYear: 1990,
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["champ10", champion],
        ["prize1", prizeWinner],
      ]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ10",
      junYushoIds: [],
      shukunsho: ["prize1"],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasFoughtLine = lines.some(
      (l) => l.text.includes("Prize Fighter") && l.id.includes("-fought")
    );
    expect(hasFoughtLine).toBe(true);
  });

  it("generates veteran_emotional line for older prize winners", () => {
    const champion = createRikishiFixture("champ11", {
      shikona: "Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });
    const veteran = createRikishiFixture("prize2", {
      shikona: "Old Veteran",
      rank: "maegashira",
      division: "makuuchi",
      currentBashoWins: 10,
      currentBashoLosses: 5,
      heyaId: "heya-2",
      birthYear: 1985,
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["champ11", champion],
        ["prize2", veteran],
      ]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ11",
      junYushoIds: [],
      kantosho: ["prize2"],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasVeteranLine = lines.some(
      (l) => l.text.includes("Old Veteran") && l.id.includes("-veteran")
    );
    expect(hasVeteranLine).toBe(true);
  });

  it("does NOT generate prize winner lines when prize winner is the champion", () => {
    const champion = createRikishiFixture("champ12", {
      shikona: "Champ Winner",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ12", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ12",
      junYushoIds: [],
      shukunsho: ["champ12"],
      ginoSho: ["champ12"],
      kantosho: ["champ12"],
      bashoName: "hatsu",
      year: 2025,
    });

    // Should not have separate prize winner lines (only champion lines)
    const hasPrizeLines = lines.some((l) => l.id.includes("press-prize-"));
    expect(hasPrizeLines).toBe(false);
  });
});

describe("PostBashoPressService — Yokozuna Bid & Ozeki Stake", () => {
  it("generates ydc_bid continuation line for strong Ozeki (12+ wins)", () => {
    const champion = createRikishiFixture("champ20", {
      shikona: "Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });
    const ozeki = createRikishiFixture("oz1", {
      shikona: "Ozeki Hopeful",
      rank: "ozeki",
      division: "makuuchi",
      currentBashoWins: 13,
      currentBashoLosses: 2,
      heyaId: "heya-2",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["champ20", champion],
        ["oz1", ozeki],
      ]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ20",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasBidLine = lines.some(
      (l) => l.text.includes("Ozeki Hopeful") && l.id.includes("ydc-bid")
    );
    expect(hasBidLine).toBe(true);

    // 13+ wins should also generate score_threshold line
    const hasScoreLine = lines.some(
      (l) => l.text.includes("Ozeki Hopeful") && l.id.includes("-score")
    );
    expect(hasScoreLine).toBe(true);
  });

  it("generates ozeki_stake line for strong sekiwake (11+ wins)", () => {
    const champion = createRikishiFixture("champ21", {
      shikona: "Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });
    const sekiwake = createRikishiFixture("sk1", {
      shikona: "Sekiwake Rising",
      rank: "sekiwake",
      division: "makuuchi",
      currentBashoWins: 11,
      currentBashoLosses: 4,
      heyaId: "heya-2",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["champ21", champion],
        ["sk1", sekiwake],
      ]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ21",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasStakeLine = lines.some(
      (l) => l.text.includes("Sekiwake Rising") && l.id.includes("ozeki-stake")
    );
    expect(hasStakeLine).toBe(true);
  });

  it("does NOT generate ydc_bid for Ozeki with less than 12 wins", () => {
    const champion = createRikishiFixture("champ22", {
      shikona: "Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });
    const ozeki = createRikishiFixture("oz2", {
      shikona: "Weak Ozeki",
      rank: "ozeki",
      division: "makuuchi",
      currentBashoWins: 10,
      currentBashoLosses: 5,
      heyaId: "heya-2",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["champ22", champion],
        ["oz2", ozeki],
      ]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ22",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    const hasBidLine = lines.some((l) => l.id.includes("ydc-bid"));
    expect(hasBidLine).toBe(false);
  });
});

describe("PostBashoPressService — PBP Line Format", () => {
  it("all generated lines have valid PbpLine structure", () => {
    const champion = createRikishiFixture("champ30", {
      shikona: "Format Test",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
      currentBashoLosses: 1,
      heyaId: "heya-1",
    });

    const world = createWorldFixture({
      rikishi: new Map([["champ30", champion]]),
      year: 2025,
    });

    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ30",
      junYushoIds: [],
      bashoName: "hatsu",
      year: 2025,
    });

    for (const line of lines) {
      expect(typeof line.text).toBe("string");
      expect(line.text.length).toBeGreaterThan(0);
      expect(typeof line.id).toBe("string");
      expect(line.phase).toBe("post_bout");
      expect(line.tags).toContain("post_basho_press");
    }
  });
});

describe("PostBashoPressService — W AA ordinals + snub", () => {
  it("emits repeat_honor when a prize winner's career counter is ≥2", () => {
    const winner = createRikishiFixture("pw1", {
      shikona: "Repeat Winner",
      rank: "maegashira",
      division: "makuuchi",
      currentBashoWins: 10,
      heyaId: "heya-1",
    });
    // Career counter already incremented by awardSansho — this is his second.
    (
      winner as { stats: { achievements: { specialPrizes: object } } }
    ).stats.achievements.specialPrizes = { shukunSho: 0, kantoSho: 2, ginoSho: 0 };
    const champ = createRikishiFixture("champ", {
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["pw1", winner],
        ["champ", champ],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ",
      junYushoIds: [],
      kantosho: ["pw1"],
      bashoName: "kyushu",
      year: 2025,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).toMatch(/second/i);
    expect(text).toMatch(/Kanto/i);
  });

  it("emits sansho_snub for a double-digit sub-ozeki who won nothing", () => {
    const snubbed = createRikishiFixture("snub1", {
      shikona: "Snubbed Sekiwake",
      rank: "sekiwake",
      division: "makuuchi",
      currentBashoWins: 11,
      heyaId: "heya-1",
    });
    const champ = createRikishiFixture("champ", {
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["snub1", snubbed],
        ["champ", champ],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ",
      junYushoIds: [],
      bashoName: "kyushu",
      year: 2025,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).toMatch(/Snubbed Sekiwake/);
    expect(text).toMatch(/11/);
  });

  it("does not snub a double-digit winner who DID take a prize", () => {
    const winner = createRikishiFixture("pw2", {
      shikona: "Prized Sekiwake",
      rank: "sekiwake",
      division: "makuuchi",
      currentBashoWins: 11,
      heyaId: "heya-1",
    });
    const champ = createRikishiFixture("champ", {
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["pw2", winner],
        ["champ", champ],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ",
      junYushoIds: [],
      kantosho: ["pw2"],
      bashoName: "kyushu",
      year: 2025,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).not.toMatch(/snub|empty-handed|passed him over/i);
  });
});

describe("PostBashoPressService — W AA jun-yūshō press", () => {
  it("emits runner-up playoff lines when a playoff decided the yusho", () => {
    const champ = createRikishiFixture("champ", {
      shikona: "Playoff Champ",
      rank: "ozeki",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const runner = createRikishiFixture("ru1", {
      shikona: "Runner Up",
      rank: "sekiwake",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", champ],
        ["ru1", runner],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ",
      junYushoIds: ["champ", "ru1"],
      wonViaPlayoff: true,
      bashoName: "kyushu",
      year: 2025,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).toMatch(/Runner Up/);
    expect(text).toMatch(/playoff|kettei/i);
    // Champion also gets the playoff-win line.
    expect(text).toMatch(/Playoff Champ/);
  });

  it("gives the runner-up a sansho consolation line when he also took a prize", () => {
    const champ = createRikishiFixture("champ", {
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const runner = createRikishiFixture("ru2", {
      shikona: "Prized Runner",
      rank: "sekiwake",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["champ", champ],
        ["ru2", runner],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ",
      junYushoIds: ["champ", "ru2"],
      wonViaPlayoff: true,
      shukunsho: ["ru2"],
      bashoName: "kyushu",
      year: 2025,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).toMatch(/Shukun-sho/);
  });

  it("emits no runner-up lines when the champion won outright", () => {
    const champ = createRikishiFixture("champ", {
      shikona: "Wire Champ",
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({ rikishi: new Map([["champ", champ]]), year: 2025 });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "champ",
      junYushoIds: ["champ"],
      wonViaPlayoff: false,
      bashoName: "hatsu",
      year: 2025,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).not.toMatch(/long way to go|jun-yusho|Jun-yusho/);
  });
});

describe("PostBashoPressService — W AA6 champion enrichments", () => {
  const champBase = {
    rank: "yokozuna" as const,
    division: "makuuchi" as const,
    currentBashoWins: 14,
  };
  const baseCtx = { bashoName: "kyushu" as const, year: 2025, junYushoIds: [] as string[] };

  it("emits venue_first_title when the champion never won at this venue", () => {
    const champ = createRikishiFixture("c1", {
      ...champBase,
      shikona: "Venue King",
      careerHistory: [
        {
          id: "cs0",
          bashoId: "hatsu-2024",
          month: 1,
          bashoName: "hatsu",
          year: 2024,
          isYusho: true,
          isJunYusho: false,
          division: "makuuchi",
          wins: 13,
          losses: 2,
          absences: 0,
          rank: "ozeki",
          rankNumber: 1,
          side: "east",
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 150,
          momentum: 0,
        },
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["c1", champ]]), year: 2025 });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "c1",
      ...baseCtx,
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(
      /Venue King.*kyushu|kyushu.*Venue King|first.*crown/i
    );
  });

  it("emits doubted_entry when withdrawal was recommended but he entered", () => {
    const champ = createRikishiFixture("c2", { ...champBase, shikona: "Tough Champ", isKyujo: false });
    const world = createWorldFixture({ rikishi: new Map([["c2", champ]]), year: 2025 });
    world.runtime.preBashoAssessment = {
      rikishiAssessments: new Map([
        [
          "c2",
          {
            rikishiId: "c2",
            healthScore: 40,
            injuryRisk: "high",
            recommendedFocus: "protect",
            withdrawalRecommended: true,
          },
        ],
      ]),
      assessedAtWeek: 1,
      overallHealthScore: 40,
      withdrawalsThisAssessment: 0,
    };
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "c2",
      ...baseCtx,
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(
      /kyujo|withdraw|rest the injury|did not enter/i
    );
  });

  it("does NOT emit doubted_entry when no assessment recommended withdrawal", () => {
    const champ = createRikishiFixture("c3", { ...champBase, shikona: "Clean Champ" });
    const world = createWorldFixture({ rikishi: new Map([["c3", champ]]), year: 2025 });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "c3",
      ...baseCtx,
    });
    expect(lines.map((l) => l.text).join("\n")).not.toMatch(
      /rest the injury|did not enter at all|advised me to sit/
    );
  });

  it("emits sibling_thanks when the champion has a sibling", () => {
    const champ = createRikishiFixture("c4", { ...champBase, shikona: "Bro Champ", siblingIds: ["bro1"] });
    const world = createWorldFixture({ rikishi: new Map([["c4", champ]]), year: 2025 });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "c4",
      ...baseCtx,
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/brother/i);
  });

  it("emits form_assessment for high kihakuIsenScore", () => {
    const champ = createRikishiFixture("c5", { ...champBase, kihakuIsenScore: 80 });
    const world = createWorldFixture({ rikishi: new Map([["c5", champ]]), year: 2025 });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "c5",
      ...baseCtx,
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/yokozuna|fiercer|attack/i);
  });

  it("always emits cup_presentation and next_year_goals", () => {
    const champ = createRikishiFixture("c6", { ...champBase });
    const world = createWorldFixture({ rikishi: new Map([["c6", champ]]), year: 2025 });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "c6",
      ...baseCtx,
    });
    const text = lines.map((l) => l.text).join("\n");
    expect(text).toMatch(/Emperor's Cup/);
    expect(text).toMatch(/15 wins|zensho/i);
  });
});

describe("PostBashoPressService — W AA7 lower-division enrichments", () => {
  const divCtx = { bashoName: "kyushu" as const, year: 2025, junYushoIds: [] as string[] };

  it("emits playoff_path when the division title went to a playoff", () => {
    const champ = createRikishiFixture("d1", {
      shikona: "Playoff Lower",
      division: "juryo",
      rank: "juryo",
      currentBashoWins: 12,
    });
    const maku = createRikishiFixture("m1", {
      division: "makuuchi",
      rank: "yokozuna",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["d1", champ],
        ["m1", maku],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "m1",
      ...divCtx,
      divisionYushoMap: { juryo: "d1" },
      playoffDivisions: new Set(["juryo"]),
      divisionTopCandidates: { juryo: ["d1", "x2"] },
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/playoff/i);
  });

  it("emits stablemate_decider when a playoff rival shared the heya", () => {
    const champ = createRikishiFixture("d2", {
      division: "juryo",
      rank: "juryo",
      heyaId: "hA",
      currentBashoWins: 12,
    });
    const mate = createRikishiFixture("d2m", {
      division: "juryo",
      rank: "juryo",
      heyaId: "hA",
      currentBashoWins: 12,
    });
    const maku = createRikishiFixture("m1", {
      division: "makuuchi",
      rank: "yokozuna",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["d2", champ],
        ["d2m", mate],
        ["m1", maku],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "m1",
      ...divCtx,
      divisionYushoMap: { juryo: "d2" },
      playoffDivisions: new Set(["juryo"]),
      divisionTopCandidates: { juryo: ["d2", "d2m"] },
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/stablemate|heya-mate|heya mate/i);
  });

  it("emits injury_comeback when the champion had a recent kyujo basho", () => {
    const champ = createRikishiFixture("d3", {
      division: "makushita",
      rank: "makushita",
      currentBashoWins: 7,
      careerHistory: [
        {
          id: "cs1",
          bashoId: "aki-2025",
          month: 9,
          bashoName: "aki",
          year: 2025,
          isYusho: false,
          isJunYusho: false,
          division: "makushita",
          wins: 0,
          losses: 0,
          absences: 7,
          rank: "makushita",
          rankNumber: 5,
          side: "west",
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 130,
          momentum: 0,
        },
      ],
    });
    const maku = createRikishiFixture("m1", {
      division: "makuuchi",
      rank: "yokozuna",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["d3", champ],
        ["m1", maku],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "m1",
      ...divCtx,
      divisionYushoMap: { makushita: "d3" },
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/injur|rehab|comeback|adversity/i);
  });

  it("emits prior_title_arc with months when he won in another division before", () => {
    const champ = createRikishiFixture("d4", {
      division: "juryo",
      rank: "juryo",
      currentBashoWins: 12,
      careerHistory: [
        {
          id: "cs2",
          bashoId: "kyushu-2024",
          month: 11,
          bashoName: "kyushu",
          year: 2024,
          isYusho: true,
          isJunYusho: false,
          division: "makushita",
          wins: 7,
          losses: 0,
          absences: 0,
          rank: "makushita",
          rankNumber: 2,
          side: "east",
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 140,
          momentum: 0,
        },
        {
          id: "cs3",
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
          rankNumber: 8,
          side: "east",
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 140,
          momentum: 0,
        },
      ],
    });
    const maku = createRikishiFixture("m1", {
      division: "makuuchi",
      rank: "yokozuna",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["d4", champ],
        ["m1", maku],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "m1",
      ...divCtx,
      divisionYushoMap: { juryo: "d4" },
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/12 months|makushita/i);
  });

  it("emits debut_champion (foreign variant) for first-basho champions", () => {
    const champ = createRikishiFixture("d5", {
      division: "jonokuchi",
      rank: "jonokuchi",
      nationality: "Mongolia",
      currentBashoWins: 7,
      careerHistory: [],
    });
    const maku = createRikishiFixture("m1", {
      division: "makuuchi",
      rank: "yokozuna",
      currentBashoWins: 14,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["d5", champ],
        ["m1", maku],
      ]),
      year: 2025,
    });
    const lines = PostBashoPressService.generatePressConference(world, {
      yushoId: "m1",
      ...divCtx,
      divisionYushoMap: { jonokuchi: "d5" },
    });
    expect(lines.map((l) => l.text).join("\n")).toMatch(/Mongolia|debut|first tournament/i);
  });
});
