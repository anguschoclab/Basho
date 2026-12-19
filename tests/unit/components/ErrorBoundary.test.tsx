import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ErrorBoundary } from "@/components/app-shell/ErrorBoundary";

function ThrowOnRender({ message }: { message: string }): null {
  throw new Error(message);
}

describe("ErrorBoundary", () => {
  it("renders children when no error is thrown", () => {
    render(
      <ErrorBoundary>
        <div data-testid="child">Hello</div>
      </ErrorBoundary>
    );
    expect(screen.getByTestId("child").textContent).toBe("Hello");
  });

  it("catches a thrown error and renders fallback UI", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <ThrowOnRender message="kaboom" />
      </ErrorBoundary>
    );
    // The thrown error's message must propagate into the fallback UI —
    // a boundary rendering a generic fallback without it would fail here.
    expect(screen.getByText(/kaboom/).textContent).toContain("kaboom");
    expect(screen.queryByTestId("child")).toBeNull();
    spy.mockRestore();
  });

  it("provides a reload button", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <ThrowOnRender message="fail" />
      </ErrorBoundary>
    );
    const btn = screen.getByRole("button", { name: /Reload Page/i });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
    spy.mockRestore();
  });
});
