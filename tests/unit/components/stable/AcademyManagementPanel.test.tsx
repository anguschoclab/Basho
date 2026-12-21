import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { within, render, screen, cleanup, fireEvent } from "@testing-library/react";
import { AcademyManagementPanel } from "@/components/stable/AcademyManagementPanel";
import type { AcademyManagementProjection } from "@/components/stable/AcademyManagementPanel";

function makeProjection(
  overrides: Partial<AcademyManagementProjection> = {}
): AcademyManagementProjection {
  return {
    academies: [],
    buildableRegions: [],
    hasAcademies: false,
    ...overrides,
  };
}

describe("AcademyManagementPanel", () => {
  afterEach(() => cleanup());

  it("renders panel with no academies and no buildable regions", () => {
    render(<AcademyManagementPanel projection={makeProjection()} onBuild={vi.fn()} />);
    const panel = screen.getByTestId("academy-management-panel");
    expect(panel.textContent).toContain(
      "No foreign academies. Increase regional presence via exhibition tours."
    );
  });

  it("renders built academies", () => {
    const proj = makeProjection({
      academies: [{ region: "Mongolia", builtAtYear: 2024, candidateQualityBonus: 10 }],
      hasAcademies: true,
    });
    render(<AcademyManagementPanel projection={proj} onBuild={vi.fn()} />);
    const card = screen.getByTestId("academy-Mongolia");
    expect(card.textContent).toContain("+10 Quality");
  });

  it("renders buildable regions with build button", () => {
    const proj = makeProjection({
      buildableRegions: [{ region: "Georgia", presence: 85, canBuild: true }],
    });
    render(<AcademyManagementPanel projection={proj} onBuild={vi.fn()} />);
    const region = screen.getByTestId("buildable-Georgia");
    const buildButton = within(region).getByTestId("build-academy-Georgia") as HTMLButtonElement;
    expect(buildButton.disabled).toBe(false);
  });

  it("disables build button when canBuild is false", () => {
    const proj = makeProjection({
      buildableRegions: [{ region: "Europe", presence: 50, canBuild: false }],
    });
    render(<AcademyManagementPanel projection={proj} onBuild={vi.fn()} />);
    expect(screen.getByTestId("build-academy-Europe").hasAttribute("disabled")).toBe(true);
  });

  it("calls onBuild when build button is clicked", () => {
    const onBuild = vi.fn();
    const proj = makeProjection({
      buildableRegions: [{ region: "Mongolia", presence: 90, canBuild: true }],
    });
    render(<AcademyManagementPanel projection={proj} onBuild={onBuild} />);
    fireEvent.click(screen.getByTestId("build-academy-Mongolia"));
    expect(onBuild).toHaveBeenCalledWith("Mongolia");
  });

  it("calls onManage with region and budget when invest is confirmed", () => {
    // Regression: MANAGE_ACADEMY command existed in the worker but had zero UI
    // dispatchers — it was dead code. This test verifies the AcademyManagementPanel
    // now wires the onManage callback that RegionalHubPage dispatches to the worker.
    const onManage = vi.fn();
    const proj = makeProjection({
      academies: [{ region: "Mongolia", builtAtYear: 2024, candidateQualityBonus: 10 }],
      hasAcademies: true,
    });
    render(<AcademyManagementPanel projection={proj} onBuild={vi.fn()} onManage={onManage} />);

    // Select a budget preset
    fireEvent.click(screen.getByTestId("invest-preset-Mongolia-100000"));
    // Confirm the investment
    fireEvent.click(screen.getByTestId("invest-academy-Mongolia"));
    expect(onManage).toHaveBeenCalledWith("Mongolia", 100_000);
  });

  it("does not render invest controls when onManage is not provided", () => {
    const proj = makeProjection({
      academies: [{ region: "Mongolia", builtAtYear: 2024, candidateQualityBonus: 10 }],
      hasAcademies: true,
    });
    render(<AcademyManagementPanel projection={proj} onBuild={vi.fn()} />);
    expect(screen.queryByTestId("invest-academy-Mongolia")).toBeNull();
  });
});
