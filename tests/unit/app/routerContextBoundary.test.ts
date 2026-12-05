/**
 * routerContextBoundary.test.ts
 * =============================
 * Regression pin for the golden-path app crash: InboxNewsTicker renders
 * MentionText → ClickableName → TanStack <Link>, and CrisisModal renders
 * router-dependent content. Mounted OUTSIDE the RouterProvider tree (as
 * siblings in App.tsx), the first mention-bearing news item crashed the
 * entire app: useLinkProps → useRouter() null → "Cannot read properties of
 * null (reading 'isServer')" → ErrorBoundary fallback replaced the UI while
 * the worker kept ticking invisibly (e2e: golden-path stuck at day0 wk1
 * forever, no controls, "Something went wrong" snapshot).
 *
 * Invariant: neither component may be rendered in App.tsx; both must be
 * rendered inside the root route component (inside RouterProvider).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const appSource = readFileSync(resolve(__dirname, "../../../src/app/App.tsx"), "utf8");
const routesSource = readFileSync(resolve(__dirname, "../../../src/app/routes.tsx"), "utf8");

describe("router-context boundary — global overlays must render inside RouterProvider", () => {
  it.each(["InboxNewsTicker", "CrisisModal"])("%s is not rendered or imported in App.tsx", (name) => {
    expect(
      appSource.includes(name),
      `${name} uses router-dependent content (Link/useNavigate) and must not mount outside RouterProvider`
    ).toBe(false);
  });

  it.each(["InboxNewsTicker", "CrisisModal"])("%s renders inside the root route component", (name) => {
    expect(routesSource.includes(`<${name} />`), `${name} must render inside the router tree`).toBe(
      true
    );
  });
});
