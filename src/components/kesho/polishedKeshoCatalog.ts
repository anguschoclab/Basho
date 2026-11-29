/**
 * polishedKeshoCatalog.ts
 *
 * Resolves a KeshoMawashi design to a pre-rendered polished PNG — the
 * Gemini HD pass over the procedural kesho contact-sheet render.
 *
 * Resolution: exact seed (design id) → required-field match on
 * {basePattern, borderStyle, mainSymbol, accentFamily, primaryFamily} with
 * a minor-distance tiebreak → undefined (procedural SVG fallback).
 */

import type { KeshoMawashi } from "@/engine/types/keshoMawashi";
import { colorFamily } from "@/lib/colorFamily";
import manifest from "./keshoManifest.json";

const files = import.meta.glob("./polished/*.png", {
  eager: true,
  import: "default",
}) as Record<string, string>;

const stemOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".png".length);
const URL_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [stemOf(path), url])
);

export function polishedKeshoUrl(key: string): string | undefined {
  return URL_BY_KEY[key];
}

interface ManifestEntry {
  key: string;
  design: Record<string, unknown>;
}

const ENTRIES = manifest as ManifestEntry[];

const REQUIRED_FIELDS = [
  "basePattern",
  "borderStyle",
  "mainSymbol",
  "accentFamily",
  "primaryFamily",
] as const;
const MINOR_FIELDS = [
  "embroideryStyle",
  "secondarySymbol",
  "goldThreadTier",
  "tier",
  "secondaryFamily",
] as const;

const goldTier = (d: number) => (d < 0.3 ? "low" : d < 0.7 ? "mid" : "high");

function signatureOf(m: KeshoMawashi): Record<string, unknown> {
  return {
    tier: m.tier,
    basePattern: m.basePattern,
    borderStyle: m.borderStyle,
    embroideryStyle: m.embroideryStyle,
    mainSymbol: String(m.mainSymbol.value),
    secondarySymbol: m.secondarySymbol ? String(m.secondarySymbol.value) : undefined,
    goldThreadTier: goldTier(m.goldThreadDensity),
    primaryFamily: colorFamily(m.primaryColor),
    secondaryFamily: colorFamily(m.secondaryColor),
    accentFamily: colorFamily(m.accentColor),
  };
}

const cache = new Map<string, string | null>();

export function resolvePolishedKesho(mawashi: KeshoMawashi): string | undefined {
  const sig = signatureOf(mawashi);
  const ck = JSON.stringify(sig);
  const cached = cache.get(ck);
  if (cached !== undefined) return cached ?? undefined;

  let best: { key: string; d: number } | null = null;
  for (const e of ENTRIES) {
    if (!REQUIRED_FIELDS.every((f) => e.design[f] === sig[f])) continue;
    let d = 0;
    for (const f of MINOR_FIELDS) if (e.design[f] !== sig[f]) d++;
    if (d === 0) {
      best = { key: e.key, d: 0 };
      break;
    }
    if (!best || d < best.d) best = { key: e.key, d };
  }
  const hit = best ? (URL_BY_KEY[best.key] ?? null) : null;
  cache.set(ck, hit);
  return hit ?? undefined;
}
