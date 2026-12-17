import assert from 'node:assert/strict';
import { test } from 'node:test';

import { makeSampleData } from '../../data/seed';
import type { Bean } from '../../data/types';
import { byVerdict, gradeLabel } from '../grade';

function bag(name: string, p: Partial<Bean> = {}): Bean {
  return {
    id: name,
    name,
    roaster: 'R',
    origin: 'O',
    process: 'washed',
    roastLevel: 'light',
    notes: [],
    isFavorite: false,
    isFinished: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...p,
  };
}

test('grades read as words', () => {
  assert.equal(gradeLabel(5), 'Loved it');
  assert.equal(gradeLabel(1), 'Didn’t like it');
  assert.equal(gradeLabel(undefined), undefined);
  assert.equal(gradeLabel(0), undefined);
});

test('best bags come first, ungraded last', () => {
  const bags = [
    bag('ungraded', { createdAt: '2026-06-01T00:00:00.000Z' }),
    bag('meh', { grade: 2, buyAgain: false }),
    bag('loved-old', { grade: 5 }),
    bag('loved-but-no', { grade: 5, buyAgain: false, createdAt: '2026-05-01T00:00:00.000Z' }),
    bag('loved-rebuy', { grade: 5, buyAgain: true, createdAt: '2025-01-01T00:00:00.000Z' }),
    bag('liked', { grade: 4, buyAgain: true }),
  ];
  assert.deepEqual(
    [...bags].sort(byVerdict).map((b) => b.name),
    ['loved-rebuy', 'loved-old', 'loved-but-no', 'liked', 'meh', 'ungraded'],
  );
});

test('the sample journal has graded and ungraded bags', () => {
  const { beans } = makeSampleData();
  assert.ok(beans.some((b) => b.grade === undefined));
  assert.ok(beans.some((b) => b.isFinished && b.grade !== undefined && b.buyAgain === false));
  assert.ok(beans.every((b) => b.grade === undefined || (b.grade >= 1 && b.grade <= 5)));
});
