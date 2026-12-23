/* Saving a party in the browser, and backing it up to a file.
   Everything read back, from localStorage or from a file someone hands you, goes
   through normalizeParty, which rebuilds the party from known fields only. */
import { PAIRS } from './engine.js';

export const STORAGE_KEY = 'ioht.party';
export const MUSIC_KEY = 'ioht.music';
export const SCHEMA_VERSION = 1;
export const FILE_FORMAT = 'institute-of-higher-tasting/party';
export const MODES = ['final', 'light', 'full'];
export const LIMITS = {
  text: 120,
  players: 40,
  rounds: 24,
  minSamples: 2,
  maxSamples: 6,
  fileBytes: 512 * 1024,
};

const ID = /^[a-z0-9]{1,16}$/;
const TAG_KEYS = new Set(PAIRS.map((p) => p.k));

export const newId = () => {
  const [a, b] = crypto.getRandomValues(new Uint32Array(2));
  return (a.toString(36) + b.toString(36)).slice(0, 12);
};

export const blankParty = () => ({
  v: SCHEMA_VERSION,
  party: '',
  players: [],
  rounds: ['Vanilla', 'Olive oil', 'Sake'].map(newRound),
  picks: {},
  mode: 'final',
  cur: null,
});

export function newRound(name) {
  return { id: newId(), name, samples: [newSample(), newSample(), newSample()] };
}

export function newSample() {
  return { id: newId(), what: '', t: {} };
}

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

function fail(msg) {
  throw new Error(msg);
}

/* Control and text-direction override characters are dropped, and text is cut to a sane
   length without splitting a character in two. */
export function cleanText(x, max = LIMITS.text) {
  if (typeof x !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const clean = x.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '');
  return Array.from(clean).slice(0, max).join('');
}

function list(x, what, max) {
  if (x === undefined) return [];
  if (!Array.isArray(x)) fail(`The ${what} are not a list.`);
  if (x.length > max) fail(`There are more than ${max} ${what}.`);
  return x;
}

/* Rebuilds a party from untrusted input. Unknown fields are dropped, ids are
   checked, and picks that point nowhere are discarded. Throws an Error whose
   message can be shown to the host. */
export function normalizeParty(input) {
  if (!isObject(input)) fail('This is not a saved party.');
  if (input.v !== SCHEMA_VERSION) fail('This party was saved by a different version of the game.');
  const seen = new Set();
  const id = (x) => {
    // ids become object keys, so names like 'constructor' are refused too
    if (typeof x !== 'string' || !ID.test(x) || x in Object.prototype || seen.has(x)) {
      fail('The party contains a damaged id.');
    }
    seen.add(x);
    return x;
  };

  const players = list(input.players, 'guests', LIMITS.players).map((p) => {
    if (!isObject(p)) fail('A guest entry is damaged.');
    const name = cleanText(p.name).trim();
    if (!name) fail('A guest has no name.');
    return { id: id(p.id), name };
  });

  const rounds = list(input.rounds, 'rounds', LIMITS.rounds).map((r) => {
    if (!isObject(r)) fail('A round entry is damaged.');
    const samples = list(r.samples, 'samples in a round', LIMITS.maxSamples);
    if (samples.length < LIMITS.minSamples) fail('A round has fewer than two samples.');
    return {
      id: id(r.id),
      name: cleanText(r.name),
      samples: samples.map((s) => {
        if (!isObject(s)) fail('A sample entry is damaged.');
        const t = {};
        if (isObject(s.t)) {
          for (const k of Object.keys(s.t)) {
            if (TAG_KEYS.has(k) && (s.t[k] === 1 || s.t[k] === -1)) t[k] = s.t[k];
          }
        }
        return { id: id(s.id), what: cleanText(s.what), t };
      }),
    };
  });

  const picks = {};
  if (isObject(input.picks)) {
    for (const p of players) {
      const mine = input.picks[p.id];
      if (!Object.hasOwn(input.picks, p.id) || !isObject(mine)) continue;
      for (const r of rounds) {
        const sid = Object.hasOwn(mine, r.id) ? mine[r.id] : undefined;
        if (r.samples.some((s) => s.id === sid)) (picks[p.id] ??= {})[r.id] = sid;
      }
    }
  }

  return {
    v: SCHEMA_VERSION,
    party: cleanText(input.party),
    players,
    rounds,
    picks,
    mode: MODES.includes(input.mode) ? input.mode : 'final',
    cur: rounds.some((r) => r.id === input.cur) ? input.cur : null,
  };
}

/* ---------- browser storage ---------- */
/* storage defaults to localStorage, which is read inside the try: some browsers throw on
   merely touching it when site data is blocked */
export function loadParty(storage) {
  try {
    storage ??= globalThis.localStorage;
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? normalizeParty(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/* Returns false when the browser refuses to store it (private mode, quota), or when the
   party would not load back, so a bad state is never written over a good one. */
export function saveParty(party, storage) {
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(STORAGE_KEY, JSON.stringify(normalizeParty(party)));
    return true;
  } catch {
    return false;
  }
}

/* The music is on unless this browser was told otherwise. */
export function loadMusicOn(storage) {
  try {
    storage ??= globalThis.localStorage;
    return storage.getItem(MUSIC_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveMusicOn(on, storage) {
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(MUSIC_KEY, on ? 'on' : 'off');
  } catch {
    // the choice then lasts until the page is closed
  }
}

/* ---------- backup files ---------- */
export function partyToFile(party, now = new Date()) {
  return JSON.stringify(
    { format: FILE_FORMAT, version: SCHEMA_VERSION, exportedAt: now.toISOString(), party },
    null,
    2,
  );
}

/* file is a File or Blob; its size is checked before anything is read */
export async function partyFromFile(file) {
  if (file.size > LIMITS.fileBytes) fail('That file is too large to be a saved party.');
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    fail('That file is not a saved party.');
  }
  if (!isObject(data) || data.format !== FILE_FORMAT) fail('That file is not a saved party.');
  if (data.version !== SCHEMA_VERSION)
    fail('That file was saved by a different version of the game.');
  return normalizeParty(data.party);
}

export function backupFileName(party, now = new Date()) {
  const slug = party.party
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `whoamireally-${slug || 'party'}-${now.toISOString().slice(0, 10)}.json`;
}
