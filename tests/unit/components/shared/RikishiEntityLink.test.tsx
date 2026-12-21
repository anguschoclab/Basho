import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  RikishiAvatarLink,
  RikishiIdentityLink,
  RikishiLink,
} from "@/components/shared/RikishiEntityLink";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("RikishiLink", () => {
  it("renders a typed rikishi profile href", () => {
    render(<RikishiLink id="RK-ABC_123" name="Aobajo" />);
    const link = screen.getByRole("link", { name: "Aobajo" });
    expect(link.getAttribute("href")).toBe("/rikishi/RK-ABC_123");
  });

  it("renders children instead of name when supplied", () => {
    render(
      <RikishiLink id="r1" name="Fallback">
        <span>Custom label</span>
      </RikishiLink>
    );
    expect(screen.getByRole("link", { name: "Custom label" })).toBeTruthy();
    expect(screen.queryByText("Fallback")).toBeNull();
  });

  it("is a real keyboard-focusable anchor rather than a click-only element", () => {
    render(<RikishiLink id="r1" name="Aobajo" />);
    const link = screen.getByRole("link", { name: "Aobajo" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBeTruthy();
    link.focus();
    expect(document.activeElement).toBe(link);
  });

  it("stops click propagation", () => {
    const onParentClick = vi.fn();
    render(
      <div onClick={onParentClick}>
        <RikishiLink id="r1" name="Aobajo" />
      </div>
    );
    fireEvent.click(screen.getByRole("link", { name: "Aobajo" }));
    expect(onParentClick).not.toHaveBeenCalled();

    // Positive control: clicking outside the link still reaches the parent.
    fireEvent.click(screen.getByRole("link", { name: "Aobajo" }).parentElement!);
    expect(onParentClick).toHaveBeenCalled();
  });

  it.each(["", "../etc/passwd", "javascript:alert(1)", "朝乃山", "bad id"])(
    "renders unlinked content for unsafe or missing id %j",
    (id) => {
      render(<RikishiLink id={id} name="Aobajo" />);
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.getByText("Aobajo")).toBeTruthy();
      expect(document.body.innerHTML).not.toContain("/rikishi/");
    }
  );
});

describe("RikishiAvatarLink", () => {
  it("renders exactly one anchor containing the avatar", () => {
    render(<RikishiAvatarLink id="r1" name="Aobajo" fallback="Aobajo" size="sm" />);
    const links = screen.getAllByRole("link", { name: "View Aobajo profile" });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/rikishi/r1");
    expect(links[0].querySelector("[data-avatar]")).not.toBeNull();
  });

  it("keeps fallback avatar content inside the link", () => {
    render(<RikishiAvatarLink id="r1" name="Aobajo" fallback="Aobajo" />);
    const link = screen.getByRole("link", { name: "View Aobajo profile" });
    expect(link.textContent).toContain("Ao");
  });

  it("forwards avatar sizing and custom avatar classes", () => {
    render(
      <RikishiAvatarLink
        id="r1"
        name="Aobajo"
        fallback="Aobajo"
        size="xl"
        avatarClassName="avatar-test-class"
        className="link-test-class"
      />
    );
    const link = screen.getByRole("link", { name: "View Aobajo profile" });
    const avatar = link.querySelector("[data-avatar]") as HTMLElement;
    expect(link.classList.contains("link-test-class")).toBe(true);
    expect(avatar.classList.contains("avatar-test-class")).toBe(true);
    expect(avatar.style.width).toBe("120px");
  });

  it("renders the avatar without a link for an unsafe id", () => {
    render(<RikishiAvatarLink id="../bad" name="Aobajo" fallback="Aobajo" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Ao")).toBeTruthy();
  });
});

describe("RikishiIdentityLink", () => {
  it("wraps adjacent avatar and shikona in one shared anchor", () => {
    render(<RikishiIdentityLink id="r1" name="Aobajo" fallback="Aobajo" />);
    const links = screen.getAllByRole("link", { name: /Aobajo/ });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/rikishi/r1");
    expect(links[0].querySelector("[data-avatar]")).not.toBeNull();
    expect(links[0].textContent).toContain("Aobajo");
  });

  it("supports replacing the visible label while keeping the profile href", () => {
    render(
      <RikishiIdentityLink id="r1" name="Aobajo" fallback="Aobajo">
        <span data-testid="identity-extra">Record holder</span>
      </RikishiIdentityLink>
    );
    const link = screen.getByRole("link", { name: /Record holder/ });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(screen.getByTestId("identity-extra")).toBeTruthy();
  });

  it("renders unlinked identity content for an unsafe id", () => {
    render(<RikishiIdentityLink id="" name="Aobajo" fallback="Aobajo" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Aobajo")).toBeTruthy();
    expect(screen.getByText("Ao")).toBeTruthy();
  });
});
