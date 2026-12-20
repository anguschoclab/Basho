import { describe, it, expect, vi } from "vitest";
import { WorldCircuitService, manageAcademy } from "@/engine/worldCircuit/WorldCircuitService";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

describe("WorldCircuitService", () => {
  describe("generateYearlyInvitations", () => {
    it("should append invitations to pendingExhibitions", () => {
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", MockFactory.createHeya("h1")]]),
      });
      const impact = WorldCircuitService.generateYearlyInvitations(world, "h1");
      const appends = impact.arrayAppends;
      expect(appends).toBeDefined();
      expect(appends?.some((op) => op.field === "pendingExhibitions")).toBe(true);
    });
  });

  describe("processExhibitionResult", () => {
    it("updates regional presence upon result", () => {
      const heya = MockFactory.createHeya("h1", {
        regionalPresence: { Mongolia: 10 },
      });
      const rikishi = MockFactory.createRikishi("r1", {
        stats: {
          technique: 50,
          speed: 50,
          mental: 50,
          power: 50,
          stamina: 50,
          weight: 150,
          adaptability: 50,
          balance: 50,
          aggression: 50,
          experience: 50,
        },
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: new Map([["r1", rikishi]]),
      });
      const impact = WorldCircuitService.processExhibitionResult(world, "h1", "r1", {
        id: "ex1",
        heyaId: "h1",
        region: "Mongolia",
        prestige: 50,
        expiresAtWeek: 10,
      });
      const updatedHeya = impact.entities?.heyaUpdates?.get("h1");
      expect(updatedHeya).toBeDefined();
      expect(updatedHeya?.regionalPresence?.Mongolia).toBeGreaterThan(10);
    });
  });

  describe("applyStyleDrift", () => {
    it("applies style drift to trainingPhilosophy if presence is above threshold", () => {
      const heya = MockFactory.createHeya("h1", {
        regionalPresence: { Mongolia: 60 },
        trainingPhilosophy: {
          focusBias: "balanced",
          intensityBias: "moderate",
          recruitmentBias: "domestic",
          powerBias: 0,
          techniqueBias: 0,
          speedBias: 0,
        },
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        settings: { archiveMode: "standard", enableStyleDrift: true },
      });
      const impact = WorldCircuitService.applyStyleDrift(world, "h1");
      const updatedHeya = impact.entities?.heyaUpdates?.get("h1");
      expect(updatedHeya).toBeDefined();
      expect(updatedHeya?.trainingPhilosophy?.speedBias).toBeGreaterThan(0);
      expect(updatedHeya?.trainingPhilosophy?.powerBias).toBeLessThan(0);
    });
  });
});

// V22-19 — snake_case ExhibitionRegion keys (East_Asia) must never reach
// user-facing event copy. Engine keys stay raw in machine data fields, but
// every composed display string is formatted at the composition boundary.
describe("WorldCircuitService V22-19 region labels in event copy", () => {
  const stats50 = {
    technique: 50,
    speed: 50,
    mental: 50,
    power: 50,
    stamina: 50,
    weight: 150,
    adaptability: 50,
    balance: 50,
    aggression: 50,
    experience: 50,
  };

  // Display-copy fields only — machine data fields (region, eventId…) must
  // legitimately stay raw enum keys.
  const DISPLAY_KEYS = ["title", "description", "incident", "reason", "detail"];
  const allEventText = (impact: { events?: Array<{ data: unknown }> }): string =>
    (impact.events ?? [])
      .flatMap((e) =>
        DISPLAY_KEYS.map((k) => (e.data as Record<string, unknown>)[k]).filter(
          (v): v is string => typeof v === "string"
        )
      )
      .join("\n");

  describe("generateYearlyInvitations", () => {
    it("formats East_Asia in the invitations incident copy", () => {
      // Seed probed to deterministically pick East_Asia for year 2026/heya h1.
      const world = MockFactory.createWorld({
        seed: "eastasia-pin",
        heyas: new Map([["h1", MockFactory.createHeya("h1")]]),
      });
      const impact = WorldCircuitService.generateYearlyInvitations(world, "h1");
      const incidents = (impact.events ?? []).map(
        (e) => String((e.data as Record<string, unknown>).incident ?? "")
      );
      expect(incidents.some((s) => s.includes("East Asia"))).toBe(true);
      expect(incidents.join("\n")).not.toContain("East_Asia");
    });
  });

  describe("processExhibitionResult", () => {
    // Composes the canonical MockFactory builders — not a local factory.
    const worldWithPresence = (presence: number) =>
      MockFactory.createWorld({
        heyas: new Map([
          ["h1", MockFactory.createHeya("h1", { regionalPresence: { East_Asia: presence } })],
        ]),
        rikishi: new Map([["r1", MockFactory.createRikishi("r1", { stats: stats50 })]]),
      });
    const invitation = {
      id: "ex1",
      heyaId: "h1",
      region: "East_Asia" as const,
      prestige: 50,
      expiresAtWeek: 10,
    };

    it("formats the region in the result reason copy", () => {
      const impact = WorldCircuitService.processExhibitionResult(
        worldWithPresence(10),
        "h1",
        "r1",
        invitation
      );
      const reasons = (impact.events ?? []).map(
        (e) => String((e.data as Record<string, unknown>).reason ?? "")
      );
      expect(reasons.some((s) => s.includes("East Asia"))).toBe(true);
      expect(reasons.join("\n")).not.toContain("East_Asia");
    });

    it("formats the region in academy-unlock title/description/incident", () => {
      // Presence 79: both win (+15) and loss (+5) cross the 80 threshold, so
      // the unlock event fires regardless of the seeded bout outcome.
      const impact = WorldCircuitService.processExhibitionResult(
        worldWithPresence(79),
        "h1",
        "r1",
        invitation
      );
      const unlock = (impact.events ?? []).find(
        (e) => (e.data as Record<string, unknown>).eventId === "academy_unlocked"
      );
      expect(unlock).toBeDefined();
      const text = Object.values((unlock?.data ?? {}) as Record<string, unknown>)
        .filter((v): v is string => typeof v === "string")
        .join("\n");
      expect(text).toContain("East Asia");
      expect(text).not.toContain("East_Asia");
    });
  });

  describe("buildForeignAcademy", () => {
    it("formats the region in academy-established copy", () => {
      const heya = MockFactory.createHeya("h1", {
        regionalPresence: { East_Asia: 85 },
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
      });
      const impact = WorldCircuitService.buildForeignAcademy(world, "h1", "East_Asia");
      const text = allEventText(impact);
      expect(text).toContain("East Asia");
      expect(text).not.toContain("East_Asia");
    });
  });

  describe("applyStyleDrift", () => {
    it("formats the region in the style-drift detail copy", () => {
      const heya = MockFactory.createHeya("h1", {
        regionalPresence: { East_Asia: 60 },
        trainingPhilosophy: {
          focusBias: "balanced",
          intensityBias: "moderate",
          recruitmentBias: "domestic",
          powerBias: 0,
          techniqueBias: 0,
          speedBias: 0,
        },
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        week: 4,
      });
      const impact = WorldCircuitService.applyStyleDrift(world, "h1");
      const details = (impact.events ?? []).map(
        (e) => String((e.data as Record<string, unknown>).detail ?? "")
      );
      expect(details.some((s) => s.includes("East Asia"))).toBe(true);
      expect(details.join("\n")).not.toContain("East_Asia");
    });
  });

  describe("manageAcademy", () => {
    it("formats the region in the investment reason copy", () => {
      const heya = MockFactory.createHeya("h1", {
        regionalPresence: { East_Asia: 90 },
        foreignAcademies: [
          {
            region: "East_Asia",
            builtAtYear: 2025,
            builtAtWeek: 1,
            candidateQualityBonus: 5,
          },
        ],
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
      });
      const impact = manageAcademy(world, "h1", "East_Asia", { budget: 100_000 });
      const reasons = (impact.events ?? []).map(
        (e) => String((e.data as Record<string, unknown>).reason ?? "")
      );
      expect(reasons.some((s) => s.includes("East Asia"))).toBe(true);
      expect(reasons.join("\n")).not.toContain("East_Asia");
    });
  });
});
