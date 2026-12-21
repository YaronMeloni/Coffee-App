import assert from 'node:assert/strict';
import { test } from 'node:test';

import { freshnessOf } from '../freshness';

const now = new Date(2026, 11, 21, 13, 47); // 21 Dec, the user's screenshot

test('the number is days since roasting, so a later roast is younger', () => {
  const littleItaly = freshnessOf('2026-11-29', now)!;
  const sumatran = freshnessOf('2026-11-26', now)!;
  assert.equal(littleItaly.days, 22);
  assert.equal(sumatran.days, 25);
  assert.equal(littleItaly.age, '22 days old');
  assert.equal(littleItaly.ago, '22 days ago');
});

test('peak says how much longer it lasts', () => {
  assert.equal(freshnessOf('2026-11-29', now)!.outlook, 'Peak for 8 more days');
  assert.equal(freshnessOf('2026-11-26', now)!.outlook, 'Peak for 5 more days');
  assert.equal(freshnessOf('2026-11-22', now)!.outlook, 'Peak for 1 more day');
  assert.equal(freshnessOf('2026-11-21', now)!.outlook, 'Peak · last day');
  assert.equal(freshnessOf('2026-12-14', now)!.outlook, 'Peak for 23 more days');
});

test('resting says when it will be ready', () => {
  const today = freshnessOf('2026-12-21', now)!;
  assert.equal(today.stage, 'resting');
  assert.equal(today.age, 'Roasted today');
  assert.equal(today.ago, 'today');
  assert.equal(today.outlook, 'Resting · ready in 7 days');
  const yesterday = freshnessOf('2026-12-20', now)!;
  assert.equal(yesterday.age, '1 day old');
  assert.equal(yesterday.ago, 'yesterday');
  assert.equal(freshnessOf('2026-12-15', now)!.outlook, 'Resting · ready tomorrow');
});

test('after the peak', () => {
  assert.equal(freshnessOf('2026-11-20', now)!.stage, 'fading');
  assert.equal(freshnessOf('2026-11-20', now)!.outlook, 'Fading');
  assert.equal(freshnessOf('2026-11-01', now)!.stage, 'fading');
  assert.equal(freshnessOf('2026-10-31', now)!.label, 'Past prime');
});

test('a roast date in the future counts as today', () => {
  assert.equal(freshnessOf('2026-12-25', now)!.age, 'Roasted today');
});
