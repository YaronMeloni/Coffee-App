import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Bean, Brew, Settings } from '../../data/types';
import { ageNoteFor, bagAgeOn, brewAge, describeDrift, learnGrindDrift } from '../aging';

const settings: Settings = { grinderName: 'Test', grindStep: 0.5, finerIsLower: true };
const now = new Date(2026, 11, 22, 9, 0); // 22 Dec

function bean(id: string, roastDate?: string): Bean {
  return {
    id,
    name: id,
    roaster: 'R',
    origin: 'Blend',
    process: 'washed',
    roastLevel: 'medium',
    roastDate,
    notes: [],
    isFavorite: false,
    isFinished: false,
    createdAt: '2026-11-01T00:00:00.000Z',
  };
}

let n = 0;
/** A brew made on a given day of December/November, at a given grind. */
function brew(b: Bean, day: string, grind: number, p: Partial<Brew> = {}): Brew {
  return {
    id: `b${n++}`,
    beanId: b.id,
    method: 'espresso',
    createdAt: new Date(`${day}T08:00:00`).toISOString(),
    grind,
    temp: 93,
    dose: 18,
    yield: 36,
    time: 28,
    rating: 4,
    balance: 0,
    strength: 0,
    flavors: [],
    ...p,
  };
}

// Roasted 15 Nov: day 30 is 15 Dec, so on 22 Dec the bag is 37 days old.
const sumatran = bean('sumatran', '2026-11-15');

test('bag age on a day, and at each brew', () => {
  assert.equal(bagAgeOn(sumatran, now), 37);
  assert.equal(brewAge(brew(sumatran, '2026-11-25', 14), sumatran), 10);
  assert.equal(bagAgeOn(bean('x'), now), undefined);
});

test('learns your direction from good brews at different ages', () => {
  const brews = [brew(sumatran, '2026-11-25', 14), brew(sumatran, '2026-12-09', 15)]; // day 10 → 24: +1 in 14 days
  const drift = learnGrindDrift(sumatran, 'espresso', brews, [sumatran])!;
  assert.equal(drift.source, 'this coffee');
  assert.equal(drift.perWeek, 0.5);
  assert.equal(describeDrift(drift, settings), 'As this coffee aged, you’ve ground about 0.5 coarser per week.');
  // Same numbers on a grinder where higher is finer read as finer.
  assert.match(describeDrift(drift, { ...settings, finerIsLower: false }), /0\.5 finer per week/);
});

test('only good brews count, and they must be far enough apart', () => {
  const sour = brew(sumatran, '2026-12-09', 18, { rating: 2, balance: -1 });
  assert.equal(learnGrindDrift(sumatran, 'espresso', [brew(sumatran, '2026-11-25', 14), sour], [sumatran]), undefined);
  const close = [brew(sumatran, '2026-11-25', 14), brew(sumatran, '2026-11-28', 15)]; // 3 days apart
  assert.equal(learnGrindDrift(sumatran, 'espresso', close, [sumatran]), undefined);
});

test('a new coffee borrows the trend from your other coffees made the same way', () => {
  const italy = bean('italy', '2026-11-01');
  const brews = [brew(italy, '2026-11-10', 12), brew(italy, '2026-11-24', 13)];
  const drift = learnGrindDrift(sumatran, 'espresso', brews, [sumatran, italy])!;
  assert.equal(drift.source, 'other coffees');
  assert.equal(drift.perWeek, 0.5);
  assert.equal(learnGrindDrift(sumatran, 'pourover', brews, [sumatran, italy]), undefined);
});

test('no note while the bag is at its peak', () => {
  const fresh = bean('fresh', '2026-12-01'); // day 21
  assert.equal(ageNoteFor(fresh, 'espresso', [], [fresh], settings, now), undefined);
});

test('past the peak with nothing learned yet: a heads-up without a number', () => {
  const brews = [brew(sumatran, '2026-12-14', 15)]; // last brew at day 29
  const note = ageNoteFor(sumatran, 'espresso', brews, [sumatran], settings, now)!;
  assert.equal(note.title, 'Past its peak');
  assert.equal(note.days, 37);
  assert.equal(note.grindDelta, undefined);
  assert.match(note.body, /Dialed learns which way/);
});

test('past the peak with a learned trend: suggests a change for the days since your last brew', () => {
  const brews = [
    brew(sumatran, '2026-11-25', 14), // day 10
    brew(sumatran, '2026-12-09', 15), // day 24
    brew(sumatran, '2026-12-08', 15, { rating: 3, balance: -1 }),
  ];
  // Last brew at day 24, now day 37: 13 days at 0.5 a week ≈ 0.93, rounded to the grinder's 0.5 steps = 1.
  const note = ageNoteFor(sumatran, 'espresso', brews, [sumatran], settings, now)!;
  assert.equal(note.grindDelta, 1);
  assert.match(note.body, /13 days older than at your last brew/);
  assert.match(note.body, /0\.5 coarser per week/);
});

test('once you have brewed past the peak, the note only returns with a change worth making', () => {
  const learned = [brew(sumatran, '2026-11-25', 14), brew(sumatran, '2026-12-09', 15)];
  const yesterday = brew(sumatran, '2026-12-21', 15.5, { rating: 3, balance: 0 }); // day 36
  assert.equal(ageNoteFor(sumatran, 'espresso', [...learned, yesterday], [sumatran], settings, now), undefined);
  const nothingLearned = [brew(sumatran, '2026-12-21', 15.5)];
  assert.equal(ageNoteFor(sumatran, 'espresso', nothingLearned, [sumatran], settings, now), undefined);
});

test('first brew past the peak with a trend but no gap worth a step: says to keep the grind', () => {
  const brews = [brew(sumatran, '2026-11-25', 14), brew(sumatran, '2026-12-09', 15), brew(sumatran, '2026-12-15', 15)]; // last at day 30
  const note = ageNoteFor(sumatran, 'espresso', brews, [sumatran], settings, new Date(2026, 11, 16, 9))!; // day 31
  assert.equal(note.grindDelta, undefined);
  assert.match(note.body, /Your last brew was 1 day ago, so keep your grind/);
});

test('a suggestion is a nudge: never more than 3 steps', () => {
  const steep = [brew(sumatran, '2026-11-20', 10), brew(sumatran, '2026-11-26', 16)]; // +6 in 6 days
  const old = bean('sumatran', '2026-11-15');
  const note = ageNoteFor(old, 'espresso', steep, [old], settings, now)!;
  assert.equal(note.grindDelta, 1.5);
});
