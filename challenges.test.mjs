import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CHALLENGES, startChallenge, validChallenge, resultFor, isBetter, medalFor, nextMedal, medalProgress } from './js/challenges.mjs';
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
    assert.equal(medalFor(resultFor(race)),'Gold');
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

test('medals are monotone under the existing personal-best ordering',()=>{
  const ranks={null:0,Bronze:1,Silver:2,Gold:3};
  const results=Array.from({length:6},(_,p)=>Array.from({length:4},(_,caught)=>Array.from({length:5},(_,n)=>({place:p+1,caught,turns:caught+n+1}))).flat()).flat();
  for(const a of results)for(const b of results)if(isBetter(a,b)) assert.ok(ranks[medalFor(a)]>=ranks[medalFor(b)],JSON.stringify([a,b]));
  assert.equal(medalFor({place:1,caught:0,turns:7}),'Gold');
  assert.equal(medalFor({place:1,caught:2,turns:7}),'Silver');
  for(const place of [2,3])assert.equal(medalFor({place,caught:2,turns:7}),'Bronze');
  for(const place of [4,5,6])assert.equal(medalFor({place,caught:0,turns:7}),null);
  for(const r of [null,{}, {place:0,caught:0,turns:7},{place:7,caught:0,turns:7},{place:1,caught:-1,turns:7},{place:1,caught:0,turns:0},{place:1,caught:3,turns:2}])assert.equal(medalFor(r),null);
  assert.equal(nextMedal(null),'Bronze');assert.equal(nextMedal({place:3,caught:1,turns:7}),'Silver');assert.equal(nextMedal({place:1,caught:1,turns:7}),'Gold');assert.equal(nextMedal({place:1,caught:0,turns:7}),null);
});
test('legacy results award medals by reading alone, count only the six courses',()=>{
  const records={town:{place:1,caught:0,turns:7},market:{place:1,caught:1,turns:8},slime:{place:3,caught:2,turns:12},mine:{place:5,caught:0,turns:12},road:{place:0,caught:0,turns:9},unknown:{place:1,caught:0,turns:1}};
  const before=JSON.stringify(records);
  assert.deepEqual(medalProgress(records),{earned:3,gold:1,total:6});assert.deepEqual(medalProgress(null),{earned:0,gold:0,total:6});
  assert.equal(JSON.stringify(records),before);
  assert.equal(isBetter({place:1,caught:0,turns:9},records.town),false);
  assert.equal(isBetter({place:2,caught:0,turns:5},records.road),true);
});

test('Bronze and Silver are both reachable on every fixed course, without changing its seed',()=>{
  const witnesses={
    town:{Bronze:'floor floor floor floor drive creep creep creep drive',Silver:'floor drive creep floor floor floor floor drive'},
    market:{Bronze:'drive creep drive drive drive drive floor floor drive',Silver:'trick floor floor trick drive floor floor floor drive floor'},
    valley:{Bronze:'drive drive drive drive floor drive drive trick floor',Silver:'creep trick floor floor trick floor drive drive floor drive floor floor'},
    slime:{Bronze:'drive drive drive floor drive trick creep drive',Silver:'floor drive trick floor floor trick floor floor floor drive'},
    mine:{Bronze:'floor drive creep floor trick floor creep drive trick drive',Silver:'trick drive trick drive floor trick floor floor drive drive drive floor floor'},
    road:{Bronze:'trick drive floor trick floor floor floor floor drive floor floor',Silver:'trick floor floor creep floor floor creep trick floor floor creep'}
  };
  for(const c of CHALLENGES)for(const [medal,path] of Object.entries(witnesses[c.id])){
    let race=startChallenge(c.id).race;
    for(const choice of path.split(' ')){assert.ok(!race.over&&canChoose(race,choice));race=step(race,choice).state;}
    assert.equal(medalFor(resultFor(race)),medal,c.id);
  }
});
