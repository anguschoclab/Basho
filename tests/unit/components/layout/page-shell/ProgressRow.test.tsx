import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProgressRow } from "@/components/layout/page-shell/ProgressRow";

describe("ProgressRow", () => {
  it("renders name text", () => {
    render(<ProgressRow name="Fatigue" value={50} />);
    expect(screen.getByText("Fatigue")).toBeTruthy();
  });

  it("renders subtitle when provided", () => {
    render(<ProgressRow name="Fatigue" subtitle="High" value={50} />);
    expect(screen.getByText("High")).toBeTruthy();
  });

  it("does not render subtitle element when absent", () => {
    const { container } = render(<ProgressRow name="Fatigue" value={50} />);
    expect(container.querySelector(".text-\\[10px\\].text-muted-foreground")).toBeNull();
  });

  it("renders value percentage when showValue is true (default)", () => {
    render(<ProgressRow name="Fatigue" value={42} />);
    expect(screen.getByText("42%")).toBeTruthy();
  });

  it("hides value when showValue is false", () => {
    render(<ProgressRow name="Fatigue" value={42} showValue={false} />);
    expect(screen.queryByText("42%")).toBeNull();
  });

  it("clamps value to 0 when negative", () => {
    render(<ProgressRow name="Fatigue" value={-10} />);
    expect(screen.getByText("0%")).toBeTruthy();
  });

  it("clamps value to 100 when over 100", () => {
    render(<ProgressRow name="Fatigue" value={150} />);
    expect(screen.getByText("100%")).toBeTruthy();
  });

  it("renders 0% for value=0", () => {
    render(<ProgressRow name="Fatigue" value={0} />);
    expect(screen.getByText("0%")).toBeTruthy();
  });

  it("renders 100% for value=100", () => {
    render(<ProgressRow name="Fatigue" value={100} />);
    expect(screen.getByText("100%")).toBeTruthy();
  });

  it("sets bar width style to clamped value", () => {
    const { container } = render(<ProgressRow name="Fatigue" value={150} />);
    const bar = container.querySelector(".h-full.rounded-xs") as HTMLElement;
    expect(bar.style.width).toBe("100%");
  });

  it("sets bar width to 0% for negative value", () => {
    const { container } = render(<ProgressRow name="Fatigue" value={-10} />);
    const bar = container.querySelector(".h-full.rounded-xs") as HTMLElement;
    expect(bar.style.width).toBe("0%");
  });

  it.each([
    ["default", "bg-primary"],
    ["gold", "bg-[hsl(var(--gold))]"],
    ["east", "bg-[hsl(var(--east))]"],
    ["west", "bg-[hsl(var(--west))]"],
    ["success", "bg-success"],
    ["warning", "bg-warning"],
    ["destructive", "bg-destructive"],
  ] as const)("applies BAR_TONE class for tone=%s", (tone, expectedClass) => {
    const { container } = render(<ProgressRow name="Test" value={50} tone={tone} />);
    const bar = container.querySelector(".h-full.rounded-xs") as HTMLElement;
    expect(bar.classList.contains(expectedClass)).toBe(true);
  });

  it.each([
    ["default", "text-primary"],
    ["gold", "text-gold"],
    ["east", "text-east"],
    ["west", "text-west"],
    ["success", "text-success"],
    ["warning", "text-warning"],
    ["destructive", "text-destructive"],
  ] as const)("applies TEXT_TONE class for tone=%s", (tone, expectedClass) => {
    render(<ProgressRow name="Test" value={50} tone={tone} />);
    const valueEl = screen.getByText("50%");
    expect(valueEl.classList.contains(expectedClass)).toBe(true);
  });

  it("defaults tone to 'default'", () => {
    const { container } = render(<ProgressRow name="Test" value={50} />);
    const bar = container.querySelector(".h-full.rounded-xs") as HTMLElement;
    expect(bar.classList.contains("bg-primary")).toBe(true);
  });

  it("merges custom className onto container", () => {
    const { container } = render(<ProgressRow name="Test" value={50} className="custom-class" />);
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.classList.contains("custom-class")).toBe(true);
  });

  describe("caller-supplied identity slot", () => {
    it("renders the identity node instead of the default inert avatar/name pair", () => {
      render(
        <ProgressRow
          name="Aobajo"
          value={50}
          identity={<a href="/rikishi/r1">Aobajo identity</a>}
        />
      );
      expect(screen.getByRole("link", { name: "Aobajo identity" })).toBeTruthy();
      expect(screen.queryByText("Aobajo", { selector: "span" })).toBeNull();
    });

    it("preserves progressbar labeling and value behavior with a custom identity", () => {
      render(
        <ProgressRow
          name="Aobajo"
          value={150}
          subtitle="Exhausted"
          identity={<a href="/rikishi/r1">Aobajo identity</a>}
        />
      );
      const bar = screen.getByRole("progressbar");
      expect(bar.getAttribute("aria-label")).toBe("Aobajo");
      expect(bar.getAttribute("aria-valuenow")).toBe("100");
      expect(screen.getByText("Exhausted")).toBeTruthy();
      expect(screen.getByText("100%")).toBeTruthy();
    });
  });

  describe("accessibility (PR #1042 payload)", () => {
    it("exposes role=progressbar with value range on the track", () => {
      const { container } = render(<ProgressRow name="Fatigue" value={42} />);
      const bar = screen.getByRole("progressbar");
      expect(bar).toBeTruthy();
      expect(bar.getAttribute("aria-valuenow")).toBe("42");
      expect(bar.getAttribute("aria-valuemin")).toBe("0");
      expect(bar.getAttribute("aria-valuemax")).toBe("100");
      expect(bar.getAttribute("aria-label")).toBe("Fatigue");
      // role lives on the track div, not the inner fill
      expect(bar.classList.contains("overflow-hidden")).toBe(true);
      expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1);
    });

    it("clamps aria-valuenow to 0..100", () => {
      render(<ProgressRow name="Test" value={150} />);
      expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    });
  });
});
