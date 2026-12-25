// Launches the game from a real copy of the Switch Game Hub, as a player would, in a hidden browser.
// node tools/check-hub.cjs [hub folder] [screenshot folder] [folder whose node_modules has playwright]
'use strict';
const fs = require('fs'), http = require('http'), path = require('path'), { createRequire } = require('module');
const hubDir = path.resolve(process.argv[2] || path.join(__dirname, '../../switch')), shots = process.argv[3], game = path.resolve(__dirname, '..');
const { chromium } = createRequire(path.resolve(process.argv[4] || path.join(__dirname, '../../switch'), 'x.js'))('playwright');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
// The hub at /switch/ and the game at /scree/, as on GitHub Pages. Only here, the game counts as listed.
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const send = (type, data) => { r.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); r.end(data); };
  if (p === '/switch/catalogue-index.json') return send(types['.json'], '[{"id":"scree","path":"/scree/"}]');
  if (p === '/scree/hub.config.json') { const m = JSON.parse(fs.readFileSync(path.join(game, 'hub.config.json'))); m.hubs.switch = true; return send(types['.json'], JSON.stringify(m)); }
  const root = p.startsWith('/switch/') ? hubDir : p.startsWith('/scree/') ? game : null, f = root && path.join(root, p.replace(/^\/[^/]+\//, ''));
  if (!f || !f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  send(types[path.extname(f)] || 'application/octet-stream', fs.readFileSync(f));
});
(async () => {
  await new Promise(d => server.listen(8159, d)); const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, `hub-${n}.png`) }); };
    page.on('pageerror', e => fails.push(e.message));
    await page.goto('http://localhost:8159/switch/'); const card = page.locator('button', { hasText: 'Scree!' }).first(); await card.waitFor({ timeout: 8000 }); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot('card');
    const start = async () => { // opens the card, then presses Play on the hub's page about the game, if it has one
      await card.evaluate(e => e.click()); for (let i = 0; i < 40; i++) { const f = page.frames().find(f => /\/scree\//.test(f.url())); if (f) { await f.waitForSelector('#menu button'); await page.waitForTimeout(300); return f; } const play = page.locator('button:visible', { hasText: /^(Play|Start)/ }).first(); if (await play.count()) { if (i === 2) await shot('about'); if (i > 2) await play.click(); } await page.waitForTimeout(100); }
      throw new Error('the hub did not open the game');
    };
    let f = await start(); const id = new URL(f.url()).searchParams.get('hubProfile'); ok(/^[0-9a-f]{32}$/.test(id || ''), 'no player id was passed'); await shot('title');
    const labels = () => f.evaluate(() => [...document.querySelectorAll('#menu button b')].map(b => b.textContent));
    const tap = async re => { await f.waitForFunction(s => [...document.querySelectorAll('#menu button')].some(b => !b.disabled && new RegExp(s).test(b.textContent)), re.source); await f.evaluate(s => [...document.querySelectorAll('#menu button')].find(b => new RegExp(s).test(b.textContent)).click(), re.source); await page.waitForTimeout(120); };
    ok((await labels()).includes('Exit game'), 'no Exit button on the title screen');
    for (const r of [/^New season/, /^Gentle/, /^Carry on/, /^Carry on/, /^Carry on/, /^Skip/, /^Start/, /^Drive/]) await tap(r);
    await f.waitForFunction(() => [...document.querySelectorAll('#menu button')].some(b => !b.disabled)); await shot('race');
    const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => /scree/.test(k))); ok(keys.length > 0 && keys.every(k => k.startsWith(`switch-hub-save-v1:${id}:scree:`)), `saves are in the wrong place: ${keys}`);
    // The hub's settings, sent the way the hub sends them.
    const send = (type, settings) => page.evaluate(([t, s]) => document.querySelector('iframe').contentWindow.postMessage({ type: t, settings: s }, location.origin), [type, settings]);
    await send('switch-hub-display-settings-changed', { highContrast: true, largeText: true, reducedMotion: true, highlight: 'cyan' }); await page.waitForTimeout(250); await shot('large-contrast');
    ok(await f.evaluate(() => document.body.classList.contains('contrast') && document.body.classList.contains('large') && document.getElementById('menu').style.getPropertyValue('--mark') === '#5fe9ff'), 'display settings were not used');
    const cut = await f.evaluate(() => { const out = [...document.querySelectorAll('#menu button,.lane,#words,#road div,h1')].filter(e => e.getClientRects().length && (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 2)).map(e => e.textContent.slice(0, 40)); if (document.documentElement.scrollHeight > innerHeight + 1) out.push('page scrolls'); const h = document.getElementById('raceArt').getBoundingClientRect().height; if (h < 90) out.push(`picture ${h} high`); return out; }); ok(!cut.length, `large text does not fit: ${cut}`);
    await send('narbe-scan-settings-changed', { autoScan: true, scanInterval: 1000 }); await page.waitForTimeout(100); ok(/Wait for the highlight, then press your switch to choose|Parked|Paused/.test(await f.textContent('#help')), 'one-switch scanning from the hub was not used');
    await send('narbe-scan-settings-changed', { autoScan: false }); await page.waitForTimeout(100);
    for (const r of [/^More/, /^Leave/, /^Exit game/]) await tap(r);
    await page.waitForTimeout(500); ok(!page.frames().some(x => /\/scree\//.test(x.url())), 'Exit did not go back to the hub'); await shot('back');
    await page.reload(); await card.waitFor(); f = await start(); ok((await labels())[0] === 'Carry on', 'the season was not kept for this player');
    // Players with their own switches: the words must name switch roles independently of their key mapping, and pressing it must work.
    await Promise.all([
      ['keys', { autoScan: false, nextKey: 'KeyF', selectKey: 'KeyJ', highlight: 'cyan' }, /^Next switch moves\. Select switch chooses\. Hold Next switch to go back\.$/, /^Next switch moves the cyan highlight\. Select switch chooses\. Hold Next switch/],
      ['clicks', { autoScan: false, nextKey: 'MouseLeft', selectKey: 'MouseRight' }, /^Next switch moves\. Select switch chooses\. Hold Next switch to go back\.$/, /^Next switch moves the yellow highlight\. Select switch chooses/],
      ['one key', { nextKey: 'KeyF', selectKey: 'KeyJ', autoScan: true, scanInterval: 5000 }, /^Wait for the highlight, then press your switch to choose\.$/, /moves by itself\. When it is on what you want, press your switch/],
      ['no pause', { autoScan: true, scanInterval: 5000, spaceBrake: false }, /^Wait for the highlight, then press your switch to choose\.$/, /press your switch\. There is never/],
      ['parked', { autoScan: true, scanInterval: 5000, parking: 'auto', selectKey: 'KeyJ', nextKey: 'KeyF' }, /^Parked\. Press your switch to start scanning\.$/, /^Press your switch to start the yellow highlight moving/],
    ].map(async ([name, prefs, help, lesson]) => {
      const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => fails.push(`${name}: ${e.message}`));
      await p.addInitScript(v => { if (!localStorage.getItem('switch-hub-v1')) localStorage.setItem('switch-hub-v1', v); }, JSON.stringify(prefs));
      await p.goto('http://localhost:8159/switch/'); const c = p.locator('button', { hasText: 'Scree!' }).first(); await c.waitFor({ timeout: 15000 }); await c.evaluate(e => e.click());
      let g; for (let i = 0; i < 100 && !g; i++) { g = p.frames().find(x => /\/scree\//.test(x.url())); if (!g) { const b = p.locator('button:visible', { hasText: /^(Play|Start)/ }).first(); if (await b.count()) await b.evaluate(e => e.click()); await p.waitForTimeout(100); } }
      await g.waitForSelector('#menu button'); await p.waitForTimeout(500); const h = await g.textContent('#help'); ok(help.test(h), `${name}: the help line says "${h}"`);
      if (name === 'keys' || name === 'clicks') {
        const at = () => g.evaluate(() => document.querySelector('#menu .sel b')?.textContent), next = () => name === 'keys' ? p.keyboard.press('f', { delay: 20 }) : p.mouse.click(640, 300, { delay: 20 }), pick = () => name === 'keys' ? p.keyboard.press('j', { delay: 20 }) : p.mouse.click(640, 300, { button: 'right', delay: 20 });
        for (let i = 0; i < 6 && await at() !== 'How to play'; i++) { await next(); await p.waitForTimeout(260); } ok(await at() === 'How to play', `${name}: the player's own switch did not move the highlight`); await pick();
      } else await g.evaluate(() => document.querySelector('#menu [data-id=how]').click());
      await p.waitForTimeout(400); const t = await g.textContent('#text'); ok(lesson.test(t), `${name}: the lesson says "${t}"`); if (shots) await p.screenshot({ path: path.join(shots, `hub-switch-${name.replace(' ', '-')}.png`) }); await p.context().close();
    }));
  } catch (e) { fails.push(e.message.slice(0, 400)); } finally { await browser.close(); server.close(); }
  console.log(fails.length ? `FAILED\n- ${fails.join('\n- ')}` : 'All hub checks passed'); process.exitCode = fails.length ? 1 : 0;
})();
