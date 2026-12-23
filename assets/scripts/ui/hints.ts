// Short lessons that appear when they matter, each until the player has understood it once.
import type { Main } from '../Main';
import type { World } from '../world';
import { dist } from '../util';

interface Lesson { id: string; when: (w: World) => boolean; text: (touch: boolean, lefty: boolean) => string; done?: (w: World) => boolean; hold: number }
const near = (w: World, type: string, r = 3) => w.lv.items.some((i) => i.type === type && !i.done && dist(i.x, i.y, w.p.x, w.p.y) < r);
const guard = (w: World, r: number) => w.guards.some((g) => g.state !== 'ko' && g.vis > 0.6 && dist(g.x, g.y, w.p.x, w.p.y) < r);

/** Most urgent first. */
const LESSONS: Lesson[] = [
    { id: 'chase', when: (w) => w.guards.some((g) => g.state === 'chase'), text: () => 'Run! Break line of sight, dash or drop smoke', done: (w) => !w.guards.some((g) => g.state === 'chase'), hold: 7 },
    { id: 'hidden', when: (w) => !!w.p.hidden, text: () => 'Hidden! Wait for them to pass', done: (w) => !w.p.hidden, hold: 6 },
    { id: 'rob', when: (w) => !!w.rob && !!w.rob.def.boss, text: () => 'You are behind the boss: rob him and his special move is gone', done: (w) => w.guards.some((g) => g.robbed), hold: 8 },
    { id: 'key', when: (w) => !!w.rob && !w.rob.def.boss, text: () => 'You are behind him: rob him and take the key', done: (w) => w.hasKey, hold: 8 },
    { id: 'ko', when: (w) => !!w.victim, text: () => 'Behind him: tap K.O.!', done: (w) => w.kos > 0, hold: 5 },
    { id: 'alarm', when: (w) => w.alarm > 0, text: () => 'Alarm! Hide until the timer runs out', hold: 5 },
    { id: 'boss', when: (w) => w.time > 1.5 && w.guards.some((g) => g.def.boss && !g.robbed), text: () => 'Sneak up behind the boss and rob him. It takes away his special move', hold: 7 },
    { id: 'move', when: (w) => w.time < 12, text: (t, l) => (t ? (l ? 'Right thumb: push gently to sneak, fully to run' : 'Left thumb: push gently to sneak, fully to run') : 'WASD to run, hold Shift to sneak'), done: (w) => w.p.walk > 4, hold: 12 },
    { id: 'arrow', when: (w) => w.p.walk > 4, text: () => 'Follow the gold arrow. Stay out of the light cones', done: (w) => w.p.walk > 12, hold: 7 },
    { id: 'drop', when: (w) => w.carrying, text: () => 'Heavy! The big button puts it down and picks it up', hold: 6 },
    { id: 'friend', when: (w) => !!w.follower, text: () => 'Your friend follows you. Guards can see both of you', hold: 6 },
    { id: 'exit', when: (w) => w.bagged, text: () => 'You have it! Now back to the green van', hold: 5 },
    { id: 'perfect', when: (w) => !!w.check && w.working > 0.12, text: () => 'Let go inside the gold zone for a head start', hold: 6 },
    { id: 'hold', when: (w) => !!w.target && w.target.need > 0 && w.working === 0, text: (t) => (t ? 'Hold the big button' : 'Hold Space'), done: (w) => w.working > 0.3, hold: 10 },
    { id: 'lock', when: (w) => !!w.lockedDoor(), text: (t) => (t ? 'Locked. Hold the big button to pick it' : 'Locked. Hold Space to pick it'), hold: 6 },
    { id: 'hide', when: (w) => near(w, 'locker', 1.4) && guard(w, 7), text: () => 'Hide in here until he walks past', done: (w) => !!w.p.hidden, hold: 5 },
    { id: 'light', when: (w) => near(w, 'switch', 1) && w.lv.rooms.some((r) => r.lit), text: () => 'Turn off the light. In the dark they see much less', hold: 5 },
    { id: 'vent', when: (w) => near(w, 'vent', 1.6), text: () => 'Vents are shortcuts that nobody guards', hold: 5 },
    { id: 'dash', when: (w) => w.time > 14 && w.p.speed > 2.5 && w.p.dashCd <= 0, text: () => 'Dash with the blue button. Nobody can grab you meanwhile', done: (w) => w.p.dashCd > 0, hold: 6 },
    { id: 'coin', when: (w) => w.run.sel === 'coin' && w.run.gadgets.coin > 0 && guard(w, 6), text: () => 'Throw a coin and the guard will go and look', done: (w) => w.thrown.length > 0, hold: 6 },
    { id: 'gadgets', when: (w) => { let n = 0; for (const g in w.run.gadgets) if (w.run.gadgets[g as 'coin'] > 0) n++; return n > 1 && w.time > 8; }, text: () => 'Tap a small gadget button to switch to it', hold: 5 },
    { id: 'camera', when: (w) => w.lv.cams.some((c) => dist(c.x, c.y, w.p.x, w.p.y) < 6 && w.lv.los(c.x, c.y, w.p.x, w.p.y)), text: () => 'Cameras turn from side to side. Go when they look away', hold: 5 },
    { id: 'loot', when: (w) => w.loot > 0 && w.time > 10, text: () => 'Just walk over loot to take it', hold: 4 },
    { id: 'goals', when: (w) => !!w.c.level && w.c.level.id > 1 && w.time > 5, text: () => 'The small icons at the top are the star goals', hold: 5 },
];

export class Hints {
    private now: Lesson | null = null; private t = 0; private rest = 0;
    begin() { this.now = null; this.rest = 0; }
    pick(m: Main, w: World, dt: number): string {
        const lv = w.c.level, seen = m.save.hints;
        if (!w.rob && !this.now && (lv ? lv.id > 12 : w.c.stage > 1)) return '';
        if (this.now) {
            const l = this.now;
            this.t += dt;
            // A more urgent lesson may cut in; the interrupted one comes back later.
            if ((l.done && l.done(w)) || this.t > l.hold || (this.t > 2.5 && !l.when(w))) { if ((l.done && l.done(w)) || this.t > 2.5) seen[l.id] = true; this.now = null; this.rest = 1.2; return ''; }
            const cut = LESSONS.filter((q) => !seen[q.id] && q.when(w))[0];
            if (cut && LESSONS.indexOf(cut) < Math.min(6, LESSONS.indexOf(l))) { this.now = cut; this.t = 0; }
            return this.now.text(m.ui.touch, m.save.lefty);
        }
        if (this.rest > 0) { this.rest -= dt; return ''; }
        for (const l of LESSONS) if (!seen[l.id] && l.when(w)) { this.now = l; this.t = 0; return l.text(m.ui.touch, m.save.lefty); }
        return '';
    }
}
