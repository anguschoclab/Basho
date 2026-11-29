/**
 * colorFamily.ts — bucket a hex color into a coarse hue family.
 * Used by the polished-asset catalogs so design borrow can require
 * "same color family" without exact-hex equality.
 */

export type ColorFamily =
  | "black"
  | "white"
  | "gray"
  | "gold"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "teal"
  | "blue"
  | "purple"
  | "pink"
  | "brown";

export function colorFamily(hex: string): ColorFamily {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "gray";
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max !== min) {
    if (max === r) h = 60 * (((g - b) / (max - min)) % 6);
    else if (max === g) h = 60 * ((b - r) / (max - min) + 2);
    else h = 60 * ((r - g) / (max - min) + 4);
  }
  if (h < 0) h += 360;

  if (l < 0.12) return "black";
  if (l > 0.9) return "white";
  if (s < 0.15) return "gray";
  if (h >= 30 && h < 60 && s >= 0.35 && l >= 0.3 && l <= 0.75) return "gold";
  if (h < 15 || h >= 345) return "red";
  if (h < 30) return s > 0.5 && l < 0.45 ? "brown" : "orange";
  if (h < 60) return s > 0.5 && l < 0.4 ? "brown" : "yellow";
  if (h < 165) return "green";
  if (h < 195) return "teal";
  if (h < 255) return "blue";
  if (h < 300) return "purple";
  return "pink";
}
