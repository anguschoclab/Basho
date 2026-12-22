import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

/**
 * D4 worker-bundle lever: the @nhatnguyet bazi/lunar libraries reach their
 * calculation surface (castBaZi, toLunar, solarTerms — the only engine uses)
 * through `export *` barrel chains that also pull in their SVG chart renderer
 * (ve-svg.js) and prose text renderer (van-ban.js). Rolldown does not
 * tree-shake unused star-re-exported modules even when declared
 * side-effect-free (verified 2026-12-22 with an isolated repro), and the
 * packages' exports maps block deep imports, so the two render modules are
 * redirected to tripwire stubs instead. Nothing in the engine calls them;
 * if that ever changes the stub throws at runtime. Verified: worker bundle
 * −12,656 bytes, determinism year-horizon byte-identical, uranai/calendar
 * suites green.
 *
 * Build-system traps this avoids (both verified):
 *  - vite worker builds do NOT inherit the main plugins array — the plugin
 *    must be returned from worker.plugins() or the worker pass silently
 *    bundles the real render modules while the main pass is clean.
 *  - vite resolve.alias with regex keys mangles relative specifiers
 *    (the replacement is treated as a package-root-relative path); a
 *    resolveId hook is the correct mechanism.
 */
function nhatnguyetRenderStubPlugin() {
  const stubPath = fileURLToPath(
    new URL("./src/engine/vendor/nhatnguyetRenderStubs.ts", import.meta.url)
  );
  return {
    name: "nhatnguyet-render-stub",
    enforce: "pre" as const,
    resolveId(source: string) {
      if (source.endsWith("ve-svg.js") || source.endsWith("van-ban.js")) {
        return stubPath;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    babel({
      presets: [reactCompilerPreset({ target: "19" })],
      include: /\.(jsx|tsx)$/,
    }),
    tailwindcss(),
    nhatnguyetRenderStubPlugin(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  worker: {
    format: "es",
    // Worker bundling is a separate rolldown pass that does not inherit the
    // main plugins array — the render-stub plugin must be re-registered here
    // or the worker bundle silently keeps the real render modules.
    plugins: () => [nhatnguyetRenderStubPlugin()],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("/react/") ||
              id.includes("/react-dom/") ||
              id.includes("/react-is/") ||
              id.includes("/scheduler/")
            )
              return "vendor-react";
            if (id.includes("@tanstack/react-router")) return "vendor-router";
            if (id.includes("recharts") || id.includes("react-smooth") || id.includes("victory"))
              return "vendor-recharts";
            if (id.includes("framer-motion")) return "vendor-framer";
            if (id.includes("lucide-react")) return "vendor-lucide";
            if (id.includes("@radix-ui")) return "vendor-radix";
            return;
          }
          if (id.includes("/src/engine/tick/")) return "engine-tick";
          if (
            id.match(
              /\/src\/engine\/(basho|bookmark|economy|generation|governance|health|history|keshoMawashi|legacy|media|officials|recruitment|training|tutorial|welfare|worldCircuit)\//
            )
          )
            return "engine-systems";
          if (id.includes("/src/engine/bout/boutNarrative")) return "engine-bout-narrative";
          if (id.includes("/src/engine/bout/physics/")) return "engine-bout-physics";
          if (
            id.includes("/src/engine/bout/boutResolver") ||
            id.includes("/src/engine/bout/boutPhysics") ||
            id.includes("/src/engine/bout/boutPhaseLoop") ||
            id.includes("/src/engine/bout/boutSpatial") ||
            id.includes("/src/engine/bout/boutGrip") ||
            id.includes("/src/engine/bout/BoutAI") ||
            id.includes("/src/engine/bout/tacticProfiles")
          )
            return "engine-bout-core";
          if (id.includes("/src/engine/bout/") || id.includes("/src/engine/banzuke/"))
            return "engine-bout-support";
          if (id.includes("/src/engine/npc/")) return "engine-npc";
          if (id.includes("/src/engine/bard/") || id.includes("/src/engine/narrative"))
            return "engine-narrative";
          if (id.includes("/src/engine/")) return "engine-core";
          if (id.includes("/src/state/")) return "game-state";
          if (id.includes("/src/components/ui/") || id.includes("/src/components/avatar/"))
            return "ui-primitives";
          if (
            id.match(
              /\/src\/components\/(basho|banzuke|governance|stable|economy|ceremony|menu|kesho|training|scouting|recruitment|rikishi|history|media|shared|app-shell)\//
            )
          )
            return "ui-game";
          if (id.includes("/src/components/dashboard/") || id.includes("/src/components/layout/"))
            return "ui-layout";
          if (id.includes("/src/components/")) return "ui-features";
          if (id.includes("/src/presenters/")) return "presenters";
          if (id.includes("/src/state/stores/")) return "store";
          if (id.includes("/src/lib/")) return "utils";
          if (id.includes("/src/constants/")) return "constants";
          if (id.includes("/src/pages/")) {
            const match = id.match(/\/src\/pages\/([^/]+)\./);
            if (match) return `page-${match[1]}`;
          }
          return "misc";
        },
      },
    },
  },
});
