/**
 * rivalStablesProjections.test.ts — WS7 rival-stable intel fields.
 *
 * The rival stables page must surface banded, honest intelligence:
 *   - tenure summary (public record — always shown)
 *   - faction posture (public once the ichimon elects one)
 *   - last surfaced plan id (from the public plan-shift feed)
 *   - archetype label + qualitative mood — ONLY when the player has scouting
 *     coverage of that stable's roster
 *   - NEVER raw trait numbers
 */
import { describe, it, expect } from "vitest";
import { projectRivalStables } from "@/presenters/projections/rivalStablesProjections";
import type { NPCDecisionDTO } from "@/presenters/projections/npcAgentProjections";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function worldWithRival(opts: {
  scouted?: boolean;
  mood?: import("@/engine/types/oyakata").OyakataMood;
  tenure?: { bashoServed: number; championships: number };
  yearsInCharge?: number;
  ichimon?: import("@/engine/types/economy").IchimonName;
  factionPosture?: import("@/engine/types/economy").FactionPosture["posture"];
}): { world: WorldState; rival: ReturnType<typeof projectRivalStables>["rivals"][number] } {
  const oya = createOyakataFixture("o-rival", {
    heyaId: "h-rival",
    archetype: "gambler",
    mood: opts.mood ?? "determined",
    yearsInCharge: opts.yearsInCharge ?? 5,
    tenure: opts.tenure
      ? {
          startedYear: 1,
          bashoServed: opts.tenure.bashoServed,
          championships: opts.tenure.championships,
          sekitoriProduced: 0,
          sanyakuProduced: 0,
          ozekiProduced: 0,
          yokozunaProduced: 0,
          insolvencyEvents: 0,
          majorScandals: 0,
          forcedMergers: 0,
        }
      : undefined,
  });
  const rivalHeya = createHeyaFixture("h-rival", {
    oyakataId: "o-rival",
    ichimon: opts.ichimon,
  });
  const playerHeya = createHeyaFixture("h-player");
  const world = createWorldFixture({
    heyas: new Map([
      ["h-rival", rivalHeya],
      ["h-player", playerHeya],
    ]),
    oyakata: new Map([["o-rival", oya]]),
    playerHeyaId: "h-player",
  });
  if (opts.scouted) {
    world.recruitment.playerKnowledge = {
      scouting: {
        "r-foreign-1": {
          rikishiId: "r-foreign-1",
          publicInfo: { id: "r-foreign-1", shikona: "S", heyaId: "h-rival", rank: "maegashira", height: 180, weight: 140 },
          isOwned: false,
          timesObserved: 3,
          lastObservedWeek: 1,
          scoutingInvestment: "standard",
          scoutingLevel: 2,
          attributes: { power: 50, speed: 50, balance: 50, technique: 50, aggression: 50, experience: 50 },
        },
      },
    };
  }
  if (opts.factionPosture && opts.ichimon) {
    world.economy.factionPostures = {
      [opts.ichimon]: { posture: opts.factionPosture, setWeek: 1 },
    };
  }
  const decisions: NPCDecisionDTO[] = [];
  const rival = projectRivalStables(world, decisions, {}).rivals.find(
    (r) => r.heyaId === "h-rival"
  )!;
  return { world, rival };
}

describe("projectRivalStables — WS7 rival intel", () => {
  it("exposes a tenure summary from the public record", () => {
    const { rival } = worldWithRival({ tenure: { bashoServed: 12, championships: 2 } });
    expect(rival.tenureSummary).toContain("12");
    expect(rival.tenureSummary?.toLowerCase()).toContain("basho");
    expect(rival.tenureSummary).toContain("2");
  });

  it("falls back to yearsInCharge when no tenure record exists", () => {
    const { rival } = worldWithRival({ yearsInCharge: 9 });
    expect(rival.tenureSummary).toContain("9");
    expect(rival.tenureSummary?.toLowerCase()).toContain("year");
  });

  it("exposes the ichimon posture once elected", () => {
    const { rival } = worldWithRival({
      ichimon: "Dewanoumi",
      factionPosture: "coordinated_pressure",
    });
    expect(rival.factionPosture).toBe("coordinated_pressure");
  });

  it("omits faction posture when none has been elected", () => {
    const { rival } = worldWithRival({ ichimon: "Dewanoumi" });
    expect(rival.factionPosture).toBeUndefined();
  });

  it("exposes the last surfaced plan id from the public feed", () => {
    const oya = createOyakataFixture("o-rival", { heyaId: "h-rival" });
    const rivalHeya = createHeyaFixture("h-rival", { oyakataId: "o-rival" });
    const world = createWorldFixture({
      heyas: new Map([
        ["h-rival", rivalHeya],
        ["h-player", createHeyaFixture("h-player")],
      ]),
      oyakata: new Map([["o-rival", oya]]),
      playerHeyaId: "h-player",
    });
    const decisions: NPCDecisionDTO[] = [
      {
        heyaId: "h-rival",
        heyaName: "H",
        category: "plan_shift",
        decision: "New strategic plan: yokozuna_push",
        reasoning: "",
        week: 5,
        planId: "yokozuna_push",
      },
    ];
    const rival = projectRivalStables(world, decisions, {}).rivals[0];
    expect(rival.planId).toBe("yokozuna_push");
  });

  it("reveals the archetype label only when the stable is scouted", () => {
    const scouted = worldWithRival({ scouted: true }).rival;
    expect(scouted.scouted).toBe(true);
    expect(scouted.archetypeLabel).toBe("gambler");

    const dark = worldWithRival({ scouted: false }).rival;
    expect(dark.scouted).toBe(false);
    expect(dark.archetypeLabel).toBeUndefined();
  });

  it("reveals qualitative mood only when scouted", () => {
    expect(worldWithRival({ scouted: true, mood: "furious" }).rival.mood).toBe("furious");
    expect(worldWithRival({ scouted: false, mood: "furious" }).rival.mood).toBeUndefined();
  });

  it("never leaks raw trait numbers into the DTO", () => {
    const { rival } = worldWithRival({ scouted: true });
    const serialized = JSON.stringify(rival);
    for (const leaked of ["ambition", "patience", '"risk"', "tradition", "compassion"]) {
      expect(serialized).not.toContain(leaked);
    }
  });
});

// ── W6.5 training-culture perception ─────────────────────────────────────
// Institutional reputation is public texture in sumo — everyone knows which
// stables train hard. The insider details (which way results are pushing the
// culture, whether a regime shift is under way) require scouting coverage,
// same as archetype/mood. Never raw drift numbers.

describe("W6.5 training-culture perception", () => {
  function worldWithCulture(opts: { scouted: boolean; drift: number; inTransition?: boolean }) {
    const oya = createOyakataFixture("o-rival", { heyaId: "h-rival", archetype: "tyrant" });
    const rivalHeya = createHeyaFixture("h-rival", {
      oyakataId: "o-rival",
      trainingPhilosophy: {
        focusBias: "power",
        intensityBias: "grueling",
        recruitmentBias: "domestic",
        intensityDrift: opts.drift,
        ...(opts.inTransition
          ? { targetIntensityBias: "moderate" as const, transitionProgress: 0.25 }
          : {}),
      },
    });
    const playerHeya = createHeyaFixture("h-player");
    const world = createWorldFixture({
      heyas: new Map([
        ["h-rival", rivalHeya],
        ["h-player", playerHeya],
      ]),
      oyakata: new Map([["o-rival", oya]]),
      playerHeyaId: "h-player",
    });
    if (opts.scouted) {
      world.recruitment.playerKnowledge = {
        ...(world.recruitment.playerKnowledge ?? {}),
        scouting: {
          cand1: {
            publicInfo: { heyaId: "h-rival" },
            timesObserved: 2,
          },
        },
      } as never;
    }
    const projection = projectRivalStables(world, [], {});
    const rival = projection.rivals.find((r) => r.heyaId === "h-rival");
    if (!rival) throw new Error("rival missing");
    return rival;
  }

  it("house-culture reputation is public — visible even without scouting coverage", () => {
    const rival = worldWithCulture({ scouted: false, drift: 0.3 });
    expect(rival.cultureLabel).toBe("grueling");
  });

  it("drift direction is insider knowledge — hidden without coverage, revealed with it", () => {
    const unscouted = worldWithCulture({ scouted: false, drift: 0.3 });
    expect(unscouted.cultureDriftDirection).toBeUndefined();
    const scouted = worldWithCulture({ scouted: true, drift: 0.3 });
    expect(scouted.cultureDriftDirection).toBe("harsher");
  });

  it("transition state is insider knowledge", () => {
    const unscouted = worldWithCulture({ scouted: false, drift: 0, inTransition: true });
    expect(unscouted.cultureInTransition).toBeUndefined();
    const scouted = worldWithCulture({ scouted: true, drift: 0, inTransition: true });
    expect(scouted.cultureInTransition).toBe(true);
  });

  it("never exposes raw drift numbers — direction words only", () => {
    const scouted = worldWithCulture({ scouted: true, drift: 0.37 });
    expect(JSON.stringify(scouted)).not.toContain("0.37");
  });
});
