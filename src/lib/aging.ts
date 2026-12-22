import type { Bean, Brew, BrewMethod, Settings } from '@/data/types';

import { clamp, daysBetween, parseLocalDate, roundToStep, trimNumber } from './format';
import { PEAK_UNTIL } from './freshness';
import { brewsForBean } from './stats';

/**
 * Coffee changes as it ages, and so does the grind it needs. Which way depends
 * on the coffee, the roast and the grinder, so instead of a fixed rule Dialed
 * learns the direction from your own good brews at different bag ages.
 */

/** How old the bag was on a given day: days since roasting. Unknown without a roast date. */
export function bagAgeOn(bean: Pick<Bean, 'roastDate'> | undefined, when: Date): number | undefined {
  if (!bean?.roastDate) return undefined;
  return Math.max(0, daysBetween(parseLocalDate(bean.roastDate), when));
}

/** How old the bag was when this brew was made. */
export function brewAge(brew: Brew, bean: Pick<Bean, 'roastDate'> | undefined): number | undefined {
  return bagAgeOn(bean, new Date(brew.createdAt));
}

/** "bag 22 days old", for a brew's details. */
export function bagAgeLabel(days: number): string {
  return days === 0 ? 'roasted that day' : `bag ${days} day${days === 1 ? '' : 's'} old`;
}

export interface GrindDrift {
  /** Change in grinder numbers per week of bag age: + means a higher number. */
  perWeek: number;
  /** Learned from this coffee, or from your other coffees made the same way (same grinder). */
  source: 'this coffee' | 'other coffees';
}

/** Good brews need to be at least this many days of bag age apart to show a trend. */
export const MIN_AGE_SPAN = 5;

/** A brew you were happy with: its grind was right for the bag's age. */
const isGood = (b: Brew) => b.rating >= 4 && b.balance === 0;

/** Least-squares slope of grind against bag age, in grinder numbers per day. */
function slope(points: { age: number; grind: number }[]): number | undefined {
  if (points.length < 2) return undefined;
  const ages = points.map((p) => p.age);
  if (Math.max(...ages) - Math.min(...ages) < MIN_AGE_SPAN) return undefined;
  const n = points.length;
  const ma = ages.reduce((s, a) => s + a, 0) / n;
  const mg = points.reduce((s, p) => s + p.grind, 0) / n;
  const cov = points.reduce((s, p) => s + (p.age - ma) * (p.grind - mg), 0);
  const varA = points.reduce((s, p) => s + (p.age - ma) ** 2, 0);
  return cov / varA;
}

function beanSlope(bean: Bean, method: BrewMethod, brews: Brew[]): number | undefined {
  const points = brewsForBean(brews, bean.id, method)
    .filter(isGood)
    .map((b) => ({ age: brewAge(b, bean), grind: b.grind }))
    .filter((p): p is { age: number; grind: number } => p.age !== undefined);
  return slope(points);
}

/** How your grind moved as bags aged: this coffee first, else your other coffees with the same method. */
export function learnGrindDrift(
  bean: Bean | undefined,
  method: BrewMethod,
  brews: Brew[],
  beans: Bean[],
): GrindDrift | undefined {
  const own = bean ? beanSlope(bean, method, brews) : undefined;
  if (own !== undefined) return { perWeek: own * 7, source: 'this coffee' };
  const others = beans
    .filter((b) => b.id !== bean?.id)
    .map((b) => beanSlope(b, method, brews))
    .filter((s): s is number => s !== undefined)
    .sort((a, b) => a - b);
  if (others.length === 0) return undefined;
  const mid = Math.floor(others.length / 2);
  const median = others.length % 2 ? others[mid] : (others[mid - 1] + others[mid]) / 2;
  return { perWeek: median * 7, source: 'other coffees' };
}

/** "coarser" or "finer" for a change in grinder numbers, on your grinder. */
function direction(delta: number, settings: Settings): 'coarser' | 'finer' {
  return delta > 0 === settings.finerIsLower ? 'coarser' : 'finer';
}

/** "As this coffee aged, you've ground about 0.5 coarser per week." */
export function describeDrift(drift: GrindDrift, settings: Settings): string {
  const who = drift.source === 'this coffee' ? 'As this coffee aged' : 'As your other coffees aged';
  const rate = roundToStep(Math.abs(drift.perWeek), 0.1);
  if (rate < settings.grindStep / 2 || rate === 0) return `${who}, you’ve kept about the same grind.`;
  return `${who}, you’ve ground about ${trimNumber(rate, 1)} ${direction(drift.perWeek, settings)} per week.`;
}

export interface AgeNote {
  /** How old the bag is today. */
  days: number;
  title: string;
  body: string;
  /** A grind change to suggest, added to the grind in the form. Absent for a heads-up. */
  grindDelta?: number;
}

/** At most this many grinder steps from one suggestion: a nudge, not a leap. */
const MAX_STEPS = 3;

/**
 * Once a bag is past its peak, a note under the dials. With a learned trend it
 * suggests a grind change for the days since your last brew; without one it's a
 * heads-up. It appears for the first brew past the peak, and after that only
 * when there's a change worth suggesting, so it doesn't nag.
 */
export function ageNoteFor(
  bean: Bean | undefined,
  method: BrewMethod,
  brews: Brew[],
  beans: Bean[],
  settings: Settings,
  now = new Date(),
): AgeNote | undefined {
  const days = bagAgeOn(bean, now);
  if (!bean || days === undefined || days <= PEAK_UNTIL) return undefined;

  const last = brewsForBean(brews, bean.id, method)[0];
  const lastAge = last ? brewAge(last, bean) : undefined;
  const gap = lastAge === undefined ? 0 : days - lastAge;
  const firstPastPeak = lastAge === undefined || lastAge <= PEAK_UNTIL;
  const drift = learnGrindDrift(bean, method, brews, beans);

  const step = settings.grindStep;
  const raw = drift && last && gap > 0 ? (drift.perWeek / 7) * gap : 0;
  const delta = roundToStep(clamp(raw, -MAX_STEPS * step, MAX_STEPS * step), step);
  const suggest = Math.abs(delta) >= step;
  if (!firstPastPeak && !suggest) return undefined;

  const title = 'Past its peak';
  if (suggest && drift) {
    return {
      days,
      title,
      body: `It’s ${gap} day${gap === 1 ? '' : 's'} older than at your last brew. ${describeDrift(drift, settings)}`,
      grindDelta: delta,
    };
  }
  if (drift) {
    const since = last ? ` Your last brew was ${gap} day${gap === 1 ? '' : 's'} ago, so keep your grind for now.` : '';
    return { days, title, body: `${describeDrift(drift, settings)}${since}` };
  }
  return {
    days,
    title,
    body: 'Older coffee often needs a small grind change. Log this brew as usual: after a couple of good brews at different ages, Dialed learns which way your coffee goes.',
  };
}
