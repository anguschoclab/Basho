import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React from "react";
import { HistoryDashboard } from "@/pages/HistoryDashboard";
import * as GameContext from "@/state/game/useGame";
import type { WorldState } from "@/engine/types/world";

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="app-layout">{children}</div>
  ),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title, lede }: { title: string; lede?: string }) => (
    <header data-testid="page-header">
      <h1>{title}</h1>
      {lede && <p>{lede}</p>}
    </header>
  ),
}));

vi.mock("@/presenters/selectors", () => ({
  selectRetiredRikishi: vi.fn(() => []),
  selectWorldRecords: vi.fn((world: WorldState) => world.history?.records),
}));

vi.mock("@/components/ui/tabs", () => {
  const TabsContext = React.createContext({ value: "", onValueChange: (_v: string) => {} });

  const Tabs = ({ value: initialValue, onValueChange, children, ...props }: { value?: string; onValueChange?: (v: string) => void; children?: React.ReactNode } & React.HTMLAttributes<HTMLElement>) => {
    const [value, setValue] = React.useState(initialValue ?? "");
    const handleChange = (v: string) => {
      setValue(v);
      onValueChange?.(v);
    };
    return React.createElement(
      TabsContext.Provider,
      { value: { value, onValueChange: handleChange } },
      React.createElement("div", props, children)
    );
  };

  const TabsList = ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) =>
    React.createElement("div", { role: "tablist", ...props }, children);

  const TabsTrigger = ({ value, children, ...props }: { value: string; children?: React.ReactNode } & Record<string, unknown>) => {
    const ctx = React.use(TabsContext);
    return React.createElement(
      "button",
      {
        role: "tab",
        "data-value": value,
        "data-state": ctx.value === value ? "active" : "inactive",
        onClick: () => ctx.onValueChange(value),
        ...props,
      },
      children
    );
  };

  const TabsContent = ({ value, children, ...props }: { value?: unknown; children?: React.ReactNode } & Record<string, unknown>) => {
    const ctx = React.use(TabsContext);
    if (ctx.value !== value) return null;
    return React.createElement(
      "div",
      { role: "tabpanel", "data-value": value, ...props },
      children
    );
  };

  return { Tabs, TabsList, TabsTrigger, TabsContent };
});

import { selectRetiredRikishi } from "@/presenters/selectors";
import { retiredSummary } from "@tests/helpers/retiredSummary";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rank } from "@/engine/types/banzuke";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

// ── Helpers ────────────────────────────────────────────────

function makeRecordEntry(rikishiId: string, shikona: string, value: number) {
  return { rikishiId, shikona, value, achievedDate: { year: 2024, month: 1 } };
}

function makeRikishi(id: string, shikona: string, heyaId: string, rank?: Rank) {
  // Full union-member fixture; the undefined-rank case is legacy archive data
  // (rank is required on Rikishi but pre-migration saves may lack it).
  return mockRikishi(id, {
    shikona,
    heyaId,
    ...(rank !== undefined
      ? { rank }
      : { rank: malformedInput<Rank>(undefined, "legacy archive: pre-migration retired rikishi missing rank") }),
  });
}

function makeTenure(
  generation: number,
  name: string,
  startYear: number,
  endYear?: number,
  sekitoriCount?: number,
  titlesWon?: number
) {
  return {
    generation,
    name,
    startYear,
    endYear,
    achievements:
      sekitoriCount !== undefined || titlesWon !== undefined
        ? { sekitoriCount, titlesWon }
        : undefined,
  };
}

function makeHeya(id: string, name: string, nameJa?: string, lineage: unknown[] = []) {
  return { id, name, nameJa, lineage };
}

function makeWorld(
  overrides: {
    records?: { allTime: Record<string, unknown[]> };
    history?: Record<string, unknown>;
  } & Record<string, unknown> = {}
) {
  const { records: recordsOverride, history: historyOverride, ...worldOverrides } = overrides;
  const defaultRecords = {
    allTime: {
      careerWins: [],
      makuuchiWins: [],
      yusho: [],
      consecutiveYusho: [],
      kinboshi: [],
    },
  };
  const history: {
    ledger: unknown[];
    records: { allTime: Record<string, unknown[]> } | undefined;
  } & Record<string, unknown> = {
    ledger: [],
    records: defaultRecords,
    ...(historyOverride ?? {}),
  };
  if (Object.prototype.hasOwnProperty.call(overrides, "records")) {
    history.records = recordsOverride;
  }
  return {
    heyas: new Map(),
    historicalRikishi: new Map(),
    ...worldOverrides,
    history,
  };
}

function mockUseGame(world: unknown) {
  vi.spyOn(GameContext, "useGame").mockReturnValue(malformedInput<ReturnType<typeof GameContext.useGame>>(
      {
    state: { world },
  },
      "page test mocks only the GameContext channels the page consumes"
    ));
}

// ── Tests ──────────────────────────────────────────────────

describe("HistoryDashboard — no world", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders Museum Unavailable card when world is null", () => {
    mockUseGame(null);
    render(<HistoryDashboard />);
    expect(screen.getByText("Museum Unavailable")).toBeTruthy();
    expect(screen.getByText("No world loaded. Start a game to explore the archives.")).toBeTruthy();
    expect(screen.queryByText("Museum of Sumo")).toBeNull();
  });
});

describe("HistoryDashboard — Records tab", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders PageHeader with correct title and lede when world is loaded", () => {
    mockUseGame(makeWorld());
    render(<HistoryDashboard />);
    expect(screen.getByText("Museum of Sumo")).toBeTruthy();
    expect(
      screen.getByText(
        "Preserving the legacy of the Dohyo — records, stables, and the history of the world."
      )
    ).toBeTruthy();
  });

  it("renders all 4 leaderboard category cards by name", () => {
    mockUseGame(makeWorld());
    render(<HistoryDashboard />);
    expect(screen.getByText("All-Time Wins")).toBeTruthy();
    expect(screen.getByText("Top Division Yusho")).toBeTruthy();
    expect(screen.getByText("Consecutive Wins")).toBeTruthy();
    expect(screen.getByText("Kinboshi Collectors")).toBeTruthy();
  });

  it("shows empty state message when all record categories are empty", () => {
    mockUseGame(makeWorld({ records: undefined }));
    render(<HistoryDashboard />);
    const empty = screen.getAllByText("No records yet recorded...");
    expect(empty).toHaveLength(10);
  });

  it("shows empty state for individual empty categories while displaying populated ones", () => {
    mockUseGame(
      makeWorld({
        records: {
          allTime: {
            careerWins: [
              makeRecordEntry("r1", "Hakuho", 1044),
              makeRecordEntry("r2", "Kakuryu", 800),
            ],
            makuuchiWins: [],
            yusho: [],
            consecutiveYusho: [],
            kinboshi: [],
          },
        },
      })
    );
    render(<HistoryDashboard />);
    expect(screen.getByText("Hakuho")).toBeTruthy();
    expect(screen.getByText("Kakuryu")).toBeTruthy();
    const empty = screen.getAllByText("No records yet recorded...");
    expect(empty).toHaveLength(9);
  });

  it("renders record entry shikona and value badge", () => {
    mockUseGame(
      makeWorld({
        records: {
          allTime: {
            careerWins: [makeRecordEntry("r1", "Hakuho", 1044)],
            makuuchiWins: [],
            yusho: [],
            consecutiveYusho: [],
            kinboshi: [],
          },
        },
      })
    );
    render(<HistoryDashboard />);
    expect(screen.getByText("Hakuho")).toBeTruthy();
    expect(screen.getByText("1044")).toBeTruthy();
  });

  it("caps leaderboard display at top 5 entries", () => {
    const entries = Array.from({ length: 7 }, (_, i) =>
      makeRecordEntry(`r${i}`, `R${i + 1}`, 100 - i)
    );
    mockUseGame(
      makeWorld({
        records: {
          allTime: {
            careerWins: entries,
            makuuchiWins: [],
            yusho: [],
            consecutiveYusho: [],
            kinboshi: [],
          },
        },
      })
    );
    render(<HistoryDashboard />);
    for (let i = 1; i <= 5; i++) expect(screen.getAllByText(`R${i}`).length).toBeGreaterThan(0);
    expect(screen.queryByText("R6")).toBeNull();
    expect(screen.queryByText("R7")).toBeNull();
  });

  it("renders exactly 5 entries when 5 are provided", () => {
    const entries = Array.from({ length: 5 }, (_, i) =>
      makeRecordEntry(`r${i}`, `R${i + 1}`, 100 - i)
    );
    mockUseGame(
      makeWorld({
        records: {
          allTime: {
            careerWins: entries,
            makuuchiWins: [],
            yusho: [],
            consecutiveYusho: [],
            kinboshi: [],
          },
        },
      })
    );
    render(<HistoryDashboard />);
    for (let i = 1; i <= 5; i++) expect(screen.getAllByText(`R${i}`).length).toBeGreaterThan(0);
  });

  it("handles duplicate rikishiId entries without key collisions", () => {
    mockUseGame(
      makeWorld({
        records: {
          allTime: {
            careerWins: [],
            makuuchiWins: [],
            yusho: [makeRecordEntry("r1", "Hakuho I", 10), makeRecordEntry("r1", "Hakuho II", 8)],
            consecutiveYusho: [],
            kinboshi: [],
          },
        },
      })
    );
    render(<HistoryDashboard />);
    expect(screen.getByText("Hakuho I")).toBeTruthy();
    expect(screen.getByText("Hakuho II")).toBeTruthy();
  });
});

describe("HistoryDashboard — Stables tab", () => {
  beforeEach(() => vi.clearAllMocks());

  it("switches to Stables tab on trigger click", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Kokonoe")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("Stable Lineages")).toBeTruthy();
    expect(screen.getByText("Retired Legends")).toBeTruthy();
  });

  it("renders heya nameJa when available", () => {
    // The Stables section lists only heyas WITH ledger entries — a tenure is
    // required for the card to render (lineage-coverage commit).
    mockUseGame(
      makeWorld({
        heyas: new Map([
          ["h1", makeHeya("h1", "Kokonoe", "九重部屋", [makeTenure(1, "Kokonoe", 1967)])],
        ]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("九重部屋")).toBeTruthy();
  });

  it("falls back to heya.name when nameJa is absent", () => {
    mockUseGame(
      makeWorld({
        heyas: new Map([
          ["h1", makeHeya("h1", "Kokonoe", undefined, [makeTenure(1, "Kokonoe", 1967)])],
        ]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    // The tenure inside the card carries the same label — assert at least
    // one render rather than getByText uniqueness.
    expect(screen.getAllByText("Kokonoe").length).toBeGreaterThanOrEqual(1);
  });

  it("renders lineage tenure cards with generation, name, and year range", () => {
    mockUseGame(
      makeWorld({
        heyas: new Map([
          [
            "h1",
            makeHeya("h1", "Chiganoura", undefined, [
              makeTenure(1, "Chiganoura", 1950, 1980, 3, 2),
              makeTenure(2, "Chiganoura II", 1980, undefined, 1, 0),
            ]),
          ],
        ]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("Generation 1")).toBeTruthy();
    expect(screen.getByText("Generation 2")).toBeTruthy();
    expect(screen.getAllByText("Chiganoura").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Chiganoura II")).toBeTruthy();
    expect(screen.getByText("1950 — 1980")).toBeTruthy();
    expect(screen.getByText("1980 — Present")).toBeTruthy();
  });

  it("renders 0 for missing tenure achievements", () => {
    mockUseGame(
      makeWorld({
        heyas: new Map([
          ["h1", makeHeya("h1", "Test", undefined, [makeTenure(1, "Test", 2000, 2010)])],
        ]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    const sekitori = screen.getByText("Sekitori:");
    expect(sekitori.parentElement?.textContent).toContain("0");
    const titles = screen.getByText("Titles:");
    expect(titles.parentElement?.textContent).toContain("0");
  });

  it("renders 0 for partial tenure achievements (sekitoriCount present, titlesWon missing)", () => {
    mockUseGame(
      makeWorld({
        heyas: new Map([
          [
            "h1",
            makeHeya("h1", "Test", undefined, [makeTenure(1, "Test", 2000, 2010, 5, undefined)]),
          ],
        ]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    const sekitori = screen.getByText("Sekitori:");
    expect(sekitori.parentElement?.textContent).toContain("5");
    const titles = screen.getByText("Titles:");
    expect(titles.parentElement?.textContent).toContain("0");
  });

  it("renders empty heya with no lineage gracefully", () => {
    // Lineage-less heyas are filtered OUT of the Stable Lineages section —
    // graceful = the section renders without a card and without crashing.
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Empty")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("Stable Lineages")).toBeTruthy();
    expect(screen.queryByText("Empty")).toBeNull();
    expect(screen.queryByText(/Generation/)).toBeNull();
  });

  it("renders retired legends with shikona, rank, and heya name", () => {
    mockUseGame(
      makeWorld({
        heyas: new Map([["h1", makeHeya("h1", "Miyagino")]]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Hakuho", "h1", "yokozuna"),
      makeRikishi("r2", "Kakuryu", "h1", "yokozuna"),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("Hakuho")).toBeTruthy();
    expect(screen.getByText("Kakuryu")).toBeTruthy();
    expect(screen.getAllByText("yokozuna").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Miyagino").length).toBeGreaterThanOrEqual(1);
  });

  it("shows — for retired rikishi with no rank", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Unknown", "h1", undefined),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("falls back to raw heyaId when heya not found in heyas map", () => {
    mockUseGame(makeWorld({ heyas: new Map() }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Test", "missing-heya", "ozeki"),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("missing-heya")).toBeTruthy();
  });

  it("resolves distinct heya names per rikishi via lookup (multi-heya)", () => {
    mockUseGame(
      makeWorld({
        heyas: new Map([
          ["h1", makeHeya("h1", "Miyagino")],
          ["h2", makeHeya("h2", "Kokonoe")],
          ["h3", makeHeya("h3", "Tatsunami")],
        ]),
      })
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Hakuho", "h1", "yokozuna"),
      makeRikishi("r2", "Kakuryu", "h2", "yokozuna"),
      makeRikishi("r3", "Tochinoshin", "h3", "sekiwake"),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    // Each retired card shows its own heya name — catches a lookup that
    // returns the wrong heya (e.g. always-first or always-undefined).
    expect(screen.getAllByText("Miyagino").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Kokonoe").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Tatsunami").length).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when no retired rikishi exist", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("No retirements on record yet.")).toBeTruthy();
  });

  it("caps retired legends at 40 entries", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    const retired = Array.from({ length: 45 }, (_, i) =>
      makeRikishi(`r${i}`, `R${String(i).padStart(2, "0")}`, "h1", "yokozuna")
    );
    vi.mocked(selectRetiredRikishi).mockReturnValue(retired);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    for (let i = 0; i <= 39; i++)
      expect(screen.getAllByText(`R${String(i).padStart(2, "0")}`).length).toBeGreaterThan(0);
    for (let i = 40; i <= 44; i++)
      expect(screen.queryByText(`R${String(i).padStart(2, "0")}`)).toBeNull();
  });
});

describe("HistoryDashboard — tab switching", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Records tab is active by default and Stables content is not rendered", () => {
    mockUseGame(makeWorld());
    render(<HistoryDashboard />);
    expect(screen.getByText("All-Time Wins")).toBeTruthy();
    expect(screen.queryByText("Stable Lineages")).toBeNull();
  });

  it("switches back to Records tab from Stables tab", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByText("Stable Lineages")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Records" }));
    expect(screen.getByText("All-Time Wins")).toBeTruthy();
    expect(screen.queryByText("Stable Lineages")).toBeNull();
  });
});

// ── Retired Legends sorting tests ─────────────────────────────

const STORAGE_KEY = "basho_sort_retired_legends";

function getRetiredNames(): string[] {
  const names = document.querySelectorAll(".font-display.font-semibold.text-sm");
  return Array.from(names).map((el) => el.textContent ?? "");
}

describe("HistoryDashboard — Retired Legends sorting", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders a SortMenu control on Stables tab", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sorting by name ascending reorders alphabetically", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Charlie", "h1", "yokozuna"),
      makeRikishi("r2", "Alpha", "h1", "ozeki"),
      makeRikishi("r3", "Bravo", "h1", "sekiwake"),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Name");
    fireEvent.click(elements[elements.length - 1]);
    const order = getRetiredNames();
    expect(order).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("sorting by rank ascending", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Charlie", "h1", "maegashira"),
      makeRikishi("r2", "Alpha", "h1", "yokozuna"),
      makeRikishi("r3", "Bravo", "h1", "ozeki"),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Rank");
    fireEvent.click(elements[elements.length - 1]);
    const order = getRetiredNames();
    // asc rank: yokozuna(1), ozeki(2), maegashira(5) → Alpha, Bravo, Charlie
    expect(order).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("persists sort state to localStorage", () => {
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([makeRikishi("r1", "Alpha", "h1", "yokozuna")]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Rank");
    fireEvent.click(elements[elements.length - 1]);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.key).toBe("rank");
    expect(stored.order).toBe("asc");
  });

  it("restores sort state from localStorage on init", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: "name", order: "desc" }));
    mockUseGame(makeWorld({ heyas: new Map([["h1", makeHeya("h1", "Test")]]) }));
    vi.mocked(selectRetiredRikishi).mockReturnValue([
      makeRikishi("r1", "Charlie", "h1", "yokozuna"),
      makeRikishi("r2", "Alpha", "h1", "ozeki"),
      makeRikishi("r3", "Bravo", "h1", "sekiwake"),
    ]);
    render(<HistoryDashboard />);
    fireEvent.click(screen.getByRole("tab", { name: "Stables" }));
    const order = getRetiredNames();
    // desc name: Charlie, Bravo, Alpha
    expect(order).toEqual(["Charlie", "Bravo", "Alpha"]);
  });
});

describe("HistoryDashboard — rikishi identity navigation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("links retired record holders using active+historical identity resolution", () => {
    const world = makeWorld({
      records: {
        allTime: {
          careerWins: [makeRecordEntry("retired-r1", "Aobajo", 500)],
          makuuchiWins: [],
          yusho: [],
          consecutiveYusho: [],
          kinboshi: [],
        },
      },
    });
    world.historicalRikishi.set(
      "retired-r1",
      retiredSummary("retired-r1", { shikona: "Aobajo" })
    );
    mockUseGame(world);

    render(<HistoryDashboard />);
    const link = screen.getByRole("link", { name: /Aobajo/ });
    expect(link.getAttribute("href")).toBe("/rikishi/retired-r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });
});
