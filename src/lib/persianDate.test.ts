import { describe, expect, it } from 'vitest';
import { gregorianToPersian, persianToGregorian, toLatinDigits } from './persianDate';

describe('Persian dates', () => {
  it.each([
    [1300, 1, 1, '1921-03-21'],
    [1357, 11, 22, '1979-02-11'],
    [1399, 1, 1, '2020-03-20'],
    [1403, 12, 30, '2025-03-20'],
  ])('converts %i/%i/%i to and from Gregorian', (year, month, day, iso) => {
    expect(persianToGregorian({ year, month, day })).toBe(iso);
    expect(gregorianToPersian(iso)).toEqual({ year, month, day });
  });

  it('rejects dates that do not exist', () => {
    expect(persianToGregorian({ year: 1402, month: 12, day: 30 })).toBeNull();
    expect(persianToGregorian({ year: 1402, month: 7, day: 31 })).toBeNull();
  });

  it('accepts Persian and Arabic digits', () => {
    expect(toLatinDigits('۱۳۵۷ ٢٢')).toBe('1357 22');
  });
});
