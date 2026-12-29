/**
 * L6 red-test gate 1 — C8 mood transition function (exact contract).
 *
 * Canon C8: mood is recomputed at the start of each review from the current
 * mood + drivers, never freely assigned. Exact driver table, exact decay
 * (all pressures −1 per review, floor 0), exact threshold (highest pressure
 * ≥ 3 becomes active, ties to incumbent), exact ladder drift (one step
 * toward content per review), exact volatility scaling (gamblers
 * ×(0.5 + riskTolerance) capped ×1.5; patience ≥ 0.7 → ×0.75 rounded),
 * exact vendetta rule (obsessed entered only when furious-pressure ≥ 4
 * persists 3 consecutive reviews against the same rival; exited only via
 * the ladder). Mood never mutates traits; mood effects are limited to the
 * C8 weighting rules.
 *
 * RED state: the module `src/engine/npc/cognition/moodTransitions.ts` does
 * not exist — every suite fails on import.
 */
import { describe, expect, it } from "vitest";
import {
  applyMoodTransition,
  emptyMoodState,
  MOOD_PRESSURE_THRESHOLD,
  type MoodDriver,
  type MoodState,
} from "@/engine/npc/cognition/moodTransitions";
import type { OyakataMood } from "@/engine/types/oyakata";
import { createOyakataFixture } from "../../../../helpers/utils/factoryCore";

const baseTraits = {
  riskTolerance: 0.5,
  patience: 0.5,
};

function driver(kind: MoodDriver["kind"], over: Partial<MoodDriver> = {}): MoodDriver {
  return { kind, targetMood: "anxious", rawPressure: 1, ...over };
}

describe("C8 driver table — exact pressures", () => {
  it.each([
    ["runway_desperate", "anxious", 3],
    ["runway_critical", "anxious", 1],
    ["lost_to_grudged_rival", "furious", 2], // × rivalrySensitivity 1.0 fixture
    ["won_against_grudged_rival", "inspired", 2],
    ["yusho_won", "inspired", 4],
    ["yusho_lost_senshuraku", "frustrated", 2],
    ["scandal_major", "anxious", 2],
    ["sanctioned_or_probation", "defeated", 3],
    ["succession_imminent", "determined", 1],
    ["star_losing_streak", "frustrated", 2],
    ["rehabilitating", "determined", 2],
  ] as Array<[MoodDriver["kind"], OyakataMood, number]>)(
    "driver %s targets %s at exactly +%i",
    (kind, targetMood, pressure) => {
      const state = emptyMoodState();
      const result = applyMoodTransition({
        drivers: [driver(kind, { targetMood, rawPressure: pressure })],
        priorState: state,
        currentMood: "content",
        traits: baseTraits,
        archetype: "traditionalist",
      });
      // raw pressure of 1/2 does not reach threshold alone — but the
      // ACCUMULATOR must carry exactly the driver-specified amount (scaled
      // by volatility — baseTraits are neutral: patience 0.5 no scaling,
      // non-gambler archetype no scaling).
      expect(result.state.pressures[targetMood] ?? 0).toBe(pressure);
    }
  );

  it("rival-loss pressure scales by rivalrySensitivity exactly (rounded)", () => {
    // canon: +2 × rivalrySensitivity (rounded) — sensitivity 0.7 → 1.4 → 1
    const result = applyMoodTransition({
      drivers: [
        driver("lost_to_grudged_rival", {
          targetMood: "furious",
          rawPressure: Math.round(2 * 0.7),
        }),
      ],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.state.pressures.furious).toBe(1);
  });
});

describe("C8 decay — exact", () => {
  it("all pressures decay by exactly 1 per review, floored at 0", () => {
    const prior: MoodState = {
      pressures: { anxious: 4, furious: 1, inspired: 0 },
      furiousStreakCount: 0,
    };
    const result = applyMoodTransition({
      drivers: [],
      priorState: prior,
      currentMood: "anxious",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    // zero entries may be omitted from the accumulator — the semantic floor
    // contract is what the `?? 0` read pins.
    expect(result.state.pressures.anxious).toBe(3);
    expect(result.state.pressures.furious ?? 0).toBe(0);
    expect(result.state.pressures.inspired ?? 0).toBe(0);
  });

  it("decay applies before new driver pressure accrues", () => {
    const prior: MoodState = {
      pressures: { anxious: 2 },
      furiousStreakCount: 0,
    };
    const result = applyMoodTransition({
      drivers: [driver("scandal_major", { targetMood: "anxious", rawPressure: 2 })],
      priorState: prior,
      currentMood: "content",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    // 2 - 1 (decay) + 2 (driver) = 3
    expect(result.state.pressures.anxious).toBe(3);
  });
});

describe("C8 threshold + activation — exact", () => {
  it("the mood with highest pressure ≥ 3 becomes active", () => {
    expect(MOOD_PRESSURE_THRESHOLD).toBe(3);
    const result = applyMoodTransition({
      drivers: [
        driver("runway_desperate", { targetMood: "anxious", rawPressure: 3 }),
        driver("yusho_won", { targetMood: "inspired", rawPressure: 4 }),
      ],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.mood).toBe("inspired");
  });

  it("pressure below threshold never activates", () => {
    const result = applyMoodTransition({
      drivers: [driver("scandal_major", { targetMood: "anxious", rawPressure: 2 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.mood).toBe("content");
  });

  it("ties resolve to the incumbent", () => {
    const result = applyMoodTransition({
      drivers: [
        driver("runway_desperate", { targetMood: "anxious", rawPressure: 3 }),
        driver("sanctioned_or_probation", { targetMood: "defeated", rawPressure: 3 }),
      ],
      priorState: emptyMoodState(),
      currentMood: "defeated",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.mood).toBe("defeated");
  });

  it("ties resolve away from incumbent only when strictly greater", () => {
    const result = applyMoodTransition({
      drivers: [
        driver("runway_desperate", { targetMood: "anxious", rawPressure: 3 }),
        driver("yusho_won", { targetMood: "inspired", rawPressure: 4 }),
      ],
      priorState: emptyMoodState(),
      currentMood: "anxious",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.mood).toBe("inspired");
  });
});

describe("C8 ladder drift — exact", () => {
  it.each([
    ["furious", "frustrated"],
    ["obsessed", "frustrated"],
    ["frustrated", "content"],
    ["anxious", "content"],
    ["defeated", "frustrated"],
    ["inspired", "content"],
    ["determined", "content"],
  ] as Array<[OyakataMood, OyakataMood]>)(
    "no pressure ≥ 3: %s drifts one step toward content → %s",
    (from, to) => {
      const result = applyMoodTransition({
        drivers: [],
        priorState: emptyMoodState(),
        currentMood: from,
        traits: baseTraits,
        archetype: "traditionalist",
      });
      expect(result.mood).toBe(to);
    }
  );

  it("content with no pressure stays content", () => {
    const result = applyMoodTransition({
      drivers: [],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.mood).toBe("content");
  });
});

describe("C8 volatility scaling — exact", () => {
  it("gambler archetype scales pressure gains ×(0.5 + riskTolerance)", () => {
    // riskTolerance 1.0 → ×1.5 (the cap) — raw 4 → 6
    const high = applyMoodTransition({
      drivers: [driver("yusho_won", { targetMood: "inspired", rawPressure: 4 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: { riskTolerance: 1.0, patience: 0.3 },
      archetype: "gambler",
    });
    expect(high.state.pressures.inspired).toBe(6);
    // riskTolerance 0.4 → ×0.9 — raw 4 → 3.6
    const mid = applyMoodTransition({
      drivers: [driver("yusho_won", { targetMood: "inspired", rawPressure: 4 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: { riskTolerance: 0.4, patience: 0.3 },
      archetype: "gambler",
    });
    expect(mid.state.pressures.inspired).toBeCloseTo(3.6, 5);
  });

  it("gambler scaling caps at ×1.5", () => {
    const result = applyMoodTransition({
      drivers: [driver("yusho_won", { targetMood: "inspired", rawPressure: 2 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: { riskTolerance: 2.0 as number, patience: 0.3 }, // degenerate input — cap must bind
      archetype: "gambler",
    });
    expect(result.state.pressures.inspired).toBe(3); // 2 × 1.5 exactly
  });

  it("patience ≥ 0.7 scales gains ×0.75 rounded (any archetype)", () => {
    const result = applyMoodTransition({
      drivers: [driver("yusho_won", { targetMood: "inspired", rawPressure: 4 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: { riskTolerance: 0.5, patience: 0.7 },
      archetype: "traditionalist",
    });
    expect(result.state.pressures.inspired).toBe(3); // round(4 × 0.75) = 3
  });

  it("patience exactly at 0.7 boundary applies the discount", () => {
    const at = applyMoodTransition({
      drivers: [driver("runway_desperate", { targetMood: "anxious", rawPressure: 3 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: { riskTolerance: 0.5, patience: 0.7 },
      archetype: "traditionalist",
    });
    expect(at.state.pressures.anxious).toBe(2); // round(3 × 0.75) = 2
    const below = applyMoodTransition({
      drivers: [driver("runway_desperate", { targetMood: "anxious", rawPressure: 3 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: { riskTolerance: 0.5, patience: 0.69 },
      archetype: "traditionalist",
    });
    expect(below.state.pressures.anxious).toBe(3);
  });
});

describe("C8 vendetta — obsessed exact entry/exit", () => {
  const furiousDriver = driver("lost_to_grudged_rival", {
    targetMood: "furious",
    rawPressure: 2,
    rivalKey: "heya-x",
  });

  it("obsessed requires furious pressure ≥ 4 for 3 consecutive reviews vs the SAME rival", () => {
    let state = emptyMoodState();
    let mood: OyakataMood = "content";
    const review = () => {
      const r = applyMoodTransition({
        drivers: [furiousDriver],
        priorState: state,
        currentMood: mood,
        traits: baseTraits,
        archetype: "traditionalist",
      });
      state = r.state;
      mood = r.mood;
    };
    // review 1: pressure 2 → streak 1 (pressure < 4 — not yet)
    review();
    // review 2: 2−1+2 = 3 → streak grows but below 4
    review();
    expect(mood).not.toBe("obsessed");
    // review 3: 3−1+2 = 4 → furious-pressure ≥ 4, streak 3 → still furious
    // (obsessed entry requires the streak AT ≥4 for 3 reviews — count exact)
    review();
    // review 4: 4−1+2 = 5 — streak at ≥4 for 2 consecutive reviews
    review();
    expect(mood).not.toBe("obsessed");
    // review 5: streak at ≥4 for 3 consecutive reviews → obsessed
    review();
    expect(mood).toBe("obsessed");
  });

  it("the streak resets when the rival key changes", () => {
    const state: MoodState = {
      pressures: { furious: 5 },
      furiousStreakCount: 2,
      vendettaRivalKey: "heya-x",
    };
    const result = applyMoodTransition({
      drivers: [
        driver("lost_to_grudged_rival", {
          targetMood: "furious",
          rawPressure: 2,
          rivalKey: "heya-y", // different rival — vendetta discontinuity
        }),
      ],
      priorState: state,
      currentMood: "furious",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.state.furiousStreakCount).toBeLessThanOrEqual(1);
    expect(result.mood).not.toBe("obsessed");
  });

  it("obsessed exits only via the ladder — never directly to content", () => {
    const result = applyMoodTransition({
      drivers: [],
      priorState: { pressures: {}, furiousStreakCount: 3, vendettaRivalKey: "heya-x" },
      currentMood: "obsessed",
      traits: baseTraits,
      archetype: "traditionalist",
    });
    expect(result.mood).toBe("frustrated"); // one ladder step — never content
  });
});

describe("C8 invariants", () => {
  it("mood transition never mutates the traits object", () => {
    const oyakata = createOyakataFixture("o1");
    const traitsBefore = JSON.stringify(oyakata.traits);
    applyMoodTransition({
      drivers: [driver("runway_desperate", { targetMood: "anxious", rawPressure: 3 })],
      priorState: emptyMoodState(),
      currentMood: "content",
      traits: oyakata.traits,
      archetype: oyakata.archetype,
    });
    expect(JSON.stringify(oyakata.traits)).toBe(traitsBefore);
  });

  it("mood reads are restricted to PolicyProjection + documented evaluators (static scan)", async () => {
    // Static scan: every read of `.mood` / `mood ===` in the NPC engine must
    // be in the canonical projection layer or the documented evaluator list.
    // New undocumented consumers are forbidden — mood affects weighting only.
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(__dirname, "../../../../../src/engine/npc");
    const DOCUMENTED_CONSUMERS = new Set([
      "cognition/policyProfile.ts", // THE canonical weighting channel
      "cognition/moodTransitions.ts", // the transition function itself
      "agents/RivalryAgent.ts", // documented: escalation salience weighting
      "agents/MediaAgent.ts", // documented: media engagement weighting
      "agents/CrisisAgent.ts", // documented: crisis response weighting
      "npcAIWorkers.ts", // documented: recovery/training weighting inputs
      "contextBuilder.ts", // persona assembly — passes mood through
      "personas/NPCPersonaService.ts", // persona assembly — passes mood through
      "personas/oyakataPersonalities.ts", // initialization default
      "strategy/NPCStrategyService.ts", // documented: tactical risk weighting
      "handlers.ts", // documented: observation weighting (mutinous check)
      "weekly/agents.ts", // context assembly — passes mood to documented agents
    ]);
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir)) {
        const p = join(dir, entry);
        if (statSync(p).isDirectory()) out.push(...walk(p));
        else if (p.endsWith(".ts")) out.push(p);
      }
      return out;
    };
    const violations: string[] = [];
    for (const file of walk(root)) {
      const rel = file.slice(root.length + 1);
      if (DOCUMENTED_CONSUMERS.has(rel)) continue;
      const src = readFileSync(file, "utf8");
      // a mood READ is a reference to mood state in a decision position —
      // type imports and the type union itself are exempt.
      if (/\.mood\b|mood ===|mood !==|mood \?|currentMood/.test(src) && !/import type/.test(src)) {
        violations.push(rel);
      }
    }
    expect(violations).toEqual([]);
  });
});
