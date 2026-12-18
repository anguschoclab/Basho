import { describe, it, expect } from "vitest";
import { processHeyaEconomics } from "@/engine/tick/phases/monthly/economics/salaries";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { HeyaUpdates } from "@/engine/tick/phases/monthly/types";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Rank } from "@/engine/types/banzuke";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import {
  SEKITORI_OVERHEAD_MONTHLY,
  NON_SEKITORI_OVERHEAD_MONTHLY,
} from "@/constants/engine/economic";

describe("processHeyaEconomics", () => {
  it("credits sekitori JSA salaries and deducts heya overhead for sekitori and non-sekitori", () => {
    const world = MockFactory.createWorld();
    world.heyas = new Map();
    const builder = createImpactBuilder("test");

    const heyaUpdates: HeyaUpdates = { funds: 1000000 };
    const heya = MockFactory.createHeya("heya1", {
      funds: 1000000,
      rikishiIds: ["sekitori1", "nonsekitori1", "unknownRank"],
    });

    const rikishiMap = new Map<string, Rikishi>();

    // Sekitori: Yokozuna
    const yokoSalary = RANK_HIERARCHY["yokozuna"]?.salary ?? 0;
    const yokoOverhead = SEKITORI_OVERHEAD_MONTHLY["yokozuna"] ?? 0;
    rikishiMap.set(
      "sekitori1",
      MockFactory.createRikishi("sekitori1", {
        rank: "yokozuna",
        economics: { cash: 100, totalEarnings: 100 },
      })
    );

    // Non-sekitori: Makushita
    rikishiMap.set("nonsekitori1", MockFactory.createRikishi("nonsekitori1", { rank: "makushita" }));

    // Deliberate malformed input: a codec-rejected rank string must not
    // become a free rider — exercises the fallback-overhead path.
    const unknownRankRikishi = MockFactory.createRikishi("unknownRank", { rank: "makushita" });
    unknownRankRikishi.rank = malformedInput<Rank>(
      "invalidRank",
      "codec-rejected rank string charges fallback overhead"
    );
    rikishiMap.set("unknownRank", unknownRankRikishi);

    const breakdown = { jsaSalaries: 0, heyaOverhead: 0 };

    const result = processHeyaEconomics(
      world,
      heya,
      rikishiMap,
      heyaUpdates,
      builder,
      breakdown
    );

    const expectedOverhead = yokoOverhead + NON_SEKITORI_OVERHEAD_MONTHLY * 2;
    const expectedSalaries = yokoSalary;

    expect(result).toBe(expectedSalaries + expectedOverhead);
    expect(breakdown.jsaSalaries).toBe(expectedSalaries);
    expect(breakdown.heyaOverhead).toBe(expectedOverhead);
    expect(heyaUpdates.funds).toBe(1_000_000); // unchanged — overhead charged weekly via FinanceCalculator /* overhead charged weekly via FinanceCalculator; funds untouched here */

    const impact = builder.build();
    const sekitoriUpdate = impact.entities?.rikishiUpdates?.get("sekitori1");

    expect(sekitoriUpdate?.economics?.cash).toBe(100 + yokoSalary);
    expect(sekitoriUpdate?.economics?.totalEarnings).toBe(100 + yokoSalary);
  });

  it("falls back to world query when rikishi is missing in map", () => {
    const world = MockFactory.createWorld();
    const builder = createImpactBuilder("test");
    const heyaUpdates: HeyaUpdates = { funds: 1000000 };
    const heya = MockFactory.createHeya("heya2", { funds: 1000000, rikishiIds: ["worldRikishi1"] });

    const makuuchiSalary = RANK_HIERARCHY["maegashira"]?.salary ?? 0;
    const makuuchiOverhead = SEKITORI_OVERHEAD_MONTHLY["maegashira"] ?? 0;

    world.rikishi.set(
      "worldRikishi1",
      MockFactory.createRikishi("worldRikishi1", {
        rank: "maegashira",
        economics: { cash: 0, totalEarnings: 0 },
      })
    );

    const rikishiMap = new Map<string, Rikishi>(); // Empty map
    const breakdown = { jsaSalaries: 0, heyaOverhead: 0 };

    const result = processHeyaEconomics(
      world,
      heya,
      rikishiMap,
      heyaUpdates,
      builder,
      breakdown
    );

    expect(result).toBe(makuuchiSalary + makuuchiOverhead);
    expect(heyaUpdates.funds ?? 1000000).toBe(1000000); // no monthly deduction — charged weekly via FinanceCalculator /* overhead charged weekly via FinanceCalculator; funds untouched here */
  });

  it("skips non-existent rikishi", () => {
    const world = MockFactory.createWorld();
    const builder = createImpactBuilder("test");
    const heyaUpdates: HeyaUpdates = { funds: 1000000 };
    // "ghostRikishi" is neither in map nor world
    const heya = MockFactory.createHeya("heya2", { funds: 1000000, rikishiIds: ["ghostRikishi"] });

    const rikishiMap = new Map<string, Rikishi>();
    const breakdown = { jsaSalaries: 0, heyaOverhead: 0 };
    const result = processHeyaEconomics(
      world,
      heya,
      rikishiMap,
      heyaUpdates,
      builder,
      breakdown
    );

    expect(result).toBe(0);
    expect(breakdown.jsaSalaries).toBe(0);
    expect(breakdown.heyaOverhead).toBe(0);
  });

  it("uses default values when heyaUpdates.funds is undefined", () => {
    const world = MockFactory.createWorld();
    const builder = createImpactBuilder("test");
    const heyaUpdates: HeyaUpdates = {}; // No funds set yet
    const heya = MockFactory.createHeya("heya2", { funds: 1000000, rikishiIds: ["nonsekitori"] });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("nonsekitori", MockFactory.createRikishi("nonsekitori", { rank: "makushita" }));

    processHeyaEconomics(world, heya, rikishiMap, heyaUpdates, builder);

    expect(heyaUpdates.funds ?? 1000000).toBe(1000000); // no monthly deduction — charged weekly via FinanceCalculator /* overhead charged weekly via FinanceCalculator; funds untouched here */
  });

  it("adds default economics object if undefined", () => {
    const world = MockFactory.createWorld();
    world.heyas = new Map();
    const builder = createImpactBuilder("test");
    const heyaUpdates: HeyaUpdates = { funds: 1000000 };
    const heya = MockFactory.createHeya("heya3", { funds: 1000000, rikishiIds: ["sekitoriNoEcon"] });

    const rikishiMap = new Map<string, Rikishi>();
    const yokoSalary = RANK_HIERARCHY["yokozuna"]?.salary ?? 0;

    const noEcon = MockFactory.createRikishi("sekitoriNoEcon", { rank: "yokozuna" });
    // economics is optional on Rikishi — delete it honestly to exercise the
    // defensive default-creation path.
    delete noEcon.economics;
    rikishiMap.set("sekitoriNoEcon", noEcon);

    processHeyaEconomics(world, heya, rikishiMap, heyaUpdates, builder);

    const impact = builder.build();
    const update = impact.entities?.rikishiUpdates?.get("sekitoriNoEcon");

    expect(update?.economics?.cash).toBe(yokoSalary);
    expect(update?.economics?.totalEarnings).toBe(yokoSalary);
    // Other defaults
    expect(update?.economics?.retirementFund).toBe(0);
    expect(update?.economics?.popularity).toBe(50);
  });
});
