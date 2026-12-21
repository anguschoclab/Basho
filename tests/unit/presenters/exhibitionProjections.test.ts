import { describe, it, expect } from "vitest";
import { projectExhibitions } from "@/presenters/projections/exhibitionProjections";
import type { WorldState, PendingExhibition } from "@/engine/types/world";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

function makeWorld(pending: PendingExhibition[] = [], playerHeyaId = "h1"): WorldState {
  return makeMockWorld({
    seed: "test",
    year: 2024,
    week: 5,
    heyas: new Map([
      ["h1", makeMockHeya("h1")],
      ["h2", makeMockHeya("h2")],
    ]),
    rikishi: new Map(),
    playerHeyaId,
    competition: { pendingExhibitions: pending },
  });
}

function makeInvitation(overrides: Partial<PendingExhibition> = {}): PendingExhibition {
  return {
    id: "ex1",
    heyaId: "h1",
    region: "Mongolia",
    prestige: 50,
    expiresAtWeek: 10,
    ...overrides,
  };
}

describe("projectExhibitions", () => {
  it("returns empty when no pending exhibitions", () => {
    const result = projectExhibitions(makeWorld(), "h1");
    expect(result.invitations).toEqual([]);
    expect(result.hasInvitations).toBe(false);
  });

  it("returns only invitations for the specified heya", () => {
    const pending = [
      makeInvitation({ id: "ex1", heyaId: "h1" }),
      makeInvitation({ id: "ex2", heyaId: "h2" }),
    ];
    const result = projectExhibitions(makeWorld(pending), "h1");
    expect(result.invitations).toHaveLength(1);
    expect(result.invitations[0].id).toBe("ex1");
  });

  it("maps region and prestige", () => {
    const pending = [makeInvitation({ region: "Europe", prestige: 85 })];
    const result = projectExhibitions(makeWorld(pending), "h1");
    expect(result.invitations[0].region).toBe("Europe");
    expect(result.invitations[0].prestige).toBe(85);
  });

  it("assigns prestige label based on prestige value", () => {
    expect(
      projectExhibitions(makeWorld([makeInvitation({ prestige: 85 })]), "h1").invitations[0]
        .prestigeLabel
    ).toBe("Prestigious");
    expect(
      projectExhibitions(makeWorld([makeInvitation({ prestige: 65 })]), "h1").invitations[0]
        .prestigeLabel
    ).toBe("Notable");
    expect(
      projectExhibitions(makeWorld([makeInvitation({ prestige: 45 })]), "h1").invitations[0]
        .prestigeLabel
    ).toBe("Standard");
    expect(
      projectExhibitions(makeWorld([makeInvitation({ prestige: 25 })]), "h1").invitations[0]
        .prestigeLabel
    ).toBe("Minor");
  });

  it("sets hasInvitations to true when invitations exist", () => {
    const pending = [makeInvitation()];
    const result = projectExhibitions(makeWorld(pending), "h1");
    expect(result.hasInvitations).toBe(true);
  });

  // V22-16 — the expiry countdown must be real: expiresAtWeek is an absolute
  // world-week index, so the projection derives weeks remaining. Expired
  // invitations are dead letters (world.week > expiresAtWeek lapses the offer,
  // WorldCircuitService) and must not surface at all.
  it("computes weeksRemaining as expiresAtWeek - world.week", () => {
    // makeWorld sets week: 5; makeInvitation defaults expiresAtWeek: 10.
    const result = projectExhibitions(makeWorld([makeInvitation()]), "h1");
    expect(result.invitations[0].weeksRemaining).toBe(5);
  });

  it("keeps an invitation expiring in the current week visible with weeksRemaining 0", () => {
    const result = projectExhibitions(makeWorld([makeInvitation({ expiresAtWeek: 5 })]), "h1");
    expect(result.invitations).toHaveLength(1);
    expect(result.invitations[0].weeksRemaining).toBe(0);
  });

  it("hides expired invitations as dead letters", () => {
    const pending = [
      makeInvitation({ id: "expired", expiresAtWeek: 4 }),
      makeInvitation({ id: "live", expiresAtWeek: 9 }),
    ];
    const result = projectExhibitions(makeWorld(pending), "h1");
    expect(result.invitations).toHaveLength(1);
    expect(result.invitations[0].id).toBe("live");
    expect(result.invitations[0].weeksRemaining).toBe(4);
  });

  // V22-19 — the DTO is display copy: engine keys may be snake_case
  // (East_Asia), but the projection boundary must emit display labels so no
  // consumer can ever render the raw enum key.
  it("formats snake_case region keys as display copy at the projection boundary", () => {
    const result = projectExhibitions(makeWorld([makeInvitation({ region: "East_Asia" })]), "h1");
    expect(result.invitations[0].region).toBe("East Asia");
    expect(result.invitations[0].region).not.toContain("_");
  });
});
