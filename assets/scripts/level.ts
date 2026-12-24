import { Contract, ENEMIES, EnemyId, Plan, Theme, themeOf } from './data';
import { Rng, angDiff, dist, irand, lerp, mulberry, pick, shuffle, clamp } from './util';

export enum T { FLOOR = 0, WALL = 1, DOOR = 2, TALL = 3, LOW = 4 }
export const LM = 3; // lightmap samples per tile

/** hall = corridor or part of one (may touch another hall without a wall), court = big open space. */
export type RoomKind = 'room' | 'hall' | 'court';
export interface Room { id: number; x: number; y: number; w: number; h: number; links: number[]; depth: number; lit: boolean; lampX: number; lampY: number; kind?: RoomKind }
export interface Door { x: number; y: number; open: number; locked: boolean; hard: boolean; vertical: boolean; a: number; b: number }
export type ItemType = 'safe' | 'terminal' | 'artifact' | 'locker' | 'vent' | 'switch' | 'panel' | 'statue' | 'cell';
export interface Item { type: ItemType; x: number; y: number; need: number; progress: number; done: boolean; room: number; link: number; solid: boolean; face: number }
export interface Loot { x: number; y: number; value: number; kind: number; taken: boolean }
export interface Pickup { x: number; y: number; type: 'card' | 'heart' | 'gadget'; taken: boolean }
export interface Laser { x0: number; y0: number; x1: number; y1: number; period: number; on: number; t: number; active: boolean }
export interface Cam { x: number; y: number; base: number; sweep: number; t: number; speed: number; ang: number; range: number; half: number; meter: number; off: number }
/** Roving searchlight: glides along pts (x, y pairs, looping) at speed tiles per second, ignores walls. Being inside fills meter. */
export interface Spot { x: number; y: number; r: number; pts: number[]; i: number; speed: number; meter: number; off: number }
/** Pressure plate on one tile: running or walking over it makes a loud click, sneaking is safe. */
export interface Plate { x: number; y: number; t: number }
export interface Prop { x: number; y: number; w: number; h: number; tall: boolean; style: number }

export class Level {
    grid: Uint8Array;
    roomAt: Int16Array;
    doorAt: Int16Array;
    glass: Uint8Array;
    rooms: Room[] = [];
    doors: Door[] = [];
    items: Item[] = [];
    loot: Loot[] = [];
    pickups: Pickup[] = [];
    lasers: Laser[] = [];
    cams: Cam[] = [];
    props: Prop[] = [];
    spots: Spot[] = [];
    plates: Plate[] = [];
    light: Float32Array;
    exitX = 0;
    exitY = 0;
    startRoom = 0;
    vaultRoom = 0;
    lightDirty = true;
    theme: Theme;
    private queue: Int32Array;
    private from: Int32Array;

    constructor(public w: number, public h: number, theme: Theme) {
        this.theme = theme;
        const n = w * h;
        this.grid = new Uint8Array(n).fill(T.WALL);
        this.roomAt = new Int16Array(n).fill(-1);
        this.doorAt = new Int16Array(n).fill(-1);
        this.glass = new Uint8Array(n);
        this.light = new Float32Array(n * LM * LM);
        this.queue = new Int32Array(n);
        this.from = new Int32Array(n);
    }

    idx(x: number, y: number) { return y * this.w + x; }
    tile(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return T.WALL;
        return this.grid[y * this.w + x];
    }

    opaque(x: number, y: number): boolean {
        const t = this.tile(x, y);
        if (t === T.WALL || t === T.TALL) return true;
        return t === T.DOOR && this.doors[this.doorAt[y * this.w + x]].open < 0.5;
    }

    solidPlayer(x: number, y: number): boolean {
        const t = this.tile(x, y);
        if (t === T.DOOR) { const d = this.doors[this.doorAt[y * this.w + x]]; return d.locked && d.open < 0.5; }
        return t !== T.FLOOR;
    }

    solidGuard(x: number, y: number, fly: boolean): boolean {
        const t = this.tile(x, y);
        return t === T.WALL || (!fly && (t === T.TALL || t === T.LOW));
    }

    /** Distance along a direction until something blocks sight, capped at max. */
    ray(x: number, y: number, dx: number, dy: number, max: number): number {
        let tx = Math.floor(x), ty = Math.floor(y);
        const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
        const ix = dx !== 0 ? Math.abs(1 / dx) : 1e9, iy = dy !== 0 ? Math.abs(1 / dy) : 1e9;
        let mx = dx !== 0 ? (dx > 0 ? tx + 1 - x : x - tx) * ix : 1e9;
        let my = dy !== 0 ? (dy > 0 ? ty + 1 - y : y - ty) * iy : 1e9;
        for (let i = 0; i < 90; i++) {
            let t: number;
            if (mx < my) { t = mx; mx += ix; tx += sx; } else { t = my; my += iy; ty += sy; }
            if (t >= max) return max;
            if (this.opaque(tx, ty)) return t;
        }
        return max;
    }

    los(ax: number, ay: number, bx: number, by: number): boolean {
        const d = dist(ax, ay, bx, by);
        if (d < 0.01) return true;
        return this.ray(ax, ay, (bx - ax) / d, (by - ay) / d, d) >= d - 0.001;
    }

    lightAt(x: number, y: number): number {
        const px = clamp(Math.floor(x * LM), 0, this.w * LM - 1), py = clamp(Math.floor(y * LM), 0, this.h * LM - 1);
        return this.light[py * this.w * LM + px];
    }

    computeLight(): void {
        const W = this.w * LM, H = this.h * LM;
        this.light.fill(0.1);
        for (const r of this.rooms) {
            if (!r.lit) continue;
            const R = Math.max(r.w, r.h) * 0.62 + 2.4;
            const x0 = clamp(Math.floor((r.lampX - R) * LM), 0, W - 1), x1 = clamp(Math.ceil((r.lampX + R) * LM), 0, W - 1);
            const y0 = clamp(Math.floor((r.lampY - R) * LM), 0, H - 1), y1 = clamp(Math.ceil((r.lampY + R) * LM), 0, H - 1);
            for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
                const wx = (px + 0.5) / LM, wy = (py + 0.5) / LM;
                const d = dist(wx, wy, r.lampX, r.lampY);
                if (d > R) continue;
                const tx = Math.floor(wx), ty = Math.floor(wy);
                // Walls and furniture are lit if the lamp reaches their surface.
                const hit = d < 0.05 ? d : this.ray(r.lampX, r.lampY, (wx - r.lampX) / d, (wy - r.lampY) / d, d);
                if (hit < d - (this.opaque(tx, ty) ? 1.3 : 0.02)) continue;
                const f = 1 - d / R;
                const i = py * W + px;
                this.light[i] = Math.min(1, this.light[i] + Math.min(1, f * 1.75));
            }
        }
        this.lightDirty = true;
    }

    /** Breadth-first path, returned as tile centres from start (exclusive) to goal. */
    path(sx: number, sy: number, gx: number, gy: number, fly: boolean, player = false): number[] | null {
        const w = this.w, s = Math.floor(sy) * w + Math.floor(sx), g = Math.floor(gy) * w + Math.floor(gx);
        const blocked = (x: number, y: number) => player ? this.tile(x, y) !== T.FLOOR && !(this.tile(x, y) === T.DOOR && !this.doors[this.doorAt[y * w + x]].locked) : this.solidGuard(x, y, fly);
        if (s === g) return [];
        const from = this.from.fill(-1), q = this.queue;
        let head = 0, tail = 0;
        // Search from the goal so that walking `from` gives the path in order.
        q[tail++] = g;
        from[g] = g;
        while (head < tail) {
            const c = q[head++];
            if (c === s) break;
            const cx = c % w, cy = (c / w) | 0;
            for (let k = 0; k < 4; k++) {
                const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
                if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
                const n = ny * w + nx;
                if (from[n] !== -1 || (n !== s && blocked(nx, ny))) continue;
                from[n] = c;
                q[tail++] = n;
            }
        }
        if (from[s] === -1) return null;
        const out: number[] = [];
        let c = from[s];
        for (let i = 0; i < 2000; i++) {
            out.push((c % w) + 0.5, ((c / w) | 0) + 0.5);
            if (c === g) break;
            c = from[c];
        }
        return out;
    }

    /** True if a body of radius ~0.28 can walk the straight line. */
    clearWalk(ax: number, ay: number, bx: number, by: number, fly: boolean): boolean {
        const d = dist(ax, ay, bx, by);
        if (d < 0.01) return true;
        const dx = (bx - ax) / d, dy = (by - ay) / d;
        for (let t = 0; t <= d; t += 0.2) {
            const x = ax + dx * t, y = ay + dy * t;
            if (this.solidGuard(Math.floor(x - dy * 0.3), Math.floor(y + dx * 0.3), fly) || this.solidGuard(Math.floor(x + dy * 0.3), Math.floor(y - dx * 0.3), fly)) return false;
        }
        return true;
    }

    /** Pushes a circle out of solid tiles. */
    collide(p: { x: number; y: number }, r: number, solid: (x: number, y: number) => boolean): void {
        const cx = Math.floor(p.x), cy = Math.floor(p.y);
        for (let pass = 0; pass < 2; pass++) for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
            if (!solid(x, y)) continue;
            const nx = clamp(p.x, x, x + 1), ny = clamp(p.y, y, y + 1);
            const dx = p.x - nx, dy = p.y - ny, d2 = dx * dx + dy * dy;
            if (d2 >= r * r) continue;
            if (d2 > 1e-8) {
                const d = Math.sqrt(d2);
                p.x = nx + (dx / d) * r;
                p.y = ny + (dy / d) * r;
            } else {
                // Centre is inside the tile: leave through the nearest open side.
                const opts = [[p.x - x, -1, 0], [x + 1 - p.x, 1, 0], [p.y - y, 0, -1], [y + 1 - p.y, 0, 1]].filter((o) => !solid(x + o[1], y + o[2])).sort((a, b) => a[0] - b[0]);
                if (!opts.length) continue;
                const o = opts[0];
                if (o[1]) p.x = o[1] < 0 ? x - r : x + 1 + r;
                else p.y = o[2] < 0 ? y - r : y + 1 + r;
            }
        }
    }

    /** Walking distance in tiles from a point to every tile, -1 where nobody can walk. sealed: locked doors count as walls. */
    flood(x: number, y: number, sealed = false, avoid = -1): Int16Array {
        const w = this.w, out = new Int16Array(w * this.h).fill(-1), q = this.queue;
        let head = 0, tail = 0;
        q[tail++] = Math.floor(y) * w + Math.floor(x);
        out[q[0]] = 0;
        while (head < tail) {
            const c = q[head++];
            for (let k = 0; k < 4; k++) {
                const n = c + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? w : -w), t = this.grid[n];
                if (out[n] >= 0 || (t !== T.FLOOR && t !== T.DOOR) || (avoid >= 0 && this.roomAt[n] === avoid)) continue;
                if (sealed && t === T.DOOR && this.doors[this.doorAt[n]].locked) continue;
                out[n] = out[c] + 1;
                q[tail++] = n;
            }
        }
        return out;
    }

    roomOf(x: number, y: number): Room | null {
        const i = this.roomAt[clamp(Math.floor(y), 0, this.h - 1) * this.w + clamp(Math.floor(x), 0, this.w - 1)];
        return i >= 0 ? this.rooms[i] : null;
    }
}

// ================================================================ floor plans
interface Cell { x: number; y: number; w: number; h: number; kind: RoomKind; tag: number }
interface Layout {
    cells: Cell[];
    loops: number; // chance of a door between two neighbouring rooms beyond what is needed
    ban?: (a: Cell, b: Cell) => boolean; // pairs that never share a door
    cap?: boolean; // at most two doors between cells with different tags
    far: (s: Cell, v: Cell) => number; // how much this plan likes a start and vault pair, in tiles
}

function bsp(r: Rng, out: Cell[], tag: number, x: number, y: number, w: number, h: number, min: number, maxW: number, maxH: number, stop: number) {
    if (w < 3 || h < 3) return;
    const canV = w >= min * 2 + 1, canH = h >= min * 2 + 1, big = w > maxW || h > maxH;
    if ((!canV && !canH) || (!big && r() < stop)) { out.push({ x, y, w, h, kind: 'room', tag }); return; }
    if (canV && (!canH || w * (0.8 + r() * 0.4) > h)) {
        const c = irand(r, min, w - min - 1);
        bsp(r, out, tag, x, y, c, h, min, maxW, maxH, stop);
        bsp(r, out, tag, x + c + 1, y, w - c - 1, h, min, maxW, maxH, stop);
    } else {
        const c = irand(r, min, h - min - 1);
        bsp(r, out, tag, x, y, w, c, min, maxW, maxH, stop);
        bsp(r, out, tag, x, y + c + 1, w, h - c - 1, min, maxW, maxH, stop);
    }
}

/** Rooms along the sides of a box, leaving a middle at least mw x mh. Returns the middle. */
function frame(r: Rng, out: Cell[], w: number, h: number, sides: number[], mw: number, mh: number, bigW: number, bigH: number, stop: number) {
    const b = [0, 0, 0, 0]; // left, right, bottom, top
    const midW = () => w - (b[0] ? b[0] + 1 : 0) - (b[1] ? b[1] + 1 : 0), midH = () => h - (b[2] ? b[2] + 1 : 0) - (b[3] ? b[3] + 1 : 0);
    for (const s of sides) if ((s < 2 ? midW() - mw : midH() - mh) >= 5) b[s] = 4;
    for (let guard = 0; guard < 40; guard++) {
        const wide = midW() > bigW, high = midH() > bigH;
        const grow = sides.filter((s) => b[s] && (s < 2 ? wide : high));
        if (!grow.length) break;
        b[pick(r, grow)]++;
    }
    const x0 = b[0] ? b[0] + 1 : 0, y0 = b[2] ? b[2] + 1 : 0, mid = { x: x0, y: y0, w: midW(), h: midH() };
    // Two of the bands run the full length so that the corners belong to somebody.
    const full = r() < 0.5;
    if (b[0]) bsp(r, out, 1, 0, full ? 0 : y0, b[0], full ? h : mid.h, 4, 7, 6, stop);
    if (b[1]) bsp(r, out, 2, w - b[1], full ? 0 : y0, b[1], full ? h : mid.h, 4, 7, 6, stop);
    if (b[2]) bsp(r, out, 3, full ? x0 : 0, 0, full ? mid.w : w, b[2], 4, 7, 6, stop);
    if (b[3]) bsp(r, out, 4, full ? x0 : 0, h - b[3], full ? mid.w : w, b[3], 4, 7, 6, stop);
    return mid;
}

function layout(plan: Plan, r: Rng, w: number, h: number): Layout {
    const cells: Cell[] = [], opposite = (s: Cell, v: Cell) => (s.tag === v.tag ? -6 : s.tag + v.tag === 3 || s.tag + v.tag === 7 ? 8 : 2);
    if (plan === 'ring') {
        const t = w * h > 560 ? 3 : 2;
        const m = frame(r, cells, w, h, w >= h ? shuffle(r, [0, 1]).concat(shuffle(r, [2, 3])) : shuffle(r, [2, 3]).concat(shuffle(r, [0, 1])), 7 + t * 2, 6 + t * 2, 13 + t * 2, 10 + t * 2, 0.35);
        cells.push({ x: m.x, y: m.y, w: m.w, h: t, kind: 'hall', tag: 5 }, { x: m.x, y: m.y + m.h - t, w: m.w, h: t, kind: 'hall', tag: 5 },
            { x: m.x, y: m.y + t, w: t, h: m.h - t * 2, kind: 'hall', tag: 5 }, { x: m.x + m.w - t, y: m.y + t, w: t, h: m.h - t * 2, kind: 'hall', tag: 5 });
        bsp(r, cells, 6, m.x + t + 1, m.y + t + 1, m.w - t * 2 - 2, m.h - t * 2 - 2, 3, 6, 5, 0.5);
        return { cells, loops: 0.35, far: (_, v) => (v.tag === 6 ? 22 : 0) };
    }
    if (plan === 'court' || plan === 'hall') {
        const court = plan === 'court', a = shuffle(r, [0, 1]), b = shuffle(r, [2, 3]);
        const m = frame(r, cells, w, h, court || h > 20 ? (w >= h ? a.concat(b) : b.concat(a)) : w >= h ? a.concat(h > 16 || r() < 0.4 ? b[0] : []) : b.concat(w > 16 || r() < 0.4 ? a[0] : []), court ? 7 : 9, court ? 6 : 8, court ? 12 : 17, court ? 9 : 13, 0.4);
        cells.push({ ...m, kind: 'court', tag: 0 });
        return { cells, loops: court ? 0.6 : 0.45, far: opposite };
    }
    if (plan === 'wings') {
        const tall = h > w, W = tall ? h : w, H = tall ? w : h, t = W > 28 ? 4 : 3, cx = Math.floor((W - t) / 2) + irand(r, -1, 1);
        bsp(r, cells, 1, 0, 0, cx - 1, H, 4, 8, 7, 0.4);
        bsp(r, cells, 2, cx + t + 1, 0, W - cx - t - 1, H, 4, 8, 7, 0.4);
        const a = irand(r, 3, Math.max(3, Math.floor(H * 0.3))), b = irand(r, 3, Math.max(3, Math.floor(H * 0.3))), side = irand(r, 4, 5);
        cells.push({ x: cx, y: 0, w: t, h: a, kind: 'hall', tag: 3 }, { x: cx, y: H - b, w: t, h: b, kind: 'hall', tag: 3 }, { x: cx, y: a + 1, w: t, h: H - a - b - 2, kind: 'room', tag: side });
        if (tall) for (const c of cells) { const x = c.x, cw = c.w; c.x = c.y; c.y = x; c.w = c.h; c.h = cw; }
        return { cells, loops: 0.6, ban: (p, q) => { const lo = Math.min(p.tag, q.tag), hi = Math.max(p.tag, q.tag); return hi > 3 && (lo === 3 || lo !== side - 3); }, far: (s, v) => (s.tag < 3 && v.tag < 3 && s.tag !== v.tag ? 25 : -20) };
    }
    if (plan === 'tower') {
        const n = Math.max(3, Math.round((h + 1) / 5.6)), open = irand(r, 1, n - 2);
        let y = 0;
        for (let i = 0; i < n; i++) {
            const left = h - y, bh = i === n - 1 ? left : Math.round((left - (n - i - 1)) / (n - i)) + (left > (n - i) * 6 ? irand(r, 0, 1) : 0);
            if (i === open) cells.push({ x: 0, y, w, h: bh, kind: 'court', tag: i });
            else {
                const parts = w < 12 ? 1 + (r() < 0.6 ? 1 : 0) : irand(r, 2, w > 18 ? 4 : 3), cuts: number[] = [];
                let x = 0;
                for (let k = 0; k < parts; k++) { const rest = w - x, need = (parts - k - 1) * 5, cw = k === parts - 1 ? rest : clamp(Math.round(rest / (parts - k)) + irand(r, -2, 2), 4, rest - need); cells.push({ x, y, w: cw, h: bh, kind: 'room', tag: i }); x += cw + 1; cuts.push(x); }
            }
            y += bh + 1;
        }
        return { cells, loops: 1, cap: true, far: (s, v) => Math.abs(s.tag - v.tag) * 5 };
    }
    if (plan === 'corridor') {
        const tall = h > w, W = tall ? h : w, H = tall ? w : h, t = H >= 19 ? 3 : 2, y = Math.floor((H - t) / 2) + (H > 15 ? irand(r, -1, 1) : 0);
        bsp(r, cells, 1, 0, 0, W, y - 1, 4, 7, 7, 0.45);
        bsp(r, cells, 2, 0, y + t + 1, W, H - y - t - 1, 4, 7, 7, 0.45);
        // A long spine is broken by doors so that nobody can see from one end to the other.
        const n = Math.max(1, Math.round(W / 13));
        for (let i = 0, x = 0; i < n; i++) { const e = i === n - 1 ? W : Math.round((W * (i + 1)) / n) - 1 + irand(r, -1, 1); cells.push({ x, y, w: e - x, h: t, kind: 'hall', tag: 5 }); x = e + 1; }
        if (tall) for (const c of cells) { const x = c.x, cw = c.w; c.x = c.y; c.y = x; c.w = c.h; c.h = cw; }
        return { cells, loops: 0.4, far: (s, v) => (s.tag !== v.tag ? 3 : 0) };
    }
    if (plan === 'maze') { bsp(r, cells, 0, 0, 0, w, h, 3, 6, 5, 0.3); return { cells, loops: 0.7, far: () => 0 }; }
    bsp(r, cells, 0, 0, 0, w, h, 4, 9, 8, 0.45);
    return { cells, loops: 0.55, far: () => 0 };
}

// ================================================================ generation
const NIGHT_PLANS: Record<string, Plan[]> = {
    pawn: ['rooms', 'rooms', 'corridor'], mansion: ['rooms', 'wings', 'court'], museum: ['rooms', 'hall', 'ring', 'court'], casino: ['hall', 'rooms', 'ring'], bank: ['rooms', 'ring', 'corridor'],
    lab: ['corridor', 'maze', 'wings'], evidence: ['maze', 'rooms', 'corridor'], reserve: ['ring', 'court', 'rooms'],
};
/** Campaign level that first shows each kind of furniture. */
const FIRST = { locker: 4, gadget: 5, lock: 6, switch: 7, vent: 13, glass: 15, treasure: 18, heart: 21 };

interface Spec { w: number; h: number; plan: Plan; cams: number; lasers: number; spots: number; plates: number; lit: number; id: number }

function specOf(c: Contract, r: Rng): Spec {
    const d = c.level, s = c.stage, lock = c.mod === 'lockdown';
    if (d) return { w: d.w, h: d.h, plan: d.plan, cams: d.cams, lasers: d.lasers, spots: d.spots, plates: d.plates, lit: c.mod === 'blackout' ? 0 : d.lit, id: d.id };
    return {
        w: 25 + Math.round(s * 1.7) + irand(r, 0, 3), h: 20 + Math.round(s * 1.2) + irand(r, 0, 3), plan: pick(r, NIGHT_PLANS[c.theme] || ['rooms']),
        cams: Math.floor(0.6 + s * 0.55) * (lock ? 2 : 1) + (lock ? 1 : 0), lasers: s < 1 ? 0 : Math.min(7, Math.floor(s * 0.7 + 0.6) * (lock ? 2 : 1)), spots: 0, plates: 0, lit: c.mod === 'blackout' ? 0 : 0.68, id: 999,
    };
}

export function generate(c: Contract): Level {
    for (let attempt = 0; attempt < 60; attempt++) {
        const lv = tryGenerate(c, mulberry(c.seed + attempt * 7919));
        if (lv) return lv;
    }
    throw new Error('level generation failed for seed ' + c.seed);
}

function tryGenerate(c: Contract, r: Rng): Level | null {
    const s = c.stage, sp = specOf(c, r), w = sp.w, h = sp.h;
    const lv = new Level(w, h, themeOf(c.theme));
    const plan = layout(sp.plan, r, w - 2, h - 2), cells = plan.cells;
    const fx = r() < 0.5, fy = r() < 0.5;
    for (const q of cells) { q.x = fx ? w - 1 - q.x - q.w : q.x + 1; q.y = fy ? h - 1 - q.y - q.h : q.y + 1; }
    cells.forEach((q, id) => {
        lv.rooms.push({ id, x: q.x, y: q.y, w: q.w, h: q.h, links: [], depth: -1, lit: false, lampX: q.x + q.w / 2, lampY: q.y + q.h / 2, kind: q.kind });
        for (let j = q.y; j < q.y + q.h; j++) for (let i = q.x; i < q.x + q.w; i++) { lv.grid[lv.idx(i, j)] = T.FLOOR; lv.roomAt[lv.idx(i, j)] = id; }
    });
    if (cells.length < 5) return null;

    // --- candidate doorways, and rooms that simply flow into each other
    interface Pair { a: number; b: number; at: { x: number; y: number; v: boolean }[]; n: number }
    const pairs: Record<string, Pair> = {}, open: number[][] = [];
    const isOpen = new Uint8Array(cells.length);
    const touch = (a: number, b: number) => { isOpen[a] = isOpen[b] = 1; if (!open.some((o) => (o[0] === a && o[1] === b) || (o[0] === b && o[1] === a))) open.push([a, b]); };
    const add = (a: number, b: number, x: number, y: number, v: boolean) => {
        if (plan.ban && plan.ban(cells[a], cells[b])) return;
        const k = Math.min(a, b) + '_' + Math.max(a, b);
        (pairs[k] = pairs[k] || { a: Math.min(a, b), b: Math.max(a, b), at: [], n: 0 }).at.push({ x, y, v });
    };
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const me = lv.roomAt[lv.idx(x, y)], L = lv.roomAt[lv.idx(x - 1, y)], R = lv.roomAt[lv.idx(x + 1, y)], D = lv.roomAt[lv.idx(x, y - 1)], U = lv.roomAt[lv.idx(x, y + 1)];
        if (me >= 0) { if (R >= 0 && R !== me) touch(me, R); if (U >= 0 && U !== me) touch(me, U); continue; }
        if (L >= 0 && R >= 0 && L !== R && D < 0 && U < 0) add(L, R, x, y, true);
        else if (D >= 0 && U >= 0 && D !== U && L < 0 && R < 0) add(D, U, x, y, false);
    }
    const parent = cells.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (const o of open) parent[find(o[0])] = find(o[1]);
    const capKey = (p: Pair) => Math.min(cells[p.a].tag, cells[p.b].tag) + '|' + Math.max(cells[p.a].tag, cells[p.b].tag);
    const capped: Record<string, Door[]> = {};
    const carve = (p: Pair): boolean => {
        const x0 = p.at[0], x1 = p.at[p.at.length - 1], mates = plan.cap && cells[p.a].tag !== cells[p.b].tag ? (capped[capKey(p)] = capped[capKey(p)] || []) : [];
        if (mates.length >= 2) return false;
        let best = null as Pair['at'][0] | null, bs = -1e9;
        for (const q of p.at) {
            const end = Math.min(Math.abs(q.x - x0.x) + Math.abs(q.y - x0.y), Math.abs(q.x - x1.x) + Math.abs(q.y - x1.y));
            let v = Math.min(end, 2) * 0.7 + r() * 2;
            for (const d of lv.doors) { const g = Math.abs(d.x - q.x) + Math.abs(d.y - q.y); if (g < 3) v -= 12; else if (g < 5) v -= 2; }
            for (const d of mates) v += Math.abs(d.x - q.x) * 0.8;
            if (v > bs) { bs = v; best = q; }
        }
        if (!best || bs < -8) return false;
        const d: Door = { x: best.x, y: best.y, open: 0, locked: false, hard: false, vertical: best.v, a: p.a, b: p.b };
        lv.doors.push(d);
        lv.grid[lv.idx(d.x, d.y)] = T.DOOR;
        mates.push(d);
        p.n++;
        return true;
    };
    const list = shuffle(r, Object.keys(pairs)).map((k) => pairs[k]);
    const airy = (p: Pair) => cells[p.a].kind !== 'room' || cells[p.b].kind !== 'room';
    for (const p of list.slice().sort((a, b) => (airy(a) ? 0 : 1) - (airy(b) ? 0 : 1))) if (find(p.a) !== find(p.b) && carve(p)) parent[find(p.a)] = find(p.b);
    if (cells.some((_, i) => find(i) !== find(0))) return null;
    for (const p of list) {
        if (!p.n) { if (r() < (airy(p) ? 0.55 : plan.loops)) carve(p); } else if (p.at.length >= 8 && airy(p) && r() < 0.6) carve(p);
    }
    const doorsOf = (id: number) => lv.doors.filter((d) => d.a === id || d.b === id);
    const second = (id: number) => { if (doorsOf(id).length < 2) for (const p of list) if ((p.a === id || p.b === id) && !p.n && carve(p)) break; if (doorsOf(id).length < 2) for (const p of list) if ((p.a === id || p.b === id) && p.at.length > 5 && carve(p)) break; };
    for (let i = 0; i < cells.length; i++) if (!isOpen[i] && r() < 0.75) second(i);

    // --- start on the outer edge, vault far away and not in anybody's way
    const relink = () => {
        lv.doors.forEach((d, i) => { lv.doorAt[lv.idx(d.x, d.y)] = i; });
        for (const q of lv.rooms) q.links = [];
        const join = (a: number, b: number) => { if (lv.rooms[a].links.indexOf(b) < 0) { lv.rooms[a].links.push(b); lv.rooms[b].links.push(a); } };
        for (const o of open) join(o[0], o[1]);
        for (const d of lv.doors) join(d.a, d.b);
    };
    relink();
    const spare = (gone: number[]) => { // true if everything else stays connected without these rooms
        const seen: number[] = [], st = [cells.findIndex((_, i) => gone.indexOf(i) < 0)];
        while (st.length) { const a = st.pop()!; if (seen.indexOf(a) >= 0) continue; seen.push(a); for (const n of lv.rooms[a].links) if (gone.indexOf(n) < 0) st.push(n); }
        return seen.length === cells.length - gone.length;
    };
    const area = (q: { w: number; h: number }) => q.w * q.h;
    const mid = (q: { x: number; y: number; w: number; h: number }): [number, number] => [q.x + (q.w >> 1), q.y + (q.h >> 1)];
    const closed = cells.map((q, i) => i).filter((i) => cells[i].kind === 'room' && !isOpen[i] && area(cells[i]) >= 12);
    const edge = shuffle(r, closed.filter((i) => { const q = cells[i]; return q.x === 1 || q.y === 1 || q.x + q.w === w - 1 || q.y + q.h === h - 1; }));
    const vaults = closed.filter((i) => area(cells[i]) <= 63 && spare([i]));
    let start = null as Room | null, vault = null as Room | null, bs = -1e9;
    for (const i of edge) {
        const m = mid(cells[i]), f = lv.flood(m[0], m[1]);
        for (const j of vaults) {
            if (i === j || lv.rooms[i].links.indexOf(j) >= 0) continue;
            const n = mid(cells[j]), v = f[lv.idx(n[0], n[1])] + plan.far(cells[i], cells[j]) + r() * 5 - Math.max(0, area(cells[i]) - 30) * 0.4 - Math.abs(area(cells[j]) - 25) * 0.15;
            if (v > bs) { bs = v; start = lv.rooms[i]; vault = lv.rooms[j]; }
        }
    }
    if (!start || !vault) return null;
    lv.startRoom = start.id;
    lv.vaultRoom = vault.id;
    second(vault.id);
    second(start.id);
    // More than two vault doors would make sealing it pointless: keep the pair that is furthest apart.
    const vd = doorsOf(vault.id);
    if (vd.length > 2) {
        let keep: Door[] = [], kd = -1;
        for (const a of vd) for (const b of vd) { const d = dist(a.x, a.y, b.x, b.y) + (a.a === b.a && a.b === b.b ? 0 : 3); if (d > kd) { kd = d; keep = [a, b]; } }
        for (const d of vd) if (keep.indexOf(d) < 0) { lv.grid[lv.idx(d.x, d.y)] = T.WALL; lv.doors.splice(lv.doors.indexOf(d), 1); }
    }
    for (const d of doorsOf(vault.id)) if (d.a === start.id || d.b === start.id) return null;
    lv.doorAt.fill(-1);
    relink();
    start.depth = 0;
    const q = [start];
    while (q.length) {
        const a = q.shift()!;
        for (const n of a.links) if (lv.rooms[n].depth < 0) { lv.rooms[n].depth = a.depth + 1; q.push(lv.rooms[n]); }
    }
    const others = shuffle(r, lv.rooms.filter((a) => a !== start && a !== vault));
    if (vault.depth < 2 || !others.some((a) => a.depth >= 2)) return null;

    // --- placement helpers
    const used = new Uint8Array(w * h);
    const mark = (x: number, y: number) => { used[lv.idx(x, y)] = 1; };
    const nearDoor = (x: number, y: number) => {
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (lv.tile(x + i, y + j) === T.DOOR) return true;
        return false;
    };
    /** Furnishes some tiles, unless that would cut a room in two. */
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
    const fill = (x: number, y: number, fw: number, fh: number, v: number): boolean => {
        const rm = lv.rooms[lv.roomAt[lv.idx(x, y)]], set = (t: number) => { for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) lv.grid[lv.idx(x + i, y + j)] = t; };
        set(v);
        let first = -1, total = 0, n = 0, top = 0;
        for (let j = rm.y; j < rm.y + rm.h; j++) for (let i = rm.x; i < rm.x + rm.w; i++) { const k = lv.idx(i, j); seen[k] = 0; if (lv.grid[k] === T.FLOOR) { total++; if (first < 0) first = k; } }
        if (first >= 0) { stack[top++] = first; seen[first] = 1; }
        while (top) {
            const cc = stack[--top];
            n++;
            for (let k = 0; k < 4; k++) { const m = cc + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? w : -w); if (lv.roomAt[m] === rm.id && lv.grid[m] === T.FLOOR && !seen[m]) { seen[m] = 1; stack[top++] = m; } }
        }
        // Halls and courts that touch each other must stay joined as well.
        let joined = true;
        for (let j = 0; j < fh && joined; j++) for (let i = 0; i < fw; i++) for (const d of [1, -1, w, -w]) { const o = lv.roomAt[lv.idx(x + i, y + j) + d]; if (o >= 0 && o !== rm.id) joined = false; }
        if (n === total && joined && lv.items.every((it) => !it.solid || it.room !== rm.id || hasFloor(Math.floor(it.x), Math.floor(it.y)))) return true;
        set(T.FLOOR);
        return false;
    };
    const hasFloor = (x: number, y: number) => lv.tile(x + 1, y) === T.FLOOR || lv.tile(x - 1, y) === T.FLOOR || lv.tile(x, y + 1) === T.FLOOR || lv.tile(x, y - 1) === T.FLOOR;
    const onWall = (x: number, y: number): number => {
        if (lv.tile(x, y + 1) === T.WALL) return -Math.PI / 2;
        if (lv.tile(x - 1, y) === T.WALL) return 0;
        if (lv.tile(x + 1, y) === T.WALL) return Math.PI;
        if (lv.tile(x, y - 1) === T.WALL) return Math.PI / 2;
        return 99;
    };
    /** Free tiles of a room, best score first. */
    const tiles = (rm: Room, wall: boolean, score: (x: number, y: number) => number, clearDoor = true): { x: number; y: number; v: number }[] => {
        const out: { x: number; y: number; v: number }[] = [];
        for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) {
            if (lv.tile(x, y) !== T.FLOOR || used[lv.idx(x, y)] || (clearDoor && nearDoor(x, y)) || (wall && onWall(x, y) === 99)) continue;
            out.push({ x, y, v: score(x, y) + r() });
        }
        return out.sort((a, b) => b.v - a.v);
    };
    const doorGap = (rm: Room, x: number, y: number) => { let m = 9; for (const d of lv.doors) if (d.a === rm.id || d.b === rm.id) m = Math.min(m, Math.abs(d.x - x) + Math.abs(d.y - y)); return m; };
    const place = (type: ItemType, rm: Room, need: number, solid: number, wall: boolean, score: (x: number, y: number) => number): Item | null => {
        for (const p of tiles(rm, wall, score).slice(0, 12)) {
            const it: Item = { type, x: p.x + 0.5, y: p.y + 0.5, need, progress: 0, done: false, room: rm.id, link: -1, solid: solid !== T.FLOOR, face: wall ? onWall(p.x, p.y) : -Math.PI / 2 };
            const nx = p.x + Math.round(Math.cos(it.face)), ny = p.y + Math.round(Math.sin(it.face));
            if (wall && lv.tile(nx, ny) !== T.FLOOR) continue;
            lv.items.push(it);
            if (it.solid && !fill(p.x, p.y, 1, 1, solid)) { lv.items.pop(); continue; }
            mark(p.x, p.y);
            if (wall) mark(nx, ny); // somebody has to stand here
            return it;
        }
        return null;
    };
    const centre = (rm: Room) => (x: number, y: number) => -dist(x + 0.5, y + 0.5, rm.x + rm.w / 2, rm.y + rm.h / 2) * 2;
    const tucked = (rm: Room) => (x: number, y: number) => Math.min(6, doorGap(rm, x, y)) + (lv.tile(x, y + 1) === T.WALL ? 1.5 : 0);
    const spread = (from: Room[], n: number, seeds: Room[]): Room[] => { // rooms far from each other
        const out: Room[] = [], ref = seeds.map(mid), pool = from.slice();
        while (out.length < n && pool.length) {
            let b = 0, bv = -1;
            pool.forEach((rm, i) => { const m = mid(rm); let d = 40; for (const q of ref) d = Math.min(d, Math.abs(q[0] - m[0]) + Math.abs(q[1] - m[1])); d += r() * 4; if (d > bv) { bv = d; b = i; } });
            ref.push(mid(pool[b]));
            out.push(pool.splice(b, 1)[0]);
        }
        return out;
    };

    // --- exit: a spot in the start room, away from doors
    const ex = tiles(start, true, (x, y) => Math.min(5, doorGap(start!, x, y)) * 1.5)[0];
    if (!ex) return null;
    lv.exitX = ex.x + 0.5;
    lv.exitY = ex.y + 0.5;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (lv.tile(ex.x + i, ex.y + j) === T.FLOOR) mark(ex.x + i, ex.y + j);
    const away = lv.flood(ex.x, ex.y);

    // --- objective
    const quiet = others.filter((a) => a.kind === 'room' && area(a) >= 9);
    const busy: Room[] = [];
    if (c.objective === 'artifacts') {
        const more = spread(quiet.filter((a) => a.depth >= 2).length >= 2 ? quiet.filter((a) => a.depth >= 2) : quiet, 2, [vault, start]);
        if (more.length < 2) return null;
        for (const rm of [vault].concat(more)) { if (!place('artifact', rm, 1.4, T.LOW, false, centre(rm))) return null; busy.push(rm); }
    } else if (c.objective === 'heavy') {
        if (!place('statue', vault, 1, T.LOW, false, centre(vault))) return null;
    } else if (c.objective === 'rescue') {
        if (!place('cell', vault, 2.5, T.LOW, true, tucked(vault))) return null;
    } else {
        // 10 or more on a drill job is the drilling time in seconds.
        if (!place('safe', vault, c.objective === 'hack' ? 2.6 : c.objective === 'drill' ? (c.mod === 'timer' ? 20 : 18 + s * 1.5) : 3.8, T.TALL, true, tucked(vault))) return null;
        if (c.objective === 'hack') {
            const n = s >= 7 ? 3 : 2, spots = spread(quiet, n, [start, vault]);
            if (spots.length < n) return null;
            for (const rm of spots) { if (!place('terminal', rm, 2.4, T.LOW, true, tucked(rm))) return null; busy.push(rm); }
        }
    }
    const sealed = c.objective === 'hack' || c.objective === 'pickpocket';
    if (sealed || sp.id >= FIRST.lock) for (const d of doorsOf(vault.id)) { d.locked = true; d.hard = sealed; }
    // Sometimes a side room is locked too and hides the best loot.
    let treasure = null as Room | null;
    if (sp.id >= FIRST.treasure && s > 0 && (r() < 0.6 || sp.id === FIRST.treasure)) {
        treasure = quiet.filter((a) => busy.indexOf(a) < 0 && a.links.indexOf(start!.id) < 0 && area(a) <= 30 && !isOpen[a.id] && spare([vault!.id, a.id]))[0] || null;
        if (treasure) for (const d of doorsOf(treasure.id)) d.locked = true;
    }

    // --- lights
    lv.rooms.forEach((rm) => { rm.lit = false; });
    const bright = lv.rooms.filter((a) => a !== start).map((a) => ({ a, v: r() + (a === vault ? 9 : a.kind === 'room' ? 0 : 0.25) })).sort((a, b) => b.v - a.v);
    bright.slice(0, Math.round(sp.lit * bright.length)).forEach((q) => { q.a.lit = true; });

    // --- laser gates, reserved before the furniture moves in
    const goals = lv.items.filter((i) => i.need > 0), route = new Uint8Array(w * h), main: number[] = [];
    for (const g of goals) {
        let i = lv.idx(Math.floor(g.x), Math.floor(g.y));
        for (const d of [1, -1, w, -w]) if (away[i + d] >= 0 && (away[i] < 0 || away[i + d] < away[i])) { i += d; break; }
        for (let k = 0; k < 200 && away[i] > 0; k++) { if (!route[i]) { route[i] = 1; main.push(i); } for (const d of [1, -1, w, -w]) if (away[i + d] === away[i] - 1) { i += d; break; } }
    }
    const gates: { rm: Room; horiz: boolean; line: number; v: number }[] = [];
    for (const rm of lv.rooms) if (rm !== start) for (const horiz of [true, false]) {
        const lo = horiz ? rm.y : rm.x, n = horiz ? rm.h : rm.w, len = horiz ? rm.w : rm.h, off = horiz ? rm.x : rm.y;
        if (n < 4 || len > 9) continue;
        for (let line = lo + 1; line < lo + n - 1; line++) {
            const at = (k: number) => (horiz ? lv.idx(off + k, line) : lv.idx(line, off + k));
            if (lv.grid[at(-1)] !== T.WALL || lv.grid[at(len)] !== T.WALL) continue;
            let ok = true, cross = 0;
            for (let k = 0; k < len; k++) { const i = at(k); if (lv.grid[i] !== T.FLOOR || used[i]) ok = false; cross += route[i]; }
            // Nobody should walk through a door straight into a beam.
            for (const d of doorsOf(rm.id)) if (Math.abs((horiz ? d.y : d.x) - line) < 2 && (horiz ? d.y !== rm.y - 1 && d.y !== rm.y + rm.h || Math.abs(d.y - line) < 2 : d.x !== rm.x - 1 && d.x !== rm.x + rm.w || Math.abs(d.x - line) < 2)) ok = false;
            if (ok) gates.push({ rm, horiz, line, v: (cross && cross < len ? 2 : 0) + (rm === vault ? 0.7 : 0) + (rm.kind === 'hall' ? 0.8 : 0) - len * 0.1 + r() * 1.6 });
        }
    }
    gates.sort((a, b) => b.v - a.v);
    const period = lerp(3.8, 3.1, s / 8);
    for (const g of gates) {
        if (lv.lasers.length >= sp.lasers) break;
        const rm = g.rm, mine = lv.lasers.filter((l) => l.x0 >= rm.x && l.x1 <= rm.x + rm.w && l.y0 >= rm.y && l.y1 <= rm.y + rm.h);
        // A second beam in the same room turns it into a gallery with a safe spot in between.
        if (mine.length >= (sp.lasers > 4 ? 3 : sp.lasers > 2 ? 2 : 1) || mine.some((l) => (l.y0 === l.y1) !== g.horiz || Math.abs((g.horiz ? l.y0 : l.x0) - g.line - 0.5) < 2)) continue;
        const t = mine.length ? (mine[0].t + period * 0.45 * mine.length) % period : r() * period;
        lv.lasers.push(g.horiz
            ? { x0: rm.x, y0: g.line + 0.5, x1: rm.x + rm.w, y1: g.line + 0.5, period, on: 0.56, t, active: true }
            : { x0: g.line + 0.5, y0: rm.y, x1: g.line + 0.5, y1: rm.y + rm.h, period, on: 0.56, t, active: true });
        for (let k = 0; k < (g.horiz ? rm.w : rm.h); k++) mark(g.horiz ? rm.x + k : g.line, g.horiz ? g.line : rm.y + k);
    }

    // --- useful furniture
    const foxy = !!c.level && c.level.roster.indexOf('fox') >= 0; // he plays with lockers and lights, so give him plenty
    const wantLockers = sp.id < FIRST.locker ? 0 : Math.max(foxy ? 5 : 2, Math.round(others.length * 0.55));
    for (const rm of spread(others.filter((a) => a !== treasure), wantLockers, [start])) place('locker', rm, 0, T.TALL, true, (x, y) => Math.min(4, doorGap(rm, x, y)));
    if (wantLockers) for (const rm of others) if (area(rm) > 60) { const one = lv.items.filter((i) => i.type === 'locker' && i.room === rm.id)[0]; place('locker', rm, 0, T.TALL, true, (x, y) => Math.min(4, doorGap(rm, x, y)) + (one ? dist(x, y, one.x, one.y) : 0)); }
    if (lv.lasers.length || sp.cams) { const rm = pick(r, quiet.filter((a) => a !== treasure && busy.indexOf(a) < 0).concat(quiet[0])); if (rm) place('panel', rm, 1.8, T.TALL, true, tucked(rm)); }
    if (sp.id >= FIRST.vent) {
        // A way across the building, but never a tunnel from the van to the vault.
        const pool = others.filter((a) => a !== treasure && area(a) >= 9), at = (f: Int16Array, a: Room) => { const m = mid(a); let d = 99; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = f[lv.idx(m[0] + i, m[1] + j)]; if (v >= 0) d = Math.min(d, v); } return d; };
        const home = lv.items.filter((i) => i.room === vault!.id)[0], safe = lv.flood(home.x + Math.cos(home.face) * (home.solid ? 1 : 0), home.y + Math.sin(home.face)), whole = at(away, vault);
        let ends: Room[] = [], ev = -1;
        for (const a of pool) { const m = mid(a), f = lv.flood(m[0], m[1]); for (const b of pool) { if (a === b || at(away, a) < 9 || at(away, b) + at(safe, a) < whole * 0.72 || at(away, a) + at(safe, b) < whole * 0.72) continue; const v = at(f, b) + r() * 6; if (at(f, b) < 99 && v > ev) { ev = v; ends = [a, b]; } } }
        if (ends.length) {
            const a = place('vent', ends[0], 0, T.FLOOR, true, tucked(ends[0])), b = place('vent', ends[1], 0, T.FLOOR, true, tucked(ends[1]));
            if (a && b) { a.link = lv.items.indexOf(b); b.link = lv.items.indexOf(a); } else if (a || b) lv.items.splice(lv.items.indexOf((a || b)!), 1);
        }
    }
    if (sp.id >= FIRST.switch) for (const rm of lv.rooms) if (rm.lit && (rm === vault || foxy || r() < 0.75)) place('switch', rm, 0, T.FLOOR, true, (x, y) => -Math.abs(doorGap(rm, x, y) - 3));
    furnish(lv, r, others.concat(vault, start), used, nearDoor, fill);
    // Lamps hang where they can shine.
    for (const rm of lv.rooms) {
        let best = 1e9, bx = rm.lampX, by = rm.lampY;
        for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) if (!lv.opaque(x, y)) { const d = dist(x + 0.5, y + 0.5, rm.x + rm.w / 2, rm.y + rm.h / 2); if (d < best) { best = d; bx = x + 0.5; by = y + 0.5; } }
        rm.lampX = bx;
        rm.lampY = by;
    }

    // --- loot and pickups
    const mult = (c.mod === 'vip' ? 1.8 : 1) * (c.mod === 'skeleton' ? 0.8 : 1);
    // Campaign jobs stay short: a dozen pieces, first of all where there is no other reason to go.
    let budget = !c.level ? 99 : c.mod === 'vip' ? 20 : 13;
    const reason = (rm: Room) => (rm === vault || rm === treasure ? -9 : lv.items.some((i) => i.room === rm.id && i.type !== 'switch') ? 1 : 0);
    for (const rm of shuffle(r, lv.rooms.slice()).sort((a, b) => reason(a) - reason(b))) {
        const n = budget <= 0 || rm === start ? 0 : rm === vault ? 3 : rm === treasure ? 4 : rm.kind === 'hall' ? irand(r, 0, 1) : area(rm) > 60 ? irand(r, 2, 3) : irand(r, c.mod === 'vip' ? 2 : 1, 2);
        let px = -1, py = -1;
        for (let k = 0; k < n; k++) {
            // Valuables lie in little groups away from the doors.
            const p = tiles(rm, false, (x, y) => (px >= 0 && r() < 0.8 ? -Math.abs(dist(x, y, px, py) - 1) * 2 : Math.min(5, doorGap(rm, x, y)) * 0.6), false)[0];
            if (!p) break;
            mark(p.x, p.y);
            budget--;
            px = p.x;
            py = p.y;
            const kind = rm === treasure ? 2 : r() < 0.55 ? 0 : r() < 0.6 ? 1 : 2;
            lv.loot.push({ x: p.x + 0.5, y: p.y + 0.5, value: Math.round((irand(r, 2, 4) * 5 + s * 4) * (1 + kind * 0.9) * mult), kind, taken: false });
        }
    }
    const drop = (type: Pickup['type'], rm: Room | undefined) => {
        const p = rm && tiles(rm, false, tucked(rm))[0];
        if (p) { mark(p.x, p.y); lv.pickups.push({ x: p.x + 0.5, y: p.y + 0.5, type, taken: false }); }
    };
    const free = others.filter((a) => a !== treasure);
    if ((!sealed && sp.id >= FIRST.lock) || treasure) drop('card', spread(free.filter((a) => a.kind === 'room' && a.links.indexOf(vault!.id) < 0), 1, [start, vault])[0] || free[0]);
    if (sp.id >= FIRST.gadget && r() < 0.8) drop('gadget', pick(r, free));
    if (sp.id >= FIRST.heart && r() < 0.14 + s * 0.02) drop('heart', pick(r, free));
    if (sp.id >= FIRST.glass) for (const rm of others) if (r() < (sp.id === FIRST.glass ? 0.6 : 0.24)) {
        let p = tiles(rm, false, (x, y) => -doorGap(rm, x, y), false)[0];
        for (let k = 0; k < 4 && p; k++) { mark(p.x, p.y); lv.glass[lv.idx(p.x, p.y)] = 1; const o = p; p = tiles(rm, false, (x, y) => -dist(x, y, o.x, o.y) * 3, false)[0]; if (p && dist(p.x, p.y, o.x, o.y) > 1.5) break; }
    }

    // --- cameras: one in the vault, the rest where people walk
    const corners: { rm: Room; x: number; y: number; v: number }[] = [];
    for (const rm of others.concat(vault)) {
        if (Math.min(rm.w, rm.h) < (rm.kind === 'hall' ? 2 : 4) || rm.w * rm.h < 14) continue;
        for (const cx of [0, 1]) for (const cy of [0, 1]) {
            const tx = cx ? rm.x + rm.w - 1 : rm.x, ty = cy ? rm.y + rm.h - 1 : rm.y;
            if (lv.opaque(tx, ty) || lv.tile(cx ? tx + 1 : tx - 1, ty) !== T.WALL || lv.tile(tx, cy ? ty + 1 : ty - 1) !== T.WALL) continue;
            const x = cx ? tx + 0.85 : tx + 0.15, y = cy ? ty + 0.85 : ty + 0.15;
            if (lv.los(x, y, lv.exitX, lv.exitY)) continue;
            let watch = 0;
            for (const i of main) { const mx = (i % w) + 0.5, my = Math.floor(i / w) + 0.5; if (dist(x, y, mx, my) < 5.6 && lv.los(x, y, mx, my)) watch++; }
            corners.push({ rm, x, y, v: Math.min(watch, 6) * 0.5 + (rm === vault ? 2.5 : 0) + (rm.depth < 2 ? -2 : 0) + r() * 3 });
        }
    }
    corners.sort((a, b) => b.v - a.v);
    for (let pass = 0; pass < 2; pass++) for (const k of corners) {
        if (lv.cams.length >= sp.cams) break;
        if (lv.cams.some((m) => (m.x === k.x && m.y === k.y) || (lv.roomOf(m.x, m.y) === k.rm && (!pass || dist(m.x, m.y, k.x, k.y) < 5)))) continue;
        const rm = k.rm, base = Math.atan2(clamp(rm.y + rm.h / 2, k.y - 3, k.y + 3) - k.y, clamp(rm.x + rm.w / 2, k.x - 3, k.x + 3) - k.x);
        lv.cams.push({ x: k.x, y: k.y, base, sweep: 0.55, t: r() * 6, speed: 0.75 + r() * 0.35, ang: base, range: 5.6, half: 0.36, meter: 0, off: 0 });
    }

    // --- searchlights: slow loops over the big spaces, never near the van
    const paths: { pts: number[]; v: number }[] = [];
    if (sp.spots) {
        for (const rm of others.concat(vault)) {
            const a = rm.x + Math.min(1.5, rm.w / 2), b = rm.x + rm.w - Math.min(1.5, rm.w / 2), d = rm.y + Math.min(1.5, rm.h / 2), e = rm.y + rm.h - Math.min(1.5, rm.h / 2);
            if (Math.max(rm.w, rm.h) >= 8) paths.push({ pts: Math.min(rm.w, rm.h) < 5 ? (rm.w > rm.h ? [a, (d + e) / 2, b, (d + e) / 2] : [(a + b) / 2, d, (a + b) / 2, e]) : [a, d, b, d, b, e, a, e], v: 20 + area(rm) * 0.2 });
        }
        for (let k = 0; k < 14; k++) {
            const list = shuffle(r, others.concat(vault)).slice(0, 4).sort((a, b) => Math.atan2(a.y - h / 2, a.x - w / 2) - Math.atan2(b.y - h / 2, b.x - w / 2)), pts: number[] = [];
            for (const rm of list) pts.push(rm.x + rm.w / 2, rm.y + rm.h / 2);
            paths.push({ pts, v: r() * 26 });
        }
    }
    const samples = (pts: number[]) => { const out: number[] = []; for (let i = 0; i < pts.length; i += 2) { const x = pts[(i + 2) % pts.length], y = pts[(i + 3) % pts.length], n = Math.ceil(dist(pts[i], pts[i + 1], x, y)); for (let k = 0; k < n; k++) out.push(lerp(pts[i], x, k / n), lerp(pts[i + 1], y, k / n)); } return out; };
    const taken: number[][] = [], R = 1.45;
    paths.sort((a, b) => b.v - a.v);
    for (const p of paths) {
        if (lv.spots.length >= sp.spots) break;
        const at = samples(p.pts);
        let ok = at.length >= 24 || at.length >= 12 && p.pts.length === 4; // long enough to leave a real gap behind it
        for (let i = 0; i < at.length && ok; i += 2) {
            const dx = Math.max(start.x - at[i], 0, at[i] - start.x - start.w), dy = Math.max(start.y - at[i + 1], 0, at[i + 1] - start.y - start.h);
            if (dist(at[i], at[i + 1], lv.exitX, lv.exitY) < R + 3 || Math.sqrt(dx * dx + dy * dy) < R + 0.2) ok = false;
        }
        for (const o of taken) { let same = 0; for (let i = 0; i < at.length; i += 2) for (let k = 0; k < o.length; k += 2) if (dist(at[i], at[i + 1], o[k], o[k + 1]) < 2) { same++; break; } if (same > at.length / 4) ok = false; }
        if (!ok) continue;
        taken.push(at);
        lv.spots.push({ x: p.pts[0], y: p.pts[1], r: R, pts: p.pts, i: 0, speed: 1.5 + s * 0.05 + r() * 0.3, meter: 0, off: 0 });
    }

    // --- pressure plates on the obvious way in
    if (sp.plates) {
        const spots = main.filter((i) => away[i] > 6 && lv.grid[i] === T.FLOOR && !used[i] && lv.roomAt[i] !== start!.id).map((i) => ({ i, v: r() + (lv.rooms[lv.roomAt[i]].kind === 'hall' ? 0.5 : 0) + (nearDoor(i % w, Math.floor(i / w)) ? 0.35 : 0) })).sort((a, b) => b.v - a.v);
        for (let gap = 4; gap > 1; gap--) for (const p of spots) {
            const x = (p.i % w) + 0.5, y = Math.floor(p.i / w) + 0.5;
            if (lv.plates.length < sp.plates && !lv.plates.some((k) => dist(k.x, k.y, x, y) < gap)) { lv.plates.push({ x, y, t: 0 }); mark(p.i % w, Math.floor(p.i / w)); }
        }
    }
    lv.computeLight();
    return lv;
}

/** Furniture with a purpose: shelves in rows, desks in blocks, cover islands in the open, cabinets along walls. */
function furnish(lv: Level, r: Rng, rooms: Room[], used: Uint8Array, nearDoor: (x: number, y: number) => boolean, fill: (x: number, y: number, w: number, h: number, v: number) => boolean) {
    const id = lv.theme.id;
    const put = (rm: Room, x: number, y: number, w: number, h: number, tall: boolean, style: number): boolean => {
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (lv.tile(i, j) !== T.FLOOR || lv.roomAt[lv.idx(i, j)] !== rm.id || used[lv.idx(i, j)] || nearDoor(i, j)) return false;
        if (!fill(x, y, w, h, tall ? T.TALL : T.LOW)) return false;
        lv.props.push({ x, y, w, h, tall, style });
        return true;
    };
    /** A run of n tiles made of two-tile pieces. */
    const run = (rm: Room, x: number, y: number, n: number, vert: boolean, tall: boolean, style: number) => {
        for (let k = 0; k < n; k += 2) {
            const two = k + 1 < n;
            if (two && put(rm, x + (vert ? 0 : k), y + (vert ? k : 0), vert ? 1 : 2, vert ? 2 : 1, tall, style)) continue;
            put(rm, x + (vert ? 0 : k), y + (vert ? k : 0), 1, 1, tall, style);
            if (two) put(rm, x + (vert ? 0 : k + 1), y + (vert ? k + 1 : 0), 1, 1, tall, style);
        }
    };
    const crate = id === 'harbor' || id === 'jail' ? 1 : id === 'museum' || id === 'lab' || id === 'evidence' ? 3 : id === 'mansion' ? 0 : irand(r, 0, 1);
    for (const rm of rooms) {
        const a = rm.w * rm.h, wide = rm.w >= rm.h, x1 = rm.x + rm.w - 1, y1 = rm.y + rm.h - 1;
        if (rm.kind === 'hall') {
            // Alternate sides so a corridor is never one clean line of sight and never blocked.
            const len = wide ? rm.w : rm.h, t = wide ? rm.h : rm.w;
            if (len < 5) continue;
            for (let k = irand(r, 2, 3), side = irand(r, 0, 1); k < len - 1; k += irand(r, 3, 4), side = 1 - side) { const o = side ? t - 1 : 0; put(rm, rm.x + (wide ? k : o), rm.y + (wide ? o : k), 1, 1, r() < 0.8, r() < 0.5 ? 2 : crate); }
            continue;
        }
        if (rm.id === lv.startRoom) { put(rm, rm.x, rm.y, 1, 1, true, 1); put(rm, x1, y1, 1, 1, true, 1); put(rm, x1, rm.y, 1, 1, false, 3); continue; }
        if (rm.kind === 'court' || a > 60) {
            const garden = rm.kind === 'court' && (id === 'mansion' || id === 'museum' || r() < 0.3), kind = irand(r, 0, 2);
            if (kind === 2 && !garden) { // short staggered aisles: always a corner to slip round
                const n = wide ? rm.h : rm.w, len = wide ? rm.w : rm.h, piece = irand(r, 2, 3), lanes = Math.floor((n - 2) / 3), shift = Math.floor((n - lanes * 3 + 1) / 2);
                for (let j = 0; j < lanes; j++) for (let k = 1 + (j % 2) * 2; k < len - 1; k += piece + 2) { const m = Math.min(piece, len - 1 - k), o = shift + j * 3 + 1; run(rm, rm.x + (wide ? k : o), rm.y + (wide ? o : k), m, !wide, true, crate); }
                continue;
            }
            // Mirrored islands, close enough together to hop from one to the next.
            const px = kind ? 4 : 5, nx = Math.max(1, Math.round((rm.w - 1) / px)), ny = Math.max(1, Math.round((rm.h - 1) / 4)), look: number[] = [];
            for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
                const m = Math.min(i, nx - 1 - i) + Math.min(j, ny - 1 - j) * 7;
                if (look[m] === undefined) look[m] = irand(r, 0, 4);
                const x = Math.round(rm.x + (rm.w * (i + 0.5)) / nx) - 1, y = Math.round(rm.y + (rm.h * (j + 0.5)) / ny) - 1, st = garden ? 2 : crate;
                if (look[m] === 0) put(rm, x, y, 2, 2, true, st);
                else if (look[m] === 1) { put(rm, x, y, 2, 1, true, st); put(rm, x, y + 1, 1, 1, false, 2); }
                else if (look[m] === 2) { put(rm, x, y, 1, 2, true, st); put(rm, x + 1, y, 1, 1, false, 0); }
                else if (look[m] === 3) { put(rm, x, y, 1, 1, true, st); put(rm, x + 1, y + 1, 1, 1, true, st); }
                else { put(rm, x, y, 2, 1, true, st); put(rm, x, y + 1, 2, 1, false, 3); }
            }
            continue;
        }
        const vault = rm.id === lv.vaultRoom, roll = r();
        if (!vault && a >= 30 && Math.min(rm.w, rm.h) >= 5 && roll < 0.45) { // shelves
            const n = wide ? rm.h : rm.w, len = (wide ? rm.w : rm.h) - 2, first = n === 5 || n === 8 ? 2 : 1 + irand(r, 0, 1);
            for (let j = first; j < n - 1; j += 3) run(rm, wide ? rm.x + 1 : rm.x + j, wide ? rm.y + j : rm.y + 1, len, !wide, true, crate);
        } else if (!vault && a >= 20 && Math.min(rm.w, rm.h) >= 4 && roll < 0.75) { // desks with a cabinet or two at the wall
            for (let y = rm.y + 1; y < y1; y += 3) for (let x = rm.x + 1; x < x1; x += 3) if (r() < 0.65 || !put(rm, x + 1, y, 1, 1, true, 2) || !put(rm, x, y, 1, 1, false, 0)) put(rm, x, y, 2, 1, false, irand(r, 0, 2));
            run(rm, rm.x + irand(r, 1, 2), y1, 2, false, true, crate);
            put(rm, rm.x, rm.y, 1, 1, true, 2);
            put(rm, x1, rm.y, 1, 1, true, 2);
        } else if (a >= 16) { // cabinets along the walls round a table
            const st = vault ? 3 : crate;
            run(rm, rm.x + 1, y1, Math.min(rm.w - 2, irand(r, 2, 4)), false, true, st);
            if (r() < 0.6) run(rm, x1, rm.y + 1, 2, true, true, st);
            if (r() < 0.6) run(rm, rm.x, rm.y + 1, 2, true, true, st);
            if (!vault || r() < 0.5) put(rm, rm.x + (rm.w >> 1) - 1, rm.y + (rm.h >> 1) - (r() < 0.5 ? 1 : 0), 2, a > 28 ? 2 : 1, a > 28 && r() < 0.6, a > 28 ? crate : 1);
            else put(rm, x1, rm.y, 1, 1, true, 2);
        } else { // closets
            if (r() < 0.7) run(rm, rm.x, y1, 2, false, true, crate);
            put(rm, x1, rm.y, 1, 1, r() < 0.6, irand(r, 0, 3));
        }
    }
}

// ================================================================ patrols
/** Patrol routes as x, y pairs, one per roster entry, same order. The first entries work closest to the vault.
 *  Enemies that never move get two points: where they stand and what they look at (with room behind them to sneak up). No route crosses the start room. */
export function patrolRoutes(lv: Level, r: Rng, roster: EnemyId[]): number[][] {
    const w = lv.w, away = lv.flood(lv.exitX, lv.exitY), vault = lv.rooms[lv.vaultRoom], sealed = lv.doors.some((d) => d.hard && (d.a === vault.id || d.b === vault.id));
    const ok = (id: number) => id !== lv.startRoom && !(sealed && id === vault.id);
    const nearDoor = (x: number, y: number) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (lv.tile(x + i, y + j) === T.DOOR) return true; return false; };
    // Places worth walking to: one in a small room, a tour in a big one.
    const stops: number[][] = lv.rooms.map((rm) => {
        const all: number[][] = [], out: number[] = [];
        for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) {
            if (lv.tile(x, y) !== T.FLOOR) continue;
            let v = r() * 1.5 - (nearDoor(x, y) ? 4 : 0) - (lv.los(x + 0.5, y + 0.5, lv.exitX, lv.exitY) ? 50 : 0);
            for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (lv.tile(x + d[0], y + d[1]) === T.FLOOR) v++;
            all.push([x + 0.5, y + 0.5, v]);
        }
        const a = rm.w * rm.h, n = rm.kind === 'hall' ? (Math.max(rm.w, rm.h) > 6 ? 2 : 1) : a > 60 ? 4 : a >= 24 ? 2 : 1;
        for (let k = 0; k < n && all.length; k++) {
            let b = all[0], bv = -1e9;
            for (const t of all) { let d = 8; for (let i = 0; i < out.length; i += 2) d = Math.min(d, dist(t[0], t[1], out[i], out[i + 1])); const v = t[2] + (out.length ? d * 1.5 : 0); if (v > bv) { bv = v; b = t; } }
            out.push(b[0], b[1]);
        }
        return out;
    });
    const pathOk = (a: number[], b: number[], fly: boolean) => { const p = lv.path(a[0], a[1], b[0], b[1], fly); if (!p) return false; for (let i = 0; i < p.length; i += 2) if (lv.roomAt[lv.idx(Math.floor(p[i]), Math.floor(p[i + 1]))] === lv.startRoom) return false; return true; };
    const fits = (o: number[], fly: boolean) => { for (let i = 0; i < o.length; i += 2) { const k = (i + 2) % o.length; if (!pathOk([o[i], o[i + 1]], [o[k], o[k + 1]], fly)) return false; } return true; };
    const pool = lv.rooms.filter((q) => ok(q.id) && stops[q.id].length && away[lv.idx(Math.floor(stops[q.id][0]), Math.floor(stops[q.id][1]))] >= 0);
    // Rooms on the way from the van to the vault are the ones worth guarding.
    const onWay = lv.rooms.map(() => 0), way: number[] = [];
    for (const g of lv.items) if (g.need > 0 && g.type !== 'panel') {
        let i = lv.idx(Math.floor(g.x + Math.cos(g.face) * (g.type === 'artifact' || g.type === 'statue' ? 0 : 1)), Math.floor(g.y + Math.sin(g.face) * (g.type === 'artifact' || g.type === 'statue' ? 0 : 1)));
        for (let k = 0; k < 200 && away[i] !== 0; k++) { if (lv.roomAt[i] >= 0) onWay[lv.roomAt[i]] = 1; if (way.indexOf(i) < 0) way.push(i); let n = i; for (const d of [1, -1, w, -w]) if (away[i + d] >= 0 && (away[n] < 0 || away[i + d] < away[n])) n = i + d; if (n === i) break; i = n; }
    }
    const busy = lv.rooms.map(() => 0), anchors: number[][] = [], posts: number[][] = [], out: number[][] = [], starts: number[][] = [];
    const at = (q: Room) => [q.x + q.w / 2, q.y + q.h / 2];
    const gap = (q: Room, list: number[][]) => { let d = 20; for (const p of list) d = Math.min(d, dist(at(q)[0], at(q)[1], p[0], p[1])); return d; };
    const post = (): number[] => {
        const found: { x: number; y: number; a: number; l: number; v: number }[] = [];
        for (const rm of pool) for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) {
            const i = lv.idx(x, y), px = x + 0.5, py = y + 0.5;
            if (lv.grid[i] !== T.FLOOR || away[i] < 9 || nearDoor(x, y)) continue;
            const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => lv.opaque(x + d[0], y + d[1])).length;
            if (lv.los(px, py, lv.exitX, lv.exitY) || posts.some((p) => dist(p[0], p[1], px, py) < 7)) continue;
            const ray: number[] = [];
            for (let k = 0; k < 24; k++) ray.push(lv.ray(px, py, Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12), 12));
            for (let k = 0; k < 24; k++) {
                // Somebody clever must be able to come up from behind.
                const a = (k * Math.PI) / 12;
                if (lv.tile(Math.floor(px - Math.cos(a) * 1.1), Math.floor(py - Math.sin(a) * 1.1)) === T.FLOOR) found.push({ x: px, y: py, a, l: Math.max(1, ray[k] - 0.5), v: ray[k] * 1.5 + ray[(k + 1) % 24] + ray[(k + 23) % 24] + walls * 1.5 + onWay[rm.id] * 6 + r() * 3 });
            }
        }
        // Of the long views, the one that sweeps most of the way in.
        let best: number[] = [], bv = -1e9;
        for (const f of found.sort((a, b) => b.v - a.v).slice(0, 60)) {
            let cover = 0;
            for (const i of way) { const x = (i % w) + 0.5, y = Math.floor(i / w) + 0.5; if (dist(f.x, f.y, x, y) < 12 && Math.abs(angDiff(f.a, Math.atan2(y - f.y, x - f.x))) < 0.75 && lv.los(f.x, f.y, x, y)) cover++; }
            const v = f.v + Math.min(cover, 10) * 2.5;
            if (v > bv) { bv = v; best = [f.x, f.y, f.x + Math.cos(f.a) * f.l, f.y + Math.sin(f.a) * f.l]; }
        }
        return best;
    };
    const tour = (rooms: Room[]): number[] => { // nearest stop first inside every room
        const o: number[] = [];
        for (const rm of rooms) {
            const left: number[][] = [];
            for (let i = 0; i < stops[rm.id].length; i += 2) left.push([stops[rm.id][i], stops[rm.id][i + 1]]);
            while (left.length) {
                let b = 0;
                if (o.length) left.forEach((p, i) => { if (dist(p[0], p[1], o[o.length - 2], o[o.length - 1]) < dist(left[b][0], left[b][1], o[o.length - 2], o[o.length - 1])) b = i; });
                const p = left.splice(b, 1)[0];
                o.push(p[0], p[1]);
            }
        }
        return o;
    };
    roster.forEach((id, n) => {
        const def = ENEMIES[id], fly = !!def.fly;
        if (def.still) { const p = post(); if (p.length) { posts.push(p); out.push(p); return; } }
        const list = pool.map((q) => {
            const home = q === vault ? 3 : q.links.indexOf(vault.id) >= 0 ? 8 : 0;
            return { q, v: (n === 0 ? home * 4 : gap(q, anchors) + (n === 1 && roster.length > 4 ? home : 0)) - busy[q.id] * 3 - (q.links.indexOf(lv.startRoom) >= 0 ? 5 : 0) + r() * 3 };
        }).sort((a, b) => b.v - a.v);
        let best: number[] = [], rooms: Room[] = [];
        for (const { q } of list.slice(0, 5)) {
            const found: { path: Room[]; v: number }[] = [];
            let left = 160;
            const walk = (path: Room[]) => {
                if (--left < 0) return;
                const last = path[path.length - 1];
                let v = r() * 3;
                for (const p of path) v += (p.kind === 'room' ? 1.5 : 2) + onWay[p.id] * 2.5 - busy[p.id] * 2.5 - (p.links.indexOf(lv.startRoom) >= 0 ? 2.5 : 0) + (p === vault ? (n === 0 ? 2 : -3) : 0);
                if (path.length >= 3 && last.links.indexOf(q.id) >= 0) found.push({ path: path.slice(), v: v + 5 });
                else if (path.length === 2 || path.length === 3) found.push({ path: path.concat(path.slice(1, -1).reverse()), v });
                if (path.length < 5) for (const k of shuffle(r, last.links.slice())) if (ok(k) && path.indexOf(lv.rooms[k]) < 0 && stops[k].length) walk(path.concat(lv.rooms[k]));
            };
            walk([q]);
            found.sort((a, b) => b.v - a.v);
            for (const f of found.slice(0, 6)) { const o = tour(f.path); if (o.length >= 4 && fits(o, fly)) { best = o; rooms = f.path; break; } }
            if (best.length) { anchors.push(at(q)); break; }
        }
        if (!best.length) { const far = (q: Room) => away[lv.idx(Math.floor(stops[q.id][0]), Math.floor(stops[q.id][1]))], q = pool.slice().sort((a, b) => far(b) + busy[a.id] * 6 - far(a) - busy[b.id] * 6)[0]; best = stops[q.id].slice(); rooms = [q]; anchors.push(at(q)); }
        for (const q of rooms) busy[q.id]++;
        // Half of them walk the other way round. Everybody begins far from the van and from each other.
        if (r() < 0.5) { const o: number[] = []; for (let i = best.length - 2; i >= 0; i -= 2) o.push(best[i], best[i + 1]); if (fits(o, fly)) best = o; }
        let bi = 0, bv = -1e9;
        for (let i = 0; i < best.length; i += 2) {
            let d = 9;
            for (const p of starts) d = Math.min(d, dist(p[0], p[1], best[i], best[i + 1]));
            const v = Math.min(18, away[Math.floor(best[i + 1]) * w + Math.floor(best[i])]) + d * 1.5;
            if (v > bv) { bv = v; bi = i; }
        }
        best = best.slice(bi).concat(best.slice(0, bi));
        starts.push([best[0], best[1]]);
        out.push(best);
    });
    return out;
}
