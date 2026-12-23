import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import { createRequire } from 'node:module';
const { GAME_ID, profileFrom, createStore } = createRequire(import.meta.url)('./js/store.js');
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
test('the hub manifest is valid, and matches the game', () => {
  const m = JSON.parse(read('hub.config.json'));
  assert.equal(m.schemaVersion, 1); assert.equal(m.id, GAME_ID); assert.equal(m.profileSaves, 1); assert.equal(m.hubs.benny, false); assert.equal(typeof m.hubs.switch, 'boolean');
  assert.ok(m.title.length <= 80 && m.description.length <= 200); assert.ok(JSON.parse(read('package.json')).version.startsWith(m.version)); assert.ok(existsSync(new URL(m.image, import.meta.url)));
});
test('each hub player has their own season, and a bad launch saves nothing', () => {
  const data = new Map(), storage = { getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const win = p => ({ location: { origin: 'https://x' }, parent: { location: { origin: 'https://x', pathname: p } } }), open = (id, p = '/switch/') => createStore(profileFrom(id === null ? '' : `?hubProfile=${id}`, win(p)), storage);
  const a = open('a'.repeat(32)), b = open('b'.repeat(32)), alone = open(null);
  a.write('run', { at: 'race' }); alone.write('run', { at: 'intro' });
  assert.equal(b.read('run'), null); assert.deepEqual(a.read('run'), { at: 'race' }); assert.deepEqual(alone.read('run'), { at: 'intro' });
  assert.ok(data.has(`switch-hub-save-v1:${'a'.repeat(32)}:scree:run`));
  for (const bad of [open('nonsense'), open('a'.repeat(32), '/elsewhere/')]) { assert.equal(bad.write('run', {}), false); assert.equal(bad.read('run'), null); }
});
