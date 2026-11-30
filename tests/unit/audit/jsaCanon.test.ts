/**
 * jsaCanon — canonical pins for the settled JSA rules ledger.
 *
 * `docs/audit/rules-divergence-report.md` reconciled coded rules against real
 * JSA practice (31 items, all FIXED/ALIGNED/GAME-DEVIATION). The behavior-level
 * regressions live in `tests/unit/engine/consolidation/v*NRegressions` and the
 * domain suites; this file pins the *constants* the ledger fixed so a future
 * edit can't silently un-fix a number. Each test cites its ledger row (#N).
 *
 * Items already covered behaviorally are mapped, not duplicated:
 *   #1 kinboshi-not-on-hansoku    → bout/boutAchievements.test.ts
 *   #6 tomoe-sen + day-15 playoffs → lifecycle/PlayoffResolver.test.ts,
 *                                    consolidation/v21Regressions.test.ts
 *   #9 kensho non-makuuchi → none  → economy/kenshoSplit.test.ts (:227)
 *   #13 fusenpai/absence W-L-A     → consolidation/v21Regressions.test.ts
 *   #26 foreign slot binds at debut → audit/foreign-limit-consistency.test.ts
 *   #27 no roster cap / free agency → audit/roster-cap-and-free-agency.test.ts
 *   #28 maezumo pairing/graduation  → basho/maezumoPrelims.test.ts
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import {
  JSA_REVISION_YEAR,
  jsaSekitoriSalary,
  jsaYushoPrize,
  jsaSanshoPrize,
} from "@/constants/engine/jsaEra";
import { KENSHO_SPLIT, MYOSEKI_TOTAL_COUNT } from "@/constants/engine/economic";
import {
  NEW_APPRENTICE_MAX_AGE,
  TSUKEDASHI_MAX_AGE,
  MAKUSHITA_TSUKEDASHI_RANK,
  SANDANME_TSUKEDASHI_RANK,
} from "@/constants/engine/recruitment";
import { SENSHURAKU_DAY } from "@/constants/engine/calendar";
import {
  MAEZUMO_BOUT_DAYS,
  MAEZUMO_WINS_TO_GRADUATE,
  MAEZUMO_MAX_BOUTS,
} from "@/engine/basho/maezumoPrelims";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");

describe("JSA canon — era table (#5, #8, #10, #11)", () => {
  it("the July-2026 revision engages from Hatsu 2027", () => {
    expect(JSA_REVISION_YEAR).toBe(2027);
  });

  it("yusho prizes double at the revision (makuuchi ¥10M→¥20M, juryo ¥2M→¥3M)", () => {
    expect(jsaYushoPrize("makuuchi", 2026)).toBe(10_000_000);
    expect(jsaYushoPrize("makuuchi", 2027)).toBe(20_000_000);
    expect(jsaYushoPrize("juryo", 2026)).toBe(2_000_000);
    expect(jsaYushoPrize("juryo", 2027)).toBe(3_000_000);
  });

  it("sansho prize is ¥2M → ¥3M at the revision", () => {
    expect(jsaSanshoPrize(2026)).toBe(2_000_000);
    expect(jsaSanshoPrize(2027)).toBe(3_000_000);
  });

  it("komusubi is sanyaku — same salary band as sekiwake (#8, #22)", () => {
    // The tier-shift bug priced komusubi at maegashira money.
    expect(jsaSekitoriSalary("komusubi", 2026)).toBe(jsaSekitoriSalary("sekiwake", 2026));
    expect(jsaSekitoriSalary("komusubi", 2026)).toBe(1_800_000);
    expect(jsaSekitoriSalary("komusubi", 2027)).toBe(2_000_000);
    expect(jsaSekitoriSalary("yokozuna", 2027)).toBe(3_300_000);
    expect(jsaSekitoriSalary("juryo", 2026)).toBe(1_100_000);
  });
});

describe("JSA canon — kensho split (#9)", () => {
  it("¥70,000 envelope splits ¥10k cash / ¥50k retirement / ¥10k JSA fee", () => {
    // Natsu 2025 split; the makuuchi-only gate is behavior-pinned in
    // kenshoSplit.test.ts — these are the amounts the gate guards.
    expect(KENSHO_SPLIT).toEqual({ cash: 10_000, retirement: 50_000, jsaFee: 10_000 });
  });
});

describe("JSA canon — myoseki pool (#20)", () => {
  it("elder stock is capped at the real 105 shares", () => {
    expect(MYOSEKI_TOTAL_COUNT).toBe(105);
  });
});

describe("JSA canon — recruit eligibility & tsukedashi (#28)", () => {
  it("shin-deshi kensa age gates: standard under-23, tsukedashi under-25", () => {
    expect(NEW_APPRENTICE_MAX_AGE).toBe(23);
    expect(TSUKEDASHI_MAX_AGE).toBe(25);
  });

  it("tsukedashi placements: makushita Ms60 / sandanme Sd80", () => {
    expect(MAKUSHITA_TSUKEDASHI_RANK).toBe(60);
    expect(SANDANME_TSUKEDASHI_RANK).toBe(80);
  });

  it("non-tsukedashi maezumo: bouts on days 3/5/7, max 3, graduate on 2 wins", () => {
    expect([...MAEZUMO_BOUT_DAYS]).toEqual([3, 5, 7]);
    expect(MAEZUMO_MAX_BOUTS).toBe(3);
    expect(MAEZUMO_WINS_TO_GRADUATE).toBe(2);
  });
});

describe("JSA canon — senshuraku (#6)", () => {
  it("all playoff rounds contest on day 15", () => {
    expect(SENSHURAKU_DAY).toBe(15);
  });
});

describe("JSA canon — venue (#30)", () => {
  // Ring constant note: the ledger's mislabeled RING_RADIUS_METERS was
  // relabeled RING_DIAMETER_METERS (4.55m diameter) and later removed as a
  // dead export; the combat spatial model uses its own sim-scale units in
  // types/combat-spatial.ts. The durable venue pin lives below.
  it("Nagoya moved to IG Arena from 2025 (era-aware venue)", () => {
    const src = readFileSync(
      join(PROJECT_ROOT, "src/engine/bard/narrativeContext.ts"),
      "utf-8"
    );
    // era override threshold — venueNameFor("Nagoya", year>=2025) → "IG Arena"
    expect(src).toContain('"IG Arena"');
    expect(src).toMatch(/year >= 2025/);
  });
});
