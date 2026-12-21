/**
 * Unit tests for the shared keyboard-activation handler used by
 * role="button" elements across the app.
 */

import { describe, it, expect, vi } from "vitest";
import type { KeyboardEvent } from "react";
import { activationKeyHandler } from "@/lib/a11y";
import { stubKeyboardEvent } from "@tests/helpers/utils/domStubs";

function fakeKeyEvent(key: string, target?: HTMLElement, currentTarget?: HTMLElement) {
  const preventDefault = vi.fn();
  const event = stubKeyboardEvent({
    key,
    preventDefault,
    target: target ?? null,
    currentTarget: currentTarget ?? null,
  });
  return { event, preventDefault };
}

describe("activationKeyHandler", () => {
  it("fires the action and prevents default on Enter", () => {
    const action = vi.fn();
    const { event, preventDefault } = fakeKeyEvent("Enter");
    activationKeyHandler(action)(event);
    expect(action).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it("fires the action and prevents default on Space", () => {
    const action = vi.fn();
    const { event, preventDefault } = fakeKeyEvent(" ");
    activationKeyHandler(action)(event);
    expect(action).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it("ignores non-activation keys", () => {
    const action = vi.fn();
    for (const key of ["Escape", "Tab", "a", "ArrowDown", "Enter2"]) {
      const { event, preventDefault } = fakeKeyEvent(key);
      activationKeyHandler(action)(event);
      expect(preventDefault).not.toHaveBeenCalled();
    }
    expect(action).not.toHaveBeenCalled();

    // Positive control: the very same handler instance fires on a real
    // activation key — the negatives above are key filtering, not a dead handler.
    const { event } = fakeKeyEvent("Enter");
    activationKeyHandler(action)(event);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("selfOnly: ignores keys that bubbled up from a descendant", () => {
    const action = vi.fn();
    const { event, preventDefault } = fakeKeyEvent("Enter", {} as HTMLElement, {} as HTMLElement);
    activationKeyHandler(action, { selfOnly: true })(event);
    expect(action).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();

    // Positive control: the same handler fires when the key event originates
    // on the target itself — the negatives above are bubble filtering.
    const self = {} as HTMLElement;
    const direct = fakeKeyEvent("Enter", self, self);
    activationKeyHandler(action, { selfOnly: true })(direct.event);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("selfOnly: fires when the event targets the element itself", () => {
    const action = vi.fn();
    const el = {} as HTMLElement;
    const { event, preventDefault } = fakeKeyEvent("Enter", el, el);
    activationKeyHandler(action, { selfOnly: true })(event);
    expect(action).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });
});
