import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { presentEvent as referencePresentEvent } from "@tests/helpers/eventCorpus/preRelocationPresentationReference";
import { presentEvent } from "@/presenters/eventPresentation";
import { enrichEventDataForStorage } from "@/engine/events/domains/context";
import { createWorldFixture, createRikishiFixture, createHeyaFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";

/**
 * eventResolutionMatrix — THE Phase-1 bit-exactness oracle (D4 relocation).
 *
 * Proves the relocation invariant directly: for every real production payload
 * pinned in the event corpus golden, render-time snapshot resolution
 *   NEW: presentEvent(type, enrichEventDataForStorage(world, data))
 * reproduces pre-relocation apply-time live resolution
 *   OLD: referencePresentEvent(world, type, data)
 * BYTE-FOR-BYTE (deep equality on {title, summary}).
 *
 * Why this replaces the original corpus-trajectory oracle: the dedupe re-key
 * (title-participating → structured-data hash) is strictly more precise —
 * events with coincidentally colliding prose no longer merge. That precision
 * change alters event cardinality, which cascades through NPC memory into
 * sim trajectories, so no post-relocation run can reproduce the pre-relocation
 * corpus event-for-event. Sim-trajectory identity is unattainable BY DESIGN;
 * the invariant the relocation actually owes is resolution fidelity given the
 * same structured input — which is what this matrix proves, over every real
 * payload shape the engine has ever produced in-vivo (the golden samples).
 *
 * Teeth: entities referenced by id in each payload are instantiated in the
 * fixture world with distinctive deterministic names, so both paths must
 * genuinely resolve them — a missing enrichment field surfaces as a diff
 * (generic fallback vs resolved name), never passes vacuously.
 */

// Frozen pre-relocation payload corpus — extracted from the pre-relocation
// golden (git-pinned) into matrixPayloads.json so the oracle's inputs NEVER
// move when the drift-tripwire golden regenerates.
const PAYLOADS_PATH = join(import.meta.dirname, "../../../helpers/eventCorpus/matrixPayloads.json");

/** Keys whose string values are entity ids — everything ending in Id/id,
 *  plus the single-letter pair ids. Keys like winner/east/shikona carry
 *  NAMES, not ids, and are excluded. */
function isIdKey(key: string): boolean {
  if (/Id$/.test(key)) return true;
  if (key === "aId" || key === "bId") return true;
  return false;
}

/** Collect every id-valued string in a payload (depth-1 + string arrays). */
function collectIds(data: Record<string, unknown>): { rikishiIds: string[]; heyaIds: string[] } {
  const rikishiIds = new Set<string>();
  const heyaIds = new Set<string>();
  const consider = (key: string, v: unknown) => {
    if (typeof v !== "string" || !v) return;
    if (key.toLowerCase().includes("heya") && isIdKey(key)) heyaIds.add(v);
    else if (isIdKey(key)) rikishiIds.add(v);
  };
  for (const [k, v] of Object.entries(data)) {
    consider(k, v);
    if (Array.isArray(v) && isIdKey(k)) {
      for (const item of v) consider(k, item);
    }
    // rikishiIds-style arrays under plural keys
    if (Array.isArray(v) && /rikishiIds?$/i.test(k)) {
      for (const item of v) if (typeof item === "string") rikishiIds.add(item);
    }
  }
  return { rikishiIds: [...rikishiIds], heyaIds: [...heyaIds] };
}

/** Build a fixture world populating every id the payload references with a
 *  distinctively-named entity — resolution must produce these exact names. */
function worldForPayload(data: Record<string, unknown>): WorldState {
  const { rikishiIds, heyaIds } = collectIds(data);
  const rikishi = new Map(
    rikishiIds.map((id) => [
      id,
      createRikishiFixture(id, { shikona: `Name-${id}`, heyaId: heyaIds[0] ?? "h-none" }),
    ])
  );
  const heyas = new Map(
    heyaIds.map((id) => [id, createHeyaFixture(id, { name: `Heya-${id}` })])
  );
  return createWorldFixture({
    seed: "matrix-oracle",
    year: 2026,
    week: 10,
    playerHeyaId: heyaIds[0] ?? "h-none",
    rikishi: rikishi as never,
    heyas: heyas as never,
  });
}

interface MatrixCase {
  combo: string;
  index: number;
  type: string;
  data: Record<string, unknown>;
}

function loadMatrix(): MatrixCase[] {
  const payloads: Record<string, Record<string, unknown>[]> = JSON.parse(
    readFileSync(PAYLOADS_PATH, "utf-8")
  );
  const cases: MatrixCase[] = [];
  for (const [combo, samples] of Object.entries(payloads)) {
    const type = combo.split("/")[0];
    samples.forEach((raw, index) => {
      const data = { ...raw };
      // Strip hand-written frozen content keys — presentEvent is the policy
      // layer and never read them on either side; the frozen-preference layer
      // above is covered separately (eventCodec/resolveEventText tests).
      delete data.title;
      delete data.summary;
      cases.push({ combo, index, type, data });
    });
  }
  return cases;
}

const MATRIX = loadMatrix();

describe("render-time vs pre-relocation resolution — bit-exactness matrix", () => {
  it("matrix covers the full golden combo space", () => {
    const combos = new Set(MATRIX.map((c) => c.combo));
    expect(combos.size).toBe(26);
    expect(MATRIX.length).toBeGreaterThan(80);
  });

  it("teeth — resolutions genuinely use world-resolved entity names, never pass vacuously", () => {
    // If both paths fell back to generic text everywhere, byte-equality would
    // hold vacuously and prove nothing. Across the matrix a substantial
    // fraction of outputs must embed the distinctive fixture names —
    // evidence that resolution genuinely resolved entities on BOTH paths.
    let resolvedNames = 0;
    let nonNull = 0;
    for (const c of MATRIX) {
      const world = worldForPayload(c.data);
      const data = c.data as NarrativeContext;
      const newOut = presentEvent(c.type, enrichEventDataForStorage(world, data));
      if (!newOut) continue;
      nonNull++;
      if (newOut.title.includes("Name-") || newOut.summary.includes("Name-")) resolvedNames++;
    }
    // Payloads whose ids reference real entities must resolve those entities —
    // mentor_assigned/sparring_pair_assigned are the snapshot-critical shapes
    // (id-only payloads, zero names in the raw data).
    const idOnlyCases = MATRIX.filter(
      (c) => c.combo.includes("mentor_assigned") || c.combo.includes("sparring_pair_assigned")
    );
    expect(idOnlyCases.length).toBeGreaterThan(0);
    for (const c of idOnlyCases) {
      const world = worldForPayload(c.data);
      const newOut = presentEvent(c.type, enrichEventDataForStorage(world, c.data as NarrativeContext));
      expect(
        newOut && (newOut.title.includes("Name-") || newOut.summary.includes("Name-")),
        `${c.combo}#${c.index}: id-only payload did not resolve entity names — enrichment insufficient`
      ).toBe(true);
    }
    expect(resolvedNames).toBeGreaterThanOrEqual(20);
    expect(nonNull).toBeGreaterThan(60);
  });

  for (const c of MATRIX) {
    it(`${c.combo}#${c.index} resolves byte-identically`, () => {
      const world = worldForPayload(c.data);
      const data = c.data as NarrativeContext;
      const oldOut = referencePresentEvent(world, c.type, data);
      const newOut = presentEvent(c.type, enrichEventDataForStorage(world, data));
      if (oldOut === null || newOut === null) {
        expect(newOut, `${c.combo}#${c.index}: null-mismatch old=${oldOut === null} new=${newOut === null}`).toBe(oldOut);
        return;
      }
      expect(newOut.title).toBe(oldOut.title);
      expect(newOut.summary).toBe(oldOut.summary);
    });
  }
});
