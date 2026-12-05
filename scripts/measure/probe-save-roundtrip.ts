/**
 * probe-save-roundtrip.ts — Wave 5 centerpiece verification.
 *
 * Generates a REAL world, advances it through genuine simulation (interim
 * and mid-basho states), and verifies the codec save boundary end-to-end:
 *
 *   1. Round-trip fidelity: world → encode → JSON → parse → decode → encode
 *      produces byte-identical serialized output (deterministic byte output).
 *   2. Mid-basho coverage: the same check with a live competition.basho.
 *   3. Tripwire silence: no live Map/Set survives encode in a real world.
 *   4. Rejection honesty: a corrupted byte-level save rejects with a
 *      path-aware SaveValidationError rather than loading half-repaired.
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDays } from "@/engine/tick/tickDaily";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { stringifySave, parseSave } from "@/engine/persistence/collectionCodec";
import { SaveValidationError } from "@/engine/persistence/codec/core";
import type { WorldState } from "@/engine/types/world";

let failures = 0;

function check(label: string, fn: () => void): void {
  try {
    fn();
    console.log(`  PASS  ${label}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL  ${label}: ${(e as Error).message.slice(0, 200)}`);
  }
}

function roundTripBytes(world: WorldState): { original: string; resaved: string } {
  const serialized = SerializationService.serializeWorld(world);
  const text = stringifySave(serialized);
  const parsed = parseSave(text);
  const loaded = SerializationService.deserializeWorld(parsed as never);
  const reserialized = SerializationService.serializeWorld(loaded);
  return { original: text, resaved: stringifySave(reserialized) };
}

function verify(world: WorldState, label: string): void {
  console.log(`\n— ${label} (year ${world.year}, phase ${world.cyclePhase}) —`);

  check("round-trip byte identity (encode→JSON→parse→decode→encode)", () => {
    const { original, resaved } = roundTripBytes(world);
    if (original !== resaved) {
      // Locate the first divergence for debuggability.
      let i = 0;
      while (i < original.length && original[i] === resaved[i]) i++;
      throw new Error(
        `bytes diverge at ${i}: …${original.slice(Math.max(0, i - 40), i + 60)}… vs …${resaved.slice(Math.max(0, i - 40), i + 60)}…`
      );
    }
  });

  check("double round-trip is idempotent", () => {
    const first = roundTripBytes(world);
    const loaded = SerializationService.deserializeWorld(parseSave(first.original) as never);
    const second = roundTripBytes(loaded);
    if (first.original !== second.original) throw new Error("double round-trip diverged");
  });

  check("no $$map/$$set tags anywhere in output (codecs own all collections)", () => {
    const text = stringifySave(SerializationService.serializeWorld(world));
    if (text.includes("$$map") || text.includes("$$set")) {
      throw new Error("collection tags present — replacer-era data leaked");
    }
  });

  check("entity counts survive round-trip", () => {
    const loaded = SerializationService.deserializeWorld(
      parseSave(stringifySave(SerializationService.serializeWorld(world))) as never
    );
    if (loaded.rikishi.size !== world.rikishi.size) {
      throw new Error(`rikishi ${world.rikishi.size} → ${loaded.rikishi.size}`);
    }
    if (loaded.heyas.size !== world.heyas.size) {
      throw new Error(`heyas ${world.heyas.size} → ${loaded.heyas.size}`);
    }
    if (!(loaded.rikishi instanceof Map)) throw new Error("rikishi not rehydrated as Map");
    if (!(loaded.activeRikishiIds instanceof Set)) {
      throw new Error("activeRikishiIds not rehydrated as Set");
    }
  });

  check("corrupt input rejects honestly with path-aware error", () => {
    const wire = JSON.parse(
      stringifySave(SerializationService.serializeWorld(world))
    ) as Record<string, unknown>;
    const rikishiTable = wire.rikishi as Record<string, Record<string, unknown>>;
    const firstKey = Object.keys(rikishiTable)[0];
    rikishiTable[firstKey].careerWins = "corrupted";
    try {
      SerializationService.deserializeWorld(wire as never);
      throw new Error("corrupt save loaded without rejection — honesty broken");
    } catch (e) {
      if (!(e instanceof SaveValidationError)) throw e;
      if (!String((e as Error).message).includes("careerWins")) {
        throw new Error(`error lacks path context: ${(e as Error).message.slice(0, 120)}`, {
          cause: e,
        });
      }
    }
  });

  check("truncated structural input rejects", () => {
    const wire = JSON.parse(
      stringifySave(SerializationService.serializeWorld(world))
    ) as Record<string, unknown>;
    delete wire.competition;
    try {
      SerializationService.deserializeWorld(wire as never);
      throw new Error("truncated save loaded without rejection");
    } catch (e) {
      if (!(e instanceof SaveValidationError)) throw e;
    }
  });
}

// ── Scenario 1: fresh generated world (interim phase) ────────────────────
console.log("generating world…");
let world = generateInitialWorld("wave5-roundtrip-verify");
verify(world, "fresh generated world");

// ── Scenario 2: advanced several weeks (still interim/off-season) ────────
world = advanceDays(world, 21);
verify(world, "advanced 21 days");

// ── Scenario 3: drive into an active basho for mid-basho coverage ────────
let guard = 0;
while (world.cyclePhase !== "active_basho" && guard < 200) {
  world = advanceDays(world, 1);
  guard++;
}
if (world.cyclePhase === "active_basho") {
  // Advance a few bout days so standings/matches/results are populated.
  world = advanceDays(world, 3);
  verify(world, `mid-basho day ${world.competition.basho?.day ?? "?"}`);
} else {
  console.log(`\n— SKIP mid-basho: never reached active_basho in ${guard} days`);
  failures++;
}

console.log(failures === 0 ? "\nALL VERIFICATION PASSED" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
