/** 123456 -> "₪1,234.56". Amounts are whole agorot everywhere. */
export function formatMoney(cents: number): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${cents < 0 ? '-' : ''}₪${whole}.${(abs % 100).toString().padStart(2, '0')}`;
}

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** Dart's `double.tryParse` after swapping a comma for a dot; null when it is not a number. */
export function parseDecimal(text: string): number | null {
  const v = text.trim().replace(/,/g, '.');
  return DECIMAL.test(v) ? Number(v) : null;
}

/** "20.5" -> 2050. Anything that is not a number is 0. */
export const parseMoney = (text: string): number => roundHalfAway((parseDecimal(text) ?? 0) * 100);

/** Dart's `round()`: halves go away from zero, where Math.round sends -0.5 to 0. */
export function roundHalfAway(n: number): number {
  return n < 0 ? -Math.round(-n) || 0 : Math.round(n);
}

/** An amount as the user would type it: 2000 -> "20", 2050 -> "20.50". */
export const moneyInput = (cents: number): string => (cents % 100 === 0 ? `${cents / 100}` : (cents / 100).toFixed(2));
export const parseCount = (text: string): number => (/^[+-]?\d+$/.test(text.trim()) ? Number(text) : 0);
/** "₪1234.50", the way the supplier screens write it: no thousands separator. */
export const plainMoney = (cents: number, decimals = 2): string => `₪${(cents / 100).toFixed(decimals)}`;
