import { describe, it, expect, beforeAll } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { BardEngine } from "@/engine/bard/BardEngine";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { HEIRLOAN_DIAG } from "@/engine/legacy/heirLoans";
import { WELFARE_DIAG } from "@/engine/tick/phases/welfare/transitions";

/**
 * Succession-rescue + sanction-recovery integration (Commits 8 & 8b).
 *
 * MEASURED PRE-REPAIR BASELINE (probe-sanction-trap, 10yr batch harness):
 * 18 sanction episodes, ZERO exits — the sanctioned state was a one-way
 * ratchet; risk pinned 90-100 even for a 257M-funds/recovery-79 stable;
 * 56% of the league sanctioned by year 3. Every closing stable in the
 * closure autopsy had been sanctioned 95-406 weeks, which excludes them
 * from heir-loan rescue by design — the sanction trap was the effective
 * closure conveyor.
 *
 * This test pins the repaired in-vivo behavior end-to-end over a 3-year
 * batch-autosim advance:
 *  1. sanction episodes now RESOLVE — entries occur AND at least one
 *     stable leaves the sanctioned state through the cleanup path
 *     (sanctions_lifted), measured via the WELFARE_DIAG funnel counters
 *     rather than event log or snapshot diffing: the events are
 *     non-durable and trim out of the rolling buffer within months, and
 *     year-boundary snapshots miss episodes that resolve inside one
 *     calendar year (typical post-repair durations are 16-42 weeks),
 *  2. the league-wide sanctioned share does not converge toward mass
 *     prevalence (pre-repair trajectory: 20% → 40% → 56% in 3 years),
 *  3. the heir-loan machinery engages in vivo (trigger counters advance —
 *     the unit-tier pins cover trigger logic; this is the end-to-end chain
 *     through the real tick pipeline).
 *
 * Counter assertions use before/after deltas: the DIAG records are
 * process-lifetime monotonic, so raw `> 0` checks would pass on
 * cross-test contamination rather than this sim's own behavior.
 *
 * Slow tier per the fast-by-default philosophy: multi-year simulation does
 * not belong in the unit suite. Harness note: the batch autosim harness
 * (runAutoSim — the player-facing auto-simulate path, precedented in
 * autoSimCoreLoop/yokozuna slow tests) advances the same weekly phases at
 * ~60-70s/year; the faithful daily harness costs ~4x that for no additional
 * coverage of the succession/welfare machinery, which lives entirely in the
 * weekly/yearly phases.
 */
describe("succession rescue + sanction recovery (multi-year faithful sim)", () => {
  const YEARS = 3;
  let sanctionedShareByYear: number[];
  let entriesDelta: number;
  let liftedDelta: number;
  let heirLoanTriggerDelta: number;

  beforeAll(async () => {
    await BardEngine.loadDomains();
    let w = generateInitialWorld("succession-sanction-recovery-seed");
    const entriesBefore = WELFARE_DIAG.sanctioned_entries ?? 0;
    const liftedBefore = WELFARE_DIAG.sanctions_lifted ?? 0;
    const heirTriggerBefore = HEIRLOAN_DIAG.trigger ?? 0;
    sanctionedShareByYear = [];
    for (let y = 0; y < YEARS; y++) {
      w = runAutoSim(w, {
        duration: { type: "years", count: 1 },
        stopConditions: [],
        verbosity: "minimal",
        delegationPolicy: "balanced",
        observerMode: true,
      }).finalWorld;
      let sanctionedNow = 0;
      for (const heya of w.heyas.values()) {
        if (heya.welfareState?.complianceState === "sanctioned") sanctionedNow++;
      }
      sanctionedShareByYear.push(sanctionedNow / Math.max(1, w.heyas.size));
    }
    entriesDelta = (WELFARE_DIAG.sanctioned_entries ?? 0) - entriesBefore;
    liftedDelta = (WELFARE_DIAG.sanctions_lifted ?? 0) - liftedBefore;
    heirLoanTriggerDelta = (HEIRLOAN_DIAG.trigger ?? 0) - heirTriggerBefore;
  }, 600_000);

  it("sanction episodes resolve — stables enter AND exit the sanctioned state", () => {
    // Entries must occur or the exit assertion is vacuous; exits are the
    // repaired behavior (pre-repair measured baseline: ZERO exits across
    // 18 episodes in the batch probe).
    expect(entriesDelta).toBeGreaterThan(0);
    expect(liftedDelta).toBeGreaterThan(0);
  });

  it("sanctioned share does not converge toward mass prevalence", () => {
    // Pre-repair the share marched 20% → 40% → 56% monotonically. With
    // mean-reversion the league equilibrates — year-3 share must stay clear
    // of the mass-prevalence band. 35% is generous headroom over the
    // measured post-repair equilibrium while still excluding the pre-repair
    // trajectory by a wide margin.
    const finalShare = sanctionedShareByYear[sanctionedShareByYear.length - 1];
    expect(finalShare).toBeLessThan(0.35);
  });

  it("heir-loan machinery engages in vivo through the real tick pipeline", () => {
    // The loan pass runs at yearly boundaries inside phase06_oyakata_prep.
    // Over 3 years in a 45-stable league with a front-loaded master-age wave,
    // the trigger must fire — a zero count means the chain is broken
    // regardless of what the unit-tier pins say about the logic in isolation.
    expect(heirLoanTriggerDelta).toBeGreaterThan(0);
  });
});
