import { type BoutResult, type BashoResult } from "@/engine/types/basho";
import type { AlmanacSnapshot } from "@/engine/almanac/types";
import type { Rikishi } from "@/engine/types/rikishi";
import { OPFSFileSystem } from "@/engine/persistence/storage/OPFSFileSystem";
import { warn, error } from "@/engine/utils/Logger";
import { destr } from "destr";

// Type guards to ensure parsed JSON matches the expected structure.
// This prevents injection of arbitrary primitive types or malicious objects.
function validateBoutLog(data: unknown): BoutResult | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const obj = data as Record<string, unknown>;

  const requiredStringProps = [
    "boutId",
    "winner",
    "winnerRikishiId",
    "loserRikishiId",
    "kimarite",
    "kimariteName",
    "stance",
    "tachiaiWinner",
  ];
  for (const prop of requiredStringProps) {
    if (typeof obj[prop] !== "string") {
      warn(`Invalid BoutResult: missing or invalid string property '${prop}'`, "OPFS Validation");
      return null;
    }
  }

  if (typeof obj.duration !== "number") {
    warn("Invalid BoutResult: missing or invalid number property 'duration'", "OPFS Validation");
    return null;
  }

  if (typeof obj.upset !== "boolean") {
    warn("Invalid BoutResult: missing or invalid boolean property 'upset'", "OPFS Validation");
    return null;
  }

  // Arrays are optional but if present must be arrays
  if (obj.pbpLines !== undefined && !Array.isArray(obj.pbpLines)) {
    warn("Invalid BoutResult: pbpLines must be an array", "OPFS Validation");
    return null;
  }

  return data as BoutResult;
}

function validateAwards(data: unknown): BashoResult[] {
  if (!Array.isArray(data)) {
    warn("Invalid Awards: data is not an array", "OPFS Validation");
    return [];
  }
  for (const item of data) {
    if (!item || typeof item !== "object") return [];
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== "string" ||
      typeof obj.year !== "number" ||
      typeof obj.bashoNumber !== "number"
    ) {
      warn("Invalid Awards: array contains invalid BashoResult objects", "OPFS Validation");
      return [];
    }
  }
  return data as BashoResult[];
}

function validateAlmanacSnapshot(data: unknown): AlmanacSnapshot | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const obj = data as Record<string, unknown>;
  if (
    typeof obj.year !== "number" ||
    typeof obj.bashoNumber !== "number" ||
    typeof obj.bashoName !== "string" ||
    !obj.makuuchiSummary ||
    typeof obj.makuuchiSummary !== "object"
  ) {
    warn("Invalid AlmanacSnapshot: missing or invalid core properties", "OPFS Validation");
    return null;
  }

  return data as AlmanacSnapshot;
}

function validateRikishiRecord(data: unknown): Rikishi | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const obj = data as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.shikona !== "string") {
    warn("Invalid Rikishi record: missing or invalid 'id' or 'shikona'", "OPFS Validation");
    return null;
  }

  return data as Rikishi;
}

/**
 * OPFS Archival System
 * * Handles the "Cold Storage" of the engine. Huge payloads like Play-By-Play arrays
 * and Markdown blobs are saved directly to the browser's local sandbox filesystem.
 * This keeps IndexedDB and our Zustand active state highly performant.
 */

// Write queue to prevent concurrent writes to the same file
const writeQueue = new Map<string, Promise<unknown>>();

async function enqueueWrite<T>(key: string, operation: () => Promise<T>): Promise<T> {
  // Get any pending write for this key
  const pending = writeQueue.get(key);

  // Chain after pending write, or start new
  const current = pending?.then(operation, operation) ?? operation();

  // Store in queue
  writeQueue.set(key, current);

  try {
    const result = await current;
    return result;
  } finally {
    // Clean up queue only if our operation is still the pending one
    if (writeQueue.get(key) === current) {
      writeQueue.delete(key);
    }
  }
}

export class ArchiveConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArchiveConflictError";
  }
}

export interface ArchiveService {
  isSupported: () => boolean;
  archiveBoutLog: (season: number, boutId: string, logData: unknown) => Promise<void>;
  retrieveBoutLog: (season: number, boutId: string) => Promise<BoutResult | null>;
  archiveGazette: (season: number, week: number, markdown: string) => Promise<void>;
  retrieveGazette: (season: number, week: number) => Promise<string | null>;
  getArchivedBoutIdsForSeason: (season: number) => Promise<string[]>;
  archiveAwards: (season: number, awards: BashoResult[]) => Promise<void>;
  retrieveAwards: (season: number) => Promise<BashoResult[]>;
  archiveBanzuke: (season: number, bashoNumber: number, snapshot: AlmanacSnapshot) => Promise<void>;
  retrieveBanzuke: (season: number, bashoNumber: number) => Promise<AlmanacSnapshot | null>;
  archiveFullRikishiRecord: (rikishiId: string, rikishi: Rikishi) => Promise<void>;
  retrieveFullRikishiRecord: (rikishiId: string) => Promise<Rikishi | null>;
  /** D27-R1 — durable events aged out of the hot log, grouped by source year.
   *  Writes merge-dedupe by event id: reloading a pre-aging save can re-run
   *  the year-end pass over overlapping input, and re-archival must not lose
   *  the earlier batch. */
  archiveEvents: (season: number, events: import("@/engine/types/events").EngineEvent[]) => Promise<void>;
  retrieveEvents: (season: number) => Promise<import("@/engine/types/events").EngineEvent[]>;
}

export class OPFSArchiveService extends OPFSFileSystem implements ArchiveService {
  // --- BOUTS ---

  public async archiveBoutLog(season: number, boutId: string, logData: unknown): Promise<void> {
    // Use write queue to prevent concurrent writes to the same file
    const writeKey = `bout:${season}:${boutId}`;
    await enqueueWrite(writeKey, async () => {
      let dir: FileSystemDirectoryHandle | null;
      try {
        dir = await this.getDirectoryPath([`season_${season}`, "bouts"], { throwOnError: true });
      } catch (e) {
        this.handleQuotaError(e);
        return;
      }
      if (!dir) return;

      const fileName = `${boutId}.json`;

      // Overwrite Protection (Append-Only Enforcement)
      try {
        await dir.getFileHandle(fileName, { create: false });
        // If the above line DOES NOT throw, the file exists.
        throw new ArchiveConflictError(
          `Bout log ${boutId} already exists in season ${season}. History is immutable.`
        );
      } catch (e: unknown) {
        if (e instanceof ArchiveConflictError) throw e;
        if ((e instanceof Error || e instanceof DOMException) && e.name !== "NotFoundError")
          throw e; // Bubble up unexpected errors
      }

      // File does not exist, safe to write.
      try {
        const fileHandle = await dir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(logData));
        await writable.close();
      } catch (e) {
        this.handleQuotaError(e);
      }
    });
  }

  public async retrieveBoutLog(season: number, boutId: string): Promise<BoutResult | null> {
    const dir = await this.getDirectoryPath([`season_${season}`, "bouts"]);
    if (!dir) return null;

    try {
      const fileHandle = await dir.getFileHandle(`${boutId}.json`, {
        create: false,
      });
      const file = await fileHandle.getFile();
      const contents = await file.text();
      const parsed = destr<unknown>(contents, { strict: true });
      return validateBoutLog(parsed);
    } catch (e: unknown) {
      if ((e instanceof Error || e instanceof DOMException) && e.name === "NotFoundError")
        return null; // Graceful degradation for missing logs
      error(
        `Error reading bout log ${boutId}: ${e instanceof Error ? e.message : String(e)}`,
        "OPFS"
      );
      return null;
    }
  }

  public async getArchivedBoutIdsForSeason(season: number): Promise<string[]> {
    const dir = await this.getDirectoryPath([`season_${season}`, "bouts"]);
    if (!dir) return [];

    const ids: string[] = [];
    try {
      // Async iteration over directory handles with concurrent chunking for performance
      const iterator = dir.values();
      const CHUNK_SIZE = 100;
      let isDone = false;

      while (!isDone) {
        const promises: Promise<IteratorResult<FileSystemHandle>>[] = [];
        for (let i = 0; i < CHUNK_SIZE; i++) {
          promises.push(iterator.next());
        }

        const results = await Promise.all(promises);
        for (const res of results) {
          if (res.done) {
            isDone = true;
            break;
          }
          const entry = res.value;
          if (entry.kind === "file" && entry.name.endsWith(".json")) {
            ids.push(entry.name.replace(".json", ""));
          }
        }
      }
    } catch (e) {
      // A missing season directory is a normal cache miss, not an error.
      if ((e instanceof Error || e instanceof DOMException) && e.name === "NotFoundError")
        return ids;
      error(
        `Error listing bouts for season ${season}: ${e instanceof Error ? e.message : String(e)}`,
        "OPFS"
      );
    }
    return ids;
  }

  // --- GAZETTES ---

  public async archiveGazette(season: number, week: number, markdown: string): Promise<void> {
    let dir: FileSystemDirectoryHandle | null;
    try {
      dir = await this.getDirectoryPath([`season_${season}`, "gazettes"], { throwOnError: true });
    } catch (e) {
      this.handleQuotaError(e);
      return;
    }
    if (!dir) return;

    try {
      const fileHandle = await dir.getFileHandle(`week_${week}.md`, {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(markdown);
      await writable.close();
    } catch (e) {
      this.handleQuotaError(e);
    }
  }

  public async retrieveGazette(season: number, week: number): Promise<string | null> {
    const dir = await this.getDirectoryPath([`season_${season}`, "gazettes"]);
    if (!dir) return null;

    try {
      const fileHandle = await dir.getFileHandle(`week_${week}.md`, {
        create: false,
      });
      const file = await fileHandle.getFile();
      return await file.text();
    } catch (e: unknown) {
      if ((e instanceof Error || e instanceof DOMException) && e.name === "NotFoundError")
        return null;
      error(
        `Error reading gazette S${season}W${week}: ${e instanceof Error ? e.message : String(e)}`,
        "OPFS"
      );
      return null;
    }
  }

  // --- AWARDS ---

  public async archiveAwards(season: number, awards: BashoResult[]): Promise<void> {
    let dir: FileSystemDirectoryHandle | null;
    try {
      dir = await this.getDirectoryPath([`season_${season}`], { throwOnError: true });
    } catch (e) {
      this.handleQuotaError(e);
      return;
    }
    if (!dir) return;

    try {
      const fileHandle = await dir.getFileHandle("awards.json", {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(JSON.stringify(awards));
      await writable.close();
    } catch (e) {
      this.handleQuotaError(e);
    }
  }

  public async retrieveAwards(season: number): Promise<BashoResult[]> {
    const dir = await this.getDirectoryPath([`season_${season}`]);
    if (!dir) return [];

    try {
      const fileHandle = await dir.getFileHandle("awards.json", {
        create: false,
      });
      const file = await fileHandle.getFile();
      const contents = await file.text();
      const parsed = destr<unknown>(contents, { strict: true });
      return validateAwards(parsed);
    } catch {
      return [];
    }
  }

  // --- DURABLE EVENTS (D27-R1) ---

  public async archiveEvents(
    season: number,
    events: import("@/engine/types/events").EngineEvent[]
  ): Promise<void> {
    const writeKey = `events:${season}`;
    await enqueueWrite(writeKey, async () => {
      let dir: FileSystemDirectoryHandle | null;
      try {
        dir = await this.getDirectoryPath([`season_${season}`], { throwOnError: true });
      } catch (e) {
        this.handleQuotaError(e);
        return;
      }
      if (!dir) return;

      try {
        // Merge-dedupe by event id — a reloaded pre-aging save can re-archive
        // overlapping batches for the same source year.
        const existing = await this.retrieveEvents(season);
        const seen = new Set(existing.map((e) => e.id));
        const merged = [...existing, ...events.filter((e) => !seen.has(e.id))];

        const fileHandle = await dir.getFileHandle("events.json", {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(merged));
        await writable.close();
      } catch (e) {
        this.handleQuotaError(e);
      }
    });
  }

  public async retrieveEvents(
    season: number
  ): Promise<import("@/engine/types/events").EngineEvent[]> {
    const dir = await this.getDirectoryPath([`season_${season}`]);
    if (!dir) return [];

    try {
      const fileHandle = await dir.getFileHandle("events.json", {
        create: false,
      });
      const file = await fileHandle.getFile();
      const contents = await file.text();
      const parsed = destr<import("@/engine/types/events").EngineEvent[]>(contents, {
        strict: true,
      });
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  // --- BANZUKE ---

  public async archiveBanzuke(
    season: number,
    bashoNumber: number,
    snapshot: AlmanacSnapshot
  ): Promise<void> {
    let dir: FileSystemDirectoryHandle | null;
    try {
      dir = await this.getDirectoryPath([`season_${season}`, "banzuke"], { throwOnError: true });
    } catch (e) {
      this.handleQuotaError(e);
      return;
    }
    if (!dir) return;

    try {
      const fileHandle = await dir.getFileHandle(`basho_${bashoNumber}.json`, {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(JSON.stringify(snapshot));
      await writable.close();
    } catch (e) {
      this.handleQuotaError(e);
    }
  }

  public async retrieveBanzuke(
    season: number,
    bashoNumber: number
  ): Promise<AlmanacSnapshot | null> {
    const dir = await this.getDirectoryPath([`season_${season}`, "banzuke"]);
    if (!dir) return null;

    try {
      const fileHandle = await dir.getFileHandle(`basho_${bashoNumber}.json`, {
        create: false,
      });
      const file = await fileHandle.getFile();
      const contents = await file.text();
      const parsed = destr<unknown>(contents, { strict: true });
      return validateAlmanacSnapshot(parsed);
    } catch {
      return null;
    }
  }

  // --- FULL RIKISHI RECORDS (cold storage for retired rikishi) ---

  public async archiveFullRikishiRecord(rikishiId: string, rikishi: Rikishi): Promise<void> {
    // Validate input
    if (!rikishi || typeof rikishi !== "object") {
      warn("archiveFullRikishiRecord: invalid rikishi (not an object)", "OPFS");
      return;
    }
    if (typeof rikishi.id !== "string" || typeof rikishi.shikona !== "string") {
      warn("archiveFullRikishiRecord: invalid rikishi (missing id or shikona)", "OPFS");
      return;
    }

    let dir: FileSystemDirectoryHandle | null;
    try {
      dir = await this.getDirectoryPath(["rikishi", rikishiId], { throwOnError: true });
    } catch (e) {
      this.handleQuotaError(e);
      return;
    }
    if (!dir) return;

    try {
      const fileHandle = await dir.getFileHandle("full_record.json", {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(JSON.stringify(rikishi));
      await writable.close();
    } catch (e) {
      this.handleQuotaError(e);
    }
  }

  public async retrieveFullRikishiRecord(rikishiId: string): Promise<Rikishi | null> {
    const dir = await this.getDirectoryPath(["rikishi", rikishiId]);
    if (!dir) return null;

    try {
      const fileHandle = await dir.getFileHandle("full_record.json", {
        create: false,
      });
      const file = await fileHandle.getFile();
      const contents = await file.text();
      const parsed = destr<unknown>(contents, { strict: true });
      return validateRikishiRecord(parsed);
    } catch (e: unknown) {
      if ((e instanceof Error || e instanceof DOMException) && e.name === "NotFoundError")
        return null;
      error(
        `Error reading rikishi record ${rikishiId}: ${e instanceof Error ? e.message : String(e)}`,
        "OPFS"
      );
      return null;
    }
  }
}

export const opfsArchiveService = new OPFSArchiveService();
