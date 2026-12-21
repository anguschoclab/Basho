import { render, screen, cleanup, act } from "@testing-library/react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { BanzukeReveal } from "@/components/banzuke/BanzukeReveal";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

// RikishiName uses TanStack Router Link — render it as plain text here.
vi.mock("@/components/shared/ClickableName", () => ({
  RikishiName: ({ name }: { name: string }) => <span>{name}</span>,
}));

const FABRICATED_NAMES = ["Hakuho", "Terunofuji", "Asanoyama"];

describe("BanzukeReveal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders the real rank-change entries it is given", () => {
    render(
      <BanzukeReveal
        onComplete={vi.fn()}
        entries={[
          {
            id: "r1",
            shikona: "Testoyama",
            oldRank: "Maegashira 5",
            newRank: "Sekiwake",
            change: "up",
          },
        ]}
      />
    );
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByText("Testoyama")).not.toBeNull();
    expect(screen.queryByText("Maegashira 5")).not.toBeNull();
    expect(screen.queryByText("Sekiwake")).not.toBeNull();
  });

  it("never renders fabricated wrestler names when there are no real entries", () => {
    const onComplete = vi.fn();
    const { container } = render(<BanzukeReveal onComplete={onComplete} entries={[]} />);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    for (const name of FABRICATED_NAMES) {
      expect(container.textContent).not.toContain(name);
    }
    // An empty reveal must not hang — it should complete promptly.
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
