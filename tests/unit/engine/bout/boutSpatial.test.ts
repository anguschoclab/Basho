import { describe, it, expect } from "vitest";
import { initPhysicalBody, isBodyFalling } from "@/engine/bout/boutSpatial";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { TAWARA_RADIUS } from "@/engine/types/combat-spatial";

describe("boutSpatial", () => {
  describe("initPhysicalBody", () => {
    it("initializes east body at positive x", () => {
      const rikishi = createRikishiFixture("r1");
      const body = initPhysicalBody(rikishi, "east");
      expect(body.x).toBeGreaterThan(0);
      expect(body.facingAngle).toBeCloseTo(0);
    });

    it("initializes west body at negative x", () => {
      const rikishi = createRikishiFixture("r1");
      const body = initPhysicalBody(rikishi, "west");
      expect(body.x).toBeLessThan(0);
      expect(body.facingAngle).toBeCloseTo(0);
    });
  });

  describe("isBodyFalling", () => {
    it("stable when cogOffset is small", () => {
      const rikishi = createRikishiFixture("r1");
      const body = initPhysicalBody(rikishi, "east");
      body.cogOffset = 0.05;
      expect(isBodyFalling(body)).toBe(false);
    });

    it("falling when cogOffset exceeds footSpread/2", () => {
      const rikishi = createRikishiFixture("r1");
      const body = initPhysicalBody(rikishi, "east");
      body.cogOffset = body.footSpread / 2 + 0.01;
      expect(isBodyFalling(body)).toBe(true);
    });
  });
});
