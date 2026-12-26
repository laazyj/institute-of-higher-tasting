import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STING_HIT, pitch, readTune, sting, theme } from '../site/js/score.js';
import { mixInto, surfaceNoise } from '../site/js/synth.js';

test('pitch names become MIDI notes', () => {
  assert.equal(pitch('A4'), 69);
  assert.equal(pitch('C4'), 60);
  assert.equal(pitch('Bb4'), 70);
  assert.equal(pitch('F#4'), 66);
  assert.throws(() => pitch('H4'), /Not a pitch/);
});

test('a tune is read into timed notes, with rests and mordents', () => {
  assert.deepEqual(readTune('A4:6 -:2 | C5~:8'), [
    { at: 0, midi: 69, len: 6 },
    { at: 8, midi: 72, len: 0.25 },
    { at: 8.25, midi: 74, len: 0.25 },
    { at: 8.5, midi: 72, len: 7.5 },
  ]);
});

test('a bar that does not add up is refused', () => {
  assert.throws(() => readTune('A4:8 | A4:7'), /Bar 2 does not add up/);
});

test('the theme is a 60 to 90 second loop and every note starts inside it', () => {
  const { seconds, notes } = theme();
  assert.ok(seconds >= 60 && seconds <= 90, `${seconds} s`);
  for (const n of notes) {
    assert.ok(n.at >= 0 && n.at < seconds, JSON.stringify(n));
    assert.ok(n.midi === undefined || (n.midi >= 36 && n.midi <= 96), JSON.stringify(n));
  }
});

test('every section of the theme has a tune for all eight bars', () => {
  const { seconds, notes } = theme();
  const lead = notes.filter((n) => ['harpsichord', 'vibes'].includes(n.voice));
  const bar = seconds / 32;
  for (let b = 0; b < 32; b++)
    assert.ok(
      lead.some((n) => n.at < (b + 1) * bar && n.at + n.len > b * bar),
      `bar ${b + 1} is empty`,
    );
});

test('the fanfare builds up to its chord and never starts a note late', () => {
  const notes = sting();
  assert.ok(notes.some((n) => n.at === 0));
  assert.ok(notes.filter((n) => n.voice === 'brass' && n.at === STING_HIT).length >= 3);
  for (const n of notes) assert.ok(n.at >= 0 && n.at < STING_HIT + 0.5);
});

test('sound that runs past the end of the loop wraps round to its start', () => {
  const loop = Float32Array.of(1, 1, 1);
  mixInto(loop, Float32Array.of(1, 2, 3), 1);
  assert.deepEqual([...loop], [4, 2, 3]);
});

test('surface noise lasts a whole number of turns and does not clip', () => {
  const samples = surfaceNoise(8000, 2);
  assert.equal(samples.length, 2 * 1.8 * 8000);
  assert.ok(samples.every(Number.isFinite));
  assert.ok(samples.every((x) => Math.abs(x) <= 1.5));
});
