import { describe, expect, it } from "vitest";
import { onBashoEnded } from "@/engine/history/records";
import { createDefaultRecords } from "@/engine/history/records";
import { makeMockWorld, mockRikishi } from "@tests/unit/engine/utils";

const snap = (basho: string, wins: number) => ({
  id: `s-${basho}`,
  bashoId: `${basho}-2026`,
  month: 1,
  bashoName: basho,
  year: 2026,
  isYusho: false,
  isJunYusho: false,
  division: "makuuchi" as const,
  wins,
  losses: 15 - wins,
  absences: 0,
  rank: "ozeki" as const,
  rankNumber: 1,
  side: "east" as const,
  specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
  weight: 150,
  momentum: 0,
});

describe("onBashoEnded — W AA14 annual-wins board", () => {
  it("records the running annual total on mostWinsInYear", () => {
    const r = mockRikishi("r1", {
      division: "makuuchi",
      currentBashoWins: 13,
      careerHistory: [snap("hatsu", 12), snap("haru", 11)],
    });
    const world = makeMockWorld({
      rikishi: new Map([["r1", r]]),
      year: 2026,
      currentBashoName: "natsu",
      records: createDefaultRecords(),
    });
    (world as unknown as { activeRikishiIds: Set<string> }).activeRikishiIds = new Set(["r1"]);
    const impact = onBashoEnded(world);
    const records = impact.historyUpdates?.records as {
      allTime: { mostWinsInYear: { rikishiId: string; value: number }[] };
    };
    const entry = records.allTime.mostWinsInYear.find((e) => e.rikishiId === "r1");
    expect(entry?.value).toBe(36);
  });

  it("fires RECORD_BROKEN when a new annual leader is crowned at kyushu", () => {
    const prior = mockRikishi("r0", { division: "makuuchi", shikona: "Old Record" });
    const champ = mockRikishi("r1", {
      division: "makuuchi",
      shikona: "Year King",
      currentBashoWins: 14,
      careerHistory: [
        snap("hatsu", 13),
        snap("haru", 13),
        snap("natsu", 13),
        snap("nagoya", 13),
        snap("aki", 13),
      ],
    });
    const records = createDefaultRecords();
    records.allTime.mostWinsInYear.push({
      rikishiId: "r0",
      shikona: "Old Record",
      value: 60,
      achievedDate: { year: 2025, month: 11 },
    });
    const world = makeMockWorld({
      rikishi: new Map([
        ["r0", prior],
        ["r1", champ],
      ]),
      year: 2026,
      currentBashoName: "kyushu",
      records,
    });
    (world as unknown as { activeRikishiIds: Set<string> }).activeRikishiIds = new Set([
      "r0",
      "r1",
    ]);
    const impact = onBashoEnded(world);
    const broken = (impact.events ?? []).filter((e) => e.type === "RECORD_BROKEN");
    expect(broken).toHaveLength(1);
    const text = (broken[0].data?.narrative as { text: string }[])[0].text;
    expect(text).toMatch(/Year King.*79/);
    expect(text).toMatch(/Old Record/);
  });

  it("does NOT fire the record event at non-kyushu basho", () => {
    const champ = mockRikishi("r1", {
      division: "makuuchi",
      currentBashoWins: 14,
      careerHistory: [snap("hatsu", 13)],
    });
    const world = makeMockWorld({
      rikishi: new Map([["r1", champ]]),
      year: 2026,
      currentBashoName: "haru",
      records: createDefaultRecords(),
    });
    (world as unknown as { activeRikishiIds: Set<string> }).activeRikishiIds = new Set(["r1"]);
    const impact = onBashoEnded(world);
    expect((impact.events ?? []).filter((e) => e.type === "RECORD_BROKEN")).toHaveLength(0);
  });
});
