/**
 * useGlobalStrategicDerived.test.tsx
 *
 * V22-19 adjacent — the International Pipeline filter must use the canonical
 * origin→exhibition-region mapping (resolveForeignRegionalPresence), the same
 * gate listVisibleCandidates applies. Filtering with raw presence keys means
 * candidates whose originRegion is a country (Ukraine, Brazil, Kazakhstan…)
 * never appear, because regionalPresence is keyed by ExhibitionRegion.
 */
import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useGlobalStrategicDerived } from "@/hooks/useGlobalStrategicDerived";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld, createCandidate } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

const PLAYER_HEYA = "h1";

function worldWithCandidates(
  candidates: Array<{ id: string; originRegion: string; nationality: string }>,
  regionalPresence: Record<string, number>
): WorldState {
  const heya = mockHeya(PLAYER_HEYA, { regionalPresence });
  const pool = MockFactory.createTalentPool({
    candidates: Object.fromEntries(
      candidates.map((c) => [
        c.id,
        createCandidate(c.id, {
          poolType: "foreign",
          originRegion: c.originRegion,
          nationality: c.nationality,
        }),
      ])
    ),
  });
  pool.pools.foreign.candidatesVisible = candidates.map((c) => c.id);
  return makeMockWorld({
    playerHeyaId: PLAYER_HEYA,
    heyas: new Map([[PLAYER_HEYA, heya]]),
    recruitment: { talentPool: pool },
  });
}

describe("useGlobalStrategicDerived — foreign pipeline region mapping", () => {
  it("surfaces a Ukrainian candidate when Europe presence meets the threshold", () => {
    const world = worldWithCandidates(
      [{ id: "c_ukr", originRegion: "Ukraine", nationality: "Ukraine" }],
      { Europe: 50 }
    );
    const { result } = renderHook(() => useGlobalStrategicDerived(world, PLAYER_HEYA));
    expect(result.current.foreignCandidates.map((c) => c.candidateId)).toContain("c_ukr");
  });

  it("surfaces a Mongolian candidate when Mongolia presence meets the threshold", () => {
    const world = worldWithCandidates(
      [{ id: "c_mng", originRegion: "Mongolia", nationality: "Mongolia" }],
      { Mongolia: 50 }
    );
    const { result } = renderHook(() => useGlobalStrategicDerived(world, PLAYER_HEYA));
    expect(result.current.foreignCandidates.map((c) => c.candidateId)).toContain("c_mng");
  });

  it("hides candidates when the mapped region presence is below threshold", () => {
    const world = worldWithCandidates(
      [{ id: "c_ukr", originRegion: "Ukraine", nationality: "Ukraine" }],
      { Europe: 20 }
    );
    const { result } = renderHook(() => useGlobalStrategicDerived(world, PLAYER_HEYA));
    expect(result.current.foreignCandidates.map((c) => c.candidateId)).not.toContain("c_ukr");
  });
});
