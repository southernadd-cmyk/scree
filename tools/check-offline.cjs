/* Real built Pages release, verified offline cache, isolated Hub fixture. */
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../site'),manifest=JSON.parse(fs.readFileSync(path.join(root,'offline-manifest.json'))),startup=JSON.parse(fs.readFileSync(path.join(root,'startup-assets.json')));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
assert.equal(manifest.version,hash(JSON.stringify(manifest.files)));assert.equal(manifest.totalBytes,manifest.files.reduce((n,f)=>n+f.bytes,0));
for(const f of manifest.files){const b=fs.readFileSync(path.join(root,f.path));assert.equal(f.bytes,b.length);assert.equal(f.sha256,hash(b))}
for(const file of [startup.helper,...startup.chunks,'assets/models.bin','assets/cast.png','assets/karts.png','assets/Flavors.ttf','assets/Lexend.woff2'])assert(manifest.files.some(f=>f.path===file),file);
for(const file of ['share.png','js/game.mjs','js/art3d.mjs','vendor/three/three.module.min.js'])assert(!manifest.files.some(f=>f.path===file),file);
const profile='a'.repeat(32),prefix='switch-hub-save-v1:'+profile+':scree:',key=prefix+'challenge-run';
const fixture=`<!doctype html><button id="launch">Launch</button><div id="holder"></div><script>
window.mode='manual';window.launch=(version,id)=>{const f=document.createElement('iframe');f.id='game';f.style='width:98vw;height:92vh;border:0';f.sandbox='allow-scripts allow-same-origin allow-pointer-lock';f.src='/scree/index.html?hubOffline=1&hubOfflineVersion='+version+'&hubProfile='+id;document.getElementById('holder').replaceChildren(f)};
addEventListener('message',e=>{const f=document.querySelector('#game');if(e.origin!==location.origin||e.source!==f?.contentWindow)return;const reply=(type,settings)=>f.contentWindow.postMessage({type,settings},location.origin);
if(e.data.type==='narbe-scan-settings-request')reply('narbe-scan-settings-changed',{autoScan:mode==='auto',autoInput:'single',scanInterval:1000,parking:'off',spaceBrake:false,waitForSpeech:true,inputSensitivity:50});
if(e.data.type==='narbe-voice-settings-request')reply('narbe-voice-settings-changed',{ttsEnabled:true,voiceName:'Cloud',voiceIndex:0});
if(e.data.type==='switch-hub-display-settings-request')reply('switch-hub-display-settings-changed',{reducedMotion:true});
if(e.data.action==='focusBackButton'){f.remove();document.getElementById('launch').focus()}});
</script>`;
const fixtureWorker=`self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('test-scree-hub');await c.add('/switch/');await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.match('/switch/'))})`;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
let requests=[];
const server=http.createServer((q,s)=>{const p=new URL(q.url,'http://localhost').pathname;if(p==='/switch/'){s.setHeader('content-type','text/html');return s.end(fixture)}if(p==='/switch/worker.js'){s.setHeader('content-type','text/javascript');return s.end(fixtureWorker)}if(!p.startsWith('/scree/')){s.statusCode=404;return s.end()}const rel=decodeURIComponent(p.slice('/scree/'.length))||'index.html',f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){s.statusCode=404;return s.end()}if(rel!=='offline-worker.js')requests.push(p);s.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(s)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const R=await import('../rules.mjs'),Q=await import('../js/challenges.mjs'),origin='http://127.0.0.1:'+server.address().port;let browser;
try{
 browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'],...(process.env.SCREE_CHROMIUM_EXECUTABLE?{executablePath:process.env.SCREE_CHROMIUM_EXECUTABLE}:{})});
 for(const auto of [false,true]){
  const ctx=await browser.newContext({viewport:auto?{width:390,height:844}:{width:1280,height:720},reducedMotion:'reduce'});
  await ctx.addInitScript(auto=>{if(!location.pathname.startsWith('/scree/'))return;
    // Check real fallback renderer on a simulated device with no WebGL.
    if(auto){const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return /webgl/.test(kind)?null:get.call(this,kind,...args)}}
    const cloud={name:'Cloud',lang:'en-GB',localService:false},local={name:'Device',lang:'en-GB',localService:true};window.__spoken=[];
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:function(text){this.text=text;}});
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>auto?[cloud]:[cloud,local],cancel(){},speak(u){window.__spoken.push(u.voice?.name);setTimeout(()=>u.onend?.(),0)}}});
  },auto);
  let page=await ctx.newPage();await page.goto(origin+'/switch/');
  const cacheName=await page.evaluate(async()=>{const base=new URL('/scree/',location.origin),m=await(await fetch(new URL('offline-manifest.json',base))).json(),name='switch-hub-offline-v1:'+m.gameId+':'+m.version,c=await caches.open(name);for(const f of m.files){const u=new URL(f.path,base),r=await fetch(u),b=await r.clone().arrayBuffer(),d=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');if(!r.ok||b.byteLength!==f.bytes||d!==f.sha256)throw Error(f.path);await c.put(u,r)}await c.put('/scree/unlisted.txt',new Response('not listed'));await(await caches.open('switch-hub-offline-meta-v1')).put('/scree/offline-installed.json',new Response(JSON.stringify({...m,cacheName:name,game:{id:m.gameId}})));const reg=await navigator.serviceWorker.register('/scree/offline-worker.js',{scope:'/scree/'});await new Promise((ok,no)=>{const check=()=>reg.active?.state==='activated'?ok():setTimeout(check,50);check();setTimeout(()=>no(Error('activation timeout')),12000)});await navigator.serviceWorker.register('/switch/worker.js',{scope:'/switch/'});await navigator.serviceWorker.ready;return name});
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  await page.waitForTimeout(400);const count=requests.length;await ctx.setOffline(true);await page.close();page=await ctx.newPage();await page.goto(origin+'/switch/');
  const launch=async version=>{await page.evaluate(({auto,version,profile})=>{window.mode=auto?'auto':'manual';launch(version,profile)},{auto,version,profile});const f=page.frameLocator('#game');await f.locator('#menu button').first().waitFor({timeout:30000});await f.locator('#title').click();return f};
  let f=await launch(manifest.version);assert.equal(await f.locator('#game').evaluate(e=>e.classList.contains('flat')),auto,'3D on supported device; flat when WebGL unavailable');
  const choose=async id=>{const button=f.locator('#menu [data-id="'+id+'"]:enabled');await button.waitFor();if(auto)await f.locator('#menu [data-id="'+id+'"].sel').waitFor({timeout:18000});else for(let i=0;!(await button.evaluate(e=>e.classList.contains('sel')));i++){assert(i<20,id);await page.keyboard.press('Space',{delay:20});await page.waitForTimeout(100)}await page.keyboard.press('Enter',{delay:20});await page.waitForTimeout(150)};
  // A pre-medal save from another course must be recognized without rewriting
  // the record book. A fresh Town challenge remains independent.
  const legacy={market:{place:1,caught:1,turns:10}};
  await page.evaluate(({k,legacy})=>localStorage.setItem(k,JSON.stringify(legacy)),{k:prefix+'challenge-records',legacy});
  await choose('challenges');
  assert.match(await f.locator('#text').textContent(),/Medals: 1 of 6. Gold: 0 of 6/);
  assert.match(await f.locator('[data-id=market]').textContent(),/Silver → Gold/);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),prefix+'challenge-records'),JSON.stringify(legacy));
  assert.equal(await f.locator('#menu button').count(),7);
  await choose('town');await choose('floor');const first=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),initial=Q.startChallenge('town');let expected=R.step(initial.race,'floor').state;assert.deepEqual(first.race,expected);
  const frame=page.frames().find(f=>f.url().includes('/scree/'));assert.deepEqual(await frame.evaluate(()=>[...new Set(window.__spoken)]),auto?[]:['Device']);assert.match(await f.locator('#help').textContent(),auto?/Offline speech unavailable/:/Offline device voice/);
  assert.equal(await frame.evaluate(async()=> (await fetch('unlisted.txt')).status),503);
  await choose('more');await choose('quit');await choose('back');await choose('exit');await page.locator('#game').waitFor({state:'detached'});
  const cdp=await ctx.newCDPSession(page);await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');await cdp.detach();await page.close();page=await ctx.newPage();await page.goto(origin+'/switch/');f=await launch(manifest.version);await choose('challenges');await choose('challenge-resume');assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),first);
  for(const id of ['drive','creep','creep','drive','floor','floor']){await choose(id);expected=R.step(expected,id).state;}
  await f.locator('[data-id=challenge-again]').waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);assert.deepEqual((await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),prefix+'challenge-records')).town,Q.resultFor(expected));assert.equal(await page.evaluate(k=>localStorage.getItem(k),prefix+'run'),null);
  assert.match(await f.locator('#text').textContent(),/New Gold medal!/);
  assert.match(await f.locator('[data-id=challenge-again]').textContent(),/Gold earned/);
  await choose('challenge-back');
  assert.match(await f.locator('#text').textContent(),/Medals: 2 of 6. Gold: 1 of 6/);
  assert.match(await f.locator('[data-id=town]').textContent(),/Gold medal/);
  assert.deepEqual((await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),prefix+'challenge-records')).market,legacy.market);
  await choose('back');await choose('exit');await page.locator('#game').waitFor({state:'detached'});
  await page.evaluate(({profile})=>launch('f'.repeat(64),profile),{profile});await page.frameLocator('#game').getByText(/downloaded game is incomplete/).waitFor();
  await page.evaluate(async n=>await(await caches.open(n)).delete('/scree/index.html'),cacheName);await page.evaluate(({version,profile})=>launch(version,profile),{version:manifest.version,profile});await page.frameLocator('#game').getByText(/downloaded game is incomplete/).waitFor();assert.equal(requests.length,count,requests.slice(count).join(','));
  await ctx.setOffline(false);const online=await ctx.newPage(),n=requests.length;await online.goto(origin+'/scree/');await online.locator('#menu button').first().waitFor();assert(requests.length>n);
  await ctx.close();console.log('PASS verified package, offline first launch, '+(auto?'one-switch flat/no local voice':'two-switch 3D/local voice')+' race turn, cold restart/resume/full result, separate profile record, return, stale/unlisted/missing refusal and online launch');
 }
}finally{if(browser)await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
