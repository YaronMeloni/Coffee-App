import { daysBetween, parseLocalDate } from './format';

export type FreshnessStage = 'resting' | 'peak' | 'fading' | 'stale';

export interface Freshness {
  /** Days since roasting. */
  days: number;
  stage: FreshnessStage;
  /** The stage in a word or two: "Peak". */
  label: string;
  /** How old the coffee is: "22 days old" (or "Roasted today"). */
  age: string;
  /** How long ago it was roasted: "22 days ago", "yesterday", "today". */
  ago: string;
  /** What the stage means right now: "Peak for 8 more days", "Resting · ready in 4 days". */
  outlook: string;
  hint: string;
}

/** Coffee rests until this many days after roasting… */
export const REST_DAYS = 7;
/** …is at its best up to and including this day… */
export const PEAK_UNTIL = 30;
/** …and then slowly fades, until it's past its prime after this day. */
export const FADING_UNTIL = 50;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Coffee needs a few days to de-gas after roasting, tastes its best for a few
 * weeks, then slowly goes flat. These windows are a sensible middle ground
 * between espresso (likes more rest) and filter (ready sooner).
 */
export function freshnessOf(roastDate: string | undefined, now = new Date()): Freshness | undefined {
  if (!roastDate) return undefined;
  const days = Math.max(0, daysBetween(parseLocalDate(roastDate), now));
  const age = days === 0 ? 'Roasted today' : `${plural(days, 'day')} old`;
  const ago = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  const base = { days, age, ago };
  if (days < REST_DAYS) {
    const left = REST_DAYS - days;
    return {
      ...base,
      stage: 'resting',
      label: 'Resting',
      outlook: `Resting · ready ${left === 1 ? 'tomorrow' : `in ${left} days`}`,
      hint: 'Still de-gassing after the roast.',
    };
  }
  if (days <= PEAK_UNTIL) {
    const left = PEAK_UNTIL - days;
    return {
      ...base,
      stage: 'peak',
      label: 'Peak',
      outlook: left === 0 ? 'Peak · last day' : `Peak for ${plural(left, 'more day')}`,
      hint: 'In its sweet spot.',
    };
  }
  if (days <= FADING_UNTIL) {
    return {
      ...base,
      stage: 'fading',
      label: 'Fading',
      outlook: 'Fading',
      hint: 'Its grind may need adjusting as it ages.',
    };
  }
  return {
    ...base,
    stage: 'stale',
    label: 'Past prime',
    outlook: 'Past prime',
    hint: 'Flavour is fading. Finish it soon.',
  };
}
