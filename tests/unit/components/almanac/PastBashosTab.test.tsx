import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { PastBashosTab } from "@/components/almanac/AlmanacTabs";
import type { BashoResult } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: any) =>
    React.createElement("a", { href: to, ...props }, children),
}));

function makeBashoResult(overrides: Partial<BashoResult> = {}): BashoResult {
  return {
    id: "br-1",
    year: 2026,
    bashoNumber: 1,
    bashoName: "hatsu",
    yusho: "r-winner",
    junYusho: [],
    prizes: { yushoAmount: 10_000_000, specialPrizes: 0 },
    ...overrides,
  } as BashoResult;
}

function worldWith(history: BashoResult[]): WorldState {
  return MockFactory.createWorld({ history });
}

describe("PastBashosTab — no fabricated chrome (V22-14)", () => {
  afterEach(() => cleanup());

  it("does not render a fabricated attendance stat on historical basho cards", () => {
    render(<PastBashosTab world={worldWith([makeBashoResult()])} />);
    // BashoResult carries no attendance data — any "Attendance" cell is an
    // invented stat dressed as recorded fact.
    expect(screen.queryByText(/Attendance/i)).toBeNull();
    expect(screen.queryByText(/Full House/i)).toBeNull();
  });

  it("still renders the real recorded facts (basho name, year, yūshō winner)", () => {
    render(<PastBashosTab world={worldWith([makeBashoResult()])} />);
    expect(screen.getByText(/hatsu 2026/i)).toBeDefined();
    expect(screen.getByText(/Yūshō Winner/i)).toBeDefined();
  });

  it("renders the empty state when no bashos are recorded", () => {
    render(<PastBashosTab world={worldWith([])} />);
    expect(screen.getByText(/No tournaments have been completed yet/i)).toBeDefined();
  });
});
