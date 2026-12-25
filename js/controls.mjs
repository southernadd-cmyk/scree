// Player-facing instructions describe switch roles, never the Hub's underlying key mapping.
export function switchNames() {
  return { next: 'Next switch', select: 'Select switch' };
}

// c: { auto, brake, parking, touch, next, select }
export function helpLine(c, { parked = false, braked = false } = {}) {
  if (c.touch) return 'Tap what you want.';
  if (!c.auto) return 'Next switch moves. Select switch chooses. Hold Next switch to go back.';
  if (parked) return 'Parked. Press your switch to start scanning.';
  if (braked) return 'Paused. Next switch: resume. Your switch: choose.';
  return 'Wait for the highlight, then press your switch to choose.';
}
export function lessonLine(c, colour = 'yellow') {
  const end = 'There is never a hurry. Try it: choose the kart.';
  if (c.touch) return `Tap what you want. ${end}`;
  if (!c.auto) return `Next switch moves the ${colour} highlight. Select switch chooses. Hold Next switch to go back. ${end}`;
  const start = c.parking !== 'off' ? `Press your switch to start the ${colour} highlight moving. When it is on what you want, press your switch again.`
    : `The ${colour} highlight moves by itself. When it is on what you want, press your switch.`;
  return `${start} ${end}`;
}
export const modeNote = c => c.auto ? 'The highlight moves by itself' : 'Next switch moves; Select switch chooses';
