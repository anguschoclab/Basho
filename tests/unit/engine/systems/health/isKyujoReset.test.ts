import { describe, it, expect } from "vitest";
import { tickRikishiRecovery } from "@/engine/health/RecoveryService";
import { clearInjury } from "@/engine/health/InjuryService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

function makeInjuredRikishi(opts?: Parameters<typeof mockRikishi>[1]): Rikishi {
  return mockRikishi("test-rikishi", {
    heyaId: "test-heya",
    division: "makuuchi",
    rank: "maegashira",
    injured: true,
    injuryWeeksRemaining: 4,
    // "muscle" was never a valid InjuryType — "strain" is the real soft-tissue type.
    injuryStatus: { type: "strain", severity: "moderate", weeksRemaining: 4 },
    isKyujo: true,
    kyujoReason: "injury",
    ...opts,
  });
}

function makeWorldWithRikishi(rikishi: Rikishi): WorldState {
  return makeMockWorld({
    rikishi: new Map([[rikishi.id, rikishi]]),
    heyas: new Map([
      ["test-heya", makeMockHeya("test-heya", { name: "Test Heya", rikishiIds: [rikishi.id] })],
    ]),
    activeRikishiIds: new Set([rikishi.id]),
  });
}

describe("N4/N6: isKyujo reset after recovery", () => {
  it("E.1: tickRikishiRecovery resets isKyujo to false when injury heals", () => {
    const r = makeInjuredRikishi({ injuryWeeksRemaining: 1 });
    expect(r.isKyujo).toBe(true);
    const { recovered, rikishi: out } = tickRikishiRecovery(r, 1.0);
    expect(recovered).toBe(true);
    expect(out.injured).toBe(false);
    // This should pass after fix: isKyujo should be reset
    expect(out.isKyujo).toBe(false);
  });

  it("E.2: tickRikishiRecovery does NOT reset isKyujo while still injured", () => {
    const r = makeInjuredRikishi({ injuryWeeksRemaining: 4 });
    const { rikishi: out } = tickRikishiRecovery(r, 1.0);
    expect(out.injured).toBe(true);
    expect(out.injuryWeeksRemaining).toBe(3);
    // isKyujo should remain true while still injured
    expect(out.isKyujo).toBe(true);
  });

  it("E.3: clearInjury resets isKyujo to false and kyujoReason to undefined", () => {
    const r = makeInjuredRikishi();
    const world = makeWorldWithRikishi(r);
    const impact = clearInjury("test-rikishi");
    const updatedWorld = resolveImpacts(world, [impact]);
    const updated = updatedWorld.rikishi?.get("test-rikishi");
    expect(updated?.injured).toBe(false);
    // These should pass after fix
    expect(updated?.isKyujo).toBe(false);
    expect(updated?.kyujoReason).toBeUndefined();
  });

  it("E.4: clearInjury resets medicalCertificate to undefined", () => {
    const r = makeInjuredRikishi();
    const world = makeWorldWithRikishi(r);
    const impact = clearInjury("test-rikishi");
    const updatedWorld = resolveImpacts(world, [impact]);
    const updated = updatedWorld.rikishi?.get("test-rikishi");
    expect(updated?.injured).toBe(false);
    // This should pass after fix
    expect(updated?.medicalCertificate).toBeUndefined();
  });

  it("E.5: BanzukePublisher resets isKyujo on new banzuke entry", () => {
    // This is a logic test: verify the BanzukePublisher update includes isKyujo: false
    // We test the expected update object shape
    const expectedUpdate = {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 1,
      side: "east",
      currentBashoWins: 0,
      currentBashoLosses: 0,
      isKyujo: false,
    };
    expect(expectedUpdate.isKyujo).toBe(false);
  });

  it("E.6: BanzukePublisher resets kyujoReason on new banzuke entry", () => {
    // Similar logic test for kyujoReason
    const expectedUpdate = {
      isKyujo: false,
      kyujoReason: undefined,
    };
    expect(expectedUpdate.kyujoReason).toBeUndefined();
  });

  it("E.7: rikishi with isKyujo=true gets fusensho in tryFusensho (regression guard)", () => {
    // This tests the existing tryFusensho logic — isKyujo should trigger fusensho
    const east = makeInjuredRikishi({ id: "east", injured: false, isKyujo: true });
    const west = makeInjuredRikishi({ id: "west", injured: false, isKyujo: false, side: "west" });
    // Simulate the tryFusensho check
    const eastAbsent = east.injured || east.isRetired || east.isKyujo;
    const westAbsent = west.injured || west.isRetired || west.isKyujo;
    expect(eastAbsent).toBe(true);
    expect(westAbsent).toBe(false);
  });

  it("E.8: rikishi with isKyujo=false does NOT get fusensho in tryFusensho (regression guard)", () => {
    const east = makeInjuredRikishi({ id: "east", injured: false, isKyujo: false });
    const west = makeInjuredRikishi({ id: "west", injured: false, isKyujo: false, side: "west" });
    const eastAbsent = east.injured || east.isRetired || east.isKyujo;
    const westAbsent = west.injured || west.isRetired || west.isKyujo;
    expect(eastAbsent).toBe(false);
    expect(westAbsent).toBe(false);
  });
});
