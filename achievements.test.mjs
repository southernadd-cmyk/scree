import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import * as S from './season.mjs';
const { fromSeason, fromRace, fromBest } = createRequire(import.meta.url)('./js/achievements.js');
const { achievements } = JSON.parse(readFileSync(new URL('hub.config.json', import.meta.url), 'utf8'));
const ids = list => list.map(m => m.achievementId || m.eventId), season = change => ({ ...S.newSeason(1, 'gentle'), ...change });
// A race already run, with you in the given place, grabbed or not.
const ran = (s, place, caught = 0) => { const race = S.startRace(s), others = race.cars.map(c => c.id).filter(c => c !== 'you'); others.splice(place, 0, 'you'); return { ...race, over: true, order: others, cars: race.cars.map(c => c.id === 'you' ? { ...c, caught } : c) }; };
test('races and the season earn achievements', () => {
  assert.deepEqual(ids(fromSeason(season())), []);
  assert.deepEqual(ids(fromRace(ran(season(), 0))), ['quiet-win']); assert.deepEqual(fromRace(ran(season(), 0, 1)), []); assert.deepEqual(fromRace(ran(season(), 1)), []);
  assert.deepEqual(ids(fromSeason(S.finishRace(season(), ran(season(), 0)).season)), ['first-win']);
  assert.deepEqual(fromSeason(S.finishRace(season(), ran(season(), 1)).season), []);
  const last = season({ race: 5, places: [2, 2, 2, 2, 2], money: 40 });
  assert.deepEqual(ids(fromSeason(S.finishRace(last, ran(last, 0)).season)), ['first-win', 'beat-the-king', 'debt-paid']);
  assert.deepEqual(ids(fromSeason(S.buy(season({ money: 14 }), 'medicine'))), ['midge-is-well']);
  assert.deepEqual(ids(fromSeason(S.buy(season({ money: 40 }), 'debtAll'))), ['debt-paid']);
});
test('every message is one the hub knows, and the last asks for every ending there is', () => {
  const all = Object.fromEntries(Object.keys(S.ENDINGS).map(e => [e, true])), known = [...achievements.map(a => a.id), 'ending-found'];
  assert.equal(new Set(fromBest(all).map(m => m.occurrenceId)).size, achievements.at(-1).progress.target);
  for (const id of ids([...fromBest(all), ...fromRace(ran(season(), 0)), ...fromSeason(season({ places: [1, 1, 1, 1, 1, 1], midge: 'well', debt: 0 }))])) assert.ok(known.includes(id), id);
});
