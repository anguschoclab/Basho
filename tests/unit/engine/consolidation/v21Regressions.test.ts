/**
 * v21 consolidation pins — every test encodes the CORRECT contract for a
 * bug-registry-v21 item and must fail (RED) against the pre-fix
 * implementation, then pass once the fix lands.
 *
 * Item ids reference docs/audit/archive/bug-registry-v21.md.
 */
import { describe, it, expect, vi } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { announceConditionalSansho } from "@/engine/basho/conditionalSansho";
import { renewSponsorContract } from "@/engine/economy/SponsorContractService";
import { onBoutResolvedEconomics } from "@/engine/economy/economics";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { concludeBashoCompetition } from "@/engine/lifecycle/concludeBasho";
import { PostBashoPressService } from "@/engine/narrative/PostBashoPressService";
import type { WorldState } from "@/engine/types/world";
import type { MatchSchedule, BoutResult } from "@/engine/types/basho";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import type { Sponsor, SponsorRelationship } from "@/engine/types/sponsors";
import { generateCandidate } from "@/engine/generation/CandidateGenerator";
import { rngForWorld } from "@/engine/core/rng";
import type { Id } from "@/engine/types/common";
import { mockBoutResult } from "@tests/unit/engine/utils";

// ── V21-05: swappable division-playoff stub (set per-test) ─────────────────
// A tomoe-sen that stalls resolves by KUJI — the JSA draws lots, so the
// crowned winner need not be the last bout's winner. The stub returns
// `winner: "j-kuji"` while the only playoff bout's victor is "j-loser":
// `lastMatch.result.winnerRikishiId` and `divResult.winner` deliberately
// disagree.
let divisionPlayoffStub: {
  winner: Id;
  matches: MatchSchedule[];
  narrativeLines: PbpLine[];
} | null = null;

vi.mock("@/engine/lifecycle/PlayoffResolver", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/engine/lifecycle/PlayoffResolver")>();
  return {
    ...mod,
    resolveDivisionPlayoffs: vi.fn(
      (_world: WorldState, _basho: unknown, _candidates: Id[], division: string) =>
        divisionPlayoffStub ?? {
          winner: "j-kuji",
          matches: [
            {
              boutId: `p-${division}`,
              day: 15,
              eastRikishiId: "j-kuji",
              westRikishiId: "j-loser",
              // The last — and only — playoff bout is won by j-loser.
              result: {
                boutId: `p-${division}`,
                winner: "west",
                winnerRikishiId: "j-loser",
                loserRikishiId: "j-kuji",
                kimarite: "yorikiri",
                kimariteName: "Yorikiri",
                stance: "hiramaku",
                tachiaiWinner: "west",
                duration: 20,
                upset: false,
              },
            },
          ],
          narrativeLines: [],
        }
    ),
  };
});

// ── fixture helpers ────────────────────────────────────────────────────────

function mkResult(boutId: string, winner: string, loser: string): BoutResult {
  // stance corrected: "hiramaku" was never a valid Stance — push-dominant matches yorikiri
  return mockBoutResult({
    boutId,
    winner: "east",
    winnerRikishiId: winner,
    loserRikishiId: loser,
    kimarite: "yorikiri",
    kimariteName: "Yorikiri",
    stance: "push-dominant",
    tachiaiWinner: "east",
    duration: 20,
    upset: false,
  });
}

function win(day: number, winner: string, loser: string, n: number): MatchSchedule {
  return {
    boutId: `d${day}-w${winner}-l${loser}-${n}`,
    day,
    eastRikishiId: winner,
    westRikishiId: loser,
    result: mkResult(`d${day}-w${winner}-l${loser}-${n}`, winner, loser),
  };
}

// ── V21-01: provisional sansho yusho-leader must be makuuchi-scoped ────────
// The flat `basho.standings` map mixes every division — a 14-0 juryo leader
// out-ranks a 12-2 makuuchi leader, so the shukun-sho "beat the yusho winner"
// check tests an id no makuuchi candidate ever fought. concludeBashoCompetition
// already scopes to makuuchi with the comment "a lower-division zensho must
// never outrank it"; the AM committee must agree with the PM verdict.
describe("V21-01 — conditional sansho leader is makuuchi-scoped", () => {
  function buildWorld(): { world: WorldState; basho: ReturnType<typeof MockFactory.createBasho> } {
    const world = MockFactory.createWorld({});
    const jLeader = MockFactory.createRikishi("j-lead", { division: "juryo" });
    const mLeader = MockFactory.createRikishi("m-lead", {
      division: "makuuchi",
      rank: "maegashira",
    });
    const candidate = MockFactory.createRikishi("cand", {
      division: "makuuchi",
      rank: "maegashira",
    });
    const pendingE = MockFactory.createRikishi("pend-e", { division: "juryo" });
    const pendingW = MockFactory.createRikishi("pend-w", { division: "juryo" });
    for (const r of [jLeader, mLeader, candidate, pendingE, pendingW]) world.rikishi.set(r.id, r);

    // Resolved day<15 bouts: candidate racks up 8 wins, one scalp = m-lead.
    const resolved: MatchSchedule[] = [];
    for (let i = 0; i < 7; i++) resolved.push(win(i + 1, "cand", `fodder-${i}`, i));
    resolved.push(win(8, "cand", "m-lead", 8));
    const fodder = [...Array(7)].map((_, i) =>
      MockFactory.createRikishi(`fodder-${i}`, { division: "makuuchi" })
    );
    for (const r of fodder) world.rikishi.set(r.id, r);

    const matches: MatchSchedule[] = [
      ...resolved,
      // day-15 pending card keeps the conditional window open; juryo bout so
      // no extra makuuchi stats enter the pool.
      { boutId: "d15-pend", day: 15, eastRikishiId: "pend-e", westRikishiId: "pend-w" },
    ];
    const basho = MockFactory.createBasho({
      day: 15,
      matches,
      standings: new Map([
        ["j-lead", { wins: 14, losses: 0 }],
        ["m-lead", { wins: 12, losses: 2 }],
        ["cand", { wins: 8, losses: 6 }],
      ]),
    });
    return { world, basho };
  }

  it("shukun-sho provisional fires for the makuuchi leader's victor, not the cross-division leader's", () => {
    const { world, basho } = buildWorld();
    const impact = announceConditionalSansho(world, basho);
    const shukun = (impact.events ?? []).find(
      (e) =>
        e.type === "SANSHO_CONDITIONAL" && (e.data as { prize?: string })?.prize === "Shukun-sho"
    );
    // "cand" beat the TRUE makuuchi leader — only a makuuchi-scoped yushoId
    // puts him on the board; the buggy flat scan points at "j-lead" and
    // nobody ever fought him, so no shukun event is emitted at all.
    expect(shukun, "expected a Shukun-sho conditional announcement").toBeDefined();
    expect((shukun!.data as { rikishiId?: string }).rikishiId).toBe("cand");
  });
});

// ── V21-02: renewal must prefer the progressively-resolved sponsor pool ─────
// collectSponsorRenewals snapshots sponsor+relIndex from the BASE world and
// renewSponsorContract prefers hints.sponsor over the resolved pool, so a
// koenkai-churned relationship resurrects and a second same-sponsor renewal
// reverts the first's endsAtTick/strength.
describe("V21-02 — sponsor renewal reads the resolved pool, not the base snapshot", () => {
  function mkRel(relId: string, targetId: string): SponsorRelationship {
    return MockFactory.createSponsorRelationship(relId, {
      sponsorId: "s1",
      targetType: "heya",
      targetId,
      role: "benefactor",
      strength: 3,
      startedAtTick: 0,
      endsAtTick: 100,
    });
  }

  function sponsorWorld(): { world: WorldState; sponsor: Sponsor } {
    const sponsor = MockFactory.createSponsor("s1", {
      relationships: [mkRel("rel-1", "h1"), mkRel("rel-2", "h2")],
      loyalty: 50,
    });
    const world = MockFactory.createWorld({
      week: 50,
      economy: {
        sponsorPool: {
          sponsors: new Map([["s1", sponsor]]),
          koenkais: new Map(),
        } as never,
      },
    });
    return { world, sponsor };
  }

  it("a stale hints.sponsor cannot resurrect a relationship the resolved pool already dropped", () => {
    const { world, sponsor } = sponsorWorld();
    // Koenkai churn already removed rel-2 from the RESOLVED pool sponsor.
    const resolvedSponsor = { ...sponsor, relationships: [sponsor.relationships[0]] };
    const resolvedWorld = {
      ...world,
      economy: {
        ...world.economy,
        sponsorPool: {
          ...world.economy.sponsorPool!,
          sponsors: new Map([["s1", resolvedSponsor]]),
        },
      },
    } as WorldState;

    // hints carry the BASE-world snapshot — still holding both rels.
    const impact = renewSponsorContract(resolvedWorld, "rel-1", "s1", {
      sponsor,
      relIndex: 0,
    });
    const next = resolveImpacts(resolvedWorld, [impact]);
    const rels = next.economy.sponsorPool!.sponsors.get("s1")!.relationships;
    expect(
      rels.find((r) => r.relId === "rel-1")?.endsAtTick,
      "rel-1 renewal should extend endsAtTick"
    ).toBeGreaterThan(100);
    expect(
      rels.some((r) => r.relId === "rel-2"),
      "churned rel-2 must stay removed — not resurrected from the stale hint"
    ).toBe(false);
  });

  it("two renewals on the same sponsor in one pass compose instead of clobbering", () => {
    const { world, sponsor } = sponsorWorld();
    const first = renewSponsorContract(world, "rel-1", "s1", { sponsor, relIndex: 0 });
    const mid = resolveImpacts(world, [first]);
    const second = renewSponsorContract(mid, "rel-2", "s1", {
      sponsor, // stale snapshot — rel-1 still shows endsAtTick 100 in it
      relIndex: 1,
    });
    const final = resolveImpacts(mid, [second]);
    const rels = final.economy.sponsorPool!.sponsors.get("s1")!.relationships;
    expect(
      rels.find((r) => r.relId === "rel-1")?.endsAtTick,
      "first renewal's extension must survive the second renewal"
    ).toBeGreaterThan(100);
    expect(rels.find((r) => r.relId === "rel-2")?.endsAtTick).toBeGreaterThan(100);
  });
});

// ── V21-07: TalentCandidate.poolType must exist and be persisted ───────────
// The domains refactor dropped the field; CandidateGenerator still takes the
// arg but never writes it, so TalentPoolMaintenance's university +2 / foreign
// +3 eligibility windows read `undefined` and NEVER fire.
describe("V21-07 — TalentCandidate.poolType is persisted at generation", () => {
  it("generateCandidate writes poolType onto the returned candidate", () => {
    const world = MockFactory.createWorld({ year: 2030 });
    const rng = rngForWorld(world, "scouting", "v21-07");
    const uni = generateCandidate({
      id: "uni-1",
      rng,
      currentYear: 2030,
      poolType: "university",
      world,
    });
    const foreign = generateCandidate({
      id: "f-1",
      rng,
      currentYear: 2030,
      poolType: "foreign",
      world,
    });
    expect(uni.poolType).toBe("university");
    expect(foreign.poolType).toBe("foreign");
  });
});

// ── V20-E10: marketability clamps to the stat band ─────────────────────────
// economics.ts:117,142 adds +5/+2 per kinboshi/ginboshi with no Math.min —
// sibling `popularity` clamps at 100.
describe("V20-E10 — marketability clamps at 100", () => {
  it("a kinboshi bout cannot push marketability past 100", () => {
    const winner = MockFactory.createRikishi("w", {
      division: "makuuchi",
      heyaId: "h1",
      marketability: 99,
    });
    const loser = MockFactory.createRikishi("l", { division: "makuuchi" });
    const heya = MockFactory.createHeya("h1", { rikishiIds: ["w"] });
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["w", winner],
        ["l", loser],
      ]),
      heyas: new Map([["h1", heya]]),
    });
    const match: MatchSchedule = {
      boutId: "b1",
      day: 1,
      eastRikishiId: "w",
      westRikishiId: "l",
    };
    const result = {
      ...mkResult("b1", "w", "l"),
      awardFact: "kinboshi",
      kenshoEnvelopes: 1,
    } as BoutResult;
    const impact = onBoutResolvedEconomics(world, { match, result, east: winner, west: loser });
    const next = resolveImpacts(world, [impact]);
    expect(next.rikishi.get("w")!.marketability).toBeLessThanOrEqual(100);
  });
});

// ── V21-05: divisionYushoMap must crown divResult.winner, not the last bout's ──
// concludeBasho.ts:202 sets `divisionYushoMap[division] =
// lastMatch.result.winnerRikishiId`. When a tomoe-sen stalls to kuji the
// resolver picks the winner by lot — the last bout's victor can LOSE the
// title. The map feeds the post-basho press champion listing (and its
// celebration list at PostBashoPressService:220), so the UI crowns the
// wrong man while the resolver's own victory line names the right one.
describe("V21-05 — divisionYushoMap records the kuji winner, not the last bout's", () => {
  it("press conference context carries the resolver's winner for juryo", () => {
    const mLeader = MockFactory.createRikishi("m-lead", {
      division: "makuuchi",
      rank: "maegashira",
    });
    const jKuji = MockFactory.createRikishi("j-kuji", { division: "juryo" });
    const jLoser = MockFactory.createRikishi("j-loser", { division: "juryo" });
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["m-lead", mLeader],
        ["j-kuji", jKuji],
        ["j-loser", jLoser],
      ]),
    });
    // Single clear makuuchi winner (no top playoff); juryo tied at the top →
    // division playoff path → our stub returns winner=j-kuji with the last
    // bout won by j-loser.
    world.competition.basho = MockFactory.createBasho({
      day: 15,
      standings: new Map([
        ["m-lead", { wins: 13, losses: 2 }],
        ["j-kuji", { wins: 11, losses: 4 }],
        ["j-loser", { wins: 11, losses: 4 }],
      ]),
    });

    const pressSpy = vi.spyOn(PostBashoPressService, "generatePressConference");
    divisionPlayoffStub = null; // use the mock's default disagreement fixture

    try {
      concludeBashoCompetition(world);
    } finally {
      divisionPlayoffStub = null;
    }

    expect(pressSpy).toHaveBeenCalledTimes(1);
    const context = pressSpy.mock.calls[0][1] as { divisionYushoMap?: Record<string, Id> };
    expect(context.divisionYushoMap?.["juryo"]).toBe("j-kuji");
    pressSpy.mockRestore();
  });
});
