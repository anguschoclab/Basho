import { describe, it, expect } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";

/**
 * W6.5 genesis initialization pins — every stable is founded with a training
 * culture. Founding culture derives from the founder-oyakata's archetype
 * with seeded deviation texture, so the league is neither cultureless nor a
 * pure archetype lookup table. Deterministic per seed.
 */
describe("genesis training-culture initialization", () => {
  it("every genesis heya carries a training philosophy — no cultureless stables", () => {
    const world = generateInitialWorld("d23-verify-seed-alpha");
    expect(world.heyas.size).toBeGreaterThan(0);
    for (const heya of world.heyas.values()) {
      expect(
        heya.trainingPhilosophy,
        `heya ${heya.name} missing training philosophy`
      ).toBeDefined();
      expect(["grueling", "moderate", "scientific"]).toContain(
        heya.trainingPhilosophy?.intensityBias
      );
    }
  });

  it("founding culture correlates with founder archetype — tyrants and traditionalists found harsh houses", () => {
    const world = generateInitialWorld("d23-verify-seed-alpha");
    let harshFounderHarshHouse = 0;
    let harshFounderTotal = 0;
    for (const heya of world.heyas.values()) {
      const oyakata = world.oyakata.get(heya.oyakataId);
      if (!oyakata) continue;
      if (oyakata.archetype === "tyrant" || oyakata.archetype === "traditionalist") {
        harshFounderTotal++;
        if (heya.trainingPhilosophy?.intensityBias === "grueling") harshFounderHarshHouse++;
      }
    }
    expect(harshFounderTotal).toBeGreaterThan(0);
    // majority correlation — variance means not 100%, but the archetype
    // default must dominate the texture
    expect(harshFounderHarshHouse / harshFounderTotal).toBeGreaterThan(0.5);
  });

  it("the league shows culture variance — not a pure archetype lookup table", () => {
    const world = generateInitialWorld("d23-verify-seed-alpha");
    const biases = new Set<string>();
    for (const heya of world.heyas.values()) {
      if (heya.trainingPhilosophy) biases.add(heya.trainingPhilosophy.intensityBias);
    }
    expect(biases.size).toBeGreaterThan(1);
  });

  it("deterministic per seed — identical worlds produce identical cultures", () => {
    const a = generateInitialWorld("d23-verify-seed-alpha");
    const b = generateInitialWorld("d23-verify-seed-alpha");
    for (const [id, heya] of a.heyas) {
      expect(b.heyas.get(id)?.trainingPhilosophy?.intensityBias).toBe(
        heya.trainingPhilosophy?.intensityBias
      );
    }
  });
});
