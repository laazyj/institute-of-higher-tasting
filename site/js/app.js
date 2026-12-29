/* The host's screens (setup, picks, programme) and the full-screen reveal.
   All markup is built from strings: every piece of host-entered text goes through
   esc() before it is placed in HTML, and the SVG helpers in art.js escape their own text. */
import * as ART from './art.js';
import * as ENGINE from './engine.js';
import { createMusic } from './music.js';
import { STING_HIT } from './score.js';
import {
  LIMITS,
  STORAGE_KEY,
  backupFileName,
  blankParty,
  cleanText,
  loadMusicOn,
  loadParty,
  newId,
  newRound,
  newSample,
  partyFromFile,
  partyToFile,
  saveMusicOn,
  saveParty,
} from './storage.js';

/* The full name; index.html has it too. The only short form is 'The Institute'. */
const INSTITUTE = 'The Institute for Palate Psychometrics';

const $ = (id) => document.getElementById(id);
const { esc } = ART;
const { PAIRS, LET } = ENGINE;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* roman(0) is 'I' */
function roman(i) {
  let n = i + 1,
    out = '';
  for (const [v, s] of [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]) {
    for (; n >= v; n -= v) out += s;
  }
  return out;
}
const caseNo = (i) => String(41 + i).padStart(4, '0');
let S = blankParty(),
  undoS = null,
  view = 'setup';
$('svgdefs').innerHTML = ART.DEFS;
for (const id of ['party', 'rname']) $(id).maxLength = LIMITS.text;
$('mcrest').innerHTML = ART.crest();

/* ---------- storage ---------- */
function persist() {
  sync(
    saveParty(S)
      ? 'Saved on this device.'
      : 'This browser would not save the party. Save a backup file to keep it.',
  );
}
const sync = (t) => {
  $('sync').textContent = t;
};

/* ---------- small helpers ---------- */
const pk = (p, r) => (S.picks[p] || {})[r];
const findR = (id) => S.rounds.find((r) => r.id === id);
const findS = (rid, sid) => findR(rid).samples.find((s) => s.id === sid);
const tally = (rid) => `${S.players.filter((p) => pk(p.id, rid)).length}/${S.players.length}`;
/* sets aria-pressed on every button in a toggle group */
const press = (group, isOn) =>
  group.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', isOn(x)));
function toast(msg, undo) {
  $('tmsg').textContent = msg;
  $('tundo').hidden = !undo;
  $('toast').hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($('toast').hidden = true), 5000);
}
const snapUndo = () => {
  undoS = structuredClone(S);
};
function ask(msg) {
  return new Promise((r) => {
    const d = $('dlg');
    $('dmsg').textContent = msg;
    const done = (v) => {
      d.close();
      $('dyes').onclick = $('dno').onclick = d.oncancel = null;
      r(v);
    };
    $('dyes').onclick = () => done(true);
    $('dno').onclick = d.oncancel = () => done(false);
    if (d.showModal) d.showModal();
    else r(true);
  });
}
const sampleTags = (s) =>
  PAIRS.filter((p) => ENGINE.tag(s, p.k)).map((p) => (ENGINE.tag(s, p.k) > 0 ? p.ta : p.tb));
const coverageText = (r) => {
  const cov = ENGINE.coverage(r);
  return cov.length
    ? 'Counts towards ' + cov.join(', ') + ', plus Sheep/Contrarian and Steady/Chaotic.'
    : 'No contrasting tags yet, so this round only counts towards Sheep/Contrarian and Steady/Chaotic.';
};

/* ---------- views ---------- */
function route() {
  const h = location.hash.slice(1);
  view = ['setup', 'picks', 'reveal'].includes(h) ? h : S.players.length ? 'picks' : 'setup';
  for (const v of ['setup', 'picks', 'reveal']) $('v-' + v).hidden = v !== view;
  document
    .querySelectorAll('nav a')
    .forEach((a) =>
      a.dataset.v === view
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current'),
    );
  render();
}
function render() {
  if (view === 'setup') rSetup();
  else if (view === 'picks') rPicks();
  else rProgramme();
}
const PRESETS =
  'Vanilla|Olive oil|Sake|Honey|Chocolate|Coffee|Cheese|Wine|Tea|Salt|Hot sauce|Bread'.split('|');
function rSetup() {
  if (document.activeElement !== $('party')) $('party').value = S.party;
  document.querySelectorAll('#mode input').forEach((i) => (i.checked = i.value === S.mode));
  $('plist').innerHTML = S.players.length
    ? S.players
        .map(
          (p) =>
            `<span class="guest">${esc(p.name)}<button class="x" data-delp="${p.id}" aria-label="Remove ${esc(p.name)}">×</button></span>`,
        )
        .join('')
    : '<span class="small">No subjects registered yet.</span>';
  $('rlist').innerHTML =
    S.rounds
      .map(
        (r, k) => `<div class="rnd">
   <div class="rtop"><span class="rfood">${ART.food(r.name)}</span><input id="rn-${r.id}" data-rn="${r.id}" value="${esc(r.name)}" maxlength="${LIMITS.text}" aria-label="Round ${k + 1} name"><button class="x" data-up="${r.id}" aria-label="Move round up">↑</button><button class="x" data-delr="${r.id}" aria-label="Remove round">×</button></div>
   <p class="cov">${esc(coverageText(r))}</p>
   ${r.samples
     .map(
       (
         s,
         j,
       ) => `<div class="smp"><span class="lt">${LET[j]}</span><input id="sw-${s.id}" data-sw="${r.id}|${s.id}" value="${esc(s.what)}" maxlength="${LIMITS.text}" placeholder="Secretly it is…" aria-label="What sample ${LET[j]} really is" autocomplete="off">${r.samples.length > LIMITS.minSamples ? `<button class="x" data-dels="${r.id}|${s.id}" aria-label="Remove sample ${LET[j]}">×</button>` : '<span></span>'}
    <div class="tags">${PAIRS.map(
      (p) =>
        `<div class="seg" role="group" aria-label="${p.ta} or ${p.tb}">${[
          [1, p.ta],
          [-1, p.tb],
        ]
          .map(
            ([v, l]) =>
              `<button data-tag="${r.id}|${s.id}|${p.k}|${v}" aria-pressed="${ENGINE.tag(s, p.k) === v}">${l}</button>`,
          )
          .join('')}</div>`,
    ).join('')}</div></div>`,
     )
     .join('')}
   ${r.samples.length < LIMITS.maxSamples ? `<button class="btn ghost sm" data-adds="${r.id}">Add sample ${LET[r.samples.length]}</button>` : ''}
  </div>`,
      )
      .join('') || '<div class="empty">No rounds yet. Add one below.</div>';
  $('presets').innerHTML =
    '<span class="small selfcenter">Quick add:</span>' +
    PRESETS.filter((n) => !S.rounds.some((r) => r.name === n))
      .map((n) => `<button data-pre="${esc(n)}">${esc(n)}</button>`)
      .join('');
  $('addR').hidden = $('presets').hidden = S.rounds.length >= LIMITS.rounds;
  $('addP').hidden = S.players.length >= LIMITS.players;
}
function rPicks() {
  const go = (t, v, l) =>
    `<div class="empty"><p>${t}</p><button class="btn" data-goto="${v}">${l}</button></div>`;
  if (!S.players.length || !S.rounds.length) {
    $('rchips').innerHTML = '';
    $('sheet').innerHTML = go('Register your subjects and rounds first.', 'setup', 'Go to setup');
    return;
  }
  if (!findR(S.cur)) S.cur = S.rounds[0].id;
  $('rchips').innerHTML = S.rounds
    .map(
      (r) =>
        `<button data-round="${r.id}" aria-pressed="${r.id === S.cur}">${esc(r.name)}<small id="c-${r.id}">${tally(r.id)}</small></button>`,
    )
    .join('');
  const r = findR(S.cur),
    ix = S.rounds.indexOf(r),
    nx = S.rounds[ix + 1];
  $('sheet').innerHTML =
    `<h3>${esc(r.name)}: whose favourite is which?</h3>` +
    S.players
      .map(
        (p) =>
          `<div class="prow"><span class="nm">${esc(p.name)}</span><div class="letters" role="group" aria-label="${esc(p.name)}'s favourite">${r.samples.map((s, j) => `<button data-vote="${p.id}|${s.id}" aria-pressed="${pk(p.id, r.id) === s.id}" aria-label="${esc(p.name)} picks ${LET[j]}">${LET[j]}</button>`).join('')}</div></div>`,
      )
      .join('') +
    `<div class="row spread mt18">${S.mode !== 'final' ? `<button class="btn ghost" data-play="bul|${r.id}">Show the ${esc(r.name)} bulletin</button>` : '<span></span>'}${nx ? `<button class="btn" data-round="${nx.id}" data-top="1">Next round: ${esc(nx.name)}</button>` : `<button class="btn" data-goto="reveal">To the reveal</button>`}</div>`;
}
function rProgramme() {
  const A = ENGINE.analyze(S),
    missing = S.rounds
      .map((r) => [r, S.players.filter((p) => !pk(p.id, r.id))])
      .filter(([, m]) => m.length);
  if (!A.X.length) {
    $('programme').innerHTML =
      `<div class="empty"><p>No favourites recorded yet. The Institute cannot assess an empty spoon.</p><button class="btn" data-goto="${S.players.length ? 'picks' : 'setup'}">${S.players.length ? 'Record favourites' : 'Set up the evening'}</button></div>`;
    return;
  }
  $('programme').innerHTML =
    `${missing.length ? `<p class="warn">Still missing: ${missing.map(([r, m]) => `${esc(r.name)} for ${esc(m.map((p) => p.name).join(', '))}`).join('; ')}. Those subjects are assessed on what they did taste.</p>` : ''}
   <div class="row"><button class="btn" data-play="all">Begin the full ceremony</button></div>
   <ol class="prog">
    <li><b>I. The Unmasking</b><span class="small">Every round's samples revealed, with who chose what.</span><div class="row mt8"><button class="btn ghost sm" data-play="unmask">Play</button></div></li>
    <li><b>II. The Dossiers</b><span class="small">One sealed case file per subject. Open them in any order.</span><div class="folders">${A.X.map((g) => `<button data-play="dos|${g.p.id}">${esc(g.p.name)}</button>`).join('')}</div></li>
    <li><b>III. Commendations</b><span class="small">${A.awards.length} awards for the room.</span><div class="row mt8"><button class="btn ghost sm" data-play="awards">Play</button></div></li>
    <li><b>IV. Keepsakes</b><span class="small">Every subject's card, side by side. Screenshot to keep.</span><div class="row mt8"><button class="btn ghost sm" data-play="keeps">Show</button></div></li>
   </ol>`;
}

/* ---------- stage ---------- */
let seq = [],
  si = 0,
  st = 0,
  timers = [];
/* animation timers belong to the scene on screen; drawing anew cancels them */
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
function cancelTimers() {
  timers.forEach(clearTimeout);
  timers = [];
}
function play(list) {
  $('toast').hidden = true;
  seq = list;
  si = 0;
  st = 0;
  $('stage').hidden = false;
  $('sbar').hidden = false;
  document.body.classList.add('staged');
  // otherwise the button that opened the stage keeps the focus, and Space presses it again
  $('snext').focus();
  draw(true);
}
function closeStage() {
  $('stage').hidden = true;
  $('sbar').hidden = true;
  document.body.classList.remove('staged');
  cancelTimers();
  $('scene').innerHTML = '';
  if (otherTabChanged) followOtherTab();
  else render();
}
function draw(anim) {
  const sc = seq[si];
  cancelTimers();
  $('scene').innerHTML = sc.html();
  $('stage').scrollTop = 0;
  for (let i = 0; i <= st; i++) sc.apply?.($('scene'), i, anim && i === st);
  label();
}
function label() {
  const sc = seq[si];
  const last = si === seq.length - 1 && st >= sc.steps - 1;
  $('snext').textContent = last ? 'Close' : sc.label?.(st) || 'Continue';
  $('sback').disabled = si === 0 && st === 0;
}
function next() {
  const sc = seq[si];
  if (st < sc.steps - 1) {
    st++;
    cancelTimers();
    sc.apply?.($('scene'), st, true);
    label();
  } else if (si < seq.length - 1) {
    si++;
    st = 0;
    draw(true);
  } else closeStage();
}
function back() {
  if (st > 0) {
    st--;
    draw(false);
  } else if (si > 0) {
    si--;
    st = seq[si].steps - 1;
    draw(false);
  }
}
$('snext').onclick = next;
$('sback').onclick = back;
$('sexit').onclick = closeStage;
addEventListener('keydown', (e) => {
  if ($('stage').hidden) return;
  if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
    // a focused button handles Space and Enter itself, so Back and Exit keep their meaning
    if (e.key === 'ArrowRight' || e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      next();
    }
  } else if (e.key === 'ArrowLeft') back();
  else if (e.key === 'Escape') closeStage();
});
function type(el, anim) {
  const t = el.dataset.t;
  if (!anim || reduce) {
    el.textContent = t;
    return;
  }
  let i = 0;
  el.textContent = '';
  const tick = () => {
    i += 2;
    el.textContent = t.slice(0, i);
    if (i < t.length) later(tick, 20);
  };
  tick();
}
const letterhead = (h) =>
  `<div class="letterhead">${ART.crest()}<div><p>${INSTITUTE}</p><h2>${h}</h2></div></div>`;

function titleScene(A) {
  return {
    steps: 1,
    label: () => 'Begin',
    html: () => `<article class="sheet paper title-card"><div class="crestbig">${ART.crest()}</div>
  <p class="fell presents">${INSTITUTE} presents</p>
  <h1>${esc(S.party || 'An evening of assessment')}</h1>
  <p>${A.X.length} subjects · ${S.rounds.length} rounds · no appeals</p>
  <p class="small">Subjects are asked to remain seated while their characters are determined.</p></article>`,
  };
}

function bulletinScene(b, full) {
  const k = b.r.samples.length,
    hasFav = !!b.fav,
    dial = full ? ENGINE.running(S, b.ri - 1) : null,
    reads = dial && ART.readings(dial.pins);
  const steps = 1 + k + (hasFav ? 1 : 0) + (full ? 1 : 0);
  return {
    steps,
    label: (i) =>
      i < k
        ? `Unmask sample ${LET[i]}`
        : i === k && hasFav
          ? 'Stamp the favourite'
          : full && i === steps - 2
            ? 'Read the bulletin'
            : 'Continue',
    html: () => `<article class="sheet paper n${k}">${letterhead(full ? `Interim Bulletin No. ${b.ri}` : `Exhibit ${roman(b.ri - 1)}`)}
    <div class="rhead"><div><h2>${esc(b.r.name)}</h2><p>${k} samples. ${b.n} subject${b.n === 1 ? '' : 's'}. ${b.n ? 'Opinions were held.' : 'No opinions recorded yet.'}</p></div>${ART.food(b.r.name)}</div>
    <div class="etags">${b.votes
      .map(
        (v, i) => `<div class="ew"><div class="etag" data-i="${i}">
     <div class="face front"><span class="big">${v.l}</span><small>Exhibit ${v.l}<br>contents withheld</small></div>
     <div class="face back"><span class="lt">${v.l}</span><b>${esc(v.what)}</b><div class="tchips">${sampleTags(
       v.s,
     )
       .map((t) => `<span>${esc(t)}</span>`)
       .join(
         '',
       )}</div><div class="voters">${v.who.length ? ART.tally(v.who.length) : ''}${esc(v.who.join(', ') || 'No takers')}</div></div></div>
     ${b.fav === v ? `<div class="fav">${ART.bar('CROWD FAVOURITE')}</div>` : ''}</div>`,
      )
      .join('')}</div>
    ${
      full
        ? `<div class="obsbox" hidden><h3>Preliminary observations</h3><ul class="obs">${b.remarks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
     ${dial ? `<h3>Early suspicions</h3><figure class="dialfig flush">${ART.dial(dial.left, dial.right, reads, dial.title)}<ol class="key">${reads.map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.names.join(', '))}</span></li>`).join('')}</ol><figcaption class="cap">Readings after ${b.ri} round${b.ri > 1 ? 's' : ''}. Preliminary and legally meaningless.</figcaption></figure>` : ''}
     ${S.rounds[b.ri] ? `<p class="cap cleanse">Subjects will now cleanse their palates.<br>Round ${roman(b.ri)}, ${esc(S.rounds[b.ri].name)}, follows.</p>` : ''}</div>`
        : ''
    }
   </article>`,
    apply: (el, i, anim) => {
      const behavior = anim && !reduce ? 'smooth' : 'auto';
      const act = (sel, cls) => {
        const target = el.querySelector(sel);
        target.classList.add(cls);
        // two rows of cards can run off a phone
        target.parentNode.scrollIntoView({ behavior, block: 'nearest' });
      };
      if (i >= 1 && i <= k) {
        act(`.etag[data-i="${i - 1}"]`, 'flip');
      } else if (hasFav && i === k + 1) {
        act('.fav', 'on');
      } else if (full && i === steps - 1) {
        const o = el.querySelector('.obsbox');
        o.hidden = false;
        if (anim) o.scrollIntoView({ behavior, block: 'start' });
      }
    },
  };
}

const EPI = { S: 'gregarius', C: 'contrarius', D: 'constans', X: 'chaoticus' };
function plateFor(g, i, small) {
  return ART.plate({
    kind: g.creature,
    flip: g.flip,
    chaos: g.chaos,
    title: small ? '' : `Plate ${roman(i)}`,
    label: `Specimen plate for ${g.type}`,
  });
}
function keepsake(g, i) {
  return `<div class="keep"><div class="kt"><span>Certified subject</span><span>Case ${caseNo(i)}</span></div>
   <div class="kn">${esc(g.p.name)}</div><div class="kc">${g.code}</div><div class="ky">${esc(g.type)}</div>
   <div class="kp">${plateFor(g, i, true)}</div>
   <div class="ka">${ART.emblem(ENGINE.SIDE_EMBLEM[g.asc.side], 30)}${esc(g.ascLabel)}</div>
   <div class="ks">${g.stats.map((s) => `<div>${s.name}<b>${s.value}</b>${s.mod >= 0 ? '+' : ''}${s.mod}</div>`).join('')}</div>
   <div class="kf">${g.mate ? `Soulmate: ${esc(g.mate.g.p.name)} · ` : ''}${esc(S.party || INSTITUTE)}</div></div>`;
}
function dossierScene(g, i) {
  const name = esc(g.p.name),
    info = ART.CREATURE_INFO[g.creature];
  const key = [
    ...info.parts,
    g.flip ? 'The flock, pointedly ignored' : 'The flock, faithfully followed',
    g.chaos ? 'Plinth, at a jaunty angle' : 'Plinth, perfectly level',
  ];
  const cran = g.ax.map((a, k) => ({
    name: ENGINE.LETTER_NAME[a.l],
    value: Math.abs(a.score),
    label: a.guess ? 'untested' : `${g.stats[k].value}`,
  }));
  /* the pages are built only when the dossier comes on screen */
  const pages = () => {
    const picks = g.rows
      .map(
        (x) =>
          `<li>${ART.food(x.r.name)}<div><b class="fell pickname">${esc(x.r.name)}</b><br>Chose ${LET[x.r.samples.indexOf(x.s)]}: ${esc(ENGINE.what(x.r, x.s))}${sampleTags(x.s).length ? ` <span class="small">(${esc(sampleTags(x.s).join(', ').toLowerCase())})</span>` : ''}</div></li>`,
      )
      .join('');
    return [
      `<div class="folder-wrap"><div class="folder"><div class="back"></div><div class="front"><div class="ftab">Case No. ${caseNo(i)}</div>
     <div class="flabel"><p>${INSTITUTE}</p><p class="who">Subject: ${name}</p><p>Assessment of gustatory character<br>${g.rows.length} round${g.rows.length > 1 ? 's' : ''} administered</p></div>
     <div class="conf">CONFIDENTIAL</div><button class="sealbtn" aria-label="Break the seal on ${name}'s dossier">${ART.seal()}</button></div></div>
     <p class="hint">Break the seal to open the dossier</p></div>`,
      `<article class="sheet paper dos"><div class="clip"></div>${letterhead(`Dossier of ${name}`)}<div class="dgrid two">
     <div><h4>Finding I <small>Classification</small></h4><div class="stampbox">${ART.stamp(g.code, 'TYPE CLASSIFICATION', ENGINE.hash(g.p.name) % 97)}</div>
      <p class="tname">${esc(g.type)}</p><div class="axes">${g.code
        .split('')
        .map((l) => `<span>${ENGINE.LETTER_NAME[l]}</span>`)
        .join('<span>·</span>')}</div>
      <p class="typed" data-t="${esc(g.typeText)}"></p></div>
     <figure class="plate flush">${plateFor(g, i)}<figcaption class="cap">Plate ${roman(i)}. <i>${esc(info.latin)} ${EPI[g.code[1]]} ${EPI[g.code[3]]}</i>, ${esc(g.type.replace(/^The /, 'the '))}.</figcaption>
      <ul class="key">${key.map((t, k) => `<li><b>${k + 1}</b>${esc(t)}</li>`).join('')}</ul></figure></div></article>`,
      `<article class="sheet paper dos">${letterhead(`Character sheet: ${name}`)}<div class="dgrid two"><div>
     <div class="statblock"><div class="sh">${esc(g.type)} · ${g.code}</div><div class="stats">${g.stats.map((s) => `<div><span class="lab">${esc(s.label)}</span><span class="v">${s.value}</span><span class="m">${s.mod >= 0 ? '+' : ''}${s.mod}</span><span class="n">${s.name}${s.guess ? '*' : ''}</span></div>`).join('')}</div></div>
     ${g.stats.some((s) => s.guess) ? '<p class="small">* Untested tonight. The Institute filled this in by instinct.</p>' : ''}
     <h4 class="mt16">Traits</h4><ul class="traits">${g.lines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
     <div class="asc">${ART.emblem(ENGINE.SIDE_EMBLEM[g.asc.side])}<div><b>${esc(g.ascLabel)}</b><span class="small">Secondary finding</span></div></div>
     <p class="typed" data-t="${esc(g.ascText)}"></p></div>
     <figure class="cran flush">${ART.cranium(cran)}<figcaption class="cap">Cranial survey. The darker the region, the more pronounced the bump.</figcaption></figure></div></article>`,
      `<article class="sheet paper dos">${letterhead(`Evidence: ${name}`)}<div class="dgrid two"><div>
     <h4>Finding III <small>The case against the subject</small></h4><p class="typed" data-t="${esc(g.evidence.join(' '))}"></p>
     ${g.mate || g.foe ? `<h4 class="mt18">Known associates</h4><div class="assoc">${g.mate ? `<div class="card"><span class="rel">Palate soulmate</span><span class="nm">${esc(g.mate.g.p.name)}</span>Agreed in ${g.mate.ag} of ${g.mate.n} rounds. Suspected of sharing a cheese knife.</div>` : ''}${g.foe ? `<div class="card"><span class="rel">Natural nemesis</span><span class="nm">${esc(g.foe.g.p.name)}</span>Agreed in ${g.foe.ag} of ${g.foe.n} rounds. Must not be allowed to order for the table.</div>` : ''}</div>` : ''}</div>
     <div><h4>Picks on file</h4><ul class="ev">${picks}</ul></div></div></article>`,
      `<article class="sheet paper dos">${letterhead(`Verdict: ${name}`)}<div class="dgrid two"><div>
     <p class="typed verdict" data-t="${esc(g.verdict)}"></p>
     <div class="sign">${ART.founder()}<div>${ART.SIGNATURE}<p class="signname">Prof. Augustin Pellworthy</p><p class="small flush">Founder and Chief Psychometrician, 1961 to 1974</p></div></div>
     <div class="approved">${ART.oval('APPROVED', 'NO FURTHER TESTING', ENGINE.hash(g.p.name) % 89)}</div></div>
     <div>${keepsake(g, i)}<p class="cap">Your keepsake. Screenshot it before the Institute changes its mind.</p></div></div></article>`,
    ];
  };
  return {
    steps: 5,
    label: (k) =>
      [
        'Break the seal',
        'Open the character sheet',
        'Examine the evidence',
        'Deliver the verdict',
        'Continue',
      ][k],
    html: () =>
      pages()
        .map((p, k) => `<div class="pg" data-k="${k}"${k ? ' hidden' : ''}>${p}</div>`)
        .join(''),
    apply: (el, k, anim) => {
      const show = () => {
        el.querySelectorAll('.pg').forEach((p) => (p.hidden = +p.dataset.k !== k));
        $('stage').scrollTop = 0;
        const pg = el.querySelector(`.pg[data-k="${k}"]`);
        pg.querySelectorAll('.typed').forEach((t) => type(t, anim));
        const sb = pg.querySelector('.stampbox svg');
        if (sb && anim && !reduce) {
          sb.classList.remove('thud');
          void sb.getBoundingClientRect();
          sb.classList.add('thud');
        }
      };
      if (k === 0) {
        el.querySelector('.sealbtn').onclick = (e) => {
          e.stopPropagation();
          next();
        };
        show();
        return;
      }
      // with reduced motion the page is there at once, so the fanfare skips to its chord
      if (k === 1 && anim) music.sting(reduce ? STING_HIT : 0);
      if (k === 1 && anim && !reduce) {
        el.querySelector('.folder').classList.add('opened');
        later(show, STING_HIT * 1000); // the fanfare's big chord lands as the page appears
      } else show();
    },
  };
}
function awardsScene(A) {
  return {
    steps: 1 + A.awards.length,
    label: (i) => (i < A.awards.length ? 'Next commendation' : 'Continue'),
    html: () => `<article class="sheet paper w-lg">${letterhead('Commendations')}<p>The Institute recognises the following subjects for services to the palate.</p>
    <div class="medals">${A.awards.map((a) => `<div class="medal off"><span class="ribbon"></span>${ART.emblem(a.em)}<b>${esc(a.title)}</b><div class="who">${esc(a.g.p.name)}</div><span>${esc(a.why)}</span></div>`).join('')}</div></article>`,
    apply: (el, i) => {
      if (i > 0) el.querySelectorAll('.medal')[i - 1]?.classList.remove('off');
    },
  };
}
function keepsScene(A) {
  return {
    steps: 1,
    html: () =>
      `<div class="gallery"><h2 class="fell gallery-title">The subjects, certified</h2><div class="kgal">${A.X.map((g, i) => keepsake(g, i)).join('')}</div></div>`,
  };
}
function endScene() {
  return {
    steps: 1,
    html: () =>
      `<article class="sheet paper title-card"><div class="crestbig">${ART.crest()}</div><h1>The Institute thanks you</h1><p>All subjects are released into the community.</p><div class="sign endsign">${ART.founder()}<div>${ART.SIGNATURE}<p class="fell signname-end">Prof. Augustin Pellworthy</p></div></div></article>`,
  };
}

function startPlay(what) {
  const A = ENGINE.analyze(S),
    B = ENGINE.bulletins(S),
    idx = new Map(A.X.map((g, i) => [g.p.id, i]));
  const dos = (g) => dossierScene(g, idx.get(g.p.id) + 1);
  const unmask = B.filter((b) => b.n).map((b) => bulletinScene(b, false));
  if (what === 'all')
    play([
      titleScene(A),
      ...(S.mode === 'final' ? unmask : []),
      ...A.X.map(dos),
      awardsScene(A),
      keepsScene(A),
      endScene(),
    ]);
  else if (what === 'unmask') play(unmask.length ? unmask : [endScene()]);
  else if (what === 'awards') play([awardsScene(A)]);
  else if (what === 'keeps') play([keepsScene(A)]);
  else if (what.startsWith('dos|')) {
    const g = A.G[what.slice(4)];
    if (g && g.rows.length) play([dos(g)]);
  } else if (what.startsWith('bul|')) {
    const b = B.find((b) => b.r.id === what.slice(4));
    if (b) play([bulletinScene(b, S.mode === 'full')]);
  }
}

/* ---------- rehearsal party ---------- */
function demo() {
  const T = (price, nature, bold, local, trad, fame) =>
    Object.fromEntries(
      Object.entries({ price, nature, bold, local, trad, fame }).filter(([, v]) => v),
    );
  const R = [
    [
      'Vanilla',
      [
        ['Madagascar vanilla pod', T(1, 1, -1, -1, 1, 0)],
        ['Imitation vanilla essence', T(-1, -1, 1, 0, -1, 1)],
        ['Mexican vanilla extract', T(0, 1, 1, -1, 1, -1)],
      ],
    ],
    [
      'Olive oil',
      [
        ['Supermarket olive oil', T(-1, -1, -1, 0, 0, 1)],
        ['Arbequina, single estate', T(1, 1, 1, -1, 1, -1)],
        ['Greek kalamata oil', T(0, 1, 0, -1, 1, 0)],
      ],
    ],
    [
      'Sake',
      [
        ['Junmai daiginjo', T(1, 1, -1, 0, 1, -1)],
        ['Cooking sake', T(-1, -1, 1, 0, 0, 1)],
        ['Sparkling sake', T(0, -1, -1, 0, -1, -1)],
      ],
    ],
    [
      'Honey',
      [
        ['Squeezy-bottle honey', T(-1, -1, -1, 1, -1, 1)],
        ['Manuka honey', T(1, 1, 1, -1, 0, 1)],
        ['Local wildflower honey', T(0, 1, 0, 1, 1, -1)],
      ],
    ],
  ].map(([n, ss]) => ({
    id: newId(),
    name: n,
    samples: ss.map(([w, t]) => ({ id: newId(), what: w, t })),
  }));
  const P = ['Priya', 'Tom', 'Ana', 'Marcus', 'Jun', 'Elif'].map((n) => ({ id: newId(), name: n }));
  const D = [
      [0, 2, 0, 1],
      [1, 0, 1, 0],
      [2, 2, 1, 2],
      [0, 1, 0, 2],
      [0, 1, 0, 1],
      [1, 1, 2, 0],
    ],
    picks = {};
  P.forEach((p, k) => {
    picks[p.id] = {};
    R.forEach((r, j) => (picks[p.id][r.id] = r.samples[D[k][j]].id));
  });
  return {
    ...blankParty(),
    party: 'Rehearsal party',
    players: P,
    rounds: R,
    picks,
    mode: 'full',
    cur: R[0].id,
  };
}

/* ---------- backup to and from a file ---------- */
function exportParty() {
  const url = URL.createObjectURL(new Blob([partyToFile(S)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName(S);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  toast('Backup file saved');
}
async function importParty(file) {
  let next;
  try {
    next = await partyFromFile(file);
  } catch (err) {
    toast(err.message || 'That file could not be read.');
    return;
  }
  if (
    !(await ask(
      `Replace this evening with “${next.party || 'the saved party'}” from the file? You can undo this.`,
    ))
  )
    return;
  replaceParty(next, 'setup', 'Party loaded from the file');
}

/* swaps in a whole party, keeping the old one for undo */
function replaceParty(next, hash, msg) {
  snapUndo();
  S = next;
  persist();
  if (location.hash === '#' + hash) route();
  else location.hash = hash; // the hashchange listener routes
  toast(msg, true);
}

/* ---------- music ---------- */
const music = createMusic({ on: loadMusicOn() });
const showMusic = () => $('music').setAttribute('aria-pressed', music.on);
showMusic();
$('music').onclick = (e) => {
  music.toggle();
  saveMusicOn(music.on);
  showMusic();
  // give the space bar back to the ceremony after a tap; keyboard users keep their place
  if (e.detail) $('music').blur();
};
/* the first tap or key press anywhere else starts it; capturing, because the seal stops its click */
for (const kind of ['click', 'keydown'])
  addEventListener(kind, (e) => e.target.closest?.('#music') || music.wake(), true);

/* ---------- events ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || b.closest('#stage,#sbar')) return;
  const d = b.dataset;
  if (d.goto) {
    location.hash = d.goto;
    return;
  }
  if (d.play) {
    startPlay(d.play);
    return;
  }
  if (d.delp) {
    snapUndo();
    const p = S.players.find((p) => p.id === d.delp);
    S.players = S.players.filter((x) => x !== p);
    delete S.picks[p.id];
    persist();
    render();
    toast(`Removed ${p.name}`, true);
    return;
  }
  if (d.delr) {
    snapUndo();
    const r = findR(d.delr);
    S.rounds = S.rounds.filter((x) => x !== r);
    for (const mine of Object.values(S.picks)) delete mine[r.id];
    persist();
    render();
    toast(`Removed ${r.name || 'round'}`, true);
    return;
  }
  if (d.dels) {
    snapUndo();
    const [ri, si] = d.dels.split('|'),
      r = findR(ri);
    r.samples = r.samples.filter((s) => s.id !== si);
    for (const mine of Object.values(S.picks)) if (mine[ri] === si) delete mine[ri];
    persist();
    render();
    toast('Removed a sample', true);
    return;
  }
  if (d.adds) {
    const r = findR(d.adds);
    if (r.samples.length < LIMITS.maxSamples) r.samples.push(newSample());
    persist();
    render();
    return;
  }
  if (d.up) {
    const k = S.rounds.findIndex((r) => r.id === d.up);
    if (k > 0) {
      [S.rounds[k - 1], S.rounds[k]] = [S.rounds[k], S.rounds[k - 1]];
      persist();
      render();
    }
    return;
  }
  if (d.pre) {
    if (S.rounds.length >= LIMITS.rounds) return;
    S.rounds.push(newRound(d.pre));
    persist();
    render();
    toast(`Added ${d.pre} with samples A, B and C`);
    return;
  }
  if (d.tag) {
    const [ri, si, k, v] = d.tag.split('|'),
      s = findS(ri, si);
    if (ENGINE.tag(s, k) === +v) delete s.t[k];
    else s.t[k] = +v;
    press(b.parentNode, (x) => +x.dataset.tag.split('|')[3] === s.t[k]);
    b.closest('.rnd').querySelector('.cov').textContent = coverageText(findR(ri));
    persist();
    return;
  }
  if (d.round) {
    S.cur = d.round;
    persist();
    render();
    if (d.top) $('rchips').scrollIntoView({ block: 'start' });
    return;
  }
  if (d.vote) {
    const [pid, sid] = d.vote.split('|');
    S.picks[pid] = S.picks[pid] || {};
    if (S.picks[pid][S.cur] === sid) delete S.picks[pid][S.cur];
    else S.picks[pid][S.cur] = sid;
    press(b.parentNode, (x) => x.dataset.vote.split('|')[1] === S.picks[pid][S.cur]);
    const c = $('c-' + S.cur);
    if (c) c.textContent = tally(S.cur);
    persist();
    return;
  }
  if (b.id === 'demo') {
    if (
      (S.players.length || S.rounds.some((r) => r.samples.some((s) => s.what))) &&
      !(await ask('Replace this evening with the rehearsal party? You can undo this.'))
    )
      return;
    replaceParty(demo(), 'reveal', 'Rehearsal party loaded');
    return;
  }
  if (b.id === 'wipe') {
    if (
      !(await ask(
        'Clear all subjects, rounds and picks and start a new evening? You can undo this.',
      ))
    )
      return;
    replaceParty(blankParty(), 'setup', 'New evening started');
    return;
  }
  if (b.id === 'export') {
    exportParty();
    return;
  }
  if (b.id === 'import') {
    $('importfile').click();
    return;
  }
  if (b.id === 'tundo' && undoS) {
    S = undoS;
    undoS = null;
    persist();
    render();
    $('toast').hidden = true;
  }
});
document.addEventListener('input', (e) => {
  const t = e.target,
    d = t.dataset;
  if (t.id === 'party') {
    S.party = cleanText(t.value);
    persist();
    return;
  }
  if (t.name === 'mode') {
    S.mode = t.value;
    persist();
    return;
  }
  if (d.rn) {
    findR(d.rn).name = cleanText(t.value);
    persist();
    return;
  }
  if (d.sw) {
    const [ri, si] = d.sw.split('|');
    findS(ri, si).what = cleanText(t.value);
    persist();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.rn) t.closest('.rtop').querySelector('.rfood').innerHTML = ART.food(t.value);
  if (t.id === 'importfile' && t.files[0]) {
    importParty(t.files[0]);
    t.value = '';
  }
});
$('addP').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('pname').value.trim();
  if (!v) return;
  v.split(/\s*,\s*/)
    .map((n) => cleanText(n).trim())
    .filter(Boolean)
    .slice(0, LIMITS.players - S.players.length)
    .forEach((n) => S.players.push({ id: newId(), name: n }));
  $('pname').value = '';
  persist();
  render();
  $('pname').focus();
});
$('addR').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = cleanText($('rname').value).trim();
  if (!v || S.rounds.length >= LIMITS.rounds) return;
  S.rounds.push(newRound(v));
  $('rname').value = '';
  persist();
  render();
});
addEventListener('hashchange', route);
/* another tab changed the party: follow it, but not in the middle of the reveal */
let otherTabChanged = false;
function followOtherTab() {
  const x = loadParty();
  if (!x) return;
  S = x;
  undoS = null;
  otherTabChanged = false;
  render();
}
addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY) return;
  if ($('stage').hidden) followOtherTab();
  else otherTabChanged = true;
});

const saved = loadParty();
if (saved) S = saved;
route();
