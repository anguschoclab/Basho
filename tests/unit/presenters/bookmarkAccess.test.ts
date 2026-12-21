import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { getAllBookmarks, getBookmarksByType } from "@/presenters/reads";
import type { WorldState } from "@/engine/types/world";
import type { BookmarkEntry } from "@/engine/types/world";

function worldWithBookmarks(bookmarks: BookmarkEntry[]): WorldState {
  return makeMockWorld({ recruitment: { playerKnowledge: { scouting: {}, bookmarks } } });
}

describe("worldAccess bookmark accessors", () => {
  it("getAllBookmarks returns every bookmark entry", () => {
    const world = worldWithBookmarks([
      { entityType: "rikishi", entityId: "r1", createdAt: 1 },
      { entityType: "heya", entityId: "h1", createdAt: 1 },
      { entityType: "rikishi", entityId: "r2", createdAt: 1 },
    ]);
    expect(getAllBookmarks(world)).toHaveLength(3);
  });

  it("getBookmarksByType filters to a single entityType", () => {
    const world = worldWithBookmarks([
      { entityType: "rikishi", entityId: "r1", createdAt: 1 },
      { entityType: "heya", entityId: "h1", createdAt: 1 },
      { entityType: "rikishi", entityId: "r2", createdAt: 1 },
    ]);
    const rikishi = getBookmarksByType(world, "rikishi");
    expect(rikishi.map((b) => b.entityId)).toEqual(["r1", "r2"]);
  });

  it("returns empty arrays when playerKnowledge is absent", () => {
    const world = { recruitment: {} } as WorldState;
    expect(getAllBookmarks(world)).toEqual([]);
    expect(getBookmarksByType(world, "rikishi")).toEqual([]);
  });
});
