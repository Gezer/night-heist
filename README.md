# Night Heist

A 2D stealth game made with Cocos Creator 3.8 (TypeScript). You are a thief: 100 levels in ten chapters, 18 kinds of law enforcement, one diamond. A roguelike Night Run of eight heists and a Daily Heist are separate modes.
Plays in any modern phone or desktop browser, in portrait or landscape.

## Play it

First time only (downloads and compiles the official Cocos engine, about 350 MB):

```bash
npm install
npm run setup
```

After that:

| Command | What it does |
| --- | --- |
| `npm start` | Build, then play at http://localhost:8123 |
| `npm run serve:lan` | Same, and prints an address for phones on your Wi-Fi |
| `npm run build` | Build the website into `dist/` |
| `npm test` | Type check, translations, rules, level layouts and bots, about 10 seconds |
| `npm run balance` | Bots play all 100 levels and report win rates |
| `npm run uicheck` | Opens every screen in both languages and sizes, reports text problems (after a build) |
| `npm run perf` | Frame time and memory with a slowed-down processor (after a build) |

## Share it

`dist/` is a plain static website, about 2 MB. Put it on any HTTPS host and send the link.

- **itch.io**: zip the *contents* of `dist/`, upload as an HTML project, tick "This file will be played in the browser".
- **Netlify Drop**: drag the `dist` folder onto https://app.netlify.com/drop.
- **GitHub Pages**: publish `dist/` to a `gh-pages` branch.

On a phone, "Add to Home Screen" gives it an icon, full screen and offline play. Saves live in each player's own browser.
The **Daily Heist** is identical for everybody on the same date, so hauls can be compared.

## Controls

| | Touch | Keyboard |
| --- | --- | --- |
| Sneak / run | Left thumb, gentle / full push | Shift+WASD / WASD |
| Act (hide, K.O., hold to pick, hack, crack) | Big button | Space or E |
| Dash | Arrows button | F or J |
| Gadget / swap | Gadget button / small button | Q or K / Tab |
| Pause | Top right | Esc or P |

## Open it in Cocos Creator

1. Install Cocos Dashboard from https://www.cocos.com/en/creator-download, then Creator **3.8.8** inside it.
2. Dashboard > Project > Import > this folder. Open `assets/scenes/Main.scene` and press Play.
3. Project > Build gives Web Mobile, Android (needs Android Studio, SDK and NDK) and iOS (needs Xcode and an Apple developer account for the store).

Sound is generated with Web Audio, so native Android/iOS builds are silent until audio clips are added. The web version has full sound.

## Languages

Hebrew is the default, with right-to-left menus. A button on the title screen switches to English.
All texts live in `assets/scripts/i18n.ts`; `npm test` fails if a translation is missing.

## Updating without breaking saves

- **Levels** have a permanent number (first value of each row in `levels.ts`). Move a level by moving its whole row. New levels get a new number, removed numbers are never used again.
- **Names** of tricks, gadgets, outfits, badges and so on are stored in saves: do not rename the ids. What players see can change freely in `name` and `i18n.ts`.
- A level that becomes a different job goes into `REVISED`: stars stay, the best time starts over.
- Other changes to stored data: raise `VERSION` in `save.ts`, add an `UPGRADE_STEPS` entry and keep a sample of the old save in `tests/saves`.
- `npm test` fails when any of this is forgotten. After adding content: `npm test -- save --write`.

## Speed on phones

Ground, walls and furniture are painted into one picture that is repainted only when the view leaves it or the light changes (`art/ground.ts`). Slow-moving things are redrawn about 15 times a second, everything else 60. If a phone still cannot keep up, `ui/quality.ts` lowers the sharpness in two steps and remembers it for two weeks.

## Code map

| File | Role |
| --- | --- |
| `assets/scripts/data.ts` | Enemies, heists, perks, gadgets, prices: all the balancing |
| `assets/scripts/levels.ts` | The 100 campaign levels, one line each |
| `assets/scripts/level.ts` | Floor plans, patrol routes, line of sight, light, pathfinding |
| `assets/scripts/world.ts` | Game rules and guard AI, no Cocos imports, so it can be tested in Node |
| `assets/scripts/render.ts`, `draw.ts`, `art/` | World art, light, characters |
| `assets/scripts/Main.ts`, `ui/` | Screens, touch input, progress |
| `assets/scripts/i18n.ts`, `story.ts` | Hebrew texts and story scenes |
| `assets/scripts/audio.ts`, `audio/` | Synthesised sound and music |
| `docs/DESIGN.md` | Design rules of the game |
| `tests/` | Bots, rule tests and checks |
| `web/`, `tools/` | Browser shell and editor-free build |

`tools/shaders.json` holds the engine's 2D shaders, precompiled. Only when changing engine version: clone
https://github.com/cocos/cocos-cli into `.cache/cli` and run `node tools/build-shaders.mjs`.

For debugging, open the game with `#debug` in the address: `heist` and `tick(frames)` appear in the console.
