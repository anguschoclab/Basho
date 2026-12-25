/**
 * verifyshim.ts — minimal vitest-compat module for the verifyrun emergency
 * runner. Test files `import { describe, it, expect, vi } from "vitest"`;
 * verifyrun registers a bun loader plugin redirecting that specifier here.
 * Delete with verifyrun.ts when the iCloud environment heals.
 */

export type TestFn = () => void | Promise<void>;
export interface Case {
  name: string;
  fn: TestFn;
  suite: string[];
}

export const cases: Case[] = [];
export const beforeEachHooks: Array<() => void> = [];
const suiteStack: string[] = [];

export function describe(name: string, fn: () => void): void {
  suiteStack.push(name);
  try {
    fn();
  } finally {
    suiteStack.pop();
  }
}

export function it(name: string, fn: TestFn): void {
  cases.push({ name, fn, suite: [...suiteStack] });
}

function interpolate(template: string, args: unknown[]): string {
  let i = 0;
  return template.replace(/%[sdifoOj%]/g, (tok) => {
    if (tok === "%%") return "%";
    const v = args[i++];
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  });
}

it.each = function each<T>(rows: readonly T[]) {
  return (template: string, fn: (row: T, ...rest: unknown[]) => void | Promise<void>): void => {
    for (const row of rows) {
      const args = Array.isArray(row) ? (row as unknown[]) : [row];
      it(interpolate(template, args), () =>
        fn(...(args as [T])) as void | Promise<void>
      );
    }
  };
} as never;

export class AssertionError extends Error {}

function fmt(v: unknown): string {
  if (typeof v === "number") return String(v);
  try {
    const s = JSON.stringify(v);
    return s.length > 200 ? s.slice(0, 200) + "…" : s;
  } catch {
    return String(v);
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  }
  return true;
}

function makeExpect(actual: unknown, negated: boolean) {
  function check(pass: boolean, msg: string): void {
    if (negated ? pass : !pass) {
      throw new AssertionError(msg);
    }
  }
  return {
    toBe(expected: unknown) {
      check(Object.is(actual, expected), `expected ${fmt(actual)} ${negated ? "not " : ""}to be ${fmt(expected)}`);
    },
    toEqual(expected: unknown) {
      check(deepEqual(actual, expected), `expected ${fmt(actual)} ${negated ? "not " : ""}to equal ${fmt(expected)}`);
    },
    toBeCloseTo(expected: number, digits = 2) {
      const tol = Math.pow(10, -digits) / 2;
      check(
        typeof actual === "number" && Math.abs(actual - expected) < tol,
        `expected ${fmt(actual)} ${negated ? "not " : ""}to be close to ${expected} (${digits} digits tol)`
      );
    },
    toBeGreaterThan(expected: number) {
      check(typeof actual === "number" && actual > expected, `expected ${fmt(actual)} ${negated ? "not " : ""}> ${expected}`);
    },
    toBeGreaterThanOrEqual(expected: number) {
      check(typeof actual === "number" && actual >= expected, `expected ${fmt(actual)} ${negated ? "not " : ""}>= ${expected}`);
    },
    toBeLessThan(expected: number) {
      check(typeof actual === "number" && actual < expected, `expected ${fmt(actual)} ${negated ? "not " : ""}< ${expected}`);
    },
    toBeLessThanOrEqual(expected: number) {
      check(typeof actual === "number" && actual <= expected, `expected ${fmt(actual)} ${negated ? "not " : ""}<= ${expected}`);
    },
    toBeNull() {
      check(actual === null, `expected ${fmt(actual)} ${negated ? "not " : ""}to be null`);
    },
    toBeDefined() {
      check(actual !== undefined, `expected value ${negated ? "not " : ""}to be defined`);
    },
    toBeTruthy() {
      check(Boolean(actual), `expected ${fmt(actual)} ${negated ? "not " : ""}to be truthy`);
    },
    toBeFalsy() {
      check(!actual, `expected ${fmt(actual)} ${negated ? "not " : ""}to be falsy`);
    },
    toContain(expected: unknown) {
      if (typeof actual === "string") {
        check(
          actual.includes(String(expected)),
          `expected string ${negated ? "not " : ""}to contain ${fmt(expected)}`
        );
        return;
      }
      const arr = actual as unknown[];
      check(
        Array.isArray(arr) && arr.includes(expected),
        `expected array ${negated ? "not " : ""}to contain ${fmt(expected)}`
      );
    },
    toHaveLength(expected: number) {
      const arr = actual as { length?: number };
      check(arr?.length === expected, `expected length ${arr?.length} ${negated ? "not " : ""}to be ${expected}`);
    },
    toBeInstanceOf(expected: unknown) {
      check(actual instanceof (expected as never), `expected value ${negated ? "not " : ""}to be instance`);
    },
    toBeUndefined() {
      check(actual === undefined, `expected ${fmt(actual)} ${negated ? "not " : ""}to be undefined`);
    },
    toThrow(expected?: string | RegExp) {
      let threw = false;
      let msg = "";
      try {
        (actual as () => void)();
      } catch (e) {
        threw = true;
        msg = e instanceof Error ? e.message : String(e);
      }
      if (!negated && threw && expected) {
        const ok = typeof expected === "string" ? msg.includes(expected) : expected.test(msg);
        if (!ok) throw new AssertionError(`threw but message "${msg}" does not match ${String(expected)}`);
      }
      check(threw, `expected function ${negated ? "not " : ""}to throw`);
    },
    toBeNaN() {
      check(typeof actual === "number" && Number.isNaN(actual), `expected ${fmt(actual)} ${negated ? "not " : ""}to be NaN`);
    },
    toMatch(expected: string | RegExp) {
      const s = String(actual);
      const ok = typeof expected === "string" ? s.includes(expected) : expected.test(s);
      check(ok, `expected ${fmt(s).slice(0, 120)} ${negated ? "not " : ""}to match ${String(expected)}`);
    },
    toHaveProperty(key: string) {
      check(
        actual != null && Object.prototype.hasOwnProperty.call(actual, key),
        `expected object ${negated ? "not " : ""}to have property ${key}`
      );
    },
    toBeGreaterThanOrEqualTo() {
      throw new Error("typo matcher — use toBeGreaterThanOrEqual");
    },
  };
}

export function expect(actual: unknown) {
  const base = makeExpect(actual, false);
  return Object.assign(base, { not: makeExpect(actual, true) });
}

export function beforeEach(fn: () => void): void {
  beforeEachHooks.push(fn);
}

export function afterEach(_fn: () => void): void {
  // not needed by current verification targets
}

export const vi = {
  mock: (_spec: string, _factory?: unknown) => {
    // No-op: physics isolation is achieved by verifyrun's --isolate-kimarite
    // array mutation. True module replacement is beyond shim scope.
  },
  fn: () => () => undefined,
  spyOn: () => {
    throw new Error("vi.spyOn unsupported in verifyshim");
  },
  useFakeTimers: () => {},
  useRealTimers: () => {},
};
