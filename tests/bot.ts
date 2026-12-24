// A human-like player for headless tests. It only talks to World through step(input) and only reacts to what the
// screen shows: guards in sight or sensed nearby (Guard.vis), their light cones, beams, searchlights and telegraphs.
//
// How it thinks: a cost field over the tiles leads to the current target round known danger. About ten times a second
// it imagines a few moves (follow the field sneaking or running, stand still, eight directions), plays the known guards forward,
// and takes the move with the best progress for its risk. Waiting for a patrol, backing off and dodging all fall out of that.
import { campaignRun, Contract, ENEMIES, EnemyId, GADGET_UNLOCK, GadgetId, LevelDef, levelContract, Loadout, PERK_UNLOCK, PerkId, Run, StarGoal, UPGRADE_IDS, UpgradeId, gadgetSlots, perkSlots, PERK_IDS, GADGET_IDS } from '../assets/scripts/data';
import { Item, Level, T } from '../assets/scripts/level';
import { angDiff, clamp, dist, mulberry, Rng } from '../assets/scripts/util';
import { FLASH_R, Guard, Input, SCAN_R, World } from '../assets/scripts/world';

export type Preset = 'novice' | 'decent' | 'expert' | 'god';
export interface Skill {
    react: number; // seconds between something showing up and the bot acting on it
    think: number; // seconds between decisions
    ahead: number; // how far it imagines moves
    predict: number; // 0..1, how well it extrapolates walking guards
    margin: number; // extra tiles kept from cones, negative = misjudges them
    timing: number; // spread of timed actions in seconds (lasers, perfect cracking)
    lapse: number; // moments of inattention per second
    bold: number; // risk it takes for the same progress
    patience: number; // seconds of waiting before it gets bolder or uses a gadget
    gadget: number; // chance per second to think of a gadget when it would help
    stalk: number; // how far it goes for a takedown, in tiles
    perfect: number; // share of skill checks it goes for
    detour: number; // extra tiles it walks for loot in view
}
export const SKILLS: Record<Preset, Skill> = {
    novice: { react: 0.6, think: 0.3, ahead: 0.6, predict: 0.1, margin: -0.6, timing: 0.16, lapse: 0.35, bold: 2.2, patience: 2.5, gadget: 0.5, stalk: 2, perfect: 0.25, detour: 5 },
    decent: { react: 0.38, think: 0.16, ahead: 1, predict: 0.5, margin: -0.1, timing: 0.09, lapse: 0.14, bold: 1.8, patience: 4, gadget: 1.6, stalk: 3.5, perfect: 0.6, detour: 3 },
    expert: { react: 0.2, think: 0.1, ahead: 1.2, predict: 1, margin: 0.5, timing: 0.05, lapse: 0, bold: 1.5, patience: 5, gadget: 4, stalk: 5, perfect: 0.9, detour: 1.5 },
    god: { react: 0, think: 0.1, ahead: 0.5, predict: 0, margin: 0, timing: 0, lapse: 0, bold: 1, patience: 99, gadget: 0, stalk: 0, perfect: 1, detour: 0 },
};

const SNEAK = 0.6, V_SNEAK = 2.0, V_RUN = 3.85, INF = 1e9;

/** Shortest-path field towards a tile with extra cost per tile. Locked doors cost picking time, vents are shortcuts. */
class Field {
    d: Float32Array; next: Int32Array; goal = -1;
    private heap: Int32Array; private key: Float32Array; private n = 0;
    constructor(private lv: Level) { const n = lv.w * lv.h; this.d = new Float32Array(n); this.next = new Int32Array(n); this.heap = new Int32Array(n * 9); this.key = new Float32Array(n * 9); }
    private push(i: number, k: number) {
        const h = this.heap, q = this.key;
        let a = this.n++;
        while (a > 0) { const b = (a - 1) >> 1; if (q[b] <= k) break; h[a] = h[b]; q[a] = q[b]; a = b; }
        h[a] = i; q[a] = k;
    }
    private pop(): number {
        const h = this.heap, q = this.key, top = h[0], i = h[--this.n], k = q[this.n];
        let a = 0;
        for (;;) { let b = a * 2 + 1; if (b >= this.n) break; if (b + 1 < this.n && q[b + 1] < q[b]) b++; if (q[b] >= k) break; h[a] = h[b]; q[a] = q[b]; a = b; }
        h[a] = i; q[a] = k;
        return top;
    }
    /** pick < 0: the way guards walk, straight through every door. */
    build(gx: number, gy: number, extra: Float32Array | null, vents = true, pick = 8): this {
        const lv = this.lv, w = lv.w, d = this.d.fill(INF), next = this.next.fill(-1), g = lv.grid, goal = Math.floor(gy) * w + Math.floor(gx);
        this.goal = goal; this.n = 0;
        if (goal < 0 || goal >= d.length) return this;
        d[goal] = 0; next[goal] = goal; this.push(goal, 0);
        const reach = (n: number, c: number, len: number) => {
            const t = g[n];
            if (t !== T.FLOOR && t !== T.DOOR) return;
            let k = len * (1 + (extra ? extra[n] : 0));
            if (t === T.DOOR && pick >= 0) { const o = lv.doors[lv.doorAt[n]]; if (o.locked) { if (o.hard) return; k += pick; } }
            if (d[c] + k < d[n] - 1e-4) { d[n] = d[c] + k; next[n] = c; this.push(n, d[n]); }
        };
        while (this.n) {
            const k = this.key[0], c = this.pop();
            if (k > d[c] + 1e-3) continue;
            const solid = g[c] !== T.FLOOR;
            for (const o of [1, -1, w, -w]) if (c + o >= 0 && c + o < d.length) reach(c + o, c, 1);
            if (!solid) for (const a of [1, -1]) for (const b of [w, -w]) if (g[c + a] === T.FLOOR && g[c + b] === T.FLOOR && g[c + a + b] === T.FLOOR) reach(c + a + b, c, 1.42);
            if (vents && !solid) for (const it of lv.items) if (it.type === 'vent' && it.link >= 0 && lv.idx(Math.floor(it.x), Math.floor(it.y)) === c) { const o = lv.items[it.link]; reach(lv.idx(Math.floor(o.x), Math.floor(o.y)), c, 3); }
        }
        return this;
    }
    at(x: number, y: number) { return this.d[Math.floor(y) * this.lv.w + Math.floor(x)]; }
}

interface Snap { t: number; x: number; y: number; ang: number; state: Guard['state']; meter: number }
/** A guard as the bot believes him to be. */
interface Foe { g: Guard; x: number; y: number; ang: number; vx: number; vy: number; spin: number; age: number; state: Guard['state']; meter: number; run: number }

export interface BotOptions { preset: Preset; seed: number; aims?: StarGoal[] }

export class Bot {
    skill: Skill;
    mode = '';
    private rnd: Rng;
    private aims: StarGoal[];
    private snaps = new Map<Guard, Snap[]>();
    private foes: Foe[] = [];
    private extra: Float32Array; private dread: Float32Array; private heat: Float32Array;
    private way: Field; private flee: Field; private mine: Field; private theirs: Field;
    private next = 0; private replan = 0; private fleeT = 0; private refuge: { x: number; y: number; locker: Item | null } | null = null;
    private inp: Input = { mx: 0, my: 0, action: false, actionDown: false, dash: false, gadget: false };
    private lapseT = 0; private waited = 0; private best = INF; private goalKey = '';
    private hideT = 0; private hush = 0; private quietT = 0; private tapT = 0; private aimT = 0; private aimAng = 0; private aimId: GadgetId | null = null;
    private known = new Set<object>(); private skip = new Map<object, number>();
    private needle = -1; private needleV = 0; private release = 0; private goPerfect = true; private wasCheck = false;
    private goalX = 0; private goalY = 0; private goalItem: object | null = null;
    private stalkT = 0; private stalkFoe: Guard | null = null; private stalkCd = 0;
    private stuckT = 0; private lx = 0; private ly = 0; private wander = 0; private wanderA = 0;
    private laserBias: number; private ventT = 0; private fleeing = 0; private ventOff = 0;

    constructor(private w: World, private o: BotOptions) {
        this.skill = SKILLS[o.preset];
        this.rnd = mulberry(o.seed ^ 0x2f6e2b1);
        this.aims = o.aims || [];
        const n = w.lv.w * w.lv.h;
        this.extra = new Float32Array(n); this.heat = new Float32Array(n); this.dread = new Float32Array(n);
        this.way = new Field(w.lv); this.flee = new Field(w.lv); this.mine = new Field(w.lv); this.theirs = new Field(w.lv);
        this.laserBias = (this.rnd() - 0.5) * this.skill.timing * 2;
    }

    private aim(g: StarGoal) { return this.aims.indexOf(g) >= 0; }
    private gauss() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }

    // ------------------------------------------------------------ what the bot knows
    private perceive() {
        const w = this.w, now = w.time, p = w.p;
        for (const g of w.guards) {
            let s = this.snaps.get(g);
            if (!s) this.snaps.set(g, (s = []));
            if (g.vis > 0.22 && w.blind <= 0.4) s.push({ t: now, x: g.x, y: g.y, ang: g.ang, state: g.state, meter: g.meter });
            if (s.length > 60) s.splice(0, s.length - 32);
        }
        this.foes = [];
        for (const g of w.guards) {
            const s = this.snaps.get(g)!;
            let i = s.length - 1;
            while (i >= 0 && s[i].t > now - this.skill.react) i--;
            if (i < 0) continue;
            const a = s[i], age = now - a.t;
            if (age > 7 || a.state === 'ko' || (a.state === 'stunned' && g.t > 2.6)) continue;
            let j = i;
            while (j > 0 && a.t - s[j].t < 0.25) j--;
            const b = s[j], dt = a.t - b.t, ok = dt > 0.05 && dt < 0.6;
            this.foes.push({ g, x: a.x, y: a.y, ang: a.ang, vx: ok ? (a.x - b.x) / dt : 0, vy: ok ? (a.y - b.y) / dt : 0, spin: ok ? clamp(angDiff(b.ang, a.ang) / dt, -2.5, 2.5) : 0, age, state: a.state, meter: a.meter, run: g.def.run });
            this.heat[w.lv.idx(Math.floor(a.x), Math.floor(a.y))] = Math.min(1.5, this.heat[w.lv.idx(Math.floor(a.x), Math.floor(a.y))] + 0.03);
        }
        for (const list of [w.lv.loot, w.lv.items, w.lv.pickups] as { x: number; y: number }[][]) for (const q of list) if (!this.known.has(q) && dist(q.x, q.y, p.x, p.y) < 9 && w.lv.roomOf(q.x, q.y) === w.lv.roomOf(p.x, p.y)) this.known.add(q);
    }

    private wallAhead(f: Foe, max: number): number {
        const v = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
        if (v < 0.2) return 0;
        for (let d = 0.3; d < max; d += 0.3) { const x = Math.floor(f.x + (f.vx / v) * d), y = Math.floor(f.y + (f.vy / v) * d); if (this.w.lv.solidGuard(x, y, !!f.g.def.fly)) return d - 0.3; }
        return max;
    }

    /** Strength with which a guard at (gx, gy, ang) would notice the thief, following the rules the light cones show. */
    private notice(f: Foe, gx: number, gy: number, ang: number, x: number, y: number, sneaking: boolean, wide: number): number {
        const w = this.w, def = f.g.def, d = dist(gx, gy, x, y), m = this.skill.margin;
        if (w.cloak > 0.6 || w.p.ghost > 0.4) return 0;
        if (d > def.range * 1.3 + 1) return 0;
        const lit = w.lv.lightAt(x, y) > 0.34;
        const range = def.range * (lit ? 1 : def.darkMul) * (f.state === 'chase' || f.state === 'search' ? 1.2 : 1) * (w.alarm > 0 ? 1.08 : 1) + m;
        const off = Math.abs(angDiff(ang, Math.atan2(y - gy, x - gx)));
        const cone = d < range && off < (def.half + wide + m * 0.25) * (f.state === 'chase' ? 1.5 : 1), near = d < def.sense * (sneaking ? 0.55 : 1) + Math.max(0, m) * 0.6;
        if ((!cone && !near) || !this.sight(gx, gy, x, y)) return 0;
        for (const s of w.smokes) if (dist((gx + x) / 2, (gy + y) / 2, s.x, s.y) < s.r) return 0;
        const c = 1 - clamp(d / range, 0, 1);
        return (0.75 + c * c * 3.2 + c * 1.1) * (sneaking ? 0.8 : 1.2) * (lit ? 1.1 : 0.8) * (def.still ? 3 : 1);
    }

    /** Line of sight that expects a closed door to open when either side is about to reach it. */
    private sight(ax: number, ay: number, bx: number, by: number): boolean {
        const lv = this.w.lv;
        if (lv.los(ax, ay, bx, by)) return true;
        const d = dist(ax, ay, bx, by), n = Math.ceil(d * 4);
        let last = -1;
        for (let k = 1; k < n; k++) {
            const x = Math.floor(ax + ((bx - ax) * k) / n), y = Math.floor(ay + ((by - ay) * k) / n), i = y * lv.w + x;
            if (i === last) continue;
            last = i;
            const t = lv.tile(x, y);
            if (t === T.WALL || t === T.TALL) return false;
            if (t === T.DOOR && lv.doors[lv.doorAt[i]].open < 0.5 && dist(ax, ay, x + 0.5, y + 0.5) > 1.6 && dist(bx, by, x + 0.5, y + 0.5) > 1.1) return false;
        }
        return true;
    }

    // ------------------------------------------------------------ danger map
    private mapDanger() {
        const w = this.w, lv = w.lv, e = this.extra.fill(0);
        if (this.o.preset === 'god') return;
        for (let i = 0; i < e.length; i++) {
            if (lv.grid[i] !== T.FLOOR) continue;
            const x = (i % lv.w) + 0.5, y = Math.floor(i / lv.w) + 0.5;
            e[i] = (lv.lightAt(x, y) > 0.34 ? 0.35 : 0) + this.heat[i] + (lv.glass[i] ? 1.6 : 0);
            this.heat[i] *= 0.99;
        }
        for (const q of lv.plates) e[lv.idx(Math.floor(q.x), Math.floor(q.y))] += 2.5;
        const near = (cx: number, cy: number, r: number, f: (x: number, y: number) => number) => {
            for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(lv.h - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(lv.w - 1, cx + r); x++) if (lv.grid[y * lv.w + x] === T.FLOOR) e[y * lv.w + x] += f(x + 0.5, y + 0.5);
        };
        for (const f of this.foes) {
            const fade = 1 - f.age / 7, k = f.state === 'patrol' ? 5 : 9, lead = this.skill.predict, ax = f.x + f.vx * lead, ay = f.y + f.vy * lead;
            near(ax, ay, f.g.def.range + 1, (x, y) => (this.notice(f, ax, ay, f.ang, x, y, true, 0.15) > 0 ? k * fade : 0) + (dist(x, y, f.x, f.y) < 2.2 ? 3 * fade : 0));
        }
        if (w.offline <= 2) {
            for (const c of lv.cams) if (c.off <= 0 && dist(c.x, c.y, w.p.x, w.p.y) < 12) near(c.x, c.y, c.range, (x, y) => (dist(c.x, c.y, x, y) < c.range && Math.abs(angDiff(c.base, Math.atan2(y - c.y, x - c.x))) < c.sweep + c.half && lv.los(c.x, c.y, x, y) ? 2.2 : 0));
            for (const l of lv.lasers) near((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, Math.max(l.x1 - l.x0, l.y1 - l.y0) / 2 + 0.6, (x, y) => ((l.y0 === l.y1 ? Math.abs(y - l.y0) : Math.abs(x - l.x0)) < 0.6 ? 2.5 : 0));
        }
        for (const s of lv.spots) for (let i = 0; i < s.pts.length; i += 2) near(s.pts[i], s.pts[i + 1], s.r, (x, y) => (dist(x, y, s.pts[i], s.pts[i + 1]) < s.r ? 1 : 0));
    }

    private spotAt(s: Level['spots'][0], t: number): [number, number] {
        let x = s.x, y = s.y, i = s.i, left = t * s.speed;
        for (let k = 0; k < 12 && left > 0 && s.pts.length > 3; k++) {
            const n = s.pts.length / 2, j = (((i % n) + n) % n) * 2, d = dist(x, y, s.pts[j], s.pts[j + 1]);
            if (d > left) { x += ((s.pts[j] - x) / d) * left; y += ((s.pts[j + 1] - y) / d) * left; break; }
            left -= d; x = s.pts[j]; y = s.pts[j + 1]; i++;
        }
        return [x, y];
    }

    // ------------------------------------------------------------ imagining a move
    /** Risk of being at pts[k] at time (k + 1) * h. */
    private risk(pts: number[], h: number, run: boolean, chased: boolean): number {
        const w = this.w, lv = w.lv, n = pts.length / 2, p = w.p, sk = this.skill, god = this.o.preset === 'god';
        if (god) return 0;
        let sum = 0;
        const far = (f: Foe) => dist(f.x, f.y, p.x, p.y);
        const grade = (m: number) => (m < 0.08 ? 0 : m < 0.33 ? m * 4 : m < 0.95 ? 3 + m * 12 : 45);
        for (const f of this.foes) {
            const off = far(f);
            if (off > f.g.def.range * 1.3 + 7 || f.state === 'stunned') continue;
            let m = f.meter, gx = f.x, gy = f.y;
            const chase = f.state === 'chase', hot = f.state === 'investigate' || f.state === 'suspicious', v = Math.sqrt(f.vx * f.vx + f.vy * f.vy), clear = this.wallAhead(f, 4);
            let gain = 0, caught = false;
            // Alerted guards walk to where they saw or heard something.
            const lured = hot && sk.predict > 0.5 && dist(f.x, f.y, f.g.lastX, f.g.lastY) < 9 && lv.los(f.x, f.y, f.g.lastX, f.g.lastY), ex = pts[n * 2 - 2], ey = pts[n * 2 - 1];
            if ((hot || f.state === 'search') && off < 9) { const q = dist(ex, ey, f.g.lastX, f.g.lastY); if (q < 5 && lv.los(ex, ey, f.g.lastX, f.g.lastY)) sum += (1 - q / 5) * 3; }
            for (let k = 0; k < n; k++) {
                const x = pts[k * 2], y = pts[k * 2 + 1], t = f.age * sk.predict + (k + 1) * h;
                if (chase) {
                    const d = dist(gx, gy, x, y), st = Math.min(d, f.run * h * (lv.los(gx, gy, x, y) ? 1 : 0.6));
                    if (d > 0.01) { gx += ((x - gx) / d) * st; gy += ((y - gy) / d) * st; }
                    if (dist(gx, gy, x, y) < 0.85 && p.inv <= (k + 1) * h) caught = true;
                    if (lv.los(gx, gy, x, y)) gain += h * 1.2;
                    continue;
                }
                const go = Math.min(v * t * sk.predict, clear);
                gx = f.x + (v > 0.2 ? (f.vx / v) * go : 0); gy = f.y + (v > 0.2 ? (f.vy / v) * go : 0);
                let ang = f.ang + (v > 0.3 && !f.g.def.still ? 0 : f.spin * Math.min(t, 0.8) * sk.predict), wide = Math.min(0.5, t * 0.22 * sk.predict);
                if (lured) { const d = dist(f.x, f.y, f.g.lastX, f.g.lastY), q = Math.min(d, f.g.def.walk * 1.35 * t) / (d || 1); gx = f.x + (f.g.lastX - f.x) * q; gy = f.y + (f.g.lastY - f.y) * q; ang = Math.atan2(f.g.lastY - f.y, f.g.lastX - f.x); wide = q > 0.9 ? 0.9 : 0.15; }
                const s = this.notice(f, gx, gy, ang, x, y, !run, wide);
                m += s * h * (f.state === 'patrol' ? 0.95 : 1.35);
                gain += s * h;
                if (dist(gx, gy, x, y) < 1.1 && !(f.g === this.stalkFoe)) gain += h * 1.5;
            }
            if (chase) { sum += gain + (caught ? 40 : 0); continue; }
            if (gain > 0.01) sum += grade(Math.min(1, m)) - grade(f.meter) * 0.5 + (hot ? 2 : 0) + gain;
            // Footsteps
            if (run && !chased) for (let k = 0; k < n; k++) { const d = dist(f.x, f.y, pts[k * 2], pts[k * 2 + 1]); if (d < 3.9 + Math.max(0, sk.margin)) { sum += 8; break; } }
        }
        if (w.offline <= 0) for (const c of lv.cams) {
            if (c.off > 0 || dist(c.x, c.y, p.x, p.y) > c.range + 5) continue;
            let m = c.meter;
            for (let k = 0; k < n; k++) {
                const x = pts[k * 2], y = pts[k * 2 + 1], a = c.base + Math.sin(c.t + c.speed * (k + 1) * h * sk.predict) * c.sweep;
                if (dist(c.x, c.y, x, y) < c.range + sk.margin * 0.5 && Math.abs(angDiff(a, Math.atan2(y - c.y, x - c.x))) < c.half + 0.1 && lv.los(c.x, c.y, x, y)) m += h * 0.85;
            }
            if (m > c.meter) sum += grade(Math.min(1, m)) * (w.alarm > 5 ? 0.2 : 0.9);
        }
        for (const s of lv.spots) {
            if (s.off > 0) continue;
            let m = s.meter;
            for (let k = 0; k < n; k++) { const q = this.spotAt(s, (k + 1) * h); if (dist(q[0], q[1], pts[k * 2], pts[k * 2 + 1]) < s.r + 0.25 + sk.margin * 0.5) m += h; }
            if (m > s.meter) sum += grade(Math.min(1, m)) * (w.alarm > 5 ? 0.2 : 0.9);
        }
        // Beams are rhythmic, so the bot knows when they blink, give or take its timing.
        for (const l of lv.lasers) {
            const hz = l.y0 === l.y1, line = hz ? l.y0 : l.x0, lo = hz ? l.x0 : l.y0, hi = hz ? l.x1 : l.y1;
            let ox = p.x, oy = p.y;
            for (let k = 0; k < n; k++) {
                const x = pts[k * 2], y = pts[k * 2 + 1], a = (hz ? oy : ox) - line, b = (hz ? y : x) - line, u = hz ? x : y;
                if (u > lo && u < hi && (a * b < 0 || Math.abs(b) < 0.3) && w.offline < (k + 1) * h) {
                    const on = (t: number) => ((l.t + Math.max(0, t) + l.period) % l.period) < l.period * l.on, t = (k + 1) * h + this.laserBias, slack = 0.08 + sk.timing;
                    if (on(t) || on(t - h - slack) || on(t + slack)) { sum += w.alarm > 16 ? 0 : w.alarm > 0 ? 6 : 24; break; }
                }
                ox = x; oy = y;
            }
        }
        for (const s of w.shots) for (let k = 0; k < n; k++) { const t = (k + 1) * h; if (t < s.t && dist(s.x + s.dx * t, s.y + s.dy * t, pts[k * 2], pts[k * 2 + 1]) < 0.75) { sum += 20; break; } }
        for (const f of w.flashes) if (dist(f.ex, f.ey, pts[n * 2 - 2], pts[n * 2 - 1]) < FLASH_R && lv.los(f.ex, f.ey, pts[n * 2 - 2], pts[n * 2 - 1])) sum += 6;
        for (const f of this.foes) {
            const g = f.g, ex = pts[n * 2 - 2] - f.x, ey = pts[n * 2 - 1] - f.y;
            if (g.act === 'charge' || g.dashT > 0) {
                // A charge goes in a straight line: get off it.
                const a = g.dashT > 0 ? f.ang : Math.atan2(g.skillY - f.y, g.skillX - f.x), along = ex * Math.cos(a) + ey * Math.sin(a), side = Math.abs(ex * Math.sin(a) - ey * Math.cos(a));
                if (along > -0.5 && along < 11 && side < 1.3) sum += 22 * (1.3 - side);
            }
            // The Overseer's ring: be behind something or out of its reach when it fires.
            if (g.id === 'overseer' && g.act === 'scan' && Math.sqrt(ex * ex + ey * ey) < SCAN_R + 0.3 && lv.los(f.x, f.y, f.x + ex, f.y + ey)) sum += 14 * (1.2 - Math.sqrt(ex * ex + ey * ey) / SCAN_R * 0.5);
            // A rifle about to go off freezes, so any step to the side helps.
            if (g.charge > 0 && far(f) > 1.4) { const side = Math.abs(ex * Math.sin(f.ang) - ey * Math.cos(f.ang)); if (side < 0.7 && ex * Math.cos(f.ang) + ey * Math.sin(f.ang) > 0 && lv.los(f.x, f.y, f.x + ex, f.y + ey)) sum += 9 * (1 - side); }
        }
        return sum;
    }

    /** Walks along a field for the look-ahead time and returns the visited points. */
    private walk(f: Field, speed: number, h: number, n: number): number[] {
        const lv = this.w.lv, out: number[] = [];
        let x = this.w.p.x, y = this.w.p.y, i = lv.idx(Math.floor(x), Math.floor(y));
        for (let k = 0; k < n; k++) {
            let left = speed * h;
            for (let c = 0; c < 6 && left > 0; c++) {
                const q = f.next[i];
                if (q < 0) break;
                if (q === i || lv.grid[q] === T.TALL || lv.grid[q] === T.LOW) break;
                const d0 = lv.grid[q] === T.DOOR ? lv.doors[lv.doorAt[q]] : null;
                if (d0 && d0.locked) break;
                const tx = (q % lv.w) + 0.5, ty = Math.floor(q / lv.w) + 0.5, d = dist(x, y, tx, ty);
                if (d > 1.8) break; // a vent
                if (d <= left) { left -= d; x = tx; y = ty; i = q; } else { x += ((tx - x) / d) * left; y += ((ty - y) / d) * left; left = 0; }
            }
            out.push(x, y);
        }
        return out;
    }
    private straight(a: number, speed: number, h: number, n: number): number[] {
        const lv = this.w.lv, out: number[] = [], q = { x: this.w.p.x, y: this.w.p.y }, solid = (x: number, y: number) => lv.solidPlayer(x, y);
        for (let k = 0; k < n; k++) { for (let j = 0; j < 2; j++) { q.x += Math.cos(a) * speed * h * 0.5; q.y += Math.sin(a) * speed * h * 0.5; lv.collide(q, 0.3, solid); } out.push(q.x, q.y); }
        return out;
    }

    /** Direction to steer to follow a field: the furthest tile ahead that can be walked to in a straight line. */
    private steer(f: Field): { x: number; y: number; vent: boolean; door: boolean } {
        const lv = this.w.lv, p = this.w.p;
        let i = lv.idx(Math.floor(p.x), Math.floor(p.y));
        if (f.next[i] < 0) return { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, vent: false, door: false };
        const first = f.next[i], fx = (first % lv.w) + 0.5, fy = Math.floor(first / lv.w) + 0.5;
        if (Math.abs(fx - 0.5 - Math.floor(p.x)) > 1 || Math.abs(fy - 0.5 - Math.floor(p.y)) > 1) return { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, vent: true, door: false };
        const locked = lv.grid[first] === T.DOOR && lv.doors[lv.doorAt[first]].locked;
        let out = { x: fx, y: fy, vent: false, door: locked };
        for (let k = 0; k < 5 && !locked; k++) {
            const q = f.next[i];
            if (q < 0 || q === i) break;
            const x = (q % lv.w) + 0.5, y = Math.floor(q / lv.w) + 0.5;
            if (k > 0 && (dist(x, y, (i % lv.w) + 0.5, Math.floor(i / lv.w) + 0.5) > 1.5 || (lv.grid[q] !== T.FLOOR && lv.grid[q] !== T.DOOR) || (lv.grid[q] === T.DOOR && lv.doors[lv.doorAt[q]].locked) || !lv.clearWalk(p.x, p.y, x, y, false))) break;
            out = { x, y, vent: false, door: false };
            i = q;
        }
        return out;
    }

    // ------------------------------------------------------------ choosing a target
    private pickGoal() {
        const w = this.w, p = w.p, lv = w.lv, g = w.goal(), god = this.o.preset === 'god';
        let x = g.x, y = g.y, item: object | null = null;
        const ok = (q: object) => (this.skip.get(q) || 0) < w.time;
        if (w.follower && w.follower.down) { x = w.follower.x; y = w.follower.y; item = w.follower; }
        const drilling = !!w.drill && !w.drill.jam && w.drill.t < w.drill.need && !w.bagged;
        const quickOut = w.bagged && w.alarm > 0;
        if (item === null && (this.aim('loot') || drilling)) {
            this.mine.build(p.x, p.y, this.extra);
            let bd = INF;
            for (const l of lv.loot) { if (l.taken || !ok(l)) continue; const d = this.mine.at(l.x, l.y) - (l === this.goalItem ? 2 : 0); if (d < bd) { bd = d; x = l.x; y = l.y; item = l; } }
            if (!item && drilling) {
                // Nothing left to steal: lie low close by.
                for (const it of lv.items) if (it.type === 'locker') { const d = this.mine.at(it.x + Math.cos(it.face), it.y + Math.sin(it.face)); if (d < Math.min(bd, 14)) { bd = d; x = it.x; y = it.y; item = it; } }
                if (!item) { x = p.x; y = p.y; item = w.drill; }
            }
        } else if (item === null && !god && !quickOut && !this.aim('fast')) {
            // Things in view that are nearly on the way.
            this.way.build(x, y, this.extra);
            const base = this.way.at(p.x, p.y);
            let bd = INF;
            const want = (q: { x: number; y: number }, max: number) => { if (!this.known.has(q) || !ok(q)) return; const a = dist(p.x, p.y, q.x, q.y) * 1.15, d = a + this.way.at(q.x, q.y) - base - (q === this.goalItem ? 1.5 : 0); if (d < max && a < bd) { bd = a; x = q.x; y = q.y; item = q; } };
            for (const l of lv.loot) if (!l.taken) want(l, this.skill.detour);
            for (const k of lv.pickups) if (!k.taken && !(k.type === 'heart' && p.hp >= w.run.maxHp)) want(k, k.type === 'card' ? (lv.doors.some((d) => d.locked && !d.hard) ? 10 : 0) : 7);
            if (w.offline <= 0 && lv.cams.length + lv.lasers.length > 2) for (const it of lv.items) if (it.type === 'panel' && !it.done) { const s = { x: it.x + Math.cos(it.face), y: it.y + Math.sin(it.face) }; const d = dist(p.x, p.y, s.x, s.y) + this.way.at(s.x, s.y) - base; if (this.known.has(it) && ok(it) && d < 6) { x = it.x; y = it.y; item = it; } }
        }
        this.goalX = x; this.goalY = y; this.goalItem = item;
        const key = Math.floor(x) + ',' + Math.floor(y);
        if (key !== this.goalKey) { this.goalKey = key; this.best = INF; }
    }

    private stalkable(f: Foe): boolean {
        const w = this.w, g = f.g, p = w.p;
        if (this.o.preset === 'god' || f.age > 1.2 || f.state === 'chase') return false;
        if (!(g.def.boss && !g.robbed) && (this.aim('clean') || g.def.noKo || (g.def.armored && !w.has('chokehold')))) return false;
        const d = dist(f.x, f.y, p.x, p.y);
        if (d > this.skill.stalk || !w.lv.los(p.x, p.y, f.x, f.y) || Math.abs(angDiff(f.ang, Math.atan2(p.y - f.y, p.x - f.x))) < 1.7) return false;
        return !this.foes.some((o) => o !== f && o.age < 3 && dist(o.x, o.y, f.x, f.y) < 6 && w.lv.los(o.x, o.y, f.x, f.y));
    }

    // ------------------------------------------------------------ running away
    private pickRefuge(chasers: Foe[]) {
        const w = this.w, lv = w.lv, p = w.p, e = this.dread;
        // Running costs time, not nerves: only a hint of the danger map stays.
        for (let i = 0; i < e.length; i++) e[i] = Math.min(1.2, this.extra[i] * 0.15);
        for (const c of chasers) if (c.state !== 'stunned') for (let y = Math.floor(c.y) - 2; y <= c.y + 2; y++) for (let x = Math.floor(c.x) - 2; x <= c.x + 2; x++) if (x > 0 && y > 0 && x < lv.w && y < lv.h) e[lv.idx(x, y)] += 8;
        this.mine.build(p.x, p.y, e, true, 40);
        const near = chasers.reduce((a, b) => (dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b));
        this.theirs.build(near.x, near.y, null, false, -1);
        const old = this.refuge;
        let best = -INF, out: Bot['refuge'] = null;
        const v = V_RUN * w.speedFactor(), sniffs = chasers.some((c) => c.g.def.checksHiding || c.g.id === 'dog');
        const score = (x: number, y: number) => {
            const d = this.mine.at(x, y);
            if (d > 60) return -INF;
            const lead = this.theirs.at(x, y) / near.run - d / v + (near.state === 'stunned' ? 1.5 : 0);
            let s = Math.min(lead, 4) * 1.2 - (lead < 0.25 && d > 1 ? 6 : 0) - d * 0.12 - Math.min(40, this.way.at(x, y)) * 0.04;
            for (const f of this.foes) { const q = dist(f.x, f.y, x, y); if (q < 10 && lv.los(f.x, f.y, x, y)) s -= f.state === 'chase' ? 3.5 : 2; if (q < 4) s -= 2; if (f.vx || f.vy) { const ax = f.x + f.vx * 1.5, ay = f.y + f.vy * 1.5; if (q < 8 && !lv.solidGuard(Math.floor(ax), Math.floor(ay), false) && lv.los(ax, ay, x, y)) s -= 1.5; } }
            // They will come to where they last saw the thief.
            for (const f of this.foes) if (f.state !== 'patrol' && f.state !== 'stunned') { const q = dist(f.g.lastX, f.g.lastY, x, y); if (q < 7) s -= (q < 3 ? 1.5 : 0) + (lv.los(f.g.lastX, f.g.lastY, x, y) ? 1.5 : 0); }
            return s;
        };
        for (let i = 0; i < e.length; i++) if (lv.grid[i] === T.FLOOR && this.mine.d[i] < 30) { const x = (i % lv.w) + 0.5, y = Math.floor(i / lv.w) + 0.5, s = score(x, y) + (old && dist(old.x, old.y, x, y) < 0.6 ? 1.5 : 0); if (s > best) { best = s; out = { x, y, locker: null }; } }
        if (!sniffs) for (const it of lv.items) if (it.type === 'locker') { const x = it.x + Math.cos(it.face), y = it.y + Math.sin(it.face), s = score(x, y) + 2.5 + (old && old.locker === it ? 3 : 0); if (s > best) { best = s; out = { x, y, locker: it }; } }
        if (w.bagged && this.mine.at(lv.exitX, lv.exitY) < 60 && !(w.follower && (w.follower.down || dist(w.follower.x, w.follower.y, p.x, p.y) > 4))) { const s = Math.min(2, score(lv.exitX, lv.exitY) + 6); if (s + (this.mine.at(lv.exitX, lv.exitY) < 14 ? 8 : 3) > best) out = { x: lv.exitX, y: lv.exitY, locker: null }; }
        this.refuge = out;
        if (out) this.flee.build(out.x, out.y, e, true, 40);
    }

    // ------------------------------------------------------------ gadgets
    private use(id: GadgetId): boolean { if (this.aim('nogadget') || this.w.run.gadgets[id] <= 0) return false; this.w.run.sel = id; this.inp.gadget = true; return true; }
    /** Thrown gadgets fly where the thief looks, so the bot turns first. */
    private throwAt(id: GadgetId, ang: number) { if (this.aim('nogadget') || this.w.run.gadgets[id] <= 0) return false; this.aimId = id; this.aimAng = ang; this.aimT = 0.2; return true; }

    private panicGadget(chasers: Foe[], dt: number) {
        const w = this.w, p = w.p, c = chasers.reduce((a, b) => (dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b)), d = dist(c.x, c.y, p.x, p.y);
        if (this.rnd() > this.skill.gadget * dt * 3 || p.ghost > 0 || w.cloak > 0 || w.smokes.length) return;
        if (c.g.def.mech && d < 7 && this.use('emp')) return;
        if (c.g.id === 'dog' && d < 5 && this.throwAt('steak', Math.atan2(c.y - p.y, c.x - p.x))) return;
        if (!this.aim('clean') && !c.g.def.noKo && !c.g.def.shield && d < 6 && w.lv.los(p.x, p.y, c.x, c.y) && this.use('dart')) return;
        if (d < 3.5 && this.use('smoke')) return;
        if (d < 5 && this.use('decoy')) return;
        if (d < 5) this.use('cloak');
    }

    private waitGadget(dt: number) {
        const w = this.w, p = w.p, lv = w.lv;
        if (this.aimId || this.waited < this.skill.patience || this.rnd() > this.skill.gadget * dt) return;
        const f = this.foes.filter((q) => q.age < 2 && dist(q.x, q.y, p.x, p.y) < 9).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
        if (!f) { if (w.offline <= 0 && lv.cams.concat().some((c) => c.off <= 0 && dist(c.x, c.y, p.x, p.y) < 7)) this.use('emp'); return; }
        if (f.g.def.mech && dist(f.x, f.y, p.x, p.y) < 7.5 && this.use('emp')) return;
        if (f.g.id === 'dog' && dist(f.x, f.y, p.x, p.y) < 7 && this.throwAt('steak', Math.atan2(f.y - p.y, f.x - p.x))) return;
        if (!this.aim('clean') && !f.g.def.noKo && dist(f.x, f.y, p.x, p.y) < 7 && lv.los(p.x, p.y, f.x, f.y) && this.use('dart')) return;
        if (w.run.gadgets.coin > 0 && f.g.id !== 'drone') {
            // Throw where he hears it but where the way is not.
            const s = this.walk(this.way, V_SNEAK, 0.5, 5);
            let bs = 0, ba = 0;
            for (let k = 0; k < 16; k++) {
                const a = (k / 16) * Math.PI * 2, d = Math.max(0.3, lv.ray(p.x, p.y, Math.cos(a), Math.sin(a), 6) - 0.4), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
                if (dist(x, y, f.x, f.y) > 6 || d < 2.5) continue;
                let v = 9;
                for (let i = 0; i < s.length; i += 2) v = Math.min(v, dist(x, y, s[i], s[i + 1]));
                if (v > bs) { bs = v; ba = a; }
            }
            if (bs > 2.5) { this.throwAt('coin', ba); this.waited *= 0.5; }
        }
    }

    // ------------------------------------------------------------ one frame
    input(dt: number): Input {
        const w = this.w, p = w.p, inp = this.inp, sk = this.skill, god = this.o.preset === 'god';
        inp.actionDown = inp.dash = inp.gadget = false;
        this.perceive();
        this.tapT -= dt; this.stalkCd -= dt; this.replan -= dt; this.fleeT -= dt; this.next -= dt; this.hush -= dt;
        // Skill check: let go of the button inside the zone.
        if (this.release > 0) { this.release -= dt; inp.action = false; if (this.release > 0) return inp; this.next = 0; }
        if (w.check && w.working > 0) {
            const c = w.check;
            if (!this.wasCheck) { this.goPerfect = this.rnd() < sk.perfect; this.needle = -1; }
            this.wasCheck = true;
            if (this.needle >= 0) { let v = c.needle - this.needle; if (v < -0.5) v += 1; if (Math.abs(v) < 0.3) this.needleV = v / dt; }
            this.needle = c.needle;
            const aim = c.at + c.width * 0.5 + this.gauss() * sk.timing * 0.5 * Math.abs(this.needleV), gap = (((aim - c.needle) % 1) + 1) % 1;
            if (this.goPerfect && this.needleV > 0 && gap < this.needleV * dt * 0.75 && inp.action) { inp.action = false; this.release = 0.08; this.wasCheck = false; return inp; }
        } else this.wasCheck = false;
        if (this.lapseT > 0) { this.lapseT -= dt; return inp; }
        if (this.rnd() < sk.lapse * dt) { this.lapseT = 0.4 + this.rnd() * 0.7; return inp; }
        if (this.aimT > 0) {
            this.aimT -= dt; inp.action = false; inp.mx = Math.cos(this.aimAng) * 0.15; inp.my = Math.sin(this.aimAng) * 0.15;
            if (this.aimT <= 0 && this.aimId) { this.use(this.aimId); this.aimId = null; }
            return inp;
        }
        const chasers = god ? [] : this.foes.filter((f) => f.state === 'chase' && f.age < 2.5);
        if (p.hidden) { inp.mx = inp.my = 0; inp.action = false; this.hide(dt, chasers); return inp; }
        this.hideT = 0;
        // Reflexes: dash out of a grab, a shot or a charge.
        if (chasers.length || w.shots.length) {
            this.panicGadget(chasers.length ? chasers : this.foes, chasers.length ? dt : 0);
            if (p.dashCd <= 0 && !(w.carrying && !w.has('muscle')) && this.rnd() < dt * 9 / (1 + sk.react * 6)) {
                const grab = chasers.some((f) => dist(f.x, f.y, p.x, p.y) < 2 && f.age < 0.6), shot = w.shots.some((s) => dist(s.x, s.y, p.x, p.y) < 2.4 && (p.x - s.x) * s.dx + (p.y - s.y) * s.dy > 0);
                if (grab || shot) { inp.dash = true; this.next = 0; inp.action = false; }
            }
        }
        if (this.next > 0 && !inp.dash) return inp;
        this.next = sk.think * (0.8 + this.rnd() * 0.4);
        this.decide(this.next, chasers);
        return inp;
    }

    private hide(dt: number, chasers: Foe[]) {
        const w = this.w, p = w.p;
        this.hideT += dt;
        const near = this.foes.filter((f) => {
            const d = dist(f.x, f.y, p.x, p.y), off = Math.abs(angDiff(f.ang, Math.atan2(p.y - f.y, p.x - f.x)));
            // Someone who has turned his back and walks away no longer counts.
            return f.age < 1.5 && d < 6 && !(f.state === 'patrol' && off > 1.7 && d > 1.6 && (f.vx * (f.x - p.x) + f.vy * (f.y - p.y) > 0.3 || this.hideT > 12));
        }), sniff = near.some((f) => f.g.def.checksHiding && f.state === 'search' && dist(f.x, f.y, p.x, p.y) < 3.4);
        this.quietT = near.length || chasers.length ? 0 : this.quietT + dt;
        const jam = w.drill && w.drill.jam;
        const drilling = !!w.drill && !w.drill.jam && w.drill.t < w.drill.need && !w.bagged;
        if (sniff || ((this.quietT > 0.4 || (this.hideT > 25 && !near.some((f) => dist(f.x, f.y, p.x, p.y) < 3))) && this.hideT > 0.8 && (!drilling || this.hideT > 60)) || (jam && !near.length)) { this.inp.actionDown = true; this.hush = 3; this.hideT = 0; this.refuge = null; this.next = 0.15; }
    }

    private decide(span: number, chasers: Foe[]) {
        const w = this.w, p = w.p, lv = w.lv, inp = this.inp, sk = this.skill, god = this.o.preset === 'god', chased = chasers.length > 0;
        inp.action = false;
        if (this.replan <= 0) { this.replan = god ? 0.4 : 0.35; this.mapDanger(); this.pickGoal(); this.way.build(this.goalX, this.goalY, this.extra, w.time > this.ventOff); if (chased) this.fleeT = 0; }
        this.mode = chased ? 'flee' : 'go';
        this.fleeing = chased ? this.fleeing + span : 0;
        if (chased) {
            if (this.fleeT <= 0 || !this.refuge) { this.fleeT = 0.5; this.pickRefuge(chasers); }
            const t = w.target, c = chasers.reduce((a, b) => (dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b));
            if (w.carrying && this.tapT <= 0 && !w.has('muscle') && sk.predict > 0.3 && dist(c.x, c.y, p.x, p.y) < 3.5 && dist(p.x, p.y, lv.exitX, lv.exitY) > 4 && !w.lockedDoor()) { inp.actionDown = true; this.tapT = 1; }
            // Slip into a locker once out of sight.
            if (t && t.type === 'locker' && !(chasers.some((f) => f.g.def.checksHiding)) && this.tapT <= 0 && dist(c.x, c.y, p.x, p.y) > 2.6 && !lv.los(c.x, c.y, p.x, p.y)) { inp.actionDown = true; this.tapT = 0.4; inp.mx = inp.my = 0; return; }
        } else this.refuge = null;
        // Takedown or pickpocket when it is on offer.
        const mark = w.c.objective === 'pickpocket' && !w.hasKey ? w.guards.filter((g) => g.mark && g.state !== 'ko')[0] : null;
        if (w.rob && this.tapT <= 0) { inp.actionDown = true; this.tapT = 0.3; this.stalkFoe = null; }
        else if (w.victim && !this.aim('clean') && !god && this.tapT <= 0 && this.rnd() < 0.7) { inp.actionDown = true; this.tapT = 0.3; this.stalkFoe = null; }
        const n = Math.max(3, Math.round(sk.ahead / 0.2)), h = 0.2;
        // Pressing on usually shakes them off. If it does not, find real cover.
        const away = chased && !!this.refuge && this.fleeing > 4, field = away ? this.flee : this.way;
        // Stalking: step up behind a lone guard who looks away.
        let sx = 0, sy = 0, stalk = false;
        if (!chased && !god) {
            if (!this.stalkFoe && this.stalkCd <= 0 && !w.carrying) { const f = this.foes.filter((q) => (q.g === mark ? dist(q.x, q.y, p.x, p.y) < 6 : this.stalkable(q)))[0]; if (f) { this.stalkFoe = f.g; this.stalkT = f.g === mark ? 9 : 5; } }
            const f = this.stalkFoe && this.foes.filter((q) => q.g === this.stalkFoe)[0];
            this.stalkT -= span;
            if (f && this.stalkT > 0 && f.state !== 'chase' && f.meter < 0.3) { const a = Math.min(f.age, 0.5); sx = f.x + f.vx * a - Math.cos(f.ang) * 0.8; sy = f.y + f.vy * a - Math.sin(f.ang) * 0.8; stalk = lv.los(p.x, p.y, f.x, f.y) && !lv.solidPlayer(Math.floor(sx), Math.floor(sy)); } else if (this.stalkFoe) { this.stalkFoe = null; this.stalkCd = mark ? 0.5 : 3; }
        } else this.stalkFoe = null;
        const s = this.steer(field), here = field.at(p.x, p.y);
        // Doing something here?
        const t = w.target, isGoal = !!t && (t === this.goalItem || (!this.goalItem && dist(t.x, t.y, this.goalX, this.goalY) < 0.3)), door = w.lockedDoor();
        const jam = !!w.drill && (w.drill.jam || w.drill.t >= w.drill.need) && !!t && t.type === 'safe';
        const work = !chased && ((isGoal && t!.need > 0 && !t!.done) || jam || (!!door && s.door && !door.hard && !t));
        const press = !chased && this.tapT <= 0 && ((isGoal && t!.need <= 0 && (t!.type === 'statue' || t!.type === 'cell' || t!.type === 'locker' || t!.type === 'artifact')) || (w.c.objective === 'heavy' && !w.carrying && !!t && t.type === 'statue' && t.need <= 0));
        if (press) { inp.actionDown = true; inp.mx = inp.my = 0; this.tapT = 0.5; return; }
        if (s.vent && t && t.type === 'vent' && this.tapT <= 0) { inp.actionDown = true; inp.mx = inp.my = 0; this.tapT = 0.6; this.replan = 0; return; }
        // Something else is in reach of the vent and takes the button: walk instead.
        this.ventT = s.vent ? this.ventT + span : 0;
        if (this.ventT > 1.5) { this.ventT = 0; this.ventOff = w.time + 12; this.replan = 0; }
        // A friend cannot keep up with a runner who turns corners.
        const friend = w.follower, wait = !!friend && !friend.down && !chased && dist(friend.x, friend.y, p.x, p.y) > 3.5 && this.waited < 3;
        const bold = sk.bold * (1 + Math.max(0, this.waited - sk.patience) * 0.35) * (this.aim('ghost') || this.aim('quiet') ? 0.6 : 1) * (this.aim('fast') ? 1.8 : 1);
        const idle = this.goalItem === w.drill && !!w.drill;
        let bs = -INF, bx = 0, by = 0, hold = false;
        const consider = (pts: number[], mx: number, my: number, bonus: number, run: boolean, holds = false) => {
            const ex = pts[pts.length - 2], ey = pts[pts.length - 1];
            let end = field.at(ex, ey);
            if (end >= INF) end = here + 2;
            // Position inside the tile matters for short moves.
            const gain = here >= INF ? 0 : clamp(here - end, -8, 8);
            const v = (idle ? 0 : gain) + bonus - this.risk(pts, h, run, chased) / bold;
            if (v > bs) { bs = v; bx = mx; by = my; hold = holds; }
        };
        const still: number[] = [];
        for (let k = 0; k < n; k++) still.push(p.x, p.y);
        const d = dist(p.x, p.y, s.x, s.y) || 1, ux = (s.x - p.x) / d, uy = (s.y - p.y) / d, jitter = god ? 0 : this.gauss() * 0.08 * (1.4 - sk.predict);
        const cu = Math.cos(jitter), su = Math.sin(jitter), dx = ux * cu - uy * su, dy = ux * su + uy * cu;
        const cell = lv.idx(Math.floor(p.x), Math.floor(p.y)), soft = lv.glass[cell] > 0 || lv.plates.some((q) => dist(q.x, q.y, p.x, p.y) < 1.5) || (friend && !friend.down && this.foes.some((f) => dist(f.x, f.y, p.x, p.y) < 8));
        consider(still, 0, 0, work ? 4 : 0, false, work);
        if (!work && (!wait || away) && here < INF) {
            const close = here < 0.5 || s.door || s.vent;
            if (away && here < 0.6) bs += 1;
            consider(this.walk(field, V_SNEAK, h, n), dx * SNEAK, dy * SNEAK, close ? 0.6 : 0.15, false);
            if (!close && !(soft && !chased)) consider(this.walk(field, V_RUN * (w.carrying && !w.has('muscle') ? 0.75 : 1), h, n), dx, dy, 0, true);
        }
        if (stalk) { const a = Math.atan2(sy - p.y, sx - p.x), g = this.straight(a, V_SNEAK, h, 3); consider(g, Math.cos(a) * SNEAK, Math.sin(a) * SNEAK, 3.5, false); }
        if (!god && (chased || bs < 1.5)) {
            const off = this.rnd() * 0.4;
            for (let k = 0; k < 8; k++) { const a = off + (k / 8) * Math.PI * 2; if (!chased) consider(this.straight(a, V_SNEAK, h, n), Math.cos(a) * SNEAK, Math.sin(a) * SNEAK, -0.7, false); if (chased || bs < -3) consider(this.straight(a, V_RUN, h, n), Math.cos(a), Math.sin(a), chased ? -0.5 : -1.5, true); }
        }
        // Hide when nothing else looks good.
        if (!chased && bs < -2 && this.hush <= 0 && t && t.type === 'locker' && this.tapT <= 0) { inp.actionDown = true; this.tapT = 0.5; inp.mx = inp.my = 0; return; }
        inp.mx = bx; inp.my = by; inp.action = hold;
        if (hold && w.run.gadgets.key > 0 && w.working < 0.2 && t && t.need > 2 && t.type !== 'panel') this.use('key');
        // Patience
        if (hold || chased || here < this.best - 0.8) { this.waited = Math.max(0, this.waited - (hold ? span * 2 : 2)); if (here < this.best) this.best = here; } else this.waited += span;
        if (!god && !chased) this.waitGadget(span);
        if (this.waited > 14 && this.goalItem) { this.skip.set(this.goalItem, w.time + 20); this.waited = 0; this.best = INF; this.replan = 0; }
        if (this.waited > 20) this.best = here;
        // Wedged against something: shuffle sideways.
        this.stuckT = (bx || by) && dist(p.x, p.y, this.lx, this.ly) < 0.02 ? this.stuckT + span : 0;
        this.lx = p.x; this.ly = p.y;
        if (this.stuckT > 0.8) { this.stuckT = 0; this.wander = 3; this.wanderA = this.rnd() * 6.28; }
        if (this.wander > 0) { this.wander--; inp.mx = Math.cos(this.wanderA) * SNEAK; inp.my = Math.sin(this.wanderA) * SNEAK; }
    }
}

// ---------------------------------------------------------------- playing whole heists
export interface Play {
    outcome: '' | 'won' | 'busted'; time: number; hearts: number; spotted: number; alarms: number; kos: number; gadgets: number; style: number; loot: number;
    goals: StarGoal[]; // star goals met at the end of a won heist
    cause: string; // who or what ended a failed heist
    seenBy: Record<string, number>; // chases and alarms by origin
    where: string; error: string;
}

const ALL_GOALS: StarGoal[] = ['ghost', 'quiet', 'fast', 'loot', 'clean', 'nogadget', 'nohit'];
const none = {} as Record<UpgradeId, number>;
UPGRADE_IDS.forEach((u) => (none[u] = 0));

/** Plays one heist. World takes its dice from Math.random, so that is seeded first: same arguments, same result. */
export function play(c: Contract, run: Run, o: BotOptions, limit = 300, dt = 1 / 30): Play {
    const real = Math.random;
    Math.random = mulberry(o.seed);
    const out: Play = { outcome: '', time: 0, hearts: 0, spotted: 0, alarms: 0, kos: 0, gadgets: 0, style: 0, loot: 0, goals: [], cause: '', seenBy: {}, where: '', error: '' };
    try {
        const w = new World(c, run), bot = new Bot(w, o), p = w.p, god = o.preset === 'god', states = new Map<Guard, string>();
        while (!w.outcome && w.time < limit) {
            if (god) { p.hp = run.maxHp; p.inv = 1; p.ghost = 1; }
            const hp = p.hp, sh = p.shield, al = w.alarms, shots = w.shots.length;
            w.step(dt, bot.input(dt));
            w.events.length = 0;
            if (p.hp < hp || (sh && !p.shield)) {
                const g = w.guards.filter((q) => q.state === 'stunned' && states.get(q) === 'chase' && dist(q.x, q.y, p.x, p.y) < 2.5)[0];
                out.cause = g ? 'grabbed by ' + g.id : shots ? 'shot' : 'hit by ' + (w.guards.filter((q) => q.def.boss)[0]?.id || 'unknown');
            }
            if (w.alarms > al) { const m = /laser/i.test(w.message) ? 'laser' : /camera/i.test(w.message) ? 'camera' : /light/i.test(w.message) ? 'searchlight' : /plate/i.test(w.message) ? 'plate' : /silent/i.test(w.message) ? 'timer' : 'radio'; out.seenBy[m] = (out.seenBy[m] || 0) + 1; }
            for (const g of w.guards) { if (g.state === 'chase' && states.get(g) !== 'chase') out.seenBy[g.id] = (out.seenBy[g.id] || 0) + 1; states.set(g, g.state); }
            if (!isFinite(p.x) || !isFinite(p.y)) { out.error = 'player position is not a number'; break; }
            if (w.lv.tile(Math.floor(p.x), Math.floor(p.y)) === T.WALL) { out.error = 'player inside a wall'; break; }
            const bad = w.guards.filter((g) => !isFinite(g.x) || !isFinite(g.y) || w.lv.tile(Math.floor(g.x), Math.floor(g.y)) === T.WALL)[0];
            if (bad) { out.error = `${bad.id} inside a wall`; break; }
        }
        Object.assign(out, { outcome: w.outcome, time: w.time, spotted: w.spotted, alarms: w.alarms, kos: w.kos, hearts: w.hits, gadgets: w.gadgetsUsed, style: w.style, loot: w.loot });
        if (w.outcome === 'won') { out.cause = ''; out.goals = ALL_GOALS.filter((g) => w.goalMet(g)); }
        else {
            if (!w.outcome) out.cause = out.error || 'out of time';
            const g = w.goal();
            out.where = `at ${p.x.toFixed(1)},${p.y.toFixed(1)} goal ${w.goalText()} ${g.x.toFixed(1)},${g.y.toFixed(1)} mode ${bot.mode} target ${w.target && w.target.type}`;
        }
    } catch (e) { out.error = String((e as Error).stack || e).split('\n').slice(0, 3).join(' '); } finally { Math.random = real; }
    return out;
}

const PERK_ORDER: PerkId[] = ['cloak', 'soles', 'heart', 'insulated', 'sprinter', 'hands', 'longdash', 'escape', 'ghost', 'adrenaline', 'perfect'];
/** What a sensible player would pack for a level from what is unlocked by then. */
export function bestKit(def: LevelDef): Loadout {
    const done = def.id - 1, crew = def.roster.map((r) => ENEMIES[r]), some = (f: (e: typeof crew[0]) => unknown) => crew.some((e) => !!e && !!f(e));
    const perks = PERK_ORDER.slice();
    if (def.objective === 'heavy') perks.unshift('muscle');
    if (def.objective === 'pickpocket') perks.unshift('sleight');
    if (def.roster.filter((r: EnemyId) => r === 'dog' || r === 'handler').length > 1) perks.unshift('whisperer');
    const gadgets: GadgetId[] = ['smoke'];
    if (some((e) => e.mech) || def.cams + def.lasers > 4) gadgets.push('emp');
    if (some((e) => e.scent)) gadgets.push('steak');
    gadgets.push('dart', 'coin', 'cloak', 'decoy', 'key');
    return { perks: perks.filter((q) => PERK_UNLOCK[q] <= done).slice(0, perkSlots(done)), gadgets: gadgets.filter((q) => GADGET_UNLOCK[q] <= done).slice(0, gadgetSlots(done)) };
}

/** What people really take: some good picks, some favourites. Half of the slots hold the best choice, the others anything unlocked. */
export function typicalKit(def: LevelDef, seed: number): Loadout {
    const r = mulberry(seed * 7919 + def.id), best = bestKit(def), done = def.id - 1;
    const mix = <T extends string>(top: T[], all: T[]): T[] => { const out: T[] = []; for (const t of top) { const pool = all.filter((q) => out.indexOf(q) < 0), v = r() < 0.5 && out.indexOf(t) < 0 ? t : pool[Math.floor(r() * pool.length)]; if (v) out.push(v); } return out; };
    return { perks: mix(best.perks, PERK_IDS.filter((q) => PERK_UNLOCK[q] <= done)), gadgets: mix(best.gadgets, GADGET_IDS.filter((q) => GADGET_UNLOCK[q] <= done)) };
}

export type Kit = 'none' | 'typical' | 'best';
export function playLevel(def: LevelDef, preset: Preset, seed: number, aims: StarGoal[] = [], kit: Kit = 'typical', limit = 300): Play {
    return play(levelContract(def), campaignRun(def, none, kit === 'none' ? { perks: [], gadgets: [] } : kit === 'best' ? bestKit(def) : typicalKit(def, seed)), { preset, seed, aims }, limit);
}
