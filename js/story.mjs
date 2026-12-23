// Every word of the story. {place, who, text} are scenes; the screens add the choices.
export const INTRO = [
  { place: 'street', who: ['midge', 'you', 'tozz'], title: 'Goblin Town', text: 'You are Rivet. Your gang is Midge, who mends engines, and Tozz, who finds things. All three of you owe the Goblin King 40 shards for the roof over your heads.' },
  { place: 'hall', who: ['king'], title: 'The Goblin King', text: '"Scree, little one. Race for me. Six races. Pay up by the end, or you drive for me forever. And a tip: out there, the manticore eats the loudest."' },
  { place: 'garage', who: ['midge', 'tozz'], title: 'The garage', text: 'Midge coughs into her sleeve. "It\'s only engine smoke." Tozz shakes his head at you. "She needs real medicine. And there\'s a road out of here, Rivet. All the way to Obsidian City."' },
];
export const BRIEF = [
  { place: 'street', track: true, who: ['you'], text: 'A lap of the town, with half of it hanging out of windows to watch.' },
  { place: 'street', track: true, who: ['tozz', 'you'], text: 'Tozz drops two angry chickens in your lap. "From the market. You\'ll see."' },
  { place: 'mine', who: ['midge', 'you'], text: 'The Slime Works. Everything is green, and some of it is moving.' },
  { place: 'valley', who: [], beast: true, text: 'The mines here all failed, because the miners kept being eaten. The goblins thought it sounded perfect for racing.' },
  { place: 'mine', who: ['tozz', 'you'], text: 'The Old Mine. Tozz whispers hello, and the dark says it back, louder.' },
  { place: 'city', track: true, who: ['king', 'you'], text: '"Last one, little one," says the King, climbing into a golden car. The road runs all the way to Obsidian City.' },
];
export const JOB = {
  1: { text: 'The King leans on your car. "I\'ve told some friends you\'ll do badly today. Come fourth or worse and there\'s 10 shards in it. Shake on it and then finish higher, and I add 5 to your debt."', yes: 'You shake his hand. It is sticky.', no: '"Suit yourself." Echo the imp heard it all. "You said no to him," he says. "No," he tries it out. "No." He likes how it sounds.' },
  2: { text: '"Gristle owes me and won\'t pay. See that the manticore grabs him today. 10 shards. Fail me and I add 5 to your debt."', yes: 'Gristle waves at you from the grid. You look at your gloves.', no: 'You walk over and warn Gristle. He stares at you for a long time. "Nobody warns me," he says. "I\'ll remember it."' },
  4: { text: '"Those twins have been saying I should be voted for. Voted! Get either one of them grabbed. 14 shards. Fail me and I add 5 to your debt."', yes: 'Nix and Pip are sharing a sandwich. You don\'t go over.', no: 'You tell the twins. They answer together. "Then we\'ve got your back. Both our backs have got your back."' },
};
export const MIDGE = { text: 'Midge climbs into the passenger seat. "I\'ve got two more chickens and a good arm. Let me come." If you are grabbed with her aboard, she will be hurt.', yes: 'She grins all the way to the start line.', no: '"Fine. I\'ll shout from the wall, then." She does, too.' };

const NAMES = { ghoul: 'Gristle', kob1: 'Nix', kob2: 'Pip', imp: 'Echo' };
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
export const names = ids => list(ids.map(i => NAMES[i]).filter(Boolean));

export function resultText(season, notes) {
  const out = [];
  if (notes.job === true) out.push({ throw: `The King pays you ${notes.pay} shards for losing.`, ghoul: `The King pays you ${notes.pay} shards. Gristle limps past. He knows. He will aim for you now.`, twins: `The King pays you ${notes.pay} shards. The twins aren't sharing jokes any more. They will aim for you now.` }[notes.jobId]);
  if (notes.job === false) out.push('You didn\'t do the King\'s job. He adds 5 to your debt.');
  if (notes.midgeHurt) out.push('Midge was thrown clear when it hit. Her arm is broken, and the cough is worse.');
  if (notes.cleared) out.push('You count out the last of your debt into the King\'s hand. You owe nobody.');
  return out.join(' ');
}
export const LAST = 'Past the line, the engines tick as they cool. Behind you is Goblin Town. Ahead, the gates of Obsidian City are open, and nobody is guarding them.';

export function endingText(s, id) {
  const f = names(s.friends), g = names(s.grudges);
  const T = {
    open: { place: 'dawn', ride: ['you', 'midge', 'tozz'], text: `You don't stop. Midge is laughing, and she isn't coughing. Nobody follows, because you owe nobody anything. ${f ? `${f} race you as far as the bridge, then turn back, horns blaring.` : 'It is a quiet road, and a long one, and it is yours.'}` },
    seat: { place: 'dawn', ride: ['you', 'tozz'], text: `You and Tozz drive until the smoke is gone. Midge is in a bed in the city's sick house, ${s.midge === 'hurt' ? 'with her arm in plaster' : 'too ill to travel'}. "Go," she said. "Come back with a better engine." Her seat stays empty. You keep the radio on her station.` },
    mirror: { place: 'city', ride: ['you', 'midge', 'tozz'], text: `You all get out, and Midge is well. But you still owe ${s.debt} shards, and the Goblin King does not forget numbers. Every set of lamps in the mirror might be his.` },
    better: { place: 'hall', who: ['tozz', 'you', 'midge'], text: `You beat the King in front of everyone, and by the oldest rule in Goblin Town, that makes the chair yours. You tear up the debts first, all of them. ${f} are in and out of the hall all day. The door has no lock now.` },
    same: { place: 'hall', who: ['you'], text: `The chair is yours, by the oldest rule in Goblin Town. It is colder than it looks. ${g ? `${g} won't meet your eye.` : 'Nobody comes to cheer.'} On the first morning a thin child comes in, owing 40 shards. "Six races," you hear yourself say.` },
    home: { place: 'garage', who: ['midge', 'you', 'tozz'], text: `You turn round and go home. No debt, no cough, and the roof is yours. Midge paints a sign: RIVET AND FRIENDS, ENGINES MENDED. ${f ? `${f} are your first customers.` : 'It takes a while, but customers come.'}` },
    bed: { place: 'garage', who: ['you', 'tozz'], text: 'You go home owing nothing. The King even shakes your hand. But Midge\'s bench is empty, and she is behind the curtain, sleeping badly. You paid everyone except her.' },
    again: { place: 'street', who: ['king', 'you'], text: `You go home, and the King is waiting on your step. "${s.debt} shards short. Never mind," he says kindly, and that is the worst of it. "There's always another season."` },
  };
  return T[id];
}
export const HINTS = {
  open: 'Leave with nothing owed and nobody left behind.', seat: 'Drive away without everyone.', mirror: 'Run, still owing.',
  better: 'Win the last race with friends and no enemies.', same: 'Win the last race and take the chair, short of friends.',
  home: 'Go home with everyone well and nothing owed.', bed: 'Pay the King before you pay for medicine.', again: 'Go home still owing.',
};

export const CREDITS = [
  { place: 'street', who: ['tozz', 'you', 'midge'], text: 'Characters: Forgotten Runes Wizard\'s Cult, by Magic Machine, used for non-commercial play. This is a fan-made game. Magic Machine did not make or endorse it.' },
  { place: 'valley', ride: ['you'], text: 'Karts: Modular Karts by Zsky, patreon.com/Zsky, licence CC BY 4.0, redrawn here as pixel art. Race track: Keith at Fertile Soil Productions. Lettering: Flavors by Sideshow, and Lexend. 3D: three.js.',
    say: 'Karts: Modular Karts by Zsky, licence C C BY 4, redrawn here as pixel art. Race track: Keith at Fertile Soil Productions. Lettering: Flavors by Sideshow, and Lexend. 3D: three.js.' },
];
