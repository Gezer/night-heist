# Night Heist: design contract

A one-thumb-friendly 2D top-down stealth game for phones (iOS and Android browsers) and desktop.
The feeling to protect: **"I had a plan, it nearly went wrong, I got away with it."**

## Pillars
1. **Readable.** The player always knows why they were seen. Danger is telegraphed (at least 0.5 s) before it hurts.
2. **Every level has one idea.** A level introduces, tests or twists something. No filler.
3. **Fail fast, retry instantly.** Campaign levels last 30 to 100 seconds. Retrying takes one tap.
4. **Many answers.** Stealth, gadgets, takedowns and speed all work; stars reward mastery.
5. **Juicy.** Each action has sound, motion and particles. Nothing pops in without easing.

## Modes
- **Campaign**: 100 fixed levels, 10 chapters of 10. Persistent. Level 10 of each chapter has a boss.
  Star 1 is finishing; stars 2 and 3 are the two goals of the level. No permadeath, hearts refill each level.
  Before a level the player picks tricks (perks) and gadgets from what they have unlocked; gadgets refill every level.
- **Night run**: the original 8-heist roguelike with permadeath, perks and shop. Unchanged structure.
- **Daily**: the same night run for everyone that day, without permanent upgrades.

## Chapters
| # | theme id | new law enforcement | new mechanic | boss |
|---|---|---|---|---|
| 1 | pawn | guard, cop | basics, hiding, lights, takedowns, locks | sarge: charges in a straight line after a 0.7 s wind-up, stunned if he hits a wall |
| 2 | mansion | dog | scent, vents, glass, artifacts, perfect cracking | handler: whistles up a new dog every 20 s (max 3) |
| 3 | museum | detective | cameras, lasers, pickpocket | fox: checks hiding spots, turns lights back on |
| 4 | casino | drone | heavy loot | kane (first meeting) |
| 5 | jail | riot | rescue | commander: throws flashbangs that blind and slow the thief |
| 6 | bank | swat | hacking, drill | overseer: large robot, EMP stuns it, scans a full circle periodically |
| 7 | harbor | sniper | roving searchlights | director: sees through every camera |
| 8 | lab | robot | pressure plates | handler and overseer |
| 9 | evidence | fbi, captain | everything combined | fox and director |
| 10 | reserve | all | everything, hardest | kane: final |

## Objectives
- `safe` crack one safe. `artifacts` take three. `hack` terminals, then the safe.
- `pickpocket`: one guard (`Guard.mark`) carries the vault key. Stand behind him and press the action button (no takedown needed; a takedown also gives the key). Then crack the safe.
- `heavy`: a big statue (`statue` item). Carrying it (`World.carrying`) means 25% slower and running is louder; no dash. The action button drops it / picks it up again.
- `rescue`: open the `cell` item; the friend (`World.follower`) then follows the thief to the van. Guards can see the friend too; if caught, the friend sits down and must be picked up again by touch. The friend hides when the thief hides.
- `drill`: place the drill on the `safe` (short hold), it then runs by itself for `need` seconds (`World.drill`), is noisy in pulses, and can jam (hold briefly to fix). Loot the rest of the building meanwhile.

## Perfect cracking (skill check)
While holding the action button on anything with `need > 0`, `World.check` is a needle going round (0..1) and a gold zone.
**Releasing** inside the zone gives a burst of 30% of the work and a "Perfect!" style bonus, then the next press starts a new check.
Releasing elsewhere costs nothing. Simply holding always works, so it is a bonus, never a gate.

## Style
Small callouts reward flair: perfect crack, near miss (a cone or laser passing within a whisker), slipping out of a chase, stealing under a guard's nose, takedown chain. They add to `World.style`, which adds to the score.

## Difficulty
Sawtooth: each chapter starts easier than the previous one ended; levels 4 and 7 are breathers with a fun twist; 9 is the exam; 10 the boss.
Failure must be cheap and feel fair. Target for a decent player without upgrades: roughly 85% first-try success in chapter 1, falling to 35% in chapter 10.

## Text rules
- English is the source and the key. All text goes through `tr` (Painter.text does it automatically). Values use `tr('... {0}', v)`. Never build sentences by joining pieces.
- Hebrew: modern, natural, short, plural address (לחצו, ברחתם). Never literal translation.
- No em or en dashes in player text.
- Text must fit. Hebrew menus are mirrored right-to-left by `Painter.mirror`; the in-heist HUD is not.

## Performance budget (mid-range phone)
60 fps target. No per-frame allocation storms. At most about 25 active labels in a heist, static scenery drawn once.
The whole site stays under 3 MB, no external downloads: art is drawn in code, audio is synthesised.

## Code map and ownership
`data.ts` numbers and contracts, `level.ts` geometry and generator, `levels.ts` the 100 levels, `world.ts` rules, `render.ts` + `draw.ts` world art,
`Main.ts` + `ui/*` screens, `save.ts`, `audio.ts`, `i18n.ts` + `story.ts` text. Simulation files must not import `cc`.
