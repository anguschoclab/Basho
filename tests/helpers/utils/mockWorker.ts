import { vi } from "vitest";

/**
 * Canonical Worker stub for store/worker tests. The real Worker interface is
 * structurally huge and unrelated to the two-method surface tests exercise —
 * the single documented conversion lives here so call sites stay cast-free.
 */
export interface MockWorker {
  worker: Worker;
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
}

export function mockWorker(): MockWorker {
  const postMessage = vi.fn();
  const terminate = vi.fn();
  // SEAM: partial worker stub → full Worker interface. Structurally unrelated
  // by design; everything the store under test calls is present.
  const worker = { postMessage, terminate } as unknown as Worker;
  return { worker, postMessage, terminate };
}

/**
 * Canonical worker-global seam for engine.worker tests. Worker code uses
 * `self.postMessage` / `self.onmessage` / `self.self`, none of which exist on
 * the jsdom/node globalThis. The single documented conversion lives here;
 * call sites stay cast-free and get a typed handle.
 */
export interface WorkerGlobalSurface {
  postMessage: (message: unknown) => void;
  // The real worker assigns an async handler; the void union member covers
  // sync test handlers. Tests legitimately await processing completion.
  onmessage: ((event: MessageEvent) => void | Promise<void>) | null;
  self?: unknown;
}

export function mockWorkerGlobal(): WorkerGlobalSurface {
  // SEAM: node/jsdom globalThis → worker global surface. Structurally
  // unrelated by design; tests assign the handler surface they exercise.
  return globalThis;
}
