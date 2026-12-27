/**
 * WS4 — Rikishi-level agency: disposition derivation.
 *
 * Rikishi are actors, not stat blocks. `deriveDisposition` folds motivation,
 * behavior.stress, momentum, mentorship, and accumulated deny/grant history
 * into a deterministic banded disposition that gates requests and incidents.
 */

import { describe, it, expect } from "vitest";
import { deriveDisposition } from "@/engine/npc/agency/RikishiAgencyService";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

function rikishi(over: Partial<Rikishi>): Rikishi {
  return createRikishiFixture("r1", { id: "r1", heyaId: "h1", ...over });
}

describe("deriveDisposition", () => {
  it("content rikishi — high motivation, low stress — is loyal and settled", () => {
    const world = createWorldFixture();
    const r = rikishi({
      motivation: 80,
      momentum: 3,
      fatigue: 10,
      behavior: { discipline: 70, mediaSavvy: 50, stress: 10 },
    });
    const d = deriveDisposition(world, r);
    expect(d.satisfaction).toBeGreaterThanOrEqual(65);
    expect(d.loyaltyBand).toBe("loyal");
    expect(d.restlessness).toBeLessThan(45);
  });

  it("high stress + prior denials drive discontent", () => {
    const world = createWorldFixture();
    const r = rikishi({
      motivation: 25,
      momentum: -3,
      fatigue: 80,
      behavior: { discipline: 40, mediaSavvy: 50, stress: 85 },
      agency: {
        satisfaction: 30,
        restlessness: 70,
        loyaltyBand: "restless",
        deniedCount: 2,
        grantedCount: 0,
      },
    });
    const d = deriveDisposition(world, r);
    expect(d.satisfaction).toBeLessThan(45);
    expect(["restless", "discontent"]).toContain(d.loyaltyBand);
    expect(d.restlessness).toBeGreaterThanOrEqual(70);
  });

  it("an assigned mentor raises satisfaction", () => {
    const world = createWorldFixture();
    const base = {
      motivation: 50,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 40 },
    };
    const alone = deriveDisposition(world, rikishi({ ...base }));
    const mentored = deriveDisposition(world, rikishi({ ...base, mentorId: "m1" }));
    expect(mentored.satisfaction).toBeGreaterThan(alone.satisfaction);
  });

  it("is deterministic — same inputs, same disposition", () => {
    const world = createWorldFixture();
    const r = rikishi({
      motivation: 55,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 60 },
    });
    expect(deriveDisposition(world, r)).toEqual(deriveDisposition(world, r));
  });
});

describe("early-shikona motivation boost", () => {
  it("rikishi with shikonaConferredEarly in lower divisions get a motivation lift", () => {
    const world = createWorldFixture();
    const base = {
      motivation: 50,
      momentum: 0,
      fatigue: 10,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 10 },
    };
    const plain = rikishi({ ...base, division: "jonokuchi" });
    const early = rikishi({
      ...base,
      division: "jonokuchi",
      shikonaConferredEarly: true,
    });
    const dPlain = deriveDisposition(world, plain);
    const dEarly = deriveDisposition(world, early);
    expect(dEarly.satisfaction).toBeGreaterThan(dPlain.satisfaction);
  });

  it("upper-division rikishi get no early-shikona lift", () => {
    const world = createWorldFixture();
    const base = {
      motivation: 50,
      momentum: 0,
      fatigue: 10,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 10 },
    };
    const plain = rikishi({ ...base, division: "makuuchi" });
    const early = rikishi({
      ...base,
      division: "makuuchi",
      shikonaConferredEarly: true,
    });
    expect(deriveDisposition(world, early).satisfaction).toBe(
      deriveDisposition(world, plain).satisfaction
    );
  });
});

describe("canonical satisfaction momentum coupling (D25)", () => {
  // Exact contract fixture: motivation 50, stress 30 (below the harm
  // threshold), no early-shikona boost, no mentor, no deny/grant history.
  function neutralRikishi(momentumValue: number | undefined): Rikishi {
    const r = rikishi({
      motivation: 50,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 30 },
    });
    if (momentumValue === undefined) delete (r as Partial<Rikishi>).momentum;
    else r.momentum = momentumValue;
    return r;
  }

  it("satisfaction is exactly 50 at neutral momentum 0", () => {
    expect(deriveDisposition(createWorldFixture(), neutralRikishi(0)).satisfaction).toBe(50);
  });

  it("satisfaction is exactly 60 at momentum +5 — scale 2 per point", () => {
    expect(deriveDisposition(createWorldFixture(), neutralRikishi(5)).satisfaction).toBe(60);
  });

  it("satisfaction is exactly 40 at momentum −5", () => {
    expect(deriveDisposition(createWorldFixture(), neutralRikishi(-5)).satisfaction).toBe(40);
  });

  it("missing momentum is neutral exactly like 0 — never legacy-neutral 50", () => {
    expect(deriveDisposition(createWorldFixture(), neutralRikishi(undefined)).satisfaction).toBe(50);
  });

  it("a corrupt legacy input 50 canonicalizes to saturated +5 — satisfaction exactly 60", () => {
    // The corrupt base must saturate inside the canonical band BEFORE the
    // scale-2 coupling — never a raw 50 × 2 contribution exploding off-domain.
    expect(deriveDisposition(createWorldFixture(), neutralRikishi(50)).satisfaction).toBe(60);
  });
});
