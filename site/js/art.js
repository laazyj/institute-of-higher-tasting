/* The Institute's engraving library. Every drawing is an SVG string in two inks.
   Plates are 320x300, emblems 60x60, food engravings 80x80. */
const INK = '#22263a',
  RED = '#b3312a',
  PAPER = '#f2e8d2';
let n = 0;
const uid = (p) => p + ++n;
function rng(seed) {
  let s = (seed % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const R = rng(42);
const blob = (r, j, k = 26, rnd = R) => {
  let d = '';
  for (let i = 0; i <= k; i++) {
    const a = (i / k) * Math.PI * 2,
      rr = r * (1 + (rnd() - 0.5) * j);
    d += (i ? 'L' : 'M') + (Math.cos(a) * rr).toFixed(1) + ' ' + (Math.sin(a) * rr).toFixed(1);
  }
  return d + 'Z';
};
const f1 = (x) => (+x).toFixed(1);
/* Escape text for SVG markup. Every function here that takes words escapes them itself. */
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/* shared patterns, injected once */
const DEFS = `<svg class="svgdefs" width="0" height="0" aria-hidden="true"><defs>
 <pattern id="h1" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="4" stroke="${INK}" stroke-width=".9"/></pattern>
 <pattern id="h2" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="3" stroke="${INK}" stroke-width="1.3"/></pattern>
 <pattern id="hx" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><path d="M0 0V4M0 0H4" stroke="${INK}" stroke-width="1"/></pattern>
 <pattern id="hv" width="5" height="5" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="5" stroke="${INK}" stroke-width=".7"/></pattern>
 <pattern id="hh" width="4" height="4" patternUnits="userSpaceOnUse"><line x1="0" y1="2" x2="4" y2="2" stroke="${INK}" stroke-width=".8"/></pattern>
 <pattern id="dot" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".8" fill="${INK}"/><circle cx="4" cy="3.8" r=".6" fill="${INK}"/></pattern>
 <filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4"/></filter>
</defs></svg>`;

/* ---------- crest ---------- */
function crest() {
  let leaves = '';
  for (const side of [-1, 1])
    for (let i = 0; i < 10; i++) {
      const deg = 100 + i * 12,
        a = (deg * Math.PI) / 180,
        rr = 64 + (i % 2 ? 6 : -2),
        x0 = 100 + rr * Math.cos(a),
        cy = 112 + rr * Math.sin(a),
        cx = side < 0 ? x0 : 200 - x0;
      const rot = side < 0 ? deg + (i % 2 ? 25 : -25) : 180 - deg - (i % 2 ? 25 : -25);
      leaves += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="5" ry="11" transform="rotate(${rot} ${f1(cx)} ${f1(cy)})" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>`;
    }
  let rays = '';
  for (let i = 0; i < 19; i++) {
    const a = ((200 + i * 7.8) * Math.PI) / 180;
    rays += `<line x1="${f1(100 + Math.cos(a) * 18)}" y1="${f1(30 + Math.sin(a) * 18)}" x2="${f1(100 + Math.cos(a) * (i % 2 ? 30 : 38))}" y2="${f1(30 + Math.sin(a) * (i % 2 ? 30 : 38))}" stroke="${INK}" stroke-width="1"/>`;
  }
  const m = uid('motto');
  return `<svg viewBox="0 0 200 230" aria-hidden="true"><g filter="url(#rough)">${rays}
   <path d="M84 30q16-14 32 0q-16 14-32 0z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><circle cx="100" cy="30" r="5" fill="${INK}"/><circle cx="98.5" cy="28.5" r="1.4" fill="${PAPER}"/>
   ${leaves}
   <g stroke="${INK}" stroke-width="2.2" fill="${PAPER}"><line x1="38" y1="168" x2="160" y2="52"/><ellipse cx="166" cy="46" rx="9" ry="14" transform="rotate(46 166 46)"/><line x1="162" y1="168" x2="42" y2="54"/><path d="M42 54l-14-14M46 50l-14-14M50 46l-14-14" stroke-width="2"/></g>
   <path d="M60 50H140V108C140 140 100 160 100 160C100 160 60 140 60 108Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.6"/>
   <path d="M64 54H98V102H64Z" fill="url(#h1)"/><path d="M102 106H136V110C134 136 104 152 102 154Z" fill="url(#h1)"/>
   <path d="M100 50V158M60 104H140" stroke="${INK}" stroke-width="1.6"/>
   <path d="M86 116c0-10 28-10 28 0l-2 14c-2 14-24 14-26 0z" fill="#e7b3aa" stroke="${INK}" stroke-width="1.6"/><path d="M100 114v22" stroke="${INK}" stroke-width="1.1"/>
   <path d="M114 62c-4 10 4 18 8 26M118 60c6 8 6 18 4 28" stroke="${INK}" stroke-width="1.4" fill="none"/><ellipse cx="121" cy="90" rx="6" ry="4" fill="${INK}"/>
   <path d="M72 92l8-24 8 24zM76 92v8h8v-8" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>
   <path d="M22 178l18-6v24l-18 6 8-12z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M178 178l-18-6v24l18 6-8-12z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>
   <path d="M36 172q64-14 128 0v24q-64-14-128 0z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
   <path id="${m}" d="M40 189q60-12 120 0" fill="none"/>
   <text font-family="IM Fell English SC,serif" font-size="10" fill="${INK}" letter-spacing=".6"><textPath href="#${m}" startOffset="50%" text-anchor="middle">Gustus non mentitur</textPath></text>
   <text x="100" y="222" text-anchor="middle" font-family="IM Fell English SC,serif" font-size="11" fill="${INK}" letter-spacing="3">MCMLXI</text></g></svg>`;
}

/* ---------- wax seal, as two halves ---------- */
function seal() {
  const outer = blob(52, 0.16, 32),
    a = uid('sl'),
    b = uid('sr');
  const face = `<path d="${outer}" fill="#5e1111" transform="translate(2,4)"/><path d="${outer}" fill="#8c1d1d"/><circle r="36" fill="none" stroke="#6d1515" stroke-width="5"/><circle r="36" fill="none" stroke="#b8453f" stroke-width="1.5" transform="translate(-1,-1)"/><text y="10" text-anchor="middle" font-family="IM Fell English SC,serif" font-size="28" fill="#6d1515">IPP</text><text y="9" x="-1" text-anchor="middle" font-family="IM Fell English SC,serif" font-size="28" fill="#c25750">IPP</text><path d="M-30 -30 a42 42 0 0 1 40 -12" stroke="#c9605a" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`;
  return `<svg viewBox="-60 -60 120 120" aria-hidden="true" class="seal-svg"><clipPath id="${a}"><path d="M-70 -70H4L-6 -20L8 6L-4 30L6 70H-70Z"/></clipPath><clipPath id="${b}"><path d="M70 -70H4L-6 -20L8 6L-4 30L6 70H70Z"/></clipPath><g class="h l"><g clip-path="url(#${a})">${face}</g></g><g class="h r"><g clip-path="url(#${b})">${face}</g></g></svg>`;
}

/* ---------- rubber stamps ---------- */
function specks(w, h, k, seed) {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < k; i++)
    s += `<circle cx="${f1(r() * w)}" cy="${f1(r() * h)}" r="${f1(r() * 1.8 + 0.3)}" fill="${PAPER}"/>`;
  return s;
}
function stamp(big, small, seed = 3) {
  return `<svg viewBox="0 0 300 120" role="img" aria-label="Stamp: ${esc(small)} ${esc(big)}"><g opacity=".9"><rect x="6" y="6" width="288" height="108" rx="8" fill="none" stroke="${RED}" stroke-width="5"/><rect x="15" y="15" width="270" height="90" rx="4" fill="none" stroke="${RED}" stroke-width="1.5"/>
   <text x="150" y="40" text-anchor="middle" font-family="Special Elite,monospace" font-size="13" fill="${RED}" letter-spacing="3">${esc(small)}</text>
   <text x="150" y="94" text-anchor="middle" font-family="Special Elite,monospace" font-size="54" fill="${RED}" letter-spacing="14">${esc(big)}</text>${specks(300, 120, 120, seed)}</g></svg>`;
}
function oval(big, small, seed = 9) {
  return `<svg viewBox="0 0 260 110" role="img" aria-label="Stamp: ${esc(big)} ${esc(small)}"><g opacity=".88"><ellipse cx="130" cy="55" rx="122" ry="48" fill="none" stroke="${RED}" stroke-width="4"/><ellipse cx="130" cy="55" rx="112" ry="39" fill="none" stroke="${RED}" stroke-width="1.4"/>
   <text x="130" y="56" text-anchor="middle" font-family="Special Elite,monospace" font-size="${big.length > 9 ? 22 : 30}" fill="${RED}" letter-spacing="3">${esc(big)}</text>
   <text x="130" y="78" text-anchor="middle" font-family="Special Elite,monospace" font-size="11" fill="${RED}" letter-spacing="2">${esc(small)}</text>${specks(260, 110, 90, seed)}</g></svg>`;
}
function bar(text, seed = 5) {
  return `<svg viewBox="0 0 220 70" role="img" aria-label="Stamp: ${esc(text)}"><g opacity=".9"><rect x="4" y="4" width="212" height="62" rx="6" fill="none" stroke="${RED}" stroke-width="4"/><rect x="11" y="11" width="198" height="48" fill="none" stroke="${RED}" stroke-width="1.2"/><text x="110" y="44" text-anchor="middle" font-family="Special Elite,monospace" font-size="${text.length > 14 ? 18 : 22}" letter-spacing="2" fill="${RED}">${esc(text)}</text>${specks(220, 70, 60, seed)}</g></svg>`;
}

/* ---------- the four specimen creatures (all face right, feet on y=228) ---------- */
const C = {};
C.pig = () => {
  const ruffN = 30;
  let ruff = '',
    rl = '';
  for (let i = 0; i <= ruffN; i++) {
    const a = (i / ruffN) * Math.PI * 2,
      k = i % 2 ? 1 : 0.78;
    ruff += (i ? 'L' : 'M') + f1(196 + Math.cos(a) * 17 * k) + ' ' + f1(130 + Math.sin(a) * 50 * k);
  }
  ruff += 'Z';
  for (let i = 0; i < ruffN; i += 2) {
    const a = (i / ruffN) * Math.PI * 2;
    rl += `<line x1="196" y1="130" x2="${f1(196 + Math.cos(a) * 15)}" y2="${f1(130 + Math.sin(a) * 44)}" stroke="${INK}" stroke-width=".6"/>`;
  }
  const b = uid('pb'),
    h = uid('ph');
  return {
    latin: 'Sus aristocraticus',
    svg: `<path d="M60 128c-16-8-22 8-12 13s14-8 5-12c-7-3-12 3-17-1" fill="none" stroke="${INK}" stroke-width="2"/>
   <path d="M92 180v42q0 6 8 6t8-6v-42M118 184v40q0 6 8 6t8-6v-40M178 184v40q0 6 8 6t8-6v-40M204 178v44q0 6 8 6t8-6v-44" stroke="${INK}" stroke-width="2" fill="${PAPER}"/>
   <g fill="${INK}"><rect x="92" y="220" width="16" height="8" rx="2"/><rect x="118" y="221" width="16" height="7" rx="2"/><rect x="178" y="221" width="16" height="7" rx="2"/><rect x="204" y="220" width="16" height="8" rx="2"/></g>
   <clipPath id="${b}"><ellipse cx="148" cy="150" rx="88" ry="52"/></clipPath>
   <ellipse cx="148" cy="150" rx="88" ry="52" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
   <g clip-path="url(#${b})"><ellipse cx="140" cy="196" rx="100" ry="46" fill="url(#h1)"/><ellipse cx="140" cy="206" rx="90" ry="34" fill="url(#hx)"/><path d="M80 118q70-30 140 4M72 140q76-26 150 6M70 162q80-20 156 8" stroke="${INK}" stroke-width=".6" fill="none"/></g>
   <path d="M206 86c-6-14-8-24-4-32c12 6 22 16 26 28" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M208 82c-2-8-2-14 0-20 6 4 12 10 14 18" fill="url(#h1)"/>
   <clipPath id="${h}"><circle cx="228" cy="126" r="40"/></clipPath>
   <circle cx="228" cy="126" r="40" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/><g clip-path="url(#${h})"><circle cx="218" cy="150" r="36" fill="url(#h1)"/></g>
   <ellipse cx="266" cy="140" rx="13" ry="17" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/><ellipse cx="264" cy="134" rx="2.4" ry="3.6" fill="${INK}"/><ellipse cx="268" cy="146" rx="2.4" ry="3.6" fill="${INK}"/>
   <path d="M244 152q8 6 14 2" stroke="${INK}" stroke-width="1.6" fill="none"/>
   <path d="${ruff}" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>${rl}
   <circle cx="238" cy="112" r="2.8" fill="${INK}"/><path d="M230 104q8-5 16-1" stroke="${INK}" stroke-width="2" fill="none"/>
   <circle cx="238" cy="112" r="10" fill="none" stroke="${INK}" stroke-width="2.2"/><path d="M232 106a8 8 0 0 1 8 -3" stroke="${INK}" stroke-width="1" fill="none"/>
   <path d="M238 122c-6 20-22 26-30 44" stroke="${INK}" stroke-width="1.2" stroke-dasharray="1.5 3" fill="none" stroke-linecap="round"/>
   <g transform="translate(292,214)"><path d="${blob(11, 0.35, 18, rng(4))}" fill="url(#hx)" stroke="${INK}" stroke-width="2"/></g>
   <path d="M278 160q6 10 2 18q-5 8 2 16" stroke="${INK}" stroke-width="1" fill="none" stroke-dasharray="3 3"/>`,
    tint: `<ellipse cx="148" cy="150" rx="88" ry="52"/><circle cx="228" cy="126" r="40"/><ellipse cx="266" cy="140" rx="13" ry="17"/>`,
    parts: [
      [238, 104, 'Monocle of discernment, for reading price tags'],
      [272, 128, 'Snout, tuned to butter, and to better butter'],
      [292, 206, 'The truffle, always found, thinly shaved'],
    ],
  };
};
C.peacock = () => {
  let train = '',
    spots = '';
  for (let i = 0; i < 9; i++) {
    const t = i / 8,
      x = 172 - t * 146,
      y = 184 + t * 40 - Math.sin(t * Math.PI) * 8;
    train += `<path d="M178 182Q${f1(140 - t * 60)} ${f1(188 + t * 10)} ${f1(x)} ${f1(y)}" stroke="${INK}" stroke-width=".8" fill="none"/>`;
  }
  for (let i = 0; i < 7; i++) {
    const t = (i + 1) / 8,
      x = 170 - t * 140,
      y = 186 + t * 34 - Math.sin(t * Math.PI) * 6,
      s = 1 - t * 0.35;
    spots += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(9 * s)}" ry="${f1(6 * s)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(5 * s)}" ry="${f1(3.4 * s)}" fill="url(#h2)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.6 * s)}" fill="${INK}"/>`;
  }
  let pearls = '';
  for (let i = 0; i < 9; i++) {
    const a = ((200 + i * 16) * Math.PI) / 180;
    pearls += `<circle cx="${f1(207 + Math.cos(a) * -14)}" cy="${f1(110 + Math.sin(a) * -9 + 6)}" r="3" fill="${PAPER}" stroke="${INK}" stroke-width="1"/>`;
  }
  const b = uid('kb');
  return {
    latin: 'Pavo glamorosus',
    svg: `<path d="M182 176C140 182 70 200 22 224L34 230C84 220 140 210 188 198Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>${train}${spots}
   <path d="M190 198l-3 30M203 198l3 30M180 228h14M198 228h14" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
   <clipPath id="${b}"><ellipse cx="194" cy="164" rx="28" ry="38" transform="rotate(-15 194 164)"/></clipPath>
   <ellipse cx="194" cy="164" rx="28" ry="38" transform="rotate(-15 194 164)" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
   <g clip-path="url(#${b})"><ellipse cx="182" cy="186" rx="30" ry="30" fill="url(#h1)"/><path d="M174 140q12 10 8 30M186 134q14 14 8 40M198 132q12 16 6 44" stroke="${INK}" stroke-width=".7" fill="none"/></g>
   <path d="M186 140C190 110 206 96 214 78L228 82C222 100 214 120 212 144Z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M190 136C194 112 206 98 214 82L222 84C216 102 210 120 208 140Z" fill="url(#h2)"/>
   <circle cx="222" cy="72" r="11" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/><path d="M214 76a9 9 0 0 0 8 6" stroke="${INK}" stroke-width="1" fill="none"/>
   <path d="M232 68L248 74L232 79Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
   <circle cx="225" cy="70" r="2.2" fill="${INK}"/><path d="M219 66q6-3 12 1" stroke="${INK}" stroke-width="1.2" fill="none"/>
   ${[
     [-24, -20],
     [-10, -26],
     [4, -26],
     [16, -20],
   ]
     .map(
       ([dx, dy]) =>
         `<line x1="220" y1="62" x2="${220 + dx * 0.8}" y2="${62 + dy}" stroke="${INK}" stroke-width="1"/><circle cx="${220 + dx * 0.8}" cy="${62 + dy}" r="2.6" fill="${INK}"/>`,
     )
     .join('')}
   ${pearls}`,
    tint: `<ellipse cx="194" cy="164" rx="28" ry="38" transform="rotate(-15 194 164)"/><path d="M182 176C140 182 70 200 22 224L34 230C84 220 140 210 188 198Z"/>`,
    parts: [
      [222, 40, 'Crest, worn at all times, including to bed'],
      [207, 114, 'Pearls, audible from the next room'],
      [100, 202, 'Train, mostly for show'],
    ],
  };
};
C.goat = () => {
  let fringe = '';
  for (let x = 86; x < 214; x += 5) {
    const y = 176 + Math.sin(((x - 86) / 128) * Math.PI) * 14;
    fringe += `<path d="M${x} ${f1(y - 6)}l${f1(R() * 3 - 1)} ${f1(9 + R() * 5)}" stroke="${INK}" stroke-width="1" fill="none"/>`;
  }
  let ridges = '';
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    ridges += `<line x1="${f1(224 - t * 26)}" y1="${f1(92 - t * 24)}" x2="${f1(232 - t * 24)}" y2="${f1(96 - t * 26)}" stroke="${INK}" stroke-width=".9"/>`;
  }
  const b = uid('gb');
  return {
    latin: 'Capra rustica',
    svg: `<path d="M70 132c-8-10-6-20 2-24" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
   <path d="M96 176v46M120 180v44M182 180v44M204 176v46" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M96 176v46M120 180v44M182 180v44M204 176v46" stroke="${PAPER}" stroke-width="5" stroke-linecap="round"/>
   <g fill="${INK}"><path d="M90 220h12v8h-12zM114 222h12v6h-12zM176 222h12v6h-12zM198 220h12v8h-12z"/></g>
   <clipPath id="${b}"><ellipse cx="150" cy="150" rx="78" ry="40"/></clipPath>
   <ellipse cx="150" cy="150" rx="78" ry="40" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
   <g clip-path="url(#${b})"><ellipse cx="146" cy="186" rx="86" ry="34" fill="url(#h1)"/><path d="M84 136q60-22 130 0M80 152q70-18 140 2" stroke="${INK}" stroke-width=".6" fill="none" stroke-dasharray="4 3"/></g>
   ${fringe}
   <path d="M200 128C212 112 216 100 222 96L238 104C232 116 224 134 216 150Z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M204 132C212 118 216 108 222 102L228 106C222 118 218 132 212 144Z" fill="url(#h1)"/>
   <ellipse cx="240" cy="118" rx="12" ry="25" transform="rotate(-38 240 118)" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/>
   <path d="M226 96C218 74 200 62 186 66" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M226 96C218 74 200 62 186 66" stroke="${PAPER}" stroke-width="3.5" fill="none" stroke-linecap="round"/>${ridges}
   <ellipse cx="220" cy="106" rx="11" ry="4" transform="rotate(18 220 106)" fill="url(#h1)" stroke="${INK}" stroke-width="1.4"/>
   <ellipse cx="238" cy="108" rx="3.6" ry="2.6" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><rect x="235.5" y="107.3" width="5" height="1.6" fill="${INK}"/>
   <path d="M252 134c2 8-2 14 0 24c-4-4-6-4-8 2c-2-8-4-14-2-22" fill="url(#hx)" stroke="${INK}" stroke-width="1.4"/>
   <path d="M256 130q14-4 26-14" stroke="${INK}" stroke-width="1.4" fill="none"/>${[
     [264, 126, -30],
     [272, 120, 20],
     [279, 116, -40],
   ]
     .map(
       ([x, y, r]) =>
         `<ellipse cx="${x}" cy="${y}" rx="2.5" ry="5" transform="rotate(${r} ${x} ${y})" fill="${PAPER}" stroke="${INK}" stroke-width="1"/>`,
     )
     .join('')}`,
    tint: `<ellipse cx="150" cy="150" rx="78" ry="40"/><ellipse cx="240" cy="118" rx="12" ry="25" transform="rotate(-38 240 118)"/>`,
    parts: [
      [196, 66, 'Horns, for butting into conversations'],
      [250, 150, 'Beard of rustic authority'],
      [280, 114, 'Wild thyme, considered rather subtle'],
    ],
  };
};
C.raccoon = () => {
  let tail = '';
  const P = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7,
      x = (1 - t) ** 2 * 96 + 2 * (1 - t) * t * 28 + t * t * 46,
      y = (1 - t) ** 2 * 186 + 2 * (1 - t) * t * 190 + t * t * 112;
    P.push([x, y, 15 - t * 5]);
  }
  P.reverse().forEach(
    ([x, y, r], i) =>
      (tail += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * 0.85)}" fill="${i % 2 ? PAPER : 'url(#h2)'}" stroke="${INK}" stroke-width="1.6"/>`),
  );
  const b = uid('rb'),
    h = uid('rh');
  let crimp = '';
  for (let i = 0; i < 6; i++) crimp += `l2.2 -3 l2.2 3`;
  return {
    latin: 'Procyon vendomaticus',
    svg: `${tail}
   <ellipse cx="112" cy="206" rx="28" ry="20" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><ellipse cx="106" cy="214" rx="24" ry="12" fill="url(#h1)"/>
   <path d="M96 222q8 6 22 6M182 222q6 6 18 6" stroke="${INK}" stroke-width="5" stroke-linecap="round" fill="none"/>
   <clipPath id="${b}"><ellipse cx="150" cy="168" rx="66" ry="46"/></clipPath>
   <ellipse cx="150" cy="168" rx="66" ry="46" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/><g clip-path="url(#${b})"><ellipse cx="140" cy="206" rx="72" ry="36" fill="url(#h1)"/><path d="M96 150q50-26 104 0M92 170q56-22 116 4" stroke="${INK}" stroke-width=".6" fill="none"/></g>
   <path d="M190 190v34" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M190 190v34" stroke="${PAPER}" stroke-width="7" stroke-linecap="round"/>
   <path d="M196 96l4-26 18 20zM224 92l14-22 6 28z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M200 90l2-12 8 10zM230 90l6-10 2 12z" fill="url(#h2)"/>
   <clipPath id="${h}"><path d="M186 124C186 100 206 88 222 90C240 92 248 110 262 130C250 140 230 150 212 150C196 150 186 140 186 124Z"/></clipPath>
   <path d="M186 124C186 100 206 88 222 90C240 92 248 110 262 130C250 140 230 150 212 150C196 150 186 140 186 124Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
   <g clip-path="url(#${h})"><path d="M184 112Q214 100 252 122Q244 134 220 128Q198 126 184 124Z" fill="url(#h2)"/><ellipse cx="204" cy="146" rx="24" ry="10" fill="url(#h1)"/></g>
   <circle cx="211" cy="114" r="4.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><circle cx="212" cy="114" r="2.2" fill="${INK}"/>
   <circle cx="234" cy="118" r="4" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><circle cx="235" cy="118" r="2" fill="${INK}"/>
   <circle cx="260" cy="130" r="4.5" fill="${INK}"/>
   <g transform="rotate(12 238 176)"><path d="M224 156${crimp}v40${'l-2.2 3 l-2.2 -3'.repeat(6)}z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
    <rect x="227" y="166" width="20" height="18" fill="url(#hx)" stroke="${INK}" stroke-width="1"/><circle cx="237" cy="175" r="5" fill="${PAPER}" stroke="${INK}"/></g>
   <path d="M214 170q14-2 18 8q-6 6-16 2z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>
   ${[
     [250, 206],
     [258, 214],
     [244, 218],
     [262, 224],
   ]
     .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${INK}"/>`)
     .join('')}`,
    tint: `<ellipse cx="150" cy="168" rx="66" ry="46"/><path d="M186 124C186 100 206 88 222 90C240 92 248 110 262 130C250 140 230 150 212 150C196 150 186 140 186 124Z"/>`,
    parts: [
      [236, 112, 'Mask, worn for discreet snacking'],
      [250, 170, 'Ready-salted crisps, guarded with its life'],
      [30, 152, 'Tail, banded like a barcode'],
    ],
  };
};

/* little followers on the horizon, always walking right */
function flock(x0) {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const x = x0 + i * 30,
      y = 70 + (i % 2) * 6;
    s += `<g transform="translate(${x},${y})"><path d="M-2 8v8M10 8v8" stroke="${INK}" stroke-width="1.4"/><path d="${blob(9, 0.35, 14, rng(i + 7))}" transform="translate(4,4) scale(1,.72)" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><ellipse cx="15" cy="1" rx="4" ry="3" fill="${INK}"/></g>`;
    if (i < 2)
      s += `<path d="M${x + 19} ${y + 10}l4 2-4 2" stroke="${INK}" stroke-width="1" fill="none"/>`;
  }
  return (
    s +
    `<path d="M${x0 - 12} 92H${x0 + 96}" stroke="${INK}" stroke-width=".8" stroke-dasharray="2 3"/>`
  );
}

/* a specimen plate. kind: pig|peacock|goat|raccoon; flip for contrarians; chaos tilts the plinth */
function plate(o) {
  const cr = C[o.kind](),
    flip = !!o.flip,
    chaos = !!o.chaos;
  const mx = (x) => (flip ? 320 - x : x);
  const fx = flip ? 218 : 24;
  const tilt = chaos ? 'rotate(-6 160 238)' : '';
  const level = chaos
    ? `<rect x="138" y="236" width="44" height="9" rx="4" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><circle cx="174" cy="240.5" r="3" fill="${INK}"/>`
    : `<rect x="138" y="236" width="44" height="9" rx="4" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><circle cx="160" cy="240.5" r="3" fill="${INK}"/><path d="M154 236v9M166 236v9" stroke="${INK}" stroke-width=".7"/>`;
  const swirl = chaos
    ? [
        [60, 60],
        [286, 170],
        [40, 190],
        [150, 52],
      ]
        .map(
          ([x, y], i) =>
            `<path d="M${x} ${y}c6-6 14 0 8 6s-14 0-6-10c8-8 20 2 14 12" stroke="${INK}" stroke-width="1" fill="none" transform="rotate(${i * 70} ${x} ${y})"/>`,
        )
        .join('') +
      `<path d="M98 270l6 6M108 268l-2 8M262 276l8-2" stroke="${INK}" stroke-width="1"/>`
    : '';
  const call = (k, x1, y1, x2, y2) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width=".8"/><circle cx="${x2}" cy="${y2}" r="9" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><text x="${x2}" y="${y2 + 4}" text-anchor="middle" font-family="Georgia,serif" font-size="11" fill="${INK}">${k}</text>`;
  const outs = cr.parts
    .map(([x, y], i) => {
      const X = mx(x),
        tx = Math.max(18, Math.min(302, X + (X > 160 ? 22 : -22)));
      return call(i + 1, X, y, tx, Math.max(18, y - 26));
    })
    .join('');
  const flockCall = call(4, fx + 48, 74, fx + 48 + (flip ? 36 : -0), 40);
  const plinthCall = call(5, flip ? 150 : 170, 245, flip ? 120 : 200, 284);
  return `<svg viewBox="0 0 320 300" role="img" aria-label="${esc(o.label || 'Specimen plate')}">
   <rect x="4" y="4" width="312" height="292" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/><rect x="10" y="10" width="300" height="280" fill="none" stroke="${INK}" stroke-width=".8"/>
   ${o.title ? `<text x="160" y="30" text-anchor="middle" font-family="IM Fell English SC,serif" font-size="14" fill="${INK}" letter-spacing="3">${esc(o.title)}</text>` : ''}
   <g filter="url(#rough)">
    ${flock(fx)}${swirl}
    <g transform="${tilt}">
     <path d="M54 228h212v6H54zM62 234h196v22H62z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M62 248h196v8H62z" fill="url(#h1)"/>${level}
     <g transform="${flip ? 'translate(320,0) scale(-1,1)' : ''}">${cr.svg}</g>
    </g>
    <path d="M30 262h260" stroke="${INK}" stroke-width="1"/><path d="M40 262h240v6H40z" fill="url(#hh)"/>
   </g>
   <g transform="${tilt}"><g transform="translate(${flip ? -4 : 4},3) ${flip ? 'translate(320,0) scale(-1,1)' : ''}" fill="${RED}" opacity=".2" class="tint">${cr.tint}</g></g>
   ${outs}${flockCall}${plinthCall}
  </svg>`;
}
const CREATURE_INFO = Object.fromEntries(
  Object.keys(C).map((k) => {
    const c = C[k]();
    return [k, { latin: c.latin, parts: c.parts.map((p) => p[2]) }];
  }),
);

/* ---------- emblems for the modifier signs ---------- */
const EM = {
  natural: `<path d="M30 50V16" stroke="${INK}" stroke-width="2" fill="none"/>${[20, 29, 38]
    .map(
      (y) =>
        `<path d="M30 ${y + 6}q-13 0-14-12q12 0 14 12z" fill="url(#h1)" stroke="${INK}" stroke-width="1.4"/><path d="M30 ${y + 6}q13 0 14-12q-12 0-14 12z" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>`,
    )
    .join(
      '',
    )}<path d="M30 20q-6-6 0-13q6 7 0 13z" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>`,
  artificial: `<path d="M25 12V26L14 46Q13 50 17 50H43Q47 50 46 46L35 26V12Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M20 38H40L44 46Q45 48 42 48H18Q15 48 16 46Z" fill="url(#hx)"/><path d="M22 12H38" stroke="${INK}" stroke-width="2.4"/><circle cx="29" cy="33" r="2" fill="${PAPER}" stroke="${INK}"/><circle cx="33" cy="28" r="1.4" fill="${PAPER}" stroke="${INK}"/>`,
  bold: `<path d="M30 12C38 22 44 28 41 39C39 46 35 49 30 49C24 49 19 45 19 38C19 30 25 28 25 21C29 25 29 29 32 30C34 24 32 18 30 12Z" fill="url(#hx)" stroke="${INK}" stroke-width="1.6"/><path d="M30 30c4 6 6 10 4 14c-2 3-6 3-8 0c-2-4 2-8 4-14z" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>`,
  mild: `<path d="M16 38a7 7 0 0 1 2-13a9 9 0 0 1 16-5a8 8 0 0 1 12 7a6 6 0 0 1-1 11z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M18 38h27" stroke="${INK}" stroke-width="1"/><path d="M20 34q10 2 22 0" stroke="${INK}" stroke-width=".6" fill="none"/><path d="M22 44v4M30 44v6M38 44v4" stroke="${INK}" stroke-width="1" stroke-dasharray="2 2"/>`,
  local: `<path d="M16 46V30L30 18L44 30V46Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M12 32L30 15L48 32" fill="none" stroke="${INK}" stroke-width="2"/><rect x="26" y="36" width="8" height="10" fill="url(#h2)" stroke="${INK}"/><rect x="36" y="22" width="5" height="8" fill="${PAPER}" stroke="${INK}"/><path d="M38 20c-2-4 4-5 2-9" stroke="${INK}" fill="none"/><path d="M8 47h44" stroke="${INK}" stroke-width="1.4"/>`,
  exotic: `<circle cx="40" cy="20" r="7" fill="url(#h1)" stroke="${INK}" stroke-width="1.2"/><path d="M26 48c0-10 2-20 4-28" stroke="${INK}" stroke-width="2.4" fill="none"/>${[
    [-14, 4],
    [-10, -6],
    [2, -10],
    [12, -4],
    [14, 6],
  ]
    .map(
      ([dx, dy]) =>
        `<path d="M30 20q${dx / 2} ${dy - 6} ${dx} ${dy}" stroke="${INK}" stroke-width="1.6" fill="none"/>`,
    )
    .join('')}<path d="M10 48q20-6 40 0" stroke="${INK}" stroke-width="1.4" fill="none"/>`,
  trad: `<path d="M20 12h20M20 48h20" stroke="${INK}" stroke-width="2.4"/><path d="M22 12c0 12 16 12 16 18s-16 6-16 18h16c0-12-16-12-16-18s16-6 16-18z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M25 44c2-4 8-4 10 0zM27 18h6l-3 6z" fill="url(#h2)"/>`,
  modern: `${[0, 60, 120].map((a) => `<ellipse cx="30" cy="30" rx="18" ry="7" transform="rotate(${a} 30 30)" fill="none" stroke="${INK}" stroke-width="1.4"/>`).join('')}<circle cx="30" cy="30" r="4" fill="${INK}"/><circle cx="48" cy="30" r="2" fill="${INK}"/><circle cx="21" cy="14.4" r="2" fill="${INK}"/>`,
  famous: `${Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    return `<line x1="${f1(30 + Math.cos(a) * 16)}" y1="${f1(30 + Math.sin(a) * 16)}" x2="${f1(30 + Math.cos(a) * 22)}" y2="${f1(30 + Math.sin(a) * 22)}" stroke="${INK}" stroke-width="1"/>`;
  }).join('')}<path d="${Array.from({ length: 10 }, (_, i) => {
    const a = ((i * 36 - 90) * Math.PI) / 180,
      r = i % 2 ? 6 : 14;
    return (i ? 'L' : 'M') + f1(30 + Math.cos(a) * r) + ' ' + f1(30 + Math.sin(a) * r);
  }).join('')}Z" fill="url(#hx)" stroke="${INK}" stroke-width="1.4"/>`,
  obscure: `<rect x="17" y="12" width="26" height="36" rx="3" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><circle cx="30" cy="26" r="5" fill="${INK}"/><path d="M27 29l-3 11h12l-3-11z" fill="${INK}"/><path d="M14 52q16-4 32 0" stroke="${INK}" stroke-width="1" fill="none" stroke-dasharray="2 2"/>`,
};
function emblem(k, size) {
  return `<svg viewBox="0 0 60 60" ${size ? `width="${size}" height="${size}"` : ''} aria-hidden="true"><circle cx="30" cy="30" r="28" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><circle cx="30" cy="30" r="25" fill="none" stroke="${INK}" stroke-width=".7"/><g filter="url(#rough)" transform="translate(6,6) scale(.8)">${EM[k]}</g></svg>`;
}

/* ---------- food engravings: keyword matched, with a generic cloche ---------- */
const FOOD = {
  vanilla: `<path d="M12 70C26 54 40 30 64 12" stroke="${INK}" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M12 70C26 54 40 30 64 12" stroke="${PAPER}" stroke-width="1" stroke-dasharray="2 4" fill="none"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="52" cy="50" rx="6" ry="14" transform="rotate(${a} 52 50) translate(0 -11)" fill="${PAPER}" stroke="${INK}" stroke-width="1.3"/>`).join('')}<circle cx="52" cy="50" r="4" fill="url(#hx)" stroke="${INK}"/>`,
  olive: `<path d="M8 66C30 50 50 36 72 14" stroke="${INK}" stroke-width="2" fill="none"/>${[
    [24, 54, -50],
    [40, 42, 30],
    [52, 30, -40],
    [64, 20, 40],
  ]
    .map(
      ([x, y, r]) =>
        `<ellipse cx="${x}" cy="${y}" rx="4" ry="12" transform="rotate(${r} ${x} ${y})" fill="url(#h1)" stroke="${INK}" stroke-width="1.2"/>`,
    )
    .join('')}${[
    [34, 62],
    [48, 56],
    [60, 44],
  ]
    .map(
      ([x, y]) =>
        `<ellipse cx="${x}" cy="${y}" rx="6" ry="8" fill="url(#hx)" stroke="${INK}" stroke-width="1.4"/><ellipse cx="${x - 2}" cy="${y - 3}" rx="1.6" ry="2.4" fill="${PAPER}"/>`,
    )
    .join('')}`,
  bottle: `<path d="M30 10h10v8c0 6 14 14 14 34c0 14-8 20-19 20s-19-6-19-20c0-20 14-28 14-34z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M22 44c-4 10-2 22 8 26" stroke="${INK}" stroke-width="5" opacity=".25" fill="none"/><path d="M42 40c6 8 8 20 2 28" fill="none" stroke="${INK}" stroke-width=".8"/><path d="M50 60h22l-3 12H53z" fill="url(#h1)" stroke="${INK}" stroke-width="1.6"/><ellipse cx="61" cy="60" rx="11" ry="2.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>`,
  honey: `<line x1="66" y1="8" x2="36" y2="44" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>${[0, 1, 2, 3].map((i) => `<ellipse cx="${32 - i * 3}" cy="${48 + i * 4}" rx="10" ry="4" transform="rotate(-50 ${32 - i * 3} ${48 + i * 4})" fill="${i % 2 ? 'url(#h2)' : PAPER}" stroke="${INK}" stroke-width="1.3"/>`).join('')}<path d="M20 64c0 6 2 10 0 14a3 3 0 0 0 6 0c-2-4 0-8-1-12" fill="url(#hx)" stroke="${INK}" stroke-width="1.2"/>`,
  wine: `<path d="M26 10h28c2 16-2 30-14 32c-12-2-16-16-14-32z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M27 24h26c-1 10-5 16-13 17c-8-1-12-7-13-17z" fill="url(#h2)"/><path d="M40 42v24M28 70q12-6 24 0" stroke="${INK}" stroke-width="2" fill="none"/><path d="M30 14q2 10 6 16" stroke="${PAPER}" stroke-width="2" fill="none"/>`,
  chocolate: `<g transform="rotate(-18 40 40)"><rect x="18" y="14" width="44" height="54" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>${[0, 1, 2].map((r) => [0, 1].map((c) => `<rect x="${22 + c * 20}" y="${18 + r * 16}" width="16" height="12" fill="url(#h1)" stroke="${INK}" stroke-width="1"/>`).join('')).join('')}<path d="M18 58l10-6 8 8 10-8 8 6 8-4v14H18z" fill="url(#hx)" stroke="${INK}"/></g>`,
  coffee: `<path d="M14 34h40v10c0 14-8 22-20 22s-20-8-20-22z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M54 38c10 0 10 14 0 14" stroke="${INK}" stroke-width="2" fill="none"/><ellipse cx="34" cy="34" rx="20" ry="4" fill="url(#h2)" stroke="${INK}" stroke-width="1.2"/><path d="M8 70h52" stroke="${INK}" stroke-width="1.6"/><path d="M28 26c-4-6 4-8 0-16M38 26c-4-6 4-8 0-16" stroke="${INK}" fill="none"/>${[
    [64, 22],
    [70, 32],
  ]
    .map(
      ([x, y]) =>
        `<ellipse cx="${x}" cy="${y}" rx="5" ry="7" fill="url(#hx)" stroke="${INK}"/><path d="M${x} ${y - 6}q-2 6 0 12" stroke="${PAPER}" fill="none"/>`,
    )
    .join('')}`,
  tea: `<path d="M18 40c0-14 10-20 22-20s22 6 22 20c0 14-10 22-22 22s-22-8-22-22z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M20 48c4 10 12 14 20 14s16-4 20-14z" fill="url(#h1)"/><path d="M62 36l14-8-4 14z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M18 34c-10 0-10 16 0 16" stroke="${INK}" stroke-width="2" fill="none"/><path d="M32 20q8-8 16 0" stroke="${INK}" stroke-width="1.6" fill="${PAPER}"/><circle cx="40" cy="12" r="3" fill="${INK}"/>`,
  cheese: `<path d="M10 54L56 20L70 54Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M10 54h60v12H10z" fill="url(#h1)" stroke="${INK}" stroke-width="1.8"/>${[
    [44, 42, 4],
    [56, 34, 3],
    [30, 48, 3],
    [58, 47, 2.5],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#h2)" stroke="${INK}"/>`)
    .join('')}<circle cx="24" cy="60" r="2.4" fill="${PAPER}" stroke="${INK}"/>`,
  bread: `<path d="M8 52c0-16 14-28 32-28s32 12 32 28c0 6-4 10-10 10H18c-6 0-10-4-10-10z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M10 54c0 6 4 8 8 8h44c4 0 8-2 8-8c-8 4-52 4-60 0z" fill="url(#h1)"/>${[26, 38, 50].map((x) => `<path d="M${x - 4} 34q4 8 10 10" stroke="${INK}" stroke-width="1.6" fill="none"/>`).join('')}`,
  chili: `<path d="M20 24c-4 20 6 40 34 46c4 0 4-4 0-6c-20-8-26-22-24-38z" fill="url(#hx)" stroke="${INK}" stroke-width="1.8"/><path d="M18 22c2-6 10-8 14-2c-4 4-10 4-14 2z" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/><path d="M24 18c0-6 4-10 10-10" stroke="${INK}" stroke-width="2" fill="none"/><path d="M26 32c0 14 8 24 20 30" stroke="${PAPER}" stroke-width="1.6" fill="none"/>`,
  apple: `<path d="M40 24c-10-8-28-4-28 16c0 18 14 30 28 26c14 4 28-8 28-26c0-20-18-24-28-16z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M14 46c4 14 16 22 26 20c-14-2-24-10-26-20z" fill="url(#h1)"/><path d="M40 24c0-8 2-12 6-16" stroke="${INK}" stroke-width="2.2" fill="none"/><path d="M44 16c6-6 16-4 18 0c-6 4-14 4-18 0z" fill="url(#h1)" stroke="${INK}"/><path d="M24 32q-2 6 0 10" stroke="${INK}" stroke-width=".8" fill="none"/>`,
  water: `<path d="M22 14h36l-4 54H26z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M24 32h32l-2.6 36H26.6z" fill="url(#hh)"/>${[
    [34, 46],
    [44, 56],
    [40, 38],
  ]
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="2" fill="${PAPER}" stroke="${INK}" stroke-width=".8"/>`,
    )
    .join(
      '',
    )}<path d="M28 18l-2 44" stroke="${PAPER}" stroke-width="2"/><ellipse cx="40" cy="14" rx="18" ry="3" fill="none" stroke="${INK}" stroke-width="1.2"/>`,
  salt: `<path d="M28 28h24l4 40H24z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M26 50h28l2 18H24z" fill="url(#dot)"/><path d="M28 28c0-12 24-12 24 0z" fill="url(#h1)" stroke="${INK}" stroke-width="1.6"/>${[
    [36, 20],
    [40, 17],
    [44, 20],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${PAPER}"/>`)
    .join('')}${[
    [60, 40],
    [64, 50],
    [58, 58],
  ]
    .map(
      ([x, y]) =>
        `<rect x="${x}" y="${y}" width="2.4" height="2.4" fill="${INK}" transform="rotate(30 ${x} ${y})"/>`,
    )
    .join('')}`,
  berry: `${[
    [30, 44, 12],
    [46, 38, 10],
    [42, 54, 11],
    [56, 52, 8],
  ]
    .map(
      ([x, y, r]) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#h1)" stroke="${INK}" stroke-width="1.6"/><circle cx="${x - r / 3}" cy="${y - r / 3}" r="${r / 4}" fill="${PAPER}"/>`,
    )
    .join(
      '',
    )}<path d="M44 28c0-8 6-14 14-16M46 28c-6-6-14-6-18-2" stroke="${INK}" stroke-width="1.6" fill="none"/>`,
  cloche: `<path d="M10 58h60" stroke="${INK}" stroke-width="2.4"/><path d="M14 56c0-18 12-30 26-30s26 12 26 30z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M18 54c0-14 8-24 18-26c-6 6-10 16-10 26z" fill="url(#h1)"/><circle cx="40" cy="22" r="4" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M8 62q32 8 64 0" stroke="${INK}" stroke-width="1" fill="none"/><text x="40" y="50" text-anchor="middle" font-family="IM Fell English,serif" font-size="14" fill="${INK}">?</text>`,
};
const FOOD_KEYS = [
  [/vanill/, 'vanilla'],
  [/olive|\boils?\b/, 'olive'],
  [/wine|champagne|prosecco|\bcavas?\b|\bports?\b|sherry/, 'wine'],
  [
    /\bsakes?\b|\bsojus?\b|\bgins?\b|vodka|\brums?\b|whisk|bourbon|spirit|tequila|mezcal|brandy|cognac|beer|\bales?\b|lager|cider|mirin|vinegar|balsamic|\bsoys?\b/,
    'bottle',
  ],
  [/honey|syrup|\bjams?\b|maple|treacle/, 'honey'],
  [/choc|cocoa|cacao/, 'chocolate'],
  [/coffee|espresso/, 'coffee'],
  [/\bteas?\b|matcha|\bchais?\b/, 'tea'],
  [/chees|brie|cheddar|parmesan|gouda|feta/, 'cheese'],
  [/bread|sourdough|cracker|biscuit|toast/, 'bread'],
  [/chil|hot sauce|pepper|sriracha|harissa|mustard|wasabi/, 'chili'],
  [/apple|pear|fruit|juice/, 'apple'],
  [/berr|strawb|raspb|grape/, 'berry'],
  [/water|soda|tonic|sparkling/, 'water'],
  [/\bsalt/, 'salt'],
];
function food(name, size) {
  const n = String(name || '').toLowerCase();
  const k = (FOOD_KEYS.find(([r]) => r.test(n)) || [0, 'cloche'])[1];
  return `<svg viewBox="0 0 80 80" ${size ? `width="${size}" height="${size}"` : ''} aria-hidden="true"><g filter="url(#rough)">${FOOD[k]}</g></svg>`;
}

/* ---------- phrenology head: v = [{name,value 0..1,label}] x4 ---------- */
function cranium(F) {
  const head =
    'M72 268C58 228 48 196 52 150C58 86 110 42 164 46C218 50 246 92 242 136L246 156C256 166 260 172 254 176L266 200C260 206 252 206 248 206L250 218C246 224 248 230 246 236C240 248 220 250 206 248C200 262 202 276 206 290H66Z';
  const cx = 150,
    cy = 158,
    RR = 230,
    pats = ['hx', 'h2', 'h1', 'h1'],
    sk = uid('sk'),
    up = uid('up');
  let reg = '',
    lab = '',
    lines = '';
  F.forEach((f, i) => {
    const a0 = ((180 + i * 45) * Math.PI) / 180,
      a1 = ((180 + (i + 1) * 45) * Math.PI) / 180;
    reg += `<path d="M${cx} ${cy}L${f1(cx + Math.cos(a0) * RR)} ${f1(cy + Math.sin(a0) * RR)}L${f1(cx + Math.cos(a1) * RR)} ${f1(cy + Math.sin(a1) * RR)}Z" fill="url(#${pats[i]})" opacity="${(0.15 + f.value * 0.85).toFixed(2)}"/>`;
    const am = (a0 + a1) / 2,
      rl = i % 3 ? 94 : 62,
      lx = cx + Math.cos(am) * rl,
      ly = cy + Math.sin(am) * rl;
    lab += `<rect x="${f1(lx - 34)}" y="${f1(ly - 15)}" width="68" height="30" fill="${PAPER}" stroke="${INK}" stroke-width=".8"/><text x="${f1(lx)}" y="${f1(ly - 2)}" text-anchor="middle" font-family="IM Fell English SC,serif" font-size="12" fill="${INK}">${esc(f.name)}</text><text x="${f1(lx)}" y="${f1(ly + 11)}" text-anchor="middle" font-family="Special Elite,monospace" font-size="10" fill="${RED}">${esc(f.label)}</text>`;
    lines += `<line x1="${cx}" y1="${cy}" x2="${f1(cx + Math.cos(a0) * RR)}" y2="${f1(cy + Math.sin(a0) * RR)}" stroke="${INK}" stroke-width="1" stroke-dasharray="4 3"/>`;
  });
  return `<svg viewBox="0 36 300 278" role="img" aria-label="Phrenology head with four shaded faculties"><clipPath id="${sk}"><path d="${head}"/></clipPath><clipPath id="${up}"><rect x="0" y="0" width="300" height="${cy}"/></clipPath>
   <g filter="url(#rough)"><path d="M40 290h220v16H40z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M40 298h220v8H40z" fill="url(#h1)"/>
    <path d="${head}" fill="${PAPER}" stroke="${INK}" stroke-width="2.6"/>
    <g clip-path="url(#${sk})"><g clip-path="url(#${up})">${reg}${lines}</g><path d="M60 280C52 230 58 200 70 180L64 290Z" fill="url(#h1)"/><path d="M206 248C200 262 202 276 206 290H190C186 270 190 256 196 246Z" fill="url(#h1)"/></g>
    <ellipse cx="150" cy="182" rx="11" ry="17" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><path d="M148 172c6 4 6 14 0 20" stroke="${INK}" stroke-width="1" fill="none"/>
    <path d="M222 158q10-6 18 0" stroke="${INK}" stroke-width="1.8" fill="none"/><path d="M226 166q6 3 11 0" stroke="${INK}" stroke-width="1.4" fill="none"/>${lab}</g></svg>`;
}

/* ---------- dial ----------
   Guests bunch up, so names never go on the dial itself. readings() takes pins [{name, value 0..1}],
   moves each to the nearest mark on the dial and gathers the names there, left to right. dial()
   draws one needle per reading, numbered from 1 for a key beside it.
   Neighbouring marks leave just enough room for the numbers: more marks need smaller ones. */
const MARKS = 20;
function readings(pins) {
  const at = [];
  for (const p of pins) (at[Math.round(p.value * MARKS)] ??= []).push(p.name);
  return at.flatMap((names, i) => [{ value: i / MARKS, names }]);
}
function dial(left, right, reads, title) {
  const cx = 160,
    cy = 170,
    Rr = 130,
    base = cy + 10; // the scale stands clear of the base, so a needle lying flat keeps its number
  const at = (value, r) => {
    const a = Math.PI * (1 - value);
    return [f1(cx + Math.cos(a) * r), f1(cy - Math.sin(a) * r)];
  };
  let t = '';
  for (let i = 0; i <= MARKS; i++) {
    const [x1, y1] = at(i / MARKS, Rr),
      [x2, y2] = at(i / MARKS, Rr - (i % 5 ? 8 : 16));
    t += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="${i % 5 ? 1 : 2}"/>`;
  }
  const ndl = reads
    .map(({ value }, k) => {
      const [x, y] = at(value, Rr - 30);
      return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${INK}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="7.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><text x="${x}" y="${y}" dy="3.6" text-anchor="middle" font-family="Georgia,serif" font-size="10" fill="${INK}">${k + 1}</text>`;
    })
    .join('');
  return `<svg viewBox="0 24 320 184" role="img" aria-label="${esc(title)}, from ${esc(left)} to ${esc(right)}"><g filter="url(#rough)">
   <path d="M${cx - Rr - 12} ${base}V${cy}A${Rr + 12} ${Rr + 12} 0 0 1 ${cx + Rr + 12} ${cy}V${base}Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>
   <path d="M${cx - Rr} ${cy}A${Rr} ${Rr} 0 0 1 ${cx + Rr} ${cy}L${cx + Rr - 20} ${cy}A${Rr - 20} ${Rr - 20} 0 0 0 ${cx - Rr + 20} ${cy}Z" fill="url(#h1)"/>${t}${ndl}
   <circle cx="${cx}" cy="${cy}" r="8" fill="${INK}"/><circle cx="${cx - 2}" cy="${cy - 2}" r="2" fill="${PAPER}"/>
   <rect x="${cx - Rr - 18}" y="${base}" width="${2 * Rr + 36}" height="10" fill="url(#hx)" stroke="${INK}" stroke-width="1.5"/>
   <text x="${cx - Rr - 18}" y="${base + 24}" font-family="IM Fell English SC,serif" font-size="14" fill="${INK}">${esc(left)}</text>
   <text x="${cx + Rr + 18}" y="${base + 24}" text-anchor="end" font-family="IM Fell English SC,serif" font-size="14" fill="${INK}">${esc(right)}</text>
   <text x="${cx}" y="${base + 24}" text-anchor="middle" font-family="IM Fell English SC,serif" font-size="13" fill="${INK}" letter-spacing="2">${esc(title)}</text></g></svg>`;
}

/* ---------- the founder ---------- */
function founder() {
  let bg = '';
  for (let y = 12; y < 192; y += 3.2)
    bg += `<line x1="0" y1="${f1(y)}" x2="160" y2="${f1(y)}" stroke="${INK}" stroke-width=".7"/>`;
  const o = uid('ov'),
    fc = uid('fc');
  return `<svg viewBox="0 0 160 200" role="img" aria-label="Engraved oval portrait of the stern founder, Prof. Pellworthy"><clipPath id="${o}"><ellipse cx="80" cy="100" rx="70" ry="90"/></clipPath><clipPath id="${fc}"><ellipse cx="80" cy="82" rx="30" ry="40"/></clipPath>
   <g filter="url(#rough)"><g clip-path="url(#${o})">${bg}
    <path d="M2 200C10 150 46 138 80 138C114 138 150 150 158 200Z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M2 200C10 150 46 138 80 138C114 138 150 150 158 200Z" fill="url(#hx)"/>
    <path d="M62 136L80 160L98 136L94 128H66Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><path d="M66 148l14 6-14 8zM94 148l-14 6 14 8z" fill="${INK}"/><circle cx="80" cy="155" r="3" fill="${INK}"/>
    <path d="M50 84c-6 0-8 12-2 16M110 84c6 0 8 12 2 16" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>
    <ellipse cx="80" cy="82" rx="30" ry="40" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/><g clip-path="url(#${fc})"><ellipse cx="60" cy="92" rx="18" ry="44" fill="url(#h1)"/></g>
    <path d="M52 60q2-14 10-10M108 60q-2-14-10-10" stroke="${INK}" stroke-width="1" fill="none"/>
    <path d="M50 76c-6 10-6 32 4 46c6 6 14 4 16 0c-8-10-10-26-8-40zM110 76c6 10 6 32-4 46c-6 6-14 4-16 0c8-10 10-26 8-40z" fill="url(#hx)" stroke="${INK}" stroke-width="1.6"/>
    <path d="M62 70l14 4M98 70l-14 4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M64 79q5-3 10 0M86 79q5-3 10 0" stroke="${INK}" stroke-width="1.8" fill="none"/><circle cx="91" cy="80" r="1.6" fill="${INK}"/><circle cx="69" cy="80" r="1.6" fill="${INK}"/>
    <circle cx="91" cy="80" r="8" fill="none" stroke="${INK}" stroke-width="1.8"/><path d="M98 84c6 10 4 26 10 40" stroke="${INK}" stroke-width="1" stroke-dasharray="1.5 2.5" fill="none"/>
    <path d="M80 80v16q-2 4-6 3" stroke="${INK}" stroke-width="1.4" fill="none"/>
    <path d="M80 104c-6-6-16-6-22 0c-6 4-12 2-14-4c4 2 8 0 10-4c6-6 18-6 26 2c8-8 20-8 26-2c2 4 6 6 10 4c-2 6-8 8-14 4c-6-6-16-6-22 0z" fill="${INK}"/>
    <path d="M70 116q10 4 20 0" stroke="${INK}" stroke-width="1.2" fill="none"/></g>
   <ellipse cx="80" cy="100" rx="70" ry="90" fill="none" stroke="${INK}" stroke-width="3"/><ellipse cx="80" cy="100" rx="75" ry="95" fill="none" stroke="${INK}" stroke-width="1"/></g></svg>`;
}
const SIGNATURE = `<svg class="sig" viewBox="0 0 220 60" aria-hidden="true"><path d="M8 42c10-26 18-34 20-22s-8 26-2 24 14-30 22-28-6 26 2 24c8-2 10-16 18-14 6 2-2 12 4 12 10 0 14-18 26-16 8 2-6 14 2 14 12 0 30-20 44-18 10 2 4 10 16 8 14-2 28-10 52-12" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M30 52h150" stroke="${INK}" stroke-width=".8"/></svg>`;

/* evidence tag tally marks */
function tally(k) {
  let s = '';
  for (let i = 0; i < k; i++) {
    const g = Math.floor(i / 5),
      j = i % 5;
    s +=
      j < 4
        ? `<line x1="${4 + g * 36 + j * 7}" y1="3" x2="${4 + g * 36 + j * 7}" y2="19" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`
        : `<line x1="${g * 36}" y1="16" x2="${g * 36 + 30}" y2="6" stroke="${INK}" stroke-width="2"/>`;
  }
  return `<svg viewBox="0 0 ${Math.max(12, Math.ceil(k / 5) * 36)} 22" aria-hidden="true">${s}</svg>`;
}

export {
  esc,
  DEFS,
  crest,
  seal,
  stamp,
  oval,
  bar,
  plate,
  CREATURE_INFO,
  emblem,
  food,
  cranium,
  dial,
  readings,
  founder,
  SIGNATURE,
  tally,
};
