import { describe, it, expect } from "vitest";
import { applyMentorshipBonuses } from "@/engine/training/MentorshipService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { toIdMap } from "@/engine/utils/index";
import { assertDefined } from "@tests/helpers/assertions";

type MockRikishiOverrides = Parameters<typeof createRikishiFixture>[1];

function makeWorldWithPair(
  mentorOverrides: MockRikishiOverrides = {},
  apprenticeOverrides: MockRikishiOverrides = {},
  extraRikishi: ReturnType<typeof createRikishiFixture>[] = []
) {
  const mentor = createRikishiFixture("mentor", { rank: "maegashira", heyaId: "h1", ...mentorOverrides });
  const apprentice = createRikishiFixture("apprentice", {
    rank: "makushita",
    heyaId: "h1",
    mentorId: "mentor",
    ...apprenticeOverrides,
  });
  mentor.menteeIds = ["apprentice"];

  const rikishi = toIdMap([mentor, apprentice, ...extraRikishi]);
  const heya = createHeyaFixture("h1", { rikishiIds: Array.from(rikishi.keys()) });
  return createWorldFixture({ rikishi, heyas: new Map([["h1", heya]]) });
}

describe("applyMentorshipBonuses", () => {
  it("increases apprentice technique when the mentor has a higher technique", () => {
    const world = makeWorldWithPair({ stats: { technique: 70 } }, { stats: { technique: 50 } });
    const impact = applyMentorshipBonuses(world);
    const update = impact.entities?.rikishiUpdates?.get("apprentice");
    expect((update?.stats as { technique: number }).technique).toBe(51);
  });

  it("decreases apprentice adaptability for an active mentorship", () => {
    const world = makeWorldWithPair({ stats: { technique: 70 } }, { stats: { technique: 50 } });
    const impact = applyMentorshipBonuses(world);
    const update = impact.entities?.rikishiUpdates?.get("apprentice");
    expect((update?.stats as { adaptability: number }).adaptability).toBe(49);
  });

  it("skips unmentored rikishi", () => {
    const lone = createRikishiFixture("lone", { rank: "makushita", heyaId: "h1" });
    const world = makeWorldWithPair({ stats: { technique: 80 } }, { stats: { technique: 50 } }, [lone]);
    const impact = applyMentorshipBonuses(world);
    expect(impact.entities?.rikishiUpdates?.has("lone")).toBe(false);
  });

  it("skips apprentices whose mentor is injured", () => {
    const world = makeWorldWithPair({ stats: { technique: 70 }, injured: true }, { stats: { technique: 50 } });
    const impact = applyMentorshipBonuses(world);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("skips apprentices whose mentor is retired", () => {
    const world = makeWorldWithPair({ stats: { technique: 70 }, isRetired: true }, { stats: { technique: 50 } });
    const impact = applyMentorshipBonuses(world);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("skips updates when the technique gap is below the threshold", () => {
    const world = makeWorldWithPair({ stats: { technique: 55 } }, { stats: { technique: 50 } });
    const impact = applyMentorshipBonuses(world);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("preserves above-effective-ceiling stats and applies the adaptability penalty", () => {
    // S7-37: growth clamps at getEffectiveCeiling (talent/PA/maturity), not
    // MAX_STAT_CEILING — and a stat already above its effective ceiling is
    // preserved, never clamped down.
    const world = makeWorldWithPair({ stats: { technique: 140 } }, { stats: { technique: 98, adaptability: 50 } });
    const impact = applyMentorshipBonuses(world);
    // Behavioral assertions via resolution: the producer now emits minimal
    // stat leaves only (D6 write-volume residual) — the over-ceiling
    // technique is preserved by NOT being rewritten, so the correct
    // contract is the resolved state, not the presence of a self-writing
    // patch key.
    const updatedWorld = resolveImpacts(world, [impact]);
    const resolved = updatedWorld.rikishi.get("apprentice");
    expect(assertDefined(resolved).stats.technique).toBe(98);
    expect(assertDefined(resolved).stats.adaptability).toBe(49);
  });

  it("handles multiple apprentices of the same mentor", () => {
    const mentor = createRikishiFixture("mentor", { rank: "maegashira", heyaId: "h1", stats: { technique: 70 } });
    const apprentice1 = createRikishiFixture("apprentice1", {
      rank: "makushita",
      heyaId: "h1",
      mentorId: "mentor",
    });
    const apprentice2 = createRikishiFixture("apprentice2", {
      rank: "makushita",
      heyaId: "h1",
      mentorId: "mentor",
    });
    mentor.menteeIds = ["apprentice1", "apprentice2"];

    const rikishi = new Map([
      [mentor.id, mentor],
      [apprentice1.id, apprentice1],
      [apprentice2.id, apprentice2],
    ]);
    const heya = createHeyaFixture("h1", { rikishiIds: Array.from(rikishi.keys()) });
    const world = createWorldFixture({ rikishi, heyas: new Map([["h1", heya]]) });

    const impact = applyMentorshipBonuses(world);
    expect(typeof impact.entities?.rikishiUpdates?.get("apprentice1")).toBe("object");
    expect(typeof impact.entities?.rikishiUpdates?.get("apprentice2")).toBe("object");
  });
});
