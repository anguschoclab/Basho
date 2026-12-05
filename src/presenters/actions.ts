/**
 * presenters/actions.ts — UI intentions with side effects.
 *
 * INTENTIONAL MODULE (Wave 7): the write-side counterpart to reads.ts —
 * save-slot operations and the typed command channel. UI dispatches
 * intentions; it never mutates world state directly. Engine commands proper
 * flow through `useGameStore((s) => s.sendCommand)` — this module is the
 * sanctioned home for non-command UI operations (persistence, export).
 */

export { deleteSave, exportSave, importSave } from "@/engine/persistence/saveload";
