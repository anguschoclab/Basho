import { describe, it, expect } from "vitest";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";

describe("BoutResult snapshot", () => {
  it("BoutResult shape snapshot", () => {
    const bout = { id: "test-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    const basho = createBashoFixture();
    const { result } = resolveBoutPhysics(bout, east, west, basho);
    expect(result).toMatchSnapshot();
  });
});
