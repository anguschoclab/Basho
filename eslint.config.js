import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import reactCompiler from "eslint-plugin-react-compiler";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "node_modules",
      ".git",
      "coverage",
      "build",
      "out",
      "public",
      "resources",
      "*.lock",
      "*.config.*",
      "src/**/__audit_test__/**",
      // Stryker mutation sandboxes are gitignored scratch copies of the tree —
      // linting them breaks lint:commit for the entire time a probe exists
      // (parse errors: sandbox nests a second tsconfig root).
      ".stryker-tmp",
    ],
  },
  {
    // Upgraded to strict
    extends: [js.configs.recommended, ...tseslint.configs.strict],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      "react-compiler": reactCompiler,
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",

      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],

      "react-compiler/react-compiler": "warn",

      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "no-case-declarations": "error",

      "no-useless-assignment": "warn",
      "no-unassigned-vars": "warn",
      "preserve-caught-error": "warn",
    },
  },
  {
    /* ARCHITECTURAL BOUNDARY: ENGINE */
    files: ["src/engine/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message:
            "Do not use Math.random() in engine code. Use rngFromSeed/rngForWorld (src/engine/rng.ts).",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "../components/*",
                "../pages/*",
                "../hooks/*",
                "../state/*",
                "../presenters/*",
                "@/components/*",
                "@/pages/*",
                "@/hooks/*",
                "@/state/*",
                "@/presenters/*",
              ],
              message:
                "Engine code must not import from UI or React layers to maintain architectural boundaries.",
            },
          ],
        },
      ],
    },
  },
  {
    /* TEST FILES: allow non-null assertions for test mocks (no-explicit-any exemption removed in Phase 6 enforcement — real usage was driven to zero by the type-erasure closeout) */
    files: ["**/*.test.{ts,tsx}", "**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-non-null-asserted-optional-chain": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "no-useless-assignment": "off",
    },
  },
  {
    /* BARREL/ROUTE FILES: react-refresh doesn't apply to pure re-export or route config files */
    files: [
      "src/components/ui/index.ts",
      "src/components/ui/sidebar.tsx",
      "src/routes.tsx",
      "src/app/routes.tsx",
      // Test helpers export mock components alongside factory functions —
      // hot reload semantics don't apply outside the running app.
      "tests/helpers/**/*.{ts,tsx}",
    ],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    /* ARCHITECTURAL BOUNDARY: UI/PAGES */
    files: ["src/components/**/*.{ts,tsx}", "src/pages/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/engine/types/world", "**/engine/tick/*", "**/engine/storage/*"],
              message:
                "UI components should only consume processed UIDigest. Direct access to raw engine state or systems is forbidden.",
            },
            {
              // The @/engine/types barrel re-exports all of types/world via
              // `export *` — ban those names through the barrel so the
              // WorldState restriction above can't be bypassed.
              group: ["**/engine/types", "**/engine/types/index"],
              importNames: [
                "WorldState",
                "PreBashoAssessment",
                "CyclePhase",
                "StyleDriftMults",
                "ActiveModifiers",
                "TickDeltas",
                "TransientContext",
                "RecruitmentWindow",
                "MetaHistoryEntry",
                "PostBashoMeta",
                "ClosedHeyaRecord",
                "BookmarkEntry",
                "PendingExhibition",
              ],
              message:
                "World-state types must be imported via @/presenters/uiDigest, not the engine types barrel.",
            },
            {
              // Blanket deny over every engine path — the previous
              // enumerated list leaked simulation/matchmaking/npcAI/
              // lifecycle/governance/persistence deep paths (V10-R08).
              group: [
                "@/engine/*",
                "@/engine/**/*",
                "!@/engine/types",
                "!@/engine/types/**/*",
                "!@/engine/holiday",
              ],
              message:
                "Importing logic from src/engine/ is forbidden. Use src/presenters/ for engine access.",
            },
          ],
        },
      ],
    },
  }
);
