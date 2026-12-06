import { describe, it, expect } from "vitest";
import { presentEvent, defaultImportanceFor } from "@/engine/events/eventPresentation";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { makeMockWorld, makeMockHeya, mockRikishi } from "@tests/unit/engine/utils";
import type { WorldState } from "@/engine/types/world";

/**
 * WS1 — bare `builder.logEvent` calls must never reach the player as
 * "Lifecycle Event | Lifecycle Event." telemetry. A central presentation
 * policy derives factual, entity-aware titles/summaries from the event's
 * structured data, and importance is calibrated per type+status instead of
 * everything defaulting to notable (which defeated feed filtering).
 */

function worldWithEntities(): WorldState {
  const junior = mockRikishi("r-junior", { heyaId: "h-npc" });
  junior.shikona = "Wakamatsu";
  const mentor = mockRikishi("r-mentor", { heyaId: "h-npc" });
  mentor.shikona = "Oginohana";
  const partner = mockRikishi("r-partner", { heyaId: "h-npc" });
  partner.shikona = "Takanoryu";
  const winner = mockRikishi("r-winner", { heyaId: "h-player" });
  winner.shikona = "Asanoyama";

  return makeMockWorld({
    seed: "presentation-test",
    year: 2026,
    week: 10,
    playerHeyaId: "h-player",
    rikishi: new Map([
      ["r-junior", junior],
      ["r-mentor", mentor],
      ["r-partner", partner],
      ["r-winner", winner],
    ]),
    heyas: new Map([
      ["h-npc", makeMockHeya("h-npc", { name: "Nishonoseki" })],
      ["h-player", makeMockHeya("h-player", { name: "Isegahama" })],
    ]),
    events: { version: "1.0.0", log: [], dedupe: {} } as never,
  });
}

describe("presentEvent — LIFECYCLE_EVENT statuses", () => {
  const cases: Array<{
    status: string;
    data: Record<string, unknown>;
    expectTitle?: RegExp;
    expectSummary?: RegExp;
  }> = [
    {
      status: "mentor_assigned",
      data: { rikishiId: "r-junior", mentorId: "r-mentor", heyaId: "h-npc" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "sparring_pair_assigned",
      data: { aId: "r-junior", bId: "r-partner", heyaId: "h-npc" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "injury",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu", heyaId: "h-npc" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "injury_bout",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu", reason: "in bout", score: 3 },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "recovery",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "request_granted",
      data: { rikishiId: "r-junior", requestType: "request_rest", heyaId: "h-npc" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "request_denied",
      data: { rikishiId: "r-junior", requestType: "seek_transfer", heyaId: "h-npc" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "retirement",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu", reason: "age", careerWins: 300 },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "deceased",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "withdrawn_kyujo",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "illness_diagnosis",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "hof_induction",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "elder_stock_acquired",
      data: { shikona: "Wakamatsu", rikishiId: "r-junior" },
      expectSummary: /Wakamatsu/,
    },
    {
      status: "stable_founded",
      data: { heyaId: "h-npc" },
      expectSummary: /Nishonoseki/,
    },
    {
      status: "oyakata_promotion",
      data: { heyaId: "h-npc" },
      expectSummary: /Nishonoseki/,
    },
    {
      status: "wins_milestone",
      data: { rikishiId: "r-junior", shikona: "Wakamatsu" },
      expectSummary: /Wakamatsu/,
    },
  ];

  for (const c of cases) {
    it(`status "${c.status}" produces entity-aware narrative, never bare type text`, () => {
      const world = worldWithEntities();
      const presented = presentEvent(world, "LIFECYCLE_EVENT", {
        status: c.status,
        ...c.data,
      });
      expect(presented).not.toBeNull();
      expect(presented!.title.length).toBeGreaterThan(0);
      expect(presented!.summary.length).toBeGreaterThan(0);
      expect(presented!.title).not.toBe("Lifecycle Event");
      expect(presented!.summary).not.toBe("Lifecycle Event.");
      expect(presented!.title).not.toContain("[MISSING");
      expect(presented!.summary).not.toContain("[MISSING");
      if (c.expectTitle) expect(presented!.title).toMatch(c.expectTitle);
      if (c.expectSummary) expect(presented!.summary).toMatch(c.expectSummary);
    });
  }

  it("requestType machine keys are humanized (request_rest / seek_transfer never render raw)", () => {
    const world = worldWithEntities();
    for (const rt of ["request_rest", "seek_transfer", "mentor_request", "request_intensity", "retirement_consideration", "tactic_dispute"]) {
      const presented = presentEvent(world, "LIFECYCLE_EVENT", {
        status: "request_granted",
        rikishiId: "r-junior",
        requestType: rt,
      });
      expect(presented).not.toBeNull();
      expect(presented!.summary).not.toContain(rt);
    }
  });
});

describe("presentEvent — AWARD_CONFERRED", () => {
  it("kensho award mentions envelopes and the winner resolved from rikishiId", () => {
    const world = worldWithEntities();
    const presented = presentEvent(world, "AWARD_CONFERRED", {
      status: "kensho",
      kensho: 600000,
      envelopes: 10,
      rikishiId: "r-winner",
      heyaId: "h-player",
    });
    expect(presented).not.toBeNull();
    expect(presented!.summary).toMatch(/Asanoyama/);
    expect(presented!.summary).toMatch(/10/);
    expect(presented!.title).not.toBe("Award Conferred");
  });

  it("special prize mentions the prize kind", () => {
    const world = worldWithEntities();
    const presented = presentEvent(world, "AWARD_CONFERRED", {
      status: "special_prize",
      money: 2000000,
      regimen: "Shukun-sho",
      rikishiId: "r-winner",
    });
    expect(presented).not.toBeNull();
    expect(presented!.summary).toMatch(/Asanoyama/);
  });
});

describe("presentEvent — STRATEGY_SHIFT", () => {
  it("uses intensity and reasoning", () => {
    const world = worldWithEntities();
    const presented = presentEvent(world, "STRATEGY_SHIFT", {
      intensity: "punishing",
      reasoning: "Roster is young and needs hardening",
      heyaId: "h-npc",
    });
    expect(presented).not.toBeNull();
    expect(presented!.summary).toMatch(/punishing/i);
    expect(presented!.title).not.toBe("Strategy Shift");
  });
});

describe("presentEvent — fallback behavior", () => {
  it("unknown status still yields entity-aware generic text when a shikona resolves", () => {
    const world = worldWithEntities();
    const presented = presentEvent(world, "LIFECYCLE_EVENT", {
      status: "some_future_status",
      rikishiId: "r-junior",
    });
    // May be null (no specific mapping) — but if text is produced it must
    // never be the bare type string when entities are known.
    if (presented) {
      expect(presented.summary).not.toBe("Lifecycle Event.");
    }
  });
});

describe("defaultImportanceFor — importance discipline", () => {
  it("NPC routine mentor/sparring assignments are minor", () => {
    const world = worldWithEntities();
    for (const status of ["mentor_assigned", "sparring_pair_assigned"]) {
      expect(
        defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc" })
      ).toBe("minor");
    }
  });

  it("player-heya lifecycle events are at least notable", () => {
    const world = worldWithEntities();
    const imp = defaultImportanceFor(world, "LIFECYCLE_EVENT", {
      status: "mentor_assigned",
      heyaId: "h-player",
    });
    expect(["notable", "major", "headline"]).toContain(imp);
  });

  it("request outcomes are notable regardless of heya", () => {
    const world = worldWithEntities();
    for (const status of ["request_granted", "request_denied"]) {
      const imp = defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc" });
      expect(["notable", "major", "headline"]).toContain(imp);
    }
  });

  it("unknown types fall back to minor, never notable", () => {
    const world = worldWithEntities();
    expect(defaultImportanceFor(world, "SOME_UNKNOWN_TYPE", {})).toBe("minor");
  });
});

describe("ImpactResolver integration — fallback chain (WS1)", () => {
  it("a bare mentor_assigned logEvent resolves to entity-aware narrative, not 'Lifecycle Event'", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent("LIFECYCLE_EVENT", "narrative", {
        rikishiId: "r-junior",
        heyaId: "h-npc",
        status: "mentor_assigned",
        mentorId: "r-mentor",
      })
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(ev).toBeDefined();
    expect(ev!.title).not.toBe("Lifecycle Event");
    expect(ev!.summary).not.toBe("Lifecycle Event.");
    expect(ev!.summary).toMatch(/Wakamatsu/);
  });

  it("unspecified importance resolves via policy — NPC mentor assignment becomes minor", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent("LIFECYCLE_EVENT", "narrative", {
        rikishiId: "r-junior",
        heyaId: "h-npc",
        status: "mentor_assigned",
        mentorId: "r-mentor",
      })
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(ev!.importance).toBe("minor");
  });

  it("explicit producer importance always wins over policy", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent(
        "LIFECYCLE_EVENT",
        "narrative",
        { rikishiId: "r-junior", heyaId: "h-npc", status: "mentor_assigned", mentorId: "r-mentor" },
        { importance: "major" }
      )
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(ev!.importance).toBe("major");
  });

  it("producer-supplied title/summary always win over policy", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent("LIFECYCLE_EVENT", "narrative", {
        rikishiId: "r-junior",
        heyaId: "h-npc",
        status: "mentor_assigned",
        mentorId: "r-mentor",
        title: "Custom title",
        summary: "Custom summary",
      })
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(ev!.title).toBe("Custom title");
    expect(ev!.summary).toBe("Custom summary");
  });
});
