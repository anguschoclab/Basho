/**
 * Central, explicit escape hatch for tests of malformed external/runtime
 * input. The reason is mandatory so every use documents which defensive path
 * it is exercising. This is the only approved place to erase fixture type
 * information for malformed-input tests.
 */
export function malformedInput<T>(value: unknown, reason: string): T {
  if (reason.trim().length === 0) {
    throw new Error("malformedInput requires a reason describing the defensive path under test");
  }
  return value as T;
}
