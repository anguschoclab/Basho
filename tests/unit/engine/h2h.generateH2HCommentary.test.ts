import { describe, it, expect, vi } from "vitest";
import { generateH2HCommentary, updateH2H, getH2HReport } from "@/engine/bout/h2h";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  H2H_DOMINATION_MIN_MATCHES,
  H2H_DEADLOCK_MIN_MATCHES,
  H2H_STREAK_THRESHOLD,
} from "@/constants/engine/generation";

import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";

vi.mock("@/engine/bard/BardEngine", () => ({
  BardEngine: {
    resolve: vi.fn().mockReturnValue({ text: "Mock commentary" }),
  },
}));

describe("generateH2HCommentary", () => {
  it("handles winning streak properly by avoiding domination thresholds", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: H2H_STREAK_THRESHOLD, // 3 usually
        losses: 0,
        streak: H2H_STREAK_THRESHOLD,
        lastMatch: { winnerId: "r1", kimarite: "yorikiri", bashoId: "1", day: 1, year: 1 },
      },
    };

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
      const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
      // The rng is constructed inside generateH2HCommentary — identity is unpinnable,
      // but type provenance is not: a real SeededRNG must reach the bard seam.
      expect(rngArg).toBeInstanceOf(SeededRNG);
      expect(templatePath).toBe("h2h.winning_streak");
      expect(context).toEqual({
      P1: "Akebono",
        P2: "Takanohana",
        STREAK: String(H2H_STREAK_THRESHOLD),
      });
  });

  it("handles losing streak properly", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: 0,
        losses: H2H_STREAK_THRESHOLD, // 3 usually
        streak: -H2H_STREAK_THRESHOLD,
        lastMatch: { winnerId: "r2", kimarite: "yorikiri", bashoId: "1", day: 1, year: 1 },
      },
    };

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
      const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
      // The rng is constructed inside generateH2HCommentary — identity is unpinnable,
      // but type provenance is not: a real SeededRNG must reach the bard seam.
      expect(rngArg).toBeInstanceOf(SeededRNG);
      expect(templatePath).toBe("h2h.losing_streak");
      expect(context).toEqual({
      P1: "Akebono",
        P2: "Takanohana",
        STREAK: String(H2H_STREAK_THRESHOLD),
      });
  });

  it("handles domination properly", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: H2H_DOMINATION_MIN_MATCHES,
        losses: 0,
        streak: H2H_DOMINATION_MIN_MATCHES,
        lastMatch: { winnerId: "r1", kimarite: "yorikiri", bashoId: "1", day: 1, year: 1 },
      },
    };

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
      const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
      // The rng is constructed inside generateH2HCommentary — identity is unpinnable,
      // but type provenance is not: a real SeededRNG must reach the bard seam.
      expect(rngArg).toBeInstanceOf(SeededRNG);
      expect(templatePath).toBe("h2h.domination");
      expect(context).toEqual({
      P1: "Akebono",
        P2: "Takanohana",
        WINS: String(H2H_DOMINATION_MIN_MATCHES),
        LOSSES: "0",
        TOTAL: String(H2H_DOMINATION_MIN_MATCHES),
      });
  });

  it("handles domination for P2 properly", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: 0,
        losses: H2H_DOMINATION_MIN_MATCHES,
        streak: -H2H_DOMINATION_MIN_MATCHES,
        lastMatch: { winnerId: "r2", kimarite: "yorikiri", bashoId: "1", day: 1, year: 1 },
      },
    };

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
      const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
      // The rng is constructed inside generateH2HCommentary — identity is unpinnable,
      // but type provenance is not: a real SeededRNG must reach the bard seam.
      expect(rngArg).toBeInstanceOf(SeededRNG);
      expect(templatePath).toBe("h2h.domination");
      expect(context).toEqual({
      P1: "Takanohana",
        P2: "Akebono",
        WINS: String(H2H_DOMINATION_MIN_MATCHES),
        LOSSES: "0",
        TOTAL: String(H2H_DOMINATION_MIN_MATCHES),
      });
  });

  it("handles deadlock properly", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: H2H_DEADLOCK_MIN_MATCHES + 1,
        losses: H2H_DEADLOCK_MIN_MATCHES + 1,
        streak: 1,
        lastMatch: { winnerId: "r1", kimarite: "yorikiri", bashoId: "1", day: 1, year: 1 },
      },
    };

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
      const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
      // The rng is constructed inside generateH2HCommentary — identity is unpinnable,
      // but type provenance is not: a real SeededRNG must reach the bard seam.
      expect(rngArg).toBeInstanceOf(SeededRNG);
      expect(templatePath).toBe("h2h.deadlock");
      expect(context).toEqual({
      WINS: String(H2H_DEADLOCK_MIN_MATCHES + 1),
        LOSSES: String(H2H_DEADLOCK_MIN_MATCHES + 1),
      });
  });

  it("handles first meeting properly", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {};

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
    const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
    expect(rngArg).toBeInstanceOf(SeededRNG);
    expect(templatePath).toBe("h2h.first_meeting");
    // first-meeting resolution carries no token context at all.
    expect(context).toBeUndefined();
  });

  it("handles recent meeting properly (fallback of streak)", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: 1,
        losses: 0,
        streak: 1,
        lastMatch: { winnerId: "r1", kimarite: "yorikiri", bashoId: "1", day: 1, year: 1 },
      },
    };

    generateH2HCommentary(r1, r2);

    expect(vi.mocked(BardEngine.resolve)).toHaveBeenCalledTimes(1);
      const [rngArg, templatePath, context] = vi.mocked(BardEngine.resolve).mock.calls[0];
      // The rng is constructed inside generateH2HCommentary — identity is unpinnable,
      // but type provenance is not: a real SeededRNG must reach the bard seam.
      expect(rngArg).toBeInstanceOf(SeededRNG);
      expect(templatePath).toBe("h2h.recent");
      expect(context).toEqual({
      DAY: "1",
        WINNER: "Akebono",
        LOSER: "Takanohana",
        KIMARITE: "yorikiri",
      });
  });

  it("handles fallback generic properly", () => {
    const r1 = createRikishiFixture("r1", { id: "r1", shikona: "Akebono" });
    const r2 = createRikishiFixture("r2", { id: "r2", shikona: "Takanohana" });

    r1.h2h = {
      r2: {
        wins: 1,
        losses: 0,
        streak: 1,
        lastMatch: null,
      },
    };

    expect(generateH2HCommentary(r1, r2)).toBe("Akebono leads the series 1 to 0.");
  });
});
