import { describe, it, expect } from "vitest";
import {
  buildOpponentModel,
  observeBoutResult,
  getOpponentDominantFamily,
  suggestCounterTactic,
} from "@/engine/npc/OpponentModel";
import type { OpponentTacticModel } from "@/engine/npc/types";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { Style } from "@/engine/types/combat";

function makeModel(familyCounts: OpponentTacticModel["familyCounts"]): OpponentTacticModel {
  return { rikishiId: "r1", sampleSize: 10, familyCounts, lastUpdated: 1 };
}

function makeHistory(kimarite: string) {
  return { opponentId: "opp-1", win: true, kimarite, bashoId: "b1", day: 1, year: 2024 };
}

describe("OpponentModel", () => {
  it("buildOpponentModel constructs model from history", () => {
    const rikishi = createRikishiFixture("r1", {
      style: "yotsu",
      history: [makeHistory("oshidashi"), makeHistory("yorikiri"), makeHistory("yorikiri")],
    });

    const model = buildOpponentModel(rikishi, 10);
    expect(model.rikishiId).toBe("r1");
    expect(model.sampleSize).toBe(3);
    expect(model.familyCounts.belt).toBe(2);
    expect(model.familyCounts.push).toBe(1);
    expect(model.mostUsedTactic).toBe("yorikiri");
    expect(model.lastUpdated).toBe(10);
  });

  it("buildOpponentModel falls back to style if no history", () => {
    const rikishi = createRikishiFixture("r2", { style: "oshi", history: [] });

    const model = buildOpponentModel(rikishi, 5);
    expect(model.sampleSize).toBe(3);
    expect(model.familyCounts.push).toBe(3);
    expect(model.lastUpdated).toBe(5);
  });

  it("observeBoutResult updates existing model", () => {
    const initialModel: OpponentTacticModel = {
      rikishiId: "r1",
      sampleSize: 1,
      familyCounts: { push: 1, belt: 0, trick: 0, speed: 0 },
      lastUpdated: 1,
    };
    const updated = observeBoutResult(initialModel, "r1", "yorikiri", 2);

    expect(updated.sampleSize).toBe(2);
    expect(updated.familyCounts.push).toBe(1);
    expect(updated.familyCounts.belt).toBe(1);
    expect(updated.lastUpdated).toBe(2);
  });

  it("getOpponentDominantFamily returns expected dominant family", () => {
    const pushModel = makeModel({ push: 5, belt: 3, trick: 0, speed: 0 });
    expect(getOpponentDominantFamily(pushModel)).toBe("push");
  });

  it("suggestCounterTactic returns expected counters", () => {
    const pushModel = makeModel({ push: 5, belt: 0, trick: 0, speed: 0 });
    expect(suggestCounterTactic(pushModel)).toBe("belt");

    const beltModel = makeModel({ push: 0, belt: 5, trick: 0, speed: 0 });
    expect(suggestCounterTactic(beltModel)).toBe("trick");

    const trickModel = makeModel({ push: 0, belt: 0, trick: 5, speed: 0 });
    expect(suggestCounterTactic(trickModel)).toBe("push");

    const speedModel = makeModel({ push: 0, belt: 0, trick: 0, speed: 5 });
    expect(suggestCounterTactic(speedModel)).toBe("push");
  });

  it("familyFromStyle returns default push if style is unrecognized", () => {
    // Deliberate malformed input: foreign/legacy style strings must fall back to push.
    const rikishi = createRikishiFixture("r3", {
      style: malformedInput<Style>("unknown_style", "unknown style strings fall back to push family"),
      history: [],
    });

    const model = buildOpponentModel(rikishi, 5);
    expect(model.familyCounts.push).toBe(3);
  });

  it("suggestCounterTactic returns push for unknown family", () => {
    // Deliberate malformed input: models migrated from foreign saves may carry unknown families.
    const unknownModel = malformedInput<OpponentTacticModel>(
      {
        rikishiId: "r1",
        sampleSize: 10,
        familyCounts: { unknown: 5, push: 0, belt: 0, trick: 0, speed: 0 },
        lastUpdated: 1,
      },
      "foreign save with unknown tactic family must fall back to push"
    );
    expect(suggestCounterTactic(unknownModel)).toBe("push");
  });

  it("familyFromKimarite returns push if kimarite is undefined", () => {
    // Deliberate malformed input: a history entry missing its kimarite must not crash the model.
    const entry = makeHistory("oshidashi");
    const partialEntry: Partial<typeof entry> = { ...entry };
    delete partialEntry.kimarite;
    const rikishi = createRikishiFixture("r4", {
      style: "oshi",
      history: [
        malformedInput<typeof entry>(
          partialEntry,
          "legacy history entries may lack kimarite — must fall back to push"
        ),
      ],
    });

    const model = buildOpponentModel(rikishi, 5);
    expect(model.familyCounts.push).toBe(1);
    expect(model.mostUsedTactic).toBe("unknown");
  });

  it("familyFromKimarite returns push if kimarite is unrecognized", () => {
    const rikishi = createRikishiFixture("r5", {
      style: "oshi",
      history: [makeHistory("unknown_kimarite")],
    });

    const model = buildOpponentModel(rikishi, 5);
    expect(model.familyCounts.push).toBe(1);
    expect(model.mostUsedTactic).toBe("unknown_kimarite");
  });
});
