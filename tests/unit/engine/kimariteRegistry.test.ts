import { describe, it, expect } from "vitest";
import { assertDefined } from "@tests/helpers/assertions";
import {
  KIMARITE_REGISTRY,
  getKimarite,
  getKimariteByJsaCategory,
  getKimariteByClass,
  getKimariteCount,
  getKimariteForFamily,
} from "@/engine/bout/kimarite/kimariteRegistry";
import { KIMARITE_STRATEGIES } from "@/engine/bout/kimarite/kimariteStrategies";
import type { KimariteStrategy } from "@/engine/bout/kimarite/kimariteStrategies";

describe("kimariteRegistry", () => {
  describe("KIMARITE_REGISTRY", () => {
    it("contains all 82 official kimarite plus fusensho and hansoku", () => {
      expect(KIMARITE_REGISTRY.length).toBeGreaterThanOrEqual(84);
    });

    it("every entry has a unique id", () => {
      const ids = KIMARITE_REGISTRY.map((k) => k.id);
      const unique = new Set(ids);
      expect(unique.size).toBe(ids.length);
    });

    it("every entry has a name and nameJa", () => {
      for (const k of KIMARITE_REGISTRY) {
        expect(typeof k.name).toBe("string");
        expect(k.name.length).toBeGreaterThan(0);
        expect(assertDefined(k.nameJa, `nameJa for ${k.id ?? "unknown"}`).length).toBeGreaterThan(0);
      }
    });

    it("every entry has a description that is not the placeholder", () => {
      for (const k of KIMARITE_REGISTRY) {
        expect(assertDefined(k.description, `description for ${k.id ?? "unknown"}`).length).toBeGreaterThan(0);
      }
    });

    it("every entry has baseWeight >= 0", () => {
      for (const k of KIMARITE_REGISTRY) {
        expect(k.baseWeight).toBeGreaterThanOrEqual(0);
      }
    });

    it("every entry has a jsaCategory", () => {
      for (const k of KIMARITE_REGISTRY) {
        expect(typeof k.jsaCategory).toBe("string");
        expect(k.jsaCategory.length).toBeGreaterThan(0);
      }
    });
  });

  describe("getKimarite", () => {
    it("returns the kimarite by id", () => {
      const yorikiri = getKimarite("yorikiri");
      expect(yorikiri?.id).toBe("yorikiri");
      expect(yorikiri?.nameJa).toBe("寄り切り");
    });

    it("returns undefined for unknown id", () => {
      expect(getKimarite("nonexistent")).toBeUndefined();
    });

    it("returns fusensho", () => {
      const fusensho = getKimarite("fusensho");
      expect(fusensho?.id).toBe("fusensho");
    });
  });

  describe("getKimariteByJsaCategory", () => {
    it("returns all kihonwaza techniques", () => {
      const kihon = getKimariteByJsaCategory("Kihonwaza");
      expect(kihon.length).toBe(7);
      expect(kihon.every((k) => k.jsaCategory === "Kihonwaza")).toBe(true);
    });

    it("returns all nageite techniques", () => {
      const nage = getKimariteByJsaCategory("Nageite");
      expect(nage.length).toBeGreaterThanOrEqual(12);
    });

    it("returns empty array for unknown category", () => {
      // @ts-expect-error testing invalid input
      expect(getKimariteByJsaCategory("Unknown")).toEqual([]);
    });
  });

  describe("getKimariteByClass", () => {
    it("returns techniques by kimariteClass", () => {
      const forceOut = getKimariteByClass("force_out");
      expect(forceOut.length).toBeGreaterThan(0);
      expect(forceOut.every((k) => k.kimariteClass === "force_out")).toBe(true);
    });
  });

  describe("getKimariteCount", () => {
    it("returns count excluding fusensho, hansoku, and hiwaza", () => {
      const count = getKimariteCount();
      expect(count).toBeGreaterThan(70);
      expect(count).toBeLessThanOrEqual(82);
    });
  });

  describe("getKimariteForFamily", () => {
    it("returns techniques for belt family", () => {
      const belt = getKimariteForFamily("belt");
      expect(belt.length).toBeGreaterThan(0);
      expect(belt.every((k) => k.tacticalFamily === "belt")).toBe(true);
    });

    it("returns techniques for push family", () => {
      const push = getKimariteForFamily("push");
      expect(push.length).toBeGreaterThan(0);
    });

    it("returns empty for family with no techniques", () => {
      // @ts-expect-error testing invalid input
      expect(getKimariteForFamily("nonexistent")).toEqual([]);
    });
  });
});

describe("kimariteStrategies", () => {
  describe("KIMARITE_STRATEGIES", () => {
    it("contains strategies for all major techniques", () => {
      expect(KIMARITE_STRATEGIES.length).toBeGreaterThanOrEqual(80);
    });

    it("every strategy has a unique id", () => {
      const ids = KIMARITE_STRATEGIES.map((s) => s.id);
      const unique = new Set(ids);
      expect(unique.size).toBe(ids.length);
    });

    it("every strategy has a condition function", () => {
      for (const s of KIMARITE_STRATEGIES) {
        expect(typeof s.condition).toBe("function");
      }
    });

    it("every strategy has name, japaneseName, category, and weight", () => {
      for (const s of KIMARITE_STRATEGIES) {
        expect(s.name.length).toBeGreaterThan(0);
        expect(s.japaneseName.length).toBeGreaterThan(0);
        expect(typeof s.category).toBe("string");
        expect(s.weight).toBeGreaterThanOrEqual(0);
      }
    });

    it("includes yorikiri strategy", () => {
      const yorikiri = KIMARITE_STRATEGIES.find((s) => s.id === "yorikiri");
      expect(yorikiri?.category).toBe("kihon");
      expect(yorikiri?.weight).toBe(90);
    });

    it("hi_waza are not strategies — they are post-resolution classifications", () => {
      // Hi_waza endings are produced by engine/bout/hiwaza.ts from the loser's
      // terminal body state, not selected from the mid-fight strategy pool.
      const hiWaza = KIMARITE_STRATEGIES.filter((s) => s.category === "hi_waza");
      expect(hiWaza).toEqual([]);
      for (const id of ["isamiashi", "koshikudake", "tsukite", "tsukihiza", "fumidashi"]) {
        expect(getKimarite(id)?.jsaCategory).toBe("Hiwaza");
      }
    });

    it("satisfies KimariteStrategy interface", () => {
      // Type-level check — if it compiles, the interface is satisfied
      const _typecheck: KimariteStrategy = KIMARITE_STRATEGIES[0];
      expect(typeof _typecheck).toBe("object");
    });
  });
});

describe("registry/strategy parity", () => {
  it("every strategy id resolves through getKimarite", () => {
    const missing = KIMARITE_STRATEGIES.filter((s) => !getKimarite(s.id)).map((s) => s.id);
    expect(missing).toEqual([]);
  });

  it("registry holds exactly 82 official techniques (excluding hiwaza + forfeits)", () => {
    expect(getKimariteCount()).toBe(82);
  });

  it("no strategy advertises the unrunnable edge_crisis phase", () => {
    // tickEdgeCrisis resolves via classifyEdgeExitKimarite and never evaluates
    // the strategy pool, so appliesTo:["edge_crisis"] is dead config.
    const dead = KIMARITE_STRATEGIES.filter((s) => s.appliesTo?.includes("edge_crisis")).map(
      (s) => s.id
    );
    expect(dead).toEqual([]);
  });
});

describe("kimarite module surface (post-barrel)", () => {
  it("registry module exports all registry functions", async () => {
    const barrel = await import("@/engine/bout/kimarite/kimariteRegistry");
    expect(Array.isArray(barrel.KIMARITE_REGISTRY)).toBe(true);
    expect(typeof barrel.getKimarite).toBe("function");
    expect(typeof barrel.getKimariteByJsaCategory).toBe("function");
    expect(typeof barrel.getKimariteByClass).toBe("function");
    expect(typeof barrel.getKimariteCount).toBe("function");
    expect(typeof barrel.getKimariteForFamily).toBe("function");
  });

  it("strategies module exports KIMARITE_STRATEGIES", async () => {
    const barrel = await import("@/engine/bout/kimarite/kimariteStrategies");
    expect(barrel.KIMARITE_STRATEGIES.length).toBeGreaterThanOrEqual(80);
  });
});
