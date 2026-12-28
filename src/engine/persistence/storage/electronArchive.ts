// electronArchive.ts
// =======================================================
// Electron file storage implementation of ArchiveService
//
// This replaces OPFS for Electron builds, using the native
// file system via IPC for storing bout logs, gazettes, awards, etc.
// =======================================================

import type { ArchiveService } from "@/engine/persistence/storage/opfsArchive";
import { type BoutResult, type BashoResult } from "@/engine/types/basho";
import type { AlmanacSnapshot } from "@/engine/almanac/types";
import type { Rikishi } from "@/engine/types/rikishi";
import { destr } from "destr";
import { warn, error } from "@/engine/utils/Logger";

/**
 * ElectronArchiveService — file system-based archive service for Electron.
 * Falls back to OPFS for web builds.
 */
export class ElectronArchiveService implements ArchiveService {
  private isElectron: boolean;
  private baseDir: string = "";

  private getElectronAPI() {
    if (!window.electronCustom) throw new Error("Electron API not available");
    return window.electronCustom;
  }

  constructor() {
    this.isElectron = typeof window !== "undefined" && window.__ELECTRON__ === true;

    if (this.isElectron && window.electronCustom?.appPath) {
      // Get app data path for storage
      void this.initBaseDir();
    }
  }

  public isSupported(): boolean {
    return this.isElectron;
  }

  private async initBaseDir(): Promise<void> {
    if (!this.isElectron) return;

    try {
      const api = this.getElectronAPI();
      const appDataPath = await api.appPath.getPath("userData");
      // Note: This paths strictly aligns with the allowedBaseDir path
      // validation logic in the main process (electron/main.ts)
      this.baseDir = `${appDataPath}/archives`;

      // Create base directory
      await api.fs.mkdir(this.baseDir, true);
    } catch (err) {
      error("Failed to initialize archive directory", "ElectronArchive", err);
    }
  }

  private async ensureDir(dirPath: string): Promise<void> {
    if (!this.isElectron) return;

    const fullPath = `${this.baseDir}/${dirPath}`;
    await this.getElectronAPI().fs.mkdir(fullPath, true);
  }

  public async archiveBoutLog(season: number, boutId: string, logData: unknown): Promise<void> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return;
    }

    try {
      const dirPath = `season_${season}/bouts`;
      await this.ensureDir(dirPath);

      const filePath = `${this.baseDir}/${dirPath}/${boutId}.json`;
      const content = JSON.stringify(logData, null, 2);
      await this.getElectronAPI().fs.writeFile(filePath, content);
    } catch (err) {
      error(
        `Failed to archive bout log for season ${season}, bout ${boutId}`,
        "ElectronArchive",
        err
      );
    }
  }

  public async retrieveBoutLog(season: number, boutId: string): Promise<BoutResult | null> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return null;
    }

    try {
      const filePath = `${this.baseDir}/season_${season}/bouts/${boutId}.json`;
      const content = await this.getElectronAPI().fs.readFile(filePath);

      if (content) {
        return destr<BoutResult>(content);
      }
      return null;
    } catch (err) {
      error(
        `Failed to retrieve bout log for season ${season}, bout ${boutId}`,
        "ElectronArchive",
        err
      );
      return null;
    }
  }

  public async archiveGazette(season: number, week: number, markdown: string): Promise<void> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return;
    }

    try {
      const dirPath = `season_${season}/gazettes`;
      await this.ensureDir(dirPath);

      const filePath = `${this.baseDir}/${dirPath}/${week}.md`;
      await this.getElectronAPI().fs.writeFile(filePath, markdown);
    } catch (err) {
      error(`Failed to archive gazette for season ${season}, week ${week}`, "ElectronArchive", err);
    }
  }

  public async retrieveGazette(season: number, week: number): Promise<string | null> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return null;
    }

    try {
      const filePath = `${this.baseDir}/season_${season}/gazettes/${week}.md`;
      const content = await this.getElectronAPI().fs.readFile(filePath);
      return content;
    } catch (err) {
      error(
        `Failed to retrieve gazette for season ${season}, week ${week}`,
        "ElectronArchive",
        err
      );
      return null;
    }
  }

  public async getArchivedBoutIdsForSeason(season: number): Promise<string[]> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return [];
    }

    try {
      const dirPath = `${this.baseDir}/season_${season}/bouts`;
      const files = await this.getElectronAPI().fs.readDir(dirPath);

      // Remove .json extension
      return files.map((file: string) => file.replace(".json", ""));
    } catch (err) {
      error(`Failed to get archived bout IDs for season ${season}`, "ElectronArchive", err);
      return [];
    }
  }

  public async archiveAwards(season: number, awards: BashoResult[]): Promise<void> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return;
    }

    try {
      const dirPath = `season_${season}/awards`;
      await this.ensureDir(dirPath);

      const filePath = `${this.baseDir}/${dirPath}/awards.json`;
      const content = JSON.stringify(awards, null, 2);
      await this.getElectronAPI().fs.writeFile(filePath, content);
    } catch (err) {
      error(`Failed to archive awards for season ${season}`, "ElectronArchive", err);
    }
  }

  public async retrieveAwards(season: number): Promise<BashoResult[]> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return [];
    }

    try {
      const filePath = `${this.baseDir}/season_${season}/awards/awards.json`;
      const content = await this.getElectronAPI().fs.readFile(filePath);

      if (content) {
        return destr<BashoResult[]>(content);
      }
      return [];
    } catch (err) {
      error(`Failed to retrieve awards for season ${season}`, "ElectronArchive", err);
      return [];
    }
  }

  public async archiveEvents(
    season: number,
    events: import("@/engine/types/events").EngineEvent[]
  ): Promise<void> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return;
    }

    try {
      const dirPath = `season_${season}/events`;
      await this.ensureDir(dirPath);

      // Merge-dedupe by event id — a reloaded pre-aging save can re-archive
      // overlapping batches for the same source year.
      const existing = await this.retrieveEvents(season);
      const seen = new Set(existing.map((e) => e.id));
      const merged = [...existing, ...events.filter((e) => !seen.has(e.id))];

      const filePath = `${this.baseDir}/${dirPath}/events.json`;
      const content = JSON.stringify(merged);
      await this.getElectronAPI().fs.writeFile(filePath, content);
    } catch (err) {
      error(`Failed to archive events for season ${season}`, "ElectronArchive", err);
    }
  }

  public async retrieveEvents(
    season: number
  ): Promise<import("@/engine/types/events").EngineEvent[]> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return [];
    }

    try {
      const filePath = `${this.baseDir}/season_${season}/events/events.json`;
      const content = await this.getElectronAPI().fs.readFile(filePath);

      if (content) {
        const parsed = destr<import("@/engine/types/events").EngineEvent[]>(content);
        return Array.isArray(parsed) ? parsed : [];
      }
      return [];
    } catch (err) {
      error(`Failed to retrieve events for season ${season}`, "ElectronArchive", err);
      return [];
    }
  }

  public async archiveBanzuke(
    season: number,
    bashoNumber: number,
    snapshot: AlmanacSnapshot
  ): Promise<void> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return;
    }

    try {
      const dirPath = `season_${season}/banzuke`;
      await this.ensureDir(dirPath);

      const filePath = `${this.baseDir}/${dirPath}/${bashoNumber}.json`;
      const content = JSON.stringify(snapshot, null, 2);
      await this.getElectronAPI().fs.writeFile(filePath, content);
    } catch (err) {
      error(
        `Failed to archive banzuke for season ${season}, basho ${bashoNumber}`,
        "ElectronArchive",
        err
      );
    }
  }

  public async retrieveBanzuke(
    season: number,
    bashoNumber: number
  ): Promise<AlmanacSnapshot | null> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return null;
    }

    try {
      const filePath = `${this.baseDir}/season_${season}/banzuke/${bashoNumber}.json`;
      const content = await this.getElectronAPI().fs.readFile(filePath);

      if (content) {
        return destr<AlmanacSnapshot>(content);
      }
      return null;
    } catch (err) {
      error(
        `Failed to retrieve banzuke for season ${season}, basho ${bashoNumber}`,
        "ElectronArchive",
        err
      );
      return null;
    }
  }

  // --- FULL RIKISHI RECORDS (cold storage for retired rikishi) ---

  public async archiveFullRikishiRecord(rikishiId: string, rikishi: Rikishi): Promise<void> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return;
    }

    if (!rikishi || typeof rikishi !== "object") {
      warn("archiveFullRikishiRecord: invalid rikishi (not an object)", "ElectronArchive");
      return;
    }
    if (typeof rikishi.id !== "string" || typeof rikishi.shikona !== "string") {
      warn("archiveFullRikishiRecord: invalid rikishi (missing id or shikona)", "ElectronArchive");
      return;
    }

    try {
      const dirPath = `rikishi/${rikishiId}`;
      await this.ensureDir(dirPath);

      const filePath = `${this.baseDir}/${dirPath}/full_record.json`;
      const content = JSON.stringify(rikishi, null, 2);
      await this.getElectronAPI().fs.writeFile(filePath, content);
    } catch (err) {
      error(`Failed to archive full rikishi record for ${rikishiId}`, "ElectronArchive", err);
    }
  }

  public async retrieveFullRikishiRecord(rikishiId: string): Promise<Rikishi | null> {
    if (!this.isElectron) {
      warn("ElectronArchiveService not available in web build", "ElectronArchive");
      return null;
    }

    try {
      const filePath = `${this.baseDir}/rikishi/${rikishiId}/full_record.json`;
      const content = await this.getElectronAPI().fs.readFile(filePath);

      if (content) {
        const parsed = destr<unknown>(content);
        if (!parsed || typeof parsed !== "object") return null;
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.id !== "string" || typeof obj.shikona !== "string") {
          warn(
            "retrieveFullRikishiRecord: invalid record (missing id or shikona)",
            "ElectronArchive"
          );
          return null;
        }
        return parsed as Rikishi;
      }
      return null;
    } catch (err) {
      error(`Failed to retrieve full rikishi record for ${rikishiId}`, "ElectronArchive", err);
      return null;
    }
  }
}

export const electronArchiveService = new ElectronArchiveService();
