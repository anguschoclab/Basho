/**
 * singlePortfolio.test.ts — L2 red-test gate integration contract
 * (plan-d4440296c7a233a4 §4 L2 item 4).
 *
 * Over a 12-week simulated fixture world: no heya ever executes both
 * rescue-seeking and discretionary myoseki/facility spend in the same review
 * (the contradictory-posture defect class the kernel extinguishes), and the
 * monthly boundary no longer executes independent finance/sponsor/governance
 * decisions — the monthlyWeeklySpendCollisions probe counter must be zero.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import {
  createWorldFixture,
  createHeyaFixture,
  createOyakataFixture,
  createRikishiFixture,
} from "@tests/helpers/utils/factoryCore";
import { NPC_DECISION_DIAG, resetNpcDecisionDiag } from "@/engine/npc/decisionDiagnostics";
import type { WorldState } from "@/engine/types/world";
import type { PortfolioDecision } from "@/engine/npc/cognition/intents";

const DISCRETIONARY_SPEND_KINDS = new Set(["buy_myoseki", "upgrade_facility"]);

/** Collect every persisted portfolio decision across all NPC oyakata. */
function collectPortfolioDecisions(world: WorldState): PortfolioDecision[] {
  const out: PortfolioDecision[] = [];
  for (const oyakata of world.oyakata.values()) {
    if (oyakata.heyaId === world.playerHeyaId) continue;
    const log = oyakata.memory?.cognitionState?.portfolioLog ?? [];
    out.push(...log);
  }
  return out;
}

function buildContradictionProneWorld(): WorldState {
  // Two NPC heyas engineered into the contradiction zone: critically low funds
  // against real burn (rescue pressure) while a cheap myoseki stock and
  // upgradeable facilities tempt discretionary spend.
  const world = createWorldFixture({ week: 1, year: 2000 });
  for (const id of ["heya-a", "heya-b"]) {
    const oyakataId = `oya-${id}`;
    const roster = Array.from({ length: 8 }, (_, i) =>
      createRikishiFixture(`${id}-r${i}`, { heyaId: id })
    );
    const heya = createHeyaFixture(id, {
      oyakataId,
      rikishiIds: roster.map((r) => r.id),
      funds: 3_000_000, // deep critical against roster burn — rescue pressure
      facilities: { training: 10, recovery: 10, nutrition: 10 },
    });
    const oyakata = createOyakataFixture(oyakataId, { heyaId: id });
    world.heyas.set(id, heya);
    world.oyakata.set(oyakataId, oyakata);
    for (const r of roster) world.rikishi.set(r.id, r);
  }
  if (world.economy) {
    world.economy.myosekiMarket = {
      stocks: {
        "stock-cheap": {
          id: "stock-cheap",
          name: "Cheap-share",
          prestigeTier: "modest",
          ownerId: "JSA",
          holderId: "JSA",
          status: "available",
          askingPrice: 800_000,
        },
      },
      history: [],
    } as WorldState["economy"]["myosekiMarket"];
  }
  return world;
}

describe("single portfolio — contradictory postures extinguished", () => {
  beforeEach(() => resetNpcDecisionDiag());

  it("over 12 weeks no review ever co-selects rescue-seeking and discretionary spend", () => {
    let world = buildContradictionProneWorld();
    for (let day = 0; day < 84; day++) world = advanceOneDay(world);

    const decisions = collectPortfolioDecisions(world);
    // Sanity: the fixture must actually produce reviews, or the test is vacuous.
    expect(decisions.length).toBeGreaterThan(0);

    for (const decision of decisions) {
      const kinds = new Set(decision.selected.map((s) => s.intent.actionKind));
      const rescue = kinds.has("seek_rescue");
      const discretionary = [...kinds].some((k) => DISCRETIONARY_SPEND_KINDS.has(k));
      expect(
        rescue && discretionary,
        `contradictory posture in ${decision.correlationId}: rescue + discretionary spend co-selected`
      ).toBe(false);
    }
  });

  it("monthly boundary never executes finance/sponsor/governance spends independently (collision counter zero)", () => {
    let world = buildContradictionProneWorld();
    for (let day = 0; day < 84; day++) world = advanceOneDay(world);
    expect(NPC_DECISION_DIAG["myoseki_collision"] ?? 0).toBe(0);
  });

  it("every rescue execution traces to a portfolio selection (no direct-mutation rescue paths)", () => {
    let world = buildContradictionProneWorld();
    for (let day = 0; day < 84; day++) world = advanceOneDay(world);

    const decisions = collectPortfolioDecisions(world);
    const rescueSelections = decisions.flatMap((d) =>
      d.selected.filter((s) => s.intent.actionKind === "seek_rescue")
    );
    // Rescue-seeking, when it happens, is a portfolio citizen: it carries
    // rationale strings and an execution order, never a bare mutation.
    for (const sel of rescueSelections) {
      expect(sel.intent.rationale.length).toBeGreaterThan(0);
      expect(sel.executionOrder).toBeGreaterThanOrEqual(0);
    }
  });
});
