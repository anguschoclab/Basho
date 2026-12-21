import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BaseWidget } from "@/components/dashboard/BaseWidget";
import { Trophy } from "lucide-react";

function renderWidget(props: Partial<React.ComponentProps<typeof BaseWidget>> = {}) {
  const defaults: React.ComponentProps<typeof BaseWidget> = {
    title: "Test Widget",
    icon: Trophy,
    children: <div data-testid="widget-content">Content</div>,
  };
  return render(
    <TooltipProvider>
      <BaseWidget {...defaults} {...props} />
    </TooltipProvider>
  );
}

describe("BaseWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders title and children", () => {
    renderWidget();

    expect(screen.getByText("Test Widget")).not.toBeNull();
    expect(screen.getByTestId("widget-content")).not.toBeNull();
  });

  it("renders header action with tooltip", () => {
    const onClick = vi.fn();
    renderWidget({ headerAction: { label: "View All", onClick, tooltip: "View all items" } });

    const btn = screen.getByRole("button", { name: "View all items" });
    expect(btn).not.toBeNull();
    expect(btn.getAttribute("aria-label")).toBe("View all items");

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders loading state instead of children", () => {
    renderWidget({ loading: true });

    expect(screen.queryByTestId("widget-content")).toBeNull();
    expect(document.querySelector(".animate-pulse")).not.toBeNull();
  });

  it("renders footer when footerAction is provided", () => {
    const onClick = vi.fn();
    renderWidget({ footerAction: { label: "Navigate", onClick } });

    const btn = screen.getByRole("button", { name: /Navigate/ });
    expect(btn).not.toBeNull();

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("applies custom className", () => {
    const { container } = renderWidget({ className: "custom-widget-class" });

    expect((container.firstChild as HTMLElement).className).toContain("custom-widget-class");
  });

  describe("footerAction aria-label", () => {
    it("uses tooltip when provided", () => {
      const onClick = vi.fn();
      renderWidget({
        footerAction: { label: "Navigate", onClick, tooltip: "Go to roster" },
      });

      const btn = screen.getByRole("button", { name: "Go to roster" });
      expect(btn.getAttribute("aria-label")).toBe("Go to roster");
    });

    it("uses label when no tooltip provided", () => {
      const onClick = vi.fn();
      renderWidget({ footerAction: { label: "View Roster", onClick } });

      const btn = screen.getByRole("button", { name: "View Roster" });
      expect(btn.getAttribute("aria-label")).toBe("View Roster");
    });

    it("does not produce 'Navigate to undefined' in aria-label", () => {
      const onClick = vi.fn();
      renderWidget({ footerAction: { label: "View Roster", onClick } });

      const btn = screen.getByRole("button", { name: "View Roster" });
      expect(btn.getAttribute("aria-label")).not.toContain("Navigate to undefined");
    });
  });

  describe("headerAction aria-label", () => {
    it("uses tooltip when provided", () => {
      const onClick = vi.fn();
      renderWidget({
        headerAction: { label: "Details", onClick, tooltip: "View details" },
      });

      const btn = screen.getByRole("button", { name: "View details" });
      expect(btn.getAttribute("aria-label")).toBe("View details");
    });

    it("falls back to label when no tooltip", () => {
      const onClick = vi.fn();
      renderWidget({ headerAction: { label: "Expand", onClick } });

      const btn = screen.getByRole("button", { name: "Expand" });
      expect(btn.getAttribute("aria-label")).toBe("Expand");
    });
  });

  describe("onInteract keyboard activation", () => {
    it("fires on Enter on the widget itself", () => {
      const onInteract = vi.fn();
      renderWidget({ onInteract });
      fireEvent.keyDown(screen.getByRole("button", { name: "Test Widget" }), { key: "Enter" });
      expect(onInteract).toHaveBeenCalledTimes(1);
    });

    it("fires on Space on the widget itself", () => {
      const onInteract = vi.fn();
      renderWidget({ onInteract });
      fireEvent.keyDown(screen.getByRole("button", { name: "Test Widget" }), { key: " " });
      expect(onInteract).toHaveBeenCalledTimes(1);
    });

    it("ignores Enter bubbled up from a child button", () => {
      const onInteract = vi.fn();
      renderWidget({
        onInteract,
        headerAction: { label: "More", onClick: vi.fn() },
      });
      fireEvent.keyDown(screen.getByRole("button", { name: "More" }), { key: "Enter" });
      expect(onInteract).not.toHaveBeenCalled();

      // Positive control: Enter on the widget body itself DOES fire — the
      // negative above is bubble filtering, not a dead binding.
      fireEvent.keyDown(screen.getByRole("button", { name: "More" }).closest("[tabindex]")!, { key: "Enter" });
      expect(onInteract).toHaveBeenCalledTimes(1);
    });
  });
});
