import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/engine/welfare/WelfareCalculations", () => ({
  calculateWeeklyWelfareDelta: vi.fn(() => ({ delta: 0, reasons: [] })),
  computeInjuryPressure: vi.fn(() => ({ pressure: 0, seriousCount: 0, negligenceCount: 0 })),
}));

vi.mock("@/engine/media/MediaService", () => ({
  generateGovernanceHeadline: vi.fn(() => ({ metadata: { source: "test" } })),
  snapshotMediaHeatForBasho: vi.fn(() => ({ heyaPressure: {}, mediaHeat: {} })),
}));

import { phase01_week_welfare } from "@/engine/tick/phases/phase01_week_welfare";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { makeMediaState } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  calculateWeeklyWelfareDelta,
  computeInjuryPressure,
} from "@/engine/welfare/WelfareCalculations";
import { MAX_MEDIA_PRESSURE, MEDIA_PRESSURE_WATCH } from "@/constants/engine/welfare";
import type { ComplianceState } from "@/engine/types/economy";
import { assertDefined } from "@tests/helpers/assertions";
import type { MediaState } from "@/engine/types/media";

describe("Phase 01: Week Welfare", () => {
  function createWorld(heyas: Heya[], mediaState?: Partial<MediaState>): WorldState {
    const heyaMap = new Map<string, Heya>();
    for (const h of heyas) heyaMap.set(h.id, h);
    return makeMockWorld({
      competition: {},
      heyas: heyaMap,
      calendar: { currentWeek: 1 },
      economy: {
        mediaState: makeMediaState(mediaState),
      },
    });
  }

  function createWelfareHeya(
    id: string,
    welfareRisk: number,
    complianceState: ComplianceState = "compliant"
  ): Heya {
    return makeMockHeya(id, {
      welfareState: {
        welfareRisk,
        activeDiet: "maintenance",
        complianceState,
        weeksInState: 0,
      },
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(calculateWeeklyWelfareDelta).mockReturnValue({ delta: 0, reasons: [] });
    vi.mocked(computeInjuryPressure).mockReturnValue({
      pressure: 0,
      seriousCount: 0,
      negligenceCount: 0,
    });
  });

  it("handles empty heyas map gracefully", () => {
    const world = createWorld([]);
    const impact = phase01_week_welfare(world);
    expect(impact.metadata?.source).toBe("phase01_week_welfare");
  });

  it("does not update mediaState when no pressure changes", () => {
    const heya = createWelfareHeya("h1", 10, "compliant");
    const world = createWorld([heya]);
    // delta=0, risk stays at 10, below watch threshold (45) → no pressure
    vi.mocked(calculateWeeklyWelfareDelta).mockReturnValue({ delta: 0, reasons: [] });

    const impact = phase01_week_welfare(world);
    expect(impact.economyUpdates?.mediaState).toBeUndefined();
  });

  it("applies media pressure changes to heyaPressure", () => {
    const heya = createWelfareHeya("h1", 10, "compliant");
    const world = createWorld([heya]);
    // delta=40 → risk becomes 50, above WATCH_THRESHOLD_WITHOUT_NEGLECT (45)
    vi.mocked(calculateWeeklyWelfareDelta).mockReturnValue({ delta: 40, reasons: ["test"] });
    vi.mocked(computeInjuryPressure).mockReturnValue({
      pressure: 0,
      seriousCount: 0,
      negligenceCount: 0,
    });

    const impact = phase01_week_welfare(world);
    const mediaState = assertDefined(impact.economyUpdates?.mediaState);
    expect(mediaState.heyaPressure["h1"]).toBe(MEDIA_PRESSURE_WATCH);
  });

  it("caps heyaPressure at MAX_MEDIA_PRESSURE", () => {
    const heya = createWelfareHeya("h1", 10, "compliant");
    const world = createWorld([heya], {
      heyaPressure: { h1: MAX_MEDIA_PRESSURE - 5 },
      mediaHeat: {},
      headlines: [],
    });
    // delta=40 → risk becomes 50, triggers watch → +15 pressure
    vi.mocked(calculateWeeklyWelfareDelta).mockReturnValue({ delta: 40, reasons: ["test"] });

    const impact = phase01_week_welfare(world);
    const mediaState = assertDefined(impact.economyUpdates?.mediaState);
    // (MAX_MEDIA_PRESSURE - 5) + 15 would exceed MAX_MEDIA_PRESSURE, should be capped
    expect(mediaState.heyaPressure["h1"]).toBe(MAX_MEDIA_PRESSURE);
  });

  it("accumulates pressure from multiple heyas", () => {
    const heya1 = createWelfareHeya("h1", 10, "compliant");
    const heya2 = createWelfareHeya("h2", 10, "compliant");
    const heya3 = createWelfareHeya("h3", 10, "compliant");
    const world = createWorld([heya1, heya2, heya3]);
    // All trigger watch transition
    vi.mocked(calculateWeeklyWelfareDelta).mockReturnValue({ delta: 40, reasons: ["test"] });

    const impact = phase01_week_welfare(world);
    const mediaState = assertDefined(impact.economyUpdates?.mediaState);
    expect(mediaState.heyaPressure["h1"]).toBe(MEDIA_PRESSURE_WATCH);
    expect(mediaState.heyaPressure["h2"]).toBe(MEDIA_PRESSURE_WATCH);
    expect(mediaState.heyaPressure["h3"]).toBe(MEDIA_PRESSURE_WATCH);
  });

  it("does not iterate inherited prototype properties on mediaPressureChanges", () => {
    const heya = createWelfareHeya("h1", 10, "compliant");
    const world = createWorld([heya]);
    vi.mocked(calculateWeeklyWelfareDelta).mockReturnValue({ delta: 40, reasons: ["test"] });

    const impact = phase01_week_welfare(world);
    const mediaState = assertDefined(impact.economyUpdates?.mediaState);
    // Only h1 should be in heyaPressure, no inherited keys
    const keys = Object.keys(mediaState.heyaPressure);
    expect(keys).toEqual(["h1"]);
  });
});
