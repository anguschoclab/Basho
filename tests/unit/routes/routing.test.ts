import { describe, it, expect } from "vitest";
import { router } from "@/app/routes";

describe("Route configuration — /stable/roster", () => {
  it("registers the stable-section routes in the route tree", () => {
    expect(Object.keys(router.routesById)).toEqual(
      expect.arrayContaining([
        "/stable",
        "/stable/$id",
        "/stable/roster",
        "/stable/training",
        "/stable/medical",
        "/stable/staff",
      ])
    );
  });

  it("the roster route is a child of the /stable base, not the /stable/$id detail route", () => {
    const roster = router.routesById["/stable/roster"];
    // fullPath resolution: a child of /stable resolves exactly to /stable/roster —
    // if it were accidentally parented under /stable/$id the path would be /stable/$id/roster.
    expect(roster?.fullPath).toBe("/stable/roster");
    expect(router.routesById["/stable/$id/roster"]).toBeUndefined();
  });
});
