import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readings } from '../site/js/art.js';

test('guests with the same or nearly the same reading share one needle, left to right', () => {
  const pins = [
    { name: 'Ana', value: 1 },
    { name: 'Tom', value: 1 / 3 },
    { name: 'Jun', value: 0 },
    { name: 'Elif', value: 0.36 },
    { name: 'Mei', value: 1 },
  ];
  assert.deepEqual(readings(pins), [
    { value: 0, names: ['Jun'] },
    { value: 0.35, names: ['Tom', 'Elif'] },
    { value: 1, names: ['Ana', 'Mei'] },
  ]);
});
