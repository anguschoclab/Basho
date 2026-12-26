/**
 * D23 Lever 1b — compliance-aware request resolution.
 *
 * Attribution probe evidence: trapped stables post deny:grant ratios of
 * 25–100:1 because `resolveNPCRequest` keys only on oyakata personality — a
 * stable trying to remediate never actually relents, so the grievance loop
 * is behavior-independent. These pins define the remediation coupling: a
 * stable under welfare scrutiny becomes willing to grant REST (the cheapest,
 * most direct remediation) — self-preservation softening even hard drivers —
 * while transfer requests remain personality-gated (fear doesn't make a
 * stable happy to lose its roster).
 */

import { describe, it, expect } from "vitest";
import { resolveNPCRequest } from "@/engine/npc/agency/requests";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
  createOyakataFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { RikishiRequest } from "@/engine/npc/agency/types";
import type { ComplianceState } from "@/engine/types/economy";

const REST_REQ: RikishiRequest = {
  id: "req-rest-1",
  rikishiId: "r1",
  heyaId: "h-npc",
  type: "request_rest",
  createdWeek: 10,
  reason: "fatigue",
};

const TRANSFER_REQ: RikishiRequest = {
  id: "req-transfer-1",
  rikishiId: "r1",
  heyaId: "h-npc",
  type: "seek_transfer",
  createdWeek: 10,
  reason: "discontent",
};

function setup(opts: {
  archetype: Oyakata["archetype"];
  compassion: number;
  complianceState: ComplianceState;
  welfareRisk?: number;
}): { world: WorldState; heya: Heya; oya: Oyakata } {
  const world = createWorldFixture({ cyclePhase: "interim", week: 10 });
  world.rikishi.set(
    "r1",
    createRikishiFixture("r1", { id: "r1", heyaId: "h-npc", fatigue: 85 })
  );
  const oya = createOyakataFixture("o-npc", {
    heyaId: "h-npc",
    archetype: opts.archetype,
    traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: opts.compassion, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
  world.oyakata.set("o-npc", oya);
  const heya = createHeyaFixture("h-npc", {
    oyakataId: "o-npc",
    rikishiIds: ["r1"],
    welfareState: {
      welfareRisk: opts.welfareRisk ?? 50,
      activeDiet: "maintenance",
      complianceState: opts.complianceState,
      weeksInState: 6,
    },
  });
  world.heyas.set("h-npc", heya);
  return { world, heya, oya };
}

describe("resolveNPCRequest — compliance urgency softens rest denials", () => {
  it("sanctioned tyrant with moderate compassion grants rest", () => {
    const { world, heya, oya } = setup({ archetype: "tyrant", compassion: 0.4, complianceState: "sanctioned" });
    expect(resolveNPCRequest(world, heya, oya, REST_REQ)).toBe("grant");
  });

  it("investigation scrutiny partially softens a strict oyakata", () => {
    const { world, heya, oya } = setup({ archetype: "strict", compassion: 0.45, complianceState: "investigation" });
    expect(resolveNPCRequest(world, heya, oya, REST_REQ)).toBe("grant");
  });

  it("compliant stable behavior is unchanged — same traits still deny", () => {
    const { world, heya, oya } = setup({ archetype: "tyrant", compassion: 0.4, complianceState: "compliant" });
    expect(resolveNPCRequest(world, heya, oya, REST_REQ)).toBe("deny");
  });

  it("the hardest cases still deny — urgency is not unconditional surrender", () => {
    const { world, heya, oya } = setup({ archetype: "tyrant", compassion: 0.2, complianceState: "sanctioned" });
    expect(resolveNPCRequest(world, heya, oya, REST_REQ)).toBe("deny");
  });

  it("transfer requests stay personality-gated even under sanction", () => {
    const { world, heya, oya } = setup({ archetype: "strict", compassion: 0.5, complianceState: "sanctioned" });
    expect(resolveNPCRequest(world, heya, oya, TRANSFER_REQ)).toBe("deny");
  });
});
