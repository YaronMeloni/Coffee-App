// Runs after `expo export -p web`. Writes dist/sw.js: the offline service worker
// from scripts/service-worker.js, with this build's file list and a version
// derived from the files' contents (so every deploy gets a fresh cache).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const SKIP = new Set(['sw.js', 'metadata.json']);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const files = walk(dist)
  .map((full) => relative(dist, full).split(sep).join('/'))
  .filter((path) => !SKIP.has(path))
  .sort();

const template = readFileSync(join(root, 'scripts', 'service-worker.js'), 'utf8');

const hash = createHash('sha256');
hash.update(template);
for (const path of files) {
  hash.update(path);
  hash.update(readFileSync(join(dist, path)));
}
const version = hash.digest('hex').slice(0, 12);

// Raw paths on purpose: the service worker resolves them with the same URL
// parser the browser uses for its own requests, so names like `[id]-<hash>.js`
// or `icon@2x.png` produce identical cache keys. (encodeURI would turn `[` into
// `%5B` and the offline lookup for route chunks would miss.)
const urls = files.map((path) => '/' + path);

const output = template
  .replace("'__VERSION__'", JSON.stringify(version))
  .replace('__PRECACHE__', JSON.stringify(urls, null, 2));

writeFileSync(join(dist, 'sw.js'), output);

const bytes = files.reduce((sum, path) => sum + statSync(join(dist, path)).size, 0);
console.log(`Service worker: version ${version}, ${files.length} files (${(bytes / 1024 / 1024).toFixed(2)} MB) precached`);
