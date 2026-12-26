/**
 * WS4 — Rikishi agency: NPC oyakata resolution.
 *
 * Pending requests to NPC heyas are resolved inside the weekly NPC phase by
 * archetype — a nurturer grants rest, a tyrant drives through. Resolution is
 * deterministic and produces real effects (fatigue relief, disposition
 * bookkeeping), never a cosmetic log.
 */

import { describe, it, expect } from "vitest";
import { resolveNPCRequest } from "@/engine/npc/agency/requests";
import { phase01_week_npc_ai } from "@/engine/tick/phases/index";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RikishiRequest } from "@/engine/npc/agency/types";

const TRAITS = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };

function npcWorld(opts: {
  archetype: Oyakata["archetype"];
  traits?: Partial<typeof TRAITS>;
  requests?: RikishiRequest[];
  rikishi?: Partial<Rikishi>;
}): WorldState {
  const world = createWorldFixture({ cyclePhase: "interim", week: 10 });
  const r = createRikishiFixture("r1", {
    id: "r1",
    heyaId: "h-npc",
    fatigue: 85,
    ...opts.rikishi,
  });
  world.rikishi = new Map([[r.id, r]]);
  const oya: Oyakata = createOyakataFixture("o-npc", {
    heyaId: "h-npc",
    archetype: opts.archetype,
    traits: { ...TRAITS, ...opts.traits },
    yearsInCharge: 5,
    shikona: "Oya",
    name: "Oya",
  });
  world.oyakata.set("o-npc", oya);
  world.heyas.set(
    "h-npc",
    createHeyaFixture("h-npc", { oyakataId: "o-npc", rikishiIds: ["r1"] })
  );
  world.playerHeyaId = "h-player";
  world.heyas.set("h-player", createHeyaFixture("h-player", {}));
  world.decisions.pendingRikishiRequests = opts.requests ?? [];
  return world;
}

const REST_REQ: RikishiRequest = {
  id: "req-rest-1",
  rikishiId: "r1",
  heyaId: "h-npc",
  type: "request_rest",
  createdWeek: 10,
  reason: "fatigue",
};

describe("resolveNPCRequest", () => {
  it("compassionate manager grants rest; hard driver denies", () => {
    const world = npcWorld({ archetype: "nurturer" });
    const oya = world.oyakata.get("o-npc")!;
    const heya = world.heyas.get("h-npc")!;
    expect(resolveNPCRequest(world, heya, oya, REST_REQ)).toBe("grant");

    const hard = npcWorld({ archetype: "tyrant", traits: { welfareSensitivity: 0.05, riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, starBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 } });
    expect(
      resolveNPCRequest(hard, hard.heyas.get("h-npc")!, hard.oyakata.get("o-npc")!, REST_REQ)
    ).toBe("deny");
  });

  it("is deterministic per archetype", () => {
    const w = npcWorld({ archetype: "strategist" });
    const a = resolveNPCRequest(w, w.heyas.get("h-npc")!, w.oyakata.get("o-npc")!, REST_REQ);
    const b = resolveNPCRequest(w, w.heyas.get("h-npc")!, w.oyakata.get("o-npc")!, REST_REQ);
    expect(a).toBe(b);
  });
});

describe("phase01_week_npc_ai — request resolution", () => {
  it("granted rest request lowers fatigue and clears the queue", () => {
    const world = npcWorld({ archetype: "nurturer", requests: [REST_REQ] });
    const next = resolveImpacts(world, [phase01_week_npc_ai(world)]);
    const r = next.rikishi.get("r1")!;
    expect(r.fatigue).toBeLessThan(85);
    expect((next.decisions.pendingRikishiRequests ?? []).some((q) => q.id === "req-rest-1")).toBe(
      false
    );
    expect(r.agency?.grantedCount ?? 0).toBeGreaterThan(0);
  });

  it("denied request increments deniedCount and raises stress", () => {
    const world = npcWorld({
      archetype: "tyrant",
      traits: { welfareSensitivity: 0.05, riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, starBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      requests: [REST_REQ],
      rikishi: { behavior: { discipline: 50, mediaSavvy: 50, stress: 40 } },
    });
    const next = resolveImpacts(world, [phase01_week_npc_ai(world)]);
    const r = next.rikishi.get("r1")!;
    expect(r.agency?.deniedCount).toBe(1);
    expect(r.behavior.stress).toBeGreaterThan(40);
    expect((next.decisions.pendingRikishiRequests ?? []).some((q) => q.id === "req-rest-1")).toBe(
      false
    );
  });
});
