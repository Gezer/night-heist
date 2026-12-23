# Night Heist

A 2D stealth roguelike made with Cocos Creator 3.8 (TypeScript). You are a thief: eight heists, eight kinds of law enforcement, one diamond.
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
| `npm test` | Type check, check 1,512 generated levels, let bots play |

## Share it

`dist/` is a plain static website, about 1.5 MB. Put it on any HTTPS host and send the link.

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

## Code map

| File | Role |
| --- | --- |
| `assets/scripts/data.ts` | Enemies, heists, perks, gadgets, prices: all the balancing |
| `assets/scripts/level.ts` | Level generator, line of sight, light, pathfinding |
| `assets/scripts/world.ts` | Game rules and guard AI, no Cocos imports, so it can be tested in Node |
| `assets/scripts/render.ts`, `draw.ts` | Drawing with `cc.Graphics` |
| `assets/scripts/Main.ts` | Screens, touch input, run flow |
| `assets/scripts/audio.ts` | Synthesised sound and music |
| `web/`, `tools/` | Browser shell and editor-free build |

`tools/shaders.json` holds the engine's 2D shaders, precompiled. Only when changing engine version: clone
https://github.com/cocos/cocos-cli into `.cache/cli` and run `node tools/build-shaders.mjs`.

For debugging, open the game with `#debug` in the address: `heist` and `tick(frames)` appear in the console.
