import { describe, it, expect } from "vitest";
import {
  ImpactBuilder,
  createImpactBuilder,
  updateRikishiImpact,
  retireRikishiImpact,
  updateWorldFieldImpact,
  updateHeyaImpact,
  logEventImpact,
} from "@/engine/core/ImpactBuilder";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createOyakataFixture as mockOyakata } from "@tests/helpers/utils/factoryCore";
import type { BashoResult } from "@/engine/types/basho";
import type { MyosekiTransaction } from "@/engine/types/myoseki";

describe("ImpactBuilder", () => {
  describe("constructor and build", () => {
    it("should create an impact with source and timestamp", () => {
      const builder = new ImpactBuilder("test_source");
      const impact = builder.build();

      expect(impact.metadata?.source).toBe("test_source");
      expect(typeof impact.metadata?.timestamp).toBe("number");
    });

    it("should return the same impact on multiple build calls", () => {
      const builder = new ImpactBuilder("test_source");
      const impact1 = builder.build();
      const impact2 = builder.build();

      expect(impact1).toBe(impact2);
    });
  });

  describe("createImpactBuilder", () => {
    it("should create a new ImpactBuilder instance", () => {
      const builder = createImpactBuilder("test_source");

      expect(builder).toBeInstanceOf(ImpactBuilder);
    });

    it("should set the source in the builder", () => {
      const builder = createImpactBuilder("test_source");
      const impact = builder.build();

      expect(impact.metadata?.source).toBe("test_source");
    });
  });

  describe("updateWorldField", () => {
    it("should update a world field", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateWorldField("year", 2026);

      const impact = builder.build();
      expect(impact.worldFields?.year).toBe(2026);
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateWorldField("year", 2026);

      expect(result).toBe(builder);
    });

    it("should accumulate multiple world field updates", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateWorldField("year", 2026).updateWorldField("week", 2);

      const impact = builder.build();
      expect(impact.worldFields?.year).toBe(2026);
      expect(impact.worldFields?.week).toBe(2);
    });
  });

  describe("updateRikishi", () => {
    it("should add a rikishi update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateRikishi("r1", { stats: { power: 85 } });

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.has("r1")).toBe(true);
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({ stats: { power: 85 } });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateRikishi("r1", { stats: { power: 85 } });

      expect(result).toBe(builder);
    });

    it("should merge multiple updates for the same rikishi", () => {
      const builder = new ImpactBuilder("test_source");
      builder
        .updateRikishi("r1", { stats: { power: 85 } })
        .updateRikishi("r1", { stats: { technique: 90 } });

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({ stats: { power: 85, technique: 90 } });
    });

    it("accepts nested stat updates type-safely and deep-merges them", () => {
      const builder = new ImpactBuilder("test_source");
      builder
        .updateRikishi("r1", { stats: { power: 85 } })
        .updateRikishi("r1", { stats: { technique: 90 } });

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({
        stats: { power: 85, technique: 90 },
      });
    });

    it("should handle updates for different rikishi", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateRikishi("r1", { stats: { power: 85 } }).updateRikishi("r2", { stats: { power: 80 } });

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.has("r1")).toBe(true);
      expect(impact.entities?.rikishiUpdates?.has("r2")).toBe(true);
    });
  });

  describe("updateHeya", () => {
    it("should add a heya update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateHeya("h1", { funds: 1000 });

      const impact = builder.build();
      expect(impact.entities?.heyaUpdates?.has("h1")).toBe(true);
      expect(impact.entities?.heyaUpdates?.get("h1")).toEqual({ funds: 1000 });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateHeya("h1", { funds: 1000 });

      expect(result).toBe(builder);
    });

    it("should merge multiple updates for the same heya", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateHeya("h1", { funds: 1000 }).updateHeya("h1", { reputation: 75 });

      const impact = builder.build();
      expect(impact.entities?.heyaUpdates?.get("h1")).toEqual({ funds: 1000, reputation: 75 });
    });
  });

  describe("logEvent", () => {
    it("should add an event to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.logEvent("BOUT_RESOLVED", "match", { message: "test" });

      const impact = builder.build();
      expect(impact.events?.length).toBe(1);
      expect(impact.events?.[0].type).toBe("BOUT_RESOLVED");
      expect(impact.events?.[0].category).toBe("match");
      expect(impact.events?.[0].data).toEqual({ message: "test" });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.logEvent("BOUT_RESOLVED", "match", {});

      expect(result).toBe(builder);
    });

    it("should accumulate multiple events", () => {
      const builder = new ImpactBuilder("test_source");
      builder
        .logEvent("BOUT_RESOLVED", "match", {})
        .logEvent("TRAINING_UPDATE", "training", {});

      const impact = builder.build();
      expect(impact.events?.length).toBe(2);
    });

    it("should support optional heyaId and rikishiId", () => {
      const builder = new ImpactBuilder("test_source");
      builder.logEvent("BOUT_RESOLVED", "match", {}, { heyaId: "h1", rikishiId: "r1" });

      const impact = builder.build();
      expect(impact.events?.[0].heyaId).toBe("h1");
      expect(impact.events?.[0].rikishiId).toBe("r1");
    });
  });

  describe("merge", () => {
    it("should merge another StateImpact into the builder", () => {
      const builder = new ImpactBuilder("test_source");
      const otherImpact = {
        entities: {
          rikishiUpdates: new Map([["r1", { stats: { power: 85 } }]]),
        },
        metadata: { source: "other" },
      };

      builder.merge(otherImpact);

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.has("r1")).toBe(true);
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const otherImpact = {
        entities: { rikishiUpdates: new Map() },
        metadata: { source: "other" },
      };

      const result = builder.merge(otherImpact);

      expect(result).toBe(builder);
    });

    it("should merge rikishi updates", () => {
      const builder = new ImpactBuilder("test_source");
      const otherImpact = {
        entities: {
          rikishiUpdates: new Map([["r1", { stats: { power: 85 } }]]),
        },
        metadata: { source: "other" },
      };

      builder.merge(otherImpact);

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({ stats: { power: 85 } });
    });

    it("should merge heya updates", () => {
      const builder = new ImpactBuilder("test_source");
      const otherImpact = {
        entities: {
          heyaUpdates: new Map([["h1", { funds: 1000 }]]),
        },
        metadata: { source: "other" },
      };

      builder.merge(otherImpact);

      const impact = builder.build();
      expect(impact.entities?.heyaUpdates?.get("h1")).toEqual({ funds: 1000 });
    });
  });

  describe("retireRikishi", () => {
    it("should add rikishi to historical and set retirement metadata", () => {
      const builder = new ImpactBuilder("test_source");
      builder.retireRikishi("r1", 2026, "Retirement");

      const impact = builder.build();
      expect(impact.collections?.rikishiToHistorical).toContain("r1");
      expect(impact.collections?.activeRikishiIdsToRemove).toContain("r1");
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({
        isRetired: true,
        retirementYear: 2026,
        retirementReason: "Retirement",
      });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.retireRikishi("r1");

      expect(result).toBe(builder);
    });

    it("should use default year and reason if not provided", () => {
      const builder = new ImpactBuilder("test_source");
      builder.retireRikishi("r1");

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({
        isRetired: true,
        retirementYear: 2026,
        retirementReason: "Retirement",
      });
    });
  });

  describe("updateRikishiNestedField", () => {
    it("should update a nested field in a rikishi", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateRikishiNestedField("r1", "currentInjury", { type: "test" });

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({
        currentInjury: { type: "test" },
      });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateRikishiNestedField("r1", "field", "value");

      expect(result).toBe(builder);
    });

    it("should handle deep nested paths", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateRikishiNestedField("r1", "h2h.opponent1", { wins: 5 });

      const impact = builder.build();
      expect(impact.entities?.rikishiUpdates?.get("r1")).toEqual({
        h2h: { opponent1: { wins: 5 } },
      });
    });
  });

  describe("addStaff", () => {
    it("should add a staff member to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      const staff = MockFactory.createStaff("s1", { role: "technique_coach" });
      builder.addStaff(staff);

      const impact = builder.build();
      expect(impact.collections?.staffToAdd).toHaveLength(1);
      expect(impact.collections?.staffToAdd?.[0]).toBe(staff);
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.addStaff(MockFactory.createStaff("s1"));

      expect(result).toBe(builder);
    });

    it("should accumulate multiple staff additions", () => {
      const builder = new ImpactBuilder("test_source");
      builder.addStaff(MockFactory.createStaff("s1")).addStaff(MockFactory.createStaff("s2"));

      const impact = builder.build();
      expect(impact.collections?.staffToAdd).toHaveLength(2);
    });
  });

  describe("removeStaff", () => {
    it("should add a staff ID to remove", () => {
      const builder = new ImpactBuilder("test_source");
      builder.removeStaff("s1");

      const impact = builder.build();
      expect(impact.collections?.staffToRemove).toContain("s1");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.removeStaff("s1");

      expect(result).toBe(builder);
    });

    it("should accumulate multiple staff removals", () => {
      const builder = new ImpactBuilder("test_source");
      builder.removeStaff("s1").removeStaff("s2");

      const impact = builder.build();
      expect(impact.collections?.staffToRemove).toHaveLength(2);
    });
  });

  describe("updateSponsor", () => {
    it("should add a sponsor update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateSponsor("s1", { active: true });

      const impact = builder.build();
      expect(impact.entities?.sponsorUpdates?.has("s1")).toBe(true);
      expect(impact.entities?.sponsorUpdates?.get("s1")).toEqual({ active: true });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateSponsor("s1", {});

      expect(result).toBe(builder);
    });
  });

  describe("updateKoenkai", () => {
    it("should add a koenkai update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateKoenkai("k1", { active: true });

      const impact = builder.build();
      expect(impact.entities?.koenkaiUpdates?.has("k1")).toBe(true);
      expect(impact.entities?.koenkaiUpdates?.get("k1")).toEqual({ active: true });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateKoenkai("k1", {});

      expect(result).toBe(builder);
    });
  });

  describe("updateMyosekiStock", () => {
    it("should add a myoseki stock update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateMyosekiStock("m1", { askingPrice: 1000 });

      const impact = builder.build();
      expect(impact.entities?.myosekiUpdates?.has("m1")).toBe(true);
      expect(impact.entities?.myosekiUpdates?.get("m1")).toEqual({ askingPrice: 1000 });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateMyosekiStock("m1", {});

      expect(result).toBe(builder);
    });
  });

  describe("appendToWorldArray", () => {
    const bashoResult = (bashoName: "hatsu" | "haru", bashoNumber: 1 | 2): BashoResult => ({
      id: `basho-2026-${bashoNumber}`,
      year: 2026,
      bashoNumber,
      bashoName,
      yusho: "r1",
      junYusho: [],
      prizes: { yushoAmount: 0, specialPrizes: 0 },
    });

    it("should append items to a world array", () => {
      const builder = new ImpactBuilder("test_source");
      const hatsu = bashoResult("hatsu", 1);
      builder.appendToWorldArray("history", [hatsu]);

      const impact = builder.build();
      expect(impact.arrayAppends).toHaveLength(1);
      expect(impact.arrayAppends?.[0].field).toBe("history");
      expect(impact.arrayAppends?.[0].items).toEqual([hatsu]);
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.appendToWorldArray("history", []);

      expect(result).toBe(builder);
    });

    it("should accumulate multiple array appends", () => {
      const builder = new ImpactBuilder("test_source");
      builder
        .appendToWorldArray("history", [bashoResult("hatsu", 1)])
        .appendToWorldArray("history", [bashoResult("haru", 2)]);

      const impact = builder.build();
      expect(impact.arrayAppends).toHaveLength(2);
    });
  });

  describe("recordMyosekiTransaction", () => {
    const transaction: MyosekiTransaction = {
      id: "tx1",
      date: "2026-W01",
      myosekiId: "m1",
      type: "sale",
      fromId: "seller",
      toId: "buyer",
      amount: 1000,
    };

    it("should add a myoseki transaction to the history", () => {
      const builder = new ImpactBuilder("test_source");
      builder.recordMyosekiTransaction(transaction);

      const impact = builder.build();
      expect(impact.arrayAppends).toHaveLength(1);
      expect(impact.arrayAppends?.[0].field).toBe("myosekiMarket.history");
      expect(impact.arrayAppends?.[0].items).toEqual([transaction]);
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.recordMyosekiTransaction(transaction);

      expect(result).toBe(builder);
    });
  });

  describe("updateOyakata", () => {
    it("should add an oyakata update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateOyakata("o1", { name: "Test" });

      const impact = builder.build();
      expect(impact.entities?.oyakataUpdates?.has("o1")).toBe(true);
      expect(impact.entities?.oyakataUpdates?.get("o1")).toEqual({ name: "Test" });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateOyakata("o1", {});

      expect(result).toBe(builder);
    });
  });

  describe("updateTrainingState", () => {
    it("should add a training state update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateTrainingState("h1", { activeProfile: { focus: "power" } });

      const impact = builder.build();
      expect(impact.entities?.trainingStateUpdates?.has("h1")).toBe(true);
      expect(impact.entities?.trainingStateUpdates?.get("h1")).toEqual({ activeProfile: { focus: "power" } });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateTrainingState("h1", {});

      expect(result).toBe(builder);
    });
  });

  describe("updateStaff", () => {
    it("should add a staff update to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateStaff("s1", { role: "technique_coach" });

      const impact = builder.build();
      expect(impact.entities?.staffUpdates?.has("s1")).toBe(true);
      expect(impact.entities?.staffUpdates?.get("s1")).toEqual({ role: "technique_coach" });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateStaff("s1", {});

      expect(result).toBe(builder);
    });
  });

  describe("addOyakata", () => {
    it("should add an oyakata to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      const oyakata = mockOyakata("o1", { name: "Test" });
      builder.addOyakata(oyakata);

      const impact = builder.build();
      expect(impact.collections?.oyakataToAdd).toHaveLength(1);
      expect(impact.collections?.oyakataToAdd?.[0]).toBe(oyakata);
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.addOyakata(mockOyakata("o1"));

      expect(result).toBe(builder);
    });
  });

  describe("removeOyakata", () => {
    it("should add an oyakata ID to remove", () => {
      const builder = new ImpactBuilder("test_source");
      builder.removeOyakata("o1");

      const impact = builder.build();
      expect(impact.collections?.oyakataToRemove).toContain("o1");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.removeOyakata("o1");

      expect(result).toBe(builder);
    });
  });

  describe("addRikishi", () => {
    it("should add a rikishi to the impact and active IDs", () => {
      const builder = new ImpactBuilder("test_source");
      const rikishi = mockRikishi("r1", { shikona: "Test" });
      builder.addRikishi(rikishi);

      const impact = builder.build();
      expect(impact.collections?.rikishiToAdd).toHaveLength(1);
      expect(impact.collections?.rikishiToAdd?.[0]).toBe(rikishi);
      expect(impact.collections?.activeRikishiIdsToAdd).toContain("r1");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.addRikishi(mockRikishi("r1"));

      expect(result).toBe(builder);
    });
  });

  describe("removeRikishi", () => {
    it("should add a rikishi ID to remove and remove from active IDs", () => {
      const builder = new ImpactBuilder("test_source");
      builder.removeRikishi("r1");

      const impact = builder.build();
      expect(impact.collections?.rikishiToRemove).toContain("r1");
      expect(impact.collections?.activeRikishiIdsToRemove).toContain("r1");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.removeRikishi("r1");

      expect(result).toBe(builder);
    });
  });

  describe("unretireRikishi", () => {
    it("should move rikishi from historical to active", () => {
      const builder = new ImpactBuilder("test_source");
      builder.unretireRikishi("r1");

      const impact = builder.build();
      expect(impact.collections?.rikishiFromHistorical).toContain("r1");
      expect(impact.collections?.activeRikishiIdsToAdd).toContain("r1");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.unretireRikishi("r1");

      expect(result).toBe(builder);
    });
  });

  describe("deleteHeya", () => {
    it("should add a heya ID to delete", () => {
      const builder = new ImpactBuilder("test_source");
      builder.deleteHeya("h1");

      const impact = builder.build();
      expect(impact.deletedEntities?.heyaIds).toContain("h1");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.deleteHeya("h1");

      expect(result).toBe(builder);
    });
  });

  describe("updateTrainingStateNestedField", () => {
    it("should update a nested field in a training state", () => {
      const builder = new ImpactBuilder("test_source");
      builder.updateTrainingStateNestedField("h1", "focus", "power");

      const impact = builder.build();
      expect(impact.entities?.trainingStateUpdates?.get("h1")).toEqual({
        focus: "power",
      });
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.updateTrainingStateNestedField("h1", "field", "value");

      expect(result).toBe(builder);
    });
  });

  describe("addMetadata", () => {
    it("should add custom metadata to the impact", () => {
      const builder = new ImpactBuilder("test_source");
      builder.addMetadata("customKey", "customValue");

      const impact = builder.build();
      expect(impact.metadata?.customKey).toBe("customValue");
    });

    it("should support method chaining", () => {
      const builder = new ImpactBuilder("test_source");
      const result = builder.addMetadata("key", "value");

      expect(result).toBe(builder);
    });
  });

  describe("updateWorldField — lineage support", () => {
    it("should accept lineage field without a type cast", () => {
      const builder = new ImpactBuilder("test_source");
      const edges = [{ mentorId: "r1", menteeId: "r2", sinceYear: 2025, sinceWeek: 1 }];
      builder.updateWorldField("lineage", edges);

      const impact = builder.build();
      expect(impact.worldFields?.lineage).toEqual(edges);
    });

    it("updateWorldFieldImpact should accept lineage field", () => {
      const edges = [{ mentorId: "r1", menteeId: "r2", sinceYear: 2025, sinceWeek: 1 }];
      const impact = updateWorldFieldImpact("lineage", edges, "test_source");

      expect(impact.worldFields?.lineage).toEqual(edges);
      expect(impact.metadata?.source).toBe("test_source");
    });
  });
});

describe("ImpactBuilder - Convenience Functions", () => {
  describe("updateHeyaImpact", () => {
    it("should create an impact to update a heya with the given properties", () => {
      const id = "test-heya-1";
      const update = { funds: 1500, prestigeBand: "unknown" as const };
      const source = "test_source";

      const impact = updateHeyaImpact(id, update, source);

      expect(impact.entities?.heyaUpdates?.has(id)).toBe(true);
      expect(impact.entities?.heyaUpdates?.get(id)).toEqual(update);
      expect(impact.metadata?.source).toBe(source);
      expect(typeof impact.metadata?.timestamp).toBe("number");
    });
  });

  describe("logEventImpact", () => {
    it("should create an impact to log an event", () => {
      const type = "GOVERNANCE_RULING" as const;
      const category = "discipline" as const;
      const data = { severity: "serious" as const };
      const source = "test_source";
      const options = { heyaId: "h1", rikishiId: "r1" };

      const impact = logEventImpact(type, category, data, source, options);

      expect(impact.events).toHaveLength(1);
      const eventDef = impact.events![0];
      expect(eventDef.type).toBe(type);
      expect(eventDef.category).toBe(category);
      expect(eventDef.data).toEqual(data);
      expect(eventDef.heyaId).toBe("h1");
      expect(eventDef.rikishiId).toBe("r1");
      expect(impact.metadata?.source).toBe(source);
    });

    it("should allow creating an event without options", () => {
      const impact = logEventImpact("MEDIA_RESPONSE", "media", {}, "test_source");
      expect(impact.events).toHaveLength(1);
      const eventDef = impact.events![0];
      expect(eventDef.heyaId).toBeUndefined();
      expect(eventDef.rikishiId).toBeUndefined();
    });
  });

  describe("updateRikishiImpact", () => {
    it("should create an impact to update a rikishi with the given properties", () => {
      const id = "test-rikishi-1";
      const update = { stats: { power: 85, technique: 90 } };
      const source = "test_source";

      const impact = updateRikishiImpact(id, update, source);

      expect(impact.entities?.rikishiUpdates?.has(id)).toBe(true);
      expect(impact.entities?.rikishiUpdates?.get(id)).toEqual(update);
      expect(impact.metadata?.source).toBe(source);
      expect(typeof impact.metadata?.timestamp).toBe("number");
    });

    it("should handle empty updates", () => {
      const id = "test-rikishi-2";
      const update = {};
      const source = "empty_update_test";

      const impact = updateRikishiImpact(id, update, source);

      expect(impact.entities?.rikishiUpdates?.has(id)).toBe(true);
      expect(impact.entities?.rikishiUpdates?.get(id)).toEqual({});
      expect(impact.metadata?.source).toBe(source);
    });
  });

  describe("retireRikishiImpact", () => {
    it("should create a retirement impact", () => {
      const id = "test-rikishi-1";
      const year = 2026;
      const reason = "Retirement";
      const source = "test_source";

      const impact = retireRikishiImpact(id, year, reason, source);

      expect(impact.collections?.rikishiToHistorical).toContain(id);
      expect(impact.collections?.activeRikishiIdsToRemove).toContain(id);
      expect(impact.entities?.rikishiUpdates?.get(id)).toEqual({
        isRetired: true,
        retirementYear: year,
        retirementReason: reason,
      });
      expect(impact.metadata?.source).toBe(source);
    });
  });
});
