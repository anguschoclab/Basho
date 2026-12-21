/**
 * GamePanelsEmptyState.test.tsx
 *
 * Empty-state coverage for injury/sponsor panels, plus the V22-20 live
 * vertical-slice pins for SponsorContractsPanel: canonical labels through the
 * real projection, truthful open-ended contract chrome, and a working Renew
 * command payload.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { InjuryRecoveryPanel } from "@/components/training/InjuryRecoveryPanel";
import { SponsorContractsPanel } from "@/components/economy/SponsorContractsPanel";
import { projectMedicalUIDigest } from "@/presenters/projections/medicalProjection";
import { projectSponsorUIDigest } from "@/presenters/projections/sponsorProjection";
import { assertDefined } from "@tests/helpers/assertions";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { Sponsor, SponsorRelationship } from "@/engine/types/sponsors";

/**
 * The store mock must honor the zustand selector contract — the panel calls
 * `useGameStore((s) => s.sendCommand)`, so the mock invokes the selector
 * against the store state rather than returning a bare object.
 */
const mockSendCommand = vi.hoisted(() => vi.fn());

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: vi.fn((selector: (state: { sendCommand: typeof mockSendCommand }) => unknown) =>
    selector({ sendCommand: mockSendCommand })
  ),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: vi.fn(() => ({ toast: vi.fn() })),
}));

vi.mock("@/components/shared/ClickableName", () => ({
  RikishiName: ({ name }: { name: string }) => <span>{name}</span>,
}));

describe("InjuryRecoveryPanel — empty state", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders 'All Clear' when injuredRikishi is empty", () => {
    const world = makeMockWorld({
      playerHeyaId: "h1",
      heyas: new Map([["h1", mockHeya("h1")]]),
    });
    const digest = assertDefined(projectMedicalUIDigest(world));
    render(<InjuryRecoveryPanel digest={digest} />);
    expect(screen.getByText("All Clear")).toBeTruthy();
    expect(screen.getByText(/No injuries in your stable/i)).toBeTruthy();
  });
});

describe("SponsorContractsPanel — empty state", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders 'No Active Sponsors' when activeSponsors is empty", () => {
    const world = makeMockWorld({
      playerHeyaId: "h1",
      heyas: new Map([["h1", mockHeya("h1")]]),
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } },
    });
    const digest = assertDefined(projectSponsorUIDigest(world));
    render(<SponsorContractsPanel digest={digest} />);
    expect(screen.getByText("No Active Sponsors")).toBeTruthy();
    expect(screen.getByText(/Build your stable's prestige/i)).toBeTruthy();
  });
});

/**
 * V22-20 — real-projection render and live Renew command.
 *
 * Sponsors are projected through the real `projectSponsorUIDigest` so the
 * panel is tested against canonical engine fields, not hand-shaped digest
 * rows that would hide the legacy-field mismatch.
 */
describe("SponsorContractsPanel — real projection vertical slice (V22-20)", () => {
  const WEEK = 20;

  afterEach(() => {
    cleanup();
    mockSendCommand.mockReset();
  });

  function rel(
    sponsorId: string,
    overrides: Partial<SponsorRelationship> = {}
  ): SponsorRelationship {
    return MockFactory.createSponsorRelationship(`rel_${sponsorId}`, {
      sponsorId,
      targetType: "heya",
      targetId: "h1",
      startedAtTick: 2,
      ...overrides,
    });
  }

  function sponsorOf(
    id: string,
    tier: Sponsor["tier"],
    relationships: SponsorRelationship[]
  ): Sponsor {
    return MockFactory.createSponsor(id, {
      displayName: `${id} Benefactor`,
      tier,
      relationships,
    });
  }

  function buildPanelWorld() {
    // Five open-ended rows across the tier spread — the production-common
    // shape — plus one finite in-window contract that is the only legitimate
    // Renew target.
    const sponsors: Sponsor[] = [
      sponsorOf("s_t0", "T0", [rel("s_t0")]),
      sponsorOf("s_t1", "T1", [rel("s_t1")]),
      sponsorOf("s_t3", "T3", [rel("s_t3")]),
      sponsorOf("s_t4", "T4", [rel("s_t4")]),
      sponsorOf("s_t5", "T5", [rel("s_t5")]),
      sponsorOf("s_t2_finite", "T2", [rel("s_t2_finite", { endsAtTick: WEEK + 4 })]),
    ];
    const heya = mockHeya("h1", { koenkaiBand: "none" });
    return makeMockWorld({
      playerHeyaId: "h1",
      week: WEEK,
      heyas: new Map([["h1", heya]]),
      economy: {
        sponsorPool: {
          sponsors: new Map(sponsors.map((s) => [s.sponsorId, s])),
          koenkais: new Map(),
        },
      },
    });
  }

  function renderPanel() {
    const world = buildPanelWorld();
    const digest = assertDefined(projectSponsorUIDigest(world));
    render(<SponsorContractsPanel digest={digest} />);
    return digest;
  }

  it("renders canonical tier labels through the real projection, never contradictory legacy ones", () => {
    renderPanel();
    for (const label of ["Local", "Regional", "Notable", "Prominent", "Major", "Elite"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    for (const legacy of ["Established", "National", "Prestige"]) {
      expect(screen.queryByText(legacy)).toBeNull();
    }
    // Benefactor names come from canonical displayName.
    expect(screen.getByText("s_t5 Benefactor")).toBeTruthy();
  });

  it("open-ended rows show no Expiring badge and no Renew button; only finite in-window contracts expire", () => {
    const digest = renderPanel();
    // Exactly one finite in-window contract exists in the fixture.
    expect(digest.expiringCount).toBe(1);
    // Exactly one row carries the Expiring badge — the finite one. The five
    // open-ended rows must not wear false expiry chrome.
    expect(screen.getAllByText("Expiring")).toHaveLength(1);
    const renewButtons = screen.getAllByRole("button", { name: /renew/i });
    expect(renewButtons).toHaveLength(1);
  });

  it("clicking Renew dispatches the worker command with the real relationship and sponsor ids", () => {
    mockSendCommand.mockReturnValue(true);
    renderPanel();
    const renewButton = screen.getByRole("button", { name: /renew/i });
    fireEvent.click(renewButton);
    expect(mockSendCommand).toHaveBeenCalledTimes(1);
    expect(mockSendCommand).toHaveBeenCalledWith({
      type: "RENEW_SPONSOR",
      relationshipId: "rel_s_t2_finite",
      sponsorId: "s_t2_finite",
    });
  });
});
