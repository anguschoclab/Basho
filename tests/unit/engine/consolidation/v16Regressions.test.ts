import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createCandidate, createTalentPoolFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

/**
 * v16 consolidation regression tests — each test was authored RED-FIRST against
 * a verified bug found in the exhaustive review, then flipped green by its fix.
 * Bug IDs match docs/audit/bug-registry-v16.md.
 */

// ── V16-B02 — bi-annual election fires every 2 years, not once ever ──────────
describe("V16-B02 election cadence", () => {
  it("phase01_week_governance logs elections at the year-52 boundary of even years across the monotonic week counter", async () => {
    const { phase01_week_governance } =
      await import("@/engine/tick/phases/phase01_week_governance");
    const mkWorld = (week: number, year: number) => {
      const world = createWorldFixture({ week, year });
      world.heyas.set("h-elect", createHeyaFixture("h-elect", { ichimon: "Dewanoumi" }));
      world.playerHeyaId = "player-x";
      return world;
    };
    // The buggy check compared world.week === 52 — a constant vs a monotonic
    // counter — so it fired exactly once ever. Production derives the election
    // week from the counter modulo 52 plus the even-year gate.
    expect(JSON.stringify(phase01_week_governance(mkWorld(52, 2024)))).toContain("board elections");
    // Second election two years later — global week 104 is again week-of-year 52.
    expect(JSON.stringify(phase01_week_governance(mkWorld(104, 2024)))).toContain(
      "board elections"
    );
    // Odd year — no election even at the week-52 boundary.
    expect(JSON.stringify(phase01_week_governance(mkWorld(52, 2025)))).not.toContain(
      "board elections"
    );
    // Off-boundary week in an even year — no election.
    expect(JSON.stringify(phase01_week_governance(mkWorld(100, 2024)))).not.toContain(
      "board elections"
    );
  });
});

// ── V16-B04 — rikishi age uses the NEW year at the yearly boundary ───────────
describe("V16-B04 yearly-boundary age", () => {
  it("phase06_yearly_boundary writes age = (year+1) - birthYear to the impact", async () => {
    const { phase06_yearly_boundary } =
      await import("@/engine/tick/phases/phase06_yearly_boundary");
    const r = createRikishiFixture("r-age", { birthYear: 2000, careerWins: 0 });
    const world = createWorldFixture({
      year: 2026,
      seed: "v16-b04",
      rikishi: new Map([["r-age", r]]),
      activeRikishiIds: new Set(["r-age"]),
      transientContext: { boundaries: { monthBoundary: false, yearBoundary: true } },
      hallOfFame: { version: "1.0.0", inductees: [], inducted: {}, lastProcessedYear: 0 },
      history: [],
    });
    const impact = phase06_yearly_boundary(world);
    const updates = (impact as { entities?: { rikishiUpdates?: Map<string, { age?: number }> } })
      .entities?.rikishiUpdates;
    // The mirror is extinct: canonical age is world.year - birthYear at
    // every point of use, so the yearly boundary must write nothing at all.
    // (Historical context: v16-B04 pinned which year the mirror used.)
    const age = updates?.get("r-age")?.age;
    expect(age).toBeUndefined();
  });
});

// ── V16-B16 — NPC merger must not target the player's stable ─────────────────
describe("V16-B16 merger excludes player heya", () => {
  it("findMergerTarget never returns the player's heya — fallback picks the NPC even at 30 roster", async () => {
    const { findMergerTarget } = await import("@/engine/economy/mergers");
    const player = createHeyaFixture("h-player", { prestigeBand: "struggling" });
    const npc = createHeyaFixture("h-npc", { prestigeBand: "struggling" });
    const src = createHeyaFixture("h-src");
    // No roster cap anymore — a packed NPC stable remains a valid merger
    // target; the invariant under test is simply "never the player's heya".
    const npcRikishi = Array.from({ length: 30 }, (_, i) =>
      createRikishiFixture(`npc-r${i}`, { heyaId: "h-npc" })
    );
    npc.rikishiIds = npcRikishi.map((r) => r.id);
    const world = createWorldFixture({
      playerHeyaId: "h-player",
      seed: "v16-b16",
      year: 2024,
      week: 10,
      heyas: new Map([
        ["h-src", src],
        ["h-player", player],
        ["h-npc", npc],
      ]),
      rikishi: new Map(npcRikishi.map((r) => [r.id, r])),
    });
    const target = findMergerTarget(world, "h-src");
    expect(target).not.toBe("h-player");
    expect(target).toBe("h-npc");
  });
});

// ── V16-B17 — Global Cup player-champion flag compares heyaIds ───────────────
describe("V16-B17 GlobalCup wasPlayerChampion", () => {
  it("finalizeTournament emits wasPlayerChampion:true when the winner is player-owned", async () => {
    const { GlobalCupService } = await import("@/engine/economy/GlobalCupService");
    const { createImpactBuilder } = await import("@/engine/core/ImpactBuilder");
    const winner = createRikishiFixture("champ", { heyaId: "player-heya", shikona: "Champ" });
    const world = createWorldFixture({
      playerHeyaId: "player-heya",
      seed: "v16-b17",
      year: 2024,
      week: 1,
      heyas: new Map([["player-heya", createHeyaFixture("player-heya")]]),
      rikishi: new Map([["champ", winner]]),
      chronicle: { eraLabels: [], topChampions: [], greatestRivalries: [], globalCups: [] },
    });
    const builder = createImpactBuilder("test");
    // Buggy: winnerId === world.playerHeyaId (rikishiId vs heyaId) → always false.
    // Fixed: resolve the winner rikishi's heyaId.
    GlobalCupService.finalizeTournament(world, builder, "champ", "Champ", ["champ"]);
    expect(JSON.stringify(builder.build())).toContain('"wasPlayerChampion":true');
  });
});

// ── V16-B18 — bailout button gate matches the engine threshold ────────────────
// Covered by tests/unit/pages/EconomyPage.test.tsx ("V16-B18" describe) — the
// gate lives in the page component and can only be observed through its render.

// ── V16-B12b — materialization of 2+ recruits keeps ALL roster ids ───────────
describe("V16-B12b talent-pool materialization roster", () => {
  it("two recruits into the same heya both land in rikishiIds", async () => {
    const { fillVacanciesForNPC } = await import("@/engine/generation/TalentPoolNPCRecruitment");
    const { resolveImpacts } = await import("@/engine/core/ImpactResolver");

    const heya = createHeyaFixture("npc-heya", { rikishiIds: ["incumbent-1"] });
    const c1 = createCandidate("cand-1");
    const c2 = createCandidate("cand-2");
    const world = createWorldFixture({
      heyas: new Map([["npc-heya", heya]]),
      economy: {},
    });
    world.recruitment.talentPool = createTalentPoolFixture();
    world.recruitment.talentPool.candidates = { "cand-1": c1, "cand-2": c2 };
    world.recruitment.talentPool.pools.high_school.candidatesVisible.push("cand-1", "cand-2");

    const impact = fillVacanciesForNPC(world, { "npc-heya": 2 });

    // Pin the IMPACT layer directly — the stale-base bug dropped all but the
    // last recruit's roster id before the resolver ever ran.
    const heyaUpdate = (
      impact as { entities?: { heyaUpdates?: Map<string, { rikishiIds?: string[] }> } }
    ).entities?.heyaUpdates?.get("npc-heya");
    const impactIds = heyaUpdate?.rikishiIds ?? [];
    expect(impactIds).toContain("incumbent-1");
    expect(impactIds.filter((id) => id.startsWith("person-"))).toHaveLength(2);

    const result = resolveImpacts(world, [impact]);
    const ids = result.heyas.get("npc-heya")?.rikishiIds ?? [];
    expect(ids).toContain("incumbent-1");
    // Both new recruits must land — the stale-base bug kept only the LAST one.
    expect(ids.filter((id) => id.startsWith("person-"))).toHaveLength(2);
  });
});

// ── V16-B12c — insolvency gift composes with the bailout loan + charges
//                the benefactor once per insolvent heya ──────────────────────
describe("V16-B12c governanceReview funds composition", () => {
  it("loan-rescued heya skips the ichimon gift; gift-drawers each charge the benefactor once", async () => {
    const { runGovernanceReview } = await import("@/engine/governance/services/governanceReview");
    const { resolveImpacts } = await import("@/engine/core/ImpactResolver");
    const { FACTION_BAILOUT_AMOUNT, LOAN_ISSUANCE_THRESHOLD } =
      await import("@/constants/engine/economic");

    const loanRescued = createHeyaFixture("loan-rescued", {
      funds: LOAN_ISSUANCE_THRESHOLD - 1_000_000, // loan fires → lifts to solvency → no gift
      runwayBand: "desperate",
      ichimon: "Tokitsukaze",
    });
    const giftOnly = createHeyaFixture("gift-only", {
      funds: -1_000_000, // above loan threshold — gift only
      runwayBand: "desperate",
      ichimon: "Tokitsukaze",
    });
    const giftAfterLadder = createHeyaFixture("gift-after-ladder", {
      funds: -8_000_000, // loan ladder exhausted — the gift restores solvency
      runwayBand: "desperate",
      ichimon: "Tokitsukaze",
      activeLoans: [
        {
          id: "LN-existing",
          type: "benefactor",
          principal: 1_000_000,
          interestRate: 0.06,
          remainingBalance: 1_060_000,
          providerName: "Anonymous Benefactor",
          monthlyPayment: 30_000,
          issuedAtYear: 1,
          issuedAtMonth: 1,
        },
      ],
    });
    const benefactor = createHeyaFixture("benefactor", {
      funds: 100_000_000,
      ichimon: "Tokitsukaze",
    });
    const world = createWorldFixture({
      heyas: new Map([
        ["loan-rescued", loanRescued],
        ["gift-only", giftOnly],
        ["gift-after-ladder", giftAfterLadder],
        ["benefactor", benefactor],
      ]),
    });

    const impact = runGovernanceReview(world);
    const result = resolveImpacts(world, [impact]);

    const rLoanRescued = result.heyas.get("loan-rescued")!;
    const rGiftOnly = result.heyas.get("gift-only")!;
    const rGiftAfterLadder = result.heyas.get("gift-after-ladder")!;
    const rBenefactor = result.heyas.get("benefactor")!;

    // Benefactor pays one gift per gift-drawing stable — previously the
    // stale base charged it once while two gifts were paid out (money
    // created). loan-rescued draws none: its loan already lifted it to
    // solvency, so a gift on top would be the double-dip the solvency gate
    // exists to kill.
    expect(rBenefactor.funds).toBe(100_000_000 - 2 * FACTION_BAILOUT_AMOUNT);

    // gift-only drawer: gift only (no loan — above the issuance threshold)
    expect(rGiftOnly.funds).toBe(-1_000_000 + FACTION_BAILOUT_AMOUNT);
    // ladder-exhausted drawer: the gift is what restores its solvency
    expect(rGiftAfterLadder.funds).toBe(-8_000_000 + FACTION_BAILOUT_AMOUNT);

    // loan-rescued got loan principal with NO gift on top — the stale-base
    // write once destroyed the principal while leaving the liability. The
    // fixture sits below the loan threshold, so the loan MUST exist —
    // assert unconditionally.
    const loanPrincipal = (rLoanRescued.activeLoans ?? []).reduce(
      (s: number, l: { principal?: number }) => s + (l.principal ?? 0),
      0
    );
    expect(loanPrincipal).toBeGreaterThan(0);
    expect(rLoanRescued.funds).toBe(LOAN_ISSUANCE_THRESHOLD - 1_000_000 + loanPrincipal);
  });
});

// ── V16-B49 — simulateEntireBasho must not mutate the caller's world ─────────
describe("V16-B49 TournamentSimulator isolation", () => {
  it("input world's divisionRecords are unchanged after simulation", async () => {
    const { simulateEntireBasho } = await import("@/engine/simulation/TournamentSimulator");

    const mk = (id: string) =>
      createRikishiFixture(id, {
        division: "makuuchi",
        divisionRecords: { makuuchi: { wins: 0, losses: 0 } },
      });
    const ids = Array.from({ length: 10 }, (_, i) => `r${i}`);
    const world = createWorldFixture({
      rikishi: new Map(ids.map((id) => [id, mk(id)])),
      activeRikishiIds: new Set(ids),
    });

    simulateEntireBasho(world, "hatsu", "v16-b49-seed");

    // The shallow { ...r } clone shares nested divisionRecords — the buggy
    // code did `updated.divisionRecords[div].wins += n`, mutating the INPUT.
    for (const id of ids) {
      const rec = world.rikishi.get(id)?.divisionRecords?.makuuchi;
      expect(rec?.wins ?? 0).toBe(0);
      expect(rec?.losses ?? 0).toBe(0);
    }
  });
});
