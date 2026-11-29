/**
 * gen-kesho-manifest.ts — emit the runtime polished-asset catalogs'
 * signature manifests for kesho-mawashi and heya-crest assets.
 *
 * Run after the sheet spec (scripts/lib/kesho-sheet.ts) changes and after
 * `bun scripts/kesho-polish-gemini.ts` produces polished PNGs.
 */

import { writeFileSync } from "node:fs";
import { buildKeshoSections } from "./kesho-sheet";
import { colorFamily } from "@/lib/colorFamily";

const items = buildKeshoSections().flatMap((s) => s.items);

const kesho: { key: string; design: Record<string, unknown> }[] = [];
const crest: { key: string; crest: Record<string, unknown> }[] = [];

for (const it of items) {
  const { primaryColor, secondaryColor, accentColor, ...rest } = it.meta as Record<string, unknown>;
  const m: Record<string, unknown> = {
    ...rest,
    primaryFamily: colorFamily(String(primaryColor)),
    secondaryFamily: colorFamily(String(secondaryColor)),
    accentFamily: colorFamily(String(accentColor)),
  };
  if (it.kind === "crest") crest.push({ key: it.key, crest: m });
  else kesho.push({ key: it.key, design: m });
}

const keshoOut = "src/components/kesho/keshoManifest.json";
const crestOut = "src/components/stable/crestManifest.json";
writeFileSync(keshoOut, JSON.stringify(kesho, null, 1) + "\n");
writeFileSync(crestOut, JSON.stringify(crest, null, 1) + "\n");
console.log(`wrote ${keshoOut} (${kesho.length} entries)`);
console.log(`wrote ${crestOut} (${crest.length} entries)`);
