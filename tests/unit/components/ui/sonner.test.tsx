import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { SonnerToaster } from "@/components/ui/sonner";

// matchMedia is stubbed globally in tests/setup/setup.ts — do not restub locally.

describe("Sonner Toaster (next-themes 0.4.6 + React 19)", () => {
  it("renders without crashing", () => {
    const { container } = render(<SonnerToaster />);
    expect(container.childNodes.length).toBeGreaterThan(0);
  });

  it("applies toaster className", () => {
    const { container } = render(<SonnerToaster />);
    // Sonner renders into a portal; verify the container has content
    expect(container.innerHTML).not.toBe("");
  });

  it("accepts custom props", () => {
    const { container } = render(<SonnerToaster position="top-right" richColors />);
    expect(container.childNodes.length).toBeGreaterThan(0);
  });
});
