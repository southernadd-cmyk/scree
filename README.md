# Scree!
Turn-based goblin racing for one or two switches. Going fast is loud, and the manticore eats the loudest.
Six races, one debt, eight endings. No time limits.

- **Play locally:** `node tools/serve.cjs 8157`, then open http://localhost:8157
- **Rules tests:** `node --test`
- **Balance:** `node sim-season.mjs 150` plays whole seasons with twelve kinds of player. Numbers to tune are in `rules.mjs` (`TUNE`) and `season.mjs`.
- **Browser check:** `node tools/check-browser.cjs [screenshot folder]` plays four seasons with key presses at four screen sizes. It borrows Playwright and axe-core from `../switch`.

## Pictures
The karts, track and places are 3D (three.js); goblins, chickens and the manticore are flat pixel sprites standing in it. `js/art3d.mjs` draws it all. `js/art.mjs` is the flat side view, used when a computer has no 3D or the player picks "Flat pictures" in Settings. `tools/build_models.py` packs the 3D models.

## Credits
See [CREDITS.md](CREDITS.md). The Forgotten Runes characters are for non-commercial use only, and the karts are by Zsky (CC BY 4.0).

This is a fan-made game. It is not made or endorsed by Magic Machine.
