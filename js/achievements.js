// Achievements for the Switch Game Hub (switch/docs/game-achievements.md): which ones a player's own
// progress has earned, as messages. The list players see is in hub.config.json. Words and rules only;
// hub.js sends them. The hub ignores repeats, so these can be worked out again at any time.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScreeAchievements = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const unlock = id => ({ type: 'hub-achievement-unlocked', achievementId: id });
  const step = (event, id) => ({ type: 'hub-achievement-progress', eventId: event, occurrenceId: String(id) });

  // season: the season being raced (season.mjs).
  function fromSeason(s) {
    const out = [];
    if (s.places.includes(1)) out.push(unlock('first-win'));
    if (s.places[5] === 1) out.push(unlock('beat-the-king'));
    if (s.midge === 'well') out.push(unlock('midge-is-well'));
    if (s.debt <= 0) out.push(unlock('debt-paid'));
    return out;
  }
  // A finished race (rules.mjs): won without the manticore ever grabbing you.
  const fromRace = race => race.over && race.order[0] === 'you' && !race.cars.find(c => c.id === 'you').caught ? [unlock('quiet-win')] : [];
  // best: the endings this player has found.
  const fromBest = best => Object.keys(best).filter(e => best[e]).map(e => step('ending-found', e));
  return { fromSeason, fromRace, fromBest };
});
