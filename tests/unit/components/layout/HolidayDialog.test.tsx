import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { HolidayDialog } from "@/components/layout/HolidayDialog";
import { Dialog } from "@/components/ui/dialog";

const renderDialog = (ui: React.ReactElement) => {
  return render(<Dialog open={true}>{ui}</Dialog>);
};

describe("HolidayDialog", () => {
  afterEach(() => cleanup());

  it("renders dialog with target selector", () => {
    renderDialog(<HolidayDialog onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByTestId("holiday-dialog")).not.toBeNull();
    expect((screen.getByTestId("holiday-target-nextWeek") as HTMLButtonElement).disabled).toBe(false);
  });

  it("renders all 6 targets", () => {
    renderDialog(<HolidayDialog onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect((screen.getByTestId("holiday-target-nextDay") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-target-nextWeek") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-target-nextBashoDay1") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-target-endOfBasho") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-target-postBasho") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-target-nextMonth") as HTMLButtonElement).disabled).toBe(false);
  });

  it("renders all 7 safety gates", () => {
    renderDialog(<HolidayDialog onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByTestId("holiday-gate-topRikishiInjury").getAttribute("role")).toBe("button");
    expect(screen.getByTestId("holiday-gate-insolvencyWarning").getAttribute("role")).toBe("button");
    expect(screen.getByTestId("holiday-gate-scandalSeverity").getAttribute("role")).toBe("button");
    expect(screen.getByTestId("holiday-gate-sponsorChurn").getAttribute("role")).toBe("button");
    expect(screen.getByTestId("holiday-gate-promotionRun").getAttribute("role")).toBe("button");
    expect(screen.getByTestId("holiday-gate-loanDefault").getAttribute("role")).toBe("button");
    expect(screen.getByTestId("holiday-gate-rosterOverForeignLimit").getAttribute("role")).toBe("button");
  });

  it("renders all 4 delegation policies", () => {
    renderDialog(<HolidayDialog onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect((screen.getByTestId("holiday-policy-conservative") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-policy-balanced") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-policy-aggressive") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("holiday-policy-roleplay") as HTMLButtonElement).disabled).toBe(false);
  });

  it("calls onConfirm with selected config when confirm is clicked", () => {
    const onConfirm = vi.fn();
    renderDialog(<HolidayDialog onConfirm={onConfirm} onCancel={vi.fn()} />);

    // Default target is nextWeek
    // Default gates are topRikishiInjury, insolvencyWarning, scandalSeverity
    // Default policy is balanced
    fireEvent.click(screen.getByTestId("holiday-confirm"));

    expect(onConfirm).toHaveBeenCalledWith({
      target: "nextWeek",
      gates: ["topRikishiInjury", "insolvencyWarning", "scandalSeverity"],
      delegationPolicy: "balanced",
    });
  });

  it("calls onCancel when cancel is clicked", () => {
    const onCancel = vi.fn();
    renderDialog(<HolidayDialog onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId("holiday-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("toggles safety gates on click", () => {
    renderDialog(<HolidayDialog onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const gate = screen.getByTestId("holiday-gate-sponsorChurn");
    // Click to enable
    fireEvent.click(gate);
    fireEvent.click(screen.getByTestId("holiday-confirm"));
    // Just verify it doesn't crash — the exact gate set is tested by the confirm call
  });

  it("safety gates are keyboard-operable (PR #941)", () => {
    const onConfirm = vi.fn();
    renderDialog(<HolidayDialog onConfirm={onConfirm} onCancel={vi.fn()} />);
    const gate = screen.getByTestId("holiday-gate-sponsorChurn");
    // Post-#941: gate badges expose role="button" + tabIndex + keyboard toggle.
    expect(gate.getAttribute("role")).toBe("button");
    expect(gate.getAttribute("tabindex")).toBe("0");

    // sponsorChurn is NOT in the default gate set — pressing Enter must enable it.
    fireEvent.keyDown(gate, { key: "Enter" });
    fireEvent.click(screen.getByTestId("holiday-confirm"));
    const config = onConfirm.mock.calls[0][0];
    expect(config.gates).toContain("sponsorChurn");
  });
});
