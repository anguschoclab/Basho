/**
 * presenters/utils.ts — generic utilities UI surfaces legitimately share.
 *
 * INTENTIONAL MODULE (Wave 7): domain-agnostic helpers — collection
 * conversion, math clamps, logging. No engine semantics, no world reads.
 */

export { clamp } from "@/engine/utils/math";
export { toIdMap, toKeyedMap } from "@/engine/utils/collections";
export { error, warn } from "@/engine/utils/Logger";
export { EntityCollection } from "@/engine/core/EntityCollection";
