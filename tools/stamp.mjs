// Cache busting without a build step: writes an import map into index.html / showcase.html that
// points every module in src/ at `?v=<hash of src>`, so a CDN or browser cache can never mix old
// and new modules. Run after changing anything in src/:  node tools/stamp.mjs   (--check = verify only)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = ['index.html', 'showcase.html', 'adventure.html'];

function modules(dir = 'src') {
  return readdirSync(join(root, dir))
    .sort()
    .flatMap((n) => {
      const p = `${dir}/${n}`;
      return statSync(join(root, p)).isDirectory() ? modules(p) : n.endsWith('.js') ? [p] : [];
    });
}

const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');

export function stamp(write = true) {
  const files = modules();
  const hash = createHash('sha1');
  for (const f of files) hash.update(f).update(read(f));
  // Audio is fetched with the same stamp (see src/audio.js), so replaced files must bump it too
  for (const n of readdirSync(join(root, 'assets/audio'), { recursive: true }).map(String).sort()) {
    const st = statSync(join(root, 'assets/audio', n));
    if (st.isFile() && n.endsWith('.mp3')) hash.update(n.split(sep).join('/')).update(String(st.size));
  }
  const v = hash.digest('hex').slice(0, 8);
  const map = JSON.stringify({ imports: Object.fromEntries(files.map((f) => [`./${f}`, `./${f}?v=${v}`])) });
  const stale = [];
  for (const page of PAGES) {
    const raw = readFileSync(join(root, page), 'utf8');
    const out = raw
      .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${map}</script>`)
      .replace(/(<script type="module" src="src\/[\w/]+\.js)(\?v=\w+)?"/, `$1?v=${v}"`);
    if (!out.includes(map)) throw new Error(`${page}: no <script type="importmap"> placeholder`);
    if (out !== raw) {
      stale.push(page);
      if (write) writeFileSync(join(root, page), out);
    }
  }
  return { v, stale };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  const { v, stale } = stamp(!check);
  if (check && stale.length) {
    console.error(`stale version stamp in ${stale.join(', ')} — run: node tools/stamp.mjs`);
    process.exit(1);
  }
  console.log(`v=${v}${stale.length ? ` (updated ${stale.join(', ')})` : ' (up to date)'}`);
}
