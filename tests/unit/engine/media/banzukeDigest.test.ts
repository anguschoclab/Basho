import { describe, expect, it } from "vitest";
import { emitBanzukeDigest } from "@/engine/media/banzukeDigest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { BanzukeEntry, MovementEvent, RankPosition } from "@/engine/types/banzuke";
import type { CareerSnapshot } from "@/engine/types/history";
import type { WorldState } from "@/engine/types/world";

/** Minimal career-snapshot literal — mirrors the presser test's inline shape. */
function snap(overrides: Partial<CareerSnapshot>): CareerSnapshot {
  return {
    id: overrides.id ?? `c-${Math.abs(JSON.stringify(overrides).length)}`,
    bashoId: "hatsu-2026",
    month: 1,
    bashoName: "hatsu",
    year: 2026,
    isYusho: false,
    isJunYusho: false,
    division: "makuuchi",
    wins: 8,
    losses: 7,
    absences: 0,
    rank: "maegashira",
    rankNumber: 10,
    side: "east",
    specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
    weight: 150,
    momentum: 0,
    ...overrides,
  };
}

function entry(rikishiId: string, division: BanzukeEntry["division"], position: RankPosition): BanzukeEntry {
  return { rikishiId, division, position };
}

const M10E: RankPosition = { rank: "maegashira", rankNumber: 10, side: "east" };

function mover(rikishiId: string, kind: MovementEvent["kind"]): MovementEvent {
  return { rikishiId, kind, from: "x", to: "y", description: `${kind}` };
}

function run(
  world: WorldState,
  banzuke: Map<string, BanzukeEntry>,
  events: MovementEvent[] = [],
  seed?: (builder: ReturnType<typeof createImpactBuilder>) => void
) {
  const builder = createImpactBuilder("test");
  seed?.(builder);
  emitBanzukeDigest(world, events, banzuke, builder, { bashoId: "hatsu-2027" });
  const impact = builder.build();
  return (impact.events ?? []).filter((e) => e.data?.status === "banzuke_digest");
}

function digestLines(events: ReturnType<typeof run>): string[] {
  if (events.length === 0) return [];
  return (events[0].data!.narrative as { text: string }[]).map((l) => l.text);
}

describe("emitBanzukeDigest — W AB1 banzuke-day analysis digest", () => {
  it("emits zero events when no rikishi matches any headline class", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      careerBashoCount: 20,
      makuuchiBashoCount: 5,
      weight: 150,
      careerHistory: [snap({ rankNumber: 10, weight: 150 })],
    });
    // A second heavier sekitori exists so r1 is no physique extreme either —
    // but extremes ALWAYS exist somewhere, so a genuinely zero-candidate world
    // must have zero sekitori entirely: use a lone non-sekitori entrant.
    const low = createRikishiFixture("r2", {
      division: "makushita",
      rank: "makushita",
      careerBashoCount: 3,
      weight: 150,
      careerHistory: [snap({ division: "makushita", rank: "makushita", rankNumber: 10, weight: 150 })],
    });
    void r;
    const world = createWorldFixture({ rikishi: new Map([["r2", low]]) });
    const banzuke = new Map([["r2", entry("r2", "makushita", { rank: "makushita", rankNumber: 18, side: "west" })]]);
    expect(run(world, banzuke)).toHaveLength(0);
  });

  it("hat_trick_watch fires for consecutiveYusho === 2 entering the basho", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "yokozuna",
      shikona: "Daiyokozuna",
      consecutiveYusho: 2,
      makuuchiBashoCount: 30,
      weight: 150,
      careerHistory: [snap({ rank: "yokozuna", rankNumber: 1, wins: 14, isYusho: true, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "yokozuna", side: "east" })]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Daiyokozuna/.test(t) && /third|hat.?trick|three straight/i.test(t))).toBe(true);
  });

  it("kadoban_math fires for a kadoban ozeki with the exact wins-needed number", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "ozeki",
      shikona: "Kadobanji",
      makuuchiBashoCount: 25,
      weight: 150,
      careerHistory: [snap({ rank: "ozeki", rankNumber: 1, wins: 6, losses: 9, weight: 150 })],
    });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      competition: { ozekiKadoban: { r1: { isKadoban: true, consecutiveMakeKoshi: 1 } } },
    });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "ozeki", side: "east" })]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Kadobanji/.test(t) && /\b8\b/.test(t))).toBe(true);
  });

  it("ozeki_run fires for a sekiwake with 2+ consecutive double-digit basho, exact count", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "sekiwake",
      shikona: "Runnermaru",
      makuuchiBashoCount: 12,
      weight: 150,
      careerHistory: [
        snap({ rank: "sekiwake", rankNumber: 1, wins: 8, weight: 150 }),
        snap({ rank: "komusubi", rankNumber: 1, wins: 11, weight: 150 }),
        snap({ rank: "komusubi", rankNumber: 1, wins: 12, weight: 150 }),
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "sekiwake", side: "east" })]]);
    const lines = digestLines(run(world, banzuke));
    // newest-first scan: 12 and 11 are the trailing double-digit run — N = 2
    expect(lines.some((t) => /Runnermaru/.test(t) && /\b2\b/.test(t))).toBe(true);
  });

  it("ozeki_run does not fire when the trailing run is broken", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "sekiwake",
      shikona: "Brokenmaru",
      makuuchiBashoCount: 12,
      weight: 150,
      careerHistory: [
        snap({ rank: "komusubi", rankNumber: 1, wins: 11, weight: 150 }),
        snap({ rank: "komusubi", rankNumber: 1, wins: 7, weight: 150 }),
        snap({ rank: "sekiwake", rankNumber: 1, wins: 12, weight: 150 }),
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "sekiwake", side: "east" })]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Brokenmaru/.test(t) && /consecutive|straight|double-digit/i.test(t))).toBe(false);
  });

  it("record_watch fires for a fast riser (inclusive ordinal ≤ 12) with exact ordinal", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Fastfuji",
      careerBashoCount: 6,
      makuuchiBashoCount: 0,
      makuuchiDebutBashoCount: 7,
      weight: 150,
      careerHistory: [snap({ division: "juryo", rank: "juryo", rankNumber: 3, wins: 13, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", M10E)]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Fastfuji/.test(t) && /7th|\b7\b/.test(t))).toBe(true);
  });

  it("record_watch reads the same-batch debut write through the builder (integration with emitDebutMilestones ordering)", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Batchfuji",
      careerBashoCount: 5,
      makuuchiBashoCount: 0,
      weight: 150,
      careerHistory: [snap({ division: "juryo", rank: "juryo", rankNumber: 3, wins: 13, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", M10E)]]);
    // Simulate emitDebutMilestones having queued the write in the same batch:
    // count 5 completed + 1 = ordinal 6.
    const lines = digestLines(
      run(world, banzuke, [], (builder) => {
        builder.updateRikishi("r1", { makuuchiDebutBashoCount: 6 });
      })
    );
    expect(lines.some((t) => /Batchfuji/.test(t) && /6th|\b6\b/.test(t))).toBe(true);
  });

  it("debutants fires for an ordinary first-time entrant (ordinal > 12) and does not double-class a fast riser", () => {
    const ordinary = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Slowfuji",
      careerBashoCount: 24,
      makuuchiBashoCount: 0,
      makuuchiDebutBashoCount: 25,
      weight: 150,
      careerHistory: [snap({ division: "juryo", rank: "juryo", rankNumber: 5, wins: 10, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", ordinary]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", M10E)]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Slowfuji/.test(t) && /debut|first/i.test(t))).toBe(true);
    // exactly one debut-class line mentions him — no debutants+record_watch
    // doubling. (W AB3 nationality/stable milestone lines may also mention a
    // debutant — they are nation/stable stories exempt from the per-rikishi
    // dedupe, and never use debut-class wording.)
    expect(lines.filter((t) => /Slowfuji/.test(t) && /debut|first/i.test(t))).toHaveLength(1);
  });

  it("career_high_risers fires when the new rank exceeds every careerHistory rank", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Highfuji",
      makuuchiBashoCount: 6,
      weight: 150,
      careerHistory: [
        snap({ rankNumber: 14, weight: 150 }),
        snap({ rankNumber: 12, weight: 150 }),
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 5, side: "east" })]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Highfuji/.test(t) && /career.high|best/i.test(t))).toBe(true);
  });

  it("career_high_risers stays silent when a deeper history rank was better", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Beenhigherfuji",
      makuuchiBashoCount: 6,
      weight: 150,
      careerHistory: [
        snap({ rankNumber: 14, weight: 150 }),
        snap({ rankNumber: 3, weight: 150 }),
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 5, side: "east" })]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /career.high|career-best|uncharted|never higher/i.test(t))).toBe(false);
  });

  it("dark_horse_return fires with exact absence count when the window shows the run ending", () => {
    const history = [
      snap({ division: "makuuchi", rankNumber: 12, weight: 150 }), // oldest: in makuuchi
      snap({ division: "juryo", rank: "juryo", rankNumber: 4, weight: 150 }),
      snap({ division: "juryo", rank: "juryo", rankNumber: 6, weight: 150 }),
      snap({ division: "juryo", rank: "juryo", rankNumber: 8, weight: 150 }),
      snap({ division: "juryo", rank: "juryo", rankNumber: 2, weight: 150 }), // newest
    ];
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Returnfuji",
      makuuchiBashoCount: 3,
      makuuchiDebutBashoCount: 9,
      weight: 150,
      careerHistory: history,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 15, side: "west" })]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Returnfuji/.test(t) && /\b4\b/.test(t))).toBe(true);
  });

  it("dark_horse_return suppresses when the window is full of outside-tier entries (unverifiable prior presence)", () => {
    const history = Array.from({ length: 6 }, (_, i) =>
      snap({ division: "juryo", rank: "juryo", rankNumber: i + 1, weight: 150 })
    );
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Maybefuji",
      makuuchiBashoCount: 0,
      weight: 150,
      careerHistory: history,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 15, side: "west" })]]);
    const lines = digestLines(run(world, banzuke));
    // no dark_horse line for him (he may still appear as a debutant — control
    // for the dark-horse wording specifically)
    expect(lines.some((t) => /Maybefuji/.test(t) && /absence|back|return/i.test(t))).toBe(false);
  });

  it("plummet_watch fires for a same-division positional drop ≥ 8 with exact drop", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Fallfuji",
      makuuchiBashoCount: 8,
      weight: 150,
      careerHistory: [snap({ rankNumber: 4, wins: 3, losses: 12, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 14, side: "east" })]]);
    const lines = digestLines(run(world, banzuke, [mover("r1", "demotion")]));
    expect(lines.some((t) => /Fallfuji/.test(t) && /\b10\b/.test(t))).toBe(true);
  });

  it("plummet_watch fires for a division exit after 10+ losses with exact losses", () => {
    const r = createRikishiFixture("r1", {
      division: "juryo",
      rank: "juryo",
      shikona: "Dropfuji",
      makuuchiBashoCount: 4,
      weight: 150,
      careerHistory: [snap({ rankNumber: 13, wins: 3, losses: 12, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "juryo", { rank: "juryo", rankNumber: 6, side: "east" })]]);
    const lines = digestLines(run(world, banzuke, [mover("r1", "demotion")]));
    expect(lines.some((t) => /Dropfuji/.test(t) && /\b12\b/.test(t))).toBe(true);
  });

  it("lucky_escape fires for a lateral move despite 9+ losses with exact losses", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Luckyfuji",
      makuuchiBashoCount: 5,
      weight: 150,
      careerHistory: [snap({ rankNumber: 15, wins: 5, losses: 10, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 15, side: "east" })]]);
    const lines = digestLines(run(world, banzuke, [mover("r1", "lateral")]));
    expect(lines.some((t) => /Luckyfuji/.test(t) && /\b10\b/.test(t))).toBe(true);
  });

  it("priority ordering: hat_trick_watch precedes kadoban_math when both match", () => {
    const yushoMan = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "yokozuna",
      shikona: "Yushoman",
      consecutiveYusho: 2,
      makuuchiBashoCount: 30,
      weight: 150,
      careerHistory: [snap({ rank: "yokozuna", rankNumber: 1, wins: 14, isYusho: true, weight: 150 })],
    });
    const kadoban = createRikishiFixture("r2", {
      division: "makuuchi",
      rank: "ozeki",
      shikona: "Kadobanman",
      makuuchiBashoCount: 20,
      weight: 150,
      careerHistory: [snap({ rank: "ozeki", rankNumber: 1, wins: 6, losses: 9, weight: 150 })],
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", yushoMan],
        ["r2", kadoban],
      ]),
      competition: { ozekiKadoban: { r2: { isKadoban: true, consecutiveMakeKoshi: 1 } } },
    });
    const banzuke = new Map<string, BanzukeEntry>([
      ["r2", entry("r2", "makuuchi", { rank: "ozeki", side: "east" })],
      ["r1", entry("r1", "makuuchi", { rank: "yokozuna", side: "east" })],
    ]);
    const lines = digestLines(run(world, banzuke));
    const yi = lines.findIndex((t) => /Yushoman/.test(t));
    const ki = lines.findIndex((t) => /Kadobanman/.test(t));
    expect(yi).toBeGreaterThanOrEqual(0);
    expect(ki).toBeGreaterThanOrEqual(0);
    expect(yi).toBeLessThan(ki);
  });

  it("caps the digest at 6 headlines", () => {
    // Seven ordinary debutants — only 6 lines may be emitted.
    const rikishi = new Map();
    const banzuke = new Map<string, BanzukeEntry>();
    for (let i = 1; i <= 7; i++) {
      const id = `r${i}`;
      rikishi.set(
        id,
        createRikishiFixture(id, {
          division: "makuuchi",
          rank: "maegashira",
          shikona: `Debut${i}`,
          careerBashoCount: 19,
          makuuchiBashoCount: 0,
          makuuchiDebutBashoCount: 20,
          weight: 150,
          careerHistory: [snap({ division: "juryo", rank: "juryo", rankNumber: 4, wins: 10, weight: 150 })],
        })
      );
      banzuke.set(id, entry(id, "makuuchi", { rank: "maegashira", rankNumber: 10 + i, side: "east" }));
    }
    const world = createWorldFixture({ rikishi });
    const lines = digestLines(run(world, banzuke));
    expect(lines.length).toBeLessThanOrEqual(6);
    expect(lines.length).toBe(6);
  });

  it("emits exactly one digest event carrying the narrative lines", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "yokozuna",
      consecutiveYusho: 2,
      makuuchiBashoCount: 30,
      weight: 150,
      careerHistory: [snap({ rank: "yokozuna", rankNumber: 1, wins: 14, isYusho: true, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", { rank: "yokozuna", side: "east" })]]);
    expect(run(world, banzuke)).toHaveLength(1);
  });
});

describe("emitBanzukeDigest — W AB8 physique lines", () => {
  it("reports weight drift ≥ 5kg with the exact delta", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Bulkfuji",
      makuuchiBashoCount: 4,
      weight: 156,
      careerHistory: [snap({ rankNumber: 9, weight: 150 })],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", M10E)]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Bulkfuji/.test(t) && /6\s?kg/i.test(t))).toBe(true);
  });

  it("drift threshold boundary: 4.5kg silent, 5.0kg reported", () => {
    const mk = (id: string, shikona: string, w: number, snapW: number) =>
      createRikishiFixture(id, {
        division: "makuuchi",
        rank: "maegashira",
        shikona,
        makuuchiBashoCount: 4,
        weight: w,
        careerHistory: [snap({ rankNumber: 9, weight: snapW })],
      });
    // Neutral bookend rikishi hold the heaviest/lightest extremes so the
    // edge-case pair is never swept into an extremes line.
    const world = createWorldFixture({
      rikishi: new Map([
        ["a", mk("a", "EdgeA", 154.5, 150)],
        ["b", mk("b", "EdgeB", 155, 150)],
        ["x", mk("x", "HeavyX", 210, 210)],
        ["y", mk("y", "LightY", 100, 100)],
      ]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      ["a", entry("a", "makuuchi", { rank: "maegashira", rankNumber: 9, side: "east" })],
      ["b", entry("b", "makuuchi", { rank: "maegashira", rankNumber: 10, side: "east" })],
      ["x", entry("x", "makuuchi", { rank: "maegashira", rankNumber: 11, side: "east" })],
      ["y", entry("y", "makuuchi", { rank: "maegashira", rankNumber: 12, side: "east" })],
    ]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /EdgeA/.test(t) && /drift|added|heavier|lighter/i.test(t))).toBe(false);
    expect(lines.some((t) => /EdgeB/.test(t) && /5\s?kg/i.test(t))).toBe(true);
  });

  it("no drift line without a snapshot — never fabricated", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Nosnapfuji",
      makuuchiBashoCount: 4,
      weight: 190,
      careerHistory: [],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const banzuke = new Map([["r1", entry("r1", "makuuchi", M10E)]]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /gained|lost|added|lighter than|heavier than/i.test(t))).toBe(false);
  });

  it("reports the heaviest sekitori extreme with exact weight", () => {
    const heavy = createRikishiFixture("r1", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Hugefuji",
      makuuchiBashoCount: 4,
      weight: 205,
      careerHistory: [snap({ rankNumber: 9, weight: 205 })],
    });
    const light = createRikishiFixture("r2", {
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Tinyfuji",
      makuuchiBashoCount: 4,
      weight: 120,
      careerHistory: [snap({ rankNumber: 12, weight: 120 })],
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", heavy],
        ["r2", light],
      ]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      ["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 9, side: "east" })],
      ["r2", entry("r2", "makuuchi", { rank: "maegashira", rankNumber: 10, side: "east" })],
    ]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /Hugefuji/.test(t) && /205/.test(t))).toBe(true);
  });

  it("tie copy variant when two sekitori share the extreme weight", () => {
    const mk = (id: string, shikona: string) =>
      createRikishiFixture(id, {
        division: "makuuchi",
        rank: "maegashira",
        shikona,
        makuuchiBashoCount: 4,
        weight: 200,
        careerHistory: [snap({ rankNumber: 9, weight: 200 })],
      });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", mk("r1", "Alphafuji")],
        ["r2", mk("r2", "Betafuji")],
      ]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      ["r1", entry("r1", "makuuchi", { rank: "maegashira", rankNumber: 9, side: "east" })],
      ["r2", entry("r2", "makuuchi", { rank: "maegashira", rankNumber: 10, side: "east" })],
    ]);
    const lines = digestLines(run(world, banzuke));
    expect(lines.some((t) => /ties with|tied/i.test(t) && /200/.test(t))).toBe(true);
  });
});
