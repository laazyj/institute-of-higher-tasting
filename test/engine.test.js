import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emblem } from '../site/js/art.js';
import {
  analyze,
  bulletins,
  coverage,
  ordinal,
  PAIRS,
  running,
  SIDE_EMBLEM,
  TYPES,
} from '../site/js/engine.js';
import { normalizeParty } from '../site/js/storage.js';

/* ---------- a small builder for parties ----------
   rounds: [['Honey', [{price: 1}, {price: -1}, {}]], ...] gives samples a, b, c tagged as listed.
   picks: { Ana: 'abc' } means Ana picked sample a in round 1, b in round 2, c in round 3; '-' skips. */
function party(rounds, picks, name = 'Test party') {
  const R = rounds.map(([n, tags], i) => ({
    id: `r${i}`,
    name: n,
    samples: tags.map((t, j) => ({ id: `r${i}s${j}`, what: `${n} ${'abcdef'[j]}`, t })),
  }));
  const players = Object.keys(picks).map((p, i) => ({ id: `p${i}`, name: p }));
  const P = {};
  players.forEach((p) => {
    P[p.id] = {};
    [...picks[p.name]].forEach((c, i) => {
      if (c !== '-') P[p.id][R[i].id] = `r${i}s${'abcdef'.indexOf(c)}`;
    });
  });
  return { v: 1, party: name, players, rounds: R, picks: P, mode: 'full', cur: null };
}
const byName = (A) => Object.fromEntries(A.X.map((g) => [g.p.name, g]));

/* a deterministic pseudo-random source, so random parties are reproducible */
function rng(seed) {
  let s = seed;
  return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32;
}
const TAG_KEYS = PAIRS.map((p) => p.k);
function randomParty(seed, guests, rounds) {
  const r = rng(seed);
  const R = Array.from({ length: rounds }, (_, i) => [
    `Food ${i}`,
    Array.from({ length: 3 + Math.floor(r() * 2) }, () =>
      Object.fromEntries(
        TAG_KEYS.map((k) => [k, [1, -1, 0][Math.floor(r() * 3)]]).filter(([, v]) => v),
      ),
    ),
  ]);
  const picks = {};
  for (let g = 0; g < guests; g++) {
    picks[`Guest ${g}`] = R.map(([, ss]) =>
      r() < 0.1 ? '-' : 'abcdef'[Math.floor(r() * ss.length)],
    ).join('');
  }
  return party(R, picks, `Party ${seed}`);
}

/* ---------- scoring ---------- */
const PRICE_BOLD = [
  ['Honey', [{ price: 1, bold: 1 }, { price: -1, bold: -1 }, {}]],
  ['Oil', [{ price: 1, bold: 1 }, { price: -1, bold: -1 }, {}]],
  ['Salt', [{ price: 1, bold: 1 }, { price: -1, bold: -1 }, {}]],
];

test('always choosing the pricey, bold sample scores Posh and Bold', () => {
  const A = analyze(party(PRICE_BOLD, { Ana: 'aaa', Tom: 'bbb' }));
  const { Ana, Tom } = byName(A);
  assert.equal(Ana.code[0], 'P');
  assert.equal(Ana.code[2], 'B');
  assert.equal(Ana.pr.price.score, 1);
  assert.equal(Tom.code[0], 'E');
  assert.equal(Tom.code[2], 'M');
  assert.equal(Tom.pr.price.score, -1);
});

test('only rounds with samples on both sides of a pair count towards it', () => {
  const rounds = [
    ['Honey', [{ price: 1 }, { price: 1 }, {}]],
    ['Oil', [{ price: 1 }, { price: -1 }, {}]],
  ];
  const { Ana } = byName(analyze(party(rounds, { Ana: 'aa', Tom: 'bb' })));
  assert.equal(Ana.pr.price.n, 1);
  assert.deepEqual(coverage({ samples: rounds[0][1].map((t) => ({ t })) }), []);
  assert.deepEqual(coverage({ samples: rounds[1][1].map((t) => ({ t })) }), ['Posh/Peasant']);
});

test('following the room scores Sheep; standing alone scores Contrarian', () => {
  const A = analyze(party(PRICE_BOLD, { Ana: 'aaa', Tom: 'aaa', Jun: 'aaa', Elif: 'bcb' }));
  const { Ana, Elif } = byName(A);
  assert.equal(Ana.code[1], 'S');
  assert.equal(Elif.code[1], 'C');
  assert.equal(Elif.solo.length, 3);
});

test('a guest with no tested pair still gets a full, deterministic type', () => {
  const rounds = [['Bread', [{}, {}, {}]]];
  const A = analyze(party(rounds, { Ana: 'a' }));
  const [g] = A.X;
  assert.match(g.code, /^[PE][SC][BM][DX]$/);
  assert.ok(g.stats.every((s) => s.guess));
  assert.ok(TYPES[g.code]);
});

test('Natural and Artificial colour the ascendant, never the type', () => {
  const rounds = [
    ['Honey', [{ nature: 1 }, { nature: -1 }, {}]],
    ['Oil', [{ nature: 1 }, { nature: -1 }, {}]],
  ];
  const { Ana, Tom } = byName(analyze(party(rounds, { Ana: 'aa', Tom: 'bb' })));
  assert.equal(Ana.ascLabel, 'Natural ascendant');
  assert.equal(Tom.ascLabel, 'Artificial ascendant');
  assert.ok(Ana.ax[2].guess && Tom.ax[2].guess, 'the third letter is untested');
});

test('a party tagged when Natural/Artificial was a core pair keeps its tags and still scores', () => {
  const saved = party(
    [['Honey', [{ price: 1, nature: 1 }, { price: -1, nature: -1, bold: 1 }, { bold: -1 }]]],
    { Ana: 'a', Tom: 'b' },
  );
  const loaded = normalizeParty(structuredClone(saved));
  assert.deepEqual(loaded.rounds, saved.rounds);
  const { Ana, Tom } = byName(analyze(loaded));
  assert.equal(Ana.ascLabel, 'Natural ascendant');
  assert.equal(Tom.code[2], 'B');
});

test('every type code has a text and every ascendant side has an emblem', () => {
  const codes = Object.keys(TYPES);
  assert.equal(codes.length, 16);
  assert.ok(codes.every((c) => /^[PE][SC][BM][DX]$/.test(c)));
  assert.equal(new Set(Object.values(TYPES).map(([name]) => name)).size, 16);
  const sides = PAIRS.filter((p) => !p.core).flatMap((p) => [p.a, p.b]);
  assert.deepEqual(Object.keys(SIDE_EMBLEM), sides);
  for (const side of sides) assert.doesNotMatch(emblem(SIDE_EMBLEM[side]), /undefined/);
});

test('stats stay within 3 to 18 with matching modifiers', () => {
  for (let seed = 1; seed <= 20; seed++) {
    for (const g of analyze(randomParty(seed, 8, 5)).X) {
      for (const s of g.stats) {
        assert.ok(s.value >= 3 && s.value <= 18, `${s.name} ${s.value}`);
        assert.equal(s.mod, Math.floor((s.value - 10) / 2));
      }
    }
  }
});

test('the same party always produces the same results', () => {
  const p = randomParty(7, 10, 6);
  const summary = (A) =>
    A.X.map((g) => [
      g.p.name,
      g.code,
      g.asc.side,
      g.asc.degree,
      g.verdict,
      g.evidence,
      g.mate?.g.p.name,
    ]);
  assert.deepEqual(summary(analyze(p)), summary(analyze(structuredClone(p))));
});

test('guests who skipped every round are left out', () => {
  const A = analyze(party(PRICE_BOLD, { Ana: 'aaa', Ghost: '---' }));
  assert.deepEqual(
    A.X.map((g) => g.p.name),
    ['Ana'],
  );
});

test('soulmate and nemesis are the most and least agreeing guests', () => {
  const { Ana } = byName(analyze(party(PRICE_BOLD, { Ana: 'aaa', Tom: 'aab', Jun: 'bbb' })));
  assert.equal(Ana.mate.g.p.name, 'Tom');
  assert.equal(Ana.mate.ag, 2);
  assert.equal(Ana.foe.g.p.name, 'Jun');
});

test('awards go to the guests the pattern points at', () => {
  const A = analyze(party(PRICE_BOLD, { Ana: 'aaa', Tom: 'bbb', Jun: 'aba' }));
  const award = (t) => A.awards.find((a) => a.title === t)?.g.p.name;
  assert.equal(award('Champagne Taste'), 'Ana');
  assert.equal(award('Bargain Hunter'), 'Tom');
  assert.equal(award('The Loudest Palate'), 'Ana');
  assert.equal(award('Services to Beige'), 'Tom');
});

test('a longer unbroken run wins the bold and mild awards, whoever registered first', () => {
  const picks = { Ana: 'aa-', Tom: 'aaa', Jun: 'bb-', Elif: 'bbb' };
  for (const names of [Object.keys(picks), Object.keys(picks).reverse()]) {
    const A = analyze(party(PRICE_BOLD, Object.fromEntries(names.map((n) => [n, picks[n]]))));
    const award = (t) => A.awards.find((a) => a.title === t).g.p.name;
    assert.equal(award('The Loudest Palate'), 'Tom');
    assert.equal(award('Services to Beige'), 'Elif');
  }
});

/* ---------- uniqueness of type plus ascendant ---------- */
const identity = (g) => `${g.code}|${g.asc.side}|${g.asc.degree}`;

test('identical palates still get distinct type plus ascendant', () => {
  const picks = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`Twin ${i}`, 'aaa']));
  const A = analyze(party(PRICE_BOLD, picks));
  const codes = new Set(A.X.map((g) => g.code));
  assert.equal(codes.size, 1, 'everyone shares a type');
  assert.equal(new Set(A.X.map(identity)).size, 12);
});

test('more twins than ascendants roll over into second-degree ascendants', () => {
  const picks = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Twin ${i}`, 'aaa']));
  const A = analyze(party(PRICE_BOLD, picks));
  assert.equal(new Set(A.X.map(identity)).size, 20);
  const second = A.X.filter((g) => g.asc.degree > 1);
  assert.ok(second.length >= 12);
  assert.ok(second.every((g) => g.ascText.includes('-degree')));
});

test('every keepsake reads differently, however many guests share a palate', () => {
  for (const n of [9, 40, 200]) {
    const picks = Object.fromEntries(Array.from({ length: n }, (_, i) => [`Twin ${i}`, 'aaa']));
    const A = analyze(party(PRICE_BOLD, picks));
    assert.equal(new Set(A.X.map((g) => `${g.code} ${g.ascLabel}`)).size, n, `${n} twins`);
  }
});

test('the degree sentence takes "an" before a vowel sound', () => {
  const picks = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`Twin ${i}`, 'aaa']));
  const texts = analyze(party(PRICE_BOLD, picks)).X.map((g) => g.ascText);
  assert.ok(texts.some((t) => t.includes('Indeed, an eighth-degree')));
  assert.ok(texts.some((t) => t.includes('Indeed, an eleventh-degree')));
  assert.ok(texts.some((t) => t.includes('Indeed, a second-degree')));
  assert.ok(texts.every((t) => !/\ba [aeiou8]/i.test(t.slice(t.indexOf('Indeed')))));
});

test('overflowing guests spread over the sides, keeping degrees low', () => {
  const picks = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`Twin ${i}`, 'aaa']));
  const A = analyze(party(PRICE_BOLD, picks));
  assert.equal(Math.max(...A.X.map((g) => g.asc.degree)), 5);
});

test('results do not depend on the order guests were registered in', () => {
  const p = randomParty(11, 9, 5);
  const shuffled = { ...p, players: [...p.players].reverse() };
  const view = (A) =>
    Object.fromEntries(A.X.map((g) => [g.p.name, [g.code, g.ascLabel, g.verdict]]));
  assert.deepEqual(view(analyze(shuffled)), view(analyze(p)));
});

test('edge cases: one guest, no tags, duplicate names, a full-size party', () => {
  const solo = analyze(party(PRICE_BOLD, { Ana: 'abc' }));
  assert.equal(solo.X.length, 1);
  assert.equal(solo.X[0].mate, null);
  assert.equal(solo.X[0].foe, null);
  const untagged = [
    ['Bread', [{}, {}, {}]],
    ['Tea', [{}, {}]],
  ];
  const plain = analyze(party(untagged, { Ana: 'ab', Tom: 'ba', Jun: 'aa' }));
  assert.equal(plain.X.length, 3);
  assert.ok(plain.X.every((g) => g.ascText.length > 0));
  const S = party(PRICE_BOLD, { Ana: 'aaa', Tom: 'bbb' });
  S.players[1].name = 'Ana';
  assert.equal(analyze(S).X.length, 2);
  const big = randomParty(5, 40, 24);
  const B = analyze(big);
  assert.equal(B.X.length, big.players.filter((p) => Object.keys(big.picks[p.id]).length).length);
  assert.equal(bulletins(big).length, 24);
});

test('degrees are spelled out to twentieth, then written in figures', () => {
  assert.equal(ordinal(2), 'Second');
  assert.equal(ordinal(20), 'Twentieth');
  assert.deepEqual([21, 22, 23, 24, 111, 112, 113, 101].map(ordinal), [
    '21st',
    '22nd',
    '23rd',
    '24th',
    '111th',
    '112th',
    '113th',
    '101st',
  ]);
});

test('no two guests share type plus ascendant in random parties', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const A = analyze(randomParty(seed, 2 + (seed % 24), 1 + (seed % 7)));
    const seen = new Set();
    for (const g of A.X) {
      const id = identity(g);
      assert.ok(!seen.has(id), `seed ${seed}: ${id} repeated`);
      seen.add(id);
    }
  }
});

/* ---------- bulletin remarks ---------- */
const allRemarks = (S) => bulletins(S).flatMap((b) => b.remarks);

test('every bulletin remark is used at most once per party', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const S = randomParty(seed, 3 + (seed % 10), 4 + (seed % 9));
    const texts = allRemarks(S);
    assert.equal(new Set(texts).size, texts.length, `seed ${seed} repeated a remark`);
  }
});

test('repeated identical rounds draw on fresh remarks each time', () => {
  const same = Array.from({ length: 6 }, (_, i) => [
    `Course ${i}`,
    [{ price: 1 }, { price: -1 }, {}],
  ]);
  const S = party(same, { Ana: 'aaaaaa', Tom: 'aaaaaa', Jun: 'aaaaaa', Elif: 'aaaaaa' });
  const B = bulletins(S);
  const unanimous = B.flatMap((b) => b.remarks).filter((t) =>
    /unanimous|Every subject chose/i.test(t),
  );
  assert.equal(unanimous.length, 2, 'both unanimous remarks used once, then no more');
  assert.equal(new Set(B.flatMap((b) => b.remarks)).size, B.flatMap((b) => b.remarks).length);
});

test('each bulletin carries one to three remarks once anyone has voted', () => {
  const S = randomParty(3, 6, 8);
  for (const b of bulletins(S)) {
    if (!b.n) assert.deepEqual(b.remarks, []);
    else assert.ok(b.remarks.length >= 1 && b.remarks.length <= 3);
  }
});

test('a round nobody has voted in yet produces an empty bulletin', () => {
  const [b] = bulletins(party(PRICE_BOLD, { Ana: '---' }));
  assert.equal(b.n, 0);
  assert.equal(b.fav, null);
});

test('the running dial reads the first core pair with data', () => {
  const S = party(PRICE_BOLD, { Ana: 'aaa', Tom: 'bbb' });
  const d = running(S, 0);
  assert.equal(d.title, 'Snob-o-meter');
  const pins = Object.fromEntries(d.pins.map((p) => [p.name, p.value]));
  assert.deepEqual(pins, { Ana: 1, Tom: 0 });
});

test('remarks stay unique even when every round is a deadlock', () => {
  const rounds = Array.from({ length: 24 }, (_, i) => [`Course ${i}`, [{}, {}]]);
  const S = party(rounds, { Ana: 'a'.repeat(24), Tom: 'b'.repeat(24) });
  const B = bulletins(S);
  assert.ok(B.every((b) => b.remarks.length >= 1));
  const texts = B.flatMap((b) => b.remarks);
  assert.equal(new Set(texts).size, texts.length);
});
