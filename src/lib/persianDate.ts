export type PersianDate = { year: number; month: number; day: number };

export const persianMonths = [
  'Farvardin (فروردین)', 'Ordibehesht (اردیبهشت)', 'Khordad (خرداد)', 'Tir (تیر)',
  'Mordad (مرداد)', 'Shahrivar (شهریور)', 'Mehr (مهر)', 'Aban (آبان)',
  'Azar (آذر)', 'Dey (دی)', 'Bahman (بهمن)', 'Esfand (اسفند)',
];

const persianFormat = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric',
});

function fromDate(date: Date): PersianDate {
  const parts = persianFormat.formatToParts(date);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: read('year'), month: read('month'), day: read('day') };
}

export function gregorianToPersian(iso: string): PersianDate | null {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : fromDate(date);
}

/** Returns the Gregorian YYYY-MM-DD date, or null if the Persian date does not exist. */
export function persianToGregorian({ year, month, day }: PersianDate): string | null {
  const dayOfYear = (month <= 7 ? (month - 1) * 31 : (month - 1) * 30 + 6) + day - 1;
  // Nowruz falls on about 21 March; the nearby offsets cover the drift between the calendars.
  for (const drift of [0, -1, 1, -2, 2]) {
    const date = new Date(Date.UTC(year + 621, 2, 21 + dayOfYear + drift));
    const found = fromDate(date);
    if (found.year === year && found.month === month && found.day === day) return date.toISOString().slice(0, 10);
  }
  return null;
}

export function toLatinDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}
