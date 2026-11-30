---
name: build
description: Creates the production Vite build and analyzes bundle size/composition.
disable-model-invocation: true
---

# build — production bundle

```bash
bun run build
```

Builds the React/Vite application for production, outputting to `dist/`. Required before `bun run test:slow` (the bundle-budget and build-dependent gates read `dist/`).

## Bundle analysis

```bash
bun run analyze
```

Visualizes bundle size and composition (`vite-bundle-visualizer`) to find large dependencies and optimization opportunities. `vite.config.ts` defines manual vendor chunks (`vendor-react`, `vendor-recharts`, `vendor-framer`, `vendor-lucide`); pages are lazy-loaded per route.

For Electron desktop packaging (`dist-electron/` + `out/`) see the `run-electron` skill.
