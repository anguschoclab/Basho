import { describe, it, expect } from "vitest";
import { provideEncouragement, canEncourage } from "@/engine/health/InjuredEncouragement";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

describe("Injured Encouragement System (B6)", () => {
  it("canEncourage returns true when from is injured and to is active, same heya", () => {
    const from = createRikishiFixture("enc-1", { injured: true, heyaId: "heya-1", isRetired: false });
    const to = createRikishiFixture("enc-2", { injured: false, heyaId: "heya-1", isRetired: false });
    expect(canEncourage(from, to)).toBe(true);
  });

  it("canEncourage returns false when from is not injured", () => {
    const from = createRikishiFixture("enc-3", { injured: false, heyaId: "heya-1" });
    const to = createRikishiFixture("enc-4", { injured: false, heyaId: "heya-1" });
    expect(canEncourage(from, to)).toBe(false);
  });

  it("canEncourage returns false when from is retired", () => {
    const from = createRikishiFixture("enc-5", { injured: true, isRetired: true, heyaId: "heya-1" });
    const to = createRikishiFixture("enc-6", { injured: false, heyaId: "heya-1" });
    expect(canEncourage(from, to)).toBe(false);
  });

  it("canEncourage returns false when in different heya", () => {
    const from = createRikishiFixture("enc-7", { injured: true, heyaId: "heya-1" });
    const to = createRikishiFixture("enc-8", { injured: false, heyaId: "heya-2" });
    expect(canEncourage(from, to)).toBe(false);
  });

  it("canEncourage returns false when to is injured", () => {
    const from = createRikishiFixture("enc-9", { injured: true, heyaId: "heya-1" });
    const to = createRikishiFixture("enc-10", { injured: true, heyaId: "heya-1" });
    expect(canEncourage(from, to)).toBe(false);
  });

  it("provideEncouragement gives +3 motivation to recipient", () => {
    const from = createRikishiFixture("enc-11", {
      injured: true,
      heyaId: "heya-1",
      shikona: "InjuredMan",
      motivation: 50,
    });
    const to = createRikishiFixture("enc-12", {
      injured: false,
      heyaId: "heya-1",
      shikona: "ActiveMan",
      motivation: 50,
    });
    const world = createWorldFixture({ year: 2025 });

    const impact = provideEncouragement(world, from, to, "2025-hatsu");
    const updates = assertDefined(
      impact.entities?.rikishiUpdates?.get("enc-12"),
      "encouragement recipient update"
    );
    expect(updates.motivation).toBe(53); // +3
  });

  it("provideEncouragement creates encouragementLog entry", () => {
    const from = createRikishiFixture("enc-13", {
      injured: true,
      heyaId: "heya-1",
      shikona: "InjuredMan",
    });
    const to = createRikishiFixture("enc-14", {
      injured: false,
      heyaId: "heya-1",
      shikona: "ActiveMan",
    });
    const world = createWorldFixture({ year: 2025 });

    const impact = provideEncouragement(world, from, to, "2025-natsu");
    const economyUpdates = assertDefined(impact.economyUpdates, "encouragement economy update");
    const encouragementLog = assertDefined(
      economyUpdates.encouragementLog,
      "encouragement log update"
    );
    expect(encouragementLog).toHaveLength(1);
    expect(encouragementLog[0].from).toBe("enc-13");
    expect(encouragementLog[0].to).toBe("enc-14");
    expect(encouragementLog[0].basho).toBe("2025-natsu");
  });

  it("provideEncouragement appends to existing encouragementLog", () => {
    const from = createRikishiFixture("enc-15", {
      injured: true,
      heyaId: "heya-1",
      shikona: "InjuredMan",
    });
    const to = createRikishiFixture("enc-16", {
      injured: false,
      heyaId: "heya-1",
      shikona: "ActiveMan",
    });
    const world = createWorldFixture({ year: 2025 });
    world.economy.encouragementLog = [{ from: "other", to: "other2", basho: "2024-hatsu" }];

    const impact = provideEncouragement(world, from, to, "2025-haru");
    const encouragementLog = assertDefined(
      impact.economyUpdates?.encouragementLog,
      "appended encouragement log"
    );
    expect(encouragementLog).toHaveLength(2);
  });

  it("provideEncouragement logs a narrative event", () => {
    const from = createRikishiFixture("enc-17", {
      injured: true,
      heyaId: "heya-1",
      shikona: "InjuredMan",
    });
    const to = createRikishiFixture("enc-18", {
      injured: false,
      heyaId: "heya-1",
      shikona: "ActiveMan",
    });
    const world = createWorldFixture({ year: 2025 });

    const impact = provideEncouragement(world, from, to, "2025-akyu");
    const events = impact.events ?? [];
    const encEvent = events.find((e) => e.data?.eventId === "injured_encouragement");
    expect(typeof encEvent).toBe("object");
  });
});
