// Plays whole seasons in a real (hidden) browser with switch presses only, at several sizes, side by side.
// node tools/check-browser.cjs [screenshot folder] [folder whose node_modules has playwright and axe-core]
'use strict';
const path = require('path'), { spawn } = require('child_process'), { createRequire } = require('module');
const from = createRequire(path.resolve(process.argv[3] || path.join(__dirname, '../../switch'), 'x.js'));
const { chromium } = from('playwright'), axe = from.resolve('axe-core/axe.min.js'), shots = process.argv[2];
const GPU = ['--ignore-gpu-blocklist', '--enable-gpu']; // draw with the graphics card when there is one
const PORT = 8158, URL = `http://localhost:${PORT}/`, failures = new Set(), report = [];
const ok = (c, m) => { if (!c) failures.add(m); };

async function open(browser, name, [width, height], motion = false, prefs = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: motion ? 'no-preference' : 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', e => failures.add(`${name}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') failures.add(`${name}: ${m.text()}`); });
  await page.goto(URL); await page.evaluate(p => localStorage.setItem('scree-prefs', JSON.stringify(p)), prefs); await page.reload();
  await page.waitForSelector('#menu button');
  page.shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, `${name}-${n}.png`) }); };
  return page;
}
const state = page => page.evaluate(() => {
  const bad = [], t = document.getElementById('title').textContent;
  if (document.documentElement.scrollHeight > innerHeight + 1) bad.push(`${t}: page scrolls`);
  const seen = e => e.getClientRects().length;
  for (const e of document.querySelectorAll('#menu button,.lane,#words,#road div,.top b,h1')) if (seen(e) && (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 2)) bad.push(`${t}: clipped "${e.textContent.trim().slice(0, 45)}"`);
  const art = document.querySelector('#race:not([hidden]) canvas,#scene:not([hidden]) canvas').getBoundingClientRect(); const cv = [...document.querySelectorAll('canvas')].find(seen), sx = art.width / cv.width, sy = art.height / cv.height; if (Math.abs(sx / sy - 1) > .06) bad.push(`${t}: picture stretched ${sx.toFixed(2)} by ${sy.toFixed(2)}`);
  const wide = document.createRange(); wide.selectNodeContents(document.getElementById('title')); if (wide.getBoundingClientRect().right > innerWidth - 4) bad.push(`${t}: title runs off the screen`);
  if (art.height < 90) bad.push(`${t}: picture only ${Math.round(art.height)} high`);
  return { t, bad, text: document.getElementById('text').textContent, sel: [...document.querySelectorAll('#menu button')].findIndex(b => b.classList.contains('sel')),
    items: [...document.querySelectorAll('#menu button')].map((b, i) => ({ i, off: b.disabled, label: b.querySelector('b').textContent, all: b.textContent })) };
});
async function settled(page) { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r)))); // let the layout finish
  await page.waitForFunction(() => [...document.querySelectorAll('#menu button')].some(b => !b.disabled), null, { timeout: 8000 }); return state(page); }
async function press(page, name, s, want) {
  let n = 0;
  while ((await page.evaluate(() => document.querySelector('#menu button.sel')?.dataset.id)) !== (await page.evaluate(i => document.querySelectorAll('#menu button')[i].dataset.id, want.i))) { await page.keyboard.press('Space', { delay: 5 }); await page.waitForTimeout(55); if (++n > 15) throw new Error(`${name}: cannot reach ${want.label}`); }
  await page.keyboard.press('Enter', { delay: 5 }); await page.waitForTimeout(55); return n + 1;
}
async function season(browser, name, size, level, greedy, end) {
  const flat = name === 'greedy', page = await open(browser, name, size, false, { flat }); // one season in the flat pictures
  ok(await page.evaluate(() => document.getElementById('game').classList.contains('flat')) === flat, `${name}: wrong kind of pictures`); let presses = 0, racing = 0, shotOf = {};
  for (let k = 0; k < 400; k++) {
    const s = await settled(page), on = s.items.filter(x => !x.off); s.bad.forEach(b => failures.add(`${name}: ${b}`));
    const key = on.some(x => x.label === 'More') ? `race-${s.t}` + (/^Practice/.test(s.t) ? on.length + s.text.slice(0, 12) : '') : s.t; if (!shotOf[key]) { shotOf[key] = 1; await page.shot(String(Object.keys(shotOf).length).padStart(2, '0')); }
    if (on[0].label === 'The end') { report.push(`${name}: "${s.t}" in ${presses} presses, ${racing} of them racing`); await press(page, name, s, on[0]); break; }
    const f = re => on.find(x => re.test(x.label)); let w;
    if (f(/^More$/)) { const safe = on.filter(x => !/YOU/.test(x.all)); w = [/^Floor/, /^Drive/, /^Chicken/, /^Creep/].map(r => safe.find(x => r.test(x.label))).find(Boolean) || on[0]; const n = await press(page, name, s, w); presses += n; racing += n; continue; }
    w = f(name === 'large' ? /^Skip/ : /^Practice lap$/) || f(/^The kart$/) || f(/^Got it$/) || f(greedy ? /Take the job|Let her/ : /Refuse|Tell her/) || f(new RegExp(`^${level}`)) || f(end) || f(greedy ? /Muffler|coop/ : /medicine/) || f(/Pay the King lots/) || f(/^Pay the King$/) || f(/New season|Carry on|Start|Go to|Keep driving/) || on[0];
    presses += await press(page, name, s, w);
  }
  const s = await settled(page); ok(/Endings found: 1/.test(s.text), `${name}: ending was not recorded (${s.text})`);
  await page.context().close();
}
// A computer that cannot do 3D must get the flat pictures and still play.
async function without3D(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }), page = await ctx.newPage();
  page.on('pageerror', e => failures.add(`no 3D: ${e.message}`));
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); }; });
  await page.goto(URL); await page.waitForSelector('#menu button');
  for (const r of [/New/, /Gentle/, /Carry/, /Carry/, /Carry/, /Skip/, /Start/, /Drive/]) { const s = await settled(page); s.bad.forEach(b => failures.add(`no 3D: ${b}`)); await press(page, 'no 3D', s, s.items.find(x => r.test(x.label))); }
  await settled(page); ok(await page.evaluate(() => document.getElementById('game').classList.contains('flat') && document.querySelectorAll('.lane').length === 6), 'no 3D: flat race did not show'); await ctx.close();
}
async function oneSwitch(browser) {
  const page = await open(browser, 'one-switch', [1280, 720], false, { scan: { mode: 'auto', interval: 1000 } });
  const at = () => document.querySelectorAll('#menu button.sel').length && [...document.querySelectorAll('#menu button')].findIndex(b => b.classList.contains('sel')) + 1;
  const a = await (await page.waitForFunction(at)).jsonValue() - 1, t0 = Date.now(); const b = await (await page.waitForFunction(was => { const i = [...document.querySelectorAll('#menu button')].findIndex(b => b.classList.contains('sel')); return i !== was && i + 1; }, a)).jsonValue() - 1;
  ok(b === a + 1 && Date.now() - t0 < 2500, `one-switch: highlight went ${a} then ${b}`);
  await page.keyboard.press('Space', { delay: 30 }); await page.waitForTimeout(1500); ok((await state(page)).sel === b, 'one-switch: Space did not pause'); await page.shot('paused');
  await page.keyboard.press('Space', { delay: 30 }); await page.waitForTimeout(1300); ok((await state(page)).sel !== b, 'one-switch: Space did not resume');
  await page.context().close();
}
// Someone playing by touch is told to tap, until they press a switch.
async function byTouch(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), page = await ctx.newPage(); page.on('pageerror', e => failures.add(`touch: ${e.message}`));
  await page.goto(URL); await page.waitForSelector('#menu button'); const help = () => page.textContent('#help'); ok(await help() === 'Tap what you want.', `touch: the help line says "${await help()}"`);
  await page.locator('#menu [data-id=how]').tap(); await page.waitForTimeout(150); ok(/^Tap what you want\./.test(await page.textContent('#text')), 'touch: the lesson does not say to tap'); if (shots) await page.screenshot({ path: path.join(shots, 'touch-lesson.png') });
  await page.keyboard.press('Space', { delay: 5 }); ok(/^Next switch moves/.test(await help()) && /^Next switch moves/.test(await page.textContent('#text')), 'touch: the words did not change for a switch'); await ctx.close();
}
// Each practice turn must show its own lesson, still there after the highlight has moved.
async function lessons(browser, bucket) { // straight to the kart, or a wrong answer first
  const page = await open(browser, 'lessons', [1280, 720]), go = async re => { const s = await settled(page); return press(page, 'lessons', s, s.items.find(x => re.test(x.label))); };
  await go(/How to play/); if (bucket) { await go(/bucket/); await page.keyboard.press('Space', { delay: 5 }); ok(/That's a bucket/.test((await settled(page)).text), 'lessons: the bucket answer is missing'); } await go(/The kart/);
  const { TURNS } = await import(require('url').pathToFileURL(path.join(__dirname, '../js/lesson.mjs')).href);
  for (const t of TURNS.slice(0, 5)) { await settled(page); await page.keyboard.press('Space', { delay: 5 }); await page.waitForTimeout(80); const s = await settled(page); ok(s.text.startsWith(t.text), `lessons: expected "${t.text.slice(0, 40)}" but it says "${s.text.slice(0, 60)}"`); await go(t.only ? new RegExp(`^${{ drive: 'Drive', floor: 'Floor', creep: 'Creep' }[t.only]}`) : t === TURNS[3] ? /^Drive/ : /^Creep/); }
  await page.context().close();
}
async function motion(browser) {
  const page = await open(browser, 'motion', [1280, 720], true);
  const go = async re => { const s = await settled(page); return press(page, 'motion', s, s.items.find(x => re.test(x.label))); };
  // The title moves, but holds still when motion is reduced; and it passes the accessibility check.
  const moves = p => p.evaluate(async () => { const c = document.getElementById('sceneArt'), look = () => c.toDataURL(), a = look(); await new Promise(r => setTimeout(r, 500)); return a !== look(); });
  await settled(page); ok(await moves(page), 'title: the picture does not move'); await page.shot('title');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await settled(page); ok(!(await moves(page)), 'title: moves when motion is reduced'); await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.reload(); await settled(page);
  await page.addScriptTag({ path: axe }); (await page.evaluate(() => axe.run(document))).violations.forEach(v => failures.add(`axe title: ${v.id} ${v.nodes[0].html.slice(0, 80)}`));
  for (const r of [/New/, /Wild/, /Carry/, /Carry/, /Carry/, /Skip/, /Start/]) await go(r);
  await go(/Floor/); await page.waitForTimeout(250); await page.shot('moving');
  // Leaving mid-turn and coming back must keep the turn that was chosen.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('scree-run')).race.leg); ok(saved === 1, `motion: saved leg ${saved}`);
  await page.reload(); await go(/Carry on/); ok(/Back in the race/.test((await settled(page)).text), 'motion: did not come back to the race');
  await go(/Floor/); const marked = await (await page.waitForFunction(() => /Here it comes/.test(document.getElementById('text').textContent) && document.querySelector('.lane.loud b').textContent)).jsonValue(); // read at once, before the next turn starts
  await page.waitForTimeout(430); await page.shot('pounce'); // Whoever is marked loudest must be the one it grabs.
  await page.waitForFunction(() => /grabbed/.test(document.getElementById('text').textContent)); const news = await page.textContent('#text');
  ok(new RegExp(`grabbed (the )?${marked}!`, 'i').test(news), `motion: ${marked} was marked loudest, but: ${news}`); await page.waitForTimeout(400); await page.shot('drag');
  const distances = await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('scree-run')).race;
    return r.cars.map(c => ({ left: Math.max(0, r.t.finish - c.pos),
      shown: document.querySelector('.lane.' + c.id + ' .distance').textContent }));
  });
  ok(distances.every(d => d.shown === d.left + ' left'), 'race: remaining distances do not match settled race state');
  await go(/More/); await go(/Hear the race/);
  const heard = await page.textContent('#text');
  ok(distances.every(d => heard.includes(d.left + ' spaces to finish')), 'Hear the race: missing racer distance');
  await page.shot('hear'); await go(/Know your/); const s = await settled(page); s.bad.forEach(b => failures.add(`motion: ${b}`)); await page.shot('who');
  await go(/Settings/); await go(/Speech/); ok(/Speech: on/.test((await settled(page)).items.map(x => x.label).join()), 'motion: speech did not turn on'); await page.shot('settings');
  await go(/3D pictures/); ok(await page.evaluate(() => document.getElementById('game').classList.contains('flat')), 'motion: pictures did not turn flat'); await go(/Flat pictures/); ok(!(await page.evaluate(() => document.getElementById('game').classList.contains('flat'))), 'motion: pictures did not turn 3D');
  await go(/Credits/); ok(/Forgotten Runes/.test(await page.textContent('#text')), 'credits: characters missing'); await page.shot('credits1');
  await go(/Carry on/); ok(/Zsky.*CC BY 4\.0/.test(await page.textContent('#text')), 'credits: karts missing'); await page.shot('credits2'); await go(/Back/);
  await page.addScriptTag({ path: axe }); const r = await page.evaluate(() => axe.run(document)); r.violations.forEach(v => failures.add(`axe: ${v.id} ${v.nodes[0].html.slice(0, 80)}`));
  await go(/Done/); await settled(page); const q = await page.evaluate(() => axe.run(document)); q.violations.forEach(v => failures.add(`axe race: ${v.id} ${v.nodes[0].html.slice(0, 80)}`));
  await page.context().close();
}
(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.cjs'), PORT], { stdio: 'ignore' }); let browser;
  try {
    await new Promise(r => setTimeout(r, 500)); browser = await chromium.launch({ args: GPU }).catch(() => chromium.launch({ channel: 'chrome', args: GPU })); // installed Chrome, hidden, with a throwaway profile
    // Two groups, one after the other, so slow computers are not asked to draw every game at once. PART=short or PART=seasons runs one group.
    const groups = { short: () => [oneSwitch(browser), lessons(browser, true), lessons(browser, false), byTouch(browser), motion(browser), without3D(browser)], seasons: () => [season(browser, 'kind', [1280, 720], 'Wild', false, /Keep driving/), season(browser, 'greedy', [1024, 640], 'Gentle', true, /Take the King's chair|Go home/), season(browser, 'phone', [390, 844], 'Gentle', false, /Go home/), season(browser, 'large', [1920, 1080], 'Gentle', false, /Take the King's chair/)] };
    for (const [name, jobs] of Object.entries(groups)) if (!process.env.PART || process.env.PART === name) for (const r of await Promise.allSettled(jobs())) if (r.status === 'rejected') failures.add(String(r.reason.message).slice(0, 300));
  } finally { if (browser) await browser.close(); server.kill(); }
  console.log(report.join('\n')); console.log(failures.size ? `FAILED\n- ${[...failures].join('\n- ')}` : 'All browser checks passed'); process.exitCode = failures.size ? 1 : 0;
})();
