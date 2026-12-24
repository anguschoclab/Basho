import type { MatchRowData } from "@/components/basho/boutCardTypes";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";

/**
 * Canonical MatchRowData fixture — the bout-card row shape, complete and
 * honest. Replaces per-file sparse literals closed out with
 * `as unknown as MatchRowData` double-casts (the type-erasure tail tracked
 * in docs/audit/test-type-erasure-floor.md). Built on makeUIRikishi so
 * east/west carry the full presenter DTO shape; eastRikishiId/westRikishiId
 * auto-sync to the rikishi ids unless explicitly overridden. Object.assign
 * (not spread) applies overrides so the result keeps the full required
 * shape without a terminal cast.
 */
export function makeMatchRowData(overrides: Partial<MatchRowData> = {}): MatchRowData {
  const east =
    overrides.east ?? makeUIRikishi({ id: "east-1", shikona: "Eastuma", side: "east" });
  const west =
    overrides.west ?? makeUIRikishi({ id: "west-1", shikona: "Westama", side: "west" });
  const base: MatchRowData = {
    boutId: "bout-1",
    eastRikishiId: overrides.eastRikishiId ?? east.id,
    westRikishiId: overrides.westRikishiId ?? west.id,
    east,
    west,
    h2h: { wins: 3, losses: 2 },
    rivalry: null,
    heatBand: null,
    isPlayerBout: true,
    h2hCommentary: "",
  };
  return Object.assign(base, overrides);
}
