/**
 * v22 consolidation pins — every test encodes the CORRECT contract for a
 * bug-registry-v21 §1a item and must fail (RED) against the pre-fix
 * implementation, then pass once the fix lands.
 *
 * Item ids reference docs/audit/bug-registry-v21.md §1a queue.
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
      _interimDaysRemaining: 0,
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
    expect(resolved.currentBasho).toBeDefined();
    const day1 = (resolved.currentBasho?.matches ?? []).filter((m) => m.day === 1);
    expect(day1.length, "tick-driven basho start must post Day 1 torikumi").toBeGreaterThan(0);
    expect(resolved.currentBasho?.postedThroughDay ?? 0).toBeGreaterThanOrEqual(1);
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
    world.currentBasho = MockFactory.createBasho({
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
    const bashoKey = `${world.year ?? 0}_${world.currentBashoName ?? world.week ?? 0}`;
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
