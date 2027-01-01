// Build only the published site; the source HTML/modules remain usable as-is.
// Keep chunks in js/ so existing import.meta.url asset paths stay correct.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = resolve(root, 'site');
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
for (const file of [
  'index.html', 'favicon.svg', 'favicon-48.png', 'apple-touch-icon.png', 'icon-512.png',
  'site.webmanifest', 'share.png', 'cover.webp', 'hub.config.json', 'style.css',
  'rules.mjs', 'season.mjs', 'js', 'assets', 'vendor', 'CREDITS.md', 'LICENSE', 'README.md', 'offline-worker.js',
]) cpSync(resolve(root, file), resolve(site, file), { recursive: true });
rmSync(resolve(site, 'assets/source'), { recursive: true, force: true });

const { metafile } = await build({
  absWorkingDir: root,
  entryPoints: ['js/game.mjs'],
  outdir: resolve(site, 'js'),
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'inline',
  entryNames: 'boot-[hash]',
  chunkNames: 'boot-[name]-[hash]',
  outExtension: { '.js': '.mjs' },
  metafile: true,
});
const toSite = file => {
  const path = relative(site, resolve(root, file)).split(sep).join('/');
  assert.ok(path.startsWith('js/') && !path.includes('..'), 'unexpected bundle output: ' + path);
  return path;
};
function entryFor(source) {
  const result = Object.entries(metafile.outputs).find(([, data]) => data.entryPoint === source);
  assert.ok(result, 'missing bundle entry: ' + source);
  return toSite(result[0]);
}
const main = entryFor('js/game.mjs'), renderer = entryFor('js/art3d.mjs');
const helperNames = ['scan-core.js', 'speech.js', 'store.js', 'hub.js', 'achievements.js'];
// The original UMD scripts expose ordered browser globals and are also used
// by Node tests. Preserve their order and exact source; separate statements.
const helpers = helperNames.map(name => readFileSync(resolve(root, 'js', name), 'utf8')).join('\n;\n');
const helperHash = createHash('sha256').update(helpers).digest('hex').slice(0, 16);
const helper = 'js/boot-helpers-' + helperHash + '.js';
writeFileSync(resolve(site, helper), helpers);

let html = readFileSync(resolve(site, 'index.html'), 'utf8');
function replaceOnce(old, next) {
  assert.equal(html.split(old).length, 2, 'expected exactly one HTML reference: ' + old);
  html = html.replace(old, next);
}
for (const [i, name] of helperNames.entries()) replaceOnce(
  '<script src="js/' + name + '"></script>',
  i === 0 ? '<script src="' + helper + '"></script>' : '',
);
replaceOnce('<script type="module" src="js/game.mjs"></script>', '<script type="module" src="' + main + '"></script>');
writeFileSync(resolve(site, 'index.html'), html);
// A small build manifest identifies the split renderer chunk for regression
// checks, and every emitted JS asset remains inside the game directory.
writeFileSync(resolve(site, 'startup-assets.json'), JSON.stringify({
  main, renderer, helper, chunks: Object.keys(metafile.outputs).map(toSite),
}, null, 2) + '\n');
console.log('Packaged startup:', main, renderer, helper);

// The runtime is the final stamped HTML, explicitly emitted browser entry,
// shared chunks and helper. The original source modules and vendor JS are
// still published for development but not needed by this bundled release.
// Social cards are crawler metadata rather than in-game dependencies.
execFileSync(process.execPath, [
  resolve(root, 'tools/generate-offline-manifest.cjs'), site, 'scree',
  'index.html','style.css','site.webmanifest','favicon.svg','favicon-48.png','apple-touch-icon.png','icon-512.png',
  'hub.config.json','cover.webp','startup-assets.json','assets','CREDITS.md','LICENSE','vendor/three/LICENSE',
  helper,...Object.keys(metafile.outputs).map(toSite),
], { stdio: 'inherit' });
