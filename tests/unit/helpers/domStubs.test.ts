import { describe, expect, it, vi } from "vitest";
import { stubCanvasContext2D, stubFileForSizeGate, stubKeyboardEvent } from "@tests/helpers/utils/domStubs";

describe("stubFileForSizeGate", () => {
  it("exposes exactly the File surface a size-gate consumer reads", () => {
    const text = vi.fn();
    const file = stubFileForSizeGate({ size: 123, text });

    expect(file.size).toBe(123);
    expect(file["text"]).toBe(text);
  });

  it("does not allocate backing bytes proportional to the stubbed size", () => {
    const text = vi.fn();
    const file = stubFileForSizeGate({ size: Number.MAX_SAFE_INTEGER, text });

    // A real File of this size could never be allocated; the seam exists so
    // size-gate branches can be exercised without the payload.
    expect(file.size).toBe(Number.MAX_SAFE_INTEGER);
    expect(text).not.toHaveBeenCalled();
  });
});

describe("stubKeyboardEvent", () => {
  it("exposes the keyboard-event surface activation handlers read", () => {
    const preventDefault = vi.fn();
    const event = stubKeyboardEvent({ key: "Enter", preventDefault });

    expect(event.key).toBe("Enter");
    expect(event["preventDefault"]).toBe(preventDefault);
    expect(event.target).toBeNull();
    expect(event.currentTarget).toBeNull();
  });
});

describe("stubCanvasContext2D", () => {
  it("preserves the mock methods on the typed context intersection", () => {
    const measureText = vi.fn(() => ({ width: 42 }) as TextMetrics);
    const ctx = stubCanvasContext2D({ measureText });

    expect(ctx.measureText("x").width).toBe(42);
    expect(measureText).toHaveBeenCalledWith("x");
  });
});
