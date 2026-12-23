// All the drawing. Pixel art on small canvases, scaled up. Places and chickens are drawn here in code.
import { CAST } from './cast.mjs';
import { KARTS } from './karts.mjs';
export const sheet = new Image();
const karts = new Image();
const load = (img, file) => new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = new URL(`../assets/${file}`, import.meta.url).href; });
export const ready = Promise.all([load(sheet, 'cast.png'), load(karts, 'karts.png')]);

const noise = seed => { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; };
const box = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
export function sprite(g, name, x, y, { crop = 0, flip = false, scale = 1 } = {}) {
  const [sx, sy, w, h0] = CAST[name], h = crop ? Math.min(crop, h0) : h0;
  g.save(); g.translate(Math.round(x), Math.round(y)); if (flip) { g.translate(w * scale, 0); g.scale(-1, 1); }
  g.drawImage(sheet, sx, sy, w, h, 0, 0, w * scale, h * scale); g.restore();
}
export const size = name => CAST[name].slice(2);

// Fits a canvas to its box: whole-number pixels, `tall` art pixels high or a little more.
export function fit(canvas, tall) {
  const r = canvas.getBoundingClientRect(), scale = Math.max(1, Math.floor(r.height / tall));
  const w = Math.max(1, Math.ceil(r.width / scale)), h = Math.max(1, Math.ceil(r.height / scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
  return { g, w, h };
}

// ---- Karts: whoever is aboard first, then the kart in front of them ----
export function car(g, id, x, base, bump = 0, riders = [id]) {
  const [kx, ky, w, h] = KARTS[`kart-${id}`], L = Math.round(x) - 20, y = Math.round(base) - h - bump;
  // The driver sits at the wheel; passengers squeeze in behind.
  riders.slice().reverse().forEach((r, i) => { const k = riders.length - 1 - i; sprite(g, `${r}-side`, L + 20 - size(`${r}-side`)[0] / 2 - k * 10, y - 15 - k, { crop: 23 }); });
  g.drawImage(karts, kx, ky, w, h, L, y, w, h);
  if (id === 'king') for (let i = 0; i < 4; i++) box(g, '#ffd84a', L + 27 + i * 3, y + 3 - (i % 2), 2, 3);
}
export function chicken(g, x, y, flap) {
  box(g, '#1a1420', x - 1, y - 1, 10, 8); box(g, '#fff8ea', x, y, 7, 5); box(g, '#fff8ea', x + 5, y - 3, 3, 4);
  box(g, '#e03b3b', x + 5, y - 4, 2, 1); box(g, '#ffae2b', x + 8, y - 1, 2, 1); box(g, '#1a1420', x + 6, y - 2, 1, 1);
  box(g, '#d8cbb8', x + 1, y + (flap ? -2 : 2), 4, 2);
}

// ---- The race ----
const GROUND = {
  loop: ['#4a4058', '#443a52', '#5d5170'], market: ['#6b4c38', '#634533', '#835f46'], slime: ['#463c58', '#40364f', '#5c4c70'],
  valley: ['#9a5a34', '#90522f', '#b5713f'], mine: ['#353a4c', '#303545', '#474e66'], road: ['#2b2534', '#26202e', '#3b3347'],
};
const spot = (W, pos, finish) => 24 + (W - 64) * Math.min(pos, finish + 1) / finish;
// view: { race, cars: [{id,pos}], finish, kind, ghost, caught, beast: {lane,pos,lift}, birds: [{from,to,k}], bump }
export function drawRace({ g, w: W, h: H }, v) {
  const n = v.cars.length, laneH = H / n, [a, b, c] = GROUND[v.race] || GROUND.loop, r = noise(v.race.length * 977 + 5);
  v.cars.forEach((_, i) => box(g, i % 2 ? a : b, 0, i * laneH, W, laneH + 1));
  for (let i = 0; i < W * H / 260; i++) { const x = r() * W, y = r() * H; box(g, r() < .5 ? c : '#00000030', x, y, 2 + r() * 3, 1); }
  if (v.race === 'road') for (let i = 0; i < 16; i++) { const x = r() * W, y = r() * H; box(g, '#ff7a2b', x, y, 7, 1); box(g, '#ff7a2b', x + 6, y, 1, 4); box(g, '#ffcf3f', x + 2, y, 2, 1); }
  // What the road is like this turn is drawn right across it.
  const q = noise(71);
  if (v.kind === 'scree') for (let i = 0; i < W / 6; i++) { const x = q() * W, y = q() * H, s = 2 + q() * 4; box(g, '#1a1420', x, y + 1, s + 1, s); box(g, '#a79fb5', x, y, s, s - 1); box(g, '#d8d2e2', x, y, s - 1, 1); }
  if (v.kind === 'slime') for (let i = 0; i < W / 22; i++) { const x = q() * W, y = q() * H, s = 12 + q() * 20; box(g, '#2f7a2f', x, y, s, 7); box(g, '#2f7a2f', x + 3, y - 2, s - 6, 11); box(g, '#6fdc4c', x + 2, y, s - 5, 5); box(g, '#d2ffa8', x + 5, y + 1, 4, 1); }
  if (v.kind === 'hill') for (let i = 0; i < n; i++) for (let x = 30; x < W; x += 44) for (let k = 0; k < 5; k++) { const y = (i + .5) * laneH; box(g, c, x + k, y - 5 + k, 3, 1); box(g, c, x + k, y + 5 - k, 3, 1); }
  if (v.kind === 'wind') for (let i = 0; i < W / 9; i++) box(g, '#ffffff38', q() * W, q() * H, 14 + q() * 40, 1);
  for (let i = 1; i < n; i++) for (let x = 0; x < W; x += 14) box(g, '#ffffff2e', x, i * laneH, 8, 1);
  if (v.kind === 'tunnel') { box(g, '#07060ca8', 0, 0, W, H); for (let x = 20; x < W; x += 90) { box(g, '#ffcf3f22', x - 16, 0, 36, H); box(g, '#ffcf3f', x, 0, 4, 3); } }
  const fx = spot(W, v.finish, v.finish) + 19;
  for (let y = 0; y < H; y += 4) for (let i = 0; i < 3; i++) box(g, ((y / 4 + i) & 1) ? '#f6f0e4' : '#1a1420', fx + i * 4, y, 4, 4);
  const X = {}, Y = {};
  v.cars.forEach((k, i) => { X[k.id] = spot(W, k.pos, v.finish); Y[k.id] = (n - i) * laneH - 2; });
  for (let i = 0; i < n; i++) for (let p = 0; p <= v.finish; p++) box(g, '#ffffff30', spot(W, p, v.finish), (i + 1) * laneH - 2, 1, 2);
  if (v.ghost != null) {
    const x = Math.round(spot(W, v.ghost, v.finish)), y = Y.you;
    g.strokeStyle = '#ffcf3f'; g.setLineDash([3, 2]); g.strokeRect(x - 19.5, y - 15.5, 40, 15); g.setLineDash([]);
  }
  v.cars.forEach((k, i) => car(g, k.id, X[k.id], Y[k.id], v.bump ? (Math.floor(k.pos * 3 + i) & 1) : 0, k.id === 'you' && v.rider ? ['you', v.rider] : [k.id]));
  for (const f of v.birds || []) {
    const x = X[f.from] + (X[f.to] - X[f.from]) * f.k, y = Y[f.from] + (Y[f.to] - Y[f.from]) * f.k - 22 - Math.sin(f.k * Math.PI) * 14;
    chicken(g, x, y, Math.floor(f.k * 8) & 1);
  }
  if (v.beast) { const [w, h] = size('manticore'); sprite(g, 'manticore', spot(W, v.beast.pos, v.finish) - w / 2 + 14, (n - v.beast.lane) * laneH - h - v.beast.lift); }
}

// ---- Story places ----
function sky(g, W, H, bands) { bands.forEach((c, i) => box(g, c, 0, i * H / bands.length, W, H / bands.length + 1)); }
function stars(g, W, H) { const r = noise(9); for (let i = 0; i < 46; i++) box(g, r() < .3 ? '#ffe9a8' : '#ffffff90', r() * W, r() * H * .55, 1, 1); }
function town(g, W, floor, dark, lit, seed) {
  const r = noise(seed);
  for (let x = -6; x < W;) {
    const w = 18 + r() * 24, h = 24 + r() * 44, y = floor - h; box(g, dark, x, y, w, h);
    for (let i = 0; i < w / 2 + 3; i++) box(g, dark, x - 3 + i, y - i * .7, w + 6 - i * 2, 1);
    if (r() < .6) box(g, dark, x + w * .7, y - 14, 4, 12);
    for (let wy = y + 6; wy < floor - 8; wy += 11) for (let wx = x + 4; wx < x + w - 5; wx += 9) if (r() < .55) { box(g, lit, wx, wy, 3, 5); box(g, '#ffffff50', wx, wy, 1, 1); }
    x += w + 1 + r() * 4;
  }
}
function ground(g, W, H, floor, a, b) { box(g, a, 0, floor, W, H - floor); const r = noise(21); for (let i = 0; i < W / 3; i++) box(g, b, r() * W, floor + 2 + r() * (H - floor), 3 + r() * 9, 1); box(g, '#00000040', 0, floor, W, 1); }
const mesa = (g, c, x, y, w, floor) => { box(g, c, x, y, w, floor - y); box(g, c, x - 5, y + 9, w + 10, floor - y); box(g, c, x - 11, y + 22, w + 22, floor - y); };
const PLACES = {
  street(g, W, H, f) { sky(g, W, H, ['#1d1836', '#2b2150', '#432a63', '#6b3569']); stars(g, W, H); box(g, '#f3e6b8', W * .84, 5, 9, 13); box(g, '#f3e6b8', W * .84 - 2, 7, 13, 9); box(g, '#d9c78f', W * .84 + 1, 9, 3, 2); box(g, '#d9c78f', W * .84 + 5, 13, 2, 2); town(g, W, f - 8, '#2a2142', '#c98a3a', 3); town(g, W, f, '#1b1530', '#ffcf5a', 8); ground(g, W, H, f, '#3a3048', '#4c405d'); },
  hall(g, W, H, f) {
    box(g, '#2a1a24', 0, 0, W, H); for (let x = 0; x < W; x += 12) for (let y = 0; y < f; y += 8) box(g, '#331f2b', x + (y / 8 % 2) * 6, y, 11, 7);
    const c = W / 2; box(g, '#7a1f2e', c - 34, 0, 68, f); box(g, '#96293a', c - 30, 0, 60, f); box(g, '#a87a16', c - 22, f - 58, 44, 58); box(g, '#5a3c08', c - 18, f - 54, 36, 54); for (const k of [-22, -8, 6, 18]) box(g, '#ffd84a', c + k, f - 63, 4, 6);
    for (const x of [W * .12, W * .3, W * .7, W * .88]) { box(g, '#4a3040', x - 6, 0, 13, f); box(g, '#5d3e50', x - 6, 0, 3, f); box(g, '#ff7a2b', x - 1, f - 52, 4, 7); box(g, '#ffcf3f', x, f - 50, 2, 4); box(g, '#ffcf3f18', x - 14, f - 64, 30, 34); }
    ground(g, W, H, f, '#3b2530', '#4d3240');
  },
  garage(g, W, H, f) {
    box(g, '#4b3427', 0, 0, W, H); for (let x = 0; x < W; x += 15) { box(g, '#3d2a20', x, 0, 1, f); box(g, '#573d2e', x + 1, 0, 1, f); }
    for (let i = 0; i < 9; i++) { const x = 14 + i * 13; box(g, '#9a92a8', x, 16, 2, 13 + (i % 3) * 4); box(g, '#c9c2d4', x - 2, 14, 6, 4); }
    box(g, '#2a1c15', W * .62, 12, 62, 32); box(g, '#432a63', W * .62 + 3, 15, 56, 26); box(g, '#2a1c15', W * .62 + 30, 12, 2, 32); box(g, '#ffe9a8', W * .62 + 12, 20, 1, 1); box(g, '#ffe9a8', W * .62 + 44, 27, 1, 1);
    box(g, '#1a1420', W / 2, 0, 1, 12); box(g, '#ffcf3f', W / 2 - 4, 12, 9, 4); box(g, '#ffcf3f16', W / 2 - 44, 16, 90, f);
    ground(g, W, H, f, '#33241d', '#43312a'); car(g, 'you', W * .84, f + 14, 0, []);
  },
  valley(g, W, H, f) { sky(g, W, H, ['#3a1d44', '#7b2f4d', '#c9553f', '#f59a4b']); box(g, '#ffe08a', W * .3, H * .2, 14, 20); box(g, '#ffe08a', W * .3 - 3, H * .2 + 3, 20, 14); mesa(g, '#8a3a3f', W * .08, f - 52, 38, f); mesa(g, '#8a3a3f', W * .72, f - 62, 54, f); mesa(g, '#5f2836', W * .42, f - 36, 60, f); ground(g, W, H, f, '#a5562f', '#bf6c3a'); },
  mine(g, W, H, f) { box(g, '#14131f', 0, 0, W, H); const r = noise(4); for (let i = 0; i < 70; i++) box(g, r() < .15 ? '#4fe0c4' : '#24233a', r() * W, r() * f, 2 + r() * 8, 2); for (const x of [W * .22, W * .5, W * .78]) { box(g, '#5d412c', x - 34, 6, 6, f); box(g, '#5d412c', x + 28, 6, 6, f); box(g, '#74533a', x - 38, 4, 76, 7); box(g, '#ffcf3f', x - 2, 12, 4, 5); box(g, '#ffcf3f1c', x - 20, 12, 40, 40); } ground(g, W, H, f, '#26253a', '#38375a'); },
  city(g, W, H, f) { sky(g, W, H, ['#241a33', '#4c2440', '#8f3a3c', '#d9683a']); const c = W * .76; for (let i = 0; i < 62; i++) box(g, '#35203a', c - 8 - i * 1.1, f - 78 + i * 1.3, 16 + i * 2.2, 2); box(g, '#ff7a2b', c - 8, f - 78, 17, 2); [[-3, 5, 9], [-4, 5, 8], [-2, 4, 9], [0, 4, 8], [-1, 3, 7], [-3, 3, 6]].forEach(([dx, w, h], i) => { const y = f - 76 + i * 8; box(g, '#ff7a2b', c + dx - 1, y, w + 2, h); box(g, '#ffcf3f', c + dx + 1, y, w - 2, h); }); box(g, '#00000050', c - 5, f - 86, 12, 5); box(g, '#00000050', c + 1, f - 92, 18, 6); town(g, W * .66, f, '#1a1222', '#ff9a3f', 14); ground(g, W, H, f, '#2b2534', '#443a52'); },
  dawn(g, W, H, f) { sky(g, W, H, ['#5a6fb5', '#93a5d8', '#f0c3a0', '#ffe3a1']); box(g, '#fff6d0', W * .66, f - 20, 26, 20); mesa(g, '#8d7aa8', W * .1, f - 34, 60, f); mesa(g, '#a78fb8', W * .45, f - 22, 44, f); ground(g, W, H, f, '#6d9a56', '#86b567'); box(g, '#c9a878', 0, f + 9, W, 14); for (let x = 4; x < W; x += 24) box(g, '#fff6d0', x, f + 15, 11, 2); },
};
// who: names of people to stand in the scene; `ride` puts the player's car in it; `beast` adds the manticore.
export function drawScene({ g, w: W, h: H }, { place, who = [], ride = null, beast = false, track = false }) {
  const f = Math.round(H * .74); PLACES[place](g, W, H, f);
  if (track) {
    const [lx, ly, lw, lh] = KARTS.loop, [wx, wy, ww, wh] = KARTS.wall;
    g.drawImage(karts, lx, ly, lw, lh, Math.round(W * .17 - lw / 2), f + 4 - lh, lw, lh);
    for (let x = 0; x < W; x += ww - 2) g.drawImage(karts, wx + 1, wy, ww - 2, wh, x, f, ww - 2, wh);
  }
  const gap = Math.min(54, W / (who.length + 1)), x0 = W / 2 - gap * (who.length - 1) / 2;
  who.forEach((p, i) => { const [w, h] = size(`${p}-front`), x = x0 + i * gap - w / 2, y = f + 12 - h; box(g, '#00000048', x + 1, f + 10, w - 2, 3); sprite(g, `${p}-front`, x, y); });
  if (ride) car(g, 'you', W * (beast ? .3 : .5), f + 20, 0, ride);
  if (beast) { const [w, h] = size('manticore'); const bx = Math.min(W * .7, W - w - 3); box(g, '#00000048', bx, f + 13, w, 3); sprite(g, 'manticore', bx, f + 15 - h); }
}
