/**
 * useMainMenuState.ts
 *
 * MainMenu state — world-seed sync, stable selection data, and
 * reroll/seed handlers.
 */

import { useState, useMemo, useEffect, useRef } from "react";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { makeDeterministicSeed } from "@/presenters/interactive";
import {
  selectStablesByStature,
  selectRecommendedStables,
} from "@/presenters/projections/stableSelectionProjections";
import { getSekitoriInHeya } from "@/presenters/reads";
import { getAllHeyas } from "@/presenters/reads";
import type { Heya } from "@/engine/types/heya";
import type { StableSelectionMode } from "@/engine/types/narrative";

export function useMainMenuState() {
  const game = useGame();
  const { createWorld, state, quickSave } = game;

  // Lazy one-time initialization: the input starts with the seed the mount
  // effect below will auto-create with, so it reflects the in-flight seed
  // immediately rather than flashing empty. If a world already exists, the
  // render adjustment below overwrites this before first paint.
  const [seed, setSeed] = useState(() => makeDeterministicSeed("world"));
  const [showSeedInput, setShowSeedInput] = useState(false);
  const [selectionMode, setSelectionMode] = useState<StableSelectionMode>("recommended");
  const [selectedHeyaId, setSelectedHeyaId] = useState<string | null>(null);
  const [previewHeya, setPreviewHeya] = useState<Heya | null>(null);

  // Latest-seed ref for the mount auto-create effect: written in an effect
  // (never during render), declared before the consuming effect so same-commit
  // ordering guarantees freshness. Reading through the ref keeps seed out of
  // the create-effect's deps — re-running on every keystroke would re-create
  // the world.
  const seedRef = useRef(seed);
  useEffect(() => {
    seedRef.current = seed;
  });

  const workerWorld = useGameStore((s) => s.workerWorld);

  // Seed-input sync — adjust-during-render per the React docs pattern: when
  // the world's seed changes (world loaded/created/rerolled), adopt it into
  // the input unless it already matches. Fires only on world-seed change, so
  // user edits to the input are never clobbered. Converges in one extra render.
  const worldSeedNow = state?.world?.seed;
  const [prevWorldSeed, setPrevWorldSeed] = useState<string | undefined>(undefined);
  if (worldSeedNow !== prevWorldSeed) {
    setPrevWorldSeed(worldSeedNow);
    if (worldSeedNow && seed !== worldSeedNow) setSeed(worldSeedNow);
  }

  // Mount-time world auto-create — an external-system mutation, legitimately
  // an effect. The seed input picks the seed up via the render adjustment
  // above once the world materializes.
  //
  // workerWorld is set synchronously on WORLD_UPDATED, ahead of the
  // startTransition that lands it in state.world — if it exists, a world
  // is already in transit and auto-creating would post a competing
  // START_WORLD whose result can clobber the real one.
  useEffect(() => {
    if (!state?.world && !workerWorld && typeof createWorld === "function") {
      // The mount seed is the lazy initial state above, so the world is
      // created with exactly the seed the input already shows.
      createWorld(seedRef.current);
    }
  }, [state?.world, workerWorld, createWorld]);

  // Hoisted so the memo deps are plain value references — optional-chain
  // deps (`state?.world`) don't match the compiler's inferred dependency
  // (`state`) and force it to bail out of preserving the memoization.
  const world = state?.world ?? null;

  const stables = useMemo(() => {
    if (!world) return [];
    return getAllHeyas(world);
  }, [world]);

  const sekitoriCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!world) return map;
    for (const h of getAllHeyas(world)) {
      map.set(h.id, getSekitoriInHeya(world, h.id));
    }
    return map;
  }, [world]);

  const recommendedStables = useMemo(() => {
    if (!world) return [];
    return selectRecommendedStables(world);
  }, [world]);

  const stablesByStature = useMemo(() => {
    if (!world) {
      return {
        legendary: [],
        powerful: [],
        established: [],
        rebuilding: [],
        fragile: [],
        new: [],
      };
    }
    return selectStablesByStature(world);
  }, [world]);

  const handleRerollWorld = () => {
    const newSeed = makeDeterministicSeed("world");
    setSeed(newSeed);
    setSelectedHeyaId(null);
    createWorld(newSeed);
  };

  const handleSetSeed = () => {
    if (!seed.trim()) return;
    createWorld(seed.trim());
    setShowSeedInput(false);
  };

  // Autosave when playerHeyaId is set (world is fully initialized)
  useEffect(() => {
    const gameState = game as { state?: { playerHeyaId?: string } };
    if (gameState.state?.playerHeyaId && quickSave) {
      quickSave();
    }
  }, [game, quickSave]);

  return {
    world,
    seed,
    setSeed,
    showSeedInput,
    setShowSeedInput,
    selectionMode,
    setSelectionMode,
    selectedHeyaId,
    setSelectedHeyaId,
    previewHeya,
    setPreviewHeya,
    stables,
    sekitoriCounts,
    recommendedStables,
    stablesByStature,
    handleRerollWorld,
    handleSetSeed,
  };
}
