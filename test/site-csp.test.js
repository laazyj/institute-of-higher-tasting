// Static checks that the site can run under the production Content-Security-Policy
// and loads nothing from third-party origins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSP } from '../scripts/csp.mjs';

const root = fileURLToPath(new URL('../site/', import.meta.url));

const files = async (exts) =>
  (await readdir(root, { recursive: true }))
    .filter((p) => exts.includes(extname(p)))
    .map((p) => join(root, p));

const sources = await Promise.all(
  (await files(['.html', '.js', '.css', '.svg'])).map(async (p) => ({
    name: relative(root, p),
    ext: extname(p),
    text: await readFile(p, 'utf8'),
  })),
);
const markup = sources.filter((s) => s.ext !== '.css');

test('the site has an index.html', () => {
  assert.ok(sources.some((s) => s.name === 'index.html'));
});

test('no style attributes in markup or in markup built by scripts', () => {
  for (const s of markup) assert.doesNotMatch(s.text, /\sstyle\s*=/i, s.name);
});

test('no inline event handler attributes', () => {
  for (const s of markup) assert.doesNotMatch(s.text, /<[^>]*\son[a-z]+\s*=/i, s.name);
});

test('every script tag loads a file; none is inline', () => {
  for (const s of sources.filter((s) => s.ext === '.html')) {
    for (const tag of s.text.match(/<script\b[^>]*>/gi) ?? [])
      assert.match(tag, /\ssrc="[^":]+"/, s.name);
    assert.doesNotMatch(s.text, /<script\b[^>]*>[^<]+<\/script>/i, s.name);
    assert.doesNotMatch(s.text, /<style\b/i, s.name);
  }
});

test('nothing is loaded from another origin', () => {
  for (const s of sources) {
    assert.doesNotMatch(s.text, /(src|href)\s*=\s*["']?(https?:)?\/\//i, s.name);
    assert.doesNotMatch(s.text, /url\(\s*["']?(https?:)?\/\//i, s.name);
    assert.doesNotMatch(s.text, /@import/i, s.name);
  }
});

test('the meta CSP in index.html matches the production policy', () => {
  const html = sources.find((s) => s.name === 'index.html').text;
  const meta = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1];
  // frame-ancestors only works as a header, so the meta tag leaves it out.
  const expected = CSP.split('; ')
    .filter((d) => !d.startsWith('frame-ancestors'))
    .join('; ');
  assert.equal(meta, expected);
});
