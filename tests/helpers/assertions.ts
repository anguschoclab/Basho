/**
 * Narrowing assertion for tests. Unlike `expect(value).toBeDefined()`, the
 * return value preserves the narrowed type so tests do not need non-null
 * assertions after the check.
 */
export function assertDefined<T>(value: T | null | undefined, label?: string): T {
  if (value === null || value === undefined) {
    throw new Error(label ? `${label} should be defined` : "Expected value to be defined");
  }
  return value;
}

/**
 * Narrowing assertion for string-valued event/data fields in tests.
 */
export function assertString(value: unknown, label = "value"): string {
  if (typeof value !== "string") {
    throw new Error(`${label} should be a string`);
  }
  return value;
}

/**
 * Narrowing assertion for string-array-valued event/data fields in tests.
 */
export function assertStringArray(value: unknown, label = "value"): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`${label} should be a string array`);
  }
  return value;
}
