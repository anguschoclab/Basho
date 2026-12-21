import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import {
  ClickableName,
  RikishiName,
  StableName,
  OyakataName,
} from "@/components/shared/ClickableName";
import { GameContext, type GameContextValue } from "@/state/game/gameContextInstance";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

// ── Mock TanStack Router Link ─────────────────────────────
// Render a real <a> so we can inspect props and fire events.
vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

// ── Helpers ────────────────────────────────────────────────
function worldWithOyakata(id: string): WorldState {
  const world = makeMockWorld();
  world.oyakata.set(id, MockFactory.createOyakata(id, { name: "Chiganoura" } as Partial<Oyakata>));
  return world;
}

function renderWithWorld(world: WorldState, node: React.ReactNode) {
  return render(
    <GameContext.Provider value={{ state: { world } } as GameContextValue}>
      {node}
    </GameContext.Provider>
  );
}

const defaultClasses = [
  "cursor-pointer",
  "hover:text-primary",
  "hover:underline",
  "underline-offset-2",
  "transition-colors",
  "focus-visible:outline-hidden",
  "focus-visible:ring-2",
  "focus-visible:ring-primary",
  "focus-visible:ring-offset-1",
  "rounded-xs",
];

describe("ClickableName", () => {
  it.each([
    ["rikishi", "r1", "/rikishi/r1"],
    ["stable", "s1", "/stable/s1"],
  ] as const)("renders correct route for type=%s id=%s", (type, id, expectedTo) => {
    render(<ClickableName type={type} id={id} name="Test" />);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe(expectedTo);
  });

  it("renders name text when children are absent", () => {
    render(<ClickableName type="rikishi" id="r1" name="Takakeisho" />);
    expect(screen.getByText("Takakeisho")).toBeTruthy();
  });

  it("prefers children string over name", () => {
    render(
      <ClickableName type="rikishi" id="r1" name="Takakeisho">
        Custom Text
      </ClickableName>
    );
    expect(screen.getByText("Custom Text")).toBeTruthy();
    expect(screen.queryByText("Takakeisho")).toBeNull();
  });

  it("prefers children element over name", () => {
    render(
      <ClickableName type="rikishi" id="r1" name="Takakeisho">
        <span data-testid="child-elem">Child Element</span>
      </ClickableName>
    );
    expect(screen.getByTestId("child-elem")).toBeTruthy();
    expect(screen.queryByText("Takakeisho")).toBeNull();
  });

  it("applies all default Tailwind classes", () => {
    render(<ClickableName type="rikishi" id="r1" name="Test" />);
    const link = screen.getByTestId("router-link");
    for (const cls of defaultClasses) {
      expect(link.classList.contains(cls)).toBe(true);
    }
  });

  it("merges custom className with defaults via cn", () => {
    render(<ClickableName type="rikishi" id="r1" name="Test" className="text-red-500 font-bold" />);
    const link = screen.getByTestId("router-link");
    expect(link.classList.contains("text-red-500")).toBe(true);
    expect(link.classList.contains("font-bold")).toBe(true);
    // defaults still present
    expect(link.classList.contains("cursor-pointer")).toBe(true);
  });

  it("calls e.stopPropagation() on click", () => {
    const parentHandler = vi.fn();
    render(
      <div onClick={parentHandler} data-testid="parent">
        <ClickableName type="rikishi" id="r1" name="Test" />
      </div>
    );
    const link = screen.getByTestId("router-link");
    fireEvent.click(link);
    expect(parentHandler).not.toHaveBeenCalled();

    // Positive control: clicking the parent directly DOES reach the handler —
    // the negative above is propagation stopping, not a dead parent listener.
    fireEvent.click(screen.getByTestId("parent"));
    expect(parentHandler).toHaveBeenCalledTimes(1);
  });

  it("handles empty className gracefully", () => {
    render(<ClickableName type="rikishi" id="r1" name="Test" className="" />);
    const link = screen.getByTestId("router-link");
    // defaults still present, no duplication or empty-string leakage
    expect(link.classList.contains("cursor-pointer")).toBe(true);
    expect(link.className).not.toContain("  "); // no double spaces
  });

  it("renders numeric 0 child instead of name", () => {
    render(
      <ClickableName type="rikishi" id="r1" name="Takakeisho">
        {0}
      </ClickableName>
    );
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.queryByText("Takakeisho")).toBeNull();
  });

  it("renders plain text for an empty-string id", () => {
    render(<ClickableName type="rikishi" id="" name="Test" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });

  it("renders plain text for a javascript: protocol id", () => {
    render(<ClickableName type="rikishi" id="javascript:alert(1)" name="Test" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });

  it("renders plain text for a data: protocol id", () => {
    render(
      <ClickableName type="rikishi" id="data:text/html,<script>alert(1)</script>" name="Test" />
    );
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });

  it("renders plain text for path traversal ids", () => {
    render(<ClickableName type="rikishi" id="../etc/passwd" name="Test" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });

  it("renders plain text for leading-slash ids", () => {
    render(<ClickableName type="rikishi" id="/admin" name="Test" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });

  it("preserves safe alphanumeric id", () => {
    render(<ClickableName type="rikishi" id="RK-ABCD1234" name="Test" />);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe("/rikishi/RK-ABCD1234");
  });
});

describe("sanitizeId security hardening", () => {
  it.each([
    ["javascript :alert(1)", "whitespace bypass"],
    ["javascript%3Aalert(1)", "URL-encoded colon"],
    ["\\admin", "backslash path"],
    ["..%2fetc", "dot-dot-slash variant"],
    ["java\nscript:alert(1)", "newline in protocol"],
    ["朝乃山", "unicode shikona as id"],
  ])("rejects unsafe id: %s (%s)", (unsafeId) => {
    render(<ClickableName type="rikishi" id={unsafeId} name="Test" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });

  it.each([
    ["RK_ABCD_1234", "/rikishi/RK_ABCD_1234"],
    ["WD-1A2B3C4D", "/rikishi/WD-1A2B3C4D"],
    ["r1", "/rikishi/r1"],
    ["s7", "/rikishi/s7"],
  ])("preserves safe id: %s", (safeId, expectedHref) => {
    render(<ClickableName type="rikishi" id={safeId} name="Test" />);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe(expectedHref);
  });

  it("handles null id without crashing or linking", () => {
    render(<ClickableName type="rikishi" id={malformedInput<string>(null, "component must handle null ids from unresolved entities")} name="Test" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Test")).toBeTruthy();
  });
});

describe("Convenience wrappers", () => {
  it("RikishiName passes type=rikishi and forwards props", () => {
    render(<RikishiName id="r42" name="Hakuho" className="champion" />);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe("/rikishi/r42");
    expect(link.classList.contains("champion")).toBe(true);
    expect(screen.getByText("Hakuho")).toBeTruthy();
  });

  it("RikishiName forwards children", () => {
    render(
      <RikishiName id="r42" name="Hakuho">
        <span data-testid="rikishi-child">Child</span>
      </RikishiName>
    );
    expect(screen.getByTestId("rikishi-child")).toBeTruthy();
    expect(screen.queryByText("Hakuho")).toBeNull();
  });

  it("RikishiName renders numeric 0 child instead of name", () => {
    render(
      <RikishiName id="r42" name="Hakuho">
        {0}
      </RikishiName>
    );
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.queryByText("Hakuho")).toBeNull();
  });

  it("StableName passes type=stable and forwards props", () => {
    render(<StableName id="s7" name="Miyagino" className="heya-badge" />);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe("/stable/s7");
    expect(link.classList.contains("heya-badge")).toBe(true);
    expect(screen.getByText("Miyagino")).toBeTruthy();
  });

  it("StableName forwards children", () => {
    render(
      <StableName id="s7" name="Miyagino">
        <span data-testid="stable-child">Child</span>
      </StableName>
    );
    expect(screen.getByTestId("stable-child")).toBeTruthy();
    expect(screen.queryByText("Miyagino")).toBeNull();
  });

  it("OyakataName links to /oyakata/$id when the oyakata exists in the world", () => {
    const world = worldWithOyakata("o3");
    renderWithWorld(world, <OyakataName id="o3" name="Chiganoura" className="oyakata-link" />);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe("/oyakata/o3");
    expect(link.classList.contains("oyakata-link")).toBe(true);
    expect(screen.getByText("Chiganoura")).toBeTruthy();
  });

  it("OyakataName renders plain text when the oyakata is not in the world", () => {
    renderWithWorld(worldWithOyakata("other"), <OyakataName id="o3" name="Chiganoura" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Chiganoura")).toBeTruthy();
  });

  it("OyakataName renders plain text without a game context (no dead links)", () => {
    render(<OyakataName id="o3" name="Chiganoura" />);
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Chiganoura")).toBeTruthy();
  });

  it("OyakataName forwards children", () => {
    renderWithWorld(
      worldWithOyakata("o3"),
      <OyakataName id="o3" name="Chiganoura">
        <span data-testid="oyakata-child">Child</span>
      </OyakataName>
    );
    expect(screen.getByTestId("oyakata-child")).toBeTruthy();
    expect(screen.queryByText("Chiganoura")).toBeNull();
  });
});

describe("ClickableName type=oyakata", () => {
  it("links to /oyakata/$id when the world contains the oyakata", () => {
    renderWithWorld(
      worldWithOyakata("o3"),
      <ClickableName type="oyakata" id="o3" name="Chiganoura" />
    );
    expect(screen.getByTestId("router-link").getAttribute("href")).toBe("/oyakata/o3");
  });

  it("renders plain text when the oyakata id is absent from the world", () => {
    renderWithWorld(
      makeMockWorld(),
      <ClickableName type="oyakata" id="o-missing" name="Ghost" />
    );
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Ghost")).toBeTruthy();
  });

  it("renders plain text for an unsafe id", () => {
    renderWithWorld(
      worldWithOyakata("o3"),
      <ClickableName type="oyakata" id="javascript:alert(1)" name="Bad" />
    );
    expect(screen.queryByTestId("router-link")).toBeNull();
    expect(screen.getByText("Bad")).toBeTruthy();
  });
});
