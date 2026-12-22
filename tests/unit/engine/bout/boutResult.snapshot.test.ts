import { describe, it, expect } from "vitest";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { createRikishiFixture as mockRikishi, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";

describe("BoutResult snapshot", () => {
  it("BoutResult shape snapshot", () => {
    const bout = { id: "test-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = mockRikishi("r1");
    const west = mockRikishi("r2");
    const basho = makeMockBasho();
    const { result } = resolveBoutPhysics(bout, east, west, basho);
    expect(result).toMatchSnapshot();
  });
});
