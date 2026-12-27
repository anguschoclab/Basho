import { describe, it, expect } from "vitest";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { checkTriggeredDrama } from "@/engine/bard/dramaGenerator";
import { resolveNPCCrisis } from "@/engine/npc/handlers";
import { applyImpact } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * WS3 contract tests — NPC crisis resolution.
 *
 * An NPC heya carrying `activeCrisis` must have it resolved by the
 * CrisisAgent: a deterministic choice, the chosen option's real impact,
 * and the field cleared. `world.decisions.pendingCrisis` is never touched — the
 * player-blocking modal path is player-only.
 */

function worldWithCrisisHeya(traits?: { risk?: number; tradition?: number; ambition?: number }): {
  world: WorldState;
  heya: Heya;
} {
  const oyakata = createOyakataFixture("oya-a", {
    heyaId: "heya-a",
    traits: {
      starBias: traits?.ambition ?? 0.5, riskTolerance: traits?.risk ?? 0.5, identityRigidity: traits?.tradition ?? 0.5, patience: 0.5, welfareSensitivity: traits && "compassion" in traits ? 80 : 50, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
  const heya = createHeyaFixture("heya-a", {
    oyakataId: "oya-a",
    funds: -1000,
    reputation: 60,
    politicalCapital: 40,
    scandalScore: 0,
    riskIndicators: { financial: false, governance: false, rivalry: false },
  });
  const world = createWorldFixture({
    heyas: new Map([
      ["heya-a", heya],
      ["player-heya", createHeyaFixture("player-heya")],
    ]),
    oyakata: new Map([["oya-a", oyakata]]),
    playerHeyaId: "player-heya",
    week: 7,
  });
  return { world, heya };
}

function triggerAndApply(world: WorldState): WorldState {
  return applyImpact(world, checkTriggeredDrama(world));
}

describe("resolveNPCCrisis", () => {
  it("resolves an NPC activeCrisis: choice made, impact applied, field cleared", () => {
    const { world } = worldWithCrisisHeya({ risk: 80 });
    const triggered = triggerAndApply(world);
    const crisis = triggered.heyas.get("heya-a")?.activeCrisis;

    const impact = resolveNPCCrisis(triggered, "heya-a", assertDefined(crisis));
    const resolved = applyImpact(triggered, impact);
    expect(resolved.heyas.get("heya-a")?.activeCrisis).toBeUndefined();
  });

  it("a risk-taking oyakata takes the emergency loan and the funds actually land", () => {
    const { world } = worldWithCrisisHeya({ risk: 80 });
    const triggered = triggerAndApply(world);
    const crisis = triggered.heyas.get("heya-a")!.activeCrisis!;
    const resolved = applyImpact(triggered, resolveNPCCrisis(triggered, "heya-a", crisis));
    expect(
      resolved.heyas.get("heya-a")!.funds,
      "emergency_loan must add real funds, not just log"
    ).toBeGreaterThan(-1000);
  });

  it("a traditionalist oyakata leans on ichimon solidarity — cash plus a real faction obligation (C12.2)", () => {
    const { world } = worldWithCrisisHeya({ tradition: 0.8 });
    const triggered = triggerAndApply(world);
    const crisis = triggered.heyas.get("heya-a")!.activeCrisis!;
    const resolved = applyImpact(triggered, resolveNPCCrisis(triggered, "heya-a", crisis));
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.funds, "faction solidarity injects real cash").toBeGreaterThan(-1000);
    const obligation = heya.factionObligation;
    expect(obligation, "the ichimon's cash is never a gift").toBeDefined();
    expect(obligation?.capitalDebt).toBe(-15);
    expect(obligation?.monthsRemaining).toBe(5);
    expect(obligation?.favorOwed).toBe(true);
  });

  it("never sets world.decisions.pendingCrisis (the player modal path stays player-only)", () => {
    const { world } = worldWithCrisisHeya({ risk: 80 });
    const triggered = triggerAndApply(world);
    const crisis = triggered.heyas.get("heya-a")!.activeCrisis!;
    const impact = resolveNPCCrisis(triggered, "heya-a", crisis);
    expect(impact.decisionsUpdates?.pendingCrisis).toBeUndefined();
    const resolved = applyImpact(triggered, impact);
    expect(resolved.decisions.pendingCrisis).toBeUndefined();
  });

  it("is deterministic: identical worlds produce identical choices", () => {
    const a = worldWithCrisisHeya({ risk: 80 });
    const b = worldWithCrisisHeya({ risk: 80 });
    const t1 = triggerAndApply(a.world);
    const t2 = triggerAndApply(b.world);
    const c1 = t1.heyas.get("heya-a")!.activeCrisis!;
    const c2 = t2.heyas.get("heya-a")!.activeCrisis!;
    const i1 = resolveNPCCrisis(t1, "heya-a", c1);
    const i2 = resolveNPCCrisis(t2, "heya-a", c2);
    expect(i1.entities?.heyaUpdates?.get("heya-a")).toEqual(
      i2.entities?.heyaUpdates?.get("heya-a")
    );
  });

  it("logs a CRISIS_RESPONSE event scoped to the heya", () => {
    const { world } = worldWithCrisisHeya();
    const triggered = triggerAndApply(world);
    const crisis = triggered.heyas.get("heya-a")!.activeCrisis!;
    const impact = resolveNPCCrisis(triggered, "heya-a", crisis);
    const events = impact.events ?? [];
    expect(events.some((e) => e.type === "CRISIS_RESPONSE" && e.heyaId === "heya-a")).toBe(true);
  });
});
