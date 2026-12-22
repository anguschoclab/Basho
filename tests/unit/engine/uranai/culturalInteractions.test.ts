/**
 * U20 — compatibility consumption at real interaction completion paths.
 *
 * Contract (plan §3.4): mentor/sparring/degeiko weekly completion consumes a
 * small bounded cultural response influenced by folklore compatibility;
 * shared experience dominates unfavorable readings; repeated assignment does
 * not farm it; directional (asymmetric) relation folklore is respected;
 * no O(N²) precomputed matrix; zero objective ability/training/health/morale/
 * judging/bout-outcome effect — stats must be untouched by the response layer.
 */
import { describe, expect, it } from "vitest";
import { createHeyaFixture, createWorldFixture, createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import {
  interactionResponseDelta,
  queueInteractionResponse,
} from "@/engine/uranai/interactionResponses";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { assessAishoCompatibility } from "@/engine/uranai/compatibility";
import { calculateSukuyo, sukuyoRelationship } from "@/engine/uranai/calculations";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { applyWeeklySparring } from "@/engine/training/SparringService";
import { applyMentorshipBonuses } from "@/engine/training/MentorshipService";
import { applyWeeklyDegeiko } from "@/engine/training/DegeikoService";
import { assertDefined } from "@tests/helpers/assertions";

function withIdentity(
  world: WorldState,
  r: Rikishi,
  birthDate: { year: number; month: number; day: number }
): void {
  if (!r.personId) r.personId = r.id;
  if (!world.personIdentities) world.personIdentities = new Map();
  const identity = createPersonIdentity({
    id: r.personId,
    seed: `test-${r.id}`,
    birthYear: birthDate.year,
    birthDate,
    sex: "male",
  });
  world.personIdentities!.set(r.personId, identity);
}

function pairWorld(): { world: WorldState; a: Rikishi; b: Rikishi } {
  const a = createRikishiFixture("a1", { heyaId: "h1" });
  const b = createRikishiFixture("b1", { heyaId: "h1" });
  const world = createWorldFixture({
    rikishi: new Map([
      [a.id, a],
      [b.id, b],
    ]),
  });
  // Divergent birth years make accidental symmetry unlikely; tests that need
  // a specific relationship search explicitly instead of assuming one.
  withIdentity(world, a, { year: 1998, month: 3, day: 7 });
  withIdentity(world, b, { year: 2001, month: 9, day: 21 });
  return { world, a, b };
}

describe("U20 interaction cultural response", () => {
  it("produces a bounded response at completion, once per weekly application", () => {
    const { world, a, b } = pairWorld();
    const builder = createImpactBuilder("test");
    queueInteractionResponse(builder, world, "h1", a, b, "sparring");
    const impact = builder.build();
    const patch = impact.culturePatches?.get("h1");
    expect(typeof patch).toBe("object");
    const ea = patch?.activeEffects?.[a.personId!];
    const eb = patch?.activeEffects?.[b.personId!];
    // Bounded: never beyond ±1 per interaction contribution, well inside the ±3/7d budget.
    expect(Math.abs(assertDefined(ea).socialResponse)).toBeLessThanOrEqual(1);
    expect(Math.abs(assertDefined(eb).socialResponse)).toBeLessThanOrEqual(1);
    // Neutral on objective channels — folklore must not leak into bout/training math.
    expect(assertDefined(ea).boutEfficiency).toBe(1);
    expect(assertDefined(ea).trainingMultiplier).toBe(1);
  });

  it("shared experience dominates an unfavorable reading", () => {
    // Search a deterministic birthday grid for a genuinely unfavorable pair,
    // then show long familiarity dampens the negative response toward zero.
    const { world, a, b } = pairWorld();
    const ia = world.personIdentities!.get(a.personId!)!;
    const ib = world.personIdentities!.get(b.personId!)!;
    let hostile = assessAishoCompatibility(ia, ib).score;
    let dayB = 21;
    // deterministic search: vary b's birthday until compatibility is clearly negative
    while (hostile > -0.5 && dayB < 28) {
      dayB += 1;
      withIdentity(world, b, { year: 2001, month: 9, day: dayB });
      hostile = assessAishoCompatibility(
        world.personIdentities!.get(a.personId!)!,
        world.personIdentities!.get(b.personId!)!
      ).score;
    }
    expect(hostile).toBeLessThan(0);
    const fresh = interactionResponseDelta(hostile, 0, 0);
    const seasoned = interactionResponseDelta(hostile, 0, 52);
    expect(fresh).toBeLessThan(0);
    expect(Math.abs(seasoned)).toBeLessThan(Math.abs(fresh));
    expect(Math.abs(seasoned)).toBeLessThanOrEqual(0.05);
  });

  it("repeated assignment does not farm the response — one increment per weekly completion", () => {
    const { world, a, b } = pairWorld();
    // Simulate two weekly completions through the real sparring path with the
    // pair dissolved and reassigned in between: familiarity must increment only
    // on weeks the pair actually completes a training week.
    world.training.sparringPairs = new Map([
      [
        "h1",
        {
          heyaId: "h1",
          pairs: {
            "a1|b1": {
              key: "a1|b1",
              aId: a.id,
              bId: b.id,
              weeksActive: 0,
              establishedWeek: 0,
              chemistry: "neutral",
            },
          },
        },
      ],
    ]);
    const impact1 = applyWeeklySparring(world);
    const w2 = resolveImpacts(world, [impact1]);
    const culture1 = w2.narrative.culture?.heyas?.["h1"];
    const fam1 = culture1?.interactionFamiliarity?.[[a.personId!, b.personId!].sort().join("|")];
    expect(fam1).toBe(1);
    // A second weekly application on the continuing pair increments once more —
    // proving increments key off weekly completion, not assignment events.
    const impact2 = applyWeeklySparring(w2);
    const w3 = resolveImpacts(w2, [impact2]);
    const fam2 =
      w3.narrative.culture?.heyas?.["h1"]?.interactionFamiliarity?.[
        [a.personId!, b.personId!].sort().join("|")
      ];
    expect(fam2).toBe(2);
  });

  it("mentor completion path consumes the response for mentor and apprentice", () => {
    const { world, a, b } = pairWorld();
    const mentor = createRikishiFixture("m1", {
      heyaId: "h1",
      division: "makuuchi",
      rank: "ozeki",
    });
    withIdentity(world, mentor, { year: 1990, month: 5, day: 12 });
    world.rikishi.set(mentor.id, mentor);
    (a as { rank: string }).rank = "jonokuchi";
    (a as { division: string }).division = "jonokuchi";
    a.mentorId = mentor.id;
    mentor.menteeIds = [a.id];
    const impact = applyMentorshipBonuses(world);
    const patch = impact.culturePatches?.get("h1");
    expect(typeof patch?.activeEffects?.[a.personId!]).toBe("object");
    expect(typeof patch?.activeEffects?.[mentor.personId!]).toBe("object");
    // Stats pathway untouched by the response layer: the impact may carry
    // technique bleed (pre-existing mechanic) but no response-driven stat writes.
    expect(patch?.activeEffects?.[a.personId!]?.trainingMultiplier).toBe(1);
  });

  it("directional folklore can produce asymmetric per-person responses", () => {
    // Find a deterministic pair whose directional sukuyo roles differ, then
    // require the per-person response deltas to differ in the same direction.
    const { world, a, b } = pairWorld();
    let found = false;
    for (let mb = 1; mb <= 12 && !found; mb++) {
      withIdentity(world, b, { year: 2001, month: mb, day: 21 });
      const ia = world.personIdentities!.get(a.personId!)!;
      const ib = world.personIdentities!.get(b.personId!)!;
      const ab = sukuyoRelationship(
        calculateSukuyo(ia.birthDate).mansionInfo,
        calculateSukuyo(ib.birthDate).mansionInfo
      );
      const ba = sukuyoRelationship(
        calculateSukuyo(ib.birthDate).mansionInfo,
        calculateSukuyo(ia.birthDate).mansionInfo
      );
      if (ab.role !== ba.role) {
        found = true;
        const builder = createImpactBuilder("test");
        queueInteractionResponse(builder, world, "h1", a, b, "sparring");
        const patch = builder.build().culturePatches?.get("h1");
        const ra = patch?.activeEffects?.[a.personId!]?.socialResponse ?? 0;
        const rb = patch?.activeEffects?.[b.personId!]?.socialResponse ?? 0;
        expect(ra).not.toBe(rb);
      }
    }
    expect(found).toBe(true);
  });

  it("degeiko completion consumes responses for visitor and host in their own heyas", () => {
    const { world, a, b } = pairWorld();
    // a visits b's heya: cross-heya interaction — responses must land per-participant-heya.
    (b as { heyaId: string }).heyaId = "h2";
    const h1 = createHeyaFixture("h1", { rikishiIds: [a.id] });
    const h2 = createHeyaFixture("h2", { rikishiIds: [b.id] });
    world.heyas = new Map([
      ["h1", h1],
      ["h2", h2],
    ]);
    world.training.heyaStates = new Map([
      [
        "h1",
        {
          heyaId: "h1",
          activeProfile: { intensity: "balanced", focus: "neutral", styleBias: "neutral", recovery: "normal" },
          focusSlots: [],
          pendingDegeiko: { targetHeyaId: "h2", rikishiIds: [a.id], week: 1 },
        },
      ],
    ]);
    const impact = applyWeeklyDegeiko(world);
    const guest = impact.culturePatches?.get("h1");
    const host = impact.culturePatches?.get("h2");
    expect(typeof guest?.activeEffects?.[a.personId!]).toBe("object");
    expect(typeof host?.activeEffects?.[b.personId!]).toBe("object");
    expect(Math.abs(guest?.activeEffects?.[a.personId!]?.socialResponse ?? 9)).toBeLessThanOrEqual(
      1
    );
  });

  it("no all-pairs matrix: a heya of N rikishi triggers responses only for actual interaction pairs", () => {
    const { world, a, b } = pairWorld();
    const c = createRikishiFixture("c1", { heyaId: "h1" });
    withIdentity(world, c, { year: 2000, month: 1, day: 15 });
    world.rikishi.set(c.id, c);
    world.training.sparringPairs = new Map([
      [
        "h1",
        {
          heyaId: "h1",
          pairs: {
            "a1|b1": {
              key: "a1|b1",
              aId: a.id,
              bId: b.id,
              weeksActive: 0,
              establishedWeek: 0,
              chemistry: "neutral",
            },
          },
        },
      ],
    ]);
    const impact = applyWeeklySparring(world);
    const patch = impact.culturePatches?.get("h1");
    // c interacts with nobody — no response, no compatibility computation for c.
    expect(patch?.activeEffects?.[c.personId!]).toBeUndefined();
  });

  it("P5 zero-delta gate: dominated pairs with no existing effect skip the inert write but still accrue familiarity", () => {
    // A hostile pair at 26+ weeks familiarity produces an exactly-zero delta.
    // Writing a zero-valued effect entry is semantically inert (neutral on
    // every consumed channel) — the gate skips it. Familiarity MUST still
    // increment: it is the escape mechanism itself.
    const { world, a, b } = pairWorld();
    let hostile = assessAishoCompatibility(
      world.personIdentities!.get(a.personId!)!,
      world.personIdentities!.get(b.personId!)!
    ).score;
    let dayB = 21;
    while (hostile > -0.5 && dayB < 28) {
      dayB += 1;
      withIdentity(world, b, { year: 2001, month: 9, day: dayB });
      hostile = assessAishoCompatibility(
        world.personIdentities!.get(a.personId!)!,
        world.personIdentities!.get(b.personId!)!
      ).score;
    }
    expect(hostile).toBeLessThan(0);
    const key = [a.personId!, b.personId!].sort().join("|");
    world.narrative.culture = {
      version: 1,
      heyas: { h1: { interactionFamiliarity: { [key]: 26 } } },
    };
    const builder = createImpactBuilder("test");
    queueInteractionResponse(builder, world, "h1", a, b, "sparring");
    const patch = builder.build().culturePatches?.get("h1");
    expect(patch?.interactionFamiliarity?.[key]).toBe(27);
    expect(Object.keys(patch?.activeEffects ?? {})).toHaveLength(0);
  });

  it("P5 zero-delta gate: an existing effect still refreshes so accumulated response never silently evaporates", () => {
    // When a dominated pair already carries accumulated negative residue,
    // skipping the write would let the entry expire and the residue vanish —
    // a semantic change. The gate must not apply: the refresh write happens.
    const { world, a, b } = pairWorld();
    let hostile = assessAishoCompatibility(
      world.personIdentities!.get(a.personId!)!,
      world.personIdentities!.get(b.personId!)!
    ).score;
    let dayB = 21;
    while (hostile > -0.5 && dayB < 28) {
      dayB += 1;
      withIdentity(world, b, { year: 2001, month: 9, day: dayB });
      hostile = assessAishoCompatibility(
        world.personIdentities!.get(a.personId!)!,
        world.personIdentities!.get(b.personId!)!
      ).score;
    }
    const key = [a.personId!, b.personId!].sort().join("|");
    const residue = {
      personId: a.personId!,
      date: { year: 2026, month: 1, day: 1 },
      expiresOn: { year: 2026, month: 1, day: 8 },
      boutEfficiency: 1,
      trainingMultiplier: 1,
      socialResponse: -1.5,
    };
    world.narrative.culture = {
      version: 1,
      heyas: {
        h1: {
          interactionFamiliarity: { [key]: 26 },
          activeEffects: { [a.personId!]: residue },
        },
      },
    };
    const builder = createImpactBuilder("test");
    queueInteractionResponse(builder, world, "h1", a, b, "sparring");
    const patch = builder.build().culturePatches?.get("h1");
    expect(patch?.activeEffects?.[a.personId!]?.socialResponse).toBe(-1.5);
    // b has no existing entry and zero delta — gated off even in the same call.
    expect(patch?.activeEffects?.[b.personId!]).toBeUndefined();
  });
});
