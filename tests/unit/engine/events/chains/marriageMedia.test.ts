/**
 * marriageMedia.test.ts — W AB11 marriage-chain media extension (bard-only).
 *
 * Real sumo: a sekitori's wedding announcement is press coverage, not just
 * a private matter — the stablemaster comments, and when the family is
 * already inside the sport the relatives speak. The chain mechanics
 * (morale/momentum effects) are untouched — this is coverage texture only.
 *
 * The in-law variant is honestly data-gated: it requires a two-hop family
 * derivation (the marrying rikishi's sibling → that sibling's spouse → an
 * active rikishi). Generated family networks do not currently produce that
 * configuration (spouses mint as civilians), so the variant is dark in
 * practice until generation creates in-law links — the fixture builds it
 * by hand and the emission logic is correct for when the data exists.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { resolveChainStage } from "@/engine/events/chains/chainService";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
  createOyakataFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { PersonIdentity } from "@/engine/types/person";

const INSTANCE = "chain-rikishi_marriage-y0-w8";
const DECISION = `chain_${INSTANCE}`;

interface FixtureOpts {
  stageIdx?: number;
  withMaster?: boolean;
  withInLaw?: boolean;
}

function chainWorld(opts: FixtureOpts = {}): { world: WorldState; impact: StateImpact } {
  const groom = createRikishiFixture("r-groom", {
    heyaId: "h1",
    division: "makuuchi",
    rank: "maegashira",
    shikona: "Groomyama",
    personId: "p-groom",
  } as never);
  const heya = createHeyaFixture("h1", { funds: 5_000_000, rikishiIds: ["r-groom"], oyakataId: "oy-1" } as never);
  const oyakata = createOyakataFixture("oy-1", { heyaId: "h1", name: "Mastergawa" } as never);

  const rikishiMap = new Map([["r-groom", groom]]);
  const personIdentities = new Map<string, PersonIdentity>();

  if (opts.withInLaw) {
    // Two-hop fixture: groom → sister (sibling) → her spouse → active rikishi.
    const inLaw = createRikishiFixture("r-inlaw", {
      heyaId: "h1",
      division: "juryo",
      shikona: "Brotherinlawzo",
      personId: "p-inlaw",
    } as never);
    rikishiMap.set("r-inlaw", inLaw);
    personIdentities.set("p-groom", {
      id: "p-groom",
      familyRelations: [{ personId: "p-sister", relation: "sibling" }],
    } as never as PersonIdentity);
    personIdentities.set("p-sister", {
      id: "p-sister",
      familyRelations: [
        { personId: "p-groom", relation: "sibling" },
        { personId: "p-inlaw", relation: "spouse" },
      ],
    } as never as PersonIdentity);
    personIdentities.set("p-inlaw", {
      id: "p-inlaw",
      familyRelations: [{ personId: "p-sister", relation: "spouse" }],
    } as never as PersonIdentity);
  } else {
    personIdentities.set("p-groom", { id: "p-groom", familyRelations: [] } as never as PersonIdentity);
  }

  const world = createWorldFixture({
    week: 10,
    playerHeyaId: "h1",
    heyas: new Map([["h1", heya]]),
    rikishi: rikishiMap,
    activeRikishiIds: new Set(rikishiMap.keys()),
    oyakata: opts.withMaster === false ? new Map() : new Map([["oy-1", oyakata]]),
    personIdentities,
    activeChains: {
      [INSTANCE]: {
        chainId: "rikishi_marriage",
        stageIdx: opts.stageIdx ?? 1, // announcement
        heyaId: "h1",
        rikishiId: "r-groom",
        nextStageDueWeek: 10,
      },
    },
  } as never);

  const builder = createImpactBuilder("test");
  resolveChainStage(world, builder, DECISION, "first");
  return { world, impact: builder.build() };
}

function coverageTexts(impact: StateImpact): string[] {
  const texts: string[] = [];
  for (const event of impact.events ?? []) {
    const narrative = (event.data as { narrative?: { text: string; tags?: string[] }[] })?.narrative;
    if (Array.isArray(narrative)) {
      for (const line of narrative) {
        if (line.tags?.includes("marriage_media")) texts.push(line.text);
      }
    }
  }
  return texts;
}

describe("W AB11 — announcement coverage", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["chains", "media"]);
  });

  it("resolving the announcement stage emits media coverage naming the groom", () => {
    const { impact } = chainWorld();
    const coverage = coverageTexts(impact);
    expect(coverage.length).toBeGreaterThan(0);
    expect(coverage[0]).toContain("Groomyama");
  });

  it("master commentary names the stablemaster", () => {
    const { impact } = chainWorld();
    const coverage = coverageTexts(impact);
    expect(coverage.some((t) => t.includes("Mastergawa"))).toBe(true);
  });

  it("no coverage when the proposal stage resolves — wrong stage", () => {
    const { impact } = chainWorld({ stageIdx: 0 });
    expect(coverageTexts(impact)).toHaveLength(0);
  });

  it("no coverage when the resentment stage resolves — the marriage never happens", () => {
    const { impact } = chainWorld({ stageIdx: 2 });
    expect(coverageTexts(impact)).toHaveLength(0);
  });

  it("coverage never contains missing-token markers", () => {
    const { impact } = chainWorld({ withInLaw: true });
    for (const text of coverageTexts(impact)) {
      expect(text).not.toContain("[MISSING");
    }
  });
});

describe("W AB11 — in-law variant gating", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["chains", "media"]);
  });

  it("in-law variant fires when the two-hop family chain resolves to an active rikishi", () => {
    const { impact } = chainWorld({ withInLaw: true });
    const coverage = coverageTexts(impact);
    expect(coverage.some((t) => t.includes("Brotherinlawzo"))).toBe(true);
  });

  it("no in-law line when the family network has no such link — no fabrication", () => {
    const { impact } = chainWorld({ withInLaw: false });
    const coverage = coverageTexts(impact);
    expect(coverage.some((t) => t.includes("Brotherinlawzo"))).toBe(false);
  });
});
