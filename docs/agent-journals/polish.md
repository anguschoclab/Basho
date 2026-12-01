# Polish's Journal

## 2026-12-01 - Hardcoded empty states still scattered outside widgets

**Issue:** A repo sweep found ~10 remaining hand-rolled empty states that predate/ignore the `EmptyState` rule — several sit inside Card/tab content where `compact` mode applies, others carry action hints that map to `EmptyState`'s `description`.
**Learning:** Remaining offenders: `RecruitingTab.tsx` (converted — pool empty state with "Scout Pool" hint), `DivisionRecordsCard.tsx`, `RikishiCombatTab.tsx` rivals block, `BoutNarrativeModalSections.tsx`, `SponsorSatisfactionChart.tsx`, `AlmanacTabs.tsx`, `GovernancePoliticsTab.tsx`, `RikishiLineage.tsx`, `LineageTree.tsx`. The pattern `grep -rn 'No .*yet\|not found\|No .*recorded' src/components src/pages | grep -v EmptyState` finds them.
**Rule:** Keep converting one at a time per run. When the bespoke state carries a next-step hint ("Use X to ..."), preserve it as `description`, not a second `<p>` — EmptyState already renders title + description in one centered block.

## 2026-10-30 - Dead-code fallback on /stable/$id

**Issue:** `StablePage` returned `null` when `!heya` (bad/stale route param), rendering a black void — and the "Loading Stable" EmptyState below it was unreachable.
**Learning:** `/stable/$id` resolves ANY heya id (links from ClickableName, GlobalEntitySearch, DigestWidget), so stale ids are reachable in real usage. The route's `withWorldGuard` only covers the missing-world case; entity-not-found is the page's job. Sibling `RikishiPage` handles it via `RikishiNotFound` — entity-detail routes here each own a "not found" branch.
**Rule:** When a route param maps to a world entity, render the not-found state inside `AppLayout` (keep nav chrome + escape action); never fold `!entity` into the world guard's `return null`. `Building2` is the codebase's heya/stable icon.

## 2026-11-05 - SidebarInset was a hidden second `<main>` on every page *(from Palette, merged)*

**Issue:** shadcn's `SidebarInset` renders `<main>` by design (upstream intends it as the content host), but this app nests the real `<main id="main-content">` (`MainContentPane`) inside it — so every route shipped two nested main landmarks, which is invalid HTML and confuses screen-reader landmark nav. It also made `getByRole("main")` / `page.locator("main")` ambiguous for Playwright. `id="main-content"` existed as an orphan skip-target with no skip link pointing at it.
**Rule:** When an id like `main-content`/`content` exists, grep for the anchor that should target it — orphan targets reveal half-finished a11y work. In this codebase, treat shadcn `SidebarInset` as a layout `<div>` (it is now); `MainContentPane` owns the sole `main` landmark. New landmark-bearing wrappers should be checked against nested-`main`/`nav` duplication.

## 2026-11-21 - History-derived surfaces are empty for the whole first tournament

**Issue:** `/jsa/trends` rendered a 400px blank Recharts canvas (axes + legend, no data) because `formatMetaTrends` returns `[]` when `world.history` is empty.
**Learning:** `world.history: BashoResult[]` only gains entries when a basho *completes* — so it stays empty through the entire first pre-basho + 15-day tournament window, i.e. the whole new-player onboarding period. Any chart/list fed by `world.history` (or `world.historyIndex`) has a guaranteed empty window early game, not just an edge case.
**Rule:** When a surface derives from `world.history`, give the zero-history window a real empty state inside the same fixed-height container (avoids layout shift when data lands). Recharts tests here mock the whole `recharts` module — follow `FinancialTrendsChart.test.tsx`, don't render the real ResponsiveContainer in jsdom.

---

## Archived `.Jules/` entries (folded in v20 consolidation)

## 2024-05-15 - Empty State Consistency

**Issue:** Many widgets hardcode their own empty states instead of using `EmptyState`.
**Learning:** The project has an `EmptyState` component designed for this, with a `compact` mode specifically for inline widget use.
**Rule:** In this project, always reuse the global `EmptyState` component (`@/components/ui/EmptyState`) for "no data" states within dashboard widgets to ensure consistency with padding, icons, and typography, rather than hardcoding custom empty states.

## 2024-05-15 - Widget Empty States

**Issue:** Hardcoded paragraphs ("No recent events", "No stable selected.", etc.) were used in several dashboard widgets (`EventFeed`, `PromotionPipelineWidget`, `KenshoManagementWidget`, `InstitutionWidget`) instead of the standard `EmptyState` component.
**Learning:** These widgets handle missing arrays/null state, but didn't visually indicate a unified layout matching other panels.
**Rule:** Always use the `<EmptyState icon={...} title={...} compact />` component for null or length-zero list fallback renders within dashboard widgets to ensure consistency with padding and typography across the dashboard.

## 2024-07-11 - Empty State Consistency in Game Panels

**Issue:** Game panels (`SponsorContractsPanel`, `InjuryRecoveryPanel`) hardcoded custom empty states in cards instead of using `EmptyState`.
**Learning:** The previous rule for dashboard widgets applies equally to generic game panels to maintain consistent typography, margins, and icons.
**Rule:** Extend the use of the `<EmptyState compact />` component to all empty list fallbacks across all `src/components/game` panels.

## 2025-07-12 - Polish Dashboard Widgets Empty States

**Issue:** RosterWidget, BanzukeWidget had blank or unhandled states when no items were available. ActionQueueWidget would render null causing layout shifts.
**Learning:** The widgets were incorrectly handling empty arrays of items, returning null or missing EmptyState.
**Rule:** Always handle empty arrays in UI rendering to display an EmptyState with correct spacing.

## 2024-05-20 - Disabled Button Tooltips

**Issue:** Disabled buttons without tooltips leave users guessing why an action is unavailable (e.g. Infrastructure upgrade button).
**Learning:** The custom `<Button>` component accepts a `tooltip` prop, which simplifies adding context to disabled states.
**Rule:** When a `<Button>` is disabled due to contextual logic (e.g., insufficient funds, unselected items, or ongoing construction), always provide a `tooltip` describing why the action is unavailable.

## 2025-07-12 - Action Queue Widget Consistency

**Issue:** `ActionQueueWidget` handled its empty and non-empty state inconsistently by wrapping content directly in a custom `Card` rather than the standard `BaseWidget`.
**Learning:** This caused structural inconsistency with other widgets in the dashboard that use `BaseWidget`.
**Rule:** Always use `BaseWidget` as the top-level wrapper for all dashboard widgets to maintain consistent layout, headers, and padding for both populated and empty states.

## 2025-07-25 - Yusho Race Widget consistency

**Issue:** `YushoRaceWidget` handled its empty and non-empty state inconsistently by returning `null` when no contenders existed, creating a hole in the layout. It also wrapped content in a `Card` instead of `BaseWidget`.
**Learning:** Returning `null` on widgets inside a dashboard causes inconsistent visual shifts, and bypassing the `BaseWidget` wrapper loses dashboard uniformity.
**Rule:** Dashboard widgets must always use `BaseWidget` as the top-level element, and handle empty data scenarios with the `EmptyState` component for predictable layout.

## 2025-07-12 - Empty State Consistency in ListCard

**Issue:** `ListCard` hardcoded an empty state paragraph instead of using the standard `EmptyState` component.
**Learning:** Shared UI layout components like `ListCard` must enforce the same `EmptyState` consistency rules as standalone dashboard widgets.
**Rule:** Ensure all reusable list container components, not just top-level widgets, rely on `@/components/ui/EmptyState` for empty data fallbacks.

## 2025-02-05 - Use Standard EmptyState Component

**Issue:** Hardcoded empty state implementations were found in various components like `RivalriesEmptyState`, creating visual inconsistencies across the app.
**Learning:** Some views manually re-implemented empty state layouts instead of using the standard `EmptyState` component.
**Rule:** Always use the global `EmptyState` component from `@/components/ui/EmptyState` instead of hardcoded bespoke elements to maintain consistent padding, typography, and visual hierarchy. Use `<EmptyState compact />` for inline dashboard widgets or reusable list containers if needed.

## 2025-08-01 - PreBashoAssessment consistency

**Issue:** `PreBashoAssessment` was built with custom `Card` wrapping and layout instead of `BaseWidget`, leading to inconsistent padding and headers on the dashboard.
**Learning:** Reusable dashboard components should use `BaseWidget` as the primary wrapper to provide unified header action/content placement and identical card visuals.
**Rule:** Always use `BaseWidget` as the top-level element for dashboard widgets.

## 2026-07-29 - Standardized EmptyState in HallOfFamePage

**Issue:** The Hall of Fame page used hardcoded div elements for empty states ("No inductees yet", "The Hall stands empty", "No world loaded") instead of the project's standard EmptyState component.
**Learning:** Reusing the EmptyState component ensures consistent padding, typography, and visual hierarchy across all screens when data is absent.
**Rule:** Always use the global EmptyState component (`@/components/ui/EmptyState`) for 'no data' fallbacks instead of hardcoding custom elements.

## 2026-07-29 - Standardized EmptyState in Recap Pages

**Issue:** The Recap pages (`TournamentCeremony`, `NarrativeSummary`) used hardcoded text elements for empty states ("No runners-up recorded.", "No kinboshi this tournament.", "No veteran departures recorded this basho.", "No disciplinary or political directives issued.") instead of the standard EmptyState component.
**Learning:** Recap sections should follow the same pattern as dashboard widgets to maintain layout consistency.
**Rule:** Always use the global `EmptyState` component (`@/components/ui/EmptyState`) with `compact` mode for missing data (e.g. no kinboshi, no retirements) in tournament recap pages. Make sure to import all required icons when swapping to EmptyState.
