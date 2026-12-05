import { phase02_context } from "@/engine/tick/phases/phase02_context";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { BashoState } from "@/engine/types/basho";
import type { SerializedBashoState } from "@/engine/types/save";
import type { SerializedWorldState } from "@/engine/types/save";
import { resetImpactTimestampCounter } from "@/engine/core/StateImpact";
import { reportWorldIdIntegrity } from "@/engine/core/idIntegrity";
import { ensureAvatarIdentities } from "@/engine/generation/avatarGenerator";
import { BardEngine } from "@/engine/bard/BardEngine";
import { worldCodec, bashoStateCodec } from "@/engine/persistence/codec";

/**
 * SerializationService — codec-driven transformation between runtime
 * WorldState and the JSON-safe save shape.
 *
 * Wave 5 architecture: the codecs in `persistence/codec/` are the explicit,
 * compile-enforced schema. Encode/decode validate honestly — corrupt or
 * tampered saves throw SaveValidationError with the JSON path instead of
 * being tolerated, sanitized, or silently half-repaired. There is no
 * invention anywhere in this module: no invented defaults, no derived-field
 * backfills, no dedupe repair. Semantic integrity violations that pass shape
 * validation are surfaced loudly through reportWorldIdIntegrity, never
 * silently rewritten.
 *
 * Derived state excluded from the save format (avatar identities, transient
 * context, the world id) is rebuilt here at load — deterministic within a
 * save version because generation is seeded by stable entity ids.
 */

function serializeWorld(world: WorldState): SerializedWorldState {
  return worldCodec.encode(world, "world") as SerializedWorldState;
}

function deserializeWorld(serialized: SerializedWorldState): WorldState {
  // Reset impact timestamp counter for deterministic simulation when loading saved world
  resetImpactTimestampCounter();
  BardEngine.resetCache(); // V14-B09: loaded world = new world-lifetime

  // Strict codec decode — throws SaveValidationError on any corruption.
  const decoded = worldCodec.decode(serialized, "world");

  const liveWorld = {
    ...decoded,
    id: `world_${decoded.seed}`,
  } as WorldState;

  // Rebuild derived avatar identities — excluded from the save format because
  // generation is seeded purely by stable entity ids, so regeneration is exact
  // within a save version.
  ensureAvatarIdentities(liveWorld);

  // Surface semantic ID violations loudly — reported, never silently repaired.
  reportWorldIdIntegrity(liveWorld, "SerializationService");

  // Rebuild ephemeral transientContext so the UI has valid activeModifiers
  // immediately after a save is loaded, without requiring an advance.
  try {
    const contextImpact = phase02_context(liveWorld);
    return resolveImpacts(liveWorld, [contextImpact]);
  } catch {
    // Non-fatal: UI falls back to raw multipliers if context rebuild fails
    return liveWorld;
  }
}

function serializeBashoState(basho: BashoState): SerializedBashoState {
  return bashoStateCodec.encode(basho, "basho") as SerializedBashoState;
}

function deserializeBashoState(basho: SerializedBashoState): BashoState {
  return bashoStateCodec.decode(basho, "basho");
}

/**
 * Namespace preserving the public SerializationService.* surface.
 */
export const SerializationService = {
  serializeWorld,
  deserializeWorld,
  serializeBashoState,
  deserializeBashoState,
};
