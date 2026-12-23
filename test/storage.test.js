import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FILE_FORMAT,
  LIMITS,
  STORAGE_KEY,
  backupFileName,
  blankParty,
  cleanText,
  loadMusicOn,
  loadParty,
  normalizeParty,
  partyFromFile,
  partyToFile,
  saveMusicOn,
  saveParty,
} from '../site/js/storage.js';

const party = () => ({
  v: 1,
  party: 'Christmas tasting',
  players: [
    { id: 'p1', name: 'Ana' },
    { id: 'p2', name: 'Tom' },
  ],
  rounds: [
    {
      id: 'r1',
      name: 'Honey',
      samples: [
        { id: 's1', what: 'Manuka', t: { price: 1, nature: 1 } },
        { id: 's2', what: 'Squeezy', t: { price: -1 } },
      ],
    },
  ],
  picks: { p1: { r1: 's1' }, p2: { r1: 's2' } },
  mode: 'full',
  cur: 'r1',
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), map: m };
}

test('a valid party survives normalisation unchanged', () => {
  assert.deepEqual(normalizeParty(party()), party());
});

test('a blank party is valid', () => {
  const b = blankParty();
  assert.deepEqual(normalizeParty(b), b);
});

test('unknown fields, unknown tags and bad tag values are dropped', () => {
  const p = party();
  p.extra = '<script>';
  p.players[0].isAdmin = true;
  p.rounds[0].samples[0].t = { price: 1, nature: 2, colour: 1, fame: -1 };
  const out = normalizeParty(p);
  assert.equal(out.extra, undefined);
  assert.deepEqual(Object.keys(out.players[0]), ['id', 'name']);
  assert.deepEqual(out.rounds[0].samples[0].t, { price: 1, fame: -1 });
});

test('ids must be short lowercase tokens and unique', () => {
  for (const bad of [
    '__proto__',
    'constructor',
    'a b',
    '',
    'X1',
    'x'.repeat(17),
    7,
    '"><img src=x onerror=alert(1)>',
  ]) {
    const p = party();
    p.players[0].id = bad;
    assert.throws(() => normalizeParty(p), /damaged id/, String(bad));
  }
  const dup = party();
  dup.rounds[0].samples[1].id = 'p1';
  assert.throws(() => normalizeParty(dup), /damaged id/);
});

test('picks that point at missing guests, rounds or samples are discarded', () => {
  const p = party();
  p.picks = { p1: { r1: 'nope', r9: 's1' }, ghost: { r1: 's1' }, p2: { r1: 's2' } };
  assert.deepEqual(normalizeParty(p).picks, { p2: { r1: 's2' } });
});

test('picks are only read as own properties', () => {
  const p = party();
  p.picks = Object.create({ p1: { r1: 's1' } });
  assert.deepEqual(normalizeParty(p).picks, {});
});

test('text is stripped of control characters and clipped', () => {
  assert.equal(cleanText('a\u0000b\u001bc\u0085d'), 'abcd');
  assert.equal(cleanText('x'.repeat(500)).length, LIMITS.text);
  assert.equal(cleanText(42), '');
  assert.equal(cleanText('a\u202eb\u2066c'), 'abc');
  assert.equal(cleanText('😀'.repeat(LIMITS.text + 5)), '😀'.repeat(LIMITS.text));
  const p = party();
  p.players[0].name = '  \u0007 ';
  assert.throws(() => normalizeParty(p), /no name/);
});

test('mode and current round fall back to safe defaults', () => {
  const p = party();
  p.mode = 'loud';
  p.cur = 'r9';
  const out = normalizeParty(p);
  assert.equal(out.mode, 'final');
  assert.equal(out.cur, null);
});

test('structural limits are enforced', () => {
  const many = party();
  many.players = Array.from({ length: LIMITS.players + 1 }, (_, i) => ({ id: `g${i}`, name: 'G' }));
  assert.throws(() => normalizeParty(many), /more than/);
  const few = party();
  few.rounds[0].samples.pop();
  assert.throws(() => normalizeParty(few), /fewer than two/);
  const lots = party();
  lots.rounds[0].samples = Array.from({ length: LIMITS.maxSamples + 1 }, (_, i) => ({
    id: `x${i}`,
    what: '',
    t: {},
  }));
  assert.throws(() => normalizeParty(lots), /more than/);
  assert.throws(() => normalizeParty({ ...party(), players: 'Ana' }), /not a list/);
  assert.throws(() => normalizeParty({ ...party(), v: 2 }), /different version/);
  assert.throws(() => normalizeParty(null), /not a saved party/);
});

const file = (text) => new Blob([text], { type: 'application/json' });

test('backup files round-trip', async () => {
  const text = partyToFile(party(), new Date('2026-12-31T20:00:00Z'));
  const data = JSON.parse(text);
  assert.equal(data.format, FILE_FORMAT);
  assert.equal(data.exportedAt, '2026-12-31T20:00:00.000Z');
  assert.deepEqual(await partyFromFile(file(text)), party());
});

test('anything else is refused as a backup file', async () => {
  await assert.rejects(partyFromFile(file('not json')), /not a saved party/);
  await assert.rejects(
    partyFromFile(file('{"format":"other","version":1,"party":{}}')),
    /not a saved party/,
  );
  await assert.rejects(
    partyFromFile(file(JSON.stringify({ format: FILE_FORMAT, version: 9, party: party() }))),
    /different version/,
  );
  await assert.rejects(partyFromFile(file(' '.repeat(LIMITS.fileBytes + 1))), /too large/);
});

test('backup file names are safe and dated', () => {
  const now = new Date('2026-12-31T20:00:00Z');
  assert.equal(backupFileName(party(), now), 'whoamireally-christmas-tasting-2026-12-31.json');
  assert.equal(
    backupFileName({ party: '../../etc/passwd' }, now),
    'whoamireally-etc-passwd-2026-12-31.json',
  );
  assert.equal(backupFileName({ party: '' }, now), 'whoamireally-party-2026-12-31.json');
});

test('save and load go through browser storage and tolerate damage', () => {
  const store = memoryStorage();
  assert.equal(loadParty(store), null);
  assert.equal(saveParty(party(), store), true);
  assert.deepEqual(loadParty(store), party());
  store.map.set(STORAGE_KEY, '{broken');
  assert.equal(loadParty(store), null);
  store.map.set(STORAGE_KEY, JSON.stringify({ v: 1, players: [{ id: 'BAD', name: 'x' }] }));
  assert.equal(loadParty(store), null);
});

test('a party that would not load back is not saved', () => {
  const store = memoryStorage();
  saveParty(party(), store);
  assert.equal(saveParty({ ...party(), players: [{ id: 'p1', name: '' }] }, store), false);
  assert.deepEqual(loadParty(store), party());
});

test('a browser that blocks storage altogether is tolerated', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('SecurityError');
    },
  });
  try {
    assert.equal(loadParty(), null);
    assert.equal(saveParty(party()), false);
    assert.equal(loadMusicOn(), true);
    assert.doesNotThrow(() => saveMusicOn(false));
  } finally {
    delete globalThis.localStorage;
  }
});

test('a refusing browser is reported, not thrown', () => {
  const full = {
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  assert.equal(saveParty(party(), full), false);
});

test('the music is on until it is switched off, and the choice is remembered', () => {
  const storage = memoryStorage();
  assert.equal(loadMusicOn(storage), true);
  saveMusicOn(false, storage);
  assert.equal(loadMusicOn(storage), false);
  saveMusicOn(true, storage);
  assert.equal(loadMusicOn(storage), true);
});
