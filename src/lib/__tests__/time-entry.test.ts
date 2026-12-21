import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatTimeDigits, secondsFromDigits, timeDigits } from '../time-entry';

test('typing fills in from the right, like a kitchen timer', () => {
  let text = '';
  const shown: string[] = [];
  for (const key of ['3', '8']) {
    text = formatTimeDigits(timeDigits(text + key));
    shown.push(text);
  }
  assert.deepEqual(shown, ['0:03', '0:38']);
  assert.equal(secondsFromDigits(timeDigits(text)), 38);
});

test('minutes for filter brews', () => {
  assert.equal(formatTimeDigits('330'), '3:30');
  assert.equal(secondsFromDigits('330'), 210);
  assert.equal(formatTimeDigits('1234'), '12:34');
  assert.equal(secondsFromDigits('1234'), 754);
});

test('backspace removes the last digit', () => {
  assert.equal(formatTimeDigits(timeDigits('0:3')), '0:03');
  assert.equal(formatTimeDigits(timeDigits('0:0')), '');
  assert.equal(secondsFromDigits(timeDigits('0:0')), undefined);
});

test('pasted times and stray characters', () => {
  assert.equal(secondsFromDigits(timeDigits('1:05')), 65);
  assert.equal(secondsFromDigits(timeDigits(' 0:38 s')), 38);
  assert.equal(timeDigits('abc'), '');
});

test('seconds past 59 roll into minutes', () => {
  assert.equal(secondsFromDigits('90'), 90);
  assert.equal(secondsFromDigits('185'), 145);
});

test('no more than four digits', () => {
  assert.equal(timeDigits('12345'), '1234');
  assert.equal(formatTimeDigits(timeDigits('12:345')), '12:34');
});
