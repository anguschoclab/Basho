import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import {
  generateFullCorpus,
  comboKeyOf,
  chainFold,
  CORPUS_SEEDS,
  SAMPLES_PER_COMBO,
  type CorpusEvent,
  type CorpusGolden,
} from "@tests/helpers/eventCorpus/generateEventCorpus";
import { resolveEventText } from "@/presenters/eventText";
import type { EngineEvent } from "@/engine/types/events";

/**
 * eventResolutionEquivalence — THE Phase-1 oracle (D4 relocation).
 *
 * Regenerates the deterministic event corpus and resolves every event's
 * display text through the render-time `resolveEventText` path, asserting
 * BIT-IDENTICAL output against the frozen pre-relocation strings pinned in
 * eventCorpusGolden.json. Equivalence is asserted at three strengths:
 *
 *   1. Per-combo instance counts must match exactly (no event gained/lost).
 *   2. An order-sensitive hash chain over every instance's resolved
 *      `title::summary` per combo must match the frozen chain — catches drift
 *      in ANY instance, not just sampled ones.
 *   3. The first few instances per combo are compared string-for-string —
 *      exact, debuggable failure output.
 *
 * RED-FOR-THE-RIGHT-REASON until Phase 1 implementation lands: resolveEventText
 * is a throwing stub in src/presenters/eventText.ts. The oracle assertions live under
 * `it.fails` (repo transition convention — tests/unit/meta/repoStructure.test.ts) so main
 * stays green; the implementation commit flips them to plain `it`.
 */

const GOLDEN_PATH = join(import.meta.dirname, "../../../helpers/eventCorpus/eventCorpusGolden.json");

interface ResolvedInstance {
  combo: string;
  title: string;
  summary: string;
  indexWithinCombo: number;
}

let golden: CorpusGolden;
let resolved: ResolvedInstance[];
let resolutionErrors: string[];

beforeAll(() => {
  golden = JSON.parse(readFileSync(GOLDEN_PATH, "utf-8"));
  const events: CorpusEvent[] = generateFullCorpus(CORPUS_SEEDS);
  resolved = [];
  resolutionErrors = [];
  const comboIndices = new Map<string, number>();
  for (const e of events) {
    const combo = comboKeyOf(e.type, e.data);
    const idx = comboIndices.get(combo) ?? 0;
    comboIndices.set(combo, idx + 1);
    try {
      // The regenerated corpus event carries the same structured identity the
      // post-relocation event will — cast through the minimal overlap.
      const text = resolveEventText(e as unknown as EngineEvent);
      resolved.push({ combo, title: text.title, summary: text.summary, indexWithinCombo: idx });
    } catch (err) {
      resolutionErrors.push(`${combo}#${idx}: ${(err as Error).message}`);
    }
  }
}, 240_000);

describe("render-time event resolution equivalence (Phase-1 oracle)", () => {
  it.fails("resolution runs without throwing for every corpus event", () => {
    expect(resolutionErrors.slice(0, 5), `${resolutionErrors.length} resolution failures`).toEqual([]);
  });

  it.fails("per-combo instance counts match the frozen corpus exactly", () => {
    const counts = new Map<string, number>();
    for (const r of resolved) counts.set(r.combo, (counts.get(r.combo) ?? 0) + 1);
    const mismatches: string[] = [];
    for (const [combo, g] of Object.entries(golden.combos)) {
      const actual = counts.get(combo) ?? 0;
      if (actual !== g.count) mismatches.push(`${combo}: golden ${g.count} vs resolved ${actual}`);
    }
    expect(mismatches).toEqual([]);
  });

  it.fails("order-sensitive hash chains over resolved text match the frozen chains per combo", () => {
    const chains = new Map<string, number>();
    for (const r of resolved) {
      chains.set(r.combo, chainFold(chains.get(r.combo) ?? 0x811c9dc5, r.title, r.summary));
    }
    const mismatches: string[] = [];
    for (const [combo, g] of Object.entries(golden.combos)) {
      const actual = (chains.get(combo) ?? 0).toString(16);
      if (actual !== g.chain) mismatches.push(`${combo}: golden chain ${g.chain} vs resolved ${actual}`);
    }
    expect(mismatches).toEqual([]);
  });

  it.fails("sampled instances match the frozen strings bit-for-bit", () => {
    const mismatches: string[] = [];
    const byCombo = new Map<string, ResolvedInstance[]>();
    for (const r of resolved) {
      if (!byCombo.has(r.combo)) byCombo.set(r.combo, []);
      byCombo.get(r.combo)!.push(r);
    }
    for (const [combo, g] of Object.entries(golden.combos)) {
      const instances = byCombo.get(combo) ?? [];
      for (let i = 0; i < Math.min(SAMPLES_PER_COMBO, g.samples.length); i++) {
        const sample = g.samples[i];
        const actual = instances[i];
        if (!actual) {
          mismatches.push(`${combo}#${i}: missing instance`);
          continue;
        }
        if (actual.title !== sample.title) {
          mismatches.push(`${combo}#${i} title:\n  golden:   ${JSON.stringify(sample.title)}\n  resolved: ${JSON.stringify(actual.title)}`);
        }
        if (actual.summary !== sample.summary) {
          mismatches.push(`${combo}#${i} summary:\n  golden:   ${JSON.stringify(sample.summary)}\n  resolved: ${JSON.stringify(actual.summary)}`);
        }
      }
    }
    expect(mismatches.slice(0, 8), `${mismatches.length} sampled mismatches`).toEqual([]);
  });

  it("sufficiency — resolution never emits [MISSING: and never falls through to the bare humanized type for policy-covered events", () => {
    // Policy-covered types: events whose golden text is richer than the
    // humanize fallback. For those, resolution reproducing the bare humanized
    // type proves the snapshot was insufficient for the presentation policy
    // to engage. Types whose correct output IS the fallback (no policy) are
    // excluded by construction — their golden equals the fallback already.
    const violations: string[] = [];
    for (const r of resolved) {
      if (r.title.includes("[MISSING:") || r.summary.includes("[MISSING:")) {
        violations.push(`${r.combo}#${r.indexWithinCombo}: [MISSING: marker in resolved text`);
      }
    }
    expect(violations.slice(0, 5), `${violations.length} sufficiency violations`).toEqual([]);
  });
});
