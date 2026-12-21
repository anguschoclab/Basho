import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SponsorDrawCard } from "@/components/economy/SponsorDrawCard";
import { MarketListingTab } from "@/components/myoseki/MyosekiMarketSections";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/index";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { SortDirection } from "@/lib/sortUtils";
import type { MyosekiStock } from "@/engine/types/myoseki";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("economy rikishi identity links", () => {
  it("SponsorDrawCard links avatar and shikona for a real rikishi", () => {
    const rikishi = mockRikishi("r1", { shikona: "Aobajo" });
    render(<SponsorDrawCard topEarners={[rikishi]} />);

    const link = screen.getByRole("link", { name: /Aobajo/ });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });

  it("SponsorDrawCard renders plain content instead of a dead link when the rikishi is missing", () => {
    render(<SponsorDrawCard topEarners={[malformedInput<Rikishi>(undefined, "component must not crash on sparse earner rows")]} />);

    expect(screen.queryByRole("link")).toBeNull();
    expect(document.body.innerHTML).not.toContain("/rikishi/");
  });
});

describe("myoseki mixed-owner identity links", () => {
  function marketWithOwner(ownerId: string) {
    const world = MockFactory.createWorld();
    world.rikishi.set("r1", mockRikishi("r1", { shikona: "Aobajo" }));
    const stock: MyosekiStock = {
      id: "stock1",
      name: "Test Stock",
      prestigeTier: "respected",
      ownerId,
      holderId: ownerId,
      status: "available",
      askingPrice: 1000,
    };
    return {
      world,
      availableStocks: [stock],
      leasedStocks: [],
      stocks: [stock],
      myStocks: [],
      market: undefined,
      sortKey: "name",
      sortOrder: "asc" as SortDirection,
      playerFunds: 999999,
      playerHeya: null,
      handleBuy: vi.fn(),
      handleLease: vi.fn(),
      handleListForSale: vi.fn(),
      handleEndLease: vi.fn(),
      setSortKey: vi.fn(),
      setSortOrder: vi.fn(),
    };
  }

  it("links the owner name when the owner is a real rikishi", () => {
    render(<MarketListingTab market={marketWithOwner("r1")} />);
    expect(screen.getByRole("link", { name: "Aobajo" }).getAttribute("href")).toBe("/rikishi/r1");
  });

  it("does not use a rikishi route for JSA ownership", () => {
    render(<MarketListingTab market={marketWithOwner("JSA")} />);
    expect(screen.getByText("Sumo Association")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Sumo Association|JSA/ })).toBeNull();
  });
});
