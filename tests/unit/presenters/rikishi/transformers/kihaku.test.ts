import { describe, it, expect } from "vitest";
import { toKihakuDTO } from "@/presenters/rikishi/transformers/kihaku";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

describe("toKihakuDTO", () => {
  it("exposes kihakuIsenScore from rikishi", () => {
    const r = createRikishiFixture("k1", { stats: { power: 50 } }) as Rikishi;
    r.kihakuIsenScore = 78;
    const dto = toKihakuDTO(r);
    expect(dto.kihakuIsenScore).toBe(78);
  });

  it("defaults to 50 when kihakuIsenScore is absent", () => {
    const r = createRikishiFixture("k2", { stats: { power: 50 } }) as Rikishi;
    const dto = toKihakuDTO(r);
    expect(dto.kihakuIsenScore).toBe(50);
  });

  it("provides a human-readable label for the score tier", () => {
    const r = createRikishiFixture("k5", { stats: { power: 50 } }) as Rikishi;
    r.kihakuIsenScore = 90;
    const dto = toKihakuDTO(r);
    expect(dto.label.length).toBeGreaterThan(0);
  });

  it("returns 'Blazing Spirit' for scores >= 80", () => {
    const r = createRikishiFixture("k6", { stats: { power: 50 } }) as Rikishi;
    r.kihakuIsenScore = 85;
    expect(toKihakuDTO(r).label).toBe("Blazing Spirit");
  });

  it("returns 'Steady Resolve' for scores in 50-64 range", () => {
    const r = createRikishiFixture("k7", { stats: { power: 50 } }) as Rikishi;
    r.kihakuIsenScore = 55;
    expect(toKihakuDTO(r).label).toBe("Steady Resolve");
  });

  it("returns 'Broken Spirit' for scores < 35", () => {
    const r = createRikishiFixture("k8", { stats: { power: 50 } }) as Rikishi;
    r.kihakuIsenScore = 20;
    expect(toKihakuDTO(r).label).toBe("Broken Spirit");
  });
});
