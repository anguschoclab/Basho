/**
 * polishedCrestCatalog.ts
 *
 * Resolves a HeyaBrandIdentity to a pre-rendered polished crest PNG.
 * Required-field match on {crestStyle, crestMotif, accentFamily} with a
 * minor-distance tiebreak on the remaining palette families; undefined →
 * procedural badge fallback.
 */

import type { HeyaBrandIdentity } from "@/engine/types/keshoMawashi";
import { colorFamily } from "@/lib/colorFamily";
import manifest from "./crestManifest.json";

const files = import.meta.glob("./polished-crests/*.png", {
  eager: true,
  import: "default",
}) as Record<string, string>;

const stemOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".png".length);
const URL_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [stemOf(path), url])
);

export function polishedCrestUrl(key: string): string | undefined {
  return URL_BY_KEY[key];
}

interface ManifestEntry {
  key: string;
  crest: Record<string, unknown>;
}

const ENTRIES = manifest as ManifestEntry[];

const REQUIRED_FIELDS = ["crestStyle", "crestMotif", "accentFamily"] as const;
const MINOR_FIELDS = ["primaryFamily", "secondaryFamily"] as const;

function signatureOf(b: HeyaBrandIdentity): Record<string, unknown> {
  return {
    crestStyle: b.crestStyle,
    crestMotif: b.crestMotif,
    primaryFamily: colorFamily(b.primaryColor),
    secondaryFamily: colorFamily(b.secondaryColor),
    accentFamily: colorFamily(b.accentColor),
  };
}

const cache = new Map<string, string | null>();

export function resolvePolishedCrest(brand: HeyaBrandIdentity): string | undefined {
  const sig = signatureOf(brand);
  const ck = JSON.stringify(sig);
  const cached = cache.get(ck);
  if (cached !== undefined) return cached ?? undefined;

  let best: { key: string; d: number } | null = null;
  for (const e of ENTRIES) {
    if (!REQUIRED_FIELDS.every((f) => e.crest[f] === sig[f])) continue;
    let d = 0;
    for (const f of MINOR_FIELDS) if (e.crest[f] !== sig[f]) d++;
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
