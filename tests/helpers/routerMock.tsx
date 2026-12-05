import React from "react";
import { vi } from "vitest";

/** Resolve TanStack-style route params in tests the same way Link hrefs are observed in the DOM. */
export function resolveRouterHref(to: string, params?: Record<string, string>): string {
  const resolved = params ? to.replace(/\$(\w+)/g, (match, key: string) => params[key] ?? match) : to;
  return resolved.startsWith("/") && !resolved.includes("://") ? resolved : "#";
}

type MockLinkProps = {
  to: string;
  params?: Record<string, string>;
  children?: React.ReactNode;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">;

export function MockRouterLink({ to, params, children, ...props }: MockLinkProps) {
  return (
    <a href={resolveRouterHref(to, params)} data-testid="router-link" {...props}>
      {children}
    </a>
  );
}

/**
 * Minimal router mock for component tests. Use inside the hoisted factory as:
 *
 * vi.mock("@tanstack/react-router", async () =>
 *   (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
 * );
 */
export function createTanStackRouterMock() {
  return {
    Link: MockRouterLink,
    useNavigate: () => vi.fn(),
    useParams: () => ({}),
    useSearch: () => ({}),
  };
}
