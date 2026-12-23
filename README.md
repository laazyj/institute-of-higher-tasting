# Institute of Higher Tasting

**WhoAmIReally?** is a party game for a blind tasting, presented by _The Institute for Palate
Psychometrics_, a pompous 1960s research institute with an engraving habit.

Each round is one food with three or four blind samples. Every guest picks a favourite. The
host secretly tags each sample (Pricey or Cheap, Natural or Artificial, Bold or Mild, and so
on) and records the picks. At the end the Institute unmasks the samples and issues every guest
an illustrated dossier: a four-letter palate type, a specimen plate, a character sheet, a
rising sign, a soulmate and a nemesis, then awards for the room and a keepsake card each.

The scoring is deterministic and runs entirely in the browser. There is no backend, no
account and no tracking.

## Running a party

1. **Setup.** Name the evening, register the guests, add a round per food and tag each
   sample in secret. Choose how the reveal works: one final ceremony, or bulletins after each
   round. Everything saves in this browser as you type, so you can prepare days ahead.
2. **Picks.** During the tasting, tap each guest's favourite for each round.
3. **Reveal.** Put the programme on a big screen and tap Continue through the ceremony
   (arrow keys and the space bar work too).

**Backups.** The party lives in one browser. Use _Save a backup file_ on the setup screen to
keep a copy or move it to another device, and _Load a backup file_ to bring it back.
_Load the rehearsal party_ fills in six made-up guests and four rounds to try it out.

**Music.** A 1960s library-music theme loops quietly, as if from a cheap record player, and a
fanfare greets each dossier. Browsers only allow sound after a tap or a key press, so it starts
on the first one. The button in the top right corner turns it off, and this browser remembers.

## Development

You need Node.js 22 or later (CI uses the version in `.nvmrc`).

```sh
npm ci            # install the pinned dev tools
npm start         # serve site/ at http://127.0.0.1:8080 with the production CSP
npm test          # unit tests (node:test, no extra dependencies)
npm run lint      # eslint
npm run format    # prettier
npm run check     # everything CI runs, then a build
```

There is no framework and no bundler: the browser loads the ES modules in `site/js/` as
they are.

```text
site/             the website source, served as is
  index.html      the single page
  css/style.css   all styles (the CSP forbids inline styles, so there are none)
  js/app.js       screens, the reveal ceremony and event handling
  js/engine.js    scoring, types, awards and bulletin remarks (pure, no DOM)
  js/score.js     the theme music and the reveal fanfare, as notes
  js/synth.js     the instruments and the cheap-record-player effect
  js/music.js     starting, looping and muting the music
  js/art.js       the engraving library: every illustration is an SVG string
  js/storage.js   saving to the browser and to backup files, with validation
  fonts/          self-hosted fonts and their licences
scripts/          build script, dev server and the Content-Security-Policy
test/             unit tests and static CSP checks
infra/            CloudFront hosting (its own package; see infra/README.md)
```

## Building and deploying

```sh
npm ci && npm run build
```

writes the deployable site to **`dist/`**. The build is a straight copy of `site/`; nothing
is generated. Deploy `dist/` with these response headers, which the site is written for:

- `Content-Security-Policy` exactly as in [`scripts/csp.mjs`](scripts/csp.mjs)
- `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`

File names are not content-hashed, so after a deploy either invalidate the CDN cache or
serve `index.html`, `css/` and `js/` with a short cache lifetime.

## Licence

Code is under the [MIT licence](LICENSE). The fonts are bundled under their own licences:
IM Fell English and IM Fell English SC by Igino Marini under the SIL Open Font License 1.1,
and Special Elite by Astigmatic under the Apache License 2.0 (see `site/fonts/`).
