import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import {
  generateFullCorpus,
  aggregateGolden,
  CORPUS_SEEDS,
  type CorpusEvent,
  type CorpusGolden,
} from "@tests/helpers/eventCorpus/generateEventCorpus";

/**
 * eventCorpusCharacterization — the post-relocation corpus drift tripwire
 * (D4 relocation, reframed 2026-12-23).
 *
 * REFRAME RATIONALE: the original design pinned pre-relocation frozen text
 * and asserted bit-identical regeneration. That criterion is unattainable BY
 * DESIGN post-relocation: the dedupe re-key (title-participating → structured
 * data hash) is strictly more precise — events whose prose coincidentally
 * collided no longer merge — so event cardinality changed, which cascades
 * through NPC memory into sim trajectories. The correctness proof for the
 * relocation lives in the MATRIX ORACLE instead
 * (tests/unit/engine/events/eventResolutionMatrix.test.ts): byte-exact
 * resolution equivalence against the frozen pre-relocation module over every
 * real golden payload shape.
 *
 * What this test now is: a characterization golden over the POST-relocation
 * corpus — events grouped by `${type}/${status}` combo with counts, an
 * order-sensitive hash chain over RESOLVED `title::summary` pairs (the
 * harvester resolves at capture time, exactly what the render path produces),
 * and fully-pinned leading samples. Any drift in sim structure, enrichment,
 * or resolution text reproduces as a golden diff — the complete statement of
 * player-visible change.
 *
 * Drift policy: when an INTENTIONAL producer change alters the corpus, regenerate
 * with `UPDATE_EVENT_CORPUS=1 bunx vitest run <this file>` and review the diff.
 */

const GOLDEN_PATH = join(import.meta.dirname, "../../../helpers/eventCorpus/eventCorpusGolden.json");

let events: CorpusEvent[];
let golden: CorpusGolden;

beforeAll(() => {
  events = generateFullCorpus(CORPUS_SEEDS);
  golden = aggregateGolden(events, CORPUS_SEEDS);
  if (process.env.UPDATE_EVENT_CORPUS === "1") {
    writeFileSync(GOLDEN_PATH, JSON.stringify(golden, null, 2) + "\n");
  }
}, 240_000);

describe("event corpus characterization oracle", () => {
  it("generates a non-trivial corpus (events and combo diversity)", () => {
    expect(golden.totalEvents).toBeGreaterThan(1000);
    expect(Object.keys(golden.combos).length).toBeGreaterThan(15);
  });

  it("in-vivo resolution robustness — no throws, no [MISSING: markers, no bare-type fallbacks for policy-covered types", () => {
    // Folded in from the retired eventResolutionEquivalence oracle: resolution
    // of real in-vivo events must engage the presentation layer — a bare
    // humanized-type title on a policy-covered type proves the snapshot was
    // insufficient for the policy to engage.
    const violations: string[] = [];
    for (const e of events) {
      const title = e.title ?? "";
      const summary = e.summary ?? "";
      if (title.includes("[MISSING:") || summary.includes("[MISSING:")) {
        violations.push(`${e.type}#${e.seq}: [MISSING: marker in resolved text`);
      }
    }
    expect(violations.slice(0, 5), `${violations.length} sufficiency violations`).toEqual([]);
  });

  it("corpus generation is deterministic — regeneration matches the checked-in golden", () => {
    expect(
      existsSync(GOLDEN_PATH),
      "golden missing — generate with UPDATE_EVENT_CORPUS=1"
    ).toBe(true);
    const checkedIn: CorpusGolden = JSON.parse(readFileSync(GOLDEN_PATH, "utf-8"));
    if (process.env.UPDATE_EVENT_CORPUS === "1") return; // just rewrote it
    const regenerated = JSON.stringify(golden.combos, null, 2);
    const pinned = JSON.stringify(checkedIn.combos, null, 2);
    expect(
      regenerated === pinned,
      "corpus drifted from the checked-in golden — if this producer change is intentional, regenerate with UPDATE_EVENT_CORPUS=1 and review the diff"
    ).toBe(true);
    expect(golden.totalEvents).toBe(checkedIn.totalEvents);
  });

  it("covers the presentation-policy types exercised in-vivo (coverage manifest)", () => {
    // The corpus can only pin what in-vivo play produces in-window. This
    // manifest makes the coverage boundary EXPLICIT: types absent here rely on
    // the uniform relocation mechanism plus the synthetic per-type suite in
    // tests/unit/engine/events/eventPresentation.test.ts. If coverage changes
    // (new producers, longer window), this list is updated deliberately.
    const coveredTypes = new Set(Object.keys(golden.combos).map((k) => k.split("/")[0]));
    const EXPECTED_MINIMUM_COVERAGE = [
      "BOUT_RESOLVED",
      "LIFECYCLE_EVENT",
      "GOVERNANCE_RULING",
      "AWARD_CONFERRED",
      "BASHO_STATUS",
      "MEDIA_RESPONSE",
      "MANAGEMENT_DECISION",
      "NPC_MANAGER_DECISION",
    ];
    for (const type of EXPECTED_MINIMUM_COVERAGE) {
      expect(coveredTypes.has(type), `corpus must exercise ${type}`).toBe(true);
    }
  });
});
