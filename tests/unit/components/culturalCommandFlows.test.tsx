import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CulturalCareControls } from "@/components/rikishi/RikishiCarePanelSections";
import { StableCulturePanel } from "@/components/stable/StableCulturePanel";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { StableCultureDTO } from "@/presenters/projections/cultureProjections";

afterEach(cleanup);

function cultureProjection(): StableCultureDTO {
  return {
    heyaId: "h",
    dateLabel: "2026-01-02",
    rokuyo: { kind: "sensho", lunarLabel: "lunar 11/14" },
    nextTaianLabel: "2026-01-05",
    horoscopeTop: [{ sign: "capricorn", rank: 1, luckyColor: "black", luckyItem: "mirror" }],
    horoscopeBottom: { sign: "aries", rank: 12, luckyColor: "red", luckyItem: "chair" },
    policy: { observance: "casual", weeklyBudgetYen: 250000 },
    activeEffectCount: 1,
    yakudoshiWatch: [{ personId: "p", targetName: "Testyama", phase: "main", countedAge: 42 }],
    upcomingObservances: [
      {
        id: "obs1",
        kind: "taian_observance",
        recommendedEventKind: "omikuji",
        recommendedRitual: "omikuji",
        title: "Next Taian",
        description: "A favorable observance date",
        date: { year: 2026, month: 1, day: 5 },
        dateLabel: "2026-01-05",
        targetPersonId: "p",
      },
    ],
    aishoClimate: {
      pairCount: 0,
      climate: "mixed",
      summary: "No measured pairs",
      notablePairs: [],
      averageScore: 0,
      objectiveAbilityEffect: false,
    },
    scheduled: [],
    recentReadings: [],
  };
}

describe("cultural command components", () => {
  it("CulturalCareControls dispatches consultation, ritual, and Taian scheduling commands", () => {
    const world = MockFactory.createWorld({
      calendar: { year: 2026, month: 1, currentDay: 2, currentWeek: 1 },
    });
    const rikishi = mockRikishi("r", {
      personId: "p",
      heyaId: "h",
      shikona: "Testyama",
    });
    const sendCommand = vi.fn(() => true);
    render(
      <CulturalCareControls
        rikishi={rikishi}
        heyaId="h"
        funds={1_000_000}
        world={world}
        sendCommand={sendCommand}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Consult ·/ }));
    expect(sendCommand).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "CONSULT_URANAI",
        heyaId: "h",
        targetPersonId: "p",
        tradition: "western",
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /Perform ·/ }));
    expect(sendCommand).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "PERFORM_RITUAL",
        heyaId: "h",
        targetPersonId: "p",
        ritual: "omikuji",
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /Omikuji on Taian/ }));
    expect(sendCommand).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "SCHEDULE_CULTURAL_EVENT",
        heyaId: "h",
        targetPersonId: "p",
        eventKind: "omikuji",
      })
    );
  });

  it("disables paid controls honestly when funds cannot cover the action", () => {
    const rikishi = mockRikishi("r", { personId: "p", heyaId: "h" });
    render(
      <CulturalCareControls
        rikishi={rikishi}
        heyaId="h"
        funds={0}
        sendCommand={vi.fn(() => true)}
      />
    );
    expect((screen.getByRole("button", { name: /Consult ·/ }) as HTMLButtonElement).disabled).toBe(
      true
    );
    expect((screen.getByRole("button", { name: /Perform ·/ }) as HTMLButtonElement).disabled).toBe(
      true
    );
  });

  it("StableCulturePanel saves policy and schedules a targeted seasonal observance", () => {
    const onSavePolicy = vi.fn(() => true);
    const onScheduleObservance = vi.fn(() => true);
    render(
      <StableCulturePanel
        projection={cultureProjection()}
        onSavePolicy={onSavePolicy}
        onScheduleObservance={onScheduleObservance}
      />
    );

    fireEvent.change(screen.getByLabelText("Weekly cultural budget"), {
      target: { value: "125000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save policy" }));
    expect(onSavePolicy).toHaveBeenCalledWith({ observance: "casual", weeklyBudgetYen: 125000 });

    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    expect(onScheduleObservance).toHaveBeenCalledWith(
      expect.objectContaining({ id: "obs1", targetPersonId: "p" })
    );
    expect(screen.getByText("Fortune & Tradition")).toBeTruthy();
    expect(screen.getByText(/Yakudoshi watch/i)).toBeTruthy();
  });
});
