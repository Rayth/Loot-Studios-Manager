import assert from 'node:assert/strict';

/** Positive regression expectations must fail clearly if required evidence is absent. */
export function requireValue<T>(value: T): NonNullable<T> {
  assert(value !== undefined && value !== null, 'Expected regression evidence to be present');
  return value;
}
