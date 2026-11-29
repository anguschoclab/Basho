/**
 * kesho-polish-gemini.ts
 * ======================
 * Sends every kesho-mawashi design and heya crest on the kesho contact
 * sheet through a Gemini image model for an HD polish pass, then composes
 * a polished contact sheet.
 *
 * Requires GEMINI_API_KEY in ./.env (or the environment).
 *
 * Usage:
 *   bun scripts/kesho-polish-gemini.ts [--out <dir>] [--concurrency <n>] [--limit <n>]
 *
 * Outputs:
 *   docs/avatar-contact-sheet/kesho-src-png/<key>.png   untouched renders
 *   src/components/kesho/polished/<key>.png             polished mawashi art
 *   src/components/stable/polished-crests/<key>.png     polished crest art
 *   docs/avatar-contact-sheet/kesho-contact-sheet-polished.html / .png
 *
 * Regenerate the runtime catalogs afterwards via
 * `bun scripts/lib/gen-kesho-manifest.ts`.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildKeshoSections, type KeshoSheetItem } from "./lib/kesho-sheet";
import { sheetHtml } from "./lib/avatar-sheet";
import {
  callGeminiImage,
  loadApiKey,
  pickImageModel,
  withRetry,
} from "./lib/gemini-image";

const KESHO_PROMPT = `This is a flat vector illustration of a kesho-mawashi — the ceremonial silk apron a sumo wrestler wears during ring-entering ceremonies. Redraw it as polished high-definition textile art: keep the exact same layout — same apron shape, border style, base pattern, all symbols and their positions, fringe, corner emblem, and the same color scheme. Rich fabric texture, embroidered gold thread detail, subtle sheen — but the same design, same colors, same composition. Output a single rectangular image containing only the apron.`;

const CREST_PROMPT = `This is a flat emblem — a sumo stable's crest badge. Redraw it as a polished enamel-and-metal insignia: keep the exact same shape, motif silhouette, gradient direction, border color, and color scheme. Add subtle metallic relief and enamel depth, no changes to the design. Output a single square image containing only the badge, centered, on a dark background.`;

// ---------------------------------------------------------------------------
// Args + env
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const opt = (name: string, dflt: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};

const outDir = resolve(opt("--out", join("docs", "avatar-contact-sheet")));
const srcDir = join(outDir, "kesho-src-png");
const mawashiDir = resolve(join("src", "components", "kesho", "polished"));
const crestDir = resolve(join("src", "components", "stable", "polished-crests"));
for (const d of [srcDir, mawashiDir, crestDir]) mkdirSync(d, { recursive: true });
const CONCURRENCY = Math.max(1, parseInt(opt("--concurrency", "3"), 10) || 3);
const API_KEY = loadApiKey();

const dirFor = (kind: KeshoSheetItem["kind"]) => (kind === "crest" ? crestDir : mawashiDir);

// ---------------------------------------------------------------------------
// Source PNGs via Playwright
// ---------------------------------------------------------------------------

async function renderSourcePngs(items: KeshoSheetItem[]): Promise<void> {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 3 });
    const html = `<!doctype html><html><body style="margin:0;background:#e9e6df">
${items
  .map(
    (it) =>
      `<div data-key="${it.key}" style="display:inline-flex;align-items:center;justify-content:center;padding:6px">${it.inner}</div>`
  )
  .join("\n")}
</body></html>`;
    await page.setContent(html, { waitUntil: "load" });
    for (const it of items) {
      const path = join(srcDir, `${it.key}.png`);
      if (existsSync(path)) continue;
      await page.locator(`[data-key="${it.key}"]`).screenshot({ path });
    }
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const sections = buildKeshoSections();
const allItems = sections.flatMap((s) => s.items);
const limit = parseInt(opt("--limit", "0"), 10) || 0;
const items = limit > 0 ? allItems.slice(0, limit) : allItems;
console.log(`rendering ${items.length} source PNGs…`);
await renderSourcePngs(items);

const forced = opt("--model", "");
const model = forced || (await pickImageModel(API_KEY));
console.log(`using model: ${model} (${items.length} images, concurrency ${CONCURRENCY})`);

const failed = new Set<string>();
let done = 0;
let idx = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (idx < items.length) {
      const it = items[idx++];
      const outPath = join(dirFor(it.kind), `${it.key}.png`);
      if (!existsSync(outPath)) {
        try {
          const src = readFileSync(join(srcDir, `${it.key}.png`));
          const out = await withRetry(() =>
            callGeminiImage(
              API_KEY,
              model,
              src,
              it.kind === "crest" ? CREST_PROMPT : KESHO_PROMPT
            )
          );
          writeFileSync(outPath, out);
        } catch (e) {
          failed.add(it.key);
          console.error(`  ✗ ${it.label}: ${e instanceof Error ? e.message : e}`);
        }
      }
      done++;
      if (done % 10 === 0 || done === items.length) console.log(`  ${done}/${items.length}`);
    }
  })
);

// Polished sheet: <img> where a polished file exists, source markup otherwise.
const polishedSections = sections.map((s) => ({
  title: s.title,
  items: s.items.map((it) => {
    const hasImg = existsSync(join(dirFor(it.kind), `${it.key}.png`));
    return {
      label: hasImg ? it.label : `${it.label} (src)`,
      inner: hasImg
        ? `<img src="file://${join(dirFor(it.kind), `${it.key}.png`)}" alt="${it.label}"/>`
        : it.inner,
    };
  }),
}));

const html = sheetHtml(`Kesho-mawashi & heya crests — polished (${model})`, polishedSections);
const htmlPath = join(outDir, "kesho-contact-sheet-polished.html");
writeFileSync(htmlPath, html);
console.log(`wrote ${htmlPath}`);

{
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await page.goto(`file://${htmlPath}`, { waitUntil: "load" });
    await page.locator("#sheet").screenshot({ path: join(outDir, "kesho-contact-sheet-polished.png") });
    console.log(`wrote ${join(outDir, "kesho-contact-sheet-polished.png")}`);
  } finally {
    await browser.close();
  }
}

if (failed.size) console.log(`finished with ${failed.size} failed item(s) — source art kept`);
