/* The Institute's scoring engine. Reads only picks and secret tags, never the food itself.
   Deterministic: the same party always produces the same results. */
const LET = 'ABCDEFGHIJ';
const PAIRS = [
  { k: 'price', a: 'Posh', b: 'Peasant', ta: 'Pricey', tb: 'Cheap', core: 1 },
  { k: 'bold', a: 'Bold', b: 'Mild', ta: 'Bold', tb: 'Mild', core: 1 },
  { k: 'nature', a: 'Natural', b: 'Artificial', ta: 'Natural', tb: 'Artificial' },
  { k: 'local', a: 'Local', b: 'Exotic', ta: 'Local', tb: 'Exotic' },
  { k: 'trad', a: 'Traditional', b: 'Modern', ta: 'Classic', tb: 'Modern' },
  { k: 'fame', a: 'Famous', b: 'Obscure', ta: 'Famous', tb: 'Obscure' },
];
const PK = Object.fromEntries(PAIRS.map((p) => [p.k, p]));
const MODS = PAIRS.filter((p) => !p.core).map((p) => p.k);
const SIDE_EMBLEM = {
  Natural: 'natural',
  Artificial: 'artificial',
  Local: 'local',
  Exotic: 'exotic',
  Traditional: 'trad',
  Modern: 'modern',
  Famous: 'famous',
  Obscure: 'obscure',
};

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const pick = (arr, seed) => arr[hash(seed) % arr.length];
/* plain code-point order, so a party gives the same results on every device and locale */
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const what = (r, s) => (s.what || '').trim() || `sample ${LET[r.samples.indexOf(s)]}`;
const tag = (s, k) => (s.t && s.t[k]) | 0;
const contrast = (r, k) => {
  const v = r.samples.map((s) => tag(s, k));
  return v.includes(1) && v.includes(-1);
};
const ORDINALS =
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(
    ' ',
  );
/* ordinal(2) is 'Second'; past twenty it falls back to figures: '21st', '22nd', '111th' */
function ordinal(n) {
  if (n <= ORDINALS.length) return ORDINALS[n - 1][0].toUpperCase() + ORDINALS[n - 1].slice(1);
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return n + suffix;
}
/* 'a' or 'an' for a label such as 'Eighth-degree' or '80th-degree', by how it is said */
const article = (s) => (/^([aeiou]|8|11th|18th)/i.test(s) ? 'an' : 'a');
const listNames = (a) =>
  a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

/* ---------- 16 core types: [price][herd][bold][stability] ---------- */
const TYPES = {
  PSBD: [
    'The Stilton Establishment',
    "You like it expensive, pungent and approved by everybody else, every single time. You are a gentlemen's club in human form, and the cheese trolley knows your name.",
  ],
  PSBX: [
    'The Champagne Peacock',
    "You are drawn to whatever is costly and loud, and the crowd is drawn there with you. What you will like next is anyone's guess, including yours.",
  ],
  PCBD: [
    'The Insufferable Sommelier',
    'You reliably choose the priciest, most powerful option, and you reliably choose it alone. You were right, of course. You are always right. That is the problem.',
  ],
  PCBX: [
    'The Caviar Arsonist',
    'You want it expensive and you want it on fire. Nobody agrees with your choices, and you rarely agree with your last one. Your palate is a trust fund with a temper.',
  ],
  PSMD: [
    'The Old-Money Custard',
    'You like things costly, gentle and already approved by everybody else, every single time. You are what a country house would be if it came in a jug.',
  ],
  PSMX: [
    'The Canapé Socialite',
    'You want something expensive that will not raise its voice, and you want whatever your neighbour is having. It is a different neighbour every time.',
  ],
  PCMD: [
    'The Mineral-Water Connoisseur',
    'You consistently pay the most for the thing that tastes of the least, and you are the only one who does. You call it restraint. Everyone else calls it water.',
  ],
  PCMX: [
    'The Runaway Soufflé',
    'Costly, delicate and entirely on your own, you rise without warning and collapse the same way. Several people have tried to predict you, and all of them opened the oven too early.',
  ],
  ESBD: [
    'The Brown-Sauce Loyalist',
    "You like it cheap, strong and the same as everybody else's, and you have never once wavered. There is a bottle in your coat. The Institute did not need to look.",
  ],
  ESBX: [
    'The Kebab-Van Philosopher',
    'Affordable, forceful and popular, chosen at random and defended at length. Your palate was formed in a car park at two in the morning, and it remembers.',
  ],
  ECBD: [
    'The Pickled-Egg Separatist',
    'Your choices are inexpensive, alarming and unwaveringly your own. You have a jar older than some of the guests, and opinions to match.',
  ],
  ECBX: [
    'The Feral Allotment Goat',
    "You eat what is cheap and what fights back, you disagree with everyone, and you do it unpredictably. You are the hedgerow's problem now.",
  ],
  ESMD: [
    'The Ready-Salted Regular',
    'You like the cheap, gentle option and so does the room. You have ordered the same thing since you were six, and you are at peace.',
  ],
  ESMX: [
    'The Buffet Drifter',
    'Affordable, soothing and popular, in no particular order. You move along a buffet like weather, following the crowd towards the beige end.',
  ],
  ECMD: [
    'The Dry-Toast Dissident',
    'You consistently choose the cheapest, quietest thing on the table, and you do it alone, with conviction. It is the mildest rebellion the Institute has on file.',
  ],
  ECMX: [
    'The Midnight Bin Raccoon',
    'Cheap, mild, contrary and chaotic. You could have had anything in the bin, and you came away with a plain cracker. The Institute could not have predicted it and has decided to respect it.',
  ],
};
const CREATURE = { PB: 'peacock', PM: 'pig', EB: 'goat', EM: 'raccoon' };
const LETTER_NAME = {
  P: 'Posh',
  E: 'Peasant',
  S: 'Sheep',
  C: 'Contrarian',
  B: 'Bold',
  M: 'Mild',
  D: 'Steady',
  X: 'Chaotic',
};
const LETTER_LINE = {
  P: 'Locates money with the tongue alone.',
  E: 'Will not be fooled by a fancy label.',
  S: 'Tastes the room before tasting the food.',
  C: 'Disagrees on principle, and has a principle for everything.',
  B: 'Regards seasoning as a dare.',
  M: 'Finds plain water a little forward.',
  D: 'Knows what they like, and likes it again.',
  X: 'Unpredictable even to themselves.',
};
const ASC = {
  Natural:
    'Your palate rises in Natural. You can detect a preservative at forty paces, and you like to be asked about it. {ev}',
  Artificial:
    'Your palate rises in Artificial. You find the factory version more honest, and would happily shake its hand. {ev}',
  Local: 'Your palate rises in Local. You like food that could walk to your house. {ev}',
  Exotic:
    'Your palate rises in Exotic. Anything from further away than the nearest airport tastes better to you, even blindfolded. {ev}',
  Traditional:
    'Your palate rises in Traditional. If it was not good enough for your great-grandmother, it is not good enough for you. {ev}',
  Modern:
    'Your palate rises in Modern. You would happily eat something invented last Tuesday. {ev}',
  Famous:
    'Your palate rises in Famous. You can taste a household name through a blindfold, like a celebrity spotter of the tongue. {ev}',
  Obscure:
    'Your palate rises in Obscure. If anyone has heard of it, you have already moved on. {ev}',
};
const FAINT = 'The trace is faint, but the Institute is never wrong about these things.';
const VERDICTS = [
  'No further testing is required. The Institute has seen enough.',
  'The subject is released into the community, with a warning.',
  'Results are final, binding and entirely unscientific.',
  'This dossier will self-destruct at the end of the evening. Please do not lick it.',
  'The subject may now return to the cheese board, under supervision.',
  'These findings have been peer reviewed by a raccoon.',
  'The subject is to be kept away from buffets until further notice.',
  'The Institute recommends a quiet sit-down and a plain cracker.',
  "The subject's palate has been entered into the permanent collection.",
  'Case closed. The spoon has been sent for analysis.',
];

/* ---------- analysis ---------- */
function analyze(S) {
  const P = S.players,
    Rd = S.rounds,
    seedBase = (S.party || '') + '|';
  const pk = (p, r) => {
    const sid = (S.picks[p] || {})[r.id];
    return r.samples.find((s) => s.id === sid) || null;
  };
  const G = {};
  for (const p of P) {
    const rows = Rd.map((r) => ({ r, s: pk(p.id, r) })).filter((x) => x.s);
    const pr = {};
    for (const pair of PAIRS) {
      const c = rows.filter((x) => contrast(x.r, pair.k) && tag(x.s, pair.k));
      pr[pair.k] = {
        n: c.length,
        score: c.length ? avg(c.map((x) => tag(x.s, pair.k))) : 0,
        rows: c,
      };
    }
    const herd = [],
      solo = [],
      majority = [];
    for (const x of rows) {
      const others = P.filter((q) => q.id !== p.id && pk(q.id, x.r));
      if (others.length < 1) continue;
      const same = others.filter((q) => pk(q.id, x.r) === x.s);
      const k = x.r.samples.length;
      herd.push(same.length / others.length - 1 / k);
      if (others.length >= 2 && !same.length) solo.push(x);
      if (same.length >= 1 && (same.length + 1) / (others.length + 1) > 0.5)
        majority.push({ ...x, k: same.length });
    }
    const pos = {};
    rows.forEach((x) => {
      const l = LET[x.r.samples.indexOf(x.s)];
      pos[l] = (pos[l] || 0) + 1;
    });
    const fav = Object.entries(pos).sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]))[0] || null;
    let cw = 0,
      cs = 0;
    for (const pair of PAIRS) {
      const v = pr[pair.k];
      if (v.n >= 2) {
        cw += v.n;
        cs += Math.abs(v.score) * v.n;
      }
    }
    let cons = null;
    if (cw) cons = cs / cw;
    else if (rows.length >= 2) {
      const k = avg(rows.map((x) => x.r.samples.length));
      cons = clamp((fav[1] / rows.length - 1 / k) / (1 - 1 / k), 0, 1);
    }
    G[p.id] = {
      p,
      rows,
      pr,
      herd: { n: herd.length, score: herd.length ? clamp(avg(herd) * 2) : 0 },
      solo,
      majority,
      fav,
      cons,
    };
  }
  const X = Object.values(G).filter((g) => g.rows.length);
  for (const g of X) {
    const seed = seedBase + g.p.name;
    const axis = (score, n, a, b, k) => {
      if (!n || score === 0)
        return { l: hash(seed + k) % 2 ? a : b, guess: !n, tie: !!n, score, n };
      return { l: score > 0 ? a : b, score, n };
    };
    g.ax = [
      axis(g.pr.price.score, g.pr.price.n, 'P', 'E', 'p'),
      axis(g.herd.score, g.herd.n, 'S', 'C', 'h'),
      axis(g.pr.bold.score, g.pr.bold.n, 'B', 'M', 'b'),
      g.cons === null
        ? { l: hash(seed + 'c') % 2 ? 'D' : 'X', guess: true, score: 0, n: 0 }
        : { l: g.cons >= 0.5 ? 'D' : 'X', score: (g.cons - 0.5) * 2, n: g.rows.length },
    ];
    g.code = g.ax.map((a) => a.l).join('');
    const T = TYPES[g.code];
    g.type = T[0];
    g.typeText = T[1];
    g.creature = CREATURE[g.code[0] + g.code[2]];
    g.flip = g.code[1] === 'C';
    g.chaos = g.code[3] === 'X';
    const STAT = ['POSH', 'HERD', 'VIGOUR', 'ORDER'];
    g.stats = g.ax.map((a, i) => {
      const v = Math.round(10.5 + a.score * 7.5),
        st = Math.max(3, Math.min(18, v));
      return {
        name: STAT[i],
        value: st,
        mod: Math.floor((st - 10) / 2),
        guess: a.guess,
        label: LETTER_NAME[a.l],
      };
    });
    // modifier candidates
    const cand = [];
    for (const k of MODS) {
      const v = g.pr[k];
      if (v.n && v.score) {
        const side = v.score > 0 ? PK[k].a : PK[k].b;
        cand.push({ k, side, str: (Math.abs(v.score) * Math.min(v.n, 3)) / 3, v });
      }
    }
    cand.sort((a, b) => b.str - a.str || hash(seed + a.side) - hash(seed + b.side));
    const rest = Object.keys(SIDE_EMBLEM)
      .filter((s) => !cand.some((c) => c.side === s))
      .sort((a, b) => hash(seed + a) - hash(seed + b))
      .map((side) => ({ k: MODS.find((k) => PK[k].a === side || PK[k].b === side), side, str: 0 }));
    g.cand = [...cand, ...rest];
  }
  // uniqueness: strongest signals claim first; nobody shares type plus ascendant
  const used = {};
  [...X]
    .sort((a, b) => (b.cand[0]?.str || 0) - (a.cand[0]?.str || 0) || cmp(a.p.name, b.p.name))
    .forEach((g) => {
      // each type plus side counts its holders: a second holder gets a second-degree ascendant.
      // Once every side of a type is taken, the least-held side keeps the degrees low.
      const held = (c) => used[g.code + c.side] || 0;
      const c = g.cand.reduce((best, c) => (held(c) < held(best) ? c : best));
      const deg = (used[g.code + c.side] = (used[g.code + c.side] || 0) + 1);
      g.asc = { ...c, degree: deg };
      // the label tells apart every guest of the same type, on the dossier and the keepsake
      g.ascLabel = deg > 1 ? `${ordinal(deg)}-degree ${c.side} ascendant` : `${c.side} ascendant`;
      g.ascText = fill(ASC[c.side], { ev: c.str ? modEvidence(g, c) : FAINT });
      if (deg > 1)
        g.ascText += ` Indeed, ${article(g.ascLabel)} ${g.ascLabel[0].toLowerCase()}${g.ascLabel.slice(1)}, which is rare.`;
    });
  // relationships
  for (const g of X) {
    let best = null,
      worst = null;
    for (const h of X) {
      if (h === g) continue;
      const sh = Rd.filter((r) => pk(g.p.id, r) && pk(h.p.id, r));
      if (!sh.length) continue;
      const ag = sh.filter((r) => pk(g.p.id, r) === pk(h.p.id, r)).length,
        o = { g: h, ag, n: sh.length, f: ag / sh.length, t: hash(g.p.name + h.p.name) };
      if (!best || o.f > best.f || (o.f === best.f && o.t < best.t)) best = o;
      if (!worst || o.f < worst.f || (o.f === worst.f && o.t < worst.t)) worst = o;
    }
    g.mate = best;
    g.foe = worst && best && worst.g !== best.g ? worst : null;
  }
  const vo = hash(seedBase);
  [...X]
    .sort((a, b) => cmp(a.p.name, b.p.name))
    .forEach((g, i) => (g.verdict = VERDICTS[(vo + i) % VERDICTS.length]));
  for (const g of X) {
    g.evidence = evidence(g, seedBase);
    g.lines = g.code.split('').map((l) => LETTER_LINE[l]);
  }
  return { G, X, awards: awards(X), pk };
}
function modEvidence(g, c) {
  const x = c.v.rows.find((x) => tag(x.s, c.k) === (c.side === PK[c.k].a ? 1 : -1));
  if (!x) return FAINT;
  return `In ${x.r.name}, you chose ${what(x.r, x.s)}${c.v.n > 1 ? `, and ${c.v.n > 2 ? 'the pattern held' : 'did so again elsewhere'}` : ''}.`;
}
function evidence(g, seed) {
  const out = [],
    S = seed + g.p.name;
  const pr = g.pr.price.rows,
    br = g.pr.bold.rows;
  const hi = pr.filter((x) => tag(x.s, 'price') > 0),
    lo = pr.filter((x) => tag(x.s, 'price') < 0);
  if (g.code[0] === 'P' && hi.length) {
    const x = pick(hi, S + 1);
    out.push(
      `In ${x.r.name}, located ${what(x.r, x.s)}, the priciest on the table, without looking.`,
    );
  }
  if (g.code[0] === 'E' && lo.length) {
    const x = pick(lo, S + 2),
      o = x.r.samples.find((s) => tag(s, 'price') > 0);
    out.push(`In ${x.r.name}, passed over ${what(x.r, o)} for ${what(x.r, x.s)}.`);
  }
  if (g.solo.length) {
    const x = pick(g.solo, S + 3);
    out.push(`The only subject to choose ${what(x.r, x.s)} in ${x.r.name}.`);
  } else if (g.majority.length) {
    const x = pick(g.majority, S + 4);
    out.push(`Agreed with ${x.k} other${x.k > 1 ? 's' : ''} on ${x.r.name}, as is customary.`);
  }
  const bold = br.filter((x) => tag(x.s, 'bold') > 0),
    mild = br.filter((x) => tag(x.s, 'bold') < 0);
  if (g.code[2] === 'M' && mild.length) {
    const x = pick(mild, S + 5),
      o = x.r.samples.find((s) => tag(s, 'bold') > 0);
    out.push(
      `Preferred ${what(x.r, x.s)} to ${what(x.r, o)}. The Institute has dimmed the lights accordingly.`,
    );
  }
  if (g.code[2] === 'B' && bold.length) {
    const x = pick(bold, S + 6);
    out.push(`Chose ${what(x.r, x.s)} in ${x.r.name}, and appeared to want it louder.`);
  }
  if (g.fav && g.fav[1] > 1 && out.length < 3)
    out.push(`Chose sample ${g.fav[0]} in ${g.fav[1]} of ${g.rows.length} rounds.`);
  if (!out.length && g.rows.length) {
    const x = g.rows[0];
    out.push(`In ${x.r.name}, chose ${what(x.r, x.s)}.`);
  }
  return out.slice(0, 3);
}
function awards(X) {
  const A = [],
    by = (f, ok) => {
      const c = X.filter(ok);
      return c.length ? c.reduce((a, b) => (f(b) > f(a) ? b : a)) : null;
    };
  const add = (t, g, why, em) => g && A.push({ title: t, g, why: why(g), em });
  add(
    'Champagne Taste',
    by(
      (g) => g.pr.price.score + g.pr.price.n / 100,
      (g) => g.pr.price.score > 0,
    ),
    (g) =>
      `chose the pricier sample ${g.pr.price.rows.filter((x) => tag(x.s, 'price') > 0).length} of ${g.pr.price.n} times`,
    'famous',
  );
  add(
    'Bargain Hunter',
    by(
      (g) => -g.pr.price.score + g.pr.price.n / 100,
      (g) => g.pr.price.score < 0,
    ),
    (g) =>
      `chose the cheaper sample ${g.pr.price.rows.filter((x) => tag(x.s, 'price') < 0).length} of ${g.pr.price.n} times`,
    'local',
  );
  add(
    'The Loudest Palate',
    by(
      (g) => g.pr.bold.score + g.pr.bold.n / 100,
      (g) => g.pr.bold.score > 0,
    ),
    (g) =>
      `chose the bolder sample ${g.pr.bold.rows.filter((x) => tag(x.s, 'bold') > 0).length} of ${g.pr.bold.n} times`,
    'bold',
  );
  add(
    'Services to Beige',
    by(
      (g) => -g.pr.bold.score + g.pr.bold.n / 100,
      (g) => g.pr.bold.score < 0,
    ),
    (g) =>
      `chose the milder sample ${g.pr.bold.rows.filter((x) => tag(x.s, 'bold') < 0).length} of ${g.pr.bold.n} times`,
    'mild',
  );
  add(
    'Voice of the People',
    by(
      (g) => g.majority.length + g.herd.score,
      (g) => g.majority.length > 0,
    ),
    (g) => `sided with the majority ${g.majority.length} time${g.majority.length > 1 ? 's' : ''}`,
    'natural',
  );
  add(
    'Lone Wolf',
    by(
      (g) => g.solo.length,
      (g) => g.solo.length > 0,
    ),
    (g) => `the only fan of a sample ${g.solo.length} time${g.solo.length > 1 ? 's' : ''}`,
    'obscure',
  );
  add(
    'Creature of Habit',
    by(
      (g) => g.cons,
      (g) => g.cons !== null && g.cons >= 0.5,
    ),
    () => 'the most consistent palate in the room',
    'trad',
  );
  add(
    'Agent of Chaos',
    by(
      (g) => -g.cons,
      (g) => g.cons !== null && g.cons < 0.5,
    ),
    () => 'the least predictable palate in the room',
    'modern',
  );
  return A;
}

/* ---------- per-round bulletins: remarks are pattern-triggered and never repeat in a party ---------- */
const REMARKS = [
  [
    'unanimous',
    (r) => r.unan,
    'Every subject chose {fav}. The Institute suspects collusion and has separated the guests.',
  ],
  [
    'unanimous2',
    (r) => r.unan,
    'A unanimous verdict for {fav}. Democracy has never tasted so dull.',
  ],
  ['split', (r) => r.split, 'A perfect split. The room is divided and the Institute is delighted.'],
  ['tie', (r) => r.tie, 'A dead heat between {tied}. The Institute declines to intervene.'],
  ['tie2', (r) => r.tie, '{tied} finished level. All parties have been asked to leave quietly.'],
  [
    'tie3',
    (r) => r.tie,
    'Honours even between {tied}. The Institute will toss a coin later, in private.',
  ],
  [
    'tie4',
    (r) => r.tie,
    'No clear winner. The subjects have been asked to think about what they have done.',
  ],
  [
    'favPricey',
    (r) => r.favT.price > 0,
    '{favN} of {n} subjects chose {fav}, the priciest on the table, while blindfolded. The Institute is not surprised. The Institute is never surprised.',
  ],
  ['favPricey2', (r) => r.favT.price > 0, 'Money talks, and tonight it said {fav}.'],
  [
    'favCheap',
    (r) => r.favT.price < 0,
    'The crowd favourite was {fav}, the cheapest on the table. Money, it seems, cannot buy taste.',
  ],
  [
    'favCheap2',
    (r) => r.favT.price < 0,
    '{fav} won, and it cost the least. Somewhere, a sommelier weeps.',
  ],
  ['favBold', (r) => r.favT.bold > 0, 'The boldest sample, {fav}, won. This is a loud room.'],
  [
    'favMild',
    (r) => r.favT.bold < 0,
    'The mildest sample, {fav}, won. This room would like a nice sit down.',
  ],
  [
    'favArt',
    (r) => r.favT.nature < 0,
    '{fav}, which is not entirely natural, won {favN} heart{favS}. Nobody is to tell the farmers.',
  ],
  [
    'favNat',
    (r) => r.favT.nature > 0,
    'The real thing, {fav}, carried the room. The Institute is cautiously proud.',
  ],
  [
    'favExotic',
    (r) => r.favT.local < 0,
    'The well-travelled {fav} won. Passports may be inspected on the way out.',
  ],
  [
    'favLocal',
    (r) => r.favT.local > 0,
    '{fav}, the local option, won. It is very pleased and would like to tell its mum.',
  ],
  [
    'favModern',
    (r) => r.favT.trad < 0,
    'The modern upstart {fav} beat the old guard. Grandmothers everywhere felt a chill.',
  ],
  [
    'favTrad',
    (r) => r.favT.trad > 0,
    'Tradition prevails: {fav} won, as it has done since roughly 1740.',
  ],
  [
    'favObscure',
    (r) => r.favT.fame < 0,
    '{fav}, which nobody has heard of, won. The Institute had not heard of it either.',
  ],
  [
    'favFamous',
    (r) => r.favT.fame > 0,
    '{fav}, a household name, won. Fame, it turns out, can be tasted.',
  ],
  ['solo', (r) => r.solo.length === 1, '{solo} alone chose {soloS}. A file has been opened.'],
  [
    'solo2',
    (r) => r.solo.length === 1,
    '{solo} stood alone with {soloS}. The Institute admires the courage, if not the palate.',
  ],
  [
    'solos',
    (r) => r.solo.length >= 2,
    '{solo} each stood alone this round. A support group is being arranged.',
  ],
  [
    'nobody',
    (r) => r.zero.length >= 1,
    'Nobody chose {zero}. {zeroIt} been informed, and {zeroIs} taking it well.',
  ],
  [
    'nobody2',
    (r) => r.zero.length >= 1,
    '{zero} received no votes at all. {zeroWill} be retired to the kitchen.',
  ],
  [
    'cheapNone',
    (r) => r.cheapZero,
    'Not one subject chose the cheapest sample, {cheap}. Standards are being maintained.',
  ],
  [
    'priceyNone',
    (r) => r.priceyZero,
    'Not one subject chose the priciest sample, {pricey}. The host would like a word.',
  ],
  [
    'landslide',
    (r) => r.land,
    '{fav} won by a landslide. The other samples are considering a recount.',
  ],
  [
    'generic',
    () => 1,
    '{fav} carried the room with {favN} vote{favS}. Opinions were held, some of them strongly.',
  ],
  ['generic2', () => 1, 'The subjects have spoken, mostly about {fav}.'],
  ['generic3', () => 1, '{fav} prevailed. The Institute has updated its files accordingly.'],
  ['generic4', () => 1, '{fav} took the round. The other samples have been offered counselling.'],
  [
    'deadlock',
    (r) => !r.fav,
    'The room could not agree. The Institute notes this without comment.',
  ],
  [
    'deadlock2',
    (r) => !r.fav,
    'No sample could command a majority. The Institute blames the cutlery.',
  ],
  [
    'deadlock3',
    (r) => !r.fav,
    'Deadlock. The samples have been placed in separate rooms until they can agree.',
  ],
];
function bulletins(S) {
  const used = new Set(),
    out = [],
    pk = (p, r) => (S.picks[p] || {})[r.id];
  let ri = 0;
  for (const r of S.rounds) {
    ri++;
    const voters = S.players.filter((p) => r.samples.some((s) => s.id === pk(p.id, r)));
    const votes = r.samples.map((s) => ({
      s,
      l: LET[r.samples.indexOf(s)],
      what: what(r, s),
      who: voters.filter((p) => pk(p.id, r) === s.id).map((p) => p.name),
    }));
    const n = voters.length;
    if (!n) {
      out.push({ r, ri, votes, n, remarks: [], fav: null });
      continue;
    }
    const mx = Math.max(...votes.map((v) => v.who.length)),
      top = votes.filter((v) => v.who.length === mx);
    const fav = top.length === 1 ? top[0] : null;
    const tg = (k) => (fav ? tag(fav.s, k) : 0);
    const cheap = votes.filter((v) => tag(v.s, 'price') < 0),
      pricey = votes.filter((v) => tag(v.s, 'price') > 0);
    const ctx = {
      fav,
      unan: mx === n && n >= 2,
      split:
        votes.filter((v) => v.who.length).length === r.samples.length &&
        new Set(votes.map((v) => v.who.length)).size === 1 &&
        n >= 2,
      tie: top.length > 1 && mx > 0,
      favT: {
        price: tg('price'),
        nature: tg('nature'),
        bold: tg('bold'),
        local: tg('local'),
        trad: tg('trad'),
        fame: tg('fame'),
      },
      solo: n >= 3 ? votes.filter((v) => v.who.length === 1) : [],
      zero: votes.filter((v) => !v.who.length),
      cheapZero: cheap.length && pricey.length && cheap.every((v) => !v.who.length) && n >= 2,
      priceyZero: pricey.length && cheap.length && pricey.every((v) => !v.who.length) && n >= 2,
      land: fav && n >= 4 && mx / n >= 0.7 && mx < n,
    };
    const slots = {
      fav: fav ? fav.what : '',
      favN: mx,
      favS: mx > 1 ? 's' : '',
      n,
      tied: listNames(top.map((v) => v.what)),
      solo: listNames(ctx.solo.map((v) => v.who[0])),
      soloS: ctx.solo[0]?.what || '',
      zero: listNames(ctx.zero.map((v) => v.what)),
      zeroIt: ctx.zero.length > 1 ? 'They have' : 'It has',
      zeroIs: ctx.zero.length > 1 ? 'are' : 'is',
      zeroWill: ctx.zero.length > 1 ? 'They will' : 'It will',
      cheap: listNames(cheap.map((v) => v.what)),
      pricey: listNames(pricey.map((v) => v.what)),
    };
    const needFav = new Set([
      'unanimous',
      'unanimous2',
      'landslide',
      'generic',
      'generic2',
      'generic3',
      'generic4',
    ]);
    const grp = (id) => (/^fav/.test(id) ? 'favtag' : id.replace(/\d$/, ''));
    const lastResort = (id) => /^(generic|deadlock)/.test(id);
    const rem = [];
    for (const [id, test, txt] of REMARKS) {
      if (rem.length >= 3) break;
      if (used.has(id)) continue;
      if (id.startsWith('fav') || needFav.has(id)) {
        if (!fav) continue;
      }
      if (lastResort(id) && rem.length) continue;
      if (!test(ctx)) continue;
      if (rem.some((x) => x.group === grp(id))) continue;
      used.add(id);
      rem.push({ id, group: grp(id), text: fill(txt, slots) });
    }
    // every pooled remark is spent: the round number keeps this one unique within the party
    if (!rem.length)
      rem.push({
        text: fav
          ? `${fav.what} took round ${ri}. The Institute has nothing further to add.`
          : `Round ${ri} ended without agreement. The Institute has run out of remarks and is issuing a strongly worded silence.`,
      });
    out.push({ r, ri, votes, n, fav, remarks: rem.map((x) => x.text) });
  }
  return out;
}
/* running reading for the bulletin dial: the first core axis that has data by this round */
function running(S, uptoIndex) {
  const sub = { ...S, rounds: S.rounds.slice(0, uptoIndex + 1) };
  const A = analyze(sub);
  const axes = [
    ['price', 'Peasant', 'Posh', 'Snob-o-meter'],
    ['bold', 'Mild', 'Bold', 'Vigour gauge'],
  ];
  for (const [k, l, r, t] of axes) {
    const pins = A.X.filter((g) => g.pr[k].n).map((g) => ({
      name: g.p.name,
      value: (g.pr[k].score + 1) / 2,
    }));
    if (pins.length) return { left: l, right: r, title: t, pins };
  }
  const pins = A.X.filter((g) => g.herd.n).map((g) => ({
    name: g.p.name,
    value: (g.herd.score + 1) / 2,
  }));
  return pins.length ? { left: 'Contrarian', right: 'Sheep', title: 'Herd instinct', pins } : null;
}
const coverage = (r) => PAIRS.filter((p) => contrast(r, p.k)).map((p) => p.a + '/' + p.b);

export {
  PAIRS,
  LET,
  SIDE_EMBLEM,
  TYPES,
  LETTER_NAME,
  analyze,
  bulletins,
  running,
  coverage,
  what,
  tag,
  hash,
  ordinal,
};
