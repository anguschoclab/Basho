import { describe, expect, it } from "vitest";
import { onBashoEnded, createDefaultRecords } from "@/engine/history/records";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

type Boards = {
  allTime: { fewestBashoToMakuuchi: { rikishiId: string; value: number }[] };
  active: { fewestBashoToMakuuchi: { rikishiId: string; value: number }[] };
};

function run(world: ReturnType<typeof createWorldFixture>): Boards {
  const impact = onBashoEnded(world);
  return impact.historyUpdates?.records as Boards;
}

describe("fewestBashoToMakuuchi board — W AB2", () => {
  it("records the exact debut count on both boards", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      makuuchiDebutBashoCount: 7,
    });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      year: 2026,
      records: createDefaultRecords(),
    });
    world.activeRikishiIds = new Set(["r1"]);
    const records = run(world);
    expect(records.allTime.fewestBashoToMakuuchi.find((e) => e.rikishiId === "r1")?.value).toBe(7);
    expect(records.active.fewestBashoToMakuuchi.find((e) => e.rikishiId === "r1")?.value).toBe(7);
  });

  it("orders ascending — fewer basho outranks more", () => {
    const fast = createRikishiFixture("fast", {
      division: "makuuchi",
      shikona: "Fastrise",
      makuuchiDebutBashoCount: 7,
    });
    const slow = createRikishiFixture("slow", {
      division: "makuuchi",
      shikona: "Slowburn",
      makuuchiDebutBashoCount: 15,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["fast", fast],
        ["slow", slow],
      ]),
      year: 2026,
      records: createDefaultRecords(),
    });
    world.activeRikishiIds = new Set(["fast", "slow"]);
    const records = run(world);
    const values = records.allTime.fewestBashoToMakuuchi.map((e) => e.value);
    expect(values).toEqual([7, 15]);
  });

  it("rejects a worse count when the board is full, accepts a better one", () => {
    const records = createDefaultRecords();
    for (let i = 0; i < 10; i++) {
      records.allTime.fewestBashoToMakuuchi.push({
        rikishiId: `x${i}`,
        shikona: `X${i}`,
        value: 5 + i, // 5..14 ascending-full
        achievedDate: { year: 2025, month: 1 },
      });
    }
    const worse = createRikishiFixture("worse", {
      division: "makuuchi",
      makuuchiDebutBashoCount: 20,
    });
    const better = createRikishiFixture("better", {
      division: "makuuchi",
      makuuchiDebutBashoCount: 3,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["worse", worse],
        ["better", better],
      ]),
      year: 2026,
      records,
    });
    world.activeRikishiIds = new Set(["worse", "better"]);
    const out = run(world);
    const ids = out.allTime.fewestBashoToMakuuchi.map((e) => e.rikishiId);
    expect(ids).not.toContain("worse");
    expect(ids).toContain("better");
    expect(out.allTime.fewestBashoToMakuuchi.length).toBeLessThanOrEqual(10);
    // ascending order preserved after insertion
    const values = out.allTime.fewestBashoToMakuuchi.map((e) => e.value);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
  });

  it("writes nothing when the debut count is absent (legacy-generated rikishi)", () => {
    const r = createRikishiFixture("r1", { division: "makuuchi" });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      year: 2026,
      records: createDefaultRecords(),
    });
    world.activeRikishiIds = new Set(["r1"]);
    const records = run(world);
    expect(records.allTime.fewestBashoToMakuuchi.find((e) => e.rikishiId === "r1")).toBeUndefined();
  });
});
