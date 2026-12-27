/**
 * signingAnnouncement.test.ts — W AB4 signing-announcement coverage.
 *
 * The inter-basho press digest covers NOTABLE signings only: tsukedashi
 * credential holders, amateur stars, and recruits with a family/sibling
 * connection at the signing stable. Ordinary jonokuchi entrants stay silent
 * — real media does not cover every intake.
 *
 * Variant order is first-match-wins: family_legacy → sibling_in_stable →
 * school_alumni → master_prediction → recruit_goal → base signing.
 */
import { describe, it, expect } from "vitest";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";
import {
  createWorldFixture,
  createCandidate,
  createTalentPoolFixture,
  createRikishiFixture,
  createHeyaFixture,
} from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate } from "@/engine/types/talent";

const pools = createTalentPoolFixture().pools;

const baseCandidate = (overrides: Partial<TalentCandidate> = {}): TalentCandidate =>
  createCandidate("c-1", {
    personId: "p-1",
    birthYear: 2014,
    nationality: "Japan",
    availabilityState: "signed",
    competingSuitors: [],
    ...overrides,
  });

const SIGNING_HEYA = createHeyaFixture("heya-1", { name: "Testgawa" });

function materialize(
  worldOverrides: Parameters<typeof createWorldFixture>[0],
  candidate: TalentCandidate,
  heyaId = "heya-1"
) {
  const world = createWorldFixture({
    year: 2032,
    heyas: new Map([["heya-1", SIGNING_HEYA]]),
    ...worldOverrides,
  });
  return {
    world,
    result: materializeCandidateToRikishiInternal(world, candidate.candidateId, heyaId, {
      [candidate.candidateId]: candidate,
    }, pools),
  };
}

function signingEvents(result: ReturnType<typeof materialize>["result"]) {
  return (result.impact.events ?? []).filter(
    (e) => e.type === "RECRUIT_DISCOVERED" && e.data?.status === "signing"
  );
}

describe("W AB4 — frequency gate", () => {
  it("an ordinary jonokuchi entrant emits NO signing coverage", () => {
    const { result } = materialize({}, baseCandidate());
    expect(signingEvents(result)).toHaveLength(0);
  });

  it("a tsukedashi credential holder IS covered", () => {
    const { result } = materialize({}, baseCandidate({ tsukedashi: "makushita" }));
    expect(signingEvents(result)).toHaveLength(1);
  });

  it("an amateur star IS covered", () => {
    const { result } = materialize({}, baseCandidate({ isAmateurStar: true }));
    expect(signingEvents(result)).toHaveLength(1);
  });

  it("exactly one announcement line per covered signing", () => {
    const { result } = materialize({}, baseCandidate({ tsukedashi: "makushita" }));
    const evt = signingEvents(result)[0];
    const narrative = evt?.data?.narrative as { text: string }[] | undefined;
    expect(narrative).toHaveLength(1);
  });
});

describe("W AB4 — variant selection", () => {
  it("sibling already rostered at the signing heya → sibling copy naming the brother", () => {
    const brother = createRikishiFixture("p-brother", { shikona: "Brotheryama", heyaId: "heya-1" });
    // The candidate arrives with a pre-existing sibling edge — the fixture
    // stands in for legacy-save / worldgen configurations where the pair
    // exists before materialization.
    const c = baseCandidate();
    const { result } = materialize(
      {
        rikishi: new Map([["p-brother", brother]]),
        personIdentities: new Map([
          [
            "p-1",
            {
              id: "p-1",
              birthDate: { year: 2014, month: 1, day: 1 },
              birthPlace: { country: "Japan" },
              birthPlacePrecision: "region",
              familyRelations: [{ personId: "p-brother", relation: "sibling" }],
            } as never,
          ],
        ]),
      },
      c
    );
    const events = signingEvents(result);
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).toContain("Brotheryama");
    expect(narrative[0].text.toLowerCase()).toContain("brother");
  });

  it("wrong-target control: a sibling at a DIFFERENT heya does not trigger sibling copy", () => {
    const farBrother = createRikishiFixture("p-brother", { shikona: "Brotheryama", heyaId: "heya-OTHER" });
    const { result } = materialize(
      {
        rikishi: new Map([["p-brother", farBrother]]),
        personIdentities: new Map([
          [
            "p-1",
            {
              id: "p-1",
              birthDate: { year: 2014, month: 1, day: 1 },
              birthPlace: { country: "Japan" },
              birthPlacePrecision: "region",
              familyRelations: [{ personId: "p-brother", relation: "sibling" }],
            } as never,
          ],
        ]),
      },
      // Amateur star so the frequency gate passes — the assertion is about
      // WHICH variant fires, not whether coverage exists.
      baseCandidate({ isAmateurStar: true })
    );
    const events = signingEvents(result);
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).not.toContain("Brotheryama");
  });

  it("family edge to a retired rikishi of the signing heya → legacy copy naming the figure", () => {
    const { result } = materialize(
      {
        historicalRikishi: new Map([
          [
            "ret-1",
            {
              id: "ret-1",
              personId: "p-father",
              shikona: "Dadnoheya",
              heyaId: "heya-1",
              birthYear: 1970,
              careerWins: 400,
              careerLosses: 300,
              nationality: "Japan",
            } as never,
          ],
        ]),
        personIdentities: new Map([
          [
            "p-1",
            {
              id: "p-1",
              birthDate: { year: 2014, month: 1, day: 1 },
              birthPlace: { country: "Japan" },
              birthPlacePrecision: "region",
              familyRelations: [{ personId: "p-father", relation: "father" }],
            } as never,
          ],
        ]),
      },
      baseCandidate()
    );
    const events = signingEvents(result);
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).toContain("Dadnoheya");
  });

  it("family edge at a DIFFERENT heya → no coverage for an ordinary recruit (gate stays closed)", () => {
    const { result } = materialize(
      {
        historicalRikishi: new Map([
          [
            "ret-1",
            {
              id: "ret-1",
              personId: "p-father",
              shikona: "Dadnoheya",
              heyaId: "heya-ELSEWHERE",
              birthYear: 1970,
              careerWins: 400,
              careerLosses: 300,
              nationality: "Japan",
            } as never,
          ],
        ]),
        personIdentities: new Map([
          [
            "p-1",
            {
              id: "p-1",
              birthDate: { year: 2014, month: 1, day: 1 },
              birthPlace: { country: "Japan" },
              birthPlacePrecision: "region",
              familyRelations: [{ personId: "p-father", relation: "father" }],
            } as never,
          ],
        ]),
      },
      baseCandidate()
    );
    expect(signingEvents(result)).toHaveLength(0);
  });

  it("school-alumni pipeline: an amateur star joining his school's senior at the heya names the school", () => {
    const senior = createRikishiFixture("r-senior", {
      shikona: "Senpaiyama",
      heyaId: "heya-1",
      schoolOrigin: "Saitama Sakae",
    });
    const { result } = materialize(
      { rikishi: new Map([["r-senior", senior]]) },
      baseCandidate({ isAmateurStar: true, schoolOrigin: "Saitama Sakae" })
    );
    const events = signingEvents(result);
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).toContain("Saitama Sakae");
  });

  it("no fabricated tokens — resolved text never contains MISSING markers", () => {
    const { result } = materialize({}, baseCandidate({ tsukedashi: "sandanme", isAmateurStar: true }));
    const events = signingEvents(result);
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).not.toContain("[MISSING");
  });
});
