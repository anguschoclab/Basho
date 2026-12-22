import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

const mockSetKeshoConfig = vi.fn();

vi.mock("@/state/game/useGame", () => ({
  useGame: () => ({
    state: { world: { customKeshoConfigs: {} } },
    setKeshoConfig: mockSetKeshoConfig,
  }),
}));

vi.mock("@/components/avatar/SumoAvatar", () => ({
  SumoAvatar: () => React.createElement("div", { "data-testid": "sumo-avatar" }),
}));

import { KeshoEditor } from "@/components/kesho/KeshoEditor";
import { KESHO_PRESET } from "@/constants/ui/drawingPalette";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

function makeRikishi(): UIRikishi {
  return makeUIRikishi({
    id: "r1",
    shikona: "Testyama",
  });
}

/**
 * Coverage for PR #922: motif and preset-palette selector buttons in the
 * Kesho-Mawashi editor must expose accessible names for screen readers.
 */
describe("KeshoEditor accessibility (PR #922)", () => {
  afterEach(() => cleanup());

  it("motif selector buttons have accessible names", () => {
    render(<KeshoEditor rikishi={makeRikishi()} open onClose={vi.fn()} />);
    // Post-#922: aria-label={`Select motif ${m.replace("_", " ")}`}
    expect(screen.queryByRole("button", { name: /select motif rising sun/i })).not.toBeNull();
  });

  it("preset palette buttons have accessible names", () => {
    render(<KeshoEditor rikishi={makeRikishi()} open onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /select preset sovereign gold/i })).not.toBeNull();
  });

  it("clicking a preset applies its colors via the editor", () => {
    render(<KeshoEditor rikishi={makeRikishi()} open onClose={vi.fn()} />);
    const preset = screen.getByRole("button", { name: /select preset deep ocean/i });
    fireEvent.click(preset);
    // Save to flush config to the store
    const save = screen.getByRole("button", { name: /save authority/i });
    fireEvent.click(save);
    expect(mockSetKeshoConfig).toHaveBeenCalledTimes(1);
    // Argument evidence: the flush targets this rikishi and carries the
    // Deep Ocean preset colors — not just any config.
    const [rikishiId, savedConfig] = mockSetKeshoConfig.mock.calls[0] as [
      string,
      { primaryColor?: string; secondaryColor?: string; accentColor?: string },
    ];
    expect(rikishiId).toBe("r1");
    expect(savedConfig.primaryColor).toBe(KESHO_PRESET.NAVY);
    expect(savedConfig.secondaryColor).toBe(KESHO_PRESET.OCEAN);
    expect(savedConfig.accentColor).toBe(KESHO_PRESET.WHITE);
  });
});
