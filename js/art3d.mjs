// The 3D view: karts, track and places are real 3D (three.js); goblins, chickens and the manticore stay flat pixel sprites.
// Same two jobs as art.mjs (drawRace, drawScene). Each picture is drawn small, then copied to the page's canvas with big pixels.
import * as THREE from '../vendor/three/three.module.min.js';
import { CAST } from './cast.mjs';
import { MODELS, TRIANGLES } from './models.mjs';
import { sheet, chicken } from './art.mjs';

const PX = .075, STEP = 1.6, LANE = 2.15;          // one art pixel, one space on the road, one lane
const X = p => p * STEP, laneZ = (i, n) => ((n - 1) / 2 - i) * LANE; // you are lane 0, nearest the camera
const rand = seed => { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

let gl = null, lost = false;
const world = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .5, 260);
const sun = new THREE.DirectionalLight('#fff0d8', 2.2), fill = new THREE.HemisphereLight('#cfc4ff', '#5a4050', 1.9);
sun.position.set(-6, 14, 9); world.add(sun, fill);

// ---- Building blocks ----
const models = {}, textures = {}, geos = {}, mats = {};
export async function start(data) {
  // During startup the packed mesh download overlaps the renderer module.
  if (!(data instanceof ArrayBuffer) || data.byteLength !== TRIANGLES * 21) throw new Error('Invalid packed models');
  gl = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'low-power' });
  gl.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  gl.domElement.addEventListener('webglcontextrestored', () => { lost = false; });
  const pos = new Int16Array(data, 0, TRIANGLES * 9), col = new Uint8Array(data, TRIANGLES * 18), c = new THREE.Color();
  for (const [name, [first, count]] of Object.entries(MODELS)) {
    const p = new Float32Array(count * 9), k = new Float32Array(count * 9);
    for (let i = 0; i < count * 9; i++) p[i] = pos[first * 9 + i] / 2000;
    for (let i = 0; i < count; i++) {
      c.setRGB(col[(first + i) * 3] / 255, col[(first + i) * 3 + 1] / 255, col[(first + i) * 3 + 2] / 255, THREE.SRGBColorSpace);
      for (let j = 0; j < 3; j++) k.set([c.r, c.g, c.b], i * 9 + j * 3);
    }
    const g = models[name] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); g.computeVertexNormals();
  }
}
export const working = () => !!gl && !lost;
const paintMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const model = name => new THREE.Mesh(models[name], paintMat);
const solid = c => mats[c] ||= new THREE.MeshLambertMaterial({ color: c, flatShading: true });
const glow = (c, o = 1) => mats[c + o] ||= new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o === 1, side: THREE.DoubleSide });
const cube = new THREE.BoxGeometry(1, 1, 1);
// A box standing on y, centred on x and z.
function box(to, mat, x, y, z, w, h, d) { const m = new THREE.Mesh(cube, typeof mat === 'string' ? solid(mat) : mat); m.position.set(x, y + h / 2, z); m.scale.set(w, h, d); to.add(m); return m; }
function flat(to, mat, x, z, w, d, y = .02) { const m = new THREE.Mesh(geos.flat ||= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.scale.set(w, 1, d); to.add(m); return m; }
function rock(to, c, x, y, z, s, squash = .7) { const m = new THREE.Mesh(geos.rock ||= new THREE.DodecahedronGeometry(1), solid(c)); m.position.set(x, y, z); m.scale.set(s, s * squash, s); m.rotation.y = x * 3 + z; to.add(m); return m; }
function cone(to, c, x, y, z, bottom, top, h, sides = 7) { const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), typeof c === 'string' ? solid(c) : c); m.position.set(x, y + h / 2, z); to.add(m); return m; }
function texture(name, w, h, draw) {
  if (textures[name]) return textures[name];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; draw(g);
  const t = textures[name] = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// A flat pixel picture standing up in the 3D world. It always turns to face the camera.
const standing = new Set();
function picture(name, w, h, draw, faces = true) {
  const mat = mats['pic-' + name] ||= new THREE.MeshBasicMaterial({ map: texture(name, w, h, draw), alphaTest: .5, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(geos[`${w}x${h}`] ||= new THREE.PlaneGeometry(w * PX, h * PX).translate(0, h * PX / 2, 0), mat);
  if (faces) standing.add(m); return m;
}
const sprite = (name, crop = 0) => { const [sx, sy, w, full] = CAST[name], h = crop || full; return picture(`${name}${crop}`, w, h, g => g.drawImage(sheet, sx, sy, w, h, 0, 0, w, h)); };
const shadow = (to, x, z, w, d) => { const m = new THREE.Mesh(geos.disc ||= new THREE.CircleGeometry(.5, 12).rotateX(-Math.PI / 2), glow('#0a0610', .45)); m.position.set(x, .05, z); m.scale.set(w, 1, d); to.add(m); return m; };

// ---- Karts: 3D, with sprite goblins sitting in them ----
function kart(id, riders) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.add(model(id));
  riders.forEach((r, i) => { const s = sprite(`${r}-side`, 23); s.position.set(-.1 - i * .64, .34 + i * .1, i * -.34); body.add(s); });
  if (id === 'king') for (let i = 0; i < 5; i++) box(body, '#ffd84a', 1.25, .62 + (i % 2) * .08, (i - 2) * .2, .1, .3, .1);
  shadow(g, 0, 0, 3.3, 2); g.userData.body = body; return g;
}

// ---- Scenery ----
const facade = (v, lit, dark) => new THREE.MeshLambertMaterial({ map: texture(`wall${v}${lit}`, 32, 48, g => {
  const r = rand(v * 91 + 7); g.fillStyle = dark; g.fillRect(0, 0, 32, 48); g.fillStyle = '#ffffff10'; for (let y = 3; y < 48; y += 6) g.fillRect(0, y, 32, 1);
  for (let y = 5; y < 42; y += 10) for (let x = 3; x < 28; x += 9) { g.fillStyle = r() < .6 ? lit : '#0d0a16'; g.fillRect(x, y, 5, 6); g.fillStyle = dark; g.fillRect(x + 2, y, 1, 6); }
}), emissive: '#ffffff', emissiveMap: texture(`lit${v}${lit}`, 32, 48, g => { const r = rand(v * 91 + 7); g.fillStyle = '#000'; g.fillRect(0, 0, 32, 48); for (let y = 5; y < 42; y += 10) for (let x = 3; x < 28; x += 9) if (r() < .6) { g.fillStyle = lit; g.fillRect(x, y, 5, 6); } }), emissiveIntensity: .75 });
function town(to, z, x0, x1, { lit = '#ffcf5a', dark = '#3a2f5c', roof = '#5b3b63', seed = 8, tall = 1 } = {}) {
  const r = rand(seed), walls = [0, 1, 2, 3].map(v => mats[`town${v}${lit}`] ||= facade(v, lit, dark));
  for (let x = x0; x < x1;) {
    const w = 3 + r() * 2.6, h = (3.5 + r() * 5) * tall, d = 4, zz = z - r() * 2.5; box(to, walls[Math.floor(r() * 4)], x + w / 2, 0, zz, w, h, d);
    const top = cone(to, roof, x + w / 2, h, zz, 1, .12, 1.6 + r() * 1.8, 4); top.rotation.y = Math.PI / 4; top.scale.set(w * .8, 1, d * .8);
    if (r() < .6) box(to, '#2a2142', x + w * .8, h, zz + .4, .6, 2.1, .6);
    x += w + .3 + r() * .9;
  }
}
const mesa = (to, c, x, z, w, h) => { cone(to, c, x, 0, z, w * .72, w * .6, h * .55, 8); cone(to, c, x, h * .5, z, w * .52, w * .46, h * .5, 8); };
function lamp(to, x, z, c = '#ffcf5a') { box(to, '#1f1830', x, 0, z, .2, 3.6, .2); box(to, glow(c), x, 3.5, z, .55, .6, .55); flat(to, glow(c, .13), x, z, 4.4, 4.4, .06); }
function volcano(to, x, z, s) {
  cone(to, '#3d2440', x, 0, z, 9 * s, 1.7 * s, 11 * s, 9); const top = cone(to, glow('#ff7a2b'), x, 10.9 * s, z, 1.65 * s, 1.5 * s, .3 * s, 9); top.renderOrder = 1;
  for (let i = 0; i < 9; i++) { const k = i / 9, m = box(to, glow(i % 3 ? '#ff7a2b' : '#ffcf3f'), x + Math.sin(i * 1.7) * .5 * s, (9.9 - i * 1.05) * s, z + (1.75 + k * 6.3) * s, (.8 + k * .5) * s, 1.25 * s, .5 * s); m.rotation.x = -.58; }
  for (let i = 0; i < 4; i++) rock(to, '#4b3550', x + i * 1.3 * s, (12.5 + i * 1.5) * s, z, (1 + i * .45) * s);
}
function vats(to, z, x0, x1) { const r = rand(31); for (let x = x0; x < x1; x += 7 + r() * 4) { const h = 2.6 + r() * 2.5; cone(to, '#514668', x, 0, z, 2, 2, h, 10); cone(to, glow('#6fdc4c'), x, h, z, 1.8, 1.8, .15, 10); box(to, glow('#6fdc4c'), x + .8, h * .3, z + 1.95, .5, h * .7, .25); box(to, '#7a6b94', x + 3.6, h * .6, z, 5, .5, .5); } }
function cave(to, z, x0, x1) {
  const r = rand(5); for (let x = x0; x < x1; x += 3.4) rock(to, r() < .5 ? '#30304a' : '#3a3a58', x, 1.5 + r() * 3, z - r() * 2, 3 + r() * 2.2, 1.5);
  for (let x = x0; x < x1; x += 5) { const c = rock(to, '#fff', x + r() * 3, .6 + r() * 3, z + 2.6, .3 + r() * .3, 2); c.material = glow('#4fe0c4'); }
}
function props(to, x, z0, z1, h = 6) { for (const z of [z0, z1]) box(to, '#7a573a', x, 0, z, .6, h, .6); box(to, '#94704c', x, h, (z0 + z1) / 2, .7, .7, Math.abs(z1 - z0) + 1.4); box(to, glow('#ffcf3f'), x, h - .8, (z0 + z1) / 2, .5, .7, .5); }
function stalls(to, z, x0, x1) {
  const r = rand(17), C = ['#c94b3f', '#d99a35', '#4f8f6a', '#8a5fb0'];
  for (let x = x0, i = 0; x < x1; x += 6 + r() * 2, i++) {
    box(to, '#7a573a', x, 0, z, 4, 1.2, 1.6); for (const s of [-1.8, 1.8]) box(to, '#5d412c', x + s, 0, z + .7, .2, 3, .2);
    for (let k = 0; k < 5; k++) { const a = box(to, k % 2 ? '#f0e4c8' : C[i % 4], x - 1.76 + k * .88, 2.9, z + .2, .88, .2, 2.4); a.rotation.x = .25; }
    const c = picture('hen', 14, 12, g => chicken(g, 2, 6, 0), false); c.position.set(x - .8 + r() * 1.6, 1.2, z + .5); to.add(c);
  }
}
const SKY = {
  night: ['#1d1836', '#2b2150', '#432a63', '#6b3569'], dusk: ['#3a1d44', '#7b2f4d', '#c9553f', '#f59a4b'], cave: ['#0d0c16', '#14131f', '#1a1929', '#201f33'],
  fire: ['#241a33', '#4c2440', '#8f3a3c', '#d9683a'], dawn: ['#5a6fb5', '#93a5d8', '#f0c3a0', '#ffe3a1'], works: ['#17142b', '#22243f', '#2c3f4c', '#3f6a50'], indoor: ['#1a1017', '#1a1017', '#1a1017', '#1a1017'],
};
const sky = name => texture(`sky-${name}`, 256, 128, g => {
  const c = SKY[name], r = rand(9); for (let i = 0; i < 16; i++) { g.fillStyle = c[Math.min(3, Math.floor(i / 2.4))]; g.fillRect(0, i * 8, 256, 8); }
  if (name === 'night' || name === 'fire') for (let i = 0; i < 60; i++) { g.fillStyle = r() < .3 ? '#ffe9a8' : '#ffffff90'; g.fillRect(r() * 256, r() * 60, 1, 1); }
  if (name === 'night') { g.fillStyle = '#f3e6b8'; g.fillRect(210, 7, 7, 11); g.fillRect(208, 9, 11, 7); }
  if (name === 'dusk') { g.fillStyle = '#ffe08a'; g.fillRect(70, 18, 11, 17); g.fillRect(67, 21, 17, 11); }
});
function speckle(to, c, seed, x0, x1, z0, z1, n) { const r = rand(seed); for (let i = 0; i < n; i++) flat(to, solid(c), x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), .5 + r() * 1.6, .16, .015); }

// Races: ground colour, tint for the track, sky, and what stands beside it.
const BACK = -11;
const RACE = {
  loop: { sky: 'night', ground: '#453a58', road: '#b9a9cf', fog: '#4a3065', build(g) { town(g, -19, -30, 85); for (let x = -8; x < 60; x += 12) lamp(g, x, BACK + 1.6); const l = model('loop'); l.position.set(26, 0, -13); g.add(l); } },
  market: { sky: 'night', ground: '#6b4c38', road: '#d3a988', fog: '#4a3065', build(g) { stalls(g, BACK, -16, 66); town(g, -20, -30, 85, { seed: 4, dark: '#4d3340', lit: '#ffb04a' }); } },
  slime: { sky: 'works', ground: '#3c4a4a', road: '#a7b8a4', fog: '#2c3f4c', build(g) { vats(g, -13, -20, 72); town(g, -22, -30, 85, { seed: 12, dark: '#2b3340', lit: '#8df06a', roof: '#3b4a50', tall: 1.3 }); } },
  valley: { sky: 'dusk', ground: '#a5562f', road: '#e0a47c', fog: '#c9553f', build(g) { const r = rand(3); for (let x = -30; x < 95; x += 13) mesa(g, r() < .5 ? '#8a3a3f' : '#a0483f', x + r() * 5, -24 - r() * 14, 6 + r() * 5, 6 + r() * 8); for (let i = 0; i < 26; i++) rock(g, '#7d3f30', -20 + r() * 90, .2, BACK - r() * 5, .4 + r()); } },
  mine: { sky: 'cave', ground: '#2b2a42', road: '#9a9cc4', fog: '#14131f', build(g) { cave(g, -14, -26, 80); for (let x = -9; x < 66; x += 15) props(g, x, BACK + 1.5, BACK - 1.5); } },
  road: { sky: 'fire', ground: '#33283f', road: '#8d7d9f', fog: '#8f3a3c', build(g) { volcano(g, 34, -34, 1.5); town(g, -20, -30, 14, { seed: 14, lit: '#ff9a3f', dark: '#2c2038' }); town(g, -20, 52, 90, { seed: 6, lit: '#ff9a3f', dark: '#2c2038' }); const r = rand(6); for (let i = 0; i < 22; i++) { const m = flat(g, glow(i % 3 ? '#ff7a2b' : '#ffcf3f'), -20 + r() * 90, BACK - r() * 5, 2 + r() * 2, .25, .03); m.rotation.y = r() * 2; } } },
};
// Story places: the same scenery, seen from the front.
const PLACE = {
  street: { sky: 'night', ground: '#40364f', build(g) { town(g, -6, -34, 34); speckle(g, '#54476a', 2, -20, 20, -3, 6, 60); lamp(g, -9, -2.6); lamp(g, 10, -2.6); } },
  hall: { sky: 'indoor', ground: '#4a2f3c', build(g) {
    box(g, '#46303f', 0, 0, -6, 60, 16, 1); const r = rand(2); for (let i = 0; i < 90; i++) box(g, r() < .5 ? '#523a4a' : '#3d2936', -28 + r() * 56, r() * 12, -5.45, 1.5, .7, .12);
    flat(g, solid('#96293a'), 0, 0, 5, 14, .02); box(g, '#96293a', 0, 0, -5.3, 5, 14, .1); box(g, '#a87a16', 0, 0, -4.6, 3.4, 4.6, .8); box(g, '#5a3c08', 0, .9, -4.1, 2.6, 3.2, .3); box(g, '#c8921c', 0, .9, -3.6, 3, .4, 1.4); for (const x of [-1.4, -.47, .47, 1.4]) box(g, '#ffd84a', x, 4.6, -4.6, .35, .6, .35);
    for (const x of [-13, -6.5, 6.5, 13]) { cone(g, '#6a4a5c', x, 0, -3.6, .75, .65, 14, 8); box(g, '#3a2430', x, 3.2, -2.75, .3, .8, .3); box(g, glow('#ff7a2b'), x, 4, -2.75, .4, .6, .4); box(g, glow('#ffcf3f'), x, 4.1, -2.5, .2, .35, .1); } } },
  garage: { sky: 'indoor', ground: '#43312a', build(g) {
    for (let x = -28; x < 28; x += 1.5) box(g, (x / 1.5) % 2 ? '#6b4b37' : '#614331', x, 0, -5, 1.46, 16, .5);
    box(g, '#3d2a20', 7, 3.2, -4.7, 5.4, 2.8, .2); for (const x of [5.75, 8.25]) box(g, glow('#432a63'), x, 3.45, -4.55, 2.2, 2.3, .1); box(g, '#8a6344', -8, 0, -3.4, 7, 1.5, 1.8); box(g, '#a87a55', -8, 1.5, -3.4, 7.4, .25, 2);
    for (let i = 0; i < 8; i++) { box(g, '#b9b2c6', -11 + i * .85, 4.4 - (i % 3) * .35, -4.65, .16, 1.1 + (i % 3) * .35, .12); box(g, '#d9d3e4', -11 + i * .85, 5.4, -4.62, .45, .35, .14); }
    for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(geos.tyre ||= new THREE.TorusGeometry(.55, .24, 6, 10).rotateX(Math.PI / 2), solid('#2b2532')); t.position.set(-4, .24 + i * .46, -3.2); g.add(t); }
    box(g, '#1a1420', 0, 6.6, -1.5, .06, 8, .06); box(g, glow('#ffcf3f'), 0, 6.1, -1.5, .7, .5, .7); flat(g, glow('#ffcf5a', .12), 0, 0, 9, 6, .03); const k = kart('you', []); k.position.set(6.2, 0, -1); k.rotation.y = .3; g.add(k); } },
  valley: { sky: 'dusk', ground: '#a5562f', build(g) { mesa(g, '#8a3a3f', -17, -20, 8, 10); mesa(g, '#8a3a3f', 16, -24, 11, 13); mesa(g, '#5f2836', 2, -30, 12, 8); const r = rand(3); for (let i = 0; i < 16; i++) rock(g, '#7d3f30', -16 + r() * 32, .1, -3 - r() * 8, .3 + r() * .7); speckle(g, '#bf6c3a', 21, -20, 20, -4, 6, 60); } },
  mine: { sky: 'cave', ground: '#30304a', build(g) { cave(g, -7, -28, 30); for (const x of [-7, 7]) props(g, x, -2.4, -4.6); for (const z of [1.6, 2.8]) flat(g, solid('#6d6d8f'), 0, z, 60, .14, .04); } },
  city: { sky: 'fire', ground: '#332a40', build(g) { volcano(g, 11, -30, .9); town(g, -7, -34, 0, { seed: 14, lit: '#ff9a3f', dark: '#2c2038' }); speckle(g, '#4a3f5a', 5, -20, 20, -3, 6, 50); } },
  dawn: { sky: 'dawn', ground: '#6d9a56', build(g) { mesa(g, '#8d7aa8', -16, -34, 12, 9); mesa(g, '#a78fb8', 9, -40, 14, 8); flat(g, solid('#c9a878'), 0, .6, 90, 4.4, .02); for (let x = -30; x < 30; x += 3) flat(g, solid('#fff6d0'), x, .6, 1.4, .22, .04); const r = rand(8); for (let i = 0; i < 20; i++) rock(g, '#54803f', -22 + r() * 44, .2, -4 - r() * 14, .6 + r()); } },
};

const sets = {};
function fresh(name, build) { if (!sets[name]) { sets[name] = new THREE.Group(); build(sets[name]); world.add(sets[name]); } return sets[name]; }
function only(...on) { for (const s of Object.values(sets)) s.visible = on.includes(s); }

// The camera backs off just far enough to keep every point in the picture.
function frame(points, yaw, pitch, aspect, pad = 1.04) {
  const f = V3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = V3(Math.cos(yaw), 0, Math.sin(yaw)), u = V3().crossVectors(r, f);
  const ty = Math.tan(cam.fov * Math.PI / 360) / pad, tx = ty * aspect, fit = (axis, t) => { let lo = 1e9, hi = -1e9; for (const p of points) { const a = p.dot(axis), z = p.dot(f); hi = Math.max(hi, a - z * t); lo = Math.min(lo, a + z * t); } return [(hi - lo) / (2 * t), (hi + lo) / 2]; };
  const [dx, cx] = fit(r, tx), [dy, cy] = fit(u, ty), d = Math.max(dx, dy);
  return { at: V3().addScaledVector(r, cx).addScaledVector(u, cy).addScaledVector(f, -d), f, u };
}
function aim({ at, f, u }, roll = 0) {
  cam.position.copy(at); cam.up.copy(u); if (roll) cam.up.applyAxisAngle(f, roll); cam.lookAt(V3().addVectors(at, f));
  for (const m of standing) if (m.parent) m.rotation.y = Math.atan2(-f.x, -f.z) - (m.parent.parent && m.parent.parent.userData.turn || 0);
}
function render(canvas, tall) {
  const box = canvas.getBoundingClientRect(), s = Math.max(1, Math.floor(box.height / tall)), w = Math.max(1, Math.ceil(box.width / s)), h = Math.max(1, Math.ceil(box.height / s));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const have = gl.getSize(new THREE.Vector2()); if (have.x !== w || have.y !== h) gl.setSize(w, h, false);
  gl.render(world, cam); const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(gl.domElement, 0, 0);
}
const aspectOf = canvas => { const b = canvas.getBoundingClientRect(), a = b.width / Math.max(1, b.height); cam.aspect = a; cam.updateProjectionMatrix(); return a; };
function mood(skyName, fog, far, dim = 1) { const t = world.background = sky(skyName), wide = Math.min(1, cam.aspect / 2); t.repeat.x = wide; t.offset.x = (1 - wide) * .2; // cropped, never squashed
  world.backgroundIntensity = dim; world.fog = fog ? new THREE.Fog(fog, far, far * 3.2) : null; sun.intensity = 2.2 * dim; fill.intensity = 1.9 * dim; }

// ---- The race ----
function raceSet(id, n, finish) {
  return fresh(`race-${id}-${n}-${finish}`, g => {
    const R = RACE[id] || RACE.loop; flat(g, solid(R.ground), 25, -20, 320, 200, -.5);
    const tint = new THREE.MeshLambertMaterial({ vertexColors: true, color: R.road, side: THREE.DoubleSide }); tint.color.multiplyScalar(1.8);
    for (let x = -24; x < 80; x += 12) { const t = new THREE.Mesh(models.track, tint); t.scale.set(1.002, .3, n * LANE / 11.6); t.position.set(x, -.3 * SLAB, 0); g.add(t); }
    for (let i = 1; i < n; i++) for (let p = -3; p <= finish + 4; p++) flat(g, glow('#ffffff', .28), X(p) + .8, laneZ(i, n) + LANE / 2, .8, .1);
    for (let p = 0; p <= finish; p++) flat(g, glow('#ffffff', p % 4 ? .1 : .3), X(p) + 1.5, 0, .08, n * LANE);
    const fx = X(finish) + 1.75; for (let i = 0; i < n * 3; i++) for (let k = 0; k < 3; k++) flat(g, solid((i + k) % 2 ? '#f6f0e4' : '#1a1420'), fx + k * .55, (i - n * 1.5 + .5) * LANE / 3, .55, LANE / 3, .03);
    for (const z of [-1, 1]) box(g, '#c94b3f', fx + 2.6, 0, z * (n * LANE / 2 + .9), .45, 5.4, .45);
    for (let i = 0; i < 14; i++) for (let k = 0; k < 2; k++) box(g, (i + k) % 2 ? '#f6f0e4' : '#1a1420', fx + 2.6, 5.3 + k * .6, (i - 6.5) * (n * LANE + 1.8) / 14, .3, .6, (n * LANE + 1.8) / 14);
    R.build(g);
  });
}
const SLAB = .6; // how thick the track piece is before scaling
// What the road is like this turn covers the whole track.
const KIND = {
  scree(g) { const r = rand(71); for (let i = 0; i < 170; i++) rock(g, r() < .5 ? '#a79fb5' : '#d8d2e2', -14 + r() * 70, .08, (r() - .5) * 12.6, .12 + r() * .24); },
  slime(g) { const r = rand(71); for (let i = 0; i < 60; i++) { const x = -14 + r() * 70, z = (r() - .5) * 11.4, s = 1.6 + r() * 2; for (const [c, k, y] of [['#2f7a2f', 1.15, .05], ['#6fdc4c', 1, .07]]) { const m = new THREE.Mesh(geos.blob ||= new THREE.CircleGeometry(.5, 9).rotateX(-Math.PI / 2), glow(c)); m.position.set(x, y, z); m.scale.set(s * k, 1, s * k * .55); g.add(m); } flat(g, glow('#d2ffa8'), x - s * .15, z - s * .1, s * .25, .1, .09); } },
  hill(g) { for (let x = -12; x < 56; x += 4.8) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const m = flat(g, glow('#ffcf3f', .8), x, laneZ(i, 6) + s * .3, .95, .2, .05); m.rotation.y = s * .75; } },
  wind(g) { const r = rand(71); for (let i = 0; i < 80; i++) box(g, glow('#ffffff', .42), -14 + r() * 70, .5 + r() * 4, (r() - .5) * 15, 2 + r() * 5, .06, .06); },
  tunnel(g) { for (let x = -12; x < 60; x += 9.6) { const a = new THREE.Mesh(geos.arch ||= new THREE.TorusGeometry(7.6, .42, 5, 14, Math.PI * .56).rotateY(Math.PI / 2), solid('#6b5f86')); a.position.x = x; g.add(a); box(g, glow('#ffcf3f'), x, 6.5, -2, .5, .5, .5); flat(g, glow('#ffcf3f', .16), x, 0, 4.5, 12.6, .045); } },
};
const cars = {}, extras = {};
const once = (name, make) => { if (!extras[name]) { extras[name] = make(); world.add(extras[name]); } extras[name].visible = true; return extras[name]; };
const hideMoving = () => { for (const o of [...Object.values(cars), ...Object.values(extras)]) o.visible = false; };
// view: { race, cars: [{id,pos}], finish, kind, ghost, rider, loud, beast: {lane,pos,lift}, zoom, birds: [{from,to,k}], bump }
export function drawRace(canvas, v) {
  const n = v.cars.length, aspect = aspectOf(canvas), R = RACE[v.race] || RACE.loop, dark = v.kind === 'tunnel';
  const set = raceSet(v.race, n, v.finish), kind = KIND[v.kind] ? fresh(`kind-${v.kind}`, KIND[v.kind]) : null; only(set, kind); if (kind) kind.scale.z = n / 6;
  hideMoving(); mood(R.sky, dark ? '#0b0914' : R.fog, dark ? 34 : 60, dark ? .5 : 1);
  const at = {};
  v.cars.forEach((c, i) => {
    const riders = c.id === 'you' && v.rider ? ['you', v.rider] : [c.id], key = riders.join('+');
    if (!cars[key]) { cars[key] = kart(c.id, riders); world.add(cars[key]); }
    const k = cars[key], b = k.userData.body; k.visible = true; k.position.set(X(c.pos), 0, laneZ(i, n)); at[c.id] = k.position;
    const hop = v.bump ? Math.floor(c.pos * 3 + i) & 1 : 0; b.position.y = hop * .1; b.rotation.z = hop * .05;
  });
  const me = at.you;
  const arrow = once('arrow', () => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.ConeGeometry(.32, .6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffcf3f', depthTest: false, transparent: true })); m.renderOrder = 9; g.add(m); return g; }); arrow.position.set(me.x - .2, 2.75, me.z); arrow.visible = !v.beast && !v.chase;
  if (v.loud && at[v.loud]) once('loud', () => { const m = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.8, 20).rotateX(-Math.PI / 2), glow('#ff5a45')); m.scale.set(1.2, 1, .66); return m; }).position.set(at[v.loud].x, .08, at[v.loud].z);
  if (v.ghost != null) once('ghost', () => { const g = new THREE.Group(), c = glow('#ffcf3f'); for (const s of [-1, 1]) { flat(g, c, 0, s * .92, 3.4, .14, .09); flat(g, c, s * 1.65, 0, .14, 1.9, .09); } flat(g, glow('#ffcf3f', .25), 0, 0, 3.3, 1.8, .08); return g; }).position.set(X(v.ghost), 0, me.z);
  (v.birds || []).forEach((f, i) => { const b = once(`bird${i}`, () => { const g = new THREE.Group(); g.add(picture('hen', 14, 12, c => chicken(c, 2, 6, 0))); return g; }); b.position.lerpVectors(at[f.from], at[f.to], f.k); b.position.y = 1.2 + Math.sin(f.k * Math.PI) * 2.6; b.rotation.z = Math.sin(f.k * 25) * .2; });
  if (v.beast) { const b = once('beast', () => { const g = new THREE.Group(), s = sprite('manticore'); s.scale.setScalar(1.25); g.add(s); return g; }); b.position.set(X(v.beast.pos) + 1.4, v.beast.lift * PX * 1.6, laneZ(v.beast.lane, n) + .25); }
  // Everyone is always in the picture, with room ahead for your fastest move.
  const p = v.cars.map(c => c.pos), you = v.cars.find(c => c.id === 'you').pos, lo = Math.min(...p), hi = Math.min(v.finish + 2, Math.max(lo + 8, ...p, you + 5)), pts = [];
  v.cars.forEach((c, i) => { for (const dx of [-2, 1.9]) pts.push(V3(X(c.pos) + dx, -.2, laneZ(i, n)), V3(X(c.pos) + dx, 2.5, laneZ(i, n))); });
  pts.push(V3(X(you), -.2, 6.4), V3(X(hi) + 1.7, 0, me.z), V3(X(hi - 8) - 2, 0, 0), V3(X((lo + hi) / 2), aspect > 1.5 ? 4.6 : 3, BACK));
  if (v.chase) {
    const b = once('chaser', () => { const g = new THREE.Group(), m = sprite('manticore'); m.scale.set(-1.25, 1.25, 1.25); g.add(m); return g; }), z = laneZ(v.chase.lane, n);
    b.position.set(X(v.chase.pos), v.chase.lift * PX, z); pts.push(V3(X(v.chase.pos) - 2, 0, z), V3(X(v.chase.pos), 5, z), V3(X(lo), 10.5, BACK));
  }
  const yaw = aspect > 1.5 ? .3 : .6, pitch = v.chase ? aspect < 1 ? .52 : .24 : aspect > 1.5 ? .4 : .55, wide = frame(pts, yaw, pitch, aspect);
  if (v.zoom && v.beast) {
    const c = V3(at[v.cars[v.beast.lane].id].x + 1, 0, laneZ(v.beast.lane, n)), near = frame([-1, 1].flatMap(a => [0, 3.2].map(y => V3(c.x + a * 5.5, y, c.z))), yaw - .1, pitch * .62, aspect), z = v.zoom * .85;
    wide.at.lerp(near.at, z); wide.f.lerp(near.f, z).normalize(); wide.u.lerp(near.u, z).normalize();
  }
  aim(wide, v.kind === 'hill' ? .05 : 0); render(canvas, 215);
}

// ---- The title: a race that never ends, with the manticore bounding after it ----
const SHOTS = [['loop', 18], ['valley', 24], ['market', 22], ['road', 28]], SHOT = 11000;
export function drawTitle(canvas, ms) {
  const [race, finish] = SHOTS[Math.floor(ms / SHOT) % SHOTS.length], k = ms % SHOT / SHOT, s = ms / 1000, lead = 5 + k * 9;
  const cars = ['you', 'ghoul', 'lich', 'kob1', 'kob2', 'imp'].map((id, i) => ({ id, pos: lead + [1.4, 3.4, -1.2, 4.6, .4, 2.6][i] + Math.sin(s * (.5 + i * .07) + i * 2) * .7 }));
  drawRace(canvas, { race, finish, kind: 'open', cars, bump: true, chase: { pos: lead - 4.6 + Math.sin(s * .8) * .5, lift: Math.abs(Math.sin(s * 3.2)) * 14, lane: 2 } });
  const fade = Math.max(0, 1 - Math.min(k, 1 - k) * 22); if (fade) { const g = canvas.getContext('2d'); g.fillStyle = `rgba(23,19,31,${fade})`; g.fillRect(0, 0, canvas.width, canvas.height); }
}

// ---- Story scenes ----
export function drawScene(canvas, { place, who = [], ride = null, beast = false, track = false }) {
  const aspect = aspectOf(canvas), P = PLACE[place];
  const set = fresh(`place-${place}`, g => { flat(g, solid(P.ground), 0, -30, 300, 120, 0); P.build(g); });
  const deck = track ? fresh('deck', g => { for (let x = -36; x <= 36; x += 12) { const t = model('track'); t.scale.set(1.002, .4, .42); t.position.set(x, -.4 * SLAB + .06, .2); g.add(t); } const l = model('loop'); l.position.set(-7.4, 0, -5); l.scale.setScalar(.82); g.add(l); }) : null;
  const key = `cast-${who.join()}-${ride || ''}-${beast}`, half = Math.max(who.length * 1.75, ride && beast ? 6 : 3.4);
  const cast = fresh(key, g => {
    who.forEach((p, i) => { const s = sprite(`${p}-front`), x = (i - (who.length - 1) / 2) * 3.5; s.position.set(x, .08, .9); shadow(g, x, .9, 2.1, .9); g.add(s); });
    if (ride) { const k = kart('you', ride); k.position.set(beast ? -3.6 : 0, .06, 1); k.rotation.y = k.userData.turn = .22; g.add(k); }
    if (beast) { const s = sprite('manticore'); const x = ride ? 3.8 : 0; s.scale.setScalar(1.35); s.position.set(x, 0, .4); shadow(g, x, .4, 4, 1.3); g.add(s); }
  });
  only(set, deck, cast); hideMoving(); mood(P.sky, null, 0);
  aim(frame([-1, 1].flatMap(s => [V3(s * half, -.9, 1.5), V3(s * half, 5.4, 0)]), .0, .13, aspect)); render(canvas, 215);
}
