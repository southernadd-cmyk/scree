import test from 'node:test'; import assert from 'node:assert/strict';
import { step, loudest } from './rules.mjs'; import { practiceRace, TURNS } from './js/lesson.mjs';
test('the practice lap shows exactly what Tozz says it will', () => {
  let s = practiceRace(); const say = [];
  for (const t of TURNS.slice(0, 3)) {
    if (t.only === 'creep') { assert.equal(loudest(s.cars).id, 'you'); assert.ok(s.hunger >= s.t.hungerMax - 2); assert.equal(step(s, 'floor').caught, 'you'); }
    const o = step(s, t.only); say.push(o.caught); s = o.state;
  }
  assert.deepEqual(say, [null, null, 'ghoul']); assert.equal(s.road[4], 'scree');
});
test('there is always a safe move in the practice lap, and driving whenever it is safe wins', () => {
  let ends = 0, danger = 0; const start = () => TURNS.slice(0, 3).reduce((s, t) => step(s, t.only).state, practiceRace());
  const go = s => { if (s.over) { ends++; return; } const o = ['drive', 'floor', 'creep'].map(c => step(s, c)), safe = o.filter(x => x.caught !== 'you'); assert.ok(safe.length); if (safe.length < 3) danger++; safe.forEach(x => go(x.state)); };
  go(start()); assert.ok(ends > 5 && danger > 0);
  let s = start(); while (!s.over) { const d = step(s, 'drive'); s = d.caught === 'you' ? step(s, 'creep').state : d.state; } assert.equal(s.order[0], 'you');
});
