// codec/worldCodec.ts
// =======================================================
// The world codec — composition root of the Wave 5 persistence architecture.
// One spec entry per WorldState key, compile-enforced: adding a field to
// WorldState fails compilation until this codec makes an explicit persist-or-
// exclude decision. Coverage is exhaustive by construction.
//
// Excluded-by-design fields (each carries its reason in the spec):
//   id — regenerated deterministically as `world_${seed}` on load
//   rng — stateless; rngForWorld derives from world.seed on every call
//   transientContext — ephemeral tick context; rebuilt by phase02_context
// Plus the per-entity exclusions (avatarConfig — id-seeded rebuild) and the
// runtime run-mode flags (run-scoped, never player saves).
//
// Decode validates honestly and produces the persisted shape; the load
// pipeline in SerializationService performs the non-codec rehydration steps
// (id regeneration, transient-context rebuild, integrity reporting, avatar
// identity restoration).
// =======================================================

import {
  arr,
  bool,
  enumOf,
  excluded,
  mapOf,
  num,
  obj,
  opaque,
  opt,
  rec,
  setOf,
  str,
} from "@/engine/persistence/codec/core";
import type { Codec } from "@/engine/persistence/codec/core";
import { optNum, optStr } from "@/engine/persistence/codec/shared";
import {
  closedHeyaCodec,
  heyaCodec,
  lineageEdgeCodec,
  oyakataCodec,
  personIdentityCodec,
  staffCodec,
} from "@/engine/persistence/codec/entities";
import { historicalRikishiEntryCodec, rikishiCodec } from "@/engine/persistence/codec/rikishiCodec";
import {
  competitionCodec,
  decisionsCodec,
  economyCodec,
  historyCodec,
  narrativeCodec,
  recruitmentCodec,
  runtimeCodec,
  trainingCodec,
} from "@/engine/persistence/codec/segments";
import type { WorldState } from "@/engine/types/world";
import type { SaveGame } from "@/engine/types/save";

const metaCodec = obj<WorldState["meta"]>()({
  tone: enumOf(["classic", "explosive", "technical", "defensive"] as const),
  drift: rec(num),
  history: opt(arr(opaque())),
});

const settingsCodec = obj<WorldState["settings"]>()({
  archiveMode: enumOf(["aggressive", "standard", "preserve_player", "keep_all"] as const),
  enableStyleDrift: opt(bool),
  careerMode: opt(enumOf(["career", "sandbox", "ironman"] as const)),
});

export const worldCodec: Codec<WorldState> = obj<WorldState>()({
  // ── excluded runtime-only fields ──────────────────────────────────────
  id: excluded("regenerated deterministically as `world_${seed}` on load"),
  rng: excluded("stateless — rngForWorld derives from world.seed on every call"),
  transientContext: excluded("ephemeral tick context — rebuilt by phase02_context on load"),

  // ── core clock/seed/session ───────────────────────────────────────────
  seed: str,
  year: num,
  week: num,
  dayIndexGlobal: num,
  cyclePhase: enumOf(["pre_basho", "active_basho", "post_basho", "interim", "banzuke_reveal"] as const),
  playerHeyaId: optStr,

  // ── entities ──────────────────────────────────────────────────────────
  heyas: mapOf(heyaCodec),
  rikishi: mapOf(rikishiCodec),
  historicalRikishi: mapOf(historicalRikishiEntryCodec),
  activeRikishiIds: setOf(str),
  oyakata: mapOf(oyakataCodec),
  staff: mapOf(staffCodec),
  personIdentities: opt(mapOf(personIdentityCodec)),
  closedHeyas: opt(mapOf(closedHeyaCodec)),
  lineage: opt(arr(lineageEdgeCodec)),

  // ── meta / settings / session ─────────────────────────────────────────
  meta: metaCodec,
  settings: settingsCodec,
  tutorialState: opt(opaque()),
  gameOver: opt(opaque()),
  calendar: opt(opaque()),

  // ── institutional / long-horizon ──────────────────────────────────────
  gyojiPool: opt(arr(opaque())),
  shimpanPool: opt(arr(opaque())),
  bloodlineRegistry: opt(opaque()),
  heyaBrandIdentities: opt(mapOf(opaque())),

  // ── the eight segments ────────────────────────────────────────────────
  runtime: runtimeCodec,
  recruitment: recruitmentCodec,
  economy: economyCodec,
  history: historyCodec,
  training: trainingCodec,
  competition: competitionCodec,
  decisions: decisionsCodec,
  narrative: narrativeCodec,
});

// ---------------------------------------------------------------------------
// SaveGame envelope
// ---------------------------------------------------------------------------

export const saveGameCodec: Codec<SaveGame> = obj<SaveGame>()({
  version: str as Codec<SaveGame["version"]>,
  createdAtISO: str,
  lastSavedAtISO: str,
  ruleset: obj<SaveGame["ruleset"]>()({
    banzukeAlgorithm: enumOf(["slot_fill_v1"] as const),
    kimariteRegistryVersion: str,
  }),
  world: opaque(),
  saveSlotName: optStr,
  playTimeMinutes: optNum,
});
