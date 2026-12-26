/* The Institute's theme, written down: a 32-bar bossa in F, in the manner of 1960s library
   music. This file is only data and arithmetic (no audio); synth.js turns it into sound.

   A tune is a string of bars split by '|'. Each token is a pitch or '-' for a rest, with an
   optional ':length' in eighth notes; a '~' after the pitch adds a mordent. */

const BPM = 112;
const EIGHTH = 60 / BPM / 2;
const BAR = 8;

/* bass root, bass alternate, then the comping voicing, as MIDI notes */
const CHORDS = {
  Fmaj7: [41, 48, 57, 60, 64, 67],
  F6: [41, 48, 57, 60, 62, 67],
  Gm7: [43, 50, 53, 58, 62, 69],
  C7: [48, 43, 52, 58, 62, 69],
  Am7: [45, 52, 55, 60, 64, 69],
  D7b9: [50, 45, 54, 60, 63, 69],
  Bbmaj7: [46, 41, 57, 62, 65, 69],
  Eb9: [51, 46, 55, 61, 65, 70],
  Abdim7: [44, 50, 56, 59, 62, 65],
  Em7b5: [52, 46, 55, 58, 62, 64],
  A7: [45, 52, 55, 61, 64, 69],
  Dm7: [50, 45, 53, 57, 60, 64],
  G7: [43, 50, 53, 59, 62, 64],
};

const THEME =
  'A4:3 C5 E5~:2 D5:2 | C5:3 A4 G4:4 | Bb4:3 D5 F5~:2 E5:2 | D5:3 Bb4 A4:2 G4:2 | C5:3 E5 G5~:2 F5:2 | Eb5:3 C5 A4:2 F#4:2 |';
const CADENCE = 'G4 A4 Bb4 D5 E5:2 D5 Bb4 | F5~:3 C5 F4:2 -:2';
const COUNTER = 'E4:8 | C4:4 E4:4 | F4:8 | E4:8 | G4:8 | F#4:8 | F4:4 E4:4 |';

/* each section is eight bars; a bar holds one chord, or two of half a bar each */
export const SECTIONS = [
  {
    chords: 'Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7b9 | Gm7 | C7',
    tunes: {
      harpsichord: `${THEME} G4 A4 Bb4 D5 F5:2 E5 D5 | E5~:2 - C5 -:4`,
      vibes: '-:8 | -:5 E5 G5 C6 | -:8 | -:8 | -:8 | -:8 | -:8 | -:4 G5 Bb5 A5 E5',
    },
  },
  {
    chords: 'Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7b9 | Gm7 C7 | F6',
    tunes: {
      harpsichord: `${THEME} ${CADENCE}`,
      vibes: `${COUNTER} -:4 A4 C5 D5 G5`,
    },
  },
  {
    chords: 'Bbmaj7 | Eb9 | Am7 | Abdim7 | Gm7 | Em7b5 A7 | Dm7 G7 | Gm7 C7',
    pad: true,
    tunes: {
      vibes:
        'D5:4 F5:3 D5 | Db5:6 C5 Bb4 | C5:4 E5:3 C5 | B4:6 D5:2 | Bb4:4 D5:3 F5 | E5:4 C#5:2 E5:2 | F5:3 A5 G5:2 F5:2 | D5:3 F5 E5:4',
      harpsichord:
        '-:8 | -:4 G5 F5 Db5 Bb4 | -:8 | -:4 F5 D5 B4 G#4 | -:8 | -:8 | -:8 | -:4 C5 D5 E5 G5',
    },
  },
  {
    chords: 'Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7b9 | Gm7 C7 | F6 C7',
    tunes: {
      harpsichord: `${THEME} ${CADENCE}`,
      organ: `${THEME} ${CADENCE}`,
      vibes: `${COUNTER} -:4 E5 G5 Bb5 C6`,
    },
  },
];

/* positions in eighths over two bars */
const CLAVE = [0, 3, 6, 10, 13];
const COMPING = [0, 3, 6, 9, 12];

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/* 'Bb4' is 70 */
export function pitch(name) {
  const m = /^([A-G])([b#]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Not a pitch: ${name}`);
  return 12 * (+m[3] + 1) + SEMITONES[m[1]] + { b: -1, '': 0, '#': 1 }[m[2]];
}

const bars = (text) => text.split('|').map((bar) => bar.trim().split(/\s+/));

/* Reads a tune into notes timed in eighths. Every bar must add up. */
export function readTune(text) {
  const notes = [];
  bars(text).forEach((bar, b) => {
    let at = b * BAR;
    for (const token of bar) {
      const [head, length = '1'] = token.split(':');
      const len = +length;
      if (head.endsWith('~')) {
        const midi = pitch(head.slice(0, -1));
        const grace = 0.25;
        notes.push(
          { at, midi, len: grace },
          { at: at + grace, midi: midi + 2, len: grace },
          { at: at + 2 * grace, midi, len: len - 2 * grace },
        );
      } else if (head !== '-') notes.push({ at, midi: pitch(head), len });
      at += len;
    }
    if (at !== (b + 1) * BAR) throw new Error(`Bar ${b + 1} does not add up: ${bar.join(' ')}`);
  });
  return notes;
}

/* the rhythm section for one section, timed in eighths */
function accompany({ chords, pad }) {
  const halves = bars(chords).flatMap((bar) => {
    const [first, second] = bar.map((name) => CHORDS[name]);
    // a chord that lasts the whole bar swaps its bass notes for the second half
    return [first, second ?? [first[1], first[0], ...first.slice(2)]];
  });
  const notes = [];
  halves.forEach(([root, alternate, ...voicing], h) => {
    const at = h * 4;
    notes.push(
      { voice: 'bass', at, midi: root, len: 3 },
      { voice: 'bass', at: at + 3, midi: alternate, len: 1 },
    );
    if (pad) for (const midi of voicing) notes.push({ voice: 'pad', at, midi, len: 4 });
    for (let e = 0; e < 4; e++) notes.push({ voice: 'shaker', at: at + e, vel: e % 2 ? 1 : 0.6 });
  });
  for (let start = 0; start < halves.length * 4; start += 2 * BAR) {
    for (const e of CLAVE) notes.push({ voice: 'rim', at: start + e });
    for (const e of COMPING) {
      const [, , ...voicing] = halves[Math.floor((start + e) / 4)];
      for (const midi of voicing) notes.push({ voice: 'guitar', at: start + e, midi, len: 1.5 });
    }
  }
  return notes;
}

const SECTION = 8 * BAR;

/* The whole theme: notes are { voice, at, len, midi, vel } with times in seconds, and the
   loop is exactly `seconds` long. */
export const theme = () => ({
  seconds: SECTIONS.length * SECTION * EIGHTH,
  notes: SECTIONS.flatMap((section, i) =>
    [
      ...accompany(section),
      ...Object.entries(section.tunes).flatMap(([voice, tune]) =>
        readTune(tune).map((n) => ({ ...n, voice })),
      ),
    ].map((n) => ({ ...n, at: (i * SECTION + n.at) * EIGHTH, len: (n.len ?? 0) * EIGHTH })),
  ),
});

/* The reveal fanfare: a drum roll and a pickup, then a chord STING_HIT seconds in, which is
   when the dossier falls open. The page waits for it, so keep it no shorter than the
   folder's opening transition in style.css (1 s). */
export const STING_HIT = 1.05;
export function sting() {
  const roll = Array.from({ length: 14 }, (_, i) => ({
    voice: 'timpani',
    at: (i * STING_HIT) / 14,
    midi: 36,
    len: 0.2,
    vel: 0.15 + i * 0.04,
  }));
  const pickup = [0.45, 0.3, 0.15].flatMap((before) =>
    [55, 60, 64].map((midi) => ({
      voice: 'brass',
      at: STING_HIT - before,
      midi,
      len: 0.1,
      vel: 0.7,
    })),
  );
  const chord = [53, 57, 60, 65, 69].map((midi) => ({ voice: 'brass', midi, len: 1.1 }));
  const flourish = [65, 69, 72, 77, 81, 84, 89].map((midi, i) => ({
    voice: 'harpsichord',
    midi,
    len: 1,
    at: i * 0.045,
  }));
  // timed from the hit
  const hit = [
    ...chord,
    ...flourish,
    { voice: 'timpani', midi: 41, len: 1.2 },
    { voice: 'bell', midi: 89, len: 1.5 },
    { voice: 'cymbal' },
  ].map((n) => ({ ...n, at: STING_HIT + (n.at ?? 0) }));
  return [...roll, ...pickup, ...hit];
}
