import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CHALLENGES, startChallenge, validChallenge, resultFor, isBetter } from './js/challenges.mjs';
import { step, canChoose, effect } from './rules.mjs';
const require=createRequire(import.meta.url), Store=require('./js/store.js');
const paths={
  town:['floor','drive','creep','creep','drive','floor','floor'],
  market:['trick','floor','floor','creep','floor','floor','floor'],
  valley:['floor','creep','creep','floor','drive','floor','floor','floor'],
  slime:['floor','drive','drive','creep','floor','creep','floor','floor'],
  mine:['drive','floor','trick','floor','floor','trick','trick','floor','floor'],
  road:['floor','floor','trick','floor','floor','floor','trick','creep','floor','floor']
};
test('all six fixed races have repeatable clean winning routes',()=>{
  for(const c of CHALLENGES){
    const a=startChallenge(c.id);
    assert.deepEqual(a,startChallenge(c.id));
    assert.ok(validChallenge(JSON.parse(JSON.stringify(a))));
    let race=a.race;
    for(const choice of paths[c.id]){
      assert.ok(!race.over&&canChoose(race,choice));
      race=step(race,choice).state;
    }
    assert.ok(validChallenge({...a,race}));
    assert.deepEqual(resultFor(race),{place:1,caught:0,turns:paths[c.id].length});
  }
  assert.throws(()=>startChallenge('unknown'));
  assert.equal(validChallenge({v:1,id:'town',race:{}}),false);
});
test('the new fixed courses reward different tactics, not blind acceleration',()=>{
  const slime=startChallenge('slime').race, mine=startChallenge('mine').race, road=startChallenge('road').race;
  assert.ok(slime.road.includes('slime'));
  assert.equal(effect('slime','floor',slime.cars[0],slime.t,slime.parts).move,slime.t.floorMove);
  assert.ok(paths.slime.some((choice,i)=>choice==='floor'&&slime.road[i]==='slime'));
  assert.ok(mine.road.includes('tunnel'));
  assert.equal(mine.cars[0].chickens,3);
  assert.equal(paths.mine.filter(c=>c==='trick').length,3);
  assert.ok(road.cars.some(c=>c.id==='king'));
  assert.ok(road.parts.includes('armour'));
  assert.deepEqual(road.friends,[]);
  for(const start of [slime,mine,road]){
    let race=start;
    while(!race.over)race=step(race,'floor').state;
    assert.ok(resultFor(race).place>1);
    assert.ok(resultFor(race).caught>0);
  }
});
test('personal best prioritises place, then grabs, then turns',()=>{
  const base={place:2,caught:1,turns:8};
  assert.ok(isBetter({place:1,caught:3,turns:12},base));
  assert.ok(isBetter({place:2,caught:0,turns:12},base));
  assert.ok(isBetter({place:2,caught:1,turns:7},base));
  assert.ok(!isBetter({place:2,caught:1,turns:8},base));
  assert.ok(!isBetter({place:3,caught:0,turns:1},base));
  assert.throws(()=>resultFor(startChallenge('town').race));
});
test('challenge saves are separate from the season, endings and other profiles',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const player=Store.createStore({mode:'profile',id:'a'.repeat(32)},storage),other=Store.createStore({mode:'profile',id:'b'.repeat(32)},storage);
  player.write('run',{season:'original'});player.write('best',{home:true});
  player.write('challenge-run',startChallenge('town'));player.write('challenge-records',{town:{place:1,caught:0,turns:7}});
  assert.equal(other.read('challenge-run'),null);assert.equal(other.read('challenge-records'),null);
  player.remove('challenge-run');
  assert.deepEqual(player.read('run'),{season:'original'});assert.deepEqual(player.read('best'),{home:true});
  assert.deepEqual(player.read('challenge-records'),{town:{place:1,caught:0,turns:7}});
});
