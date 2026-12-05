// collectionCodec.ts
// =======================================================
// JSON boundary for save serialization.
//
// Wave 5 tripwire: the explicit codecs own every nested collection — Maps
// and Sets are converted to entries arrays inside the codec layer, so a
// live Map/Set reaching JSON.stringify is proof of a codec omission (a
// field spec'd `opaque` that secretly carries a collection). The replacer
// therefore throws instead of tagging. This replaced the tolerance-era
// $$map/$$set replacer-reviver pair, which silently papered over spec gaps
// — probes confirmed it never fired on legitimate saves anyway.
// =======================================================

/**
 * Upper bound on save text accepted at the parse/import boundary.
 * Enforcing it before file.text()/JSON.parse stops a crafted "save" from
 * exhausting renderer memory (CWE-400, uncontrolled resource consumption).
 *
 * Size must cover legitimate growth: `world.history` accumulates completed
 * BashoResult[] with per-bout narrative, so a long-running world grows to
 * ~30MB per in-game year (ElectronStorageProvider's own sizing note) — and
 * e2e soak worlds cross 32MB within a single year. 128MB ≈ four years of
 * runway; anything beyond is still rejected as corrupt or hostile.
 */
export const MAX_SAVE_BYTES = 128 * 1024 * 1024;

/**
 * Encode-side tripwire. Any Map/Set surviving codec encoding is a schema
 * bug — throw with the offending key rather than write a corrupt save.
 */
function saveTripwire(key: string, value: unknown): unknown {
  if (value instanceof Map || value instanceof Set) {
    throw new Error(
      `Save serialization tripwire: live ${value instanceof Map ? "Map" : "Set"} at key ` +
        `"${key}" — the codec schema is missing an explicit collection spec for this field`
    );
  }
  return value;
}

export function stringifySave(value: unknown, space?: number): string {
  return JSON.stringify(value, saveTripwire, space);
}

/**
 * Strict JSON parse with the size gate — throws on malformed input.
 * No reviver: current-version saves contain only codec-encoded plain data,
 * and anything else fails codec validation downstream.
 */
export function parseSave(text: string): unknown {
  // Size gate covers every parse site (slot loads, slot-info scans, imports).
  // JSON is ASCII-dominant, so string length is a tight proxy for byte size.
  if (typeof text !== "string" || text.length > MAX_SAVE_BYTES) {
    throw new Error("Save data exceeds maximum supported size");
  }
  return JSON.parse(text);
}
