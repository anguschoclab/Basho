// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { opfsArchiveService } from "@/engine/persistence/storage/opfsArchive";
import { resetMockFileSystem } from "@tests/setup/index";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

describe("Cold-storage archive: archiveFullRikishiRecord / retrieveFullRikishiRecord (OPFS)", () => {
  beforeEach(() => {
    resetMockFileSystem();
    opfsArchiveService.clearCache();
    vi.restoreAllMocks();
  });

  it("archiveFullRikishiRecord writes to OPFS and retrieveFullRikishiRecord reads back", async () => {
    const rikishi = createRikishiFixture("r-archive-1", {
      shikona: "Legendary Yokozuna",
      careerWins: 500,
      careerLosses: 200,
    });

    await opfsArchiveService.archiveFullRikishiRecord("r-archive-1", rikishi);
    const retrieved = await opfsArchiveService.retrieveFullRikishiRecord("r-archive-1");

    expect(retrieved).not.toBeNull();
    expect(retrieved!.id).toBe("r-archive-1");
    expect(retrieved!.shikona).toBe("Legendary Yokozuna");
    expect(retrieved!.careerWins).toBe(500);
    expect(retrieved!.careerLosses).toBe(200);
  });

  it("retrieveFullRikishiRecord returns null for unknown id", async () => {
    const retrieved = await opfsArchiveService.retrieveFullRikishiRecord("r-ghost");
    expect(retrieved).toBeNull();
  });

  it("archiveFullRikishiRecord validates input is an object with id and shikona", async () => {
    // Invalid: not an object
    await opfsArchiveService.archiveFullRikishiRecord(
      "r-bad",
      malformedInput<Rikishi>("not-an-object", "archive service must reject non-object payloads without throwing")
    );
    const retrieved = await opfsArchiveService.retrieveFullRikishiRecord("r-bad");
    expect(retrieved).toBeNull();

    // Invalid: missing shikona
    await opfsArchiveService.archiveFullRikishiRecord(
      "r-noshikona",
      malformedInput<Rikishi>({ id: "r-noshikona" }, "archive service must reject payloads missing shikona")
    );
    const retrieved2 = await opfsArchiveService.retrieveFullRikishiRecord("r-noshikona");
    expect(retrieved2).toBeNull();
  });

  it("retrieveFullRikishiRecord validates returned data has id and shikona", async () => {
    // Write corrupted data directly to mock filesystem
    const root =
      await navigator.storage.getDirectory();
    const rikishiDir = await root.getDirectoryHandle("rikishi", { create: true });
    const specificDir = await rikishiDir.getDirectoryHandle("r-corrupt", { create: true });
    const fileHandle = await specificDir.getFileHandle("full_record.json", { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify({ foo: "bar" })); // Missing id and shikona
    await writable.close();

    const retrieved = await opfsArchiveService.retrieveFullRikishiRecord("r-corrupt");
    expect(retrieved).toBeNull();
  });

  it("writes to the correct OPFS path: rikishi/{id}/full_record.json", async () => {
    const rikishi = createRikishiFixture("r-path-test");
    await opfsArchiveService.archiveFullRikishiRecord("r-path-test", rikishi);

    const root =
      await navigator.storage.getDirectory();
    const rikishiDir = await root.getDirectoryHandle("rikishi");
    const specificDir = await rikishiDir.getDirectoryHandle("r-path-test");
    const fileHandle = await specificDir.getFileHandle("full_record.json");

    expect(typeof fileHandle).toBe("object");
    const file = await fileHandle.getFile();
    const content = await file.text();
    const parsed = JSON.parse(content);
    expect(parsed.id).toBe("r-path-test");
  });
});
