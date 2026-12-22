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

There is no framework and no bundler: the browser loads the files in `site/` as they are.

```text
site/             the website source, served as is
scripts/          build script, dev server and the Content-Security-Policy
test/             unit tests and static CSP checks
infra/            CloudFront hosting (its own package)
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

Code is under the [MIT licence](LICENSE).
