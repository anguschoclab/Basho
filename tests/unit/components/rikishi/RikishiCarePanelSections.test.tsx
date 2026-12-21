import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CareControls, CulturalCareControls } from "@/components/rikishi/RikishiCarePanelSections";
import { toast } from "sonner";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { EngineCommand } from "@/presenters/types";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("CareControls command acknowledgement", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("does not toast a physio booking when the command is dropped", () => {
    const rikishi = mockRikishi("r-care", { shikona: "CareTest" });
    const sendCommand = vi.fn(() => false);
    render(
      <CareControls
        rikishi={rikishi}
        injured={true}
        physioAffordable={true}
        sendCommand={sendCommand}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /physio session/i }));
    expect(sendCommand).toHaveBeenCalledWith({ type: "BUY_PHYSIO", rikishiId: rikishi.id });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("toasts a physio booking only when the command is accepted", () => {
    const rikishi = mockRikishi("r-care", { shikona: "CareTest" });
    const sendCommand = vi.fn(() => true);
    render(
      <CareControls
        rikishi={rikishi}
        injured={true}
        physioAffordable={true}
        sendCommand={sendCommand}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /physio session/i }));
    expect(toast.success).toHaveBeenCalledWith(`Physio booked for ${rikishi.shikona}`);
  });
});

describe("CulturalCareControls worker commands", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("sends a paid consultation for the rikishi canonical person", () => {
    const rikishi = mockRikishi("r-culture", {
      shikona: "CultureTest",
      personId: "p-culture",
    });
    const world = MockFactory.createWorld();
    const sendCommand = vi.fn((_: EngineCommand) => true);
    render(
      <CulturalCareControls
        rikishi={rikishi}
        heyaId="h1"
        funds={1_000_000}
        world={world}
        sendCommand={sendCommand}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Consult ·/i }));
    expect(sendCommand).toHaveBeenCalledWith({
      type: "CONSULT_URANAI",
      heyaId: "h1",
      targetPersonId: "p-culture",
      tradition: "western",
    });
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("schedules omikuji on a future validated Taian date", () => {
    const rikishi = mockRikishi("r-culture", {
      shikona: "CultureTest",
      personId: "p-culture",
    });
    const world = MockFactory.createWorld();
    const sendCommand = vi.fn((_: EngineCommand) => true);
    render(
      <CulturalCareControls
        rikishi={rikishi}
        heyaId="h1"
        funds={1_000_000}
        world={world}
        sendCommand={sendCommand}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Omikuji on Taian/i }));
    const cmd = sendCommand.mock.calls[0][0];
    if (cmd.type !== "SCHEDULE_CULTURAL_EVENT") throw new Error(`unexpected command ${cmd.type}`);
    expect(cmd.eventKind).toBe("omikuji");
    expect(cmd.date.year).toBeGreaterThanOrEqual(world.calendar?.year ?? 0);
    expect(cmd.date.month).toBeGreaterThanOrEqual(1);
    expect(cmd.date.day).toBeGreaterThanOrEqual(1);
  });
});
