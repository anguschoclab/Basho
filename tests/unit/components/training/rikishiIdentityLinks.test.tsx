import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WeightJourneyCard } from "@/components/training/WeightJourneyCard";
import { TsukebitoPanel } from "@/components/training/TsukebitoPanel";
import { SparringPanel } from "@/components/training/SparringPanel";
import { MentorAssignmentPanel } from "@/components/training/MentorAssignmentPanel";
import { DegeikoPanel } from "@/components/training/DegeikoPanel";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { TsukebitoProjection } from "@/presenters/projections/tsukebitoProjections";
import type { SparringPair } from "@/engine/types/training";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: (selector: (state: { sendCommand: () => void }) => unknown) =>
    selector({ sendCommand: vi.fn() }),
}));

describe("training rikishi identity links", () => {
  it("WeightJourneyCard links the avatar and shikona to the rikishi profile", () => {
    render(
      <WeightJourneyCard
        rikishiId="r1"
        shikona="Aobajo"
        journey={{ targetKg: 160, progressKg: 8, stalled: false, phases: ["bulk"] }}
      />
    );
    const link = screen.getByRole("link", { name: /Aobajo/ });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });

  it("tsukebito identity links do not trigger assignment or removal actions", () => {
    const projection: TsukebitoProjection = {
      assignments: [
        {
          seniorId: "senior1",
          seniorShikona: "Senioruma",
          seniorRankLabel: "Ozeki",
          tsukebitoIds: ["junior1"],
          tsukebito: [{ id: "junior1", shikona: "Juniorama", rankLabel: "Jonidan" }],
        },
      ],
      eligibleSeniors: [
        { id: "senior1", shikona: "Senioruma", rankLabel: "Ozeki", currentCount: 1, maxCount: 3 },
      ],
      eligibleJuniors: [
        { id: "junior2", shikona: "Candidatemaru", rankLabel: "Jonidan", assignedTo: null },
      ],
    };
    const onSet = vi.fn();
    const onClear = vi.fn();
    const { container } = render(
      <TsukebitoPanel projection={projection} onSet={onSet} onClear={onClear} />
    );

    for (const [name, id] of [
      ["Senioruma", "senior1"],
      ["Juniorama", "junior1"],
      ["Candidatemaru", "junior2"],
    ] as const) {
      for (const link of screen.getAllByRole("link", { name: new RegExp(name) })) {
        expect(link.getAttribute("href")).toBe(`/rikishi/${id}`);
        fireEvent.click(link);
      }
    }
    expect(onSet).not.toHaveBeenCalled();
    expect(onClear).not.toHaveBeenCalled();
    expect(container.querySelector("button a")).toBeNull();

    fireEvent.click(screen.getByTestId("set-tsukebito-senior1-junior2"));
    expect(onSet).toHaveBeenCalledWith("senior1", "junior2");
  });

  it("sparring pair identities link to both profiles", () => {
    const a = MockFactory.createRikishi("r1", { shikona: "Aobajo" });
    const b = MockFactory.createRikishi("r2", { shikona: "Wakamaro" });
    const pair: SparringPair = { key: "r1|r2", aId: "r1", bId: "r2", chemistry: "neutral", weeksActive: 2, establishedWeek: 1 };
    render(
      <TooltipProvider>
        <SparringPanel heyaRikishi={[a, b]} pairs={[pair]} onAddPair={vi.fn()} onRemovePair={vi.fn()} />
      </TooltipProvider>
    );

    expect(screen.getByRole("link", { name: /Aobajo/ }).getAttribute("href")).toBe("/rikishi/r1");
    expect(screen.getByRole("link", { name: /Wakamaro/ }).getAttribute("href")).toBe("/rikishi/r2");
  });

  it("the persistent current-mentor badge links to the mentor profile", () => {
    const apprentice = MockFactory.createRikishi("apprentice", { shikona: "Apprentice" });
    const mentor = MockFactory.createRikishi("mentor", { shikona: "Mentoruma" });
    const { container } = render(
      <TooltipProvider>
        <MentorAssignmentPanel
        apprenticeId="apprentice"
        mentorId="mentor"
        roster={[apprentice, mentor]}
        onAssignMentor={vi.fn()}
        onRemoveMentor={vi.fn()}
        />
      </TooltipProvider>
    );

    const link = screen.getByRole("link", { name: /Mentoruma/ });
    expect(link.getAttribute("href")).toBe("/rikishi/mentor");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
    expect(container.querySelector("button a")).toBeNull();
  });

  it("degeiko participant chips are plain-text selection controls, not nested links", () => {
    // The chips' only purpose is choosing participants: the shikona is the
    // control label and the entire hit target. A nested profile link both
    // swallows the toggle click (stopPropagation) and navigates away mid-task —
    // the exact regression the workstream e2e caught. Same exemption class as
    // transient select options.
    const rikishi = MockFactory.createRikishi("r1", { shikona: "Aobajo", heyaId: "player" });
    const host = MockFactory.createHeya("host", { name: "Host Stable" });
    const { container } = render(
      <DegeikoPanel heyas={[host]} playerHeyaId="player" heyaRikishi={[rikishi]} />
    );

    expect(screen.queryByRole("link", { name: /Aobajo/ })).toBeNull();
    expect(container.innerHTML).not.toContain("/rikishi/");

    fireEvent.click(screen.getByText("Aobajo"));
    expect(screen.getByText(/Request degeiko \(1\//)).toBeTruthy();
  });
});
