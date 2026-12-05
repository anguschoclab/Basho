import { describe, expect, it } from "vitest";
import { findFiles, readRepoFile, SRC } from "@tests/helpers/fsScan";
import {
  RIKISHI_IDENTITY_COVERAGE_MANIFEST,
  type RikishiIdentityManifestEntry,
} from "./rikishiIdentityCoverageManifest";

const TSX_FILES = findFiles(SRC, { exts: [".tsx"] }).filter(
  (path) => path.includes("/src/components/") || path.includes("/src/pages/")
);

function rel(path: string): string {
  return path.slice(path.indexOf("src/"));
}

function isHighSignalRikishiIdentityFile(source: string): boolean {
  return (
    source.includes("RikishiName") ||
    (source.includes("SumoAvatar") && source.includes("shikona")) ||
    (source.includes("rikishiId") && (source.includes("shikona") || source.includes("SumoAvatar")))
  );
}

function hasApprovedIdentityMechanism(source: string): boolean {
  return [
    "RikishiAvatarLink",
    "RikishiIdentityLink",
    "RikishiLink",
    "RikishiName",
  ].some((token) => source.includes(token));
}

function hasAvatarIdentityMechanism(source: string): boolean {
  return source.includes("RikishiAvatarLink") || source.includes("RikishiIdentityLink");
}

function selectBlocks(source: string): string[] {
  return [...source.matchAll(/<SelectItem\b[\s\S]*?<\/SelectItem>/g)].map((match) => match[0]);
}

describe("rikishi identity coverage audit", () => {
  it("classifies every high-signal rikishi identity surface", () => {
    const unclassified = TSX_FILES.map(rel)
      .filter((file) => isHighSignalRikishiIdentityFile(readRepoFile(file)))
      .filter((file) => !(file in RIKISHI_IDENTITY_COVERAGE_MANIFEST));

    expect(unclassified).toEqual([]);
  });

  it("has no stale manifest entries", () => {
    const missing = Object.keys(RIKISHI_IDENTITY_COVERAGE_MANIFEST).filter(
      (file) => file !== "src/components/shared/RikishiEntityLink.tsx" && !readRepoFile(file)
    );
    expect(missing).toEqual([]);
  });

  it("target surfaces use approved rikishi identity mechanisms", () => {
    const failures: string[] = [];

    for (const [file, entry] of Object.entries(RIKISHI_IDENTITY_COVERAGE_MANIFEST) as Array<
      [string, RikishiIdentityManifestEntry]
    >) {
      if (entry.classification !== "target") continue;
      const source = readRepoFile(file);
      if (!source) {
        failures.push(`${file}: missing implementation file`);
        continue;
      }

      if (file === "src/components/layout/page-shell/ProgressRow.tsx") {
        if (!/identity\??\s*:/.test(source) && !source.includes("identity?")) {
          failures.push(`${file}: generic identity slot is missing`);
        }
        continue;
      }

      if (file === "src/components/training/WeightJourneysSection.tsx") {
        if (!/rikishiId=|id=\{r\.id\}|id=\{rikishi\.id\}/.test(source)) {
          failures.push(`${file}: does not pass a rikishi id into WeightJourneyCard`);
        }
        continue;
      }

      if (file === "src/components/basho/BoutCard.tsx") {
        if (!source.includes("RikishiSide")) {
          failures.push(`${file}: does not delegate identity rendering to RikishiSide`);
        }
        continue;
      }

      if (!hasApprovedIdentityMechanism(source)) {
        failures.push(`${file}: no approved rikishi link mechanism`);
        continue;
      }

      if (
        source.includes("SumoAvatar") &&
        entry.requiresAvatarLink !== false &&
        !hasAvatarIdentityMechanism(source)
      ) {
        failures.push(`${file}: renders SumoAvatar without an avatar identity link`);
      }

      if (file === "src/components/shared/ClickableName.tsx" && !source.includes("RikishiLink")) {
        failures.push(`${file}: RikishiName does not delegate to the shared rikishi primitive`);
      }
    }

    expect(failures).toEqual([]);
  });

  it("keeps rikishi links out of transient Radix select option text", () => {
    const violations: string[] = [];
    for (const [file, entry] of Object.entries(RIKISHI_IDENTITY_COVERAGE_MANIFEST)) {
      if (entry.classification !== "target") continue;
      const source = readRepoFile(file);
      for (const block of selectBlocks(source)) {
        if (/Rikishi(?:Avatar|Identity)?Link|RikishiName/.test(block)) violations.push(file);
      }
    }
    expect([...new Set(violations)]).toEqual([]);
  });

  it("every target has an explicit coverage mapping", () => {
    const missingCoverage = Object.entries(RIKISHI_IDENTITY_COVERAGE_MANIFEST)
      .filter(([, entry]) => entry.classification === "target" && !entry.coverage)
      .map(([file]) => file);
    expect(missingCoverage).toEqual([]);
  });
});
