import { describe, it, expect } from "vitest";
import { presentEvent } from "@/presenters/eventPresentation";
import { defaultImportanceFor } from "@/engine/events/eventImportance";
import { enrichEventDataForStorage } from "@/engine/events/domains/context";
import { resolveEventText } from "@/presenters/eventText";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";
import { assertDefined } from "@tests/helpers/assertions";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { scanRecentEvents } from "@/engine/events/events";

/**
 * WS1 — bare `builder.logEvent` calls must never reach the player as
 * "Lifecycle Event | Lifecycle Event." telemetry. A central presentation
 * policy derives factual, entity-aware titles/summaries from the event's
 * structured data, and importance is calibrated per type+status instead of
 * everything defaulting to notable (which defeated feed filtering).
 */

function worldWithEntities(): WorldState {
  const junior = createRikishiFixture("r-junior", { heyaId: "h-npc" });
  junior.shikona = "Wakamatsu";
  const mentor = createRikishiFixture("r-mentor", { heyaId: "h-npc" });
  mentor.shikona = "Oginohana";
  const partner = createRikishiFixture("r-partner", { heyaId: "h-npc" });
  partner.shikona = "Takanoryu";
  const winner = createRikishiFixture("r-winner", { heyaId: "h-player" });
  winner.shikona = "Asanoyama";

  return createWorldFixture({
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
      ["h-npc", createHeyaFixture("h-npc", { name: "Nishonoseki" })],
      ["h-player", createHeyaFixture("h-player", { name: "Isegahama" })],
    ]),
    events: { version: "1.0.0", log: [], dedupe: {} },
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
      const presented = presentEvent("LIFECYCLE_EVENT", enrichEventDataForStorage(world, {
        status: c.status,
        ...c.data,
      }));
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
      const presented = presentEvent("LIFECYCLE_EVENT", enrichEventDataForStorage(world, {
        status: "request_granted",
        rikishiId: "r-junior",
        requestType: rt,
      }));
      expect(presented).not.toBeNull();
      expect(presented!.summary).not.toContain(rt);
    }
  });
});

describe("presentEvent — AWARD_CONFERRED", () => {
  it("kensho award mentions envelopes and the winner resolved from rikishiId", () => {
    const world = worldWithEntities();
    const presented = presentEvent("AWARD_CONFERRED", enrichEventDataForStorage(world, {
      status: "kensho",
      kensho: 600000,
      envelopes: 10,
      rikishiId: "r-winner",
      heyaId: "h-player",
    }));
    expect(presented).not.toBeNull();
    expect(presented!.summary).toMatch(/Asanoyama/);
    expect(presented!.summary).toMatch(/10/);
    expect(presented!.title).not.toBe("Award Conferred");
  });

  it("special prize mentions the prize kind", () => {
    const world = worldWithEntities();
    const presented = presentEvent("AWARD_CONFERRED", enrichEventDataForStorage(world, {
      status: "special_prize",
      money: 2000000,
      regimen: "Shukun-sho",
      rikishiId: "r-winner",
    }));
    expect(presented).not.toBeNull();
    expect(presented!.summary).toMatch(/Asanoyama/);
  });
});

describe("presentEvent — STRATEGY_SHIFT", () => {
  it("uses intensity and reasoning", () => {
    const world = worldWithEntities();
    const presented = presentEvent("STRATEGY_SHIFT", enrichEventDataForStorage(world, {
      intensity: "punishing",
      reasoning: "Roster is young and needs hardening",
      heyaId: "h-npc",
    }));
    expect(presented).not.toBeNull();
    expect(presented!.summary).toMatch(/punishing/i);
    expect(presented!.title).not.toBe("Strategy Shift");
  });
});

describe("presentEvent — unknown lifecycle status fallback", () => {
  it("unknown status with a resolvable rikishi yields entity-aware text — never null, never bare", () => {
    const world = worldWithEntities();
    const presented = presentEvent("LIFECYCLE_EVENT", enrichEventDataForStorage(world, {
      status: "some_future_status",
      rikishiId: "r-junior",
    }));
    expect(presented).not.toBeNull();
    expect(presented!.title).not.toBe("Lifecycle Event");
    expect(presented!.summary).not.toBe("Lifecycle Event.");
    expect(presented!.title + " " + presented!.summary).toContain("Wakamatsu");
    // The machine key is humanized, never rendered raw.
    expect(presented!.title + " " + presented!.summary).toContain("some future status");
    expect(presented!.title + " " + presented!.summary).not.toContain("some_future_status");
  });

  it("unknown status with heya-only context uses the heya name rather than fabricating a rikishi", () => {
    const world = worldWithEntities();
    const presented = presentEvent("LIFECYCLE_EVENT", enrichEventDataForStorage(world, {
      status: "some_future_status",
      heyaId: "h-npc",
    }));
    expect(presented).not.toBeNull();
    expect(presented!.title + " " + presented!.summary).toContain("Nishonoseki");
    expect(presented!.title + " " + presented!.summary).not.toContain("Wakamatsu");
  });

  it("unknown status with no resolvable entities returns null — the central fallback stays deterministic", () => {
    const world = worldWithEntities();
    const presented = presentEvent("LIFECYCLE_EVENT", enrichEventDataForStorage(world, {
      status: "some_future_status",
    }));
    expect(presented).toBeNull();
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

describe("defaultImportanceFor — severity-aware acute injury importance", () => {
  const ACUTE = ["injury", "injury_bout", "injury_aggravated"] as const;

  it("serious acute injuries are major for player and NPC heyas alike", () => {
    const world = worldWithEntities();
    for (const status of ACUTE) {
      for (const heyaId of ["h-player", "h-npc"]) {
        expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId, severity: "serious" })).toBe(
          "major"
        );
      }
    }
  });

  it("critical severity (generic vocabulary) is major for everyone", () => {
    const world = worldWithEntities();
    for (const status of ACUTE) {
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc", severity: "critical" })).toBe(
        "major"
      );
    }
  });

  it("moderate acute injuries are notable for player and NPC heyas alike", () => {
    const world = worldWithEntities();
    for (const status of ACUTE) {
      for (const heyaId of ["h-player", "h-npc"]) {
        expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId, severity: "moderate" })).toBe(
          "notable"
        );
      }
    }
  });

  it("minor acute injuries stay ownership-scoped — player notable, NPC minor", () => {
    const world = worldWithEntities();
    for (const status of ACUTE) {
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-player", severity: "minor" })).toBe(
        "notable"
      );
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc", severity: "minor" })).toBe(
        "minor"
      );
    }
  });

  it("none/missing/unknown severity falls back to ownership-scoped behavior — never inflated", () => {
    const world = worldWithEntities();
    for (const status of ACUTE) {
      // "none" — injury-domain vocabulary for no acute injury — must not
      // inflate importance, and neither must a missing or unrecognized value.
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-player", severity: "none" })).toBe(
        "notable"
      );
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc", severity: "none" })).toBe(
        "minor"
      );
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-player" })).toBe("notable");
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc" })).toBe("minor");
      const unrecognized = malformedInput<"minor">("catastrophic", "future severity vocabulary the policy does not know");
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc", severity: unrecognized })).toBe(
        "minor"
      );
    }
  });

  it("non-acute routine statuses ignore severity — recovery stays ownership-scoped", () => {
    const world = worldWithEntities();
    for (const status of ["recovery", "treated", "withdrawn_kyujo", "illness_recovery"]) {
      expect(defaultImportanceFor(world, "LIFECYCLE_EVENT", { status, heyaId: "h-npc", severity: "serious" })).toBe(
        "minor"
      );
    }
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
    // Post-relocation the player-facing text is render-resolved — the contract
    // this test pins is unchanged: never bare type text, always entity-aware.
    const text = resolveEventText(assertDefined(ev));
    expect(text.title).not.toBe("Lifecycle Event");
    expect(text.summary).not.toBe("Lifecycle Event.");
    expect(text.summary).toMatch(/Wakamatsu/);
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

  it("unmapped type with a resolvable rikishiId envelope resolves the entity in the generic summary", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent("RECORD_BROKEN", "narrative", {}, { rikishiId: "r-junior", heyaId: "h-npc" })
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "RECORD_BROKEN");
    // The central generic fallback must resolve entities from envelope ids —
    // never a bare type-only sentence when the world can speak. Render-side
    // resolution reads the apply-time-enriched snapshot names.
    const text = resolveEventText(assertDefined(ev));
    expect(text.summary).toContain("Wakamatsu");
    expect(text.summary).not.toBe("Record Broken.");
  });

  it("severity in event data drives resolved importance — serious NPC injury_bout becomes major", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent(
        "LIFECYCLE_EVENT",
        "injury",
        { rikishiId: "r-junior", heyaId: "h-npc", status: "injury_bout", severity: "serious", score: 6 },
        { rikishiId: "r-junior", heyaId: "h-npc" }
      )
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(assertDefined(ev).importance).toBe("major");
  });

  it("moderate NPC acute injury becomes notable — visible at minImportance notable; minor NPC stays minor", () => {
    const world = worldWithEntities();
    const builder = createImpactBuilder("test");
    builder.logEvent(
      "LIFECYCLE_EVENT",
      "injury",
      { rikishiId: "r-junior", heyaId: "h-npc", status: "injury_bout", severity: "moderate", score: 3 },
      { rikishiId: "r-junior", heyaId: "h-npc" }
    );
    builder.logEvent(
      "LIFECYCLE_EVENT",
      "injury",
      { rikishiId: "r-mentor", heyaId: "h-npc", status: "injury", severity: "minor", score: 1 },
      { rikishiId: "r-mentor", heyaId: "h-npc" }
    );
    const next = resolveImpacts(world, [builder.build()]);

    const events = next.narrative.events.log.filter((e) => e.type === "LIFECYCLE_EVENT");
    expect(events).toHaveLength(2);
    const moderate = assertDefined(events.find((e) => e.rikishiId === "r-junior"));
    const minor = assertDefined(events.find((e) => e.rikishiId === "r-mentor"));
    expect(moderate.importance).toBe("notable");
    expect(minor.importance).toBe("minor");

    // Feed-level consequence: the moderate NPC injury is visible at the
    // notable threshold; the minor one is filtered out.
    const visible = scanRecentEvents(next.narrative.events.log, { minImportance: "notable" });
    expect(visible.some((e) => e.rikishiId === "r-junior")).toBe(true);
    expect(visible.some((e) => e.rikishiId === "r-mentor")).toBe(false);
  });

  it("explicit producer importance still beats severity-scaled policy", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent(
        "LIFECYCLE_EVENT",
        "injury",
        { rikishiId: "r-junior", heyaId: "h-npc", status: "injury_bout", severity: "serious", score: 6 },
        { rikishiId: "r-junior", heyaId: "h-npc", importance: "minor" }
      )
      .build();
    const next = resolveImpacts(world, [impact]);

    const ev = next.narrative.events.log.find((e) => e.type === "LIFECYCLE_EVENT");
    expect(assertDefined(ev).importance).toBe("minor");
  });
});

// ── Residual-type coverage (probe-event-presentation offenders) ─────────────
// Every type below was measured rendering bare-type fallback titles in the
// live event stream (58.4% of a 42-day probe). Structured data exists for all
// of them — the policy must derive factual one-liners instead of falling
// through to the humanized type name.

describe("presentEvent — BOUT_RESOLVED", () => {
  it("title carries winner and loser, summary carries the kimarite fact", () => {
    const world = worldWithEntities();
    const p = presentEvent("BOUT_RESOLVED", enrichEventDataForStorage(world, {
      winner: "Asanoyama",
      loser: "Wakamatsu",
      kimarite: "yorikiri",
      day: 3,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Asanoyama/);
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.summary).toMatch(/yorikiri/);
  });

  it("kinboshi is surfaced in the title — it is the bout's headline fact", () => {
    const world = worldWithEntities();
    const p = presentEvent("BOUT_RESOLVED", enrichEventDataForStorage(world, {
      winner: "Wakamatsu",
      loser: "Asanoyama",
      kimarite: "hatakikomi",
      isKinboshi: true,
      upset: true,
    }));
    expect(p!.title).toMatch(/kinboshi/i);
  });

  it("draws present factually, without a winner", () => {
    const world = worldWithEntities();
    const p = presentEvent("BOUT_RESOLVED", enrichEventDataForStorage(world, {
      east: "Asanoyama",
      west: "Wakamatsu",
      isDraw: true,
      drawType: "matta",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/draw|matta/i);
  });
});

describe("presentEvent — GOVERNANCE_RULING", () => {
  it("uses the ruling reason text when present", () => {
    const world = worldWithEntities();
    const p = presentEvent("GOVERNANCE_RULING", enrichEventDataForStorage(world, {
      status: "minor",
      reason: "Forbidden technique (hansoku) disqualification",
      heyaId: "h-npc",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/hansoku|forbidden technique/i);
  });

  it("resolves the rikishi for incident-shaped rulings", () => {
    const world = worldWithEntities();
    const p = presentEvent("GOVERNANCE_RULING", enrichEventDataForStorage(world, {
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      incident: "oversleeping",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Wakamatsu/);
    expect(p!.summary).toMatch(/oversleeping/i);
  });
});

describe("presentEvent — MEDIA_RESPONSE", () => {
  it("meta_shift uses the incident headline and rikishi", () => {
    const world = worldWithEntities();
    const p = presentEvent("MEDIA_RESPONSE", enrichEventDataForStorage(world, {
      status: "meta_shift",
      incident: "A Tactical Masterclass: Asanoyama Dismantles Wakamatsu",
      shikona: "Asanoyama",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Tactical Masterclass|Asanoyama/);
  });

  it("generic response shape presents the response posture", () => {
    const world = worldWithEntities();
    const p = presentEvent("MEDIA_RESPONSE", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      response: "deflect",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Nishonoseki|deflect/i);
  });
});

describe("presentEvent — BASHO_STATUS", () => {
  it("day_advanced carries the day number", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, { status: "day_advanced", day: 2 }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/2/);
  });

  it("callup names the rikishi and division", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "callup",
      shikona: "Wakamatsu",
      division: "juryo",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Wakamatsu/);
    expect(p!.summary).toMatch(/juryo/i);
  });

  it("banzuke_movement — cross-division promotion names the rikishi and the new division", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "banzuke_movement",
      rikishiId: "r-junior",
      from: "makushita:Ms5E",
      to: "juryo:J10W",
      kind: "promotion",
      isSekitoriPromotion: true,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/promot/i);
    expect(p!.title).toMatch(/juryo/i);
  });

  it("banzuke_movement — same-division promotion names the rikishi and direction", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "banzuke_movement",
      rikishiId: "r-junior",
      from: "makuuchi:M10E",
      to: "makuuchi:M3E",
      kind: "promotion",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/promot/i);
    expect(p!.title).not.toMatch(/demot/i);
  });

  it("banzuke_movement — demotion is direction-honest", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "banzuke_movement",
      rikishiId: "r-junior",
      from: "makuuchi:M3E",
      to: "makuuchi:M10W",
      kind: "demotion",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/demot/i);
    expect(p!.title).not.toMatch(/promot/i);
  });

  it("kyujo_return names the rikishi and carries the absence length", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "kyujo_return",
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      bashosMissed: 2,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/return|kyujo/i);
    expect(p!.summary).toMatch(/2/);
  });

  it("kyujo_return prefers the producer narrative as summary when present", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "kyujo_return",
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      bashosMissed: 1,
      narrative: "Wakamatsu returns to the dohyo, injury finally healed.",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toBe("Wakamatsu returns to the dohyo, injury finally healed.");
  });

  it("kachi_nokori carries the rikishi and the record facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "kachi_nokori",
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      kachiNokori: 5,
      wins: 10,
      losses: 5,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.summary).toMatch(/10-5/);
    expect(p!.summary).toMatch(/kachi.?nokori|surplus/i);
  });
});

describe("presentEvent — DEGEIKO_COMPLETED", () => {
  it("names both stables and the delegation size", () => {
    const world = worldWithEntities();
    const p = presentEvent("DEGEIKO_COMPLETED", enrichEventDataForStorage(world, {
      heya: "Nishonoseki",
      heyaId: "h-npc",
      targetHeya: "Isegahama",
      targetHeyaId: "h-player",
      rikishiIds: ["r-junior", "r-mentor"],
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/Isegahama/);
    expect(p!.summary).toMatch(/2/);
  });
});

describe("presentEvent — POLITICAL_FAVOR_REDEEMED", () => {
  it("names the stable and carries the favor facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("POLITICAL_FAVOR_REDEEMED", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      favorId: "matchmaking_avoid",
      cost: 15,
      incident: "Spent faction favor: Matchmaking Influence",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/Matchmaking Influence/);
  });
});

describe("presentEvent — NPC_MANAGER_DECISION strategy shape", () => {
  it("the strategy/ambition declaration shape resolves to heya-aware text", () => {
    const world = worldWithEntities();
    const p = presentEvent("NPC_MANAGER_DECISION", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      strategy: "rebuild",
      ambition: 0.7,
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
    expect(p!.title + " " + p!.summary).toMatch(/rebuild/i);
  });
});

describe("presentEvent — BASHO_STATUS tail (D17 measured offenders)", () => {
  it("gomenfuda_posted resolves the rikishi entity, never the bare type", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "gomenfuda_posted",
      rikishiId: "r-junior",
      heyaId: "h-npc",
      reason: "injury",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/gomenfuda/i);
  });

  it("jsa_sanction_warning resolves the heya entity when no rikishi is threaded", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "jsa_sanction_warning",
      heyaId: "h-npc",
      withdrawalCount: 3,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Nishonoseki/);
    expect(p!.title).toMatch(/sanction/i);
  });

  it("sekitori_presser names the promotee", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "sekitori_presser",
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      incident: "Sekitori Promotion Press Conference",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).not.toBe("Basho Status");
  });

  it("ozeki_promotion is entity-aware", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "ozeki_promotion",
      rikishiId: "r-junior",
      wins: 12,
      losses: 3,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/ozeki/i);
  });

  it("an unknown future status with a resolvable entity still never renders bare", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "some_future_status",
      rikishiId: "r-junior",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/some future status/i);
  });

  it("an unknown status with no resolvable entity returns null (no fabrication)", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, { status: "some_future_status" }));
    expect(p).toBeNull();
  });
});

describe("presentEvent — TRAINING_UPDATE", () => {
  it("the milestone shape names the rikishi and the power facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("TRAINING_UPDATE", enrichEventDataForStorage(world, {
      status: "technique",
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      intensity: "intensive",
      score: 65,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).not.toBe("Training Update");
    expect(p!.summary).toMatch(/65/);
  });

  it("the cultural-friction debuff shape is entity-aware", () => {
    const world = worldWithEntities();
    const p = presentEvent("TRAINING_UPDATE", enrichEventDataForStorage(world, {
      status: "debuff",
      rikishiId: "r-junior",
      shikona: "Wakamatsu",
      incident: "cultural_friction",
      score: -5,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title + " " + p!.summary).toMatch(/cultural friction/i);
  });
});

describe("presentEvent — KESHO_CREATED", () => {
  it("resolves the rikishi for the first-kesho title", () => {
    const world = worldWithEntities();
    const p = presentEvent("KESHO_CREATED", enrichEventDataForStorage(world, {
      rikishiId: "r-junior",
      heyaId: "h-npc",
      tier: "juryo",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title).toMatch(/kesho/i);
  });
});

describe("presentEvent — SPARRING_RIVALRY_SEEDED", () => {
  it("names both partners", () => {
    const world = worldWithEntities();
    const p = presentEvent("SPARRING_RIVALRY_SEEDED", enrichEventDataForStorage(world, {
      shikona: "Wakamatsu",
      rival: "Takanoryu",
      tone: "fierce",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Wakamatsu/);
    expect(p!.title + " " + p!.summary).toMatch(/Takanoryu/);
  });
});

describe("presentEvent — RECORD_BROKEN", () => {
  it("the annual-wins shape names the record holder and the facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("RECORD_BROKEN", enrichEventDataForStorage(world, {
      status: "annual_wins_record",
      incident: "Annual Wins Record",
      shikona: "Asanoyama",
      rikishiId: "r-winner",
      wins: 82,
      previousHolder: "Oginohana",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Asanoyama/);
    expect(p!.title + " " + p!.summary).toMatch(/82/);
  });

  it("the generic all-time shape falls back to the incident text", () => {
    const world = worldWithEntities();
    const p = presentEvent("RECORD_BROKEN", enrichEventDataForStorage(world, {
      rikishiName: "Wakamatsu",
      incident: "A new entry has been added to the All-Time Record books for Wakamatsu.",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Record Broken");
    expect(p!.summary).toMatch(/All-Time Record/);
  });
});

describe("presentEvent — GLOBAL_CUP_START", () => {
  it("carries the cup facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("GLOBAL_CUP_START", enrichEventDataForStorage(world, {
      incident: "The Worlds Exhibition 2026 has begun! 8 elite wrestlers enter the dohyo.",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Global Cup Start");
    expect(p!.summary).toMatch(/Worlds Exhibition/);
  });
});

describe("presentEvent — WORLD_META_EVOLUTION", () => {
  it("names the era and carries the narrative", () => {
    const world = worldWithEntities();
    const p = presentEvent("WORLD_META_EVOLUTION", enrichEventDataForStorage(world, {
      status: "explosive",
      incident: "The 'Tsuppari Rush'. A high-impact meta where pushing overwhelms technical defenses.",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("World Meta Evolution");
    expect(p!.summary).toMatch(/Tsuppari Rush/);
  });
});

describe("presentEvent — FINANCIAL_ALERT incident-only shape", () => {
  it("the insolvency shape (no reason key) still presents", () => {
    const world = worldWithEntities();
    const p = presentEvent("FINANCIAL_ALERT", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      heyaname: "Nishonoseki",
      incident: "insolvency",
      money: -500000,
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/insolvency/i);
  });
});

describe("presentEvent — OYAKATA_MOOD_SHIFT", () => {
  it("renders the mood fact without fabrication", () => {
    const world = worldWithEntities();
    const p = presentEvent("OYAKATA_MOOD_SHIFT", enrichEventDataForStorage(world, { newMood: "furious" }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/furious/i);
  });
});

describe("presentEvent — RECRUIT_DISCOVERED window shapes", () => {
  it("window_opened is heya-aware", () => {
    const world = worldWithEntities();
    const p = presentEvent("RECRUIT_DISCOVERED", enrichEventDataForStorage(world, {
      status: "window_opened",
      heyaId: "h-player",
      incident: "mid_interim",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Recruit Discovered");
    expect(p!.title + " " + p!.summary).toMatch(/window/i);
  });
});

describe("presentEvent — residual tail shapes (3-basho measurement)", () => {
  it("CRISIS_RESPONSE resolves the heya and the crisis", () => {
    const world = worldWithEntities();
    const p = presentEvent("CRISIS_RESPONSE", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      crisisId: "dojo_duel",
      choiceId: "accept",
      reputationChange: -2,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Nishonoseki/);
    expect(p!.title + " " + p!.summary).toMatch(/crisis|dojo duel/i);
  });

  it("FACILITY_DEGRADED names the stable and the cause", () => {
    const world = worldWithEntities();
    const p = presentEvent("FACILITY_DEGRADED", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      heyaname: "Nishonoseki",
      reason: "insufficient_funds_for_maintenance",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Nishonoseki/);
    expect(p!.title + " " + p!.summary).toMatch(/maintenance|funds/i);
  });

  it("PRE_BASHO_JOURNALISM carries the headline facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("PRE_BASHO_JOURNALISM", enrichEventDataForStorage(world, {
      headlines: ["Wakamatsu favored for the yusho", "Injury report: two sekitori doubtful"],
      year: 2026,
      week: 12,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Pre Basho Journalism");
    expect(p!.summary).toMatch(/Wakamatsu favored/);
  });

  it("GLOBAL_CUP_FINALE names the champion", () => {
    const world = worldWithEntities();
    const p = presentEvent("GLOBAL_CUP_FINALE", enrichEventDataForStorage(world, {
      winnerId: "r-winner",
      winnerName: "Asanoyama",
      incident: "The Worlds Exhibition has concluded. Asanoyama has been crowned the Global Champion of 2026.",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).toMatch(/Asanoyama/);
    expect(p!.title).not.toBe("Global Cup Finale");
  });

  it("DEGEIKO_COMPLETED degrades to delegation facts when neither stable resolves", () => {
    const world = worldWithEntities();
    const p = presentEvent("DEGEIKO_COMPLETED", enrichEventDataForStorage(world, {
      heyaId: "h-dissolved",
      targetHeyaId: "h-also-dissolved",
      rikishiIds: ["r-junior", "r-mentor", "r-partner"],
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Degeiko Completed");
    expect(p!.summary).toMatch(/3/);
  });

  it("DEGEIKO_SCHEDULED degrades to delegation facts when neither stable resolves", () => {
    const world = worldWithEntities();
    const p = presentEvent("DEGEIKO_SCHEDULED", enrichEventDataForStorage(world, {
      heyaId: "h-dissolved",
      targetHeyaId: "h-also-dissolved",
      rikishiIds: ["r-junior"],
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Degeiko Scheduled");
    expect(p!.summary).toMatch(/1/);
  });

  it("FINANCIAL_ALERT decision-only shape (weight-journey funding awareness) presents factually", () => {
    const world = worldWithEntities();
    const p = presentEvent("FINANCIAL_ALERT", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      decision: "weight_journey_funding_awareness",
      rikishiId: "r-junior",
      funds: 1200000,
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Financial Alert");
    expect(p!.title + " " + p!.summary).toMatch(/weight journey/i);
  });

  it("BASHO_STATUS entity-less status with self-contained incident still never renders bare", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "phase_transition",
      incident: "The Tatsunami faction participated in the bi-annual JSA board elections.",
    }));
    expect(p).not.toBeNull();
    expect(p!.title).not.toBe("Basho Status");
    expect(p!.summary).toMatch(/Tatsunami/);
  });

  it("BASHO_STATUS entity-less status without incident still returns null (no fabrication)", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, { status: "phase_transition" }));
    expect(p).toBeNull();
  });
});

describe("presentEvent — MEDICAL_REPORT", () => {
  it("carries severity and posture with the rikishi resolved", () => {
    const world = worldWithEntities();
    const p = presentEvent("MEDICAL_REPORT", enrichEventDataForStorage(world, {
      rikishiId: "r-junior",
      heyaId: "h-npc",
      severity: "moderate",
      posture: "conservative",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Wakamatsu/);
    expect(p!.summary).toMatch(/moderate/i);
  });
});

describe("presentEvent — WELFARE_COMPLIANCE", () => {
  it("names the heya, status, and reason", () => {
    const world = worldWithEntities();
    const p = presentEvent("WELFARE_COMPLIANCE", enrichEventDataForStorage(world, {
      heyaname: "Nishonoseki",
      status: "watch",
      reason: "serious_injuries+2|misfortune",
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/watch/i);
  });
});

describe("presentEvent — NPC_MANAGER_DECISION", () => {
  it("uses the decision text and resolves the heya", () => {
    const world = worldWithEntities();
    const p = presentEvent("NPC_MANAGER_DECISION", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      decision: "Issued a public statement",
      category: "media",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/public statement/i);
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
  });
});

describe("presentEvent — DEGEIKO_SCHEDULED", () => {
  it("names both stables and the delegation size", () => {
    const world = worldWithEntities();
    const p = presentEvent("DEGEIKO_SCHEDULED", enrichEventDataForStorage(world, {
      heya: "Nishonoseki",
      heyaId: "h-npc",
      targetHeya: "Isegahama",
      targetHeyaId: "h-player",
      rikishiIds: ["r-junior", "r-mentor", "r-partner"],
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/Isegahama/);
    expect(p!.summary).toMatch(/3/);
  });
});

describe("presentEvent — SANSHO_CONDITIONAL", () => {
  it("names the prize and rikishi", () => {
    const world = worldWithEntities();
    const p = presentEvent("SANSHO_CONDITIONAL", enrichEventDataForStorage(world, {
      status: "sansho_conditional",
      prize: "Shukun-sho",
      shikona: "Asanoyama",
      condition: "secured",
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/Shukun-sho/);
    expect(p!.title + " " + p!.summary).toMatch(/Asanoyama/);
  });
});

describe("presentEvent — RETIREMENT_ANNOUNCED", () => {
  it("carries the career facts — rank, wins, age", () => {
    const world = worldWithEntities();
    const p = presentEvent("RETIREMENT_ANNOUNCED", enrichEventDataForStorage(world, {
      rikishiId: "r-winner",
      rankAtRetirement: "yokozuna",
      careerWins: 409,
      age: 34,
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Asanoyama/);
    expect(p!.summary).toMatch(/409/);
    expect(p!.summary).toMatch(/yokozuna/i);
  });
});

describe("presentEvent — MANAGEMENT_DECISION", () => {
  it("presents the training direction factually", () => {
    const world = worldWithEntities();
    const p = presentEvent("MANAGEMENT_DECISION", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      intensity: "balanced",
      focus: "technique",
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/balanced|technique/i);
  });
});

describe("presentEvent — FACILITY_UPGRADED without producer text", () => {
  it("falls back to the incident or upgrade facts, never the bare type", () => {
    const world = worldWithEntities();
    const p = presentEvent("FACILITY_UPGRADED", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      facility: "training",
      level: 3,
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/training|3/);
  });
});

describe("presentEvent — RIVALRY_HEAT_SPIKE", () => {
  it("names both rikishi", () => {
    const world = worldWithEntities();
    const p = presentEvent("RIVALRY_HEAT_SPIKE", enrichEventDataForStorage(world, {
      winner: "Asanoyama",
      loser: "Wakamatsu",
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Asanoyama/);
    expect(p!.title + " " + p!.summary).toMatch(/Wakamatsu/);
  });
});

describe("integration — residual types never render bare through the resolver", () => {
  it("BOUT_RESOLVED title is not the humanized type name", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent("BOUT_RESOLVED", "match", {
        winner: "Asanoyama",
        loser: "Wakamatsu",
        kimarite: "uwatenage",
      })
      .build();
    const next = resolveImpacts(world, [impact]);
    const ev = next.narrative.events.log.find((e) => e.type === "BOUT_RESOLVED");
    const text = resolveEventText(assertDefined(ev));
    expect(text.title).not.toBe("Bout Resolved");
    expect(text.title).toMatch(/Asanoyama/);
  });

  it("DEGEIKO_SCHEDULED title is not the humanized type name", () => {
    const world = worldWithEntities();
    const impact = createImpactBuilder("test")
      .logEvent("DEGEIKO_SCHEDULED", "training", {
        heya: "Nishonoseki",
        heyaId: "h-npc",
        targetHeya: "Isegahama",
        targetHeyaId: "h-player",
        rikishiIds: ["r-junior"],
      })
      .build();
    const next = resolveImpacts(world, [impact]);
    const ev = next.narrative.events.log.find((e) => e.type === "DEGEIKO_SCHEDULED");
    expect(resolveEventText(ev!).title).not.toBe("Degeiko Scheduled");
  });
});

describe("presentEvent — residual producer shapes (second pass)", () => {
  it("NPC_MANAGER_DECISION action shape uses the action and reasoning facts", () => {
    const world = worldWithEntities();
    const p = presentEvent("NPC_MANAGER_DECISION", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      archetype: "gambler",
      action: "sponsor_recruited",
      sponsor: "House of Endo",
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/sponsor recruited|House of Endo/i);
  });

  it("FACILITY_UPGRADED axis shape carries the axis movement", () => {
    const world = worldWithEntities();
    const p = presentEvent("FACILITY_UPGRADED", enrichEventDataForStorage(world, {
      heyaname: "Nishonoseki",
      axis: "training",
      from: 44,
      to: 49,
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/training/);
    expect(p!.summary).toMatch(/44/);
    expect(p!.summary).toMatch(/49/);
  });

  it("FINANCIAL_ALERT uses the producer reason text", () => {
    const world = worldWithEntities();
    const p = presentEvent("FINANCIAL_ALERT", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      status: "critical",
      reason: "Association bridge grant covers the operating deficit.",
      money: 2000000,
    }));
    expect(p).not.toBeNull();
    expect(p!.summary).toMatch(/bridge grant/i);
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
  });

  it("PHASE_TRANSITION names the transition and basho", () => {
    const world = worldWithEntities();
    const p = presentEvent("PHASE_TRANSITION", enrichEventDataForStorage(world, {
      from: "pre_basho",
      to: "active_basho",
      basho: "hatsu",
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/hatsu/i);
  });

  it("BASHO_STATUS nakabi_checkpoint names the leader", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "nakabi_checkpoint",
      leaderShikona: "Asanoyama",
      leaderWins: 7,
      leaderLosses: 0,
      undefeatedCount: 36,
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Asanoyama/);
    expect(p!.summary).toMatch(/7-0/);
  });

  it("BASHO_STATUS meta_shift does not fall through bare", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "meta_shift",
      incident: "monthly_boundary",
    }));
    expect(p).not.toBeNull();
  });
});

describe("presentEvent — third-pass residual shapes", () => {
  it("BASHO_STATUS exhibition_tour names the tour and scale", () => {
    const world = worldWithEntities();
    const p = presentEvent("BASHO_STATUS", enrichEventDataForStorage(world, {
      status: "exhibition_tour",
      month: 2,
      participantCount: 70,
      tourDays: 12,
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/tour/i);
    expect(p!.summary).toMatch(/70/);
  });

  it("NPC_MANAGER_DECISION recruitment-bid shape names candidate and stable", () => {
    const world = worldWithEntities();
    const p = presentEvent("NPC_MANAGER_DECISION", enrichEventDataForStorage(world, {
      heyaId: "h-npc",
      candidateName: "Kazeryu",
      bidAmount: 6500000,
      strategy: "recruitment_bidding",
    }));
    expect(p).not.toBeNull();
    expect(p!.title + " " + p!.summary).toMatch(/Nishonoseki/);
    expect(p!.summary).toMatch(/Kazeryu/);
  });
});

// ── Regression guard ────────────────────────────────────────────────────────
// Probe-measured offender surface (58.4% bare titles before the closeout):
// every type/status below rendered a bare humanized-type title in the live
// stream. If coverage regresses — a refactor dropping a case, a renamed
// status — this guard fails before the feed does. When adding a new status
// or event type, extend the fixture table with its minimal structured data.
const humanize = (t: string): string =>
  t
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

const OFFENDER_FIXTURES: ReadonlyArray<[string, NarrativeContext]> = [
  ["BOUT_RESOLVED", { winner: "Asanoyama", loser: "Kotonowaka", kimarite: "yorikiri" }],
  ["GOVERNANCE_RULING", { heyaId: "h-npc", incident: "welfare breach", reason: "repeated violations" }],
  ["MANAGEMENT_DECISION", { heyaId: "h-npc", archetype: "traditionalist", focus: "training" }],
  ["NPC_MANAGER_DECISION", { heyaId: "h-npc", decision: "expanded recruiting" }],
  ["NPC_MANAGER_DECISION", { heyaId: "h-npc", action: "sponsor_recruited", sponsor: "House of Endo" }],
  ["NPC_MANAGER_DECISION", { heyaId: "h-npc", candidateName: "Kazeryu", bidAmount: 100 }],
  ["MEDIA_RESPONSE", { status: "meta_shift", incident: "yusho race tightens", shikona: "Asanoyama" }],
  ["DEGEIKO_SCHEDULED", { heya: "Nishonoseki", targetHeya: "Takasago", rikishiIds: ["a", "b"] }],
  ["BASHO_STATUS", { status: "day_advanced", day: 3 }],
  ["BASHO_STATUS", { status: "nakabi_checkpoint", leaderShikona: "Asanoyama", leaderWins: 7, leaderLosses: 0 }],
  ["BASHO_STATUS", { status: "meta_shift", incident: "monthly_boundary" }],
  ["BASHO_STATUS", { status: "exhibition_tour", participantCount: 70, tourDays: 12 }],
  ["FACILITY_UPGRADED", { heyaname: "Nishonoseki", axis: "training", from: 44, to: 49 }],
  ["FINANCIAL_ALERT", { heyaId: "h-npc", status: "critical", reason: "bridge grant" }],
  ["PHASE_TRANSITION", { from: "pre_basho", to: "active_basho", basho: "hatsu" }],
  ["LIFECYCLE_EVENT", { status: "retirement", rikishiId: "r-east" }],
  ["LIFECYCLE_EVENT", { status: "mentor_assigned", rikishiId: "r-east" }],
  ["AWARD_CONFERRED", { status: "kensho", shikona: "Asanoyama", envelopes: 12 }],
  ["STRATEGY_SHIFT", { heyaId: "h-npc" }],
  ["MEDICAL_REPORT", { status: "injury", rikishiId: "r-east", injuryType: "ankle sprain" }],
  ["WELFARE_COMPLIANCE", { heyaName: "Nishonoseki", status: "warning", reason: "welfare risk" }],
  ["SANSHO_CONDITIONAL", { prize: "shukunsho", shikona: "Asanoyama" }],
  ["RETIREMENT_ANNOUNCED", { rikishiId: "r-east" }],
  ["RIVALRY_HEAT_SPIKE", { winner: "Asanoyama", loser: "Kotonowaka" }],
];

describe("bare-title regression guard", () => {
  it.each(OFFENDER_FIXTURES.map(([type, data]) => ({ type, data })))(
    "$type never falls back to the bare humanized-type title",
    ({ type, data }) => {
      const world = worldWithEntities();
      const p = presentEvent(type, enrichEventDataForStorage(world, data as NarrativeContext));
      expect(p, `${type} returned null presentation`).not.toBeNull();
      expect(p!.title).not.toBe(humanize(type));
    },
  );
});
