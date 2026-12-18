import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Brew, Settings } from '../../data/types';
import { adviseNextBrew } from '../dial-in';
import { draftFor, draftFromBrew } from '../draft';
import { customTarget, targetTimeOf } from '../methods';

const settings: Settings = { grinderName: 'Test', grindStep: 1, finerIsLower: true };

function shot(p: Partial<Brew> = {}): Brew {
  return {
    id: 'x',
    beanId: 'b',
    method: 'espresso',
    createdAt: '2026-11-10T07:00:00.000Z',
    grind: 12,
    temp: 93,
    dose: 18,
    yield: 36,
    time: 28,
    rating: 3,
    balance: 0,
    strength: 0,
    flavors: [],
    ...p,
  };
}

describe('your own target time', () => {
  it('uses the standard window until you set one', () => {
    assert.deepEqual(targetTimeOf('espresso', {}), [25, 32]);
    assert.deepEqual(targetTimeOf('espresso', { targetTime: [15, 22] }), [15, 22]);
    assert.deepEqual(targetTimeOf('pourover', {}), [150, 225]);
  });

  it('ignores a broken window', () => {
    assert.deepEqual(targetTimeOf('espresso', { targetTime: [30, 20] }), [25, 32]);
    assert.deepEqual(targetTimeOf('espresso', { targetTime: [-5, 20] }), [25, 32]);
  });

  it('stores nothing when the window is just the standard one', () => {
    assert.equal(customTarget('espresso', [25, 32]), undefined);
    assert.equal(customTarget('espresso', undefined), undefined);
    assert.equal(customTarget('espresso', [30, 30]), undefined);
    assert.deepEqual(customTarget('espresso', [15, 22]), [15, 22]);
  });

  it('a 20 s sour shot is too fast normally, but on target for a 15–22 s recipe', () => {
    const standard = adviseNextBrew(shot({ balance: -1, time: 20 }), settings);
    assert.equal(standard.changes[0].key, 'grind');
    assert.match(standard.body, /25–32 s/);

    const turbo = adviseNextBrew(shot({ balance: -1, time: 20, targetTime: [15, 22] }), settings);
    assert.equal(turbo.title, 'Raise the temperature');
    assert.equal(turbo.changes[0].key, 'temp');
  });

  it('a 30 s bitter shot is on time normally, but too slow for a 20–25 s recipe', () => {
    const standard = adviseNextBrew(shot({ balance: 1, time: 30 }), settings);
    assert.equal(standard.changes[0].key, 'temp');

    const quick = adviseNextBrew(shot({ balance: 1, time: 30, targetTime: [20, 25] }), settings);
    assert.equal(quick.title, 'Grind coarser');
    assert.match(quick.body, /20–25 s/);
  });

  it('carries over to the next brew of the recipe', () => {
    const last = shot({ balance: -1, time: 20, targetTime: [15, 22], createdAt: '2026-11-11T07:00:00.000Z' });
    assert.deepEqual(draftFromBrew(last, settings, undefined, false).recipe.targetTime, [15, 22]);
    assert.deepEqual(draftFromBrew(last, settings, undefined, true).recipe.targetTime, [15, 22]);
    const bean = {
      id: 'b',
      name: 'B',
      roaster: 'R',
      origin: 'O',
      process: 'washed' as const,
      roastLevel: 'light' as const,
      notes: [],
      isFavorite: false,
      isFinished: false,
      createdAt: '2026-11-01T00:00:00.000Z',
    };
    assert.deepEqual(draftFor(bean, 'espresso', [last], settings).recipe.targetTime, [15, 22]);
    assert.equal(draftFor(bean, 'pourover', [last], settings).recipe.targetTime, undefined);
  });
});
