// Makes cover.webp (the hub's card) and share.png (link previews) from the game's own 3D view.
// Usage: node tools/build_cover.cjs [folder whose node_modules has playwright]
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { createRequire } = require('module');
const { chromium } = createRequire(path.resolve(process.argv[2] || path.join(__dirname, '../../switch'), 'x.js'))('playwright');
(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.cjs'), 8156], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => server.stdout.once('data', r));
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' })), page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto('http://localhost:8156/'); await page.waitForSelector('#menu button');
  for (const [file, w, h, type] of [['cover.webp', 1280, 720, 'image/webp'], ['share.png', 1200, 630, 'image/png']]) {
    const url = await page.evaluate(async ([w, h, type]) => {
      const m = await import(new URL('js/art3d.mjs', location.href)); await document.fonts.load('100px Toadstool');
      const art = document.createElement('canvas'); art.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`; document.body.append(art);
      const pos = { you: 9, ghoul: 11.4, lich: 6.6, kob1: 12.6, kob2: 8.4, imp: 10.6 };
      m.drawRace(art, { race: 'loop', kind: 'open', finish: 24, cars: Object.entries(pos).map(([id, pos]) => ({ id, pos })), beast: { lane: 1, pos: 13.6, lift: 8 }, zoom: .55 });
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h; g.imageSmoothingEnabled = false; g.drawImage(art, 0, 0, w, h); art.remove();
      const dark = g.createLinearGradient(0, 0, 0, h * .4); dark.addColorStop(0, '#17131fd0'); dark.addColorStop(1, '#17131f00'); g.fillStyle = dark; g.fillRect(0, 0, w, h * .4);
      g.font = '170px Toadstool'; g.textAlign = 'center'; g.textBaseline = 'top'; const x = w * .36, y = 34;
      g.fillStyle = '#1a0d1c'; for (let a = -12; a <= 12; a += 6) for (let b = -12; b <= 18; b += 6) g.fillText('Scree!', x + a, y + b);
      const gold = g.createLinearGradient(0, y, 0, y + 170); gold.addColorStop(.1, '#fff6c8'); gold.addColorStop(.5, '#ffcf3f'); gold.addColorStop(1, '#e07a2a'); g.fillStyle = gold; g.fillText('Scree!', x, y);
      return c.toDataURL(type, .9);
    }, [w, h, type]);
    fs.writeFileSync(path.join(__dirname, '..', file), Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close(); server.kill();
})();
