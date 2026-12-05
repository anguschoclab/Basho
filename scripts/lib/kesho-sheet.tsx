/**
 * Shared spec + render helpers for kesho-mawashi / heya-crest sheet scripts.
 * Used by kesho-contact-sheet.ts and kesho-polish-gemini.ts.
 *
 * Same coverage philosophy as avatar-sheet.ts: enumerate the design feature
 * space procedurally (explicit designs, no saved entities) so a polished
 * palette exists for the runtime signature matcher to compose from.
 */

import type React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderBasePattern } from "@/components/kesho/keshoPatterns";
import { renderSymbol, renderSecondarySymbol } from "@/components/kesho/keshoSymbols";
import { renderBorder } from "@/components/kesho/keshoBorders";
import { renderEmbroideryEffect, renderFringe } from "@/components/kesho/keshoEffects";
import { renderCrestMotif } from "@/components/stable/crestMotifs";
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
import type { KeshoMawashi } from "@/engine/types/keshoMawashi";
import type { HeyaBrandIdentity } from "@/engine/types/keshoMawashi";
import { slug } from "./avatar-sheet";

export interface KeshoSheetItem {
  key: string;
  label: string;
  /** Ready-to-embed markup for the cell. */
  inner: string;
  kind: "mawashi" | "crest";
  /** Design signature for the manifest (required-field matching). */
  meta: Record<string, unknown>;
}

export interface KeshoSection {
  title: string;
  items: KeshoSheetItem[];
}

const rsm = (node: React.ReactNode) => renderToStaticMarkup(node as React.ReactElement);

// ---------------------------------------------------------------------------
// Mawashi render — mirrors KeshoMawashiDisplay's svg layer order
// ---------------------------------------------------------------------------

type KeshoDesign = Pick<
  KeshoMawashi,
  | "tier"
  | "basePattern"
  | "primaryColor"
  | "secondaryColor"
  | "accentColor"
  | "goldThreadDensity"
  | "borderStyle"
  | "embroideryStyle"
  | "mainSymbol"
  | "secondarySymbol"
  | "tertiarySymbol"
>;

const BASE_KESHO: KeshoDesign = {
  tier: "makuuchi",
  basePattern: "gradient",
  primaryColor: "#1f2a44",
  secondaryColor: "#101827",
  accentColor: KESHO_COLORS.gold,
  goldThreadDensity: 0.6,
  borderStyle: "ornate",
  embroideryStyle: "goldwork",
  mainSymbol: { type: "motif", value: "dragon", position: "center", size: "large", prominence: 1 },
};

function mawashiSvg(m: KeshoDesign, px = 200): string {
  const emblem = `<g transform="translate(30,30)" opacity="0.8"><circle r="12" fill="${m.secondaryColor}" stroke="${m.accentColor}" stroke-width="1"/><text x="0" y="4" text-anchor="middle" font-size="12" fill="${m.primaryColor}" font-weight="bold">★</text></g>`;
  const shimmer =
    m.goldThreadDensity > 0.3
      ? `<rect x="${KESHO_BORDER_X}" y="${KESHO_BORDER_Y}" width="${KESHO_BORDER_WIDTH}" height="${KESHO_SHIMMER_HEIGHT}" rx="8" fill="url(#goldShimmer)" opacity="${m.goldThreadDensity * KESHO_OPACITY_MEDIUM}"/>` +
        `<rect x="${KESHO_BORDER_X}" y="${KESHO_BORDER_Y}" width="${KESHO_BORDER_WIDTH}" height="${KESHO_SHIMMER_HEIGHT}" rx="8" fill="url(#goldShimmer2)" opacity="${m.goldThreadDensity * KESHO_OPACITY_SECONDARY}"/>`
      : "";
  const defs = `<defs>
    <linearGradient id="goldShimmer" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="${KESHO_GRADIENT_START}%" stop-color="${KESHO_COLORS.gold}" stop-opacity="${KESHO_OPACITY_LOW}"/>
      <stop offset="${KESHO_GRADIENT_QUARTER}%" stop-color="${KESHO_COLORS.goldMid}" stop-opacity="${KESHO_OPACITY_MEDIUM}"/>
      <stop offset="${KESHO_GRADIENT_MID}%" stop-color="${KESHO_COLORS.gold}" stop-opacity="${KESHO_OPACITY_VERY_HIGH}"/>
      <stop offset="${KESHO_GRADIENT_THREE_QUARTER}%" stop-color="${KESHO_COLORS.goldMid}" stop-opacity="${KESHO_OPACITY_MEDIUM}"/>
      <stop offset="${KESHO_GRADIENT_END}%" stop-color="${KESHO_COLORS.gold}" stop-opacity="${KESHO_OPACITY_LOW}"/>
    </linearGradient>
    <linearGradient id="goldShimmer2" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="${KESHO_GRADIENT_START}%" stop-color="${KESHO_COLORS.gold}" stop-opacity="0"/>
      <stop offset="${KESHO_GRADIENT_MID}%" stop-color="${KESHO_COLORS.gold}" stop-opacity="${KESHO_OPACITY_HIGH}"/>
      <stop offset="${KESHO_GRADIENT_END}%" stop-color="${KESHO_COLORS.gold}" stop-opacity="0"/>
    </linearGradient>
  </defs>`;
  const layers = [
    rsm(renderBorder(m.borderStyle, m.accentColor)),
    rsm(
      renderEmbroideryEffect(
        m.embroideryStyle,
        m.accentColor,
        m.goldThreadDensity
      ) as React.ReactElement
    ),
    rsm(renderBasePattern(m.basePattern, m.primaryColor, m.secondaryColor) as React.ReactElement),
    rsm(renderSymbol(m.mainSymbol, 100, 120, m.accentColor) as React.ReactElement),
    m.secondarySymbol
      ? rsm(renderSecondarySymbol(m.secondarySymbol, m.accentColor) as React.ReactElement)
      : "",
    m.tertiarySymbol
      ? rsm(renderSecondarySymbol(m.tertiarySymbol, m.accentColor, true) as React.ReactElement)
      : "",
    emblem,
    shimmer,
    rsm(renderFringe(m.goldThreadDensity, m.accentColor) as React.ReactElement),
  ].join("");
  return `<svg viewBox="0 0 200 280" width="${px}" height="${px * 1.4}" xmlns="http://www.w3.org/2000/svg">${defs}${layers}</svg>`;
}

// ---------------------------------------------------------------------------
// Crest render — mirrors HeyaBrandBadge (gradient bg + shape + motif svg)
// ---------------------------------------------------------------------------

type CrestDesign = Pick<
  HeyaBrandIdentity,
  "crestStyle" | "crestMotif" | "primaryColor" | "secondaryColor" | "accentColor"
>;

const BASE_CREST: CrestDesign = {
  crestStyle: "shield",
  crestMotif: "dragon",
  primaryColor: "#2a3f5f",
  secondaryColor: "#7a2230",
  accentColor: KESHO_COLORS.gold,
};

const CREST_CLIP: Record<string, string> = {
  hexagonal: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
  star: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)",
  octagonal: "polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)",
  triangular: "polygon(50% 0%, 0% 100%, 100% 100%)",
  crescent: "polygon(50% 0%, 100% 0%, 100% 100%, 50% 100%, 50% 50%, 30% 50%, 30% 0%)",
};

function crestHtml(b: CrestDesign, px = 112): string {
  const shapeStyle =
    b.crestStyle === "circular"
      ? "border-radius:50%"
      : b.crestStyle === "square"
        ? "border-radius:6px"
        : b.crestStyle === "diamond"
          ? "border-radius:6px;transform:rotate(45deg)"
          : b.crestStyle === "oval"
            ? "border-radius:50%"
            : b.crestStyle === "shield"
              ? "border-radius:6px 6px 50% 50%"
              : `clip-path:${CREST_CLIP[b.crestStyle] ?? "none"}`;
  const motif = rsm(renderCrestMotif(b.crestMotif, b.accentColor) as React.ReactElement);
  return `<div style="width:${px}px;height:${px}px;${shapeStyle};overflow:hidden;border:2px solid ${b.accentColor};background:linear-gradient(135deg, ${b.primaryColor} 0%, ${b.secondaryColor} 100%);display:flex;align-items:center;justify-content:center"><svg viewBox="0 0 100 100" width="${px - 12}" height="${px - 12}">${motif}</svg></div>`;
}

// ---------------------------------------------------------------------------
// Spec
// ---------------------------------------------------------------------------

interface AxisCell {
  label: string;
  design?: Partial<KeshoDesign>;
  crest?: Partial<CrestDesign>;
}

const sym = (value: string, position: KeshoDesign["mainSymbol"]["position"] = "center") =>
  ({ type: "motif", value, position, size: "large", prominence: 1 }) as KeshoDesign["mainSymbol"];

const MAWASHI_GROUPS: { title: string; cells: AxisCell[] }[] = [
  {
    title: "Base patterns",
    cells: (
      [
        "solid",
        "striped",
        "gradient",
        "cloud",
        "ray",
        "checkered",
        "waves",
        "scales",
        "geometric",
        "dragon",
        "phoenix",
        "floral",
        "tribal",
        "lattice",
        "hexagonal",
        "damask",
        "ikat",
        "plaid",
        "chevron",
        "paisley",
      ] as const
    ).map((p) => ({ label: p, design: { basePattern: p } })),
  },
  {
    title: "Border styles",
    cells: (["simple", "double", "ornate", "rope", "scalloped"] as const).map((b) => ({
      label: b,
      design: { borderStyle: b },
    })),
  },
  {
    title: "Embroidery",
    cells: (["satin", "chain", "couching", "goldwork"] as const).map((e) => ({
      label: e,
      design: { embroideryStyle: e },
    })),
  },
  {
    title: "Symbols",
    cells: (
      [
        "dragon",
        "phoenix",
        "tiger",
        "mt_fuji",
        "waves",
        "sakura",
        "pine",
        "crane",
        "rising_sun",
        "lightning",
        "carp",
        "lotus",
        "thunder",
        "cloud",
        "moon",
        "star",
      ] as const
    ).map((v) => ({ label: v, design: { mainSymbol: sym(v) } })),
  },
  {
    title: "Secondary symbols",
    cells: (["waves", "sakura", "pine", "crane", "carp", "lotus", "cloud", "moon"] as const).map(
      (v) => ({ label: `+${v}`, design: { secondarySymbol: sym(v, "corners") } })
    ),
  },
  {
    title: "Gold thread density",
    cells: ([0.15, 0.45, 0.9] as const).map((d) => ({
      label: `density ${d}`,
      design: { goldThreadDensity: d },
    })),
  },
  {
    title: "Color schemes",
    cells: [
      {
        label: "indigo/gold",
        design: { primaryColor: "#1f2a44", secondaryColor: "#101827", accentColor: "#c9a227" },
      },
      {
        label: "crimson/silver",
        design: { primaryColor: "#5f1f24", secondaryColor: "#2e0d12", accentColor: "#c0c0c8" },
      },
      {
        label: "forest/bronze",
        design: { primaryColor: "#1e3a28", secondaryColor: "#0e2016", accentColor: "#a06828" },
      },
      {
        label: "royal purple",
        design: { primaryColor: "#3a2450", secondaryColor: "#1e1230", accentColor: "#c9a227" },
      },
      {
        label: "navy/white",
        design: { primaryColor: "#16263e", secondaryColor: "#0a1420", accentColor: "#e8e8ec" },
      },
      {
        label: "black/gold",
        design: { primaryColor: "#181818", secondaryColor: "#080808", accentColor: "#c9a227" },
      },
      {
        label: "rust/cream",
        design: { primaryColor: "#6e3a1e", secondaryColor: "#3a1e0e", accentColor: "#e8d8b0" },
      },
      {
        label: "teal/silver",
        design: { primaryColor: "#163e42", secondaryColor: "#0a2024", accentColor: "#c0c0c8" },
      },
    ],
  },
];

const CREST_GROUPS: { title: string; cells: AxisCell[] }[] = [
  {
    title: "Crest styles",
    cells: (
      [
        "circular",
        "shield",
        "diamond",
        "oval",
        "square",
        "hexagonal",
        "star",
        "octagonal",
        "triangular",
        "crescent",
      ] as const
    ).map((s) => ({ label: s, crest: { crestStyle: s } })),
  },
  {
    title: "Crest motifs",
    cells: (
      [
        "mountain",
        "wave",
        "waves",
        "circle",
        "diamond",
        "star",
        "chrysanthemum",
        "bamboo",
        "pine",
        "plum",
        "crane",
        "torii",
        "dragon",
        "phoenix",
        "tiger",
        "sakura",
        "rising_sun",
        "lightning",
        "waterfall",
        "temple",
        "carp",
      ] as const
    ).map((m) => ({ label: m.replace(/_/g, " "), crest: { crestMotif: m } })),
  },
  {
    title: "Crest palettes",
    cells: [
      {
        label: "indigo/gold",
        crest: { primaryColor: "#2a3f5f", secondaryColor: "#7a2230", accentColor: "#c9a227" },
      },
      {
        label: "crimson/silver",
        crest: { primaryColor: "#5f1f24", secondaryColor: "#20344e", accentColor: "#c0c0c8" },
      },
      {
        label: "forest/bronze",
        crest: { primaryColor: "#1e3a28", secondaryColor: "#4a2e14", accentColor: "#a06828" },
      },
      {
        label: "purple/gold",
        crest: { primaryColor: "#3a2450", secondaryColor: "#5f1f24", accentColor: "#c9a227" },
      },
      {
        label: "navy/white",
        crest: { primaryColor: "#16263e", secondaryColor: "#3a4a5e", accentColor: "#e8e8ec" },
      },
      {
        label: "black/gold",
        crest: { primaryColor: "#181818", secondaryColor: "#3a3a20", accentColor: "#c9a227" },
      },
    ],
  },
];

const KESHO_VARIETY: AxisCell[] = [
  {
    label: "v01 dragon waves",
    design: {
      basePattern: "waves",
      mainSymbol: sym("dragon"),
      primaryColor: "#16263e",
      secondaryColor: "#0a1420",
      accentColor: "#e8e8ec",
    },
  },
  {
    label: "v02 fuji checkered",
    design: {
      basePattern: "checkered",
      mainSymbol: sym("mt_fuji"),
      primaryColor: "#5f1f24",
      secondaryColor: "#2e0d12",
      accentColor: "#c0c0c8",
    },
  },
  {
    label: "v03 crane lattice",
    design: {
      basePattern: "lattice",
      mainSymbol: sym("crane"),
      primaryColor: "#3a2450",
      secondaryColor: "#1e1230",
      accentColor: "#c9a227",
    },
  },
  {
    label: "v04 tiger scales",
    design: {
      basePattern: "scales",
      mainSymbol: sym("tiger"),
      borderStyle: "rope",
      primaryColor: "#6e3a1e",
      secondaryColor: "#3a1e0e",
      accentColor: "#e8d8b0",
    },
  },
  {
    label: "v05 sakura cloud",
    design: {
      basePattern: "cloud",
      mainSymbol: sym("sakura"),
      embroideryStyle: "satin",
      primaryColor: "#163e42",
      secondaryColor: "#0a2024",
      accentColor: "#e8b8c8",
    },
  },
  {
    label: "v06 carp ray",
    design: {
      basePattern: "ray",
      mainSymbol: sym("carp"),
      secondarySymbol: sym("waves", "lower"),
      primaryColor: "#1f2a44",
      secondaryColor: "#101827",
      accentColor: "#c9a227",
    },
  },
  {
    label: "v07 lightning geo",
    design: {
      basePattern: "geometric",
      mainSymbol: sym("lightning"),
      borderStyle: "simple",
      primaryColor: "#181818",
      secondaryColor: "#080808",
      accentColor: "#e8d838",
    },
  },
  {
    label: "v08 phoenix damask",
    design: {
      basePattern: "damask",
      mainSymbol: sym("phoenix"),
      embroideryStyle: "couching",
      goldThreadDensity: 0.9,
      primaryColor: "#5f1f24",
      secondaryColor: "#2e0d12",
      accentColor: "#c9a227",
    },
  },
];

export function buildKeshoSections(): KeshoSection[] {
  const sections: KeshoSection[] = [];

  const mawashiItem = (title: string, i: number, c: AxisCell): KeshoSheetItem => {
    const d: KeshoDesign = { ...BASE_KESHO, ...c.design };
    return {
      key: `km-${slug(title).slice(0, 20)}-${i}-${slug(c.label) || i}`,
      label: c.label,
      inner: mawashiSvg(d),
      kind: "mawashi",
      meta: {
        tier: d.tier,
        basePattern: d.basePattern,
        borderStyle: d.borderStyle,
        embroideryStyle: d.embroideryStyle,
        mainSymbol: String(d.mainSymbol.value),
        secondarySymbol: d.secondarySymbol ? String(d.secondarySymbol.value) : undefined,
        goldThreadTier:
          d.goldThreadDensity < 0.3 ? "low" : d.goldThreadDensity < 0.7 ? "mid" : "high",
        primaryColor: d.primaryColor,
        secondaryColor: d.secondaryColor,
        accentColor: d.accentColor,
      },
    };
  };

  for (const g of MAWASHI_GROUPS)
    sections.push({
      title: `Mawashi — ${g.title}`,
      items: g.cells.map((c, i) => mawashiItem(g.title, i, c)),
    });
  sections.push({
    title: "Mawashi — Variety",
    items: KESHO_VARIETY.map((c, i) => mawashiItem("variety", i, c)),
  });

  for (const g of CREST_GROUPS)
    sections.push({
      title: `Crest — ${g.title}`,
      items: g.cells.map((c, i) => {
        const d: CrestDesign = { ...BASE_CREST, ...c.crest };
        return {
          key: `cr-${slug(g.title).slice(0, 18)}-${i}-${slug(c.label) || i}`,
          label: c.label,
          inner: crestHtml(d),
          kind: "crest" as const,
          meta: {
            crestStyle: d.crestStyle,
            crestMotif: d.crestMotif,
            primaryColor: d.primaryColor,
            secondaryColor: d.secondaryColor,
            accentColor: d.accentColor,
          },
        };
      }),
    });

  return sections;
}
