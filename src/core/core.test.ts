import { fmtDateTime } from './dates';
import { formatMoney, parseDecimal, parseMoney, roundHalfAway } from './money';
import { ar, en } from './strings';

test('money is formatted like the Flutter app', () => {
  expect(formatMoney(0)).toBe('₪0.00');
  expect(formatMoney(123456)).toBe('₪1,234.56');
  expect(formatMoney(-500)).toBe('-₪5.00');
  expect(formatMoney(100000000)).toBe('₪1,000,000.00');
});

test('money input accepts a comma or a dot and never NaN', () => {
  expect(parseMoney('20.5')).toBe(2050);
  expect(parseMoney('20,5')).toBe(2050);
  expect(parseMoney(' 7 ')).toBe(700);
  expect(parseMoney('')).toBe(0);
  expect(parseMoney('1.2.3')).toBe(0);
  expect(parseDecimal('abc')).toBeNull();
});

test('halves round away from zero, as in Dart', () => {
  expect(roundHalfAway(2.5)).toBe(3);
  expect(roundHalfAway(-2.5)).toBe(-3);
});

test('both languages have the same strings', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort());
});

test('dates', () => {
  expect(fmtDateTime(new Date(2026, 0, 5, 9, 3))).toBe('2026-01-05 09:03');
});
