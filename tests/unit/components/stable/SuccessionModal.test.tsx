import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SuccessionModal } from "@/components/stable/SuccessionModal";
import type { WorldState } from "@/engine/types/world";

vi.mock("@/engine/legacy/successionEligibility", () => ({
  findEligibleSuccessors: vi.fn(() => []),
}));

import { findEligibleSuccessors } from "@/engine/legacy/successionEligibility";
import { createRikishiFixture, createHeyaFixture, createOyakataFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

function renderWithProvider(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

// ── Helpers ────────────────────────────────────────────────

function makeRikishi(id: string, shikona: string, heyaId: string) {
  return createRikishiFixture(id, {
    shikona,
    name: shikona,
    heyaId,
    rank: "ozeki",
    division: "makuuchi",
    makuuchiWins: 10,
    birthYear: 1980,
    avatarConfig: {},
  });
}

function makeOyakata(id: string, heyaId: string) {
  return createOyakataFixture(id, {
    heyaId,
    name: `Oyakata ${id}`,
    shikona: `Ex-${id}`,
    age: 65,
    archetype: "traditionalist",
    traits: { riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, starBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 },
    yearsInCharge: 10,
    successionReadiness: "mandatory",
  });
}

function makeHeya(id: string, oyakataId: string) {
  return createHeyaFixture(id, { oyakataId, name: `Stable ${id}`, rikishiIds: [] });
}

function makeWorld(
  opts: {
    heyaId?: string;
    oyakataId?: string;
    rikishi?: Rikishi[];
  } = {}
): WorldState {
  const heyaId = opts.heyaId ?? "h1";
  const oyakataId = opts.oyakataId ?? "o1";
  const heyas = new Map([[heyaId, makeHeya(heyaId, oyakataId)]]);
  const oyakata = new Map([[oyakataId, makeOyakata(oyakataId, heyaId)]]);
  const rikishi = new Map<string, Rikishi>();
  for (const r of opts.rikishi ?? []) rikishi.set(r.id, r);
  return createWorldFixture({
    heyas,
    oyakata,
    rikishi,
    activeRikishiIds: new Set((opts.rikishi ?? []).map((r) => r.id)),
    year: 2024,
    week: 10,
  });
}

// ── Tests ──────────────────────────────────────────────────

describe("SuccessionModal", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders nothing when heya is missing", () => {
    const world = makeWorld();
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="nonexistent"
        onSelect={vi.fn()}
      />
    );
    expect(screen.queryByText("The Rite of Succession")).toBeNull();
  });

  it("renders candidate list from findEligibleSuccessors", () => {
    const rikishi = [makeRikishi("r1", "Hakuho", "h1"), makeRikishi("r2", "Kakuryu", "h1")];
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1", "r2"]);
    const world = makeWorld({ rikishi });
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByText("Hakuho")).toBeTruthy();
    expect(screen.getByText("Kakuryu")).toBeTruthy();
  });

  it("renders empty-state when no candidates", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue([]);
    const world = makeWorld();
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByText(/meets the succession bar/i)).toBeTruthy();
  });

  it("clicking a candidate selects it (gold highlight)", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1"]);
    const world = makeWorld({ rikishi: [makeRikishi("r1", "Hakuho", "h1")] });
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    fireEvent.click(screen.getByLabelText("Select successor Hakuho"));
    // The selected candidate row gets bg-gold/10 class
    const selectedRow = screen.getByText("Hakuho").closest("[class*='bg-gold']");
    expect(selectedRow).toBeTruthy();
  });

  it("pressing Enter on a candidate selects it", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1"]);
    const world = makeWorld({ rikishi: [makeRikishi("r1", "Hakuho", "h1")] });
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    fireEvent.keyDown(screen.getByLabelText("Select successor Hakuho"), { key: "Enter" });
    const selectedRow = screen.getByText("Hakuho").closest("[class*='bg-gold']");
    expect(selectedRow).toBeTruthy();
  });

  it("pressing Space on a candidate selects it", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1"]);
    const world = makeWorld({ rikishi: [makeRikishi("r1", "Hakuho", "h1")] });
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    fireEvent.keyDown(screen.getByLabelText("Select successor Hakuho"), { key: " " });
    const selectedRow = screen.getByText("Hakuho").closest("[class*='bg-gold']");
    expect(selectedRow).toBeTruthy();
  });

  it("Finalize button is disabled until a candidate is selected", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1"]);
    const world = makeWorld({ rikishi: [makeRikishi("r1", "Hakuho", "h1")] });
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    const finalizeBtn = screen.getByText("Finalize Succession").closest("button");
    expect(finalizeBtn?.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Select successor Hakuho"));
    const finalizeBtnAfter = screen.getByText("Finalize Succession").closest("button");
    expect(finalizeBtnAfter?.disabled).toBe(false);
  });

  it("clicking Finalize calls onSelect with the selected id", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1"]);
    const world = makeWorld({ rikishi: [makeRikishi("r1", "Hakuho", "h1")] });
    const onSelect = vi.fn();
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={vi.fn()}
        world={world}
        heyaId="h1"
        onSelect={onSelect}
      />
    );
    fireEvent.click(screen.getByLabelText("Select successor Hakuho"));
    fireEvent.click(screen.getByText("Finalize Succession"));
    expect(onSelect).toHaveBeenCalledWith("r1");
  });

  it("onClose is wired to Dialog onOpenChange", () => {
    vi.mocked(findEligibleSuccessors).mockReturnValue(["r1"]);
    const world = makeWorld({ rikishi: [makeRikishi("r1", "Hakuho", "h1")] });
    const onClose = vi.fn();
    renderWithProvider(
      <SuccessionModal
        isOpen={true}
        onClose={onClose}
        world={world}
        heyaId="h1"
        onSelect={vi.fn()}
      />
    );
    // Radix Dialog fires onOpenChange(false) when ESC or overlay click happens.
    // We simulate by pressing Escape on the dialog content.
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
