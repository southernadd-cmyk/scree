import test from 'node:test';
import assert from 'node:assert/strict';
import { newRace, step, TUNE, CHOICES, canChoose, loudest, trickTarget, rng, effect, rivalPlan, FIELD, distanceRemaining } from './rules.mjs';

const set = (s, id, o) => ({ ...s, cars: s.cars.map(c => c.id === id ? { ...c, ...o } : c) });

test('same seed and choices give the same race', () => {
  const run = () => { let s = newRace(7); while (!s.over) s = step(s, 'drive').state; return s; };
  assert.deepEqual(run(), run());
});
test('step does not change the state it was given', () => {
  const s = newRace(3), copy = structuredClone(s); step(s, 'floor'); assert.deepEqual(s, copy);
});
test('the manticore takes the loudest car and knocks it back', () => {
  let s = set(newRace(1), 'you', { noise: 9, pos: 10 });
  const o = step({ ...s, hunger: TUNE.hungerMax - 1 }, 'drive');
  const y = o.state.cars[0];
  assert.equal(o.caught, 'you'); assert.equal(o.reached.you, 12);
  assert.equal(o.heard.you, Math.max(...Object.values(o.heard)));
  assert.equal(y.pos, 12 - TUNE.knockBack); assert.equal(y.noise, 0); assert.equal(y.damage, 1); assert.equal(o.state.hunger, 0);
});
test('a pounce lands before the finish is judged', () => {
  const s = set(newRace(1), 'you', { noise: 9, pos: TUNE.finish - 1 });
  const o = step({ ...s, hunger: TUNE.hungerMax - 1 }, 'drive');
  assert.equal(o.caught, 'you'); assert.notEqual(o.state.order?.[0], 'you');
});
test('chickens move noise, run out, and twins never hit each other', () => {
  let s = set(newRace(1), 'you', { noise: 5, chickens: 1 });
  const o = step(s, 'trick');
  assert.equal(o.state.cars[0].noise, 3); assert.equal(o.state.cars[0].chickens, 0);
  assert.equal(canChoose(o.state, 'trick'), false); assert.throws(() => step(o.state, 'trick'));
  s = set(set(newRace(1), 'kob1', { pos: 9 }), 'kob2', { pos: 8 });
  assert.notEqual(trickTarget(s, 'kob2'), 'kob1');
});
test('2,000 random races all finish with sane numbers', () => {
  for (let i = 0; i < 2000; i++) {
    let s = newRace(i); const r = rng(i * 7 + 1);
    while (!s.over) {
      const l = CHOICES.filter(c => canChoose(s, c)); s = step(s, l[Math.floor(r() * l.length)]).state;
      for (const c of s.cars) assert.ok(c.noise >= 0 && c.pos >= 0 && c.chickens >= 0 && c.damage <= 2, JSON.stringify(c));
      assert.ok(s.hunger < TUNE.hungerMax);
    }
    assert.equal(new Set(s.order).size, 6); assert.ok(s.leg <= TUNE.maxLegs);
  }
});
test('friends spare you, grudges hunt you, and both are visible in their plans', () => {
  const o = { field: ['ghoul', 'king', 'kob1', 'kob2', 'imp'] };
  let s = newRace(1, { ...o, friends: ['ghoul'], grudges: ['kob1'] });
  assert.equal(trickTarget(s, 'ghoul'), 'king'); assert.equal(trickTarget(s, 'kob1'), 'you'); assert.equal(trickTarget(s, 'king'), 'you');
  s = set(set(s, 'you', { noise: 4 }), 'king', { noise: 3 });
  assert.equal(rivalPlan(s, 'kob1'), 'trick'); assert.equal(rivalPlan(s, 'ghoul'), 'trick');
  for (let i = 0; i < 300; i++) { const q = newRace(i, { friends: FIELD }); for (const id of FIELD) assert.notEqual(trickTarget(q, id), 'you'); }
});
test('each car part does its job, for you only', () => {
  const you = { id: 'you', damage: 0 }, imp = { id: 'imp', damage: 0 };
  assert.equal(effect('open', 'floor', you, TUNE, ['muffler']).noise, 2); assert.equal(effect('open', 'floor', imp, TUNE, ['muffler']).noise, 3);
  assert.equal(effect('slime', 'floor', you, TUNE, ['wheels']).move, 4);
  assert.equal(newRace(1, { parts: ['coop'] }).cars[0].chickens, TUNE.chickens + 1);
  assert.equal(newRace(1, { parts: ['coop'], tune: { chickens: 0 } }).cars[0].chickens, 0);
  const s = set(newRace(1, { parts: ['armour'] }), 'you', { noise: 9, pos: 10 });
  assert.equal(step({ ...s, hunger: 11 }, 'drive').state.cars[0].pos, 12 - 2);
});
test('damage and slime never stop a car dead', () => assert.ok(effect('slime', 'floor', { damage: 2 }).move >= 1));

test('remaining distance follows each course and clamps at the finish', () => {
  let race = newRace(7, { tune: { finish: 16 } });
  assert.equal(distanceRemaining(race, race.cars[0]), 16);
  for (const car of race.cars) assert.equal(distanceRemaining(race, car), 16 - car.pos);
  race = step(race, 'drive').state;
  assert.equal(distanceRemaining(race, race.cars[0]), 14);
  assert.equal(distanceRemaining(race, { pos: 15 }), 1);
  assert.equal(distanceRemaining(race, { pos: 16 }), 0);
  assert.equal(distanceRemaining(race, { pos: 18 }), 0);
  assert.equal(distanceRemaining(newRace(7, { tune: { finish: 28 } }), { pos: 17 }), 11);
});
