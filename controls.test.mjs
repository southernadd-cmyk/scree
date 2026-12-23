import { test } from 'node:test';
import assert from 'node:assert/strict';
import { switchNames, helpLine, lessonLine, modeNote } from './js/controls.mjs';
const hub = p => switchNames(true, () => JSON.stringify(p));
const two = { auto: false, brake: true, parking: 'off' }, one = { ...two, auto: true };

test('the switches are named as the player set them', () => {
  assert.deepEqual(switchNames(false, () => '{"nextKey":"KeyF","selectKey":"KeyJ"}'), { next: 'Space', select: 'Enter' }); // on its own, only Space and Enter work
  assert.deepEqual(hub({}), { next: 'Space', select: 'Enter' });
  assert.deepEqual(hub({ nextKey: 'KeyF', selectKey: 'Digit1' }), { next: 'F', select: '1' });
  assert.deepEqual(hub({ nextKey: 'MouseLeft', selectKey: 'ArrowRight' }), { next: 'Left click', select: 'Right arrow' });
  for (const bad of [() => null, () => 'nonsense', () => { throw new Error(); }, () => '{"nextKey":"<b>","selectKey":"KeyJ"}']) assert.equal(switchNames(true, bad).next, 'Your move switch');
});
test('the instructions fit every setup', () => {
  const fj = hub({ nextKey: 'KeyF', selectKey: 'KeyJ' }), mouse = hub({ nextKey: 'MouseLeft', selectKey: 'MouseRight' });
  assert.match(lessonLine({ ...two, ...fj }, 'cyan'), /^F moves the cyan highlight\. J chooses\. Hold F to go back\./);
  assert.match(lessonLine({ ...two, ...mouse }), /^Left click moves .* Right click chooses\. Hold left click to go back\./);
  assert.match(lessonLine({ ...one, ...fj }), /moves by itself\. When it is on what you want, press J\. F pauses it\./);
  assert.match(lessonLine({ ...one, ...mouse, parking: 'auto' }), /^Right click to start the yellow highlight moving\. .* right click again\./);
  assert.doesNotMatch(lessonLine({ ...one, ...fj, brake: false }) + helpLine({ ...one, ...fj, brake: false }), /paus/i);
  assert.equal(helpLine({ ...two, ...fj, touch: true }), 'Tap what you want.');
  for (const c of [two, one]) for (const names of [fj, mouse, switchNames(true, () => null)]) for (const parking of ['off', 'auto']) for (const at of [{}, { parked: true }, { braked: true }]) {
    const k = { ...c, ...names, parking }; assert.doesNotMatch(helpLine(k, at) + lessonLine(k) + modeNote(k), /Space|Enter|undefined/);
  }
});
