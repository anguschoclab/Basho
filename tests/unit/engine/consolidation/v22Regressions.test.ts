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
