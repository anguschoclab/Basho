import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { HeyaPreview } from "@/components/menu/HeyaPreview";
import type { Heya } from "@/engine/types/heya";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

function makeHeya(overrides: Parameters<typeof makeMockHeya>[1] = {}): Heya {
  return makeMockHeya("h1", { name: "TestHeya", statureBand: "new", ...overrides });
}

describe("HeyaPreview", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders null when no heya", () => {
    const { container } = render(
      <HeyaPreview
        heya={null}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        sekitoriCount={0}
        rosterWithAge={[]}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders stable name in header", () => {
    render(
      <HeyaPreview
        heya={makeHeya()}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        sekitoriCount={1}
        rosterWithAge={[]}
      />
    );
    expect(screen.getAllByText(/TestHeya/i).length).toBeGreaterThan(0);
  });

  it("calls onConfirm when inaugurate button clicked", () => {
    const onConfirm = vi.fn();
    render(
      <HeyaPreview
        heya={makeHeya()}
        onClose={vi.fn()}
        onConfirm={onConfirm}
        sekitoriCount={1}
        rosterWithAge={[]}
      />
    );
    const btn = screen.getByText(/Inaugurate/i);
    fireEvent.click(btn);
    expect(onConfirm).toHaveBeenCalledWith("h1");
  });

  it("renders the real foundedYear when present (V22-15)", () => {
    render(
      <HeyaPreview
        heya={makeHeya({ foundedYear: 1947 })}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        sekitoriCount={1}
        rosterWithAge={[]}
      />
    );
    expect(screen.queryByText(/Established 1947/)).not.toBeNull();
  });

  it("hides the Established row entirely when foundedYear is absent (V22-15)", () => {
    render(
      <HeyaPreview
        heya={makeHeya()}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        sekitoriCount={1}
        rosterWithAge={[]}
      />
    );
    // Never derive a founding year from the opaque id — "Established HY-3"
    // is fabricated chrome.
    expect(screen.queryByText(/Established/i)).toBeNull();
  });
});
