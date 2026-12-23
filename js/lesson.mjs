// The practice lap: Tozz teaches by letting you drive. It uses the real race rules, on a grid
// chosen so that the third turn always shows the manticore grabbing somebody else. No screen code.
import { newRace } from '../rules.mjs';
export function practiceRace() {
  const s = newRace(7, { field: ['ghoul', 'lich'], tune: { finish: 16, headStart: 1, hungerMax: 10, chickens: 0 } });
  return { ...s, road: s.road.map((_, i) => i === 4 ? 'scree' : 'open') };
}
// First, the switches themselves: find the kart among three things.
export const SWITCHES = {
  two: 'Space moves the yellow highlight. Enter chooses. Hold Space to go back. There is never a hurry. Try it: choose the kart.',
  one: 'The yellow highlight moves by itself. Press Enter when it is on what you want. Space pauses it. There is never a hurry. Try it: choose the kart.',
  right: 'That\'s the one. In you get.', bucket: 'That\'s a bucket. It doesn\'t go very fast. Try again: choose the kart.', chicken: 'That\'s a chicken. You\'ll meet more of those later. Try again: choose the kart.',
};
// One idea a turn. `only`: the single move on offer. `look`: the part of the screen being talked about.
export const TURNS = [
  { only: 'drive', look: 'you', text: 'First over the checkered line wins. Drive is steady: 2 spaces, 1 noise. The yellow box on the road shows where you will land.' },
  { only: 'floor', look: 'hunger', text: 'Now Floor it: 4 spaces, but 3 noise. Every noise goes in the Hunger bar at the top.' },
  { only: 'creep', look: 'loud', text: 'You are the loudest now, and the bar is nearly full. When it fills, the manticore grabs the loudest. Time to Creep: 1 space, and 2 quieter.' },
  { look: 'menu', text: 'It got Gristle, not you! He goes back 5 spaces, and he is slower now. Your turn to choose. Every button says who the manticore would grab.' },
  { look: 'road', text: 'Look at the top. That is the road now, next, and after that. This is loose scree: Drive and Floor it make 1 extra noise.' },
  { look: 'lanes', text: 'The list says what every rival will do next, so you can plan around them.' },
];
export const DANGER = 'Careful: a move here would get you grabbed. Pick one that does not say YOU.';
export const GRABBED = 'Ouch! That is what it feels like: back 5 spaces, and a slower kart. Creep before the bar fills up.';
export const WON = 'First over the line! Go fast, but never be the loudest when the bar fills. The rest I will teach you when it turns up.';
export const LOST = 'Not first, but you know how it works now. Go fast, but never be the loudest when the bar fills.';
