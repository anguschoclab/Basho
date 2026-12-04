/**
 * v22 consolidation pins — every test encodes the CORRECT contract for a
 * bug-registry-v22 item and must fail (RED) against the pre-fix
 * implementation, then pass once the fix lands.
 *
 * Item ids reference docs/audit/bug-registry-v22.md §1 queue.
 */
import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { phase00_preflight } from "@/engine/tick/phases/phase00_preflight";
import { concludeBashoCompetition } from "@/engine/lifecycle/concludeBasho";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { jsaSanyakuBashoAllowance } from "@/constants/engine/jsaEra";
import {
  PATRONAGE_BASHO_BASE_BY_RANK,
  PATRONAGE_JITTER_MIN,
  PATRONAGE_JITTER_SPAN,
  outsideIncomeStarFactor,
} from "@/constants/engine/economyExtended";
import { rngForWorld } from "@/engine/core/rng";
import { simulateExhibitionBasho } from "@/engine/basho/ExhibitionBashoService";
import { EXHIBITION_BASE_STIPEND } from "@/constants/engine/exhibitionBasho";
import { jsaJungyoStipendMultiplier } from "@/constants/engine/jsaEra";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { runGovernanceReview } from "@/engine/governance/services/governanceReview";
import { planHeirLoans } from "@/engine/legacy/heirLoans";
import {
  CHRONIC_UNDERPERFORMANCE_BASHO,
  PRESTIGE_COLLAPSE_BAND,
  HEYA_FLOOR,
} from "@/constants/engine/economic";
import type { Rikishi } from "@/engine/types/rikishi";

// ── V22-43: tick-driven basho start must schedule Day 1 torikumi ──────────
// initializeBasho returns `matches: []`; the interactive path
// (BashoManager.buildStartBashoImpact) follows it with ensureRollingTorikumi
// which posts Days 1+2. The pre_basho → active_basho tick transition ran
// initializeBasho alone, and advanceBashoDay's ensureRollingTorikumi loops
// `d = currentDay(2)…` — Day 1 was never iterated, so every tick-driven
// basho silently fought 14 makuuchi bout-days instead of 15.
describe("V22-43 — tick-driven basho start schedules Day 1", () => {
  it("pre_basho → active_basho transition posts day-1 matches", () => {
    const world = MockFactory.createWorld({
      cyclePhase: "pre_basho",
      runtime: { interimDaysRemaining: 0 },
      currentBashoName: "hatsu",
    });
    // 10 makuuchi rikishi spread across three heyas — enough for a real
    // day-1 card (5 bouts) with no same-heya pairing pressure.
    for (let i = 0; i < 10; i++) {
      const r = MockFactory.createRikishi(`mk-${i}`, {
        division: "makuuchi",
        rank: "maegashira",
        rankNumber: i + 1,
        side: i % 2 === 0 ? "east" : "west",
        heyaId: `heya-${i % 3}`,
      });
      world.rikishi.set(r.id, r);
    }
    for (let h = 0; h < 3; h++) {
      const ids = [`mk-${h}`, `mk-${h + 3}`, `mk-${h + 6}`];
      if (h === 0) ids.push("mk-9");
      world.heyas.set(`heya-${h}`, MockFactory.createHeya(`heya-${h}`, { rikishiIds: ids }));
    }

    const resolved = resolveImpacts(world, [phase00_preflight(world)]);
    expect(resolved.cyclePhase).toBe("active_basho");
    expect(resolved.competition.basho).toBeDefined();
    const day1 = (resolved.competition.basho?.matches ?? []).filter((m) => m.day === 1);
    expect(day1.length, "tick-driven basho start must post Day 1 torikumi").toBeGreaterThan(0);
    expect(resolved.competition.basho?.postedThroughDay ?? 0).toBeGreaterThanOrEqual(1);
  });
});

// ── V22-24: san'yaku basho allowance must compose with patronage ──────────
// paySanyakuBashoAllowance and applyBashoPatronage both emit ABSOLUTE
// `economics` objects computed on the same postTeateWorld base; mergeImpacts'
// shallow per-id entity merge then lets patronage's economics replace the
// allowance's wholesale — the allowance is silently zeroed for every
// san'yaku rikishi (san'yaku ⊂ sekitori; overlap guaranteed).
describe("V22-24 — san'yaku allowance composes with basho patronage", () => {
  it("a komusubi receives BOTH the basho allowance and the patronage gift", () => {
    const komu = MockFactory.createRikishi("komu", {
      division: "makuuchi",
      rank: "komusubi",
      rankNumber: 1,
      currentBashoWins: 8,
      currentBashoLosses: 7,
      marketability: 80,
      economics: {
        cash: 1000,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 5000,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const leader = MockFactory.createRikishi("m-lead", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 2,
    });
    const world = MockFactory.createWorld({ currentBashoName: "hatsu" });
    world.rikishi.set("komu", komu);
    world.rikishi.set("m-lead", leader);
    world.competition.basho = MockFactory.createBasho({
      day: 15,
      bashoName: "hatsu",
      standings: new Map([
        ["m-lead", { wins: 13, losses: 2 }],
        ["komu", { wins: 8, losses: 7 }],
      ]),
    });

    const resolved = resolveImpacts(world, [concludeBashoCompetition(world)]);

    const contested = 15; // 8 wins + 7 losses → full allowance band
    const allowance = jsaSanyakuBashoAllowance("komusubi", contested);
    const bashoKey = `${world.year ?? 0}_${world.competition.bashoName ?? world.week ?? 0}`;
    const patronRng = rngForWorld(world, "economy", `patronage_komu_${bashoKey}`);
    const gift = Math.round(
      PATRONAGE_BASHO_BASE_BY_RANK.komusubi *
        outsideIncomeStarFactor(80) *
        (PATRONAGE_JITTER_MIN + patronRng.next() * PATRONAGE_JITTER_SPAN)
    );
    expect(allowance).toBeGreaterThan(0);
    expect(gift).toBeGreaterThan(0);
    // Pre-fix: patronage's absolute economics object (computed on the same
    // base as the allowance's) replaces it wholesale → cash = 1000 + gift,
    // the allowance vanishes. Correct: 1000 + allowance + gift.
    expect(resolved.rikishi.get("komu")!.economics!.cash).toBe(1000 + allowance + gift);
    expect(resolved.rikishi.get("komu")!.economics!.totalEarnings).toBe(
      5000 + allowance + gift
    );
  });
});

// ── V22-44: jungyo writes must read live rikishi, not the stale array ─────
// simulateExhibitionBasho(world, event, participants) iterates the STALE
// `participants` array captured upstream while `world` already carries newer
// rikishi (monthly salary/allowances applied earlier in the same tick). Every
// economics/fatigue/jungyoToursAttended write spreads the stale object — the
// stipend lands but the month's other credits are reverted for every
// participant.
describe("V22-44 — jungyo writes compose on live rikishi state", () => {
  it("stipend adds to LIVE cash and attendance increments the LIVE count", () => {
    const world = MockFactory.createWorld();
    const live = MockFactory.createRikishi("jungyo-r", {
      heyaId: "heya-a",
      economics: {
        cash: 100_000,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 0,
      },
      fatigue: 30,
      jungyoToursAttended: 3,
    });
    world.rikishi.set("jungyo-r", live);
    // Stale snapshot — captured before the month's salary landed.
    const stale: Rikishi = {
      ...live,
      economics: { ...live.economics!, cash: 5_000 },
      jungyoToursAttended: 1,
    };

    const impact = simulateExhibitionBasho(world, "hatsu-jungyo", [stale]);
    const resolved = resolveImpacts(world, [impact]);

    const stipend = Math.round(
      EXHIBITION_BASE_STIPEND * jsaJungyoStipendMultiplier(world.year ?? DEFAULT_START_YEAR)
    );
    const out = resolved.rikishi.get("jungyo-r")!;
    // Pre-fix: the stipend spreads the stale economics object → cash = 5_000
    // + stipend (the 95k of intervening credits vanish). Correct: live base.
    expect(
      out.economics!.cash,
      "stipend must add to live cash — stale spread reverts intervening credits"
    ).toBe(100_000 + stipend);
    // Pre-fix: 1 + 1 = 2. Correct: 3 + 1 = 4.
    expect(out.jungyoToursAttended, "attendance must increment the live count").toBe(4);
  });
});

// ── V22-33: ichimon bailout must not draw on a queued-for-deletion heya ────
// benefactorsByIchimon is built once from the frozen pre-review world; a heya
// merger-deleted earlier in the same sorted pass stays eligible. The gift
// then debits the dead stable (the write dies with the entity) while
// crediting the receiver — minting FACTION_BAILOUT_AMOUNT out of thin air.
describe("V22-33 — ichimon bailout skips benefactors queued for deletion", () => {
  it("a merger-deleted clan-mate is not debited and no gift is minted", () => {
    const world = MockFactory.createWorld();
    world.playerHeyaId = "heya-10";

    // Rich but chronically failing — enters the frozen benefactor map, then a
    // non-financial merger deletes it earlier in the same sorted pass (ids
    // sort it before the distressed receiver).
    world.heyas.set(
      "heya-00-benefactor",
      MockFactory.createHeya("heya-00-benefactor", {
        ichimon: "Dewanoumi",
        funds: 80_000_000,
        consecutiveUnderperformanceBasho: CHRONIC_UNDERPERFORMANCE_BASHO,
        prestigeBand: PRESTIGE_COLLAPSE_BAND,
        rikishiIds: [],
      })
    );
    // Distressed receiver — an existing benefactor loan makes
    // issueBailoutLoanIfNeeded early-return, so the clan gift is the only
    // rescue; funds -5M + FACTION_BAILOUT_AMOUNT >= 0 → rescuable.
    world.heyas.set(
      "heya-01-distressed",
      MockFactory.createHeya("heya-01-distressed", {
        ichimon: "Dewanoumi",
        funds: -5_000_000,
        runwayBand: "desperate",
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
      })
    );
    // Merger target for the failing heya — same clan, modest+ prestige.
    world.heyas.set(
      "heya-02-target",
      MockFactory.createHeya("heya-02-target", {
        ichimon: "Dewanoumi",
        funds: 10_000_000,
        prestigeBand: "respected",
      })
    );
    // Fillers — mergers are blocked at or below HEYA_FLOOR.
    for (let i = 10; world.heyas.size <= HEYA_FLOOR; i++) {
      world.heyas.set(
        `heya-${i}`,
        MockFactory.createHeya(`heya-${i}`, { prestigeBand: "modest" })
      );
    }

    const impact = runGovernanceReview(world);

    // The benefactor really was deleted earlier in the same pass.
    expect(impact.deletedEntities?.heyaIds).toContain("heya-00-benefactor");
    // Pre-fix: the dead heya is debited to 70M and the receiver credited —
    // FACTION_BAILOUT_AMOUNT minted. Correct: no funds write on a deleted
    // entity and no ichimon_bailout gift at all (it was the only clan-x
    // benefactor).
    expect(
      impact.entities?.heyaUpdates?.get("heya-00-benefactor")?.funds
    ).toBeUndefined();
    // The minted credit is the other half: no gift → no funds write on the
    // receiver either (loan skipped via existing benefactor loan).
    expect(
      impact.entities?.heyaUpdates?.get("heya-01-distressed")?.funds
    ).toBeUndefined();
    const gifts = (impact.events ?? []).filter(
      (e) => (e.data as Record<string, unknown>)?.incident === "ichimon_bailout"
    );
    expect(gifts).toHaveLength(0);
  });
});

// ── V22-34: a second heir loan from one donor must not resurrect the first ──
// The donor-side roster write spreads `donorHeya.rikishiIds` — the FROZEN
// pre-pass list. When a second receiver draws from the same donor in one
// pass, its filter removes only the second heir and re-adds the first:
// heir-1 ends up on receiver-1's roster AND back on the donor's — a ghost
// entry / double-ownership. Read the queued rikishiIds from the builder
// (the governanceReview.ts:92 queued-funds pattern) instead.
describe("V22-34 — donor roster reads the queued list, not the frozen one", () => {
  it("two loans from one donor leave the donor roster empty, not [heir-1]", () => {
    const world = MockFactory.createWorld();
    world.playerHeyaId = "heya-player";

    // Donor — young master auto-passes donorHeyaKeepsDepth (age < 62), so
    // both heirs are lendable in one pass.
    world.heyas.set(
      "heya-donor",
      MockFactory.createHeya("heya-donor", {
        rikishiIds: ["heir-1", "heir-2"],
        rosterTarget: 10,
      })
    );
    world.oyakata.set(
      "oyakata_heya-donor",
      MockFactory.createOyakata("oyakata_heya-donor", { heyaId: "heya-donor", age: 50 })
    );
    for (const hid of ["heir-1", "heir-2"]) {
      world.rikishi.set(
        hid,
        MockFactory.createRikishi(hid, {
          heyaId: "heya-donor",
          division: "makuuchi",
          sekitoriBashoCount: 20, // meetsInheritBar
        })
      );
    }

    // Two receivers — masters past the 64 cliff, no qualifying heirs, viable
    // rosters (3 members > min(8, rosterTarget/2=2)). Insertion order makes
    // recv-a iterate first.
    for (const hid of ["heya-recv-a", "heya-recv-b"]) {
      const members = [`${hid}-m1`, `${hid}-m2`, `${hid}-m3`];
      world.heyas.set(
        hid,
        MockFactory.createHeya(hid, { rikishiIds: members, rosterTarget: 4 })
      );
      world.oyakata.set(
        `oyakata_${hid}`,
        MockFactory.createOyakata(`oyakata_${hid}`, { heyaId: hid, age: 65 })
      );
      // Unqualified members — makushita below the top-10 fallback, no
      // sekitori history → hasQualifiedHeir stays false, and they can never
      // be picked as donors themselves.
      for (const mid of members) {
        world.rikishi.set(
          mid,
          MockFactory.createRikishi(mid, {
            heyaId: hid,
            division: "makushita",
            rankNumber: 15,
          })
        );
      }
    }

    const resolved = resolveImpacts(world, [planHeirLoans(world)]);

    // Both loans landed — first-fit order sends heir-1 to recv-a, heir-2 to recv-b.
    expect(resolved.rikishi.get("heir-1")!.heyaId).toBe("heya-recv-a");
    expect(resolved.rikishi.get("heir-2")!.heyaId).toBe("heya-recv-b");
    // Pre-fix: the second donor write spreads the frozen [heir-1, heir-2]
    // minus heir-2 → donor roster resolves to ["heir-1"], a ghost entry —
    // heir-1 sits on recv-a's roster with heyaId recv-a yet is still listed
    // as a donor member. Correct: queued-read filter leaves the donor empty.
    expect(resolved.heyas.get("heya-donor")!.rikishiIds).toEqual([]);
    expect(resolved.heyas.get("heya-recv-a")!.rikishiIds).toContain("heir-1");
    expect(resolved.heyas.get("heya-recv-b")!.rikishiIds).toContain("heir-2");
  });
});
