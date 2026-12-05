import { describe, it, expect, vi, beforeEach } from "vitest";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { mockRikishi } from "@tests/unit/engine/utils";
import * as rngModule from "@/engine/core/rng";

vi.mock("@/engine/core/rng", () => ({
  rngFromSeed: vi.fn(),
  rngForWorld: vi.fn(),
  SeededRNG: vi.fn(),
}));

describe("checkRetirement", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("should return 'Mandatory Age Retirement' if age >= 45", () => {
    const rikishi = mockRikishi("r1", { birthYear: 1970 }); // 2025 - 1970 = 55
    const mockRng = {
      next: vi.fn().mockReturnValue(0),
      bool: vi.fn().mockReturnValue(false),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed");
    expect(result).toBe("Mandatory Age Retirement");
  });

  it("should return 'Career-Ending Injury' if injured and severity > 90", () => {
    const rikishi = mockRikishi("r2", {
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
    const mockRng = {
      next: vi.fn().mockReturnValue(0),
      bool: vi.fn().mockReturnValue(false),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed");
    expect(result).toBe("Career-Ending Injury");
  });

  it("should return 'Age & Fatigue' based on natural aging curve probability", () => {
    const rikishi = mockRikishi("r3", { birthYear: 1985 }); // Age 40. Base chance: (40 - 34) * 0.05 = 0.3
    // rng.next() returns a value < base chance
    const mockRng = {
      next: vi.fn().mockReturnValue(0.2),
      bool: vi.fn().mockReturnValue(false),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed");
    expect(result).toBe("Age & Fatigue");
  });

  it("should return 'Lack of Performance' if rank is jonokuchi, age > 25, and rng bool is true", () => {
    const rikishi = mockRikishi("r4", {
      birthYear: 1995, // Age 30
      rank: "jonokuchi",
    });
    // rng.next() returns > base chance, rng.bool(0.3) returns true
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed");

    expect(rngModule.rngFromSeed).toHaveBeenCalledWith(
      "test-seed",
      "lifecycle",
      "retirement::r4::2025"
    );
    expect(mockRng.bool).toHaveBeenCalledWith(0.1);
    expect(result).toBe("Lack of Performance");
  });

  it("should return null for young, healthy, high rank rikishi", () => {
    const rikishi = mockRikishi("r5", {
      birthYear: 2005, // Age 20
      rank: "maegashira",
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(false),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed");
    expect(result).toBeNull();
  });

  it("should retire a never-rose stalled prospect under 28 when the pressure roll fires", () => {
    // Age 22, lifetime peak jonidan, a full season of losing jonidan records —
    // the under-28 gate must not shield a washout career.
    const rikishi = mockRikishi("r-stall", {
      birthYear: 2003,
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "jonidan",
        wins: 2,
        losses: 5,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBe("Lower-Division Stagnation");
    expect(mockRng.bool).toHaveBeenCalledWith(0.12);
  });

  it("should not stall-retire a former makushita man on a slump season", () => {
    // Age 23 stuck in jonidan but careerPeakDivision is makushita — a demoted
    // veteran in a slump, not a washout: the stall check must pass him over
    // and the under-28 gate then returns null.
    const rikishi = mockRikishi("r-slump", {
      birthYear: 2002,
      division: "jonidan",
      careerPeakDivision: "makushita",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "jonidan",
        wins: 1,
        losses: 6,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBeNull();
  });

  it("should not stall-retire a stalled prospect under 21", () => {
    const rikishi = mockRikishi("r-too-young", {
      birthYear: 2005, // Age 20
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "jonidan",
        wins: 0,
        losses: 7,
      })) as any,
    });
    // bool → false: the AA16 youth-dropout roll misses, so the flow reaches
    // the stall gate — which must still spare a prospect under STALL_MIN_AGE.
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(false),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBeNull();
  });

  it("should not stall-retire a prospect with a winning recent basho", () => {
    // One kachi-koshi in the window breaks the stall streak — he is
    // progressing, not washing out.
    const rikishi = mockRikishi("r-progressing", {
      birthYear: 2003,
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: [
        ...Array.from({ length: 5 }, () => ({ division: "jonidan", wins: 2, losses: 5 })),
        { division: "jonidan", wins: 5, losses: 2 },
      ] as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBeNull();
  });

  it("should ceiling-retire a never-salaried makushita veteran past 30 on a losing season", () => {
    // Age 31, lifetime peak makushita (never earned a juryo salary), a full
    // losing season in the unsalaried tiers — the proven-ceiling channel.
    const rikishi = mockRikishi("r-ceiling", {
      birthYear: 1994,
      division: "makushita",
      careerPeakDivision: "makushita",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "makushita",
        wins: 3,
        losses: 4,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBe("Career Ceiling (unsalaried veteran)");
    expect(mockRng.bool).toHaveBeenCalledWith(0.2);
  });

  it("should not ceiling-retire a makushita-peak veteran under 30", () => {
    const rikishi = mockRikishi("r-ceiling-young", {
      birthYear: 1997, // Age 28 — under the ceiling gate
      division: "makushita",
      careerPeakDivision: "makushita",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "makushita",
        wins: 2,
        losses: 5,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBeNull();
  });

  it("should not ceiling-retire a former juryo man (earned salary → natural curve)", () => {
    const rikishi = mockRikishi("r-ex-sekitori", {
      birthYear: 1993, // Age 32
      division: "makushita",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "makushita",
        wins: 2,
        losses: 5,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    const result = checkRetirement(rikishi, 2025, "test-seed");
    // Now caught by the fallen-from-salary channel instead (age 32 ≥ 27,
    // unsalaried losing season, peak juryo).
    expect(result).toBe("Demotion from salary");
    expect(mockRng.bool).toHaveBeenCalledWith(0.4);
  });

  it("should retire a fallen sekitori on an unsalaried losing season at 27+", () => {
    const rikishi = mockRikishi("r-fallen", {
      birthYear: 1995, // Age 30
      division: "sandanme",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "sandanme",
        wins: 3,
        losses: 4,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBe("Demotion from salary");
    expect(mockRng.bool).toHaveBeenCalledWith(0.4);
  });

  it("should not fallen-retire a sekitori still climbing (winning season)", () => {
    const rikishi = mockRikishi("r-climbing", {
      birthYear: 1995, // Age 30
      division: "makushita",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "makushita",
        wins: 5,
        losses: 2,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBeNull();
  });

  it("should not fallen-retire a young faller under 27 (recovery runway)", () => {
    const rikishi = mockRikishi("r-young-faller", {
      birthYear: 2000, // Age 25
      division: "makushita",
      careerPeakDivision: "juryo",
      careerHistory: Array.from({ length: 6 }, () => ({
        division: "makushita",
        wins: 2,
        losses: 5,
      })) as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBeNull();
  });

  it("deep-band stall fires on a .500 aggregate season (not just every-basho losing)", () => {
    // Age 25, peak jonidan — alternating 3-4/4-3 dodged the strict test
    // forever under the old rule; aggregate (18-21) is still a stall.
    const rikishi = mockRikishi("r-hover", {
      birthYear: 2000,
      division: "jonidan",
      careerPeakDivision: "jonidan",
      careerHistory: [
        { division: "jonidan", wins: 3, losses: 4 },
        { division: "jonidan", wins: 4, losses: 3 },
        { division: "jonidan", wins: 3, losses: 4 },
        { division: "jonidan", wins: 4, losses: 3 },
        { division: "jonidan", wins: 3, losses: 4 },
        { division: "jonidan", wins: 4, losses: 3 },
      ] as any,
    });
    const mockRng = {
      next: vi.fn().mockReturnValue(0.9),
      bool: vi.fn().mockReturnValue(true),
    };
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);

    expect(checkRetirement(rikishi, 2025, "test-seed")).toBe("Lower-Division Stagnation");
    expect(mockRng.bool).toHaveBeenCalledWith(0.12);
  });
});

describe("checkYouthDropout (W AA16)", () => {
  const youth = (overrides: Record<string, unknown>) =>
    mockRikishi("y1", {
      birthYear: 2007, // age 18 in 2025
      division: "jonidan",
      careerHistory: [
        {
          id: "s1",
          bashoId: "b1",
          month: 1,
          year: 2025,
          bashoName: "hatsu",
          division: "jonidan",
          rank: "jonidan",
          wins: 2,
          losses: 5,
        } as never,
      ],
      ...overrides,
    });
  const rngTrue = () => ({ next: vi.fn().mockReturnValue(0), bool: vi.fn().mockReturnValue(true) });

  it("struggling un-salaried youth can walk away under 21", () => {
    const mockRng = rngTrue();
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);
    expect(checkRetirement(youth({}), 2025, "s")).toBe("Left the sport (youth attrition)");
  });

  it("does NOT fire for a winning youth even when the roll lands", () => {
    const r = youth({
      careerHistory: [
        {
          id: "s1",
          bashoId: "b1",
          month: 1,
          year: 2025,
          bashoName: "hatsu",
          division: "jonidan",
          rank: "jonidan",
          wins: 5,
          losses: 2,
        } as never,
      ],
    });
    const mockRng = rngTrue();
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);
    // Winning record + not banzuke-gai → gate fails → falls through to MIN_AGE → null
    expect(checkRetirement(r, 2025, "s")).toBeNull();
  });

  it("banzuke-gai youth is eligible without a losing record", () => {
    const r = youth({ isBanzukeGai: true, careerHistory: [] });
    const mockRng = rngTrue();
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);
    expect(checkRetirement(r, 2025, "s")).toBe("Left the sport (youth attrition)");
  });

  it("salaried divisions cannot dropout", () => {
    const r = youth({ division: "juryo" });
    const mockRng = rngTrue();
    (rngModule.rngFromSeed as any).mockReturnValue(mockRng);
    expect(checkRetirement(r, 2025, "s")).toBeNull();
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
    const boolFn = vi.fn().mockReturnValue(false);
    (rngModule.rngFromSeed as any).mockReturnValue({
      next: vi.fn().mockReturnValue(0),
      bool: boolFn,
    });
    checkRetirement(r, 2025, "s");
    // First bool call is the dropout roll at prob * elite factor (0.035 * 0.3).
    expect(boolFn.mock.calls[0][0]).toBeCloseTo(0.035 * 0.3, 5);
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
    const boolFn = vi.fn().mockReturnValue(false);
    (rngModule.rngFromSeed as any).mockReturnValue({
      next: vi.fn().mockReturnValue(0),
      bool: boolFn,
    });
    checkRetirement(r, 2025, "s");
    expect(boolFn.mock.calls[0][0]).toBeCloseTo(0.035, 5);
  });
});
