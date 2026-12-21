import { describe, it, expect } from "vitest";
import {
  projectGovernanceDerived,
  projectGomenfuda,
} from "@/presenters/projections/governanceProjections";
import type { EngineEvent } from "@/engine/types/events";
import type { Heya } from "@/engine/types/heya";
import type { WorldState } from "@/engine/types/world";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { GovernanceRuling } from "@/engine/types/economy";

function makeHeya(overrides: Parameters<typeof makeMockHeya>[1] = {}): Heya {
  return makeMockHeya("h1", {
    name: "Test Stable",
    governanceStatus: "good_standing",
    scandalScore: 0,
    politicalCapital: 50,
    welfareState: { welfareRisk: 10, activeDiet: "maintenance", complianceState: "compliant", weeksInState: 1 },
    governanceHistory: [],
    ...overrides,
  });
}

function makeWorld(heya: Heya = makeHeya()): WorldState {
  const heyas = new Map<string, Heya>();
  heyas.set(heya.id, heya);
  return makeMockWorld({ heyas, playerHeyaId: heya.id });
}

function makeRuling(overrides: Partial<GovernanceRuling> = {}): GovernanceRuling {
  return {
    id: "r1",
    date: "2024-01",
    heyaId: "h1",
    type: "warning",
    severity: "low",
    reason: "test ruling",
    effects: {},
    ...overrides,
  };
}

describe("projectGovernanceDerived", () => {
  it("returns scandal tone for clean band", () => {
    const heya = makeHeya({ scandalScore: 5 });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.scandalTone).toBe("success");
  });

  it("returns scandal tone for whispers band", () => {
    const heya = makeHeya({ scandalScore: 20 });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.scandalTone).toBe("default");
  });

  it("returns scandal tone for scrutiny band", () => {
    const heya = makeHeya({ scandalScore: 40 });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.scandalTone).toBe("warning");
  });

  it("returns scandal tone for scandal/crisis band", () => {
    const heya = makeHeya({ scandalScore: 85 });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.scandalTone).toBe("destructive");
  });

  it("returns welfare label Safe for low risk", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 15, activeDiet: "maintenance", complianceState: "compliant", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.welfareLabel).toBe("Safe");
    expect(result.welfareTone).toBe("success");
  });

  it("returns welfare label Cautious for moderate risk", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 30, activeDiet: "maintenance", complianceState: "compliant", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.welfareLabel).toBe("Cautious");
    expect(result.welfareTone).toBe("default");
  });

  it("returns welfare label Elevated for high risk", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 55, activeDiet: "maintenance", complianceState: "watch", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.welfareLabel).toBe("Elevated");
    expect(result.welfareTone).toBe("warning");
  });

  it("returns welfare label Critical for very high risk", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 80, activeDiet: "maintenance", complianceState: "sanctioned", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.welfareLabel).toBe("Critical");
    expect(result.welfareTone).toBe("destructive");
  });

  it("returns compliance tone for compliant state", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 10, activeDiet: "maintenance", complianceState: "compliant", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.compTone).toBe("success");
  });

  it("returns compliance tone for watch state", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 10, activeDiet: "maintenance", complianceState: "watch", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.compTone).toBe("warning");
  });

  it("returns compliance tone for critical state", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 10, activeDiet: "maintenance", complianceState: "sanctioned", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.compTone).toBe("destructive");
  });

  it("returns status tone for good_standing", () => {
    const heya = makeHeya({ governanceStatus: "good_standing" });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.statusTone).toBe("success");
    expect(result.statusSub).toBe("No active concerns");
  });

  it("returns status tone for warning", () => {
    const heya = makeHeya({ governanceStatus: "warning" });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.statusTone).toBe("warning");
    expect(result.statusSub).toBe("Council has noted concerns");
  });

  it("returns status tone for probation", () => {
    const heya = makeHeya({ governanceStatus: "probation" });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.statusTone).toBe("destructive");
    expect(result.statusSub).toBe("Formal probation in effect");
  });

  it("returns status tone for sanctioned", () => {
    const heya = makeHeya({ governanceStatus: "sanctioned" });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.statusTone).toBe("destructive");
    expect(result.statusSub).toBe("Serious sanctions applied");
  });

  it("handles missing welfareState", () => {
    const heya = makeHeya({ welfareState: undefined });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.welfareLabel).toBe("Safe");
    expect(result.welfareRisk).toBe(10);
  });

  it("handles missing governanceStatus", () => {
    const heya = makeHeya({ governanceStatus: undefined });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.status).toBe("good_standing");
    expect(result.statusTone).toBe("success");
  });

  it("clamps welfare risk to 0-100", () => {
    const heya = makeHeya({ welfareState: { welfareRisk: 150, activeDiet: "maintenance", complianceState: "compliant", weeksInState: 1 } });
    const result = projectGovernanceDerived(makeWorld(heya), heya);
    expect(result.welfareRisk).toBe(100);
  });

  it("returns unresolvedRulings for player heya", () => {
    const heya = makeHeya();
    const world = makeWorld(heya);
    world.economy.governanceLog = [
      makeRuling({ id: "r1", heyaId: "h1", playerChoice: undefined }),
      makeRuling({ id: "r2", heyaId: "h1", playerChoice: "resolved" }),
      makeRuling({ id: "r3", heyaId: "h2", playerChoice: undefined }),
    ];
    const result = projectGovernanceDerived(world, heya);
    expect(result.unresolvedRulings).toHaveLength(1);
    expect((result.unresolvedRulings[0] as { id: string }).id).toBe("r1");
  });

  it("returns pendingRulings for player heya without playerSeverity", () => {
    const heya = makeHeya();
    const world = makeWorld(heya);
    world.economy.governanceLog = [
      makeRuling({ id: "r1", heyaId: "h1" }),
      makeRuling({ id: "r2", heyaId: "h1", playerSeverity: "harsh" }),
    ];
    const result = projectGovernanceDerived(world, heya);
    expect(result.pendingRulings).toHaveLength(1);
    expect((result.pendingRulings[0] as { id: string }).id).toBe("r1");
  });
});

describe("projectGomenfuda", () => {
  function makeWorldWithEvents(events: EngineEvent[], year = 2024): WorldState {
    return makeMockWorld({
      heyas: new Map([["h1", makeMockHeya("h1", { name: "Test" })]]),
      playerHeyaId: "h1",
      year,
      events: { version: "1.0.0", log: events, dedupe: {} },
    });
  }

  function gomenfudaEvent(heyaId: string, year: number, rikishiId = "r1", reason = "injury"): EngineEvent {
    return {
      id: `ev-gomenfuda-${heyaId}-${rikishiId}`,
      type: "BASHO_STATUS",
      category: "discipline",
      year,
      week: 1,
      phase: "basho_day",
      importance: "major",
      scope: "heya",
      heyaId,
      title: "Gomenfuda posted",
      summary: "Gomenfuda posted",
      data: {
        status: "gomenfuda_posted",
        heyaId,
        rikishiId,
        bashoName: "hatsu",
        reason,
        reputationPenalty: 5,
        year,
      },
    };
  }

  it("returns count 0 when no gomenfuda events exist", () => {
    const world = makeWorldWithEvents([]);
    const result = projectGomenfuda(world, "h1");
    expect(result.count).toBe(0);
    expect(result.hasSanctionWarning).toBe(false);
    expect(result.sanctionRiskPercent).toBe(0);
  });

  it("returns correct count for current year events", () => {
    const world = makeWorldWithEvents([
      gomenfudaEvent("h1", 2024, "r1"),
      gomenfudaEvent("h1", 2024, "r2"),
      gomenfudaEvent("h2", 2024, "r3"),
    ]);
    const result = projectGomenfuda(world, "h1");
    expect(result.count).toBe(2);
  });

  it("does not count events from other years", () => {
    const world = makeWorldWithEvents([
      gomenfudaEvent("h1", 2023, "r1"),
      gomenfudaEvent("h1", 2024, "r2"),
    ]);
    const result = projectGomenfuda(world, "h1");
    expect(result.count).toBe(1);
  });

  it("returns hasSanctionWarning=true when count reaches threshold (3)", () => {
    const world = makeWorldWithEvents([
      gomenfudaEvent("h1", 2024, "r1"),
      gomenfudaEvent("h1", 2024, "r2"),
      gomenfudaEvent("h1", 2024, "r3"),
    ]);
    const result = projectGomenfuda(world, "h1");
    expect(result.count).toBe(3);
    expect(result.hasSanctionWarning).toBe(true);
  });

  it("computes sanctionRiskPercent as count/threshold * 100", () => {
    const world = makeWorldWithEvents([gomenfudaEvent("h1", 2024, "r1")]);
    const result = projectGomenfuda(world, "h1");
    expect(result.count).toBe(1);
    expect(result.threshold).toBe(3);
    expect(result.sanctionRiskPercent).toBe(33);
  });

  it("clamps sanctionRiskPercent to 100", () => {
    const world = makeWorldWithEvents([
      gomenfudaEvent("h1", 2024, "r1"),
      gomenfudaEvent("h1", 2024, "r2"),
      gomenfudaEvent("h1", 2024, "r3"),
      gomenfudaEvent("h1", 2024, "r4"),
    ]);
    const result = projectGomenfuda(world, "h1");
    expect(result.sanctionRiskPercent).toBe(100);
  });

  it("returns recent events with details", () => {
    const world = makeWorldWithEvents([
      gomenfudaEvent("h1", 2024, "r1", "injury"),
      gomenfudaEvent("h1", 2024, "r2", "scandal"),
    ]);
    const result = projectGomenfuda(world, "h1");
    expect(result.recentEvents).toHaveLength(2);
    expect(result.recentEvents[0].rikishiId).toBe("r2");
    expect(result.recentEvents[0].reason).toBe("scandal");
  });
});

describe("projectGovernanceDerived — completedMergerEvents extraction", () => {
  function mergerEvent(id: string, year: number): EngineEvent {
    return {
      id,
      type: "GOVERNANCE_RULING",
      year,
      week: 1,
      day: 1,
      phase: "weekly",
      category: "discipline",
      importance: "minor",
      scope: "world",
      title: "t",
      summary: "s",
      data: { incident: "stable_merger" },
    } as EngineEvent;
  }

  it("returns only stable_merger rulings, newest-first, capped at 10", () => {
    const log = [
      ...Array.from({ length: 12 }, (_, i) => mergerEvent(`m${i}`, 2020 + i)),
      {
        ...mergerEvent("other1", 2040),
        data: { incident: "welfare_fine" },
      } as EngineEvent,
      {
        ...mergerEvent("other2", 2041),
        data: { incident: "loan_default" },
      } as EngineEvent,
    ];
    const heya = makeHeya();
    const world = makeWorld(heya);
    (world.narrative.events as { log: EngineEvent[] }).log = log;
    const out = projectGovernanceDerived(world, heya);
    expect(out.completedMergerEvents).toHaveLength(10);
    expect(out.completedMergerEvents[0].id).toBe("m11");
    expect(out.completedMergerEvents[9].id).toBe("m2");
    expect(out.completedMergerEvents.every((e) => e.id !== "other1" && e.id !== "other2")).toBe(
      true
    );
  });

  it("collects predicate matches even when newer non-matches sit at the tail", () => {
    const log = [
      ...Array.from({ length: 5 }, (_, i) => mergerEvent(`m${i}`, 2020 + i)),
      ...Array.from({ length: 20 }, (_, i) => ({
        ...mergerEvent(`x${i}`, 2030 + i),
        data: { incident: "other" },
      })),
    ];
    const heya = makeHeya();
    const world = makeWorld(heya);
    (world.narrative.events as { log: EngineEvent[] }).log = log;
    const out = projectGovernanceDerived(world, heya);
    expect(out.completedMergerEvents.map((e) => e.id)).toEqual(["m4", "m3", "m2", "m1", "m0"]);
  });
});
