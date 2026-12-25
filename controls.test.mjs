import { test } from 'node:test';
import assert from 'node:assert/strict';
import { switchNames, helpLine, lessonLine, modeNote } from './js/controls.mjs';
const hub = p => switchNames(true, () => JSON.stringify(p));
const two = { auto: false, brake: true, parking: 'off' }, one = { ...two, auto: true };
const roles = { next: 'Next switch', select: 'Select switch' };

test('the displayed switch roles do not depend on the underlying mapping', () => {
  assert.deepEqual(switchNames(false, () => '{"nextKey":"KeyF","selectKey":"KeyJ"}'), roles);
  assert.deepEqual(hub({}), roles);
  assert.deepEqual(hub({ nextKey: 'KeyF', selectKey: 'Digit1' }), roles);
  assert.deepEqual(hub({ nextKey: 'MouseLeft', selectKey: 'ArrowRight' }), roles);
  for (const bad of [() => null, () => 'nonsense', () => { throw new Error(); }, () => '{"nextKey":"<b>","selectKey":"KeyJ"}']) assert.deepEqual(switchNames(true, bad), roles);
});
test('the instructions fit every setup', () => {
  const fj = hub({ nextKey: 'KeyF', selectKey: 'KeyJ' }), mouse = hub({ nextKey: 'MouseLeft', selectKey: 'MouseRight' });
  assert.match(lessonLine({ ...two, ...fj }, 'cyan'), /^Next switch moves the cyan highlight\. Select switch chooses\. Hold Next switch to go back\./);
  assert.match(lessonLine({ ...two, ...mouse }), /^Next switch moves .* Select switch chooses\. Hold Next switch to go back\./);
  assert.match(lessonLine({ ...one, ...fj }), /moves by itself\. When it is on what you want, press your switch\./);
  assert.match(lessonLine({ ...one, ...mouse, parking: 'auto' }), /^Press your switch to start the yellow highlight moving\. .* press your switch again\./);
  assert.doesNotMatch(lessonLine({ ...one, ...fj, brake: false }) + helpLine({ ...one, ...fj, brake: false }), /paus/i);
  assert.doesNotMatch(lessonLine(one) + helpLine(one), /paus|Next switch|Select switch/i);
  assert.equal(helpLine({ ...two, ...fj, touch: true }), 'Tap what you want.');
  assert.match(helpLine(one, { braked: true }), /Paused/);
  assert.match(helpLine(one, { parked: true }), /Press your switch to start scanning/);
  for (const c of [two, one]) for (const names of [fj, mouse, switchNames(true, () => null)]) for (const parking of ['off', 'auto']) for (const at of [{}, { parked: true }, { braked: true }]) {
    const k = { ...c, ...names, parking }; assert.doesNotMatch(helpLine(k, at) + lessonLine(k) + modeNote(k), /Space|Enter|undefined/);
  }
});
