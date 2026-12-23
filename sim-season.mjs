// Whole seasons with different players. node sim-season.mjs [seasons]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { step, CHOICES, canChoose, rng } from './rules.mjs';
import * as S from './season.mjs';
const N = +(process.argv[2] || 100), only = process.argv[3];
const legal = s => CHOICES.filter(c => canChoose(s, c));
const score = s => {
  const y = s.cars[0], best = Math.max(...s.cars.slice(1).map(c => c.pos));
  if (s.over) return s.order[0] === 'you' ? 1000 : -100 * s.order.indexOf('you');
  return 10 * (y.pos - best) - 2 * y.noise - 8 * y.damage + 3 * y.chickens;
};
function plan(s) {
  const hide = { ...s, road: s.road.map((k, i) => (i > s.leg + 2 ? 'open' : k)) };
  const dig = (x, d) => (x.over || !d) ? score(x) : Math.max(...legal(x).map(c => dig(step(x, c).state, d - 1)));
  return legal(s).map(c => [dig(step(hide, c).state, 1), c]).sort((a, b) => b[0] - a[0])[0][1];
}
const drive = {
  random: (s, r) => legal(s)[Math.floor(r() * legal(s).length)],
  rush: s => ['floor', 'drive', 'trick', 'creep'].filter(c => canChoose(s, c)).find(c => step(s, c).caught !== 'you') || 'drive',
  plan,
};
const keys = []; for (const lv of ['gentle', 'wild']) for (const d of Object.keys(drive)) for (const m of ['kind', 'greedy']) keys.push(`${lv} ${d} ${m}`);
if (!only) {
  const q = [...keys], out = {};
  const w = async () => { for (let k; (k = q.shift());) out[k] = await new Promise((ok, no) => { let b = ''; const p = spawn(process.execPath, [fileURLToPath(import.meta.url), N, k], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', x => { b += x; }); p.on('close', c => c ? no(new Error(k)) : ok(b)); }); };
  await Promise.all([w(), w(), w(), w()]);
  console.log('player'.padEnd(22), 'win% in races 1-6'.padEnd(28), 'debt paid  Midge well  parts  turns');
  keys.forEach(k => process.stdout.write(out[k]));
} else {
  const [lv, d, m] = only.split(' '), wins = [0, 0, 0, 0, 0, 0]; let free = 0, well = 0, parts = 0, turns = 0; const ends = {};
  for (let i = 0; i < N; i++) {
    const r = rng(i + 5); let s = S.newSeason(i * 31 + 7, lv);
    while (!s.done) {
      if (S.JOBS[s.race]) s = S.takeJob(s, m === 'greedy' && s.race !== 1);
      if (S.midgeAsks(s)) s = S.midgeRides(s, m === 'greedy');
      let q = S.startRace(s); while (!q.over) { q = step(q, drive[d](q, r)).state; turns++; }
      if (q.order[0] === 'you') wins[s.race]++;
      s = S.finishRace(s, q).season; if (s.done) break;
      const want = m === 'kind' ? ['medicine', 'muffler', 'debtAll', 'debt'] : ['muffler', 'coop', 'debtAll', 'debt', 'medicine'];
      for (const w of want) { const o = S.shop(s).find(x => x.id === w); if (o && o.afford) s = S.buy(s, w); else if (o && w !== 'debtAll' && s.debt > 0 && w !== 'debt') break; }
    }
    free += s.debt === 0; well += s.midge === 'well'; parts += s.parts.length;
    const c = S.lastChoices(s).includes('chair') ? 'chair' : 'drive'; for (const x of S.lastChoices(s)) { const e = S.ending(s, x); ends[e] = (ends[e] || 0) + 1; }
  }
  console.log(only.padEnd(22), wins.map(w => String(Math.round(100 * w / N)).padStart(4)).join('').padEnd(28), `${Math.round(100 * free / N)}%`.padStart(6), `${Math.round(100 * well / N)}%`.padStart(10), (parts / N).toFixed(1).padStart(8), Math.round(turns / N).toString().padStart(6), ' ', JSON.stringify(ends));
}
