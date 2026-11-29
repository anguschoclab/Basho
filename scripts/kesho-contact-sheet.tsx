/**
 * kesho-contact-sheet.ts
 * ======================
 * Renders a labeled contact sheet of kesho-mawashi designs and heya crests
 * from the procedural renderers — no game state required. Emits a
 * self-contained HTML file plus a PNG screenshot (via Playwright).
 *
 * Usage:
 *   bun scripts/kesho-contact-sheet.ts [--out <dir>] [--html-only]
 *
 * Defaults: writes kesho-contact-sheet.html/.png into
 * docs/avatar-contact-sheet/.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildKeshoSections } from "./lib/kesho-sheet";
import { sheetHtml } from "./lib/avatar-sheet";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string, dflt: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};

const outDir = resolve(opt("--out", join("docs", "avatar-contact-sheet")));
mkdirSync(outDir, { recursive: true });

const sections = buildKeshoSections();
const html = sheetHtml(
  "Kesho-mawashi & heya crests — contact sheet",
  sections.map((s) => ({
    title: s.title,
    items: s.items.map((it) => ({ label: it.label, inner: it.inner })),
  }))
);

const htmlPath = join(outDir, "kesho-contact-sheet.html");
const pngPath = join(outDir, "kesho-contact-sheet.png");
writeFileSync(htmlPath, html);
console.log(`wrote ${htmlPath}`);

if (!flag("--html-only")) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "load" });
    await page.locator("#sheet").screenshot({ path: pngPath });
    console.log(`wrote ${pngPath}`);
  } finally {
    await browser.close();
  }
}
