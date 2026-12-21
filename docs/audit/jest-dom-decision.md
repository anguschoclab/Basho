# Phase 4D decision — `@testing-library/jest-dom`: NOT ADOPTED

Decision date: 2026-12-21. Methodology: census of native DOM-assertion
patterns across `tests/**/*.test.{ts,tsx}` (ripgrep counts, worktree state
at the Phase 4B sweep close), plus semantic-gap analysis of component
implementation patterns. This measurement methodology is current, not
superseded — rerunning the same census commands reproduces the numbers.

## Audit distribution

| Native pattern in suite | Sites | jest-dom equivalent | Benefit class |
| ----------------------- | ----- | ------------------- | ------------- |
| `queryBy*(...) + not.toBeNull()` | 274 | `toBeInTheDocument` | cosmetic only — the native form is already non-tautological; matcher adds nothing but error-message flavor |
| `el.textContent` equality/contains | 162 | `toHaveTextContent` | ergonomic — whitespace normalization is convenience, and exact-match on `textContent` is *stronger* (catches whitespace regressions) |
| `el.getAttribute(...)` equality | 146 | `toHaveAttribute` | cosmetic — semantically identical |
| `aria-*` attribute reads | 52 | `toBeExpanded`/`toBeSelected`/etc. | ergonomic — string equality on the aria attribute is semantically identical |
| `el.classList.contains(...)` | 46 | `toHaveClass` | cosmetic |
| `button.disabled` boolean reads | 44 | `toBeDisabled`/`toBeEnabled` | **potentially semantic** — see gap analysis |
| `.style.*` reads | 4 | `toHaveStyle` | negligible |
| visibility/display assertions | 0 | `toBeVisible` | none — and jsdom has no layout, so the matcher is mostly meaningless here anyway |
| `.checked` assertions | 0 | `toBeChecked` | none |

## Semantic-gap analysis (the material question)

`toBeDisabled` is the one matcher with real semantic advantage over the
native form: it understands fieldset-inherited disability and
`aria-disabled`. Measured against the component tree:

- **Zero `<fieldset>` usage** in `src/components/` — the inheritance gap
  never occurs.
- **One** component uses `aria-disabled` (`ui/sidebar/menu.tsx`) and no
  test asserts its disabled state.
- All 44 native `.disabled` assertions target plain `<button>` elements
  where `el.disabled` is exactly correct — no semantic gap.

Every other matcher in the distribution is cosmetic or ergonomic: the
native form is equal-strength, sometimes stronger.

## Cost side

- A permanent dependency in the setup chain of every test worker, plus pin
  maintenance under the seven-day-age policy.
- Setup/contract-test wiring (Vitest 5 compatibility verification).
- The migration temptation: ~700 cosmetic conversion sites of pure churn
  risk with zero semantic gain — exactly the metric-theater shape the
  megaplan's risk register warns against.

## Verdict

**Not adopted.** The measured benefit is ergonomic across ~450 sites and
semantic across zero sites. The plan requires the decision to follow the
audit distribution rather than dependency fashion, and the distribution is
unambiguous. Native assertions remain the standard; the existing
`queryBy* + not.toBeNull()` de-tautologized presence form stays canonical.

Revisit trigger: if component patterns change — fieldset-grouped forms,
aria-disabled-as-primary-state widgets, or visibility-driven conditional
rendering under test — the semantic gap becomes real and this decision
should be re-measured.
