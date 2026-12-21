import { describe, it, expect } from "vitest";
import { projectYouthAcademy } from "@/presenters/projections/youthAcademyProjections";
import type { WorldState } from "@/engine/types/world";
import type { YouthAcademyState } from "@/engine/recruitment/YouthAcademyService";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { YouthProspect } from "@/engine/types/academy";

function makeAcademy(overrides: Partial<YouthAcademyState> = {}): YouthAcademyState {
  return {
    level: 1,
    prospects: [],
    totalGraduated: 0,
    budget: 10_000,
    staff: [],
    lastIntakeYear: 0,
    ...overrides,
  };
}

function makeWorld(academy?: YouthAcademyState, cash = 100_000): WorldState {
  // Production reads heya.funds as the cash channel.
  return makeMockWorld({
    seed: "test",
    year: 2024,
    heyas: new Map([
      ["h1", makeMockHeya("h1", { name: "Test Heya", funds: cash, youthAcademy: academy })],
    ]),
    playerHeyaId: "h1",
  });
}

describe("projectYouthAcademy", () => {
  it("returns null academy when not built", () => {
    const result = projectYouthAcademy(makeWorld(), "h1");
    expect(result.hasAcademy).toBe(false);
    expect(result.academy).toBeNull();
  });

  it("projects academy level and prospects", () => {
    const academy = makeAcademy({
      level: 2,
      prospects: [
        {
          id: "p1",
          shikona: "Young Prospect",
          age: 15,
          region: "Japan",
          potential: 70,
          currentAbility: 25,
          developmentPoints: 10,
          enrolledAtYear: 2024,
          enrolledAtWeek: 1,
          developmentHistory: [],
        },
      ],
      totalGraduated: 3,
    });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.hasAcademy).toBe(true);
    expect(result.academy!.level).toBe(2);
    expect(result.academy!.prospectCount).toBe(1);
    expect(result.academy!.totalGraduated).toBe(3);
  });

  it("canUpgrade is true when below max level", () => {
    const academy = makeAcademy({ level: 1 });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.canUpgrade).toBe(true);
  });

  it("canUpgrade is false at max level", () => {
    const academy = makeAcademy({ level: 5 });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.canUpgrade).toBe(false);
  });

  it("shows upgrade cost for next level", () => {
    const academy = makeAcademy({ level: 1 });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.upgradeCost).toBe(150_000);
  });

  it("upgrade cost is 0 at max level", () => {
    const academy = makeAcademy({ level: 5 });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.upgradeCost).toBe(0);
  });

  it("shows max prospects based on level", () => {
    const academy = makeAcademy({ level: 1 });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.academy!.maxProspects).toBe(3);
  });

  it("projects budget and staff fields", () => {
    const academy = makeAcademy({
      level: 3,
      budget: 25_000,
      staff: [{ id: "s1", role: "head_coach", name: "Coach", quality: 80, hiredAtYear: 2024 }],
      lastIntakeYear: 2024,
    });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.academy!.budget).toBe(25_000);
    expect(result.academy!.staff).toHaveLength(1);
    expect(result.academy!.lastIntakeYear).toBe(2024);
  });

  it("maxLevel is 5", () => {
    const academy = makeAcademy();
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.academy!.maxLevel).toBe(5);
  });

  it("carries developmentHistory readings through to the prospect DTO", () => {
    const history = [
      { week: 5, ability: 22 },
      { week: 6, ability: 22 },
      { week: 7, ability: 23 },
    ];
    const academy = makeAcademy({
      prospects: [
        {
          id: "p1",
          shikona: "Young Prospect",
          age: 15,
          region: "Japan",
          potential: 70,
          currentAbility: 23,
          developmentPoints: 40,
          enrolledAtYear: 2024,
          enrolledAtWeek: 1,
          developmentHistory: history,
        },
      ],
    });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.academy!.prospects[0].developmentHistory).toEqual(history);
  });

  it("defaults developmentHistory to [] when the stored prospect lacks it", () => {
    const academy = makeAcademy({
      prospects: [
        malformedInput<YouthProspect>(
          {
          id: "p1",
          shikona: "Legacy Prospect",
          age: 15,
          region: "Japan",
          potential: 70,
          currentAbility: 23,
          developmentPoints: 40,
          enrolledAtYear: 2024,
          enrolledAtWeek: 1,
        },
          "legacy prospect without developmentHistory must project with an empty history"
        ),
      ],
    });
    const result = projectYouthAcademy(makeWorld(academy), "h1");
    expect(result.academy!.prospects[0].developmentHistory).toEqual([]);
  });
});
