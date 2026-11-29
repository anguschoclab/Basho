/**
 * Kesho-Mawashi Display Component
 *
 * Renders a visual representation of a rikishi's ceremonial apron.
 */

import type { KeshoMawashi } from "@/engine/types/keshoMawashi";
import { resolvePolishedKesho } from "@/components/kesho/polishedKeshoCatalog";
import { cn } from "@/lib/utils";
import { renderBasePattern } from "@/components/kesho/keshoPatterns";
import { renderSymbol, renderSecondarySymbol } from "@/components/kesho/keshoSymbols";
import { renderBorder } from "@/components/kesho/keshoBorders";
import { renderEmbroideryEffect, renderFringe } from "@/components/kesho/keshoEffects";
import { TierBadge } from "@/components/kesho/keshoComponents";
import { KESHO_COLORS } from "@/constants/ui/drawingPalette";
import {
  KESHO_BORDER_X,
  KESHO_BORDER_Y,
  KESHO_BORDER_WIDTH,
  KESHO_SHIMMER_HEIGHT,
  KESHO_OPACITY_SECONDARY,
  KESHO_OPACITY_LOW,
  KESHO_OPACITY_MEDIUM,
  KESHO_OPACITY_HIGH,
  KESHO_OPACITY_VERY_HIGH,
  KESHO_GRADIENT_START,
  KESHO_GRADIENT_QUARTER,
  KESHO_GRADIENT_MID,
  KESHO_GRADIENT_THREE_QUARTER,
  KESHO_GRADIENT_END,
} from "@/constants/ui/kesho";

interface KeshoMawashiDisplayProps {
  mawashi: KeshoMawashi;
  size?: "sm" | "md" | "lg" | "card";
  className?: string;
  /** Prefer a pre-rendered polished PNG when the design signature is
   *  cataloged (see polishedKeshoCatalog); falls back to the SVG.
   *  Defaults to true — pass polished={false} to force the SVG. */
  polished?: boolean;
}

/**
 * Display a kesho-mawashi as an SVG visualization
 */
export function KeshoMawashiDisplay({
  mawashi,
  size = "md",
  className,
  polished = true,
}: KeshoMawashiDisplayProps) {
  const sizeClasses = {
    sm: "w-16 h-20",
    md: "w-24 h-32",
    lg: "w-32 h-44",
    card: "w-full h-48",
  };

  const polishedUrl = polished ? resolvePolishedKesho(mawashi) : undefined;
  if (polishedUrl) {
    return (
      <img
        src={polishedUrl}
        alt={`Kesho-mawashi: ${mawashi.description || "Ceremonial apron"}`}
        className={cn("rounded drop-shadow-md object-cover", sizeClasses[size], className)}
      />
    );
  }

  return (
    <div className={cn("relative", sizeClasses[size], className)}>
      <svg
        viewBox="0 0 200 280"
        className="w-full h-full drop-shadow-md"
        aria-label={`Kesho-mawashi: ${mawashi.description || "Ceremonial apron"}`}
      >
        {/* Main apron body with embossed border effect */}
        {/* Border */}
        {renderBorder(mawashi.borderStyle, mawashi.accentColor)}

        {/* Embroidery effect overlay */}
        {renderEmbroideryEffect(
          mawashi.embroideryStyle,
          mawashi.accentColor,
          mawashi.goldThreadDensity
        )}

        {/* Base pattern overlay */}
        {renderBasePattern(mawashi.basePattern, mawashi.primaryColor, mawashi.secondaryColor)}

        {/* Main symbol */}
        {renderSymbol(mawashi.mainSymbol, 100, 120, mawashi.accentColor)}

        {/* Secondary symbol */}
        {mawashi.secondarySymbol &&
          renderSecondarySymbol(mawashi.secondarySymbol, mawashi.accentColor)}

        {/* Tertiary symbol */}
        {mawashi.tertiarySymbol &&
          renderSecondarySymbol(mawashi.tertiarySymbol, mawashi.accentColor, true)}

        {/* Heya crest (small corner emblem) */}
        <g transform="translate(30, 30)" opacity="0.8">
          <circle
            r="12"
            fill={mawashi.secondaryColor}
            stroke={mawashi.accentColor}
            strokeWidth="1"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fontSize="12"
            fill={mawashi.primaryColor}
            fontWeight="bold"
          >
            ★
          </text>
        </g>

        {/* Gold thread shimmer effect */}
        {mawashi.goldThreadDensity > 0.3 && (
          <>
            <rect
              x={KESHO_BORDER_X}
              y={KESHO_BORDER_Y}
              width={KESHO_BORDER_WIDTH}
              height={KESHO_SHIMMER_HEIGHT}
              rx="8"
              fill="url(#goldShimmer)"
              opacity={mawashi.goldThreadDensity * KESHO_OPACITY_MEDIUM}
            />
            <rect
              x={KESHO_BORDER_X}
              y={KESHO_BORDER_Y}
              width={KESHO_BORDER_WIDTH}
              height={KESHO_SHIMMER_HEIGHT}
              rx="8"
              fill="url(#goldShimmer2)"
              opacity={mawashi.goldThreadDensity * KESHO_OPACITY_SECONDARY}
            />
          </>
        )}

        {/* Fringe at bottom with sway animation */}
        {renderFringe(mawashi.goldThreadDensity, mawashi.accentColor)}

        {/* Definitions */}
        <defs>
          <linearGradient id="goldShimmer" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset={`${KESHO_GRADIENT_START}%`}
              stopColor={KESHO_COLORS.gold}
              stopOpacity={KESHO_OPACITY_LOW}
            />
            <stop
              offset={`${KESHO_GRADIENT_QUARTER}%`}
              stopColor={KESHO_COLORS.goldMid}
              stopOpacity={KESHO_OPACITY_MEDIUM}
            />
            <stop
              offset={`${KESHO_GRADIENT_MID}%`}
              stopColor={KESHO_COLORS.gold}
              stopOpacity={KESHO_OPACITY_VERY_HIGH}
            />
            <stop
              offset={`${KESHO_GRADIENT_THREE_QUARTER}%`}
              stopColor={KESHO_COLORS.goldMid}
              stopOpacity={KESHO_OPACITY_MEDIUM}
            />
            <stop
              offset={`${KESHO_GRADIENT_END}%`}
              stopColor={KESHO_COLORS.gold}
              stopOpacity={KESHO_OPACITY_LOW}
            />
          </linearGradient>
          <linearGradient id="goldShimmer2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop
              offset={`${KESHO_GRADIENT_START}%`}
              stopColor={KESHO_COLORS.gold}
              stopOpacity="0"
            />
            <stop
              offset={`${KESHO_GRADIENT_MID}%`}
              stopColor={KESHO_COLORS.gold}
              stopOpacity={KESHO_OPACITY_HIGH}
            />
            <stop offset={`${KESHO_GRADIENT_END}%`} stopColor={KESHO_COLORS.gold} stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Tier badge */}
      <div className="absolute -top-1 -right-1">
        <TierBadge tier={mawashi.tier} />
      </div>
    </div>
  );
}
