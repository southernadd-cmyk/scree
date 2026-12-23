import test from 'node:test';
import assert from 'node:assert/strict';
import { step, CHOICES, canChoose, rng, ROADS } from './rules.mjs';
import * as S from './season.mjs';

function play(seed, pickJob, r = rng(seed)) {
  let s = S.newSeason(seed, seed % 2 ? 'gentle' : 'wild');
  while (!s.done) {
    if (S.JOBS[s.race]) s = S.takeJob(s, pickJob(r));
    if (S.midgeAsks(s)) s = S.midgeRides(s, r() < 0.5);
    let q = S.startRace(s);
    while (!q.over) { const l = CHOICES.filter(c => canChoose(q, c)); q = step(q, l[Math.floor(r() * l.length)]).state; }
    s = S.finishRace(s, q).season;
    for (let i = 0; i < 9 && !s.done; i++) { const o = S.shop(s).filter(x => x.afford); if (!o.length || r() < 0.2) break; s = S.buy(s, o[Math.floor(r() * o.length)].id); }
    assert.ok(s.money >= 0 && s.debt >= 0);
    assert.ok(!s.friends.some(f => s.grudges.includes(f)), 'nobody is a friend and an enemy');
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'the season can be saved');
  }
  return s;
}
test('1,000 random seasons finish, save cleanly and always have an ending', () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) { const s = play(i, r => r() < 0.5); for (const c of S.lastChoices(s)) { const e = S.ending(s, c); assert.ok(S.ENDINGS[e]); seen.add(e); } }
  console.log('endings reached by random play:', [...seen].sort().join(', '));
});
test('every ending can be reached', () => {
  const done = o => ({ ...S.newSeason(1), done: true, places: [1, 1, 1, 1, 1, 1], ...o }), all = new Set();
  for (const midge of ['ill', 'hurt', 'well']) for (const debt of [0, 5]) for (const friends of [[], ['ghoul', 'imp']]) for (const c of ['drive', 'chair', 'home']) all.add(S.ending(done({ midge, debt, friends }), c));
  assert.deepEqual([...all].sort(), Object.keys(S.ENDINGS).sort());
});
test('refusing a job makes a friend; doing it makes an enemy', () => {
  const s = { ...S.newSeason(1), race: 2 };
  assert.deepEqual(S.takeJob(s, false).friends, ['ghoul']);
  const q = { ...S.startRace(s), over: true, order: ['you', 'ghoul', 'lich', 'kob1', 'kob2', 'imp'] };
  q.cars.find(c => c.id === 'ghoul').caught = 1;
  const y = S.finishRace(S.takeJob(s, true), q);
  assert.equal(y.notes.job, true); assert.deepEqual(y.season.grudges, ['ghoul']); assert.equal(y.season.money, 12 + 10);
});
test('failing a job costs a fine', () => {
  const s = { ...S.newSeason(1), race: 1 };
  const q = { ...S.startRace(s), over: true, order: ['you', 'ghoul', 'lich', 'kob1', 'kob2', 'imp'] };
  assert.equal(S.finishRace(S.takeJob(s, true), q).season.debt, S.DEBT + S.FINE);
});
test('no road piece appears before the race that explains it', () => {
  const known = new Set(['open', 'scree', 'hill']), words = { slime: /Slime/, wind: /wind/, tunnel: /tunnel/ };
  for (const r of S.RACES) for (const k of r.kinds) { assert.ok(ROADS[k]); if (!known.has(k)) { assert.match(r.teach, words[k]); known.add(k); } }
});
