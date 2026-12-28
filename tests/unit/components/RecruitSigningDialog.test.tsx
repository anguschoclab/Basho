import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RecruitSigningDialog } from "@/components/recruitment/RecruitSigningDialog";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

const baseCandidate = {
  candidateId: "cand-1",
  shikona: "Testuzan",
  nationality: "Mongolia",
  poolType: "foreign",
  visibilityBand: "public",
};

function renderDialog(props: Partial<Parameters<typeof RecruitSigningDialog>[0]> = {}) {
  return render(
    <RecruitSigningDialog
      open
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
      candidate={baseCandidate}
      playerHeyaName="Testgawa"
      {...props}
    />
  );
}

describe("DF2 — offer-time trainee transparency", () => {
  it("previews trainee queueing when a foreign candidate is offered with the slot occupied", () => {
    renderDialog({ foreignSlotFull: true });
    const notice = screen.getByTestId("trainee-queue-notice");
    expect(notice.textContent).toMatch(/trainee/i);
    expect(notice.textContent).toMatch(/half/i);
  });

  it("mentions the queue depth when trainees are already waiting", () => {
    renderDialog({ foreignSlotFull: true, traineeQueueDepth: 2 });
    const notice = screen.getByTestId("trainee-queue-notice");
    expect(notice.textContent).toMatch(/2/);
  });

  it("shows no trainee notice when the slot is open", () => {
    renderDialog({ foreignSlotFull: false });
    expect(screen.queryByTestId("trainee-queue-notice")).toBeNull();
  });

  it("shows no trainee notice for Japanese candidates even with the slot full", () => {
    renderDialog({
      foreignSlotFull: true,
      candidate: { ...baseCandidate, nationality: "Japan", poolType: "high_school" },
    });
    expect(screen.queryByTestId("trainee-queue-notice")).toBeNull();
  });

  it("shows no trainee notice for dual-citizen candidates", () => {
    renderDialog({
      foreignSlotFull: true,
      candidate: { ...baseCandidate, dualCitizen: true },
    });
    expect(screen.queryByTestId("trainee-queue-notice")).toBeNull();
  });
});
