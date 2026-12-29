// Scree! race rules. Pure and deterministic: same state + same choice = same result.
export const TUNE = {
  finish: 24, maxLegs: 15, hungerMax: 12,
  floorMove: 4, floorNoise: 3, driveMove: 2, driveNoise: 1,
  trickMove: 1, trickNoise: 2, chickens: 2, creepQuiet: 2, knockBack: 5, headStart: 3, kingChickens: 3,
};
export const CHOICES = ['drive', 'floor', 'trick', 'creep'];
export const ROADS = {
  open: { name: 'Open road', note: 'Nothing special.' },
  scree: { name: 'Loose scree', note: 'Drive and Floor it make 1 extra noise.' },
  slime: { name: 'Devil Slime', note: 'Floor it moves 2 less.' },
  hill: { name: 'Downhill', note: 'Creep and chickens move 1 more.' },
  wind: { name: 'Howling wind', note: 'Floor it makes 2 less noise.' },
  tunnel: { name: 'Echo tunnel', note: 'Drive makes 1 extra noise. Floor it makes 2 extra.' },
};
export const RIVALS = [
  { id: 'ghoul', name: 'Gristle', habit: 'Floors it whenever he is behind.' },
  { id: 'lich', name: 'The Marquis', habit: 'Pays someone to throw a chicken when he is loudest.' },
  { id: 'kob1', name: 'Nix', habit: 'Throws a chicken when her twin Pip is loudest.' },
  { id: 'kob2', name: 'Pip', habit: 'Throws a chicken when his twin Nix is loudest.' },
  { id: 'imp', name: 'Echo', habit: 'Copies whatever you did last.' },
  { id: 'king', name: 'The Goblin King', habit: 'Floors it while quiet. When loudest, he throws a chicken at you.' },
];
export const FIELD = ['ghoul', 'lich', 'kob1', 'kob2', 'imp'];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// opts: tune (numbers to change), kinds (road pieces), field (rival ids), parts (your car's upgrades),
// friends / grudges (rival ids who help or hunt you).
export function newRace(seed, opts = {}) {
  const t = { ...TUNE, ...opts.tune }, r = rng(seed);
  const kinds = opts.kinds || ['open', 'open', 'scree', 'slime', 'hill', 'wind'];
  const parts = opts.parts || [];
  const road = ['open'];
  while (road.length < t.maxLegs) {
    const k = kinds[Math.floor(r() * kinds.length)];
    if (k !== 'open' && k === road[road.length - 1]) continue;
    road.push(k);
  }
  const car = (id, pos, chickens) => ({ id, pos, noise: 0, chickens, damage: 0, caught: 0 });
  return {
    seed, t, parts, leg: 0, road, hunger: 0, last: 'drive', over: false, order: null,
    friends: opts.friends || [], grudges: opts.grudges || [],
    // You start at the back of the grid.
    cars: [car('you', 0, t.chickens + (t.chickens && parts.includes('coop') ? 1 : 0)),
      ...(opts.field || FIELD).map(id => car(id, t.headStart + Math.floor(r() * 3), id === 'king' ? t.kingChickens : t.chickens))],
  };
}

const twin = { kob1: 'kob2', kob2: 'kob1' };
const ranked = cars => cars.map((c, i) => [c, i])
  .sort((a, b) => b[0].pos - a[0].pos || a[0].noise - b[0].noise || a[1] - b[1]).map(x => x[0]);
export const standings = s => ranked(s.cars);
// Distance in the same spaces used by the move predictions. Never show a negative distance.
export const distanceRemaining = (s, car) => Math.max(0, s.t.finish - car.pos);
// Loudest car; a tie goes to whoever is further ahead, then to grid order.
export function loudest(cars) {
  let best = null;
  for (const c of cars) if (!best || c.noise > best.noise || (c.noise === best.noise && c.pos > best.pos)) best = c;
  return best;
}
// A chicken goes to the next car ahead; if the thrower leads, to the car right behind.
// Twins never hit each other. Friends never hit you, and go for the King if he is racing.
// Drivers with a grudge, and the King, always aim at you.
export function trickTarget(s, id) {
  if (id !== 'you') {
    if (id === 'king' || s.grudges.includes(id)) return 'you';
    if (s.friends.includes(id) && s.cars.some(c => c.id === 'king')) return 'king';
  }
  const line = ranked(s.cars).filter(c => c.id !== twin[id] && !(c.id === 'you' && s.friends.includes(id)));
  const i = line.findIndex(c => c.id === id);
  return (i > 0 ? line[i - 1] : line[1]).id;
}

export function rivalPlan(s, id) {
  const me = s.cars.find(c => c.id === id), you = s.cars[0];
  const loud = loudest(s.cars), has = me.chickens > 0;
  if (id === 'king') {
    if (loud.id === id && me.noise > 0 && has) return 'trick';
    return me.noise < 5 ? 'floor' : me.noise > 7 ? 'creep' : 'drive';
  }
  if (has && s.grudges.includes(id) && you.noise >= 4) return 'trick';
  if (has && s.friends.includes(id)) {
    const king = s.cars.find(c => c.id === 'king');
    if (king && king.noise >= 3) return 'trick';
  }
  if (id === 'ghoul') return ranked(s.cars)[0].id === id ? 'drive' : 'floor';
  if (id === 'lich') return loud.id === id && me.noise > 0 && has ? 'paid' : 'drive';
  if (id === 'imp') return s.last === 'trick' && !has ? 'creep' : s.last;
  if (loud.id === twin[id] && loud.noise > 0 && has) return 'trick';
  // The twins take turns to push, and go quiet once they are noisy.
  if (me.noise >= 5) return 'creep';
  return (s.leg + (id === 'kob1' ? 0 : 1)) % 3 === 2 ? 'floor' : 'drive';
}

export function effect(kind, choice, car, t = TUNE, parts = []) {
  const has = p => car.id === 'you' && parts.includes(p);
  if (choice === 'creep') return { move: 1 + (kind === 'hill'), noise: 0 };
  if (choice === 'trick') return { move: t.trickMove + (kind === 'hill'), noise: 0 };
  if (choice === 'floor') return {
    move: Math.max(1, t.floorMove - car.damage - (kind === 'slime' && !has('wheels') ? 2 : 0)),
    noise: Math.max(0, t.floorNoise + (kind === 'scree') + (kind === 'tunnel' ? 2 : 0) - (kind === 'wind' ? 2 : 0) - (has('muffler') ? 1 : 0)),
  };
  return { move: t.driveMove, noise: t.driveNoise + (kind === 'scree' || kind === 'tunnel') }; // drive, paid
}

export const canChoose = (s, c) => c !== 'trick' || s.cars[0].chickens > 0;

export function step(s, choice) {
  const t = s.t;
  if (s.over) throw new Error('race is over');
  if (!CHOICES.includes(choice) || !canChoose(s, choice)) throw new Error(`cannot choose ${choice}`);
  const kind = s.road[s.leg];
  const cars = s.cars.map(c => ({ ...c }));
  const plans = {};
  for (const c of s.cars) plans[c.id] = c.id === 'you' ? choice : rivalPlan(s, c.id);
  const throws = [];
  let made = 0;
  cars.forEach((c, i) => {
    const p = plans[c.id];
    const e = effect(kind, p, s.cars[i], t, s.parts);
    c.pos += e.move;
    c.noise += e.noise;
    made += e.noise;
    if (p === 'creep') c.noise = Math.max(0, c.noise - t.creepQuiet);
    if (p === 'trick' || p === 'paid') { c.chickens--; throws.push({ from: c.id, to: trickTarget(s, c.id) }); }
  });
  for (const { from, to } of throws) {
    const a = cars.find(c => c.id === from), b = cars.find(c => c.id === to);
    a.noise = Math.max(0, a.noise - t.trickNoise);
    b.noise += t.trickNoise;
    made += 1;
  }
  const reached = Object.fromEntries(cars.map(c => [c.id, c.pos])); // before any pounce, for animation
  const heard = Object.fromEntries(cars.map(c => [c.id, c.noise])); // what the manticore hears
  let hunger = s.hunger + made, caught = null;
  if (hunger >= t.hungerMax) {
    const v = loudest(cars);
    caught = v.id;
    v.pos = Math.max(0, v.pos - t.knockBack + (v.id === 'you' && s.parts.includes('armour') ? 3 : 0));
    v.noise = 0; v.caught++;
    v.damage = Math.min(2, v.damage + 1);
    hunger = 0;
  }
  const leg = s.leg + 1;
  // The manticore strikes before the finish is judged, so a loud sprint can still fail.
  const over = cars.some(c => c.pos >= t.finish) || leg >= t.maxLegs;
  const next = { ...s, leg, hunger, last: choice, cars, over, order: null };
  if (over) next.order = ranked(cars).map(c => c.id);
  return { state: next, plans, throws, caught, made, reached, heard };
}
