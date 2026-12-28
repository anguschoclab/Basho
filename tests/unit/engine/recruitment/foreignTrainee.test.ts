/**
 * foreignTrainee.test.ts — W AB5 foreign-slot trainee queue.
 *
 * Real sumo: one foreigner per stable on the banzuke — but a stable may
 * sign a foreign recruit while the slot is occupied and hold him as a
 * trainee until it frees. Asahifuji spent years as a trainee before his
 * record rise. Trainees are not banzuke-registered: no maezumo, no
 * torikumi, no foreign-slot usage — but they count toward roster size,
 * train at half rate, and may give up and leave after years of waiting.
 */
import { describe, it, expect } from "vitest";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";
import { isCandidateSignable } from "@/engine/generation/talentPoolReads";
import { getForeignCountInHeya } from "@/engine/generation/talentPoolReads";
import { isPendingShinDeshi } from "@/engine/basho/maezumoPrelims";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { rikishiCodec } from "@/engine/persistence/codec/rikishiCodec";
import {
  scanTraineeSlotClearing,
  processTraineeDepartures,
} from "@/engine/recruitment/foreignTrainees";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { applyWeeklyTraining } from "@/engine/training/TrainingService";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
  createCandidate,
  createTalentPoolFixture,
} from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate } from "@/engine/types/talent";
import type { WorldState } from "@/engine/types/world";

const pools = createTalentPoolFixture().pools;

function foreignCandidate(overrides: Partial<TalentCandidate> = {}): TalentCandidate {
  return createCandidate("c-for", {
    personId: "p-for",
    birthYear: 2014,
    nationality: "Mongolia",
    availabilityState: "signed",
    competingSuitors: [],
    ...overrides,
  });
}

function foreignIncumbent(id = "r-incumbent"): ReturnType<typeof createRikishiFixture> {
  return createRikishiFixture(id, {
    heyaId: "heya-1",
    division: "makuuchi",
    nationality: "Mongolia",
    citizenshipStatus: "foreign",
  } as never);
}

function worldWithIncumbent(extra: Record<string, unknown> = {}): WorldState {
  const incumbent = foreignIncumbent();
  return createWorldFixture({
    year: 2032,
    rikishi: new Map([[incumbent.id, incumbent]]),
    heyas: new Map([["heya-1", createHeyaFixture("heya-1", { rikishiIds: [incumbent.id] })]]),
    activeRikishiIds: new Set([incumbent.id]),
    ...extra,
  } as never);
}

function materialize(world: WorldState, candidate: TalentCandidate) {
  return materializeCandidateToRikishiInternal(world, candidate.candidateId, "heya-1", {
    [candidate.candidateId]: candidate,
  }, pools);
}


function mintedRikishi(result: ReturnType<typeof materialize>, personId: string) {
  const added = (result.impact.collections?.rikishiToAdd as Record<string, unknown>[] | undefined) ?? [];
  return added.find((r) => r.personId === personId || r.id === personId);
}

describe("W AB5 — materialization with trainee flag", () => {
  it("a foreign candidate signing into a blocked slot materializes as trainee", () => {
    const world = worldWithIncumbent();
    const result = materialize(world, foreignCandidate());
    const minted = mintedRikishi(result, "p-for") as
      | { isTrainee?: boolean; traineeSinceYear?: number }
      | undefined;
    expect(minted?.isTrainee).toBe(true);
    expect(minted?.traineeSinceYear).toBe(2032);
  });

  it("a foreign candidate signing into a FREE slot is not a trainee", () => {
    const world = createWorldFixture({
      year: 2032,
      heyas: new Map([["heya-1", createHeyaFixture("heya-1", { rikishiIds: [] })]]),
      rikishi: new Map(),
      activeRikishiIds: new Set(),
    } as never);
    const result = materialize(world, foreignCandidate());
    const minted = mintedRikishi(result, "p-for") as { isTrainee?: boolean } | undefined;
    expect(minted?.isTrainee).not.toBe(true);
  });

  it("a Japanese candidate is never trainee-flagged even in a blocked stable", () => {
    const world = worldWithIncumbent();
    const result = materialize(world, foreignCandidate({ nationality: "Japan", personId: "p-jpn", candidateId: "c-jpn" } as never));
    const minted = mintedRikishi(result, "p-jpn") as { isTrainee?: boolean } | undefined;
    expect(minted?.isTrainee).not.toBe(true);
  });

  it("the foreign-blocked no longer hard-blocks signability — routes to trainee signing", () => {
    const world = worldWithIncumbent();
    const candidate = foreignCandidate({ availabilityState: "available" });
    expect(isCandidateSignable(world, candidate, "heya-1")).toBe(true);
  });
});

describe("W AB5 — exclusion invariants", () => {
  it("trainees do NOT count toward foreign-slot usage", () => {
    const trainee = createRikishiFixture("r-trainee", {
      heyaId: "heya-1",
      nationality: "Mongolia",
      citizenshipStatus: "foreign",
      isTrainee: true,
    } as never);
    const world = createWorldFixture({
      rikishi: new Map([["r-trainee", trainee]]),
      heyas: new Map([["heya-1", createHeyaFixture("heya-1", { rikishiIds: ["r-trainee"] })]]),
      activeRikishiIds: new Set(["r-trainee"]),
    } as never);
    expect(getForeignCountInHeya(world, "heya-1")).toBe(0);
  });

  it("trainees never enter the maezumo entrant population", () => {
    const trainee = createRikishiFixture("r-trainee", {
      heyaId: "heya-1",
      isTrainee: true,
      isMaezumo: true,
      maezumoCompleted: false,
    } as never);
    expect(isPendingShinDeshi(trainee)).toBe(false);
  });

  it("a cleared trainee DOES enter the maezumo population normally", () => {
    const cleared = createRikishiFixture("r-cleared", {
      heyaId: "heya-1",
      isMaezumo: true,
      maezumoCompleted: false,
    } as never);
    expect(isPendingShinDeshi(cleared)).toBe(true);
  });
});

describe("W AB5 — codec round-trip", () => {
  it("trainee fields survive encode/decode", () => {
    const r = createRikishiFixture("r-tr", {
      isTrainee: true,
      traineeSinceYear: 2031,
    } as never);
    const decoded = rikishiCodec.decode(rikishiCodec.encode(r, "rikishi"), "rikishi") as {
      isTrainee?: boolean;
      traineeSinceYear?: number;
    };
    expect(decoded.isTrainee).toBe(true);
    expect(decoded.traineeSinceYear).toBe(2031);
  });
});

function traineeFixture(
  id: string,
  sinceYear: number,
  overrides: Record<string, unknown> = {}
): ReturnType<typeof createRikishiFixture> {
  return createRikishiFixture(id, {
    heyaId: "heya-1",
    division: "jonokuchi",
    nationality: "Mongolia",
    citizenshipStatus: "foreign",
    isTrainee: true,
    traineeSinceYear: sinceYear,
    isMaezumo: true,
    maezumoCompleted: false,
    birthYear: 2014,
    ...overrides,
  } as never);
}

function clearingWorld(
  trainees: ReturnType<typeof createRikishiFixture>[],
  opts: { withIncumbent?: boolean; year?: number } = {}
): WorldState {
  const roster = [...trainees];
  if (opts.withIncumbent) roster.unshift(foreignIncumbent());
  const rikishi = new Map(roster.map((r) => [r.id, r]));
  return createWorldFixture({
    year: opts.year ?? 2032,
    rikishi,
    heyas: new Map([
      ["heya-1", createHeyaFixture("heya-1", { rikishiIds: roster.map((r) => r.id) })],
    ]),
    activeRikishiIds: new Set(roster.map((r) => r.id)),
  } as never);
}

describe("W AB5 — slot clearing", () => {
  it("a trainee clears when the stable's foreign slot is free", () => {
    const trainee = traineeFixture("r-t1", 2031);
    const world = clearingWorld([trainee]); // no incumbent — slot free
    const builder = createImpactBuilder("test");
    scanTraineeSlotClearing(world, builder);
    const patch = builder.build().entities?.rikishiUpdates?.get("r-t1") as
      | { isTrainee?: boolean }
      | undefined;
    expect(patch).toBeDefined();
    expect(patch?.isTrainee).toBeUndefined();
    expect(patch && "isTrainee" in patch).toBe(true);
  });

  it("NO clearing while the slot is still occupied", () => {
    const trainee = traineeFixture("r-t1", 2031);
    const world = clearingWorld([trainee], { withIncumbent: true });
    const builder = createImpactBuilder("test");
    scanTraineeSlotClearing(world, builder);
    expect(builder.build().entities?.rikishiUpdates?.get("r-t1")).toBeUndefined();
  });

  it("the longest-waiting trainee clears first; at most one per slot", () => {
    const older = traineeFixture("r-older", 2029);
    const newer = traineeFixture("r-newer", 2031);
    const world = clearingWorld([older, newer]);
    const builder = createImpactBuilder("test");
    scanTraineeSlotClearing(world, builder);
    const updates = builder.build().entities?.rikishiUpdates;
    expect(updates?.get("r-older") && "isTrainee" in (updates.get("r-older") as object)).toBe(true);
    expect(updates?.get("r-newer")).toBeUndefined();
  });

  it("a trainee waiting 2+ years earns the trainee-debut media line", () => {
    const trainee = traineeFixture("r-t1", 2029); // 3-year wait
    const world = clearingWorld([trainee], { year: 2032 });
    const builder = createImpactBuilder("test");
    scanTraineeSlotClearing(world, builder);
    const events = builder.build().events ?? [];
    const note = events.find((e) => e.data?.status === "trainee_debut");
    expect(note).toBeDefined();
    const text = ((note?.data?.narrative as { text: string }[] | undefined) ?? [])
      .map((l) => l.text).join(" ");
    expect(text).toContain(trainee.shikona);
  });

  it("a short wait earns no media line — ordinary clearing is quiet", () => {
    const trainee = traineeFixture("r-t1", 2032); // same-year clearing
    const world = clearingWorld([trainee], { year: 2032 });
    const builder = createImpactBuilder("test");
    scanTraineeSlotClearing(world, builder);
    const events = builder.build().events ?? [];
    expect(events.find((e) => e.data?.status === "trainee_debut")).toBeUndefined();
  });
});

describe("W AB5 — departure risk", () => {
  it("trainees waiting under 4 years NEVER depart", () => {
    const trainees = Array.from({ length: 12 }, (_, i) =>
      traineeFixture(`r-y${i}`, 2031) // 1 year waiting
    );
    const world = clearingWorld(trainees, { withIncumbent: true, year: 2032 });
    const builder = createImpactBuilder("test");
    processTraineeDepartures(world, builder);
    const impact = builder.build();
    expect(impact.events?.filter((e) => e.data?.status === "trainee_departure") ?? []).toHaveLength(0);
    expect(impact.deletedEntities?.rikishiIds ?? []).toHaveLength(0);
  });

  it("the annual roll is seeded-deterministic — same world twice, same outcome", () => {
    const build = () => {
      const trainees = Array.from({ length: 20 }, (_, i) =>
        traineeFixture(`r-d${i}`, 2027) // 5 years waiting
      );
      const world = clearingWorld(trainees, { withIncumbent: true, year: 2032 });
      const builder = createImpactBuilder("test");
      processTraineeDepartures(world, builder);
      const impact = builder.build();
      return (impact.events ?? [])
        .filter((e) => e.data?.status === "trainee_departure")
        .map((e) => e.data?.rikishiId)
        .sort();
    };
    expect(build()).toEqual(build());
  });

  it("across 20 long-waiting trainees the 0.25 roll bites for some but not all", () => {
    const trainees = Array.from({ length: 20 }, (_, i) => traineeFixture(`r-d${i}`, 2027));
    const world = clearingWorld(trainees, { withIncumbent: true, year: 2032 });
    const builder = createImpactBuilder("test");
    processTraineeDepartures(world, builder);
    const departed = (builder.build().events ?? []).filter(
      (e) => e.data?.status === "trainee_departure"
    );
    expect(departed.length).toBeGreaterThan(0);
    expect(departed.length).toBeLessThan(20);
  });
});

describe("W AB5 — growth halving", () => {
  it("a trainee's weekly stat growth is halved against the control", () => {
    const growthStats = {
      power: 50, speed: 50, technique: 50, weight: 140, stamina: 50,
      mental: 50, adaptability: 50, balance: 50, experience: 10, aggression: 50,
    };
    const trainee = createRikishiFixture("r-tr", {
      heyaId: "heya-player", birthYear: 2000, stats: { ...growthStats },
      isTrainee: true, traineeSinceYear: 2025,
    } as never);
    const control = createRikishiFixture("r-ctl", {
      heyaId: "heya-player", birthYear: 2000, stats: { ...growthStats },
    });
    const rikishiMap = new Map();
    rikishiMap.set("r-tr", trainee);
    rikishiMap.set("r-ctl", control);
    const heyasMap = new Map();
    heyasMap.set("heya-player", createHeyaFixture("heya-player", {
      name: "player name", oyakataId: "oy-1", funds: 1000, reputation: 50,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
    }));
    const world = createWorldFixture({
      playerHeyaId: "heya-player",
      rikishi: rikishiMap,
      heyas: heyasMap,
      activeRikishiIds: new Set(["r-tr", "r-ctl"]),
      year: 2026,
      week: 1,
    });
    const impact = applyWeeklyTraining(world);
    const updates = impact.entities?.rikishiUpdates as
      | Map<string, { stats?: { power?: number } }>
      | undefined;
    const traineePower = updates?.get("r-tr")?.stats?.power;
    const controlPower = updates?.get("r-ctl")?.stats?.power;
    // Both must grow something for the ratio to be meaningful — then the
    // trainee's delta is strictly smaller than the control's (halved).
    expect(controlPower).toBeDefined();
    if (traineePower !== undefined && controlPower !== undefined) {
      const controlDelta = controlPower - 50;
      const traineeDelta = traineePower - 50;
      expect(controlDelta).toBeGreaterThan(0);
      expect(traineeDelta).toBeLessThan(controlDelta);
      expect(traineeDelta).toBeCloseTo(controlDelta / 2, 1);
    }
  });
});

describe("W AB5 — resolution end-to-end", () => {
  it("the explicit-undefined clear actually removes trainee status after resolution", () => {
    const trainee = traineeFixture("r-t1", 2031);
    const world = clearingWorld([trainee]); // slot free
    const builder = createImpactBuilder("test");
    scanTraineeSlotClearing(world, builder);
    const resolved = resolveImpacts(world, [builder.build()]);
    const after = resolved.rikishi.get("r-t1") as { isTrainee?: boolean; traineeSinceYear?: number };
    expect(after).toBeDefined();
    expect(after.isTrainee).toBeUndefined();
    expect(after.traineeSinceYear).toBeUndefined();
    // And the cleared trainee now counts toward foreign usage — he registered.
    expect(getForeignCountInHeya(resolved, "heya-1")).toBe(1);
  });
});
