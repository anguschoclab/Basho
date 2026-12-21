import { describe, it, expect, beforeEach } from "vitest";
import { handleMediaEvent } from "@/engine/media/MediaService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

describe("handleMediaEvent", () => {
  let mockWorld: WorldState;

  beforeEach(() => {
mockWorld = makeMockWorld({
      heyas: new Map([
        ["heya1", makeMockHeya("heya1", { rikishiIds: ["rikishi1"] })],
        ["heya2", makeMockHeya("heya2", { rikishiIds: ["rikishi2"] })],
      ]),
      playerHeyaId: "heya1",
    });
    mockWorld.economy.mediaState = {
      version: "1.0.0",
      headlines: [],
      mediaHeat: { rikishi1: 50, rikishi2: 20 },
      heyaPressure: { heya1: 60, heya2: 10 },
      bashoStreaks: {},
      streakHeadlinesFired: {},
      promoWatchFired: {},
      retirementWatchFired: {},
      titleRaceDayFired: {},
      injuryWithdrawalFired: {},
      mediaHeatHistory: {},
      absenceAnnouncements: [],
    };
    mockWorld.economy.governanceLog = [
      {
        id: "event1",
        date: "2025-01-01",
        heyaId: "heya1",
        reason: "Test event",
        type: "warning",
        severity: "medium",
        effects: {},
      },
    ];
  });

  it("updates governance log with player choice", () => {
    const impact = handleMediaEvent(mockWorld, "event1", "apologize");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    const ruling = updatedWorld.economy.governanceLog![0];
    expect(ruling.playerChoice).toBe("apologize");
    expect(ruling.playerResponse).toBe("Player chose: apologize");
  });

  it("decreases heat when apologizing", () => {
    const impact = handleMediaEvent(mockWorld, "event1", "apologize");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    // Scoped to the responding heya's roster — rikishi2 (heya2) untouched.
    expect(updatedWorld.economy.mediaState!.mediaHeat["rikishi1"]).toBe(45);
    expect(updatedWorld.economy.mediaState!.mediaHeat["rikishi2"]).toBe(20);
    expect(updatedWorld.economy.mediaState!.heyaPressure["heya1"]).toBe(55);
  });

  it("does not decrease heat below 0 when apologizing", () => {
    mockWorld.economy.mediaState!.mediaHeat["rikishi1"] = 3;
    const impact = handleMediaEvent(mockWorld, "event1", "apologize");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    expect(updatedWorld.economy.mediaState!.mediaHeat["rikishi1"]).toBe(0);
  });

  it("increases pressure when denying", () => {
    const impact = handleMediaEvent(mockWorld, "event1", "deny");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    expect(updatedWorld.economy.mediaState!.heyaPressure["heya1"]).toBe(65);
    expect(updatedWorld.economy.mediaState!.heyaPressure["heya2"]).toBe(10);
  });

  it("does not increase pressure above 100 when denying", () => {
    mockWorld.economy.mediaState!.heyaPressure["heya1"] = 98;
    const impact = handleMediaEvent(mockWorld, "event1", "deny");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    expect(updatedWorld.economy.mediaState!.heyaPressure["heya1"]).toBe(100);
  });

  it("does not immediately change heat or pressure when ignoring", () => {
    const impact = handleMediaEvent(mockWorld, "event1", "ignore");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    expect(updatedWorld.economy.mediaState!.mediaHeat["rikishi1"]).toBe(50);
    expect(updatedWorld.economy.mediaState!.heyaPressure["heya1"]).toBe(60);
  });

  it("rejects an unknown eventId without touching the player's stable (V18-S7-25)", () => {
    // Every id the UI can dispatch is a governanceLog entry (PendingMediaCard).
    // A stale/unknown id must be a no-op — NOT fall back to playerHeyaId,
    // where 'apologize' would cool the player's own roster and 'deny'
    // would raise the player's own pressure for a story that doesn't exist.
    const impact = handleMediaEvent(mockWorld, "stale-ruling-id", "apologize");
    const updatedWorld = resolveImpacts(mockWorld, [impact]);

    expect(updatedWorld.economy.mediaState).toEqual(mockWorld.economy.mediaState);
    expect(updatedWorld.economy.governanceLog).toEqual(mockWorld.economy.governanceLog);

    const denyImpact = handleMediaEvent(mockWorld, "stale-ruling-id", "deny");
    const denyWorld = resolveImpacts(mockWorld, [denyImpact]);
    expect(denyWorld.economy.mediaState).toEqual(mockWorld.economy.mediaState);
  });
});
