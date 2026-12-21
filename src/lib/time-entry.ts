/**
 * Typing a time like a kitchen timer: digits fill in from the right, so 3-8
 * reads 0:38 and 3-3-0 reads 3:30. Only digits are needed, which suits the
 * phone's number pad (it has no ":" key).
 */

/** Longest time you can type: 99:59. */
export const MAX_TIME_DIGITS = 4;

/** The digits of what was typed or pasted, without leading zeros, at most four. */
export function timeDigits(text: string): string {
  return text.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_TIME_DIGITS);
}

/** Shows typed digits as a time while you type: "38" → "0:38", "330" → "3:30". */
export function formatTimeDigits(digits: string): string {
  if (!digits) return '';
  const padded = digits.padStart(3, '0');
  return `${Number(padded.slice(0, -2))}:${padded.slice(-2)}`;
}

/** Seconds for typed digits. Seconds past 59 roll into minutes, like a microwave: "90" → 90 s. */
export function secondsFromDigits(digits: string): number | undefined {
  if (!digits) return undefined;
  const n = Number(digits);
  return Math.floor(n / 100) * 60 + (n % 100);
}
