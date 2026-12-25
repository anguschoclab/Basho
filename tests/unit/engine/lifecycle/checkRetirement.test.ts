import { describe, it, expect, vi, beforeEach } from "vitest";
import { checkRetirement, bashoProb } from "@/engine/lifecycle/retirementCheck";
import { RETIREMENT_STALL_PROB, RETIREMENT_CEILING_PROB, RETIREMENT_FALLEN_PROB, RETIREMENT_PROB_STAGNANT } from "@/constants/engine/career";
import { DROPOUT_PROB } from "@/constants/engine/illness";
import { createRikishiFixture, mockCareerSnapshot } from "@tests/helpers/utils/factoryCore";
import * as rngModule from "@/engine/core/rng";

vi.mock("@/engine/core/rng", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/engine/core/rng")>();
  return {
    ...actual,
    rngFromSeed: vi.fn(),
    rngForWorld: vi.fn(),
  };
});

function controlledRng(nextValue: number, boolValue: boolean) {
  const rng = new rngModule.SeededRNG("controlled-test-rng");
  vi.spyOn(rng, "next").mockReturnValue(nextValue);
  // Assertions reference the spy directly — extracting rng.bool would be an
  // unbound method reference (typescript/unbound-method).
  const boolSpy = vi.spyOn(rng, "bool").mockReturnValue(boolValue);
  return { rng, boolSpy };
}

describe("checkRetirement", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("should return 'Mandatory Age Retirement' if age >= 45", () => {
    const rikishi = createRikishiFixture("r1", { birthYear: 1970 }); // 2025 - 1970 = 55
    const { rng: mockRng, boolSpy } = controlledRng(0, false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed", 1);
    expect(result).toBe("Mandatory Age Retirement");
  });

  it("should return 'Career-Ending Injury' if injured and severity > 90", () => {
    const rikishi = createRikishiFixture("r2", {
      birthYear: 2000, // Age 25
      injured: true,
      injuryWeeksRemaining: 21,
      injuryStatus: {
        type: "fracture",
        isInjured: true,
        severity: "serious",
        weeksRemaining: 21,
      },
    });
    const { rng: mockRng, boolSpy } = controlledRng(0, false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed", 1);
    expect(result).toBe("Career-Ending Injury");
  });

  it("should return 'Age & Fatigue' based on natural aging curve probability", () => {
    const rikishi = createRikishiFixture("r3", { birthYear: 1985 }); // Age 40. Annual hazard: (40 - 34) * 0.1 = 0.6
    // rng.next() returns a value below the per-evaluation conversion bashoProb(0.6) ≈ 0.0175
    const { rng: mockRng, boolSpy } = controlledRng(0.001, false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed", 1);
    expect(result).toBe("Age & Fatigue");
  });

  it("should return 'Lack of Performance' if rank is jonokuchi, age > 25, and rng bool is true", () => {
    const rikishi = createRikishiFixture("r4", {
      birthYear: 1995, // Age 30
      rank: "jonokuchi",
    });
    // rng.next() returns > base chance, rng.bool(0.3) returns true
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed", 1);

    expect(rngModule.rngFromSeed).toHaveBeenCalledWith(
      "test-seed",
      "lifecycle",
      "retirement::r4::2025::1"
    );
    expect(boolSpy).toHaveBeenCalledWith(bashoProb(RETIREMENT_PROB_STAGNANT));
    expect(result).toBe("Lack of Performance");
  });

  it("should return null for young, healthy, high rank rikishi", () => {
    const rikishi = createRikishiFixture("r5", {
      birthYear: 2005, // Age 20
      rank: "maegashira",
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed", 1);
    expect(result).toBeNull();
  });

  it("should retire a never-rose stalled prospect under 28 when the pressure roll fires", () => {
    // Age 22, lifetime peak jonidan, a full season of losing jonidan records —
    // the under-28 gate must not shield a washout career.
    const rikishi = createRikishiFixture("r-stall", {
      birthYear: 2003,
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "jonidan", wins: 2, losses: 5 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBe("Lower-Division Stagnation");
    expect(boolSpy).toHaveBeenCalledWith(bashoProb(RETIREMENT_STALL_PROB));
  });

  it("should not stall-retire a former makushita man on a slump season", () => {
    // Age 23 stuck in jonidan but careerPeakDivision is makushita — a demoted
    // veteran in a slump, not a washout: the stall check must pass him over
    // and the under-28 gate then returns null.
    const rikishi = createRikishiFixture("r-slump", {
      birthYear: 2002,
      division: "jonidan",
      careerPeakDivision: "makushita",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "jonidan", wins: 1, losses: 6 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("should not stall-retire a stalled prospect under 21", () => {
    const rikishi = createRikishiFixture("r-too-young", {
      birthYear: 2005, // Age 20
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "jonidan", wins: 0, losses: 7 })
      ),
    });
    // bool → false: the AA16 youth-dropout roll misses, so the flow reaches
    // the stall gate — which must still spare a prospect under STALL_MIN_AGE.
    const { rng: mockRng, boolSpy } = controlledRng(0.9, false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("should not stall-retire a prospect with a winning recent basho", () => {
    // One kachi-koshi in the window breaks the stall streak — he is
    // progressing, not washing out.
    const rikishi = createRikishiFixture("r-progressing", {
      birthYear: 2003,
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: [
        ...Array.from({ length: 5 }, () =>
          mockCareerSnapshot({ division: "jonidan", wins: 2, losses: 5 })
        ),
        mockCareerSnapshot({ division: "jonidan", wins: 5, losses: 2 }),
      ],
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("should ceiling-retire a never-salaried makushita veteran past 30 on a losing season", () => {
    // Age 31, lifetime peak makushita (never earned a juryo salary), a full
    // losing season in the unsalaried tiers — the proven-ceiling channel.
    const rikishi = createRikishiFixture("r-ceiling", {
      birthYear: 1994,
      division: "makushita",
      careerPeakDivision: "makushita",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "makushita", wins: 3, losses: 4 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBe("Career Ceiling (unsalaried veteran)");
    expect(boolSpy).toHaveBeenCalledWith(bashoProb(RETIREMENT_CEILING_PROB));
  });

  it("ceiling fires on an aggregate-losing season even with one winning basho (W5.2 semantics alignment)", () => {
    // Semantics alignment pin: the stall channel already uses aggregate-season
    // evaluation ("deep-band stall fires on a .500 aggregate season") while the
    // ceiling channel required every one of the 6 window basho to be
    // individually losing — a ~(0.5)^6 ≈ 1.6% exposure gauntlet that left the
    // channel near-dead (0.20%/yr vs the unsalaried-veteran churn it models).
    // This fixture: five losing basho + one clearly winning basho — aggregate
    // losing season. Every-basho semantics: null. Aggregate semantics: fires.
    const history = [
      ...Array.from({ length: 5 }, () => mockCareerSnapshot({ division: "makushita", wins: 3, losses: 4 })),
      mockCareerSnapshot({ division: "makushita", wins: 6, losses: 1 }),
    ];
    const rikishi = createRikishiFixture("r-ceiling-agg", {
      birthYear: 1994, // Age 31 at 2025
      division: "makushita",
      careerPeakDivision: "makushita",
      careerHistory: history,
    });
    const { rng: mockRng } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBe("Career Ceiling (unsalaried veteran)");
  });

  it("ceiling does NOT fire on an aggregate-winning season", () => {
    const history = [
      ...Array.from({ length: 5 }, () => mockCareerSnapshot({ division: "makushita", wins: 3, losses: 4 })),
      mockCareerSnapshot({ division: "makushita", wins: 7, losses: 0 }),
    ];
    const rikishi = createRikishiFixture("r-ceiling-winning", {
      birthYear: 1994,
      division: "makushita",
      careerPeakDivision: "makushita",
      careerHistory: history,
    });
    const { rng: mockRng } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("should not ceiling-retire a makushita-peak veteran under 30", () => {
    const rikishi = createRikishiFixture("r-ceiling-young", {
      birthYear: 1997, // Age 28 — under the ceiling gate
      division: "makushita",
      careerPeakDivision: "makushita",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "makushita", wins: 2, losses: 5 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("should not ceiling-retire a former juryo man (earned salary → natural curve)", () => {
    const rikishi = createRikishiFixture("r-ex-sekitori", {
      birthYear: 1993, // Age 32
      division: "makushita",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "makushita", wins: 2, losses: 5 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed", 1);
    // Now caught by the fallen-from-salary channel instead (age 32 ≥ 27,
    // unsalaried losing season, peak juryo).
    expect(result).toBe("Demotion from salary");
    expect(boolSpy).toHaveBeenCalledWith(bashoProb(RETIREMENT_FALLEN_PROB));
  });

  it("should retire a fallen sekitori on an unsalaried losing season at 27+", () => {
    const rikishi = createRikishiFixture("r-fallen", {
      birthYear: 1995, // Age 30
      division: "sandanme",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "sandanme", wins: 3, losses: 4 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBe("Demotion from salary");
    expect(boolSpy).toHaveBeenCalledWith(bashoProb(RETIREMENT_FALLEN_PROB));
  });

  it("should not fallen-retire a sekitori still climbing (winning season)", () => {
    const rikishi = createRikishiFixture("r-climbing", {
      birthYear: 1995, // Age 30
      division: "makushita",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "makushita", wins: 5, losses: 2 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("should not fallen-retire a young faller under 27 (recovery runway)", () => {
    const rikishi = createRikishiFixture("r-young-faller", {
      birthYear: 2000, // Age 25
      division: "makushita",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () =>
        mockCareerSnapshot({ division: "makushita", wins: 2, losses: 5 })
      ),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBeNull();
  });

  it("deep-band stall fires on a .500 aggregate season (not just every-basho losing)", () => {
    // Age 25, peak jonidan — alternating 3-4/4-3 dodged the strict test
    // forever under the old rule; aggregate (18-21) is still a stall.
    const rikishi = createRikishiFixture("r-hover", {
      birthYear: 2000,
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: [
        [3, 4],
        [4, 3],
        [3, 4],
        [4, 3],
        [3, 4],
        [4, 3],
      ].map(([wins, losses]) => mockCareerSnapshot({ division: "jonidan", wins, losses })),
    });
    const { rng: mockRng, boolSpy } = controlledRng(0.9, true);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed", 1)).toBe("Lower-Division Stagnation");
    expect(boolSpy).toHaveBeenCalledWith(bashoProb(RETIREMENT_STALL_PROB));
  });
});

describe("checkYouthDropout (W AA16)", () => {
  const youth = (overrides: Record<string, unknown>) =>
    createRikishiFixture("y1", {
      birthYear: 2007, // age 18 in 2025
      division: "jonidan",
      careerHistory: [
        mockCareerSnapshot({ division: "jonidan", rank: "jonidan", wins: 2, losses: 5 }),
      ],
      ...overrides,
    });
  const rngTrue = () => controlledRng(0, true).rng;

  it("struggling un-salaried youth can walk away under 21", () => {
    const mockRng = rngTrue();
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);
    expect(checkRetirement(youth({}), 2025, "s", 1)).toBe("Left the sport (youth attrition)");
  });

  it("does NOT fire for a winning youth even when the roll lands", () => {
    const r = youth({
      careerHistory: [
        mockCareerSnapshot({ division: "jonidan", rank: "jonidan", wins: 5, losses: 2 }),
      ],
    });
    const mockRng = rngTrue();
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);
    // Winning record + not banzuke-gai → gate fails → falls through to MIN_AGE → null
    expect(checkRetirement(r, 2025, "s", 1)).toBeNull();
  });

  it("banzuke-gai youth is eligible without a losing record", () => {
    const r = youth({ isBanzukeGai: true, careerHistory: [] });
    const mockRng = rngTrue();
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);
    expect(checkRetirement(r, 2025, "s", 1)).toBe("Left the sport (youth attrition)");
  });

  it("salaried divisions cannot dropout", () => {
    const r = youth({ division: "juryo" });
    const mockRng = rngTrue();
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);
    expect(checkRetirement(r, 2025, "s", 1)).toBeNull();
  });

  it("high-PA youth rolls at the elite-reduced rate (user spec)", () => {
    const eliteStats = {
      power: 90,
      technique: 90,
      speed: 90,
      weight: 90,
      stamina: 90,
      mental: 90,
      adaptability: 90,
      balance: 90,
      aggression: 90,
      experience: 10,
    };
    const r = youth({ stats: eliteStats, potential: { stats: eliteStats } });
    const mockRng = new rngModule.SeededRNG("controlled-test-rng");
    vi.spyOn(mockRng, "next").mockReturnValue(0);
    const boolFn = vi.spyOn(mockRng, "bool").mockReturnValue(false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);
    checkRetirement(r, 2025, "s", 1);
    // First bool call is the dropout roll at the annual hazard × elite factor, converted per-evaluation.
    expect(boolFn.mock.calls[0][0]).toBeCloseTo(bashoProb(DROPOUT_PROB * 0.3), 5);
  });

  it("low-ability youth rolls at the full rate", () => {
    const weakStats = {
      power: 30,
      technique: 30,
      speed: 30,
      weight: 30,
      stamina: 30,
      mental: 30,
      adaptability: 30,
      balance: 30,
      aggression: 30,
      experience: 5,
    };
    const r = youth({ stats: weakStats, potential: { stats: weakStats } });
    const mockRng = new rngModule.SeededRNG("controlled-test-rng");
    vi.spyOn(mockRng, "next").mockReturnValue(0);
    const boolFn = vi.spyOn(mockRng, "bool").mockReturnValue(false);
    vi.mocked(rngModule.rngFromSeed).mockReturnValue(mockRng);
    checkRetirement(r, 2025, "s", 1);
    expect(boolFn.mock.calls[0][0]).toBeCloseTo(bashoProb(DROPOUT_PROB), 5);
  });
});
