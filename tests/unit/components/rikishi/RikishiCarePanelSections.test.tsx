import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CareControls } from "@/components/rikishi/RikishiCarePanelSections";
import { toast } from "sonner";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

vi.mock("sonner", () => ({
  toast: { success: vi.fn() },
}));

describe("CareControls command acknowledgement", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("does not toast a physio booking when the command is dropped", () => {
    const rikishi = MockFactory.createRikishi("r-care", { shikona: "CareTest" });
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
    const rikishi = MockFactory.createRikishi("r-care", { shikona: "CareTest" });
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
