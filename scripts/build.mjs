// Copies the static site into dist/, the directory that gets deployed.
// There is no bundling or transpiling: the browser runs the files in site/ as they are.
import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = `${root}site`;
const out = `${root}dist`;

await rm(out, { recursive: true, force: true });
await cp(src, out, { recursive: true, filter: (path) => !/(^|\/)\.[^/]+$/.test(path) });
console.log(`Built site into ${out}`);
