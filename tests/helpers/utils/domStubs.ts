/**
 * Canonical DOM/native stub seams.
 *
 * jsdom implements much of the DOM faithfully, but a few boundaries cannot
 * be exercised with real objects — e.g. a File whose size exceeds what a
 * test may allocate (the save-import gate rejects at 128 MiB). Each helper
 * here owns exactly one documented conversion so call sites stay cast-free.
 */

export interface FileSizeGateStub {
  size: number;
  text: () => Promise<string>;
}

/**
 * SEAM: partial object → full `File` interface. `File` extends `Blob` and
 * carries ~10 members (type, arrayBuffer, slice, stream, name, lastModified,
 * webkitRelativePath, …); save-import size gates read only `size` first and
 * `text` second, and a real File large enough to exercise the rejection
 * branch would allocate the full payload. Everything the consumer under test
 * touches is present; the missing surface is everything else Blob/File.
 */
export function stubFileForSizeGate(stub: FileSizeGateStub): File {
  return stub as unknown as File;
}

export interface KeyboardEventStub {
  key: string;
  preventDefault: () => void;
  target?: EventTarget | null;
  currentTarget?: EventTarget | null;
}

/**
 * SEAM: partial object → full React `KeyboardEvent<HTMLElement>`. BOUNDARY:
 * React synthetic events cannot be constructed directly in tests. MISSING
 * SURFACE: the other ~40 synthetic-event members; activation-key handlers
 * under test read only `key`/`preventDefault`/`target`/`currentTarget`.
 */
export function stubKeyboardEvent(stub: KeyboardEventStub): import("react").KeyboardEvent<HTMLElement> {
  return {
    key: stub.key,
    preventDefault: stub.preventDefault,
    target: stub.target ?? null,
    currentTarget: stub.currentTarget ?? null,
  } as unknown as import("react").KeyboardEvent<HTMLElement>;
}

/**
 * SEAM: partial canvas mock → full `CanvasRenderingContext2D`. BOUNDARY:
 * jsdom canvas — getContext returns null without the optional canvas package,
 * and the real 2D context carries ~60 members. MISSING SURFACE: everything
 * the consumer under test does not call. The intersection return type keeps
 * the passed-in mock methods fully typed at the call site so vi.fn() assertions
 * stay typechecked.
 */
export function stubCanvasContext2D<TStub extends object>(
  stub: TStub,
): CanvasRenderingContext2D & TStub {
  return stub as unknown as CanvasRenderingContext2D & TStub;
}
