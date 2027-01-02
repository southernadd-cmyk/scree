# Scree!
Turn-based goblin racing for one or two switches. Going fast is loud, and the manticore eats the loudest.
Six races, one debt, eight endings. No time limits.

- **[Play Scree!](https://southernadd-cmyk.github.io/scree/)** · [Switch Game Hub](https://southernadd-cmyk.github.io/switch/) · [Hub accessibility guide](https://github.com/southernadd-cmyk/switch/blob/main/accessibility.md)
- **Play locally:** `node tools/serve.cjs 8157`, then open http://localhost:8157
- **Rules tests:** `node --test`
- **Pages build:** `npm ci --ignore-scripts && npm run build` writes the release to `site/` with split, content-versioned browser modules. The ordinary source server remains unchanged. To test the published build locally, run `SCREE_SITE_ROOT=site node tools/serve.cjs 8157`.
- **Balance:** `node sim-season.mjs 150` plays whole seasons with twelve kinds of player. Numbers to tune are in `rules.mjs` (`TUNE`) and `season.mjs`.
- **Browser check:** `node tools/check-browser.cjs [screenshot folder]` plays four seasons with key presses at four screen sizes. It borrows Playwright and axe-core from `../switch`.

## How to race

Each turn, drive, floor it, creep to reduce noise or use a chicken to distract a rival. Watch the manticore's hunger and the road ahead: slime, hills, tunnels and wind change the best decision. Race position, noise, distance to finish and the rival plans help you choose; the fastest move is not always the safest. The timber-and-brass cockpit keeps the track alongside a place indicator, hunger gauge, the current and next two road sections, and a racer board showing each kart's distance, noise and next plan. The same rules apply in the flat picture view.

Between the six races, spend prize money on kart upgrades, Midge's medicine or the King's debt. The King's offers can earn you money or turn rivals against you. Your season's decisions determine which of eight endings you see. Choose Gentle for an easier start, or Wild for the full racing challenge.

## Season records

After a race, optionally select **Season standings** for personal finishes, total race purses (excluding jobs), friends and grudges, recorded full race results and a season points table. First earns six points down to one for sixth, equal points share a rank, and a driver scores only in races they enter. Points are a display-only record; they do not change shards, debt, story choices or endings. Earlier saves retain your personal finishing positions but may not have complete rival results; the table uses only recorded races. Selecting Back returns to the same result without paying again.


## Single races

Choose **Single races** from the title screen for six standalone challenges: Town Loop (no chickens), Chicken Market (two chickens and hills), Manticore Valley (a fixed muffler and a hungry manticore), Slime Works (fat wheels that ignore slime), The Old Mine (echo tunnels and a coop with three chickens), and The Obsidian Road (bone armour and a showdown with the King). Each course repeats the same grid, road and starting equipment. Try to improve your best finishing place; ties prefer fewer manticore grabs, then fewer turns. Earn Bronze for a top-three finish, Silver for winning, or Gold for winning without any grabs. The single-race menu shows your medals, next target and progress across all six courses; existing personal bests automatically qualify for their medals. There are no real-time limits. An unfinished challenge can be resumed, or replaced after confirmation. Results and unfinished races are stored separately per profile. They never affect the season, purses, endings or campaign achievements.

## Learning to play
The first season offers a practice lap, and "How to play" on the title screen repeats it. `js/lesson.mjs` holds the lap and Tozz's words; it uses the real race rules.

- **One switch:** wait for the highlight, then press your switch to choose.
- **Two switches (manual scanning):** Next switch moves the highlight; Select switch chooses. Holding Next to move backwards is optional.
- Speech, scanning speed and display options support untimed decisions. The Hear the race choice reads standings, distances and rival plans aloud. Visual choices and flat pictures provide alternatives.
- `js/controls.mjs` describes the physical switch roles and handles the player's input mode, touch, pausing and parking.

## Hub
`hub.config.json` describes the game to the Switch Game Hub. The current manifest opts into the Switch Game Hub. Inside the hub the game uses supported switch, speech and display settings, keeps a local season per player, and has an Exit Game choice to return to the Hub. Standalone saves remain separate. Browser checks emulate switches; physical-switch acceptance, speech quality and WCAG certification are not established by these tests. The Hub maintainer reported physical one- and two-switch testing of the then-listed versions on 23 December 2026; see the [dated evidence](https://github.com/southernadd-cmyk/switch/blob/main/accessibility.md#evidence-available). This does not establish physical-device acceptance of later builds. `node tools/check-hub.cjs [hub folder]` tests that in the real hub. `node tools/build_cover.cjs` remakes the pictures for the hub card and link previews.

## Pictures
The karts, track and places are 3D (three.js); goblins, chickens and the manticore are flat pixel sprites standing in it. `js/art3d.mjs` draws it all. `js/art.mjs` is the flat side view, used when a computer has no 3D or the player picks "Flat pictures" in Settings. `tools/build_models.py` packs the 3D models.

## Credits
See [CREDITS.md](CREDITS.md). The Forgotten Runes characters are for non-commercial use only, and the karts are by Zsky (CC BY 4.0).

This is a fan-made game. It is not made or endorsed by Magic Machine.

## Licence

The [MIT licence](LICENSE) covers this game's own source code only. The Forgotten Runes characters are not covered by it and are for non-commercial use only. The karts (CC BY 4.0), the fonts and other third-party work keep their own licences: see [CREDITS.md](CREDITS.md).
