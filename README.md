# Scree!
Turn-based goblin racing for one or two switches. Going fast is loud, and the manticore eats the loudest.
Six races, one debt, eight endings. No time limits.

- **Play:** https://southernadd-cmyk.github.io/scree/
- **Play locally:** `node tools/serve.cjs 8157`, then open http://localhost:8157
- **Rules tests:** `node --test`
- **Balance:** `node sim-season.mjs 150` plays whole seasons with twelve kinds of player. Numbers to tune are in `rules.mjs` (`TUNE`) and `season.mjs`.
- **Browser check:** `node tools/check-browser.cjs [screenshot folder]` plays four seasons with key presses at four screen sizes. It borrows Playwright and axe-core from `../switch`.

## Learning to play
The first season offers a practice lap, and "How to play" on the title screen repeats it. `js/lesson.mjs` holds the lap and Tozz's words; it uses the real race rules. `js/controls.mjs` words every instruction that names a switch for the player's own setup: one or two switches, their own keys or clicks from the hub, touch, pausing and parking.

## Hub
`hub.config.json` describes the game to the Switch Game Hub. The hub lists it once `hubs.switch` is `true` on the published site; until then it is not listed. Inside the hub the game uses the hub's switch, speech and display settings, keeps a season per player, and has an Exit button. `node tools/check-hub.cjs [hub folder]` tests that in the real hub. `node tools/build_cover.cjs` remakes the pictures for the hub card and link previews.

## Pictures
The karts, track and places are 3D (three.js); goblins, chickens and the manticore are flat pixel sprites standing in it. `js/art3d.mjs` draws it all. `js/art.mjs` is the flat side view, used when a computer has no 3D or the player picks "Flat pictures" in Settings. `tools/build_models.py` packs the 3D models.

## Credits
See [CREDITS.md](CREDITS.md). The Forgotten Runes characters are for non-commercial use only, and the karts are by Zsky (CC BY 4.0).

This is a fan-made game. It is not made or endorsed by Magic Machine.

## Licence

The [MIT licence](LICENSE) covers this game's own source code only. The Forgotten Runes characters are not covered by it and are for non-commercial use only. The karts (CC BY 4.0), the fonts and other third-party work keep their own licences: see [CREDITS.md](CREDITS.md).
