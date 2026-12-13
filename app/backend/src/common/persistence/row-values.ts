export function readText(value: unknown): string {
  if (typeof value !== 'string') throw new Error('row is missing a string');
  return value;
}

export function readOptionalText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return readText(value);
}

export function readDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  throw new Error('row is missing a timestamp');
}

/** A nullable INT column: NULL → null; anything but a safe integer is a driver fault, never a 0 (CORE-02). */
export function readOptionalInt(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw new Error('row is missing an integer');
  return value;
}

export function readOptionalDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  return readDate(value);
}
