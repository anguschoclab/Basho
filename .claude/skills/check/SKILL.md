---
name: check
description: Runs the static hygiene loop — TypeScript type checking, ESLint, and Prettier (the pre-commit trio).
disable-model-invocation: true
---

# check — the static hygiene loop

The three gates to run before committing (from the repository root):

```bash
bun run type-check   # TypeScript without emit (tsgo via @typescript/native — real checking)
bun run lint:strict  # ESLint, fails on ANY warning (--max-warnings 0)
bun run format:check # Prettier, verify-only (exits non-zero on unformatted files)
```

## Lint variants — pick deliberately

```bash
bun run lint:strict   # real gate: fails on any warning
bun run lint:fix      # autofix what's fixable
bun run lint:commit   # same as `lint` — used by the husky pre-commit hook
bun run lint          # report-only: ends with `|| true`, NEVER exits non-zero
```

`bun run lint` always exits 0 regardless of findings — use `lint:strict` when you need a pass/fail signal. Slow-suite `lintStrictGate` enforces the strict variant in `tests/slow/`.

## Format variants

```bash
bun run format        # write fixes (prettier over src/**/*.{ts,tsx,js,jsx,json,css,md})
bun run format:check  # verify only
```
