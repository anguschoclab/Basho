/**
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { InjuryRecoveryPanel } from "@/components/training/InjuryRecoveryPanel";
import { SponsorContractsPanel } from "@/components/economy/SponsorContractsPanel";
import { makeMockWorld, makeMockHeya } from "@tests/unit/engine/utils";
import { projectMedicalUIDigest } from "@/presenters/projections/medicalProjection";
import { projectSponsorUIDigest } from "@/presenters/projections/sponsorProjection";
import { assertDefined } from "@tests/helpers/assertions";

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: vi.fn(() => ({ sendCommand: vi.fn() })),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: vi.fn(() => ({ toast: vi.fn() })),
}));

vi.mock("@/components/shared/ClickableName", () => ({
  RikishiName: ({ name }: { name: string }) => <span>{name}</span>,
}));

describe("InjuryRecoveryPanel — empty state", () => {
  it("renders 'All Clear' when injuredRikishi is empty", () => {
    const world = makeMockWorld({
      playerHeyaId: "h1",
      heyas: new Map([["h1", makeMockHeya("h1")]]),
    });
    const digest = assertDefined(projectMedicalUIDigest(world));
    render(<InjuryRecoveryPanel digest={digest} />);
    expect(screen.getByText("All Clear")).toBeTruthy();
    expect(screen.getByText(/No injuries in your stable/i)).toBeTruthy();
  });
});

describe("SponsorContractsPanel — empty state", () => {
  it("renders 'No Active Sponsors' when activeSponsors is empty", () => {
    const world = makeMockWorld({
      playerHeyaId: "h1",
      heyas: new Map([["h1", makeMockHeya("h1")]]),
    });
    world.economy.sponsorPool = { sponsors: new Map(), koenkais: new Map() };
    const digest = assertDefined(projectSponsorUIDigest(world));
    render(<SponsorContractsPanel digest={digest} />);
    expect(screen.getByText("No Active Sponsors")).toBeTruthy();
    expect(screen.getByText(/Build your stable's prestige/i)).toBeTruthy();
  });
});
