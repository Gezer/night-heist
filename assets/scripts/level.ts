import { Contract, Theme, themeOf } from './data';
import { Rng, dist, irand, lerp, mulberry, pick, shuffle, clamp } from './util';

export enum T { FLOOR = 0, WALL = 1, DOOR = 2, TALL = 3, LOW = 4 }
export const LM = 3; // lightmap samples per tile

export interface Room { id: number; x: number; y: number; w: number; h: number; links: number[]; depth: number; lit: boolean; lampX: number; lampY: number }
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

    roomOf(x: number, y: number): Room | null {
        const i = this.roomAt[clamp(Math.floor(y), 0, this.h - 1) * this.w + clamp(Math.floor(x), 0, this.w - 1)];
        return i >= 0 ? this.rooms[i] : null;
    }
}

// ================================================================ generation
export function generate(c: Contract): Level {
    for (let attempt = 0; attempt < 30; attempt++) {
        const lv = tryGenerate(c, mulberry(c.seed + attempt * 7919));
        if (lv) return lv;
    }
    throw new Error('level generation failed for seed ' + c.seed);
}

function tryGenerate(c: Contract, r: Rng): Level | null {
    const s = c.stage;
    const w = 25 + Math.round(s * 1.7) + irand(r, 0, 3), h = 20 + Math.round(s * 1.2) + irand(r, 0, 3);
    const lv = new Level(w, h, themeOf(c.theme));

    // --- split space into rooms
    const split = (x: number, y: number, rw: number, rh: number) => {
        const MIN = 4, canV = rw >= MIN * 2 + 1, canH = rh >= MIN * 2 + 1;
        const big = rw > 10 || rh > 9;
        if ((!canV && !canH) || (!big && r() < 0.45)) {
            const id = lv.rooms.length;
            lv.rooms.push({ id, x, y, w: rw, h: rh, links: [], depth: -1, lit: r() < (c.mod === 'blackout' ? 0 : 0.68), lampX: x + rw / 2, lampY: y + rh / 2 });
            for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) { lv.grid[lv.idx(i, j)] = T.FLOOR; lv.roomAt[lv.idx(i, j)] = id; }
            return;
        }
        const vert = canV && (!canH || rw * (0.8 + r() * 0.4) > rh);
        if (vert) {
            const sx = irand(r, x + MIN, x + rw - MIN - 1);
            split(x, y, sx - x, rh);
            split(sx + 1, y, x + rw - sx - 1, rh);
        } else {
            const sy = irand(r, y + MIN, y + rh - MIN - 1);
            split(x, y, rw, sy - y);
            split(x, sy + 1, rw, y + rh - sy - 1);
        }
    };
    split(1, 1, w - 2, h - 2);
    const N = lv.rooms.length;
    if (N < 6) return null;

    // --- candidate doorways between neighbouring rooms
    const cand: Record<string, { a: number; b: number; spots: { x: number; y: number; v: boolean }[] }> = {};
    const add = (a: number, b: number, x: number, y: number, v: boolean) => {
        const lo = Math.min(a, b), hi = Math.max(a, b), k = lo + '_' + hi;
        (cand[k] = cand[k] || { a: lo, b: hi, spots: [] }).spots.push({ x, y, v });
    };
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        if (lv.tile(x, y) !== T.WALL) continue;
        const L = lv.roomAt[lv.idx(x - 1, y)], R = lv.roomAt[lv.idx(x + 1, y)], D = lv.roomAt[lv.idx(x, y - 1)], U = lv.roomAt[lv.idx(x, y + 1)];
        if (L >= 0 && R >= 0 && L !== R && D < 0 && U < 0) add(L, R, x, y, true);
        else if (D >= 0 && U >= 0 && D !== U && L < 0 && R < 0) add(D, U, x, y, false);
    }
    const parent = lv.rooms.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const extra: string[] = [];
    const carve = (k: string) => {
        const e = cand[k], sp = pick(r, e.spots);
        const id = lv.doors.length;
        lv.doors.push({ x: sp.x, y: sp.y, open: 0, locked: false, hard: false, vertical: sp.v, a: e.a, b: e.b });
        lv.grid[lv.idx(sp.x, sp.y)] = T.DOOR;
        lv.doorAt[lv.idx(sp.x, sp.y)] = id;
        lv.rooms[e.a].links.push(e.b);
        lv.rooms[e.b].links.push(e.a);
    };
    for (const k of shuffle(r, Object.keys(cand))) {
        const e = cand[k];
        if (find(e.a) !== find(e.b)) { parent[find(e.a)] = find(e.b); carve(k); } else extra.push(k);
    }
    for (const k of extra) if (r() < 0.5) carve(k);
    if (lv.rooms.some((q) => find(q.id) !== find(0))) return null;

    // --- start on the outer edge, vault as deep as possible
    const edge = lv.rooms.filter((q) => q.x === 1 || q.y === 1 || q.x + q.w === w - 1 || q.y + q.h === h - 1);
    const start = pick(r, edge);
    lv.startRoom = start.id;
    start.depth = 0;
    const q = [start];
    while (q.length) {
        const a = q.shift()!;
        for (const n of a.links) if (lv.rooms[n].depth < 0) { lv.rooms[n].depth = a.depth + 1; q.push(lv.rooms[n]); }
    }
    const maxD = Math.max(...lv.rooms.map((a) => a.depth));
    if (maxD < 3) return null;
    // The deepest room of a BFS tree is never a cut vertex, so sealing it keeps everything else reachable.
    const vault = pick(r, lv.rooms.filter((a) => a.depth === maxD));
    lv.vaultRoom = vault.id;
    vault.lit = c.mod !== 'blackout';
    start.lit = false;
    const others = shuffle(r, lv.rooms.filter((a) => a !== start && a !== vault));

    // --- placement helpers
    const used = new Uint8Array(w * h);
    const nearDoor = (x: number, y: number) => {
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (lv.tile(x + i, y + j) === T.DOOR) return true;
        return false;
    };
    const stillOpen = (rm: Room) => {
        let first = -1, total = 0;
        for (let j = rm.y; j < rm.y + rm.h; j++) for (let i = rm.x; i < rm.x + rm.w; i++) if (lv.tile(i, j) === T.FLOOR) { total++; if (first < 0) first = lv.idx(i, j); }
        const seen: Record<number, boolean> = { [first]: true }, st = [first];
        let n = 0;
        while (st.length) {
            const cc = st.pop()!;
            n++;
            for (const d of [1, -1, w, -w]) if (!seen[cc + d] && lv.grid[cc + d] === T.FLOOR && lv.roomAt[cc + d] === rm.id) { seen[cc + d] = true; st.push(cc + d); }
        }
        if (n !== total) return false;
        for (const it of lv.items) if (it.room === rm.id && it.solid && !hasFloor(Math.floor(it.x), Math.floor(it.y))) return false;
        return true;
    };
    const hasFloor = (x: number, y: number) => lv.tile(x + 1, y) === T.FLOOR || lv.tile(x - 1, y) === T.FLOOR || lv.tile(x, y + 1) === T.FLOOR || lv.tile(x, y - 1) === T.FLOOR;
    const onWall = (x: number, y: number): number => {
        if (lv.tile(x, y + 1) === T.WALL) return -Math.PI / 2;
        if (lv.tile(x - 1, y) === T.WALL) return 0;
        if (lv.tile(x + 1, y) === T.WALL) return Math.PI;
        if (lv.tile(x, y - 1) === T.WALL) return Math.PI / 2;
        return 99;
    };
    const freeTile = (rm: Room, wall: boolean, clearDoor = true): { x: number; y: number } | null => {
        for (let k = 0; k < 60; k++) {
            const x = irand(r, rm.x, rm.x + rm.w - 1), y = irand(r, rm.y, rm.y + rm.h - 1);
            if (lv.tile(x, y) !== T.FLOOR || used[lv.idx(x, y)] || (clearDoor && nearDoor(x, y))) continue;
            if (wall && onWall(x, y) === 99) continue;
            return { x, y };
        }
        return null;
    };
    const place = (type: ItemType, rm: Room, need: number, solid: number, wall: boolean): Item | null => {
        for (let k = 0; k < 14; k++) {
            const p = freeTile(rm, wall);
            if (!p) return null;
            const it: Item = { type, x: p.x + 0.5, y: p.y + 0.5, need, progress: 0, done: false, room: rm.id, link: -1, solid: solid !== T.FLOOR, face: wall ? onWall(p.x, p.y) : -Math.PI / 2 };
            if (solid !== T.FLOOR) {
                lv.grid[lv.idx(p.x, p.y)] = solid;
                lv.items.push(it);
                if (!stillOpen(rm)) { lv.items.pop(); lv.grid[lv.idx(p.x, p.y)] = T.FLOOR; continue; }
            } else lv.items.push(it);
            used[lv.idx(p.x, p.y)] = 1;
            return it;
        }
        return null;
    };

    // --- exit: a spot in the start room, away from doors
    const ex = freeTile(start, true);
    if (!ex) return null;
    lv.exitX = ex.x + 0.5;
    lv.exitY = ex.y + 0.5;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (lv.tile(ex.x + i, ex.y + j) === T.FLOOR) used[lv.idx(ex.x + i, ex.y + j)] = 1;

    // --- objective
    if (c.objective === 'artifacts') {
        const spots = [vault].concat(others.filter((a) => a.depth >= 2)).slice(0, 3);
        if (spots.length < 3) return null;
        for (const rm of spots) if (!place('artifact', rm, 1.4, T.LOW, false)) return null;
    } else {
        if (!place('safe', vault, c.objective === 'hack' ? 2.6 : 3.8, T.TALL, true)) return null;
        if (c.objective === 'hack') {
            const spots = others.filter((a) => a.depth >= 1).slice(0, c.stage >= 7 ? 3 : 2);
            for (const rm of spots) if (!place('terminal', rm, 2.4, T.LOW, true)) return null;
        }
    }
    for (const d of lv.doors) {
        if (d.a === vault.id || d.b === vault.id) { d.locked = true; d.hard = c.objective === 'hack'; }
    }

    // --- props
    const anchor = others.slice();
    for (const rm of shuffle(r, anchor.slice())) if (r() < 0.6) place('locker', rm, 0, T.TALL, true);
    if (others.length) place('panel', pick(r, others), 1.8, T.TALL, true);
    if (others.length > 3) {
        const a = place('vent', others[0], 0, T.FLOOR, true), b = place('vent', others[others.length - 1], 0, T.FLOOR, true);
        if (a && b) { a.link = lv.items.indexOf(b); b.link = lv.items.indexOf(a); } else {
            const lone = a || b;
            if (lone) lv.items.splice(lv.items.indexOf(lone), 1);
        }
    }
    for (const rm of lv.rooms) if (rm.lit && r() < 0.75) place('switch', rm, 0, T.FLOOR, true);
    for (const rm of lv.rooms) {
        const tries = Math.floor((rm.w * rm.h) / 7);
        for (let k = 0; k < tries; k++) {
            const fw = r() < 0.4 ? 2 : 1, fh = fw === 1 && r() < 0.4 ? 2 : r() < 0.25 ? 2 : 1;
            const x = irand(r, rm.x, rm.x + rm.w - fw), y = irand(r, rm.y, rm.y + rm.h - fh);
            const tall = r() < 0.55;
            let ok = true;
            for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) if (lv.tile(x + i, y + j) !== T.FLOOR || used[lv.idx(x + i, y + j)] || nearDoor(x + i, y + j)) ok = false;
            // Keep the lamp clear so rooms do not go dark by accident.
            if (tall && rm.lampX >= x && rm.lampX <= x + fw && rm.lampY >= y && rm.lampY <= y + fh) ok = false;
            if (!ok) continue;
            const set = (v: number) => { for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) lv.grid[lv.idx(x + i, y + j)] = v; };
            set(tall ? T.TALL : T.LOW);
            if (!stillOpen(rm)) { set(T.FLOOR); continue; }
            lv.props.push({ x, y, w: fw, h: fh, tall, style: Math.floor(r() * 4) });
        }
    }

    // --- loot and pickups
    const mult = (c.mod === 'vip' ? 1.8 : 1) * (c.mod === 'skeleton' ? 0.8 : 1);
    for (const rm of lv.rooms) {
        const n = rm === start ? 0 : rm === vault ? 4 : irand(r, 1, 3);
        for (let k = 0; k < n; k++) {
            const p = freeTile(rm, false, false);
            if (!p) continue;
            used[lv.idx(p.x, p.y)] = 1;
            const kind = r() < 0.55 ? 0 : r() < 0.6 ? 1 : 2;
            lv.loot.push({ x: p.x + 0.5, y: p.y + 0.5, value: Math.round((irand(r, 2, 4) * 5 + c.stage * 4) * (1 + kind * 0.9) * mult), kind, taken: false });
        }
    }
    const drop = (type: Pickup['type'], rm: Room) => {
        const p = freeTile(rm, false);
        if (p) { used[lv.idx(p.x, p.y)] = 1; lv.pickups.push({ x: p.x + 0.5, y: p.y + 0.5, type, taken: false }); }
    };
    if (c.objective !== 'hack' && others.length) drop('card', pick(r, others));
    if (r() < 0.8 && others.length) drop('gadget', pick(r, others));
    if (r() < 0.14 + s * 0.02 && others.length) drop('heart', pick(r, others));
    for (const rm of others) if (r() < 0.22) for (let k = 0; k < 4; k++) { const p = freeTile(rm, false, false); if (p) lv.glass[lv.idx(p.x, p.y)] = 1; }

    // --- security
    const secure = c.mod === 'lockdown' ? 2 : 1;
    let cams = Math.min(others.length, Math.floor(0.6 + s * 0.55) * secure + (c.mod === 'lockdown' ? 1 : 0));
    for (const rm of [vault].concat(others)) {
        if (cams <= 0) break;
        if (rm.w < 4 || rm.h < 4 || rm.depth < 2) continue;
        const cx = r() < 0.5 ? 0 : 1, cy = r() < 0.5 ? 0 : 1;
        const x = cx ? rm.x + rm.w - 0.15 : rm.x + 0.15, y = cy ? rm.y + rm.h - 0.15 : rm.y + 0.15;
        if (lv.tile(Math.floor(x), Math.floor(y)) === T.TALL) continue;
        const base = Math.atan2(rm.y + rm.h / 2 - y, rm.x + rm.w / 2 - x);
        lv.cams.push({ x, y, base, sweep: 0.55, t: r() * 6, speed: 0.75 + r() * 0.35, ang: base, range: 5.6, half: 0.36, meter: 0, off: 0 });
        cams--;
    }
    let beams = s < 1 ? 0 : Math.min(7, Math.floor(s * 0.7 + 0.6) * secure);
    for (const rm of shuffle(r, [vault].concat(others.slice()))) {
        if (beams <= 0) break;
        const horiz = rm.h >= rm.w;
        const line = horiz ? irand(r, rm.y + 1, rm.y + rm.h - 2) : irand(r, rm.x + 1, rm.x + rm.w - 2);
        let ok = true;
        // Beams must span the room without crossing furniture or doorways.
        for (let k = 0; k < (horiz ? rm.w : rm.h); k++) if (lv.tile(horiz ? rm.x + k : line, horiz ? line : rm.y + k) !== T.FLOOR) ok = false;
        if (lv.tile(horiz ? rm.x - 1 : line, horiz ? line : rm.y - 1) !== T.WALL || lv.tile(horiz ? rm.x + rm.w : line, horiz ? line : rm.y + rm.h) !== T.WALL) ok = false;
        if (!ok) continue;
        const period = lerp(3.8, 3.1, s / 8);
        lv.lasers.push(horiz
            ? { x0: rm.x, y0: line + 0.5, x1: rm.x + rm.w, y1: line + 0.5, period, on: 0.56, t: r() * period, active: true }
            : { x0: line + 0.5, y0: rm.y, x1: line + 0.5, y1: rm.y + rm.h, period, on: 0.56, t: r() * period, active: true });
        beams--;
    }
    lv.computeLight();
    return lv;
}
