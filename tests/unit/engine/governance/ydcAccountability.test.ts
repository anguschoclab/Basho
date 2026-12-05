import { describe, it, expect } from "vitest";
import { KihakuService } from "@/engine/governance/services/KihakuService";
import { YokozunaService } from "@/engine/governance/services/YokozunaService";
import { makeMockWorld, mockRikishi } from "@tests/unit/engine/utils";

describe("KihakuService — Fighting Spirit Score", () => {
  it("returns 50 (neutral default) when hasMetrics is false", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 0,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: false,
      absentFinalDay: false,
      hasMetrics: false,
    });
    expect(score).toBe(50);
  });

  it("returns 0 for a rikishi with metrics but all zeros and make-koshi + absentFinalDay", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 0,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: true,
      absentFinalDay: true,
      hasMetrics: true,
    });
    expect(score).toBe(0);
  });

  it("awards +15 per comeback win", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 2,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: false,
      absentFinalDay: false,
      hasMetrics: true,
    });
    expect(score).toBe(30);
  });

  it("awards +10 per edge crisis survived", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 0,
      edgeCrisisSurvived: 3,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: false,
      absentFinalDay: false,
      hasMetrics: true,
    });
    expect(score).toBe(30);
  });

  it("awards +20 per playoff win", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 0,
      edgeCrisisSurvived: 0,
      playoffWins: 2,
      yushoContentionWins: 0,
      isMakeKoshi: false,
      absentFinalDay: false,
      hasMetrics: true,
    });
    expect(score).toBe(40);
  });

  it("awards +8 per yusho-contention win", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 0,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 3,
      isMakeKoshi: false,
      absentFinalDay: false,
      hasMetrics: true,
    });
    expect(score).toBe(24);
  });

  it("applies -20 for make-koshi", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 2,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: true,
      absentFinalDay: false,
      hasMetrics: true,
    });
    expect(score).toBe(10); // 30 - 20 = 10
  });

  it("applies -25 for absentFinalDay", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 2,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: false,
      absentFinalDay: true,
      hasMetrics: true,
    });
    expect(score).toBe(5); // 30 - 25 = 5
  });

  it("clamps score to 100 max", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 10,
      edgeCrisisSurvived: 10,
      playoffWins: 5,
      yushoContentionWins: 5,
      isMakeKoshi: false,
      absentFinalDay: false,
      hasMetrics: true,
    });
    expect(score).toBe(100);
  });

  it("clamps score to 0 min", () => {
    const score = KihakuService.calculateScore({
      comebackWins: 0,
      edgeCrisisSurvived: 0,
      playoffWins: 0,
      yushoContentionWins: 0,
      isMakeKoshi: true,
      absentFinalDay: true,
      hasMetrics: true,
    });
    expect(score).toBe(0);
  });

  it("extracts from basho state with no bout metrics gracefully", () => {
    const basho = {
      boutMetrics: undefined,
      standings: new Map([["r1", { wins: 10, losses: 5, absences: 0 }]]),
      matches: [],
    } as any;
    const input = KihakuService.extractFromBasho("r1", basho, 10, false);
    expect(input.comebackWins).toBe(0);
    expect(input.edgeCrisisSurvived).toBe(0);
    expect(input.playoffWins).toBe(0);
    expect(input.isMakeKoshi).toBe(false);
    expect(input.absentFinalDay).toBe(false);
    expect(input.hasMetrics).toBe(false);
  });
});

describe("YokozunaService — YDC Accountability", () => {
  it("fires praise event for kachi-koshi Yokozuna with high kihaku score", () => {
    const yokozuna = mockRikishi("y1", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Yokozuna Taro",
      currentBashoWins: 12,
      currentBashoLosses: 3,
      kihakuIsenScore: 85,
      consecutiveMakeKoshi: 0,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y1", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const praiseEvent = impact.events?.find((e) => (e.data as any).status === "praise");
    expect(praiseEvent).toBeDefined();
    expect(praiseEvent?.type).toBe("GOVERNANCE_RULING");
    expect((praiseEvent!.data as any).shikona).toBe("Yokozuna Taro");
  });

  it("fires warning event for make-koshi Yokozuna", () => {
    const yokozuna = mockRikishi("y2", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Struggling Yoko",
      currentBashoWins: 5,
      currentBashoLosses: 10,
      consecutiveMakeKoshi: 1,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y2", yokozuna]]),
      year: 2025,
      currentBashoName: "nagoya",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const warningEvent = impact.events?.find((e) => (e.data as any).status === "warning");
    expect(warningEvent).toBeDefined();
    expect(warningEvent?.type).toBe("GOVERNANCE_RULING");
  });

  it("fires demand_reflection for 2+ consecutive make-koshi", () => {
    const yokozuna = mockRikishi("y3", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Falling Star",
      currentBashoWins: 6,
      currentBashoLosses: 9,
      consecutiveMakeKoshi: 2,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y3", yokozuna]]),
      year: 2025,
      currentBashoName: "aki",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const reflectionEvent = impact.events?.find(
      (e) => (e.data as any).status === "demand_reflection"
    );
    expect(reflectionEvent).toBeDefined();
  });

  it("fires private_cynicism for 3+ consecutive make-koshi", () => {
    const yokozuna = mockRikishi("y4", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Lost Soul",
      currentBashoWins: 4,
      currentBashoLosses: 11,
      consecutiveMakeKoshi: 3,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y4", yokozuna]]),
      year: 2025,
      currentBashoName: "kyushu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const cynicismEvent = impact.events?.find((e) => (e.data as any).status === "private_cynicism");
    expect(cynicismEvent).toBeDefined();
    expect(cynicismEvent?.importance).toBe("minor");
  });

  it("fires absence_criticism when absentFinalDay is true", () => {
    const yokozuna = mockRikishi("y5", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Absent Yoko",
      currentBashoWins: 10,
      currentBashoLosses: 4,
      absentFinalDay: true,
      consecutiveMakeKoshi: 0,
      kihakuIsenScore: 60,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y5", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const absenceEvent = impact.events?.find((e) => (e.data as any).status === "absence_criticism");
    expect(absenceEvent).toBeDefined();
    expect(absenceEvent?.type).toBe("GOVERNANCE_RULING");
  });

  it("fires encouragement for kachi-koshi with moderate kihaku score (50-74)", () => {
    const yokozuna = mockRikishi("y6", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Steady Yoko",
      currentBashoWins: 9,
      currentBashoLosses: 6,
      kihakuIsenScore: 60,
      consecutiveMakeKoshi: 0,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y6", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    // A lone yokozuna is automatically the chairman's seeded favorite —
    // the warm 50–74 band fires as biased_praise (AA15).
    const warmEvent = impact.events?.find(
      (e) =>
        (e.data as any).status === "encouragement" || (e.data as any).status === "biased_praise"
    );
    expect(warmEvent).toBeDefined();
  });

  it("does NOT fire any accountability events for non-Yokozuna rikishi", () => {
    const ozeki = mockRikishi("o1", {
      rank: "ozeki",
      division: "makuuchi",
      shikona: "Ozeki Jiro",
      currentBashoWins: 5,
      currentBashoLosses: 10,
      consecutiveMakeKoshi: 1,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["o1", ozeki]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const accountabilityEvents = impact.events?.filter(
      (e) =>
        (e.data as any).status === "warning" ||
        (e.data as any).status === "praise" ||
        (e.data as any).status === "absence_criticism" ||
        (e.data as any).status === "encouragement" ||
        (e.data as any).status === "demand_reflection" ||
        (e.data as any).status === "private_cynicism"
    );
    // Ozeki should not trigger Yokozuna accountability events
    // (they may trigger promotion deliberation events, but not accountability)
    expect(accountabilityEvents?.length ?? 0).toBe(0);
  });

  it("uses GOVERNANCE_RULING event type (not YOKOZUNA_DELIBERATION)", () => {
    const yokozuna = mockRikishi("y7", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Test Yoko",
      currentBashoWins: 5,
      currentBashoLosses: 10,
      consecutiveMakeKoshi: 1,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y7", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const hasOldType = impact.events?.some((e) => (e.type as string) === "YOKOZUNA_DELIBERATION");
    expect(hasOldType).toBe(false);
    const hasNewType = impact.events?.some((e) => e.type === "GOVERNANCE_RULING");
    expect(hasNewType).toBe(true);
  });

  it("includes chairmanName in accountability events", () => {
    const yokozuna = mockRikishi("y8", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Chairman Test",
      currentBashoWins: 5,
      currentBashoLosses: 10,
      consecutiveMakeKoshi: 1,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y8", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const warningEvent = impact.events?.find((e) => (e.data as any).status === "warning");
    expect(warningEvent).toBeDefined();
    expect((warningEvent!.data as any).chairmanName).toBeDefined();
    expect(typeof (warningEvent!.data as any).chairmanName).toBe("string");
  });

  it("includes references array in accountability events", () => {
    const yokozuna = mockRikishi("y9", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Ref Test",
      currentBashoWins: 5,
      currentBashoLosses: 10,
      consecutiveMakeKoshi: 2,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y9", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const reflectionEvent = impact.events?.find(
      (e) => (e.data as any).status === "demand_reflection"
    );
    expect(reflectionEvent).toBeDefined();
    const refs = (reflectionEvent!.data as any).references;
    expect(Array.isArray(refs)).toBe(true);
    expect(refs).toContain("make-koshi record");
    expect(refs).toContain("promotion pledge");
  });

  it("includes publicStatement and privateSentiment in accountability events", () => {
    const yokozuna = mockRikishi("y10", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Sentiment Test",
      currentBashoWins: 4,
      currentBashoLosses: 11,
      consecutiveMakeKoshi: 3,
      heyaId: "heya-1",
    });

    const world = makeMockWorld({
      rikishi: new Map([["y10", yokozuna]]),
      year: 2025,
      currentBashoName: "hatsu",
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const cynicismEvent = impact.events?.find((e) => (e.data as any).status === "private_cynicism");
    expect(cynicismEvent).toBeDefined();
    expect((cynicismEvent!.data as any).publicStatement).toBeDefined();
    expect((cynicismEvent!.data as any).privateSentiment).toBeDefined();
    // Private sentiment should differ from public statement for cynicism events
    expect((cynicismEvent!.data as any).privateSentiment).not.toBe(
      (cynicismEvent!.data as any).publicStatement
    );
  });

  it("escalates to kinboshi_criticism when a kachi-koshi Yokozuna concedes 2+ kinboshi", () => {
    const yokozuna = mockRikishi("ykin", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Paper Tiger",
      currentBashoWins: 9,
      currentBashoLosses: 6,
      consecutiveMakeKoshi: 0,
      kihakuIsenScore: 60,
      heyaId: "heya-1",
    });

    const kinResult = (day: number, winnerId: string) =>
      ({
        boutId: `kb-${day}`,
        winner: "east",
        winnerRikishiId: winnerId,
        loserRikishiId: "ykin",
        kimarite: "yorikiri",
        isKinboshi: true,
        log: [],
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        upset: true,
        day,
      }) as never;

    const world = makeMockWorld({
      rikishi: new Map([["ykin", yokozuna]]),
      year: 2026,
      currentBashoName: "nagoya",
      currentBasho: {
        bashoName: "nagoya",
        matches: [
          {
            boutId: "kb-3",
            day: 3,
            eastRikishiId: "m-a",
            westRikishiId: "ykin",
            result: kinResult(3, "m-a"),
          },
          {
            boutId: "kb-4",
            day: 4,
            eastRikishiId: "m-b",
            westRikishiId: "ykin",
            result: kinResult(4, "m-b"),
          },
        ],
      } as never,
    });

    const impact = YokozunaService.processYDCCouncil(world);
    const event = impact.events?.find((e) => (e.data as any).status === "kinboshi_criticism");
    expect(event).toBeDefined();
    expect(event?.type).toBe("GOVERNANCE_RULING");
    const refs = (event!.data as any).references as string[];
    expect(refs.some((r) => /kinboshi/i.test(r))).toBe(true);
  });

  it("does NOT fire kinboshi_criticism for a clean kachi-koshi (no conceded stars)", () => {
    const yokozuna = mockRikishi("yclean", {
      rank: "yokozuna",
      division: "makuuchi",
      shikona: "Dominant Yoko",
      currentBashoWins: 12,
      currentBashoLosses: 3,
      consecutiveMakeKoshi: 0,
      kihakuIsenScore: 60,
      heyaId: "heya-1",
    });
    const world = makeMockWorld({
      rikishi: new Map([["yclean", yokozuna]]),
      year: 2026,
      currentBashoName: "hatsu",
      currentBasho: { bashoName: "hatsu", matches: [] } as never,
    });
    const impact = YokozunaService.processYDCCouncil(world);
    const event = impact.events?.find((e) => (e.data as any).status === "kinboshi_criticism");
    expect(event).toBeUndefined();
  });
});

describe("W AA15 — YDC variants", () => {
  const mkYoko = (id: string, wins: number, losses: number, kihaku = 50) =>
    mockRikishi(id, {
      rank: "yokozuna",
      division: "makuuchi",
      currentBashoWins: wins,
      currentBashoLosses: losses,
      kihakuIsenScore: kihaku,
      heyaId: "heya-1",
    });
  const earlyLoss = (loserId: string, day: number) =>
    ({ day, result: { loserRikishiId: loserId, isKinboshi: false } }) as never;

  it("comeback_resolve fires for ≥2 early losses + kachi-koshi", () => {
    const y = mkYoko("y1", 9, 6);
    const world = makeMockWorld({
      rikishi: new Map([["y1", y]]),
      year: 2025,
      currentBashoName: "hatsu",
      currentBasho: { matches: [earlyLoss("y1", 2), earlyLoss("y1", 4)] } as never,
    });
    const impact = YokozunaService.processYDCCouncil(world);
    const evt = impact.events?.find((e) => (e.data as any).status === "comeback_resolve");
    expect(evt).toBeDefined();
    expect((evt!.data as any).statement).toMatch(/early losses|resolve|turnaround/i);
  });

  it("comeback_resolve does NOT fire without the early-collapse pattern", () => {
    const y = mkYoko("y1", 9, 6);
    const world = makeMockWorld({
      rikishi: new Map([["y1", y]]),
      year: 2025,
      currentBashoName: "hatsu",
      currentBasho: { matches: [earlyLoss("y1", 12), earlyLoss("y1", 14)] } as never,
    });
    const impact = YokozunaService.processYDCCouncil(world);
    expect(
      impact.events?.find((e) => (e.data as any).status === "comeback_resolve")
    ).toBeUndefined();
  });

  it("aspiration fires once when ≥2 yokozuna finish kachi-koshi", () => {
    const world = makeMockWorld({
      rikishi: new Map([
        ["y1", mkYoko("y1", 11, 4)],
        ["y2", mkYoko("y2", 10, 5)],
      ]),
      year: 2025,
      currentBashoName: "hatsu",
      currentBasho: { matches: [] } as never,
    });
    const impact = YokozunaService.processYDCCouncil(world);
    const evt = impact.events?.filter((e) => (e.data as any).status === "aspiration");
    expect(evt).toHaveLength(1);
    expect((evt![0].data as any).statement).toMatch(/yokozuna|senshuraku|norm/i);
  });

  it("aspiration stays silent with a lone kachi-koshi yokozuna", () => {
    const world = makeMockWorld({
      rikishi: new Map([
        ["y1", mkYoko("y1", 11, 4)],
        ["y2", mkYoko("y2", 6, 9)],
      ]),
      year: 2025,
      currentBashoName: "hatsu",
      currentBasho: { matches: [] } as never,
    });
    const impact = YokozunaService.processYDCCouncil(world);
    expect(impact.events?.filter((e) => (e.data as any).status === "aspiration")).toHaveLength(0);
  });

  it("the chairman favorite draws biased_praise; a rival may draw dissent", () => {
    const world = makeMockWorld({
      rikishi: new Map([
        ["y1", mkYoko("y1", 10, 5, 60)],
        ["y2", mkYoko("y2", 9, 6, 55)],
      ]),
      year: 2025,
      currentBashoName: "hatsu",
      currentBasho: { matches: [] } as never,
    });
    const impact = YokozunaService.processYDCCouncil(world);
    const statuses = new Set((impact.events ?? []).map((e) => (e.data as any).status));
    expect(statuses.has("biased_praise") || statuses.has("encouragement")).toBe(true);
    // At least one of the two drew the warmth/dissent pair consistently.
    expect(statuses.has("biased_praise")).toBe(true);
    expect(statuses.has("dissent")).toBe(true);
  });
});
