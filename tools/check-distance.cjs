// Focused smoke test for the distance readout on the real standalone game.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const PORT = 8159, URL = 'http://127.0.0.1:' + PORT + '/';
const pause = ms => new Promise(r => setTimeout(r, ms));

async function choose(page, id) {
  await page.locator('#menu [data-id="' + id + '"]:enabled').waitFor();
  for (let n = 0; n < 10; n++) {
    if (await page.locator('#menu .sel').getAttribute('data-id', { timeout: 150 }).catch(() => null) === id) {
      await page.keyboard.press('Enter', { delay: 20 });
      await page.waitForTimeout(90);
      return;
    }
    await page.keyboard.press('Space', { delay: 20 });
    await page.waitForTimeout(80);
  }
  throw new Error('Could not select ' + id);
}

async function check(page, race) {
  for (const c of race.cars) {
    const left = Math.max(0, race.t.finish - c.pos);
    const label = page.locator('.lane.' + c.id + ' .distance');
    assert.equal(await label.textContent(), left + ' left');
    assert.equal(await label.getAttribute('aria-label'), left + ' spaces to finish');
    assert.ok(await label.evaluate(el => {
      const a = el.getBoundingClientRect(), b = el.closest('.lane').getBoundingClientRect();
      return a.width > 0 && a.height > 0 && a.left >= b.left && a.right <= b.right + 1 && a.top >= b.top && a.bottom <= b.bottom + 1;
    }), c.id + ' remaining distance is clipped');
  }
}

(async () => {
  const S = await import('../season.mjs'), R = await import('../rules.mjs');
  const season = S.newSeason(10, 'gentle'), race = S.startRace(season);
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.cjs'), PORT], { stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 50; i++) {
      if (await fetch(URL).then(r => r.ok).catch(() => false)) break;
      await pause(100);
    }
    browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(process.env.SCREE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.SCREE_CHROMIUM_EXECUTABLE } : {}) });
    for (const [width, height, flat] of [[1280, 720, false], [853, 426, false], [390, 844, false], [390, 844, true], [1280, 720, true]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(({ flat, season, race }) => {
        if (localStorage.getItem('scree-run')) return;
        localStorage.setItem('scree-prefs', JSON.stringify({ flat, taught: true }));
        localStorage.setItem('scree-run', JSON.stringify({ season, race, at: 'race', i: 0, notes: null }));
      }, { flat, season, race });
      await page.goto(URL);
      await choose(page, 'on');
      await page.locator('.lane .distance').first().waitFor();
      assert.equal(await page.locator('.lane').count(), race.cars.length);
      await check(page, race);
      const verifyHUD = async s => {
        const place = R.standings(s).findIndex(c => c.id === 'you') + 1;
        assert.equal(await page.locator('#place-number').textContent(), place + ' / ' + s.cars.length);
        assert.ok(await page.evaluate(() => {
          const r = id => document.querySelector(id).getBoundingClientRect(), track = r('#track'), art = r('#raceArt'), board = r('#lanes'), controls = r('#menu');
          return document.documentElement.scrollWidth <= innerWidth + 1 &&
            document.documentElement.scrollHeight <= innerHeight + 1 &&
            track.bottom <= r('#words').top + 1 && r('#words').bottom <= controls.top + 1 &&
            art.height > 90 && (art.right <= board.left + 1 || board.right <= art.left + 1 || art.bottom <= board.top + 1);
        }), 'Race HUD overlaps or scrolls');
      };
      await verifyHUD(race);
      await choose(page, 'drive');
      await page.locator('#menu [data-id="more"]:enabled').waitFor();
      const after = await page.evaluate(() => JSON.parse(localStorage.getItem('scree-run')).race);
      assert.equal(after.leg, 1);
      await check(page, after);
      await verifyHUD(after);
      await choose(page, 'more');
      await choose(page, 'hear');
      const heard = await page.textContent('#announcer');
      for (const c of after.cars) assert.ok(heard.includes(Math.max(0, after.t.finish - c.pos) + ' spaces to finish'), 'Speech missing distance for ' + c.id);
      assert.ok(heard.includes('noise') && heard.includes('Hunger') && heard.includes('will '), 'Speech lost other race details');
      assert.deepEqual(errors, []);
      console.log(width + 'x' + height + ': distance and speech updated after a switch-controlled turn (' + (await page.locator('#game').getAttribute('class')) + ')');
      await ctx.close();
    }
  } finally { if (browser) await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
