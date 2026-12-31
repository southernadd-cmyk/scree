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

test('season table uses committed full-field results and never changes season finances', () => {
  let s = S.newSeason(42);
  const complete = order => {
    const race = {...S.startRace(s), over:true, order};
    const saved = S.finishRace(s,race);
    s = saved.season;
  };
  complete(['you','ghoul','lich','kob1','kob2','imp']);
  complete(['ghoul','you','lich','kob1','kob2','imp']);
  const before = structuredClone(s);
  const r = S.seasonStandings(s);
  assert.equal(r.recorded,2);
  assert.equal(r.missing,0);
  assert.equal(r.purse,20);
  assert.equal(r.wins,1);
  assert.equal(r.podiums,2);
  assert.equal(r.best,1);
  assert.equal(r.standings.reduce((n,row)=>n+row.points,0),42);
  assert.equal(r.standings.find(row=>row.id==='you').rank,1);
  assert.equal(r.standings.find(row=>row.id==='ghoul').rank,1);
  assert.equal(r.standings.find(row=>row.id==='lich').rank,3);
  assert.deepEqual(s,before);
  // The final field replaces the Marquis with the King. No points for absence.
  s = {...s,race:5,places:[1,2,3,4,5]};
  complete(['king','you','ghoul','kob1','kob2','imp']);
  const final=S.seasonStandings(s);
  assert.equal(final.recorded,3);
  assert.equal(final.missing,3);
  assert.equal(final.purse,45);
  assert.equal(final.standings.find(row=>row.id==='king').starts,1);
  assert.equal(final.standings.find(row=>row.id==='lich').starts,2);
  assert.equal(final.standings.reduce((n,row)=>n+row.points,0),63);
  assert.equal(S.wonFinal(s),false);
});
test('legacy places are preserved; full standings begin only with newly recorded races', () => {
  const s={...S.newSeason(12),race:2,places:[2,3],money:11,debt:35};
  delete s.raceResults;
  const before=structuredClone(s);
  const old=S.seasonStandings(s);
  assert.equal(old.purse,14);
  assert.equal(old.missing,2);
  assert.deepEqual(old.standings,[]);
  assert.deepEqual(s,before);
  const q={...S.startRace(s),over:true,order:['you','ghoul','lich','kob1','kob2','imp']};
  const next=S.finishRace(s,q).season;
  const r=S.seasonStandings(next);
  assert.equal(r.purse,26);
  assert.equal(r.recorded,1);
  assert.equal(r.missing,2);
  assert.equal(r.standings.find(row=>row.id==='you').points,6);
  assert.equal(next.money,23);
  assert.deepEqual(next.places,[2,3,1]);
  const corrupted={...next,raceResults:[{race:0,order:['you','you']},...next.raceResults]};
  assert.deepEqual(S.seasonStandings(corrupted),r);
});
