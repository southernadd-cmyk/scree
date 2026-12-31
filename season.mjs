// The six-race season: money, the King's jobs, who remembers what, and the endings. Pure, no screen code.
import { newRace, rng, FIELD } from './rules.mjs';

export const DEBT = 40;
export const PURSE = [12, 8, 6, 4, 3, 2];
export const FINAL_PURSE = [20, 12, 8, 5, 3, 2];
export const LEVELS = { gentle: { name: 'Gentle', ease: 2 }, wild: { name: 'Wild', ease: 0 } };
const FINAL_FIELD = ['ghoul', 'king', 'kob1', 'kob2', 'imp'];

export const RACES = [
  { id: 'loop', name: 'Town Loop', kinds: ['open', 'open', 'scree'], tune: { finish: 18, headStart: 1, chickens: 0 },
    teach: 'The manticore pounces when its hunger bar is full. It takes the loudest car. Creep to go quiet.' },
  { id: 'market', name: 'Chicken Market', kinds: ['open', 'open', 'scree', 'hill'], tune: { finish: 22, headStart: 2 },
    teach: 'New: chickens! Throw one and it squawks on the next car ahead, giving them 2 noise and taking 2 off you.' },
  { id: 'slime', name: 'Slime Works', kinds: ['open', 'open', 'slime', 'hill', 'scree'], tune: { finish: 22 },
    teach: 'New: Devil Slime. On slime, Floor it moves 2 less.' },
  { id: 'valley', name: 'Manticore Valley', kinds: ['open', 'wind', 'wind', 'slime', 'hill', 'scree'], tune: { finish: 24, headStart: 5, hungerMax: 10 },
    teach: 'This is the manticore\'s home, and it is hungrier here. New: howling wind, which hides 2 noise when you Floor it.' },
  { id: 'mine', name: 'The Old Mine', kinds: ['open', 'open', 'tunnel', 'tunnel', 'slime', 'hill'], tune: { finish: 24, headStart: 5 },
    teach: 'New: echo tunnels. In a tunnel, everything you do sounds louder.' },
  { id: 'road', name: 'The Obsidian Road', kinds: ['open', 'open', 'scree', 'slime', 'hill', 'wind', 'tunnel'], tune: { finish: 28, headStart: 5, maxLegs: 17 }, field: FINAL_FIELD,
    teach: 'The Goblin King has bought the Marquis\'s seat. He throws his chickens at you. Friends throw theirs at him.' },
];

export const PARTS = {
  muffler: { name: 'Muffler', cost: 10, note: 'Floor it makes 1 less noise.' },
  coop: { name: 'Chicken coop', cost: 6, note: 'One extra chicken every race.' },
  wheels: { name: 'Fat wheels', cost: 5, note: 'Slime can\'t slow you.' },
  armour: { name: 'Bone armour', cost: 6, note: 'If you are grabbed, you lose 2 spaces, not 5.' },
};
export const MEDICINE = 14;

// Offers appear before the race with this number (0 = first).
export const JOBS = {
  1: { id: 'throw', pay: 10, friends: ['imp'], done: race => race.order.indexOf('you') >= 3, short: 'Finish 4th or lower' },
  2: { id: 'ghoul', pay: 10, friends: ['ghoul'], hurts: ['ghoul'], done: race => race.cars.some(c => c.id === 'ghoul' && c.caught > 0), short: 'Get Gristle grabbed' },
  4: { id: 'twins', pay: 14, friends: ['kob1', 'kob2'], hurts: ['kob1', 'kob2'], done: race => race.cars.some(c => /^kob/.test(c.id) && c.caught > 0), short: 'Get Nix or Pip grabbed' },
};
export const FINE = 5;

export function newSeason(seed, level = 'wild') {
  return { v: 1, seed, level, race: 0, money: 0, debt: DEBT, parts: [], friends: [], grudges: [], midge: 'ill', rides: false, job: null, places: [], raceResults: [], done: false };
}
const add = (list, more) => [...new Set([...list, ...more])];

export function takeJob(s, yes) {
  const j = JOBS[s.race];
  if (!j || s.job) throw new Error('no job on offer');
  return yes ? { ...s, job: j.id } : { ...s, job: 'refused', friends: add(s.friends, j.friends) };
}
// Before the valley race: Midge, unwell, offers to ride along and throw. It is her health at stake.
export const midgeAsks = s => s.race === 3 && s.midge === 'ill';
export const midgeRides = (s, yes) => ({ ...s, rides: yes });

export function startRace(s) {
  const r = RACES[s.race], ease = LEVELS[s.level].ease;
  const base = r.tune.headStart ?? 3;
  const tune = { ...r.tune, headStart: Math.max(0, base - ease) };
  if (ease) tune.hungerMax = (r.tune.hungerMax ?? 12) + 1;
  const race = newRace(Math.floor(rng(s.seed + s.race * 7919)() * 1e9), {
    tune, kinds: r.kinds, field: r.field, parts: s.parts, friends: s.friends, grudges: s.grudges,
  });
  if (s.rides) race.cars[0].chickens += 2;
  return race;
}

// Works out what the race earned. Returns { season, notes } where notes are facts for the results screen.
export function finishRace(s, race) {
  if (!race.over) throw new Error('race still running');
  const place = race.order.indexOf('you'), last = s.race === RACES.length - 1;
  const purse = (last ? FINAL_PURSE : PURSE)[place];
  const n = { place, purse, job: null, jobId: s.job, midgeHurt: false };
  let out = { ...s, money: s.money + purse, places: [...s.places, place + 1], raceResults: [...(Array.isArray(s.raceResults) ? s.raceResults : []), { race: s.race, order: [...race.order] }], race: s.race + 1, job: null, rides: false };
  const j = JOBS[s.race];
  if (j && s.job === j.id) {
    n.job = j.done(race);
    if (n.job) { out.money += j.pay; n.pay = j.pay; out.grudges = add(s.grudges, j.hurts || []); out.friends = out.friends.filter(f => !out.grudges.includes(f)); }
    else out.debt += FINE;
  }
  if (s.rides && race.cars[0].caught > 0) { out.midge = 'hurt'; n.midgeHurt = true; }
  out.done = last;
  if (last && out.debt > 0 && out.money >= out.debt) { out.money -= out.debt; out.debt = 0; n.cleared = true; }
  return { season: out, notes: n };
}

// Unofficial season points, purely a record. The story, purse, debt and endings
// still use the existing rules. Old saves recorded only the player's places:
// include those in personal records, never invent the missing rival positions.
export function seasonStandings(s) {
  const places = s.places.slice(0, RACES.length).map((place, race) => ({ place, race }))
    .filter(x => Number.isInteger(x.place) && x.place >= 1 && x.place <= 6);
  const records = new Map();
  for (const r of Array.isArray(s.raceResults) ? s.raceResults : []) {
    if (!r || !Number.isInteger(r.race) || r.race < 0 || r.race >= RACES.length || records.has(r.race)) continue;
    const expected = ['you', ...(RACES[r.race].field || FIELD)];
    if (!Array.isArray(r.order) || r.order.length !== expected.length || new Set(r.order).size !== expected.length ||
        !expected.every(id => r.order.includes(id)) || s.places[r.race] !== r.order.indexOf('you') + 1) continue;
    records.set(r.race, [...r.order]);
  }
  const drivers = new Map();
  for (const order of records.values()) order.forEach((id, i) => {
    const row = drivers.get(id) || { id, points: 0, starts: 0, wins: 0 };
    row.points += 6 - i; row.starts++; if (i === 0) row.wins++;
    drivers.set(id, row);
  });
  const standings = [...drivers.values()].sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  standings.forEach((row, i) => { row.rank = i && standings[i-1].points === row.points ? standings[i-1].rank : i + 1; });
  const purse = places.reduce((total, x) => total + (x.race === RACES.length - 1 ? FINAL_PURSE : PURSE)[x.place - 1], 0);
  return { places, purse, wins: places.filter(x => x.place === 1).length, podiums: places.filter(x => x.place <= 3).length,
    best: places.length ? Math.min(...places.map(x => x.place)) : null, standings, recorded: records.size,
    missing: places.length - records.size, latest: records.size ? [...records].sort((a,b) => b[0]-a[0])[0] : null };
}

export function shop(s) {
  const list = [];
  if (s.debt > 0) { const pay = Math.min(5, s.debt); list.push({ id: 'debt', cost: pay }); if (Math.min(s.money, s.debt) > 5) list.push({ id: 'debtAll', cost: Math.min(s.money, s.debt) }); }
  if (s.midge !== 'well') list.push({ id: 'medicine', cost: MEDICINE });
  for (const [id, p] of Object.entries(PARTS)) if (!s.parts.includes(id)) list.push({ id, cost: p.cost });
  return list.map(x => ({ ...x, afford: s.money >= x.cost }));
}
export function buy(s, id) {
  const it = shop(s).find(x => x.id === id);
  if (!it || !it.afford) throw new Error(`cannot buy ${id}`);
  const o = { ...s, money: s.money - it.cost };
  if (id === 'debt' || id === 'debtAll') o.debt -= it.cost;
  else if (id === 'medicine') o.midge = 'well';
  else o.parts = [...s.parts, id];
  return o;
}

export const wonFinal = s => s.places[RACES.length - 1] === 1;
// The last choice. The King's chair can only be taken by beating him to the line.
export const lastChoices = s => ['drive', ...(wonFinal(s) ? ['chair'] : []), 'home'];
export const ENDINGS = {
  open: 'The Open Road', seat: 'An Empty Seat', mirror: 'Eyes on the Mirror',
  better: 'A Better King', same: 'Same Chair, New King',
  home: 'Home, and Free', bed: 'Paid in Full', again: 'One More Season',
};
export function ending(s, choice) {
  if (!s.done || !lastChoices(s).includes(choice)) throw new Error('not at that ending');
  const well = s.midge === 'well', free = s.debt <= 0;
  if (choice === 'chair') return s.friends.length >= 2 && !s.grudges.length ? 'better' : 'same';
  if (choice === 'home') return !free ? 'again' : well ? 'home' : 'bed';
  return !well ? 'seat' : free ? 'open' : 'mirror';
}
