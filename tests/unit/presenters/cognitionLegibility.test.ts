/**
 * L7 red-test gate — C13 decision-explanation projection.
 *
 * The contract (exact):
 * 1. Every surfaced material decision answers four questions in qualitative
 *    language: what was perceived (assessment band labels + public facts
 *    only), what was attempted (action kind + target in world vocabulary),
 *    what constraint mattered (plain-language reasons), what happened since
 *    (attribution outcome at checkpoints, with honest uncertainty —
 *    "too early to tell", "hard to isolate the cause" for confounded).
 * 2. Visibility tiers: tier 1 public actions/outcomes; tier 2 scouting-gated
 *    motives (insider access: high rivalry heat with that stable, or shared
 *    ichimon); tier 3 never shown — trait numbers, exact internal utility,
 *    exact hidden metrics, exact reserve targets.
 *
 * RED state: `src/presenters/projections/cognitionLegibility.ts` does not
 * exist — every import below fails.
 */
import { describe, expect, it } from "vitest";
import {
  explainSurfacedDecision,
  hasInsiderAccess,
  visibilityTierFor,
  numericLeakScan,
  type DecisionExplanation,
} from "@/presenters/projections/cognitionLegibility";
import { createWorldFixture, createHeyaFixture, createOyakataFixture, mockEngineEvent } from "@tests/helpers/utils/factoryCore";
import { toIdMap } from "@/engine/utils/index";
import type { WorldState } from "@/engine/types/world";

function worldWith(heyas: ReturnType<typeof createHeyaFixture>[], extra: Record<string, unknown> = {}): WorldState {
  return createWorldFixture({
    seed: "l7-legibility",
    year: 2027,
    week: 20,
    playerHeyaId: "heya-player",
    heyas: toIdMap(heyas),
    ...extra,
  } as never);
}

function decisionEvent(overrides: Record<string, unknown> = {}) {
  return mockEngineEvent({
    type: "NPC_MANAGER_DECISION",
    week: 20,
    importance: "notable",
    data: {
      heyaId: "heya-rival",
      decision: "Recruited sponsor",
      action: "sponsor_recruited",
      sponsor: "Kesho-Mawashi Corp",
      ...(overrides as Record<string, unknown>),
    },
  });
}

const PLAYER_HEYA_ID = "heya-player";

describe("C13.1 — the four questions, answered qualitatively", () => {
  it("a surfaced material decision carries all four question answers", () => {
    const rival = createHeyaFixture("heya-rival", { ichimon: "dewanoumi" } as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, { ichimon: "dewanoumi" } as never);
    const world = worldWith([rival, player]);
    const event = decisionEvent({
      explanation: {
        perceived: "finances stretched thin; sponsor coverage thin",
        constraint: "reserve floor",
        correlationId: "heya-rival:2027:20",
      },
    });

    const explanation = explainSurfacedDecision(world, event, PLAYER_HEYA_ID);
    expect(explanation).not.toBeNull();
    const ex = explanation as DecisionExplanation;

    // what was perceived — qualitative bands/public facts, present
    expect(typeof ex.perceived).toBe("string");
    expect(ex.perceived.length).toBeGreaterThan(0);
    // what was attempted — action + target in world vocabulary
    expect(ex.attempted).toContain("sponsor");
    // what constraint mattered — plain language
    expect(typeof ex.constraint).toBe("string");
    // what happened since — honest uncertainty language when nothing evaluable yet
    expect(typeof ex.outcomeSince).toBe("string");
  });

  it("outcomeSince uses honest-uncertainty language for confounded outcomes", () => {
    const rival = createHeyaFixture("heya-rival", {} as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, {} as never);
    const world = worldWith([rival, player]);
    const event = decisionEvent({
      explanation: {
        perceived: "finances stretched thin",
        correlationId: "heya-rival:2027:20",
        outcomeAttribution: "confounded",
      },
    });
    const ex = explainSurfacedDecision(world, event, PLAYER_HEYA_ID);
    expect(ex?.outcomeSince).toMatch(/hard to isolate the cause/i);
  });

  it("the outcome join is domain-aware — shared correlation ids never cross-wire", () => {
    const rival = createHeyaFixture("heya-rival", { oyakataId: "o-rival" } as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, {} as never);
    const world = worldWith([rival, player]);
    // two intents executed in the SAME review share the correlation id —
    // the sponsor one evaluated contradicted, the training one consistent.
    world.oyakata.set("o-rival", {
      id: "o-rival",
      memory: {
        actionOutcomes: [
          {
            correlationId: "heya-rival:2027:20",
            intentId: "i-train",
            domain: "training",
            actionKind: "set_training_intensity",
            weekSelected: 20,
            yearSelected: 2027,
            executionStatus: "executed",
            expectedMetricDeltas: [],
            checkpointWeeks: [],
            evaluation: { weekEvaluated: 24, observedDirection: "up", attribution: "consistent" },
          },
          {
            correlationId: "heya-rival:2027:20",
            intentId: "i-sponsor",
            domain: "finance",
            actionKind: "recruit_sponsor",
            weekSelected: 20,
            yearSelected: 2027,
            executionStatus: "executed",
            expectedMetricDeltas: [],
            checkpointWeeks: [],
            evaluation: { weekEvaluated: 24, observedDirection: "down", attribution: "contradicted" },
          },
        ],
      },
    } as never);
    const event = decisionEvent({
      domain: "finance",
      explanation: {
        perceived: "finances stretched thin",
        correlationId: "heya-rival:2027:20",
      },
    });
    const ex = explainSurfacedDecision(world, event, PLAYER_HEYA_ID);
    // the finance-domain event must read the finance record — contradicted,
    // never the training record's consistent
    expect(ex?.outcomeSince).toMatch(/not matched what was hoped/i);
  });

  it("outcomeSince says too-early-to-tell when no checkpoint has evaluated yet", () => {
    const rival = createHeyaFixture("heya-rival", {} as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, {} as never);
    const world = worldWith([rival, player]);
    const event = decisionEvent({
      explanation: {
        perceived: "finances stretched thin",
        correlationId: "heya-rival:2027:20",
        outcomeAttribution: "pending",
      },
    });
    const ex = explainSurfacedDecision(world, event, PLAYER_HEYA_ID);
    expect(ex?.outcomeSince).toMatch(/too early to tell/i);
  });
});

describe("C13.2 — visibility tiers", () => {
  it("insider access: shared ichimon grants tier-2 rationale", () => {
    const rival = createHeyaFixture("heya-rival", { ichimon: "dewanoumi" } as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, { ichimon: "dewanoumi" } as never);
    const world = worldWith([rival, player]);
    expect(hasInsiderAccess(world, "heya-rival", PLAYER_HEYA_ID)).toBe(true);
    expect(visibilityTierFor(world, "heya-rival", PLAYER_HEYA_ID)).toBe(2);
  });

  it("no insider access: different ichimon, no heat → tier 1, rationale withheld", () => {
    const rival = createHeyaFixture("heya-rival", { ichimon: "dewanoumi" } as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, { ichimon: "tokitsukaze" } as never);
    const world = worldWith([rival, player]);
    expect(hasInsiderAccess(world, "heya-rival", PLAYER_HEYA_ID)).toBe(false);
    expect(visibilityTierFor(world, "heya-rival", PLAYER_HEYA_ID)).toBe(1);

    const event = decisionEvent({
      explanation: {
        perceived: "finances stretched thin",
        rationale: "the oyakata fears the creditors more than the league",
      },
    });
    const ex = explainSurfacedDecision(world, event, PLAYER_HEYA_ID);
    // tier-2 rationale absent without insider access — the contract exactly
    expect(ex?.rationale).toBeUndefined();
  });

  it("insider access through high rivalry heat even across ichimon lines", () => {
    const rival = createHeyaFixture("heya-rival", { ichimon: "dewanoumi" } as never);
    const player = createHeyaFixture(PLAYER_HEYA_ID, { ichimon: "tokitsukaze" } as never);
    const world = worldWith([rival, player]);
    // createWorldFixture drops keys outside its known-overrides list —
    // rivalriesState is attached post-construction.
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "heya-player|heya-rival": {
          id: "heya-player|heya-rival",
          heyaAId: PLAYER_HEYA_ID,
          heyaBId: "heya-rival",
          heat: 75,
          aWins: 3,
          bWins: 2,
        },
      },
    };
    expect(hasInsiderAccess(world, "heya-rival", PLAYER_HEYA_ID)).toBe(true);
  });
});

describe("C13.3 — numeric-leak scan (tier-3 never shown)", () => {
  it("the scan flags trait values and exact utility numbers in projection strings", () => {
    expect(numericLeakScan("the oyakata's risk appetite 0.72 drove the call")).toBe(false);
    expect(numericLeakScan("utility 42 against reserve target 6.5 months")).toBe(false);
    expect(numericLeakScan("trait ambition=83 shapes the push")).toBe(false);
  });

  it("the scan passes clean qualitative language", () => {
    expect(numericLeakScan("finances stretched thin; the stable husbanded its reserves")).toBe(true);
    expect(numericLeakScan("a rivalry boiled over into open hostility")).toBe(true);
  });

  it("legitimate public numbers pass — yen amounts and counts are public facts", () => {
    expect(numericLeakScan("took an emergency loan of ¥12,000,000")).toBe(true);
    expect(numericLeakScan("three rikishi reached sekitori ranks")).toBe(true);
  });
});


/* ── End-to-end: the real pipeline emits explanations, the projection tiers
   them — pinned through phase01_week_npc_ai + resolveImpacts so the wiring
   cannot silently rot. ── */
import { phase01_week_npc_ai } from "@/engine/tick/phases/phase01_week_npc_ai";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { projectNPCAgentActivity } from "@/presenters/projections/npcAgentProjections";
import { createRikishiFixture, createOyakataFixture as makeOya } from "@tests/helpers/utils/factoryCore";

function pipelineWorld(playerIchimon: string, npcIchimon: string) {
  const world = createWorldFixture({ week: 10, year: 2030, seed: "l7-e2e-pin" });
  if (!world.narrative.events) {
    world.narrative.events = { version: "1.0.0", log: [], dedupe: {} } as never;
  }
  const oya = makeOya("o-a", { heyaId: "heya-a", mood: "anxious" } as never);
  const heya = createHeyaFixture("heya-a", {
    oyakataId: "o-a",
    funds: 2_000_000,
    rikishiIds: ["r1"],
    ichimon: npcIchimon,
  } as never);
  world.oyakata.set("o-a", oya);
  world.heyas.set("heya-a", heya);
  world.rikishi.set("r1", createRikishiFixture("r1", { heyaId: "heya-a" } as never));
  world.playerHeyaId = "h-player";
  world.heyas.set("h-player", createHeyaFixture("h-player", { ichimon: playerIchimon } as never));
  const impact = phase01_week_npc_ai(world);
  return resolveImpacts(world, [impact]);
}

describe("C13 end-to-end — emission through the real kernel pipeline", () => {
  it("executed NPC decisions carry the explanation payload with correlation id", () => {
    const resolved = pipelineWorld("tokitsukaze", "dewanoumi");
    const mgr = (resolved.narrative.events?.log ?? []).filter(
      (e) => e.type === "NPC_MANAGER_DECISION"
    );
    expect(mgr.length).toBeGreaterThan(0);
    const payload = (mgr[0].data as Record<string, never>).explanation as Record<string, string>;
    expect(typeof payload.perceived).toBe("string");
    expect(payload.perceived.length).toBeGreaterThan(0);
    expect(typeof payload.correlationId).toBe("string");
    // qualitative only — no tier-3 numeric leak in the emitted text
    expect(numericLeakScan(payload.perceived)).toBe(true);
    if (payload.constraint) expect(numericLeakScan(payload.constraint)).toBe(true);
    if (payload.rationale) expect(numericLeakScan(payload.rationale)).toBe(true);
  });

  it("tier-1 projection withholds rationale even when the payload carries it", () => {
    const resolved = pipelineWorld("tokitsukaze", "dewanoumi");
    const feed = projectNPCAgentActivity(resolved);
    const rows = feed.decisions.filter((d) => d.explanation);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.explanation?.rationale).toBeUndefined();
      expect(r.explanation?.visibilityTier).toBe(1);
    }
  });

  it("tier-2 insider access surfaces the mood-driven rationale", () => {
    const resolved = pipelineWorld("dewanoumi", "dewanoumi");
    const feed = projectNPCAgentActivity(resolved);
    const rows = feed.decisions.filter((d) => d.explanation);
    expect(rows.length).toBeGreaterThan(0);
    const withRationale = rows.filter((r) => r.explanation?.rationale);
    expect(withRationale.length).toBeGreaterThan(0);
    expect(withRationale[0].explanation?.visibilityTier).toBe(2);
    // rumor register — insider texture, never telemetry
    expect(withRationale[0].explanation?.rationale).toMatch(/^they say/);
  });

  it("the serialized feed surface is clean of tier-3 numeric leaks", () => {
    const resolved = pipelineWorld("dewanoumi", "dewanoumi");
    const feed = projectNPCAgentActivity(resolved);
    const serialized = JSON.stringify(
      feed.decisions.map((d) => [d.decision, d.reasoning, d.explanation ?? {}])
    );
    expect(numericLeakScan(serialized)).toBe(true);
  });
});
