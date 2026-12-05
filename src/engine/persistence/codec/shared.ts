// codec/shared.ts
// =======================================================
// Shared small codecs — domain enums and reused nested shapes.
// Enum value lists are declared explicitly (they are the schema); type
// evolution surfaces as codec compile errors through the entity specs.
// =======================================================

import { bool, enumOf, num, obj, opt, str } from "@/engine/persistence/codec/core";
import type { CivilDate } from "@/engine/calendar/civilDate";
import type { Division, Rank, Side } from "@/engine/types/banzuke";
import type { Style } from "@/engine/types/combat";
import type { DietRegimen } from "@/engine/types/economy";
import type { CombatArchetype } from "@/engine/types/combat";

export const civilDateCodec = obj<CivilDate>()({
  year: num,
  month: num,
  day: num,
});

export const rankCodec = enumOf<Rank>([
  "yokozuna",
  "ozeki",
  "sekiwake",
  "komusubi",
  "maegashira",
  "juryo",
  "makushita",
  "sandanme",
  "jonidan",
  "jonokuchi",
]);

export const divisionCodec = enumOf<Division>([
  "makuuchi",
  "juryo",
  "makushita",
  "sandanme",
  "jonidan",
  "jonokuchi",
]);

export const sideCodec = enumOf<Side>(["east", "west"]);

export const styleCodec = enumOf<Style>(["oshi", "yotsu", "hybrid"]);

export const dietCodec = enumOf<DietRegimen>(["austerity", "maintenance", "heavy_bulk", "premium"]);

export const archetypeCodec = enumOf<CombatArchetype>([
  "oshi",
  "yotsu",
  "trickster",
  "speedster",
  "hybrid",
  "giant",
  "tsuppari",
  "defensive",
]);

export const bashoNameCodec = enumOf<
  "hatsu" | "haru" | "natsu" | "nagoya" | "aki" | "kyushu"
>(["hatsu", "haru", "natsu", "nagoya", "aki", "kyushu"]);

/** { wins, losses } pair reused across record-keeping shapes. */
export const winLossCodec = obj<{ wins: number; losses: number }>()({
  wins: num,
  losses: num,
});

/** { success, fail } pair used by archetype evidence. */
export const successFailCodec = obj<{ success: number; fail: number }>()({
  success: num,
  fail: num,
});

/** Optional-string convenience — extremely common in entity metadata. */
export const optStr = opt(str);
export const optNum = opt(num);
export const optBool = opt(bool);
