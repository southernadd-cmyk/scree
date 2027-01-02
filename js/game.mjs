import { step, CHOICES, ROADS, RIVALS, TUNE, canChoose, rivalPlan, trickTarget, effect, loudest, standings, distanceRemaining } from '../rules.mjs';
import * as S from '../season.mjs';
import * as T from './story.mjs';
import * as A from './art.mjs'; // the flat pictures, for computers without 3D or players who prefer them
import { CAST } from './cast.mjs';
import * as L from './lesson.mjs';
import * as C from './controls.mjs';
import * as Q from './challenges.mjs';
let D3 = null;

const $ = id => document.getElementById(id);
const nameOf = id => id === 'you' ? 'you' : id === 'king' ? 'the King' : id === 'lich' ? 'the Marquis' : RIVALS.find(r => r.id === id).name;
const cap = t => t[0].toUpperCase() + t.slice(1);
const nth = n => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][n];
const LABEL = { drive: 'Drive', floor: 'Floor it', trick: 'Throw a chicken', creep: 'Creep' };

// ---- Saves, settings, speech, scanning, hub ----
const store = GameStore.createStore(GameStore.profileFrom(location.search, window), localStorage);
const saved = store.read('prefs') || {};
const scanPrefs = { ...ScanCore.defaultPrefs(), ...saved.scan };
const voice = { enabled: false, voiceName: null, voiceIndex: 0, rate: 1, pitch: 1, volume: 1, ...saved.voice };
let flatArt = saved.flat === true, taught = saved.taught === true;
let level = saved.level === 'wild' ? 'wild' : 'gentle';
const savePrefs = () => store.write('prefs', { scan: scanPrefs, voice, level, flat: flatArt, taught });
const synth = window.speechSynthesis;
const speech = GameSpeech.createSpeech(voice, {
  synth, Utterance: window.SpeechSynthesisUtterance, setTimer: (f, ms) => setTimeout(f, ms), clearTimer: t => clearTimeout(t),
  announce: t => { $('announcer').textContent = t; },
});
let display = {};
const still = () => display.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
const scan = ScanCore.createScanner({
  prefs: scanPrefs, now: () => performance.now(), setTimer: (f, ms) => setTimeout(f, ms), clearTimer: t => clearTimeout(t),
  speak: (t, done) => speech.speak(t, done), say: t => speech.speak(t), render: paint, isHidden: () => document.hidden,
});
const hub = HubBridge.createBridge(window, scanPrefs, voice, {
  onSettings() { if (!voice.enabled) speech.cancel(); scan.prefsChanged({ fromHub: true }); instructions(); },
  onDisplay(d) {
    display = d; document.body.classList.toggle('contrast', !!d.highContrast); document.body.classList.toggle('large', !!d.largeText);
    if (d.highlight) $('menu').style.setProperty('--mark', { yellow: '#ffcf3f', cyan: '#5fe9ff', white: '#ffffff', pink: '#ff9ad5' }[d.highlight]);
    redraw(); instructions();
  },
});
// How this player plays: which switches, scanning or not, or by touch. Read afresh each time, as any of it can change.
let touch = !hub.embedded && matchMedia('(pointer: coarse)').matches, helpAt = {}, teaching = false;
const setup = () => ({ auto: scanPrefs.mode === 'auto', brake: scanPrefs.brake, parking: scanPrefs.parking, touch, ...C.switchNames() });
const howTo = () => C.lessonLine(setup(), display.highlight);
function instructions() { $('help').textContent = [C.helpLine(setup(), helpAt), speech.offlineNotice()].filter(Boolean).join(' · '); if (teaching) $('text').textContent = howTo(); }
const byTouch = yes => { if (touch !== yes) { touch = yes; instructions(); } };
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') byTouch(true); }, true);

function paint({ items, index, parked, braked }) {
  $('game').classList.toggle('braked', braked);
  const now = items[index];
  for (const b of $('menu').children) b.classList.toggle('sel', !!now && b.dataset.id === now.id);
  if (race && screen === 'race') { ghost = now && now.ghost != null ? now.ghost : null; redraw(); }
  helpAt = { parked, braked }; instructions();
}
addEventListener('keydown', e => { if (e.ctrlKey || e.altKey || e.metaKey) return; if (scan.keyDown(e.code || (e.key === ' ' ? 'Space' : e.key), e.repeat)) { e.preventDefault(); byTouch(false); } });
addEventListener('keyup', e => { if (scan.keyUp(e.code || (e.key === ' ' ? 'Space' : e.key))) e.preventDefault(); });
addEventListener('blur', () => scan.clearKeys());
document.addEventListener('visibilitychange', () => scan.visibility());

// items: {id, label, note, speak, disabled, ghost, activate}. The highlight starts on `first`, or on nothing.
function menu(items, { say = '', first = null } = {}) {
  $('menu').classList.toggle('many', items.length > 5);
  $('menu').replaceChildren(...items.map(it => {
    const b = document.createElement('button');
    b.type = 'button'; b.tabIndex = -1; b.dataset.id = it.id; b.disabled = !!it.disabled;
    const t = document.createElement('b'); t.textContent = it.label; b.append(t);
    for (const n of [].concat(it.note || [])) { const s = document.createElement('span'); s.textContent = n.t || n; if (n.hit) s.className = 'hit'; b.append(s); }
    b.onclick = () => it.activate();
    return b;
  }));
  if (items.length === 1) first = items[0].id;
  const open = items.find(i => i.id === first && !i.disabled);
  scan.open(items, { keepId: open ? open.id : null, say: [say, open && (open.speak || open.label)].filter(Boolean).join(' ') || null });
}

// ---- The run: { season, race, at, i, notes }. `at` says which screen to come back to. ----
let challenge = null;
let run = null, race = null, screen = 'title', scene = null, view = null, ghost = null;
const achieve = messages => hub.achieve(messages, store.profile), Won = ScreeAchievements;
const save = () => { store.write('run', run); if (run?.season) achieve(Won.fromSeason(run.season)); };
const go = (at, more = {}) => { Object.assign(run, { at, i: 0 }, more); save(); SCREENS[at](); };
const in3D = () => !flatArt && D3 && D3.working();
function redraw() {
  const deep = in3D(), race3 = screen === 'race' && view; $('game').classList.toggle('flat', !deep);
  if (race3) {
    for (const c of view.cars) { const e = document.querySelector(`.lane.${c.id} .way i`); if (e) e.style.width = `${Math.min(100, c.pos / view.finish * 100)}%`; }
    if (deep) D3.drawRace($('raceArt'), { ...view, ghost }); else A.drawRace(A.fit($('raceArt'), 6 * 33), { ...view, ghost });
  } else if (screen === 'title' && deep) D3.drawTitle($('sceneArt'), titleTime);
  else if (scene) { if (deep) D3.drawScene($('sceneArt'), scene); else A.drawScene(A.fit($('sceneArt'), 104), scene); }
}
// The title picture is a race that never ends. It holds still when motion is reduced.
let titleTime = 4000, titleRun = 0;
function titleShow() {
  const mine = ++titleRun; let last = 0;
  const tick = t => { if (mine !== titleRun || screen !== 'title') return; if (t - last > 30 && !document.hidden) { titleTime += last ? Math.min(100, t - last) : 0; last = t; redraw(); } requestAnimationFrame(tick); };
  if (!still() && in3D()) requestAnimationFrame(tick);
}
const watch = new ResizeObserver(() => redraw()); for (const id of ['scene', 'track']) watch.observe($(id));

function show(title, text, sc, draw = true) {
  screen = 'story'; scene = sc; teaching = false; $('game').dataset.screen = 'story'; point(null); talker(null);
  $('race').hidden = true; $('hunger').hidden = true; $('scene').hidden = false;
  $('title').textContent = title; $('text').textContent = text; $('words').classList.remove('alarm');
  const s = run && run.season;
  $('purse').textContent = s && !lesson && run.at !== 'intro' ? `Shards ${s.money}, debt ${s.debt}, race ${Math.min(s.race + 1, 6)} of 6` : '';
  if (draw) redraw();
}
const NEXT = f => [{ id: 'next', label: 'Carry on', activate: f }];
// A choice with an answer: shows the reply, then carries on.
function reply(title, text, sc, then) { show(title, text, sc); menu(NEXT(then), { say: text }); }

const SCREENS = {
  title() {
    run = null; race = null; lesson = null; challenge = null;
    const old = store.read('run'), best = store.read('best') || {}, found = Object.keys(S.ENDINGS).filter(e => best[e]).length;
    const text = found ? `The manticore eats the loudest. Endings found: ${found} of 8.` : 'Six races. One debt. And the manticore eats the loudest.';
    // The valley is also the flat-art title, but avoid rendering a transient
    // story scene just before the actual racing title. Draw once after menu
    // layout, before the browser can paint or accept another input.
    show('Scree!', text, { place: 'valley', who: [], ride: ['you'], beast: true }, false);
    screen = 'title'; $('game').dataset.screen = 'title';
    const ok = old && old.season && old.season.v === 1 && SCREENS[old.at];
    menu([
      ok && { id: 'on', label: 'Carry on', note: `Race ${Math.min(old.season.race + 1, 6)} of 6`, activate() { run = old; race = old.race; SCREENS[old.at](); } },
      { id: 'new', label: 'New season', note: ok ? 'Starts again from race 1' : 'Start racing', activate: ok ? sureNew : pickLevel },
      { id: 'how', label: 'How to play', note: 'A practice lap with Tozz', activate: () => learn(SCREENS.title) },
      { id: 'challenges', label: 'Single races', note: 'Six races and medals', activate: challengeMenu },
      { id: 'set', label: 'Settings', note: 'Switches and speech', activate: () => settings(SCREENS.title) },
      found > 0 && { id: 'ends', label: 'Endings', note: `${found} of 8 found`, activate: endings },
      hub.embedded && { id: 'exit', label: 'Exit game', note: 'Back to the hub', activate: () => hub.exit() },
    ].filter(Boolean), { first: scanPrefs.mode === 'manual' ? (ok ? 'on' : 'new') : null, say: `Scree! ${text}` });
    redraw(); titleShow();
  },
  intro() {
    const p = T.INTRO[run.i]; show(p.title, p.text, p);
    menu(NEXT(() => { if (++run.i < T.INTRO.length) { save(); SCREENS.intro(); } else go(taught ? 'brief' : 'lap'); }), { say: p.text });
  },
  // Only for players who have never had the practice lap.
  lap() {
    const text = '"Never raced before?" says Tozz. "Come round the yard with me first. One short lap."';
    show('Tozz has an idea', text, { place: 'garage', who: ['tozz', 'you'] });
    menu([
      { id: 'yes', label: 'Practice lap', note: 'Learn by driving', activate: () => learn(() => go('brief')) },
      { id: 'no', label: 'Skip it', note: 'Straight to race 1', activate() { taught = true; savePrefs(); go('brief'); } },
    ], { say: text });
  },
  // Before a race: the King's job, then Midge, then the briefing.
  brief() {
    const s = run.season, n = s.race, j = S.JOBS[n];
    if (j && !s.job) {
      const t = T.JOB[n], sc = { place: 'hall', who: ['king', 'you'] };
      show('A job from the King', t.text, sc);
      const pick = yes => { run.season = S.takeJob(s, yes); save(); reply('A job from the King', yes ? t.yes : t.no, sc, SCREENS.brief); };
      return menu([
        { id: 'yes', label: 'Take the job', note: `${j.short}: ${j.pay} shards`, activate: () => pick(true) },
        { id: 'no', label: 'Refuse', note: 'No shards. Word gets around.', activate: () => pick(false) },
      ], { say: t.text });
    }
    if (S.midgeAsks(s) && run.asked !== n) {
      const sc = { place: 'garage', who: ['midge', 'you'] };
      show('Midge wants to come', T.MIDGE.text, sc);
      const pick = yes => { run.season = S.midgeRides(s, yes); run.asked = n; save(); reply('Midge wants to come', yes ? T.MIDGE.yes : T.MIDGE.no, sc, SCREENS.brief); };
      return menu([
        { id: 'yes', label: 'Let her ride', note: '2 extra chickens this race', activate: () => pick(true) },
        { id: 'no', label: 'Tell her to rest', note: 'She stays safe', activate: () => pick(false) },
      ], { say: T.MIDGE.text });
    }
    const r = S.RACES[n], b = T.BRIEF[n], hunters = T.names(s.grudges);
    const text = `${b.text} ${r.teach}${hunters ? ` Watch out: ${hunters} will aim at you.` : ''}`;
    show(`Race ${n + 1}: ${r.name}`, text, b);
    menu([{ id: 'go', label: 'Start the race', note: j && s.job === j.id ? `Your job: ${j.short.toLowerCase()}` : 'Be first over the line', activate: () => go('race', { race: S.startRace(s) }) }], { say: `Race ${n + 1}. ${text}` });
  },
  race() {
    race = run.race; point(null); talker(null); raceScreen(S.RACES[run.season.race].name);
    if (race.over) return finished();
    turn(race.leg ? 'Back in the race.' : `They're off! ${places(race)}`);
  },
  result() {
    const s = run.season, n = run.notes, text = `${n.place === 0 ? 'You won!' : `You came ${nth(n.place)}.`} The purse is ${n.purse} shards. ${T.resultText(s, n)}`.trim();
    show(n.place === 0 ? 'First over the line' : 'The race is run', text, { place: 'street', who: n.midgeHurt ? ['tozz', 'you'] : ['midge', 'you', 'tozz'] });
    menu([...NEXT(() => go(s.done ? 'last' : 'shop')), { id: 'standings', label: 'Season standings', note: 'Results and rival records', activate: () => seasonRecords(0) }], { first: 'next', say: text });
  },
  shop() {
    const s = run.season, sc = { place: 'garage', who: s.midge === 'hurt' ? ['tozz', 'you'] : ['midge', 'you', 'tozz'] };
    const note = { debt: 'Off what you owe the King', debtAll: 'As much as you can', medicine: s.midge === 'hurt' ? 'She is hurt, and needs it more' : 'She is still coughing' };
    const label = { debt: 'Pay the King', debtAll: 'Pay the King lots', medicine: 'Midge\'s medicine' };
    const list = S.shop(s), can = list.some(x => x.afford);
    const text = `You have ${s.money} shards. You owe the King ${s.debt}. ${s.midge === 'well' ? 'Midge is well.' : 'Midge needs medicine.'}${can ? '' : ' There is nothing you can afford yet.'}`;
    show('The garage', text, sc);
    menu([
      ...list.map(x => ({
        id: x.id, label: label[x.id] || S.PARTS[x.id].name, disabled: !x.afford, note: [`${x.cost} shards`, note[x.id] || S.PARTS[x.id].note],
        speak: `${label[x.id] || S.PARTS[x.id].name}. ${x.cost} shards. ${note[x.id] || S.PARTS[x.id].note}`,
        activate() { run.season = S.buy(run.season, x.id); save(); SCREENS.shop(); },
      })),
      { id: 'go', label: 'Go to the next race', note: `Race ${s.race + 1}: ${S.RACES[s.race].name}`, activate: () => go('brief') },
    ], { say: text });
  },
  last() {
    const s = run.season;
    show('The end of the road', T.LAST, { place: 'city', who: [], ride: ['you'] });
    const L = { drive: ['Keep driving', 'Leave Goblin Town behind'], chair: ['Take the King\'s chair', 'You beat him. It could be yours.'], home: ['Go home', 'Back to the garage'] };
    menu(S.lastChoices(s).map(c => ({ id: c, label: L[c][0], note: L[c][1], speak: `${L[c][0]}. ${L[c][1]}`, activate: () => go('ending', { choice: c }) })), { say: T.LAST });
  },
  ending() {
    const s = run.season, id = S.ending(s, run.choice), t = T.endingText(s, id);
    store.write('best', { ...(store.read('best') || {}), [id]: true }); store.remove('run'); achieve(Won.fromBest({ [id]: true }));
    show(S.ENDINGS[id], t.text, t);
    menu([{ id: 'end', label: 'The end', note: 'Back to the start', activate: SCREENS.title }], { say: `${S.ENDINGS[id]}. ${t.text}` });
  },
};

// Optional read-only pages, reached from the result screen. The run stays at
// 'result', so reloading returns to the same committed race, never pays twice.
function seasonRecords(page = 0) {
  const s = run.season, r = S.seasonStandings(s);
  const plural = (n, word) => n === 1 ? word : word + 's';
  const details = [
    'Your record: ' + r.places.length + ' of 6 races. ' + r.wins + ' ' + plural(r.wins, 'win') + ', ' + r.podiums + ' ' + plural(r.podiums, 'podium') + '. Best finish: ' + (r.best === null ? 'none yet' : nth(r.best-1)) + '. Race purses earned: ' + r.purse + ' shards, excluding jobs.',
    'Friends: ' + (T.names(s.friends) || 'none yet') + '. Grudges: ' + (T.names(s.grudges) || 'none') + '.',
    r.recorded ? 'Race points: 6 for first, down to 1 for sixth. Equal points share a rank; absent racers score none. These points are just a record.' + (r.missing ? ' Earlier full results are unavailable; standings use only ' + r.recorded + ' recorded ' + plural(r.recorded,'race') + '.' : '') :
      'Earlier saves did not keep rival positions. Your personal results are available; full standings begin with your next race.'
  ];
  const pages = [];
  for (let i = 0; i < r.standings.length; i += 3) {
    const scope = i === 0 && r.missing ? 'Only ' + r.recorded + ' recorded ' + plural(r.recorded,'race') + '. ' : '';
    pages.push(scope + 'Season table: ' + r.standings.slice(i, i+3).map(row =>
      nth(row.rank-1) + ' ' + (row.id === 'you' ? 'You' : cap(nameOf(row.id))) + ', ' + row.points + ' ' + plural(row.points,'point') + ', ' + row.wins + ' ' + plural(row.wins,'win') + ' from ' + row.starts + ' ' + plural(row.starts,'start') + '.').join(' '));
  }
  if (!r.recorded) pages.push(details.pop());
  pages.push(...details);
  if (r.latest) {
    const [raceIndex, order] = r.latest;
    for (let i = 0; i < order.length; i += 3) pages.push(raceName(raceIndex) + ' result: ' +
      order.slice(i,i+3).map((id,j) => nth(i+j) + ' ' + (id === 'you' ? 'You' : cap(nameOf(id)))).join(', ') + '.');
  }
  for (let i = 0; i < r.places.length; i += 3) pages.push('Your finishes: ' + r.places.slice(i,i+3).map(x => raceName(x.race) + ', ' + nth(x.place-1)).join('. ') + '.');
  const text = 'Page ' + (page+1) + ' of ' + pages.length + '. ' + pages[page];
  show('Season standings', text, { place: 'street', who: ['you', 'tozz'] });
  menu([
    ...(page + 1 < pages.length ? [{ id: 'record-next', label: 'Next page', activate: () => seasonRecords(page+1) }] : []),
    ...(page > 0 ? [{ id: 'record-previous', label: 'Previous page', activate: () => seasonRecords(page-1) }] : []),
    { id: 'record-back', label: 'Back to result', activate: SCREENS.result }
  ], { say: text });
}
const raceName = i => S.RACES[i].name;

function sureNew() {
  show('Start again?', 'This replaces the season you are in the middle of.', { place: 'street', who: ['you'] });
  menu([{ id: 'no', label: 'Keep my season', activate: SCREENS.title }, { id: 'yes', label: 'Start again', activate: pickLevel }], { say: 'Start again? This replaces the season you are in the middle of.' });
}
function pickLevel() {
  const text = 'How tough should the races be? There is never a time limit.';
  show('New season', text, { place: 'street', who: ['you'] });
  const start = lv => { level = lv; savePrefs(); run = { season: S.newSeason(Math.floor(Math.random() * 1e9), lv), race: null, at: 'intro', i: 0, notes: null }; save(); SCREENS.intro(); };
  menu([
    { id: 'gentle', label: 'Gentle', note: 'You start closer. The manticore is less hungry.', activate: () => start('gentle') },
    { id: 'wild', label: 'Wild', note: 'You start well behind. Plan ahead.', activate: () => start('wild') },
  ], { say: text, first: level });
}
function endings() {
  const best = store.read('best') || {}, next = Object.keys(S.ENDINGS).find(e => !best[e]);
  const text = `Found: ${Object.keys(S.ENDINGS).filter(e => best[e]).map(e => S.ENDINGS[e]).join(', ')}.${next ? ` One to look for: ${T.HINTS[next].charAt(0).toLowerCase()}${T.HINTS[next].slice(1)}` : ' You have found them all!'}`;
  show('Endings', text, { place: 'dawn', who: ['midge', 'you', 'tozz'] });
  menu([{ id: 'back', label: 'Back', activate: SCREENS.title }], { say: text });
}
function settings(back, keep = null) {
  show('Settings', 'These are the switch and speech settings.', { place: 'garage', who: ['tozz'] });
  const auto = scanPrefs.mode === 'auto';
  const set = (id, f) => () => {
    f(); savePrefs(); scan.prefsChanged();
    hub.tellScan({ autoScan: scanPrefs.mode === 'auto', scanInterval: scanPrefs.interval }); hub.tellVoice({ ttsEnabled: voice.enabled });
    settings(back, id);
  };
  const row = (id, label, note, f) => ({ id, label, note, speak: `${label} ${note}`, activate: set(id, f) });
  menu([
    row('mode', auto ? 'One switch' : 'Two switches', C.modeNote(setup()), () => { scanPrefs.mode = auto ? 'manual' : 'auto'; }),
    row('speed', `Speed: ${scanPrefs.interval / 1000} seconds`, 'For one switch', () => { scanPrefs.interval = scanPrefs.interval >= 5000 ? 1000 : scanPrefs.interval + 1000; }),
    row('voice', `Speech: ${voice.enabled ? 'on' : 'off'}`, 'Reads everything aloud', () => { voice.enabled = !voice.enabled; }),
    D3 && row('art', flatArt ? 'Flat pictures' : '3D pictures', flatArt ? 'Simple side view' : 'Flat is simpler to see', () => { flatArt = !flatArt; }),
    { id: 'credits', label: 'Credits', note: 'Who made the art', activate: () => credits(back) },
    { id: 'back', label: 'Done', activate: back },
  ].filter(Boolean), { first: keep, say: keep ? '' : 'Settings.' });
}
function credits(back, page = 0) {
  const p = T.CREDITS[page], last = page === T.CREDITS.length - 1;
  show('Credits', p.text, p);
  menu([{ id: 'next', label: last ? 'Back' : 'Carry on', activate: () => last ? settings(back, 'credits') : credits(back, page + 1) }], { say: p.say || p.text });
}

// ---- Single races: their own save and record book, never a season ----
const challengeScene = { place: 'garage', who: ['tozz', 'you'] };
const challengeRecord = r => Q.validResult(r)
  ? `${nth(r.place-1)}, ${r.caught} grab${r.caught===1?'':'s'}, ${r.turns} turn${r.turns===1?'':'s'}` : 'No best yet';
const medalStatus = r => {
  const medal = Q.medalFor(r), next = Q.nextMedal(r);
  return medal ? (next ? medal+' → '+next : medal+' medal') : 'Aim Bronze';
};
const medalSpeech = r => {
  const medal = Q.medalFor(r), next = Q.nextMedal(r);
  return (medal ? medal+' medal.' : 'No medal yet.') + (next ? ' Next target: '+next+'.' : '');
};
function challengeMenu() {
  challenge = null; race = null; run = null; lesson = null;
  const old = store.read('challenge-run'), best = store.read('challenge-records') || {};
  const saved = Q.validChallenge(old);
  const progress = Q.medalProgress(best);
  const text = `${progress.total} fixed races. Medals: ${progress.earned} of ${progress.total}. Gold: ${progress.gold} of ${progress.total}. Bronze: top 3. Silver: win. Gold: zero-grab win.`;
  show('Single races', text, challengeScene);
  menu([
    saved && { id: 'challenge-resume', label: 'Resume race', note: Q.challengeFor(old.id).name, speak: 'Resume race. '+Q.challengeFor(old.id).name, activate() { challenge = old; race = old.race; challengeRace(); } },
    ...Q.CHALLENGES.map(c => ({ id: c.id, label: c.name, note: [c.short, medalStatus(best[c.id])+(Q.validResult(best[c.id])?' · '+challengeRecord(best[c.id]):'')], speak: c.name+'. '+c.note+'. '+medalSpeech(best[c.id])+' '+challengeRecord(best[c.id])+'.', activate: () => saved ? confirmChallenge(c.id) : launchChallenge(c.id) })),
    { id: 'back', label: 'Back to title', activate: SCREENS.title }
  ].filter(Boolean), { say: text });
}
function confirmChallenge(id) {
  const text = 'Replace your unfinished single race? The season and best results stay saved.';
  show('Start a new race?', text, challengeScene);
  menu([{ id: 'no', label: 'Keep unfinished race', activate: challengeMenu },
    { id: 'yes', label: 'Start new race', activate: () => launchChallenge(id) }], { say: text });
}
function launchChallenge(id) {
  challenge = Q.startChallenge(id); race = challenge.race;
  store.write('challenge-run', challenge); challengeRace();
}
function challengeRace() {
  point(null); talker(null); raceScreen(Q.challengeFor(challenge.id).name);
  if (race.over) return challengeFinished();
  turn(race.leg ? 'Back in the race. ' + places(race) : "They're off! " + places(race));
}
function challengeFinished() {
  board(race, { plans: false }); view = look(race); redraw();
  const c = Q.challengeFor(challenge.id), result = Q.resultFor(race), best = store.read('challenge-records') || {};
  const improved = Q.isBetter(result, best[c.id]), medal = Q.medalFor(result), oldMedal = Q.medalFor(best[c.id]);
  const record = improved ? result : best[c.id], records = improved ? { ...best, [c.id]: result } : best;
  if (improved) store.write('challenge-records', records);
  store.remove('challenge-run');
  const award = medal ? (improved && medal !== oldMedal ? 'New '+medal+' medal!' : medal+' medal.') : 'No medal this race.';
  const next = Q.nextMedal(record);
  const text = `${award} ${nth(result.place-1)}, ${result.caught} grab${result.caught===1?'':'s'} in ${result.turns} turn${result.turns===1?'':'s'}. ${improved?'New personal best!':'Best: '+(Q.medalFor(record)||'no medal')+', '+challengeRecord(record)+'.'}`;
  const target = next ? 'Next medal: '+next : 'Gold earned';
  tell(text);
  menu([{ id: 'challenge-again', label: 'Race again', note: target, speak: 'Race again. '+target+'.', activate: () => launchChallenge(c.id) },
    { id: 'challenge-back', label: 'Single races', note: 'Choose another course', activate: challengeMenu },
    { id: 'title', label: 'Title screen', activate: SCREENS.title }], { say: text, first: 'challenge-again' });
}

// ---- The practice lap ----
let lesson = null; // while practising: { back }, where to go afterwards
const point = at => { $('game').dataset.look = at || ''; };
function talker(who) { $('talker').innerHTML = who ? face(who) : ''; $('talker').hidden = !who; }
function learn(back) {
  lesson = { back }; race = null;
  const pick = (text, first) => {
    show('Your switches', text, { place: 'garage', who: ['tozz'] }); talker('tozz');
    const wrong = id => ({ id, label: id === 'bucket' ? 'A bucket' : 'A chicken', activate: () => pick(L.SWITCHES[id]) });
    menu([wrong('bucket'), { id: 'kart', label: 'The kart', activate: startLap }, wrong('chicken')], { say: text, first });
  };
  pick(howTo()); teaching = true; // kept right if the settings change
}
function startLap() { race = L.practiceRace(); lessonTurn(); }
function lessonTurn(caught = null) {
  raceScreen('Practice lap'); talker('tozz');
  const part = L.TURNS[race.leg], risky = ['drive', 'floor', 'creep'].some(c => step(race, c).caught === 'you');
  point(part ? part.look : risky ? 'menu' : null);
  turn(caught === 'you' ? L.GRABBED : part ? part.text + (risky && !part.only ? ` ${L.DANGER}` : '') : risky ? L.DANGER : places(race));
}
function lessonOver() { const { back } = lesson; lesson = null; race = null; taught = true; savePrefs(); point(null); talker(null); back(); }
function lessonEnd() {
  board(race, { plans: false }); view = look(race); redraw(); point(null);
  const text = race.order[0] === 'you' ? L.WON : L.LOST; tell(text); // stays on the race screen
  menu([{ id: 'done', label: 'Got it', note: 'Finish the practice lap', activate: lessonOver }, { id: 'again', label: 'Once more', note: 'Drive the lap again', activate: startLap }], { say: text, first: 'done' });
}

// ---- The race screen ----
function raceScreen(name) { teaching = false;
  screen = 'race'; scene = null; $('game').dataset.screen = 'race';
  $('scene').hidden = true; $('race').hidden = false; $('hunger').hidden = false;
  $('title').textContent = name; $('purse').textContent = ''; $('lanes').replaceChildren();
}
const places = s => { const line = standings(s), i = line.findIndex(c => c.id === 'you'); return i ? `You are ${nth(i)}. ${cap(nameOf(line[0].id))} leads.` : 'You are in front!'; };
function planText(id) {
  const p = rivalPlan(race, id), at = p === 'trick' || p === 'paid' ? trickTarget(race, id) : null;
  return { text: p === 'trick' ? `Will throw a chicken at ${nameOf(at)}` : p === 'paid' ? `Will pay for a chicken at ${nameOf(at)}` : `Will ${LABEL[p].toLowerCase()}`, you: at === 'you' };
}
const face = id => { const [x, y, w] = CAST[`${id}-front`]; return `<span class="face" aria-hidden="true"><i style="width:${w}px;background-position:-${x}px -${y}px"></i></span>`; };
function board(s, { plans = true, hunger = s.hunger, leg = s.leg } = {}) {
  const max = s.t.hungerMax, loud = loudest(s.cars), you = s.cars[0];
  const rank = standings(s).findIndex(c => c.id === 'you') + 1;
  $('place-number').textContent = rank + ' / ' + s.cars.length;
  $('race-place').setAttribute('aria-label', 'Place ' + rank + ' of ' + s.cars.length);
  $('hbar').replaceChildren(...Array.from({ length: max }, (_, i) => { const e = document.createElement('i'); if (i < hunger) e.className = 'on'; return e; }));
  $('htext').textContent = `${Math.min(hunger, max)} of ${max}`;
  $('road').innerHTML = [0, 1, 2].map(i => { const k = ROADS[s.road[leg + i]]; return `<div><b><span>${['Now', 'Next', 'Then'][i]}: </span>${k ? k.name : 'the end'}</b><small>${k ? k.note : '&nbsp;'}</small></div>`; }).join('');
  // Same order as the track: you are at the bottom, nearest.
  $('lanes').innerHTML = [...s.cars].reverse().map(c => {
    const p = c.id !== 'you' && plans ? planText(c.id) : null, isLoud = c.id === loud.id && c.noise > 0;
    const sub = c.id === 'you' ? [s.t.chickens ? `Chickens ${you.chickens}` : '', you.damage ? `top speed -${you.damage}` : ''].filter(Boolean).join(', ') || 'Rivet' : p ? p.text : '&nbsp;';
    const left = distanceRemaining(s, c);
    return `<div class="lane ${c.id} ${isLoud ? 'loud' : ''}">${face(c.id)}<div class="top"><b>${c.id === 'you' ? 'You' : cap(nameOf(c.id).replace('the ', ''))}</b><span class="distance" aria-label="${left} spaces to finish">${left} left</span></div><div class="details"><span class="noise">${isLoud ? 'Loudest ' : 'Noise '}${c.noise}</span> <span class="plan ${p && p.you ? 'at-you' : ''}">${sub}</span></div><div class="way"><i></i></div></div>`;
  }).join('');
}
const look = (s, extra = {}) => ({ race: lesson ? 'loop' : challenge ? S.RACES[Q.challengeFor(challenge.id).track].id : S.RACES[run.season.race].id, finish: s.t.finish, kind: s.road[Math.min(s.leg, s.road.length - 1)], cars: s.cars.map(c => ({ id: c.id, pos: c.pos })), rider: !lesson && !challenge && run.season.rides ? 'midge' : null, loud: loudest(s.cars).noise ? loudest(s.cars).id : null, ...extra });

function tell(text, alarm = false) { $('text').textContent = text; $('words').classList.toggle('alarm', alarm); }
function turn(news) {
  screen = 'race'; board(race); view = look(race); tell(news); redraw();
  const me = race.cars[0], kind = race.road[race.leg], hasChickens = race.t.chickens > 0;
  const part = lesson && L.TURNS[race.leg], only = part && part.only;
  const items = CHOICES.filter(c => only ? c === only : c !== 'trick' || hasChickens).map(c => {
    if (!canChoose(race, c)) return { id: c, label: 'Throw a chicken', note: 'None left', disabled: true, activate() {} };
    const e = effect(kind, c, me, race.t, race.parts), o = step(race, c);
    const label = c === 'trick' ? `Chicken at ${nameOf(trickTarget(race, 'you'))}` : LABEL[c];
    const quiet = Math.min(me.noise, TUNE.creepQuiet);
    const noise = c === 'creep' ? (quiet ? `${quiet} quieter` : 'no noise') : c === 'trick' ? `${race.t.trickNoise} noise to them` : `noise ${e.noise}`;
    const hit = o.caught ? `Manticore gets ${o.caught === 'you' ? 'YOU' : nameOf(o.caught)}` : 'No attack';
    return { id: c, label, note: [`Move ${e.move}, ${noise}`, { t: hit, hit: o.caught === 'you' }], speak: `${label}. Move ${e.move}, ${noise}. ${hit.replace('YOU', 'you')}.`, ghost: o.state.cars[0].pos, activate: () => play(c) };
  });
  items.push({ id: 'more', label: 'More', note: ['Hear the race,', 'settings, leave'], speak: 'More', activate: more });
  menu(items, { say: news, first: only || 'drive' });
}
function more() {
  const back = lesson ? lessonTurn : challenge ? challengeRace : SCREENS.race;
  const s = lesson || challenge ? {} : run.season, j = S.JOBS[s.race], job = j && s.job === j.id ? ` The King's job: ${j.short.toLowerCase()}.` : '';
  const line = standings(race).map((c, i) => `${nth(i)}, ${nameOf(c.id)}, ${distanceRemaining(race, c)} spaces to finish, noise ${c.noise}`).join('. ');
  const hear = () => {
    const t = `${line}. Hunger ${race.hunger} of ${race.t.hungerMax}.${job}`;
    const plans = race.cars.slice(1).map(c => `${cap(nameOf(c.id))} ${planText(c.id).text.toLowerCase()}`).join('. ');
    // Rival plans remain visible in their lanes; speech also reads them out.
    tell(t); open('hear', `${t} ${plans}.`);
  };
  const who = () => { const t = race.cars.slice(1).map(c => `${cap(nameOf(c.id))}: ${RIVALS.find(r => r.id === c.id).habit}`).join(' '); tell(t); open('who', t); };
  const open = (first, say) => menu([
    { id: 'back', label: 'Back to the race', activate: back },
    { id: 'hear', label: 'Hear the race', note: 'Places, distance, noise and plans', activate: hear },
    { id: 'who', label: 'Know your rivals', note: 'What each driver always does', activate: who },
    { id: 'set', label: 'Settings', note: 'Switches and speech', activate: () => settings(back) },
    { id: 'quit', label: 'Leave', note: lesson ? 'Stop the practice lap' : challenge ? 'Your single race is saved' : 'Your season is saved', activate: () => lesson ? lessonOver() : challenge ? challengeMenu() : SCREENS.title() },
  ], { first, say });
  tell(`The race is waiting for you.${job}`); open('back', '');
}

// One frame loop for the short animations. Skips straight to the end when motion is reduced.
const tween = (ms, f) => new Promise(done => {
  if (still() || document.hidden) { f(1); redraw(); return setTimeout(done, 350); }
  const t0 = performance.now(); let over = false;
  const end = () => { if (!over) { over = true; f(1); redraw(); done(); } };
  const tick = t => { if (over) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)); if (k >= 1) return end(); f(k); redraw(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick); setTimeout(end, ms + 400); // never hang if frames stop
});
const ease = k => 1 - (1 - k) ** 3;

async function play(choice) {
  const before = race, o = step(race, choice), after = o.state;
  if (challenge) { challenge.race = after; store.write('challenge-run', challenge); }
  else if (!lesson) { run.race = after; save(); } // saved first, so leaving mid-animation loses nothing
  scan.open([]); [...$('menu').children].forEach(b => { b.disabled = true; }); speech.cancel(); ghost = null;
  const start = Object.fromEntries(before.cars.map(c => [c.id, c.pos])), base = look(before, { loud: null }), close = still() ? 0 : 1;
  tell(`${LABEL[choice]}!`);
  const birds = o.throws.map(t => ({ ...t, k: 0 }));
  await tween(650, k => { view = { ...base, bump: k < 1, cars: before.cars.map(c => ({ id: c.id, pos: start[c.id] + (o.reached[c.id] - start[c.id]) * ease(k) })) }; });
  const there = view.cars;
  if (birds.length) await tween(520, k => { view = { ...base, cars: there, birds: birds.map(b => ({ ...b, k })) }; });
  const news = [];
  const hits = o.throws.filter(t => t.from === 'you' || t.to === 'you' || o.caught === t.to);
  for (const t of hits) news.push(`${cap(nameOf(t.from))} hit ${nameOf(t.to)} with a chicken.`);
  if (o.caught) {
    const lane = after.cars.findIndex(c => c.id === o.caught), from = o.reached[o.caught], to = after.cars[lane].pos;
    board({ ...before, cars: before.cars.map(c => ({ ...c, pos: o.reached[c.id], noise: o.heard[c.id] })) }, { plans: false, hunger: before.t.hungerMax });
    tell('Here it comes...', true);
    await tween(480, k => { view = { ...base, cars: there, beast: { lane, pos: from + (1 - k) * 7, lift: Math.sin(k * Math.PI) * 26 }, zoom: close * ease(k), loud: o.caught }; });
    await tween(560, k => { const pos = from + (to - from) * ease(k); view = { ...base, cars: there.map(c => c.id === o.caught ? { id: c.id, pos } : c), beast: { lane, pos: pos + 1, lift: 0 }, zoom: close * (1 - k) }; });
    news.unshift(`The manticore grabbed ${nameOf(o.caught)}!`);
  }
  race = after;
  if (lesson) return race.over ? lessonEnd() : lessonTurn(o.caught);
  if (race.over) return challenge ? challengeFinished() : finished();
  turn([...news, places(race)].join(' '));
}
function finished() {
  board(race, { plans: false }); view = look(race); redraw();
  const i = race.order.indexOf('you'), text = i ? `${cap(nameOf(race.order[0]))} wins. You came ${nth(i)}.` : 'You are first over the line!';
  tell(text);
  menu([{ id: 'next', label: 'Carry on', activate() { achieve(Won.fromRace(race)); const r = S.finishRace(run.season, race); race = null; go('result', { season: r.season, notes: r.notes, race: null }); } }], { say: text });
}

hub.start(); achieve(Won.fromBest(store.read('best') || {}));
// Images/font, renderer module and packed meshes are independent downloads.
// Keep the title/menu behind the same ready barrier so there is no animation
// or choice change after the player starts scanning.
const three = Promise.all([
  import('./art3d.mjs'),
  fetch(new URL('../assets/models.bin', import.meta.url)).then(response => {
    if (!response.ok) throw new Error('Model download failed: ' + response.status);
    return response.arrayBuffer();
  }),
]).then(async ([m, data]) => { await m.start(data); return m; })
  .catch(e => { console.info('No 3D here, using flat pictures.', e.message); return null; });
const [, , renderer] = await Promise.all([A.ready, document.fonts.ready, three]);
D3 = renderer;
SCREENS.title();
