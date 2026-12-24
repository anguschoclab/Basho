/**
 * useBoutReplay3D.ts
 * ==================
 * 3D bout replay hook — a thin wrapper over `useReplayClock` that supplies
 * a detached 2D canvas (the tick's context check requires one) and a no-op
 * drawFrame; the three.js renderer reads `refs` directly each frame.
 */

import { useMemo } from "react";
import type { RefObject } from "react";
import type { BoutResult } from "@/engine/types/basho";
import type { UIRikishi } from "@/presenters/rikishi/types";
import type { ReplayPhase } from "@/components/basho/boutReplay/boutCanvas";
import type { PbpLine } from "@/presenters/types";
import type { ReplayRefs } from "@/components/basho/boutReplay/replayRuntime";
import {
  useReplayClock,
  type BoutReplayProgress,
  type ReplaySpeed,
} from "@/components/basho/boutReplay/useReplayClock";

export interface UseBoutReplay3DReturn {
  refs: ReplayRefs;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  speed: ReplaySpeed;
  setSpeed: (s: ReplaySpeed) => void;
  uiPhase: ReplayPhase;
  narIndex: number;
  pbpLines: PbpLine[];
  progress: BoutReplayProgress;
  seekTo: (globalProgress: number) => void;
  reset: () => void;
}

/** Module-stable draw factory — the 3D renderer reads refs every frame. */
const makeNoopDrawFrame = () => () => {};

/**
 * 3D bout-replay hook — thin wrapper over `useReplayClock`; the draw callback is a no-op because the Three.js scene consumes the replay refs each frame. Uses a detached canvas solely to satisfy tick-context validation.
 */
export function useBoutReplay3D(
  result: BoutResult,
  eastRikishi: UIRikishi,
  westRikishi: UIRikishi,
  autoPlay: boolean,
  onComplete?: () => void,
  onProgressUpdate?: (progress: BoutReplayProgress) => void
): UseBoutReplay3DReturn {
  // Detached 2D canvas — replayTick requires a getContext("2d") call to succeed.
  // The canvas is created once and never reassigned; consumers only read
  // .current, so a memoized ref-shaped object replaces the render-time
  // lazy-ref write the react compiler rejects.
  const canvasRef = useMemo<RefObject<HTMLCanvasElement | null>>(() => {
    if (typeof document === "undefined") return { current: null };
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 500;
    return { current: canvas };
  }, []);

  const clock = useReplayClock({
    result,
    eastRikishi,
    westRikishi,
    autoPlay,
    onComplete,
    onProgressUpdate,
    canvasRef,
    makeDrawFrame: makeNoopDrawFrame,
  });

  return {
    refs: clock.refs,
    isPlaying: clock.isPlaying,
    setIsPlaying: clock.setIsPlaying,
    speed: clock.speed,
    setSpeed: clock.setSpeed,
    uiPhase: clock.uiPhase,
    narIndex: clock.narIndex,
    pbpLines: clock.pbpLines,
    progress: clock.progress,
    seekTo: clock.seekTo,
    reset: clock.reset,
  };
}
