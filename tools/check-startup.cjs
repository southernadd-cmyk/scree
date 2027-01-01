// Exercise actual title readiness and optional 3D failure recovery.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const PORT = 8161, URL = 'http://127.0.0.1:' + PORT + '/';
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const packaged = process.env.SCREE_SITE_ROOT === 'site';
  const manifest = packaged ? JSON.parse(readFileSync(path.join(__dirname, '../site/startup-assets.json'), 'utf8')) : null;
  const renderer = manifest ? path.basename(manifest.renderer) : 'three.module.min.js';
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.cjs'), PORT], { stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 50; i++) {
      if (await fetch(URL).then(r => r.ok).catch(() => false)) break;
      await pause(100);
    }
    browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(process.env.SCREE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.SCREE_CHROMIUM_EXECUTABLE } : {}) });
    for (const kind of ['parallel', 'missing-model', 'truncated-model', 'no-webgl']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage(), errors = [], starts = new Set(), requested = new Set();
      page.on('request', r => requested.add(new globalThis.URL(r.url()).pathname));
      page.on('pageerror', e => errors.push(e.message));
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      try {
        if (kind === 'parallel') {
          for (const file of [renderer, 'models.bin']) {
            await page.route('**/' + file, async route => { starts.add(file); await gate; await route.continue(); });
          }
        } else if (kind === 'missing-model' || kind === 'truncated-model') {
          await page.route('**/models.bin', route => route.fulfill({ status: kind === 'missing-model' ? 503 : 200, body: 'not a packed model' }));
        } else {
          await page.addInitScript(() => {
            const get = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(kind, ...args) { return /webgl/.test(kind) ? null : get.call(this, kind, ...args); };
          });
        }
        await page.goto(URL, { waitUntil: 'commit' });
        if (kind === 'parallel') {
          for (let i = 0; i < 200 && starts.size < 2; i++) await pause(100);
          assert.equal(starts.size, 2, 'model and renderer must be requested before either completes');
          assert.equal(await page.locator('#menu button').count(), 0, 'no choices before full title artwork is ready');
          release();
        }
        await page.locator('#menu [data-id=new]:enabled').waitFor({ timeout: 30000 });
        const art = await page.evaluate(() => {
          const c = document.getElementById('sceneArt');
          return c.width > 0 && c.height > 0 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x, i) => i % 4 === 3 && x !== 0);
        });
        assert.ok(art, 'title has real rendered artwork');
        if (manifest && kind === 'parallel') {
          for (const file of [manifest.helper, ...manifest.chunks]) assert.ok(requested.has('/' + file), 'missing actual packaged startup asset ' + file);
          for (const old of ['/js/game.mjs', '/js/art3d.mjs', '/vendor/three/three.module.min.js']) assert.ok(!requested.has(old), 'unbundled startup resource requested: ' + old);
        }
        assert.equal(await page.locator('#game').evaluate(el => el.classList.contains('flat')), kind !== 'parallel');
        assert.equal(await page.locator('#title').textContent(), 'Scree!');
        await page.locator('#menu [data-id=new]').click();
        await page.getByRole('button', { name: /^Gentle/i }).waitFor();
        assert.deepEqual(errors, [], kind + ' must not cause uncaught errors');
        console.log(kind + ': correct title art, ready menu and new season');
      } finally { release(); await ctx.close(); }
    }
  } finally { if (browser) await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
