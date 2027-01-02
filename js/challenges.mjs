// Fixed single races, independent of campaign state, upgrades and achievements.
import { newRace } from '../rules.mjs';
import { RACES } from '../season.mjs';
export const CHALLENGES = [
  { id: 'town', track: 0, seed: 2401, parts: [], tune: { headStart: 0 }, name: 'Town Loop', note: 'Easy start · no chickens', short: 'No chickens' },
  { id: 'market', track: 1, seed: 7202, parts: [], tune: { headStart: 1 }, name: 'Chicken Market', note: 'Two chickens · hills', short: '2 chickens · hills' },
  { id: 'valley', track: 3, seed: 9313, parts: ['muffler'], tune: { headStart: 3 }, name: 'Manticore Valley', note: 'Hungry beast · muffler fitted', short: 'Muffler · hungry beast' },
  { id: 'slime', track: 2, seed: 4611, parts: ['wheels'], tune: { headStart: 3 }, name: 'Slime Works', note: 'Fat wheels · ignore slime', short: 'Slime-proof wheels' },
  { id: 'mine', track: 4, seed: 5524, parts: ['coop'], tune: { headStart: 4 }, name: 'The Old Mine', note: 'Echo tunnels · three chickens', short: '3 chickens · tunnels' },
  { id: 'road', track: 5, seed: 6735, parts: ['armour'], tune: { headStart: 4 }, name: 'The Obsidian Road', note: 'Face the King · bone armour', short: 'Bone armour · King' }
];
export const challengeFor = id => CHALLENGES.find(c => c.id === id);
export function startChallenge(id) {
  const c = challengeFor(id);
  if (!c) throw Error('Unknown race challenge');
  const r = RACES[c.track];
  return { v: 1, id, race: newRace(c.seed, { kinds: r.kinds, tune: { ...r.tune, ...c.tune }, parts: [...c.parts], field: r.field }) };
}
export function validChallenge(s) {
  const c = s && challengeFor(s.id), r = s?.race;
  return !!(s?.v === 1 && c && r?.seed === c.seed && Array.isArray(r.cars) && r.cars.length === 6 &&
    r.cars[0]?.id === 'you' && Number.isInteger(r.leg) && r.leg >= 0 && r.leg <= r.t?.maxLegs &&
    Array.isArray(r.road) && (!r.over || Array.isArray(r.order) && r.order.includes('you')));
}
export function resultFor(race) {
  if (!race.over) throw Error('Race still running');
  return { place: race.order.indexOf('you') + 1, caught: race.cars[0].caught, turns: race.leg };
}
// Medals are a projection of the existing best result, not a second record.
// Their order agrees with isBetter: place first, fewer grabs second, then turns.
// This also awards medals for valid pre-medal saves without rewriting them.
export const validResult = r => !!(r && Number.isInteger(r.place) && r.place >= 1 && r.place <= 6 &&
  Number.isInteger(r.caught) && r.caught >= 0 && Number.isInteger(r.turns) && r.turns > 0 && r.caught <= r.turns);
export function medalFor(r) {
  if (!validResult(r)) return null;
  if (r.place === 1) return r.caught === 0 ? 'Gold' : 'Silver';
  return r.place <= 3 ? 'Bronze' : null;
}
export function nextMedal(r) {
  const medal = medalFor(r);
  return medal === 'Gold' ? null : medal === 'Silver' ? 'Gold' : medal === 'Bronze' ? 'Silver' : 'Bronze';
}
export function medalProgress(records) {
  const medals = CHALLENGES.map(c => medalFor(records?.[c.id]));
  return { earned: medals.filter(Boolean).length, gold: medals.filter(m => m === 'Gold').length, total: CHALLENGES.length };
}
export function isBetter(candidate, previous) {
  if (!validResult(candidate)) return false;
  if (!validResult(previous)) return true;
  return candidate.place < previous.place ||
    candidate.place === previous.place && (candidate.caught < previous.caught ||
      candidate.caught === previous.caught && candidate.turns < previous.turns);
}
