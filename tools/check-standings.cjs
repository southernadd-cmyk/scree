// Real result screen, switch navigation and saved-season integrity.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const PORT = 8160, URL = 'http://127.0.0.1:' + PORT + '/';
const pause = ms => new Promise(r => setTimeout(r, ms));
async function choose(page, id, auto) {
  const choice = page.locator('#menu [data-id="' + id + '"]:enabled');
  await choice.waitFor();
  if (auto) {
    await page.waitForFunction(id => document.querySelector('#menu .sel')?.dataset.id === id, id, { timeout: 15000 });
    await page.keyboard.press('Enter', { delay: 20 }); await pause(100); return;
  }
  for(let i=0;i<12;i++){
    if(await choice.evaluate(el=>el.classList.contains('sel'))){
      await page.keyboard.press('Enter',{delay:20});await pause(100);return;
    }
    await page.keyboard.press('Space',{delay:20});await pause(100);
  }
  throw Error('Could not select '+id);
}
async function layout(page) {
  assert.ok(await page.evaluate(()=>{
    const bounds=el=>el.getBoundingClientRect();
    const visible=[document.querySelector('#words'),...document.querySelectorAll('#menu button')];
    return document.documentElement.scrollWidth<=innerWidth+1 && document.documentElement.scrollHeight<=innerHeight+1 &&
      visible.every(el=>{const r=bounds(el); return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1&&el.scrollHeight<=el.clientHeight+3&&el.scrollWidth<=el.clientWidth+2;});
  }), 'standings text or choices overflow');
}
(async()=>{
  const S=await import('../season.mjs'), R=await import('../rules.mjs');
  const season=S.newSeason(42,'gentle');
  let race=S.startRace(season);
  while(!race.over)race=R.step(race,'drive').state;
  const expected=S.finishRace(season,race);
  const server=spawn(process.execPath,[path.join(__dirname,'serve.cjs'),PORT],{stdio:'ignore'});
  let browser;
  try{
    for(let i=0;i<50;i++){if(await fetch(URL).then(r=>r.ok).catch(()=>false))break;await pause(100);}
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader'],...(process.env.SCREE_CHROMIUM_EXECUTABLE?{executablePath:process.env.SCREE_CHROMIUM_EXECUTABLE}:{})});
    for(const [width,height,auto,legacy] of [[1280,720,false,false],[853,426,false,false],[390,844,true,false],[390,844,false,true]]){
      const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const old={...expected.season};delete old.raceResults;
      const fixture=legacy?{season:old,race:null,at:'result',i:0,notes:expected.notes}:{season,race,at:'race',i:0,notes:null};
      await page.addInitScript(({fixture,auto})=>{
        if(localStorage.getItem('scree-run'))return;
        localStorage.setItem('scree-prefs',JSON.stringify({flat:true,taught:true,scan:{mode:auto?'auto':'manual',interval:1000,parking:'off',filter:50,wait:false}}));
        localStorage.setItem('scree-run',JSON.stringify(fixture));
      },{fixture,auto});
      await page.goto(URL);
      const go=id=>choose(page,id,auto),raw=()=>page.evaluate(()=>localStorage.getItem('scree-run'));
      await go('on');if(!legacy)await go('next');
      await page.locator('#menu [data-id=standings]').waitFor();
      const saved=await raw(),state=JSON.parse(saved);
      assert.equal(state.at,'result');assert.equal(state.season.money,expected.season.money);
      if(!legacy)assert.deepEqual(state.season.raceResults,expected.season.raceResults);
      await go('standings');await page.waitForFunction(()=>document.querySelector('#title').textContent==='Season standings');
      const texts=[];
      for(let i=0;i<15;i++){
        const line=await page.textContent('#text');texts.push(line);
        assert.ok(await page.textContent('#announcer').then(t=>t.includes(line)), 'visible record text not announced');
        await layout(page);
        if(!(await page.locator('[data-id=record-next]').count()))break;
        await go('record-next');await page.waitForFunction(previous=>document.querySelector('#text').textContent!==previous,line);
      }
      const all=texts.join(' ');
      assert.match(all,/Race purses earned: \d+ shards, excluding jobs/);
      assert.match(all,/Friends: none yet\. Grudges: none\./);
      if(legacy){assert.match(all,/Earlier saves did not keep rival positions/);assert.doesNotMatch(all,/Season table:/);}
      else{
        assert.match(all,/Season table:/);assert.match(all,/6 points/);assert.match(all,/Town Loop result:/);
        for(const name of ['You','Gristle','The Marquis','Nix','Pip','Echo'])assert.ok(all.includes(name),name+' not recorded');
      }
      await go('record-previous');await go('record-back');
      await page.locator('#menu [data-id=standings]').waitFor();
      assert.equal(await raw(),saved,'reviewing results changed the save');
      await page.reload();await go('on');await page.locator('#menu [data-id=standings]').waitFor();
      assert.equal(await raw(),saved,'reloading duplicated a purse or changed history');
      assert.deepEqual(errors,[]);
      console.log(width+'x'+height+': '+(legacy?'legacy record':auto?'one-switch table':'two-switch table')+', complete record and unchanged saved result');
      await ctx.close();
    }
    // Single races use the same race renderer/scanner but their own saved state.
    const Q=await import('../js/challenges.mjs');
    for(const [width,height,auto,id,path] of [
      [1280,720,false,'town',['floor','drive','creep','creep','drive','floor','floor']],
      [390,844,true,'market',['trick','floor','floor','creep','floor','floor','floor']],
      [853,426,false,'slime',['floor','drive','drive','creep','floor','creep','floor','floor']],
      [390,844,false,'mine',['drive','floor','trick','floor','floor','trick','trick','floor','floor']],
      [1280,720,false,'road',['floor','floor','trick','floor','floor','floor','trick','creep','floor','floor']]
    ]){
      const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const fixture={season,race:null,at:'brief',i:0,notes:null};
      await page.addInitScript(({fixture,auto})=>{
        if(localStorage.getItem('scree-run'))return;
        localStorage.setItem('scree-prefs',JSON.stringify({flat:true,taught:true,scan:{mode:auto?'auto':'manual',interval:1000,parking:'off',filter:50,wait:false}}));
        localStorage.setItem('scree-run',JSON.stringify(fixture));
        localStorage.setItem('scree-best',JSON.stringify({home:true}));
      },{fixture,auto});
      await page.goto(URL);
      const read=key=>page.evaluate(key=>localStorage.getItem('scree-'+key),key),go=key=>choose(page,key,auto);
      const saved=await read('run'),endings=await read('best');
      await go('challenges');await layout(page);
      assert.match(await page.textContent('#text'),/6 fixed races/);
      assert.match(await page.textContent('#text'),/Medals: 0 of 6. Gold: 0 of 6/);
      assert.deepEqual(await page.locator('#menu button').evaluateAll(bs=>bs.map(b=>b.dataset.id)),[...Q.CHALLENGES.map(c=>c.id),'back']);
      assert.equal(await page.locator('#menu button').count(),7);
      await go(id);
      const init=Q.startChallenge(id);
      let expectedRace=init.race;
      assert.deepEqual(JSON.parse(await read('challenge-run')),init);
      for(let i=0;i<path.length;i++){
        await go(path[i]);
        expectedRace=R.step(expectedRace,path[i]).state;
        if(!expectedRace.over){
          await page.locator('#menu [data-id=drive]:enabled').waitFor();
          assert.deepEqual(JSON.parse(await read('challenge-run')).race,expectedRace);
        }
        if(i===0){
          await go('more');await go('quit');
          await page.locator('#menu [data-id=challenge-resume]').waitFor();await layout(page);
          await go(id);await page.locator('#menu [data-id=no]').waitFor();await go('no');
          assert.deepEqual(JSON.parse(await read('challenge-run')).race,expectedRace,'Cancelling replacement preserves race');
          await page.reload();await go('challenges');await go('challenge-resume');
          assert.deepEqual(JSON.parse(await read('challenge-run')).race,expectedRace,'Reload and resume preserve race');
        }
      }
      await page.locator('#menu [data-id=challenge-again]').waitFor();
      assert.match(await page.textContent('#text'),/New personal best!/);
      assert.match(await page.textContent('#text'),/New Gold medal!/);
      assert.match(await page.locator('[data-id=challenge-again]').textContent(),/Gold earned/);
      assert.equal(await read('challenge-run'),null);
      assert.deepEqual(JSON.parse(await read('challenge-records'))[id],Q.resultFor(expectedRace));
      assert.equal(await read('run'),saved);assert.equal(await read('best'),endings);
      await go('challenge-again');
      assert.deepEqual(JSON.parse(await read('challenge-run')),init,'Replay starts with identical course');
      await go('more');await go('quit');await go('back');await go('on');
      await page.locator('#menu button').first().waitFor();
      assert.equal(await read('run'),saved,'Re-entering season after challenge preserves the season');
      assert.deepEqual(errors,[]);
      console.log(width+'x'+height+': '+(auto?'one':'two')+'-switch single race, resume, replay, personal best, campaign unchanged');
      await ctx.close();
    }
  } finally {if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
