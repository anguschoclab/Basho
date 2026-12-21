import { describe, expect, it } from "vitest";
import { recentCulturalReadingForRikishi } from "@/engine/uranai/narrativeReadings";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";

describe("recentCulturalReadingForRikishi", () => {
  it("returns only the latest in-window reading for the rikishi person and heya", () => {
    const rikishi = mockRikishi("r1", { personId: "p1", heyaId: "h1" });
    const world = MockFactory.createWorld();
    world.calendar = { year: 2026, month: 1, currentDay: 10, currentWeek: 2 };
    world.narrative.culture = {
      version: 1,
      heyas: {
        h1: {
          readings: {
            old: {
              actionKey: "old",
              personId: "p1",
              date: { year: 2026, month: 1, day: 1 },
              kind: "ritual",
              ritual: "omikuji",
              sentiment: "auspicious",
              headline: "old",
              detail: "old",
            },
            latest: {
              actionKey: "latest",
              personId: "p1",
              date: { year: 2026, month: 1, day: 8 },
              kind: "ritual",
              ritual: "omikuji",
              sentiment: "auspicious",
              headline: "Omikuji: kichi",
              detail: "Blessing",
            },
            otherPerson: {
              actionKey: "other",
              personId: "p2",
              date: { year: 2026, month: 1, day: 10 },
              kind: "ritual",
              ritual: "omikuji",
              sentiment: "auspicious",
              headline: "wrong",
              detail: "wrong",
            },
          },
        },
        h2: {
          readings: {
            foreign: {
              actionKey: "foreign",
              personId: "p1",
              date: { year: 2026, month: 1, day: 10 },
              kind: "ritual",
              ritual: "omikuji",
              sentiment: "auspicious",
              headline: "foreign",
              detail: "foreign",
            },
          },
        },
      },
    };
    expect(recentCulturalReadingForRikishi(world, rikishi)?.actionKey).toBe("latest");
    expect(recentCulturalReadingForRikishi(world, rikishi, 1)).toBeUndefined();
  });
});
