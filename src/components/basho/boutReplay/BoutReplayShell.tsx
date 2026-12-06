/**
 * BoutReplayShell.tsx — shared replay-viewer chrome (messiness-audit dedup).
 * The 2D canvas viewer and the 3D three.js viewer render identical chrome
 * around their render surface: header, overlayed surface wrapper, narration
 * feed, and transport controls. The surface itself (canvas / WebGL mount)
 * is passed as children.
 */

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { BoutResult } from "@/engine/types/basho";
import type { UIRikishi } from "@/presenters/rikishi/types";
import type { PbpLine } from "@/presenters/types";
import type { ReplayPhase } from "@/components/basho/boutReplay/boutCanvas";
import type { ReplaySpeed } from "@/components/basho/boutReplay/useReplayClock";
import { BoutControls } from "@/components/basho/boutReplay/BoutControls";
import { NarrationFeed } from "@/components/basho/boutReplay/NarrationFeed";
import { ReplayHeader, ReplayOverlays } from "@/components/basho/boutReplay/ReplayChrome";

export interface BoutReplayShellProps {
  result: BoutResult;
  eastRikishi: UIRikishi;
  westRikishi: UIRikishi;
  className?: string;
  uiPhase: ReplayPhase;
  pbpLines: PbpLine[];
  narIndex: number;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  speed: ReplaySpeed;
  setSpeed: (speed: ReplaySpeed) => void;
  globalProgress: number;
  seekTo: (progress: number) => void;
  reset: () => void;
  /** Extra overlay content (e.g. the 2D/3D view toggle). */
  overlayExtra?: ReactNode;
  /** The render surface — 2D canvas element or 3D mount div. */
  children: ReactNode;
}

export function BoutReplayShell({
  result,
  eastRikishi,
  westRikishi,
  className,
  uiPhase,
  pbpLines,
  narIndex,
  isPlaying,
  setIsPlaying,
  speed,
  setSpeed,
  globalProgress,
  seekTo,
  reset,
  overlayExtra,
  children,
}: BoutReplayShellProps) {
  return (
    <div
      className={cn(
        "rounded-lg overflow-hidden border border-border bg-card flex flex-col",
        className
      )}
    >
      {/* Header: fighters */}
      <ReplayHeader eastRikishi={eastRikishi} westRikishi={westRikishi} />

      {/* Render surface with overlays */}
      <div className="relative bg-scrim">
        {children}
        <ReplayOverlays uiPhase={uiPhase} result={result} extra={overlayExtra} />
      </div>

      {/* Broadcast narration feed */}
      <div className="bg-scrim/95 border-t border-border">
        <NarrationFeed lines={pbpLines} activeIndex={narIndex} />
      </div>

      <BoutControls
        isPlaying={isPlaying}
        speed={speed}
        progress={globalProgress}
        onPlayPause={() => setIsPlaying((p) => !p)}
        onRestart={reset}
        onSpeedChange={setSpeed}
        onSeek={seekTo}
      />
    </div>
  );
}
