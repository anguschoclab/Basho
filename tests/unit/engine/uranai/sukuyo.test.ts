import { describe, expect, it } from "vitest";
import {
  calculateSukuyo,
  SUKUYO_MANSIONS,
  sukuyoMansionForLunarDate,
  sukuyoRelationship,
} from "@/engine/uranai/calculations";

describe("Sukuyō 27-mansion calculation", () => {
  it("uses the documented modern month-start table and inclusive day counting", () => {
    expect(sukuyoMansionForLunarDate({ month: 1, day: 1 }).han).toBe("室宿");
    expect(sukuyoMansionForLunarDate({ month: 1, day: 2 }).han).toBe("壁宿");
    expect(sukuyoMansionForLunarDate({ month: 1, day: 6 }).han).toBe("昴宿");
    expect(SUKUYO_MANSIONS).toHaveLength(27);
    expect(SUKUYO_MANSIONS.some((m) => m.han.includes("牛"))).toBe(false);
  });

  it("matches the documented 1990-05-15 oracle: lunar 4/21 → 危宿", () => {
    const result = calculateSukuyo({ year: 1990, month: 5, day: 15 });
    expect(result.lunar).toMatchObject({ month: 4, day: 21, leap: false });
    expect(result.mansion).toBe("危宿");
    expect(result.mansionInfo.han).toBe("危宿");
    expect(result.mansionInfo.english).toBe("Rooftop");
  });

  it("restarts leap months from the same month-start mansion as the base month", () => {
    const leap = calculateSukuyo({ year: 2028, month: 6, day: 23 });
    expect(leap.lunar).toMatchObject({ month: 5, day: 1, leap: true });
    expect(leap.mansion).toBe("参宿");
    expect(leap.leapMonthPolicy).toBe("same-as-base-month");
  });

  it("implements the classical three-nine sequence and directional reversal", () => {
    const bi = SUKUYO_MANSIONS.find((m) => m.han === "畢宿")!;
    const zi = SUKUYO_MANSIONS.find((m) => m.han === "觜宿")!;
    const shen = SUKUYO_MANSIONS.find((m) => m.han === "参宿")!;
    const jing = SUKUYO_MANSIONS.find((m) => m.han === "井宿")!;
    const zhen = SUKUYO_MANSIONS.find((m) => m.han === "軫宿")!;
    expect(sukuyoRelationship(bi, zi).role).toBe("栄");
    expect(sukuyoRelationship(bi, shen).role).toBe("衰");
    expect(sukuyoRelationship(bi, jing).role).toBe("安");
    expect(sukuyoRelationship(bi, zhen).role).toBe("業");
    expect(sukuyoRelationship(zi, bi).role).toBe("親");
  });

  it("keeps distance bands separate from directional roles", () => {
    const mao = SUKUYO_MANSIONS[0];
    const offset4 = SUKUYO_MANSIONS[4];
    const offset5 = SUKUYO_MANSIONS[5];
    const offset10 = SUKUYO_MANSIONS[10];
    const offset18 = SUKUYO_MANSIONS[18];
    expect(sukuyoRelationship(mao, offset4).distanceBand).toBe("near");
    expect(sukuyoRelationship(mao, offset5).distanceBand).toBe("middle");
    expect(sukuyoRelationship(mao, offset10).distanceBand).toBe("far");
    expect(sukuyoRelationship(mao, offset18).distanceBand).toBe("unbanded");
  });
});
