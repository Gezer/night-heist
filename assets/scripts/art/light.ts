import { Node } from 'cc';
import { Overlay } from '../draw';
import { Level, T } from '../level';
import { World } from '../world';
import { clamp } from '../util';

const TILE = 64, K = 6, F = 4, RAYS = 512, TAU = Math.PI * 2;
/** Colour of the dark and of the lamps in each building. */
const MOOD: Record<string, [number[], number[]]> = {
    pawn: [[0.55, 0.55, 0.85], [1, 0.87, 0.66]], mansion: [[0.53, 0.51, 0.82], [1, 0.86, 0.64]], museum: [[0.48, 0.60, 0.82], [1, 0.96, 0.84]], casino: [[0.65, 0.48, 0.97], [1, 0.8, 0.86]],
    evidence: [[0.50, 0.60, 0.87], [0.92, 0.97, 1]], bank: [[0.48, 0.59, 0.85], [1, 0.95, 0.82]], lab: [[0.40, 0.63, 0.77], [0.9, 1, 1]], reserve: [[0.58, 0.54, 0.72], [1, 0.92, 0.7]],
    jail: [[0.50, 0.60, 0.70], [1, 0.92, 0.7]], harbor: [[0.43, 0.60, 0.82], [1, 0.86, 0.64]],
};
const SEEN = 0.13, NEVER = 0.46; // fog over places seen before and not seen yet
const LIFT = 0.3, DIM = 1.3, LAMP = 1.5; // the dark is raised towards white and everything is brightened, so that phones outdoors still show the walls and the furniture
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const near = new Float32Array(RAYS + 1);
/** Distance to the first wall for every direction. */
function sweep(lv: Level, x: number, y: number, max: number) { for (let i = 0; i < RAYS; i++) { const a = (i / RAYS) * TAU - Math.PI; near[i] = lv.ray(x, y, Math.cos(a), Math.sin(a), max); } near[RAYS] = near[0]; }
const depth = (dx: number, dy: number) => near[Math.round((Math.atan2(dy, dx) + Math.PI) * (RAYS / TAU))];

interface Lamp { x0: number; y0: number; w: number; h: number; map: Float32Array; on: number; want: number; step: number; t: number; sig: number }

/** Lamps, soft shadows and dark corners, multiplied over the static scenery. */
export class LightMap {
    private out: Overlay;
    private lamps: Lamp[] = [];
    private shade: Float32Array;
    private sum: Float32Array;
    private sky: Uint8Array; // 1 in courtyards, where the moon shines
    private W: number; private H: number;

    constructor(parent: Node, private lv: Level) {
        const W = (this.W = lv.w * K), H = (this.H = lv.h * K);
        this.out = new Overlay(parent, 'light', W, H, lv.w * TILE, lv.h * TILE, true);
        this.shade = new Float32Array(W * H);
        this.sum = new Float32Array(W * H);
        this.sky = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = lv.roomAt[lv.idx((x / K) | 0, (y / K) | 0)]; if (q >= 0 && lv.rooms[q].kind === 'court') this.sky[y * W + x] = 1; }
        this.corners();
        for (const r of lv.rooms) this.lamps.push({ x0: 0, y0: 0, w: 0, h: 0, map: new Float32Array(0), on: r.lit ? 1 : 0, want: r.lit ? 1 : 0, step: 0, t: 0, sig: -1 });
        this.paint();
    }
    destroy() { this.out.destroy(); }

    /** Brightness of a room's lamp right now, 0..1. */
    level(room: number) { return this.lamps[room].on; }

    /** Darkens the floor next to walls and furniture. */
    private corners() {
        const { W, H, lv, shade } = this, R = 4;
        const a = new Float32Array(W * H), b = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = lv.tile((x / K) | 0, (y / K) | 0); a[y * W + x] = t === T.WALL ? 1 : t === T.TALL ? 0.8 : t === T.LOW ? 0.4 : 0; }
        for (let y = 0; y < H; y++) { let s = 0; for (let x = -R; x < W; x++) { if (x + R < W) s += a[y * W + x + R]; if (x - R - 1 >= 0) s -= a[y * W + x - R - 1]; if (x >= 0) b[y * W + x] = s / (R * 2 + 1); } }
        for (let x = 0; x < W; x++) { let s = 0; for (let y = -R; y < H; y++) { if (y + R < H) s += b[(y + R) * W + x]; if (y - R - 1 >= 0) s -= b[(y - R - 1) * W + x]; if (y >= 0) { const i = y * W + x, t = lv.tile((x / K) | 0, (y / K) | 0); shade[i] = t === T.FLOOR || t === T.DOOR ? 1 - 0.5 * (s / (R * 2 + 1)) : 1; } } }
    }

    /** Which doors near the lamp stand open: the light has to be cast again when this changes. */
    private sig(i: number) { const r = this.lv.rooms[i]; let s = 1; this.lv.doors.forEach((d, k) => { if (d.open >= 0.5 && Math.abs(d.x - r.lampX) < 10 && Math.abs(d.y - r.lampY) < 10) s = (s * 31 + k + 1) | 0; }); return s; }

    private cast(i: number) {
        const { W, H, lv } = this, r = lv.rooms[i], L = this.lamps[i], R = Math.max(r.w, r.h) * 0.62 + 2.4;
        L.sig = this.sig(i);
        L.x0 = clamp(Math.floor((r.lampX - R) * K), 0, W); L.y0 = clamp(Math.floor((r.lampY - R) * K), 0, H);
        L.w = clamp(Math.ceil((r.lampX + R) * K), 0, W) - L.x0; L.h = clamp(Math.ceil((r.lampY + R) * K), 0, H) - L.y0;
        L.map = new Float32Array(L.w * L.h);
        // Four points around the lamp give the shadows a soft edge.
        for (let q = 0; q < 4; q++) {
            const lx = r.lampX + (q % 2 ? 0.2 : -0.2), ly = r.lampY + (q < 2 ? 0.2 : -0.2);
            sweep(lv, lx, ly, R + 1);
            for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
                const wx = (L.x0 + x + 0.5) / K, wy = (L.y0 + y + 0.5) / K, dx = wx - lx, dy = wy - ly, d2 = dx * dx + dy * dy;
                if (d2 > R * R) continue;
                const d = Math.sqrt(d2), t = lv.tile(wx | 0, wy | 0), gap = depth(dx, dy) + (t === T.WALL || t === T.TALL || t === T.DOOR ? 1.25 : 0.06) - d;
                if (gap <= 0) continue;
                const f = 1 - d / R;
                L.map[y * L.w + x] += 0.25 * smooth(f / 0.3) * (0.62 + 0.38 * smooth(f * 1.25)) * Math.min(1, gap * 6);
            }
        }
    }

    private paint() {
        const { W, H, lv, sum, sky, shade, out } = this, D = out.data, m = MOOD[lv.theme.id] || MOOD.pawn, up = (v: number) => (v + (1 - v) * LIFT) * DIM, lamp = (v: number) => v * LAMP, A = m[0].map(up), C = m[1].map(lamp), N = [0.46, 0.62, 0.96].map(up), M = [0.86, 0.96, 1].map(lamp);
        sum.fill(0);
        for (let i = 0; i < this.lamps.length; i++) {
            const L = this.lamps[i];
            if (L.on <= 0) continue;
            if (L.sig < 0) this.cast(i);
            for (let y = 0; y < L.h; y++) { let o = (L.y0 + y) * W + L.x0, k = y * L.w; for (let x = 0; x < L.w; x++) sum[o++] += L.map[k++] * L.on; }
        }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = y * W + x, l = sum[i], q = l > 1 ? 1 : l, s = shade[i] * 127.5, o = ((H - 1 - y) * W + x) * 4;
            const u = sky[i] ? N : A, v = sky[i] ? M : C;
            D[o] = (u[0] + (v[0] - u[0]) * q) * s; D[o + 1] = (u[1] + (v[1] - u[1]) * q) * s; D[o + 2] = (u[2] + (v[2] - u[2]) * q) * s; D[o + 3] = 255;
        }
        out.upload();
    }

    /** Lamps blink on and die away in a few steps, like old tubes. Returns true when the light has changed. */
    update(dt: number, calm: boolean): boolean {
        let dirty = false;
        for (let i = 0; i < this.lamps.length; i++) {
            const L = this.lamps[i], want = this.lv.rooms[i].lit ? 1 : 0;
            if (want !== L.want) { L.want = want; L.step = 0; L.t = 0; if (want && L.sig !== this.sig(i)) L.sig = -1; }
            if (L.on === L.want && L.step === 0) continue;
            L.t -= dt;
            if (L.t > 0) continue;
            const seq = calm ? STEADY[want] : BLINK[want];
            L.on = seq[L.step++];
            L.t = 0.055;
            if (L.step >= seq.length) { L.step = 0; L.on = L.want; }
            dirty = true;
        }
        if (dirty) this.paint();
        return dirty;
    }
}
const BLINK = [[0.45, 0.12, 0], [0.7, 0.1, 0.45, 1]], STEADY = [[0], [1]];

/** Fog of war: follows the thief's line of sight smoothly and remembers what was seen. */
export class Fog {
    private out: Overlay;
    private now: Float32Array;
    private soft: Float32Array;
    private seen: Uint8Array;
    private wall: Uint8Array;
    private W: number; private H: number;
    private px = -99; private py = -99; private doors = 0; private left = 0; private skip = false; private hold = 0;

    constructor(parent: Node, private w: World) {
        const lv = w.lv, W = (this.W = lv.w * F), H = (this.H = lv.h * F);
        this.out = new Overlay(parent, 'fog', W, H, lv.w * TILE, lv.h * TILE);
        this.now = new Float32Array(W * H).fill(1);
        this.soft = new Float32Array(W * H);
        this.seen = new Uint8Array(W * H);
        this.wall = new Uint8Array(W * H);
        const D = this.out.data;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, t = lv.tile((x / F) | 0, (y / F) | 0); D[o] = 12; D[o + 1] = 14; D[o + 2] = 34; D[o + 3] = 255; this.wall[y * W + x] = t === T.WALL || t === T.TALL ? 1 : 0; }
    }
    destroy() { this.out.destroy(); }

    /** Lets the building show through, for the look round at the start. */
    lift(k: number) { this.out.fade(1 - k * 0.8); }

    /** 0 = in full view, about 0.13 = seen before, 0.46 = never seen. */
    at(x: number, y: number) { return this.now[clamp((y * F) | 0, 0, this.H - 1) * this.W + clamp((x * F) | 0, 0, this.W - 1)]; }

    update(dt: number) {
        const { w, W, H, now, soft, seen, wall } = this, lv = w.lv, p = w.p, D = this.out.data;
        let doors = 0;
        for (let i = 0; i < lv.doors.length; i++) if (lv.doors[i].open >= 0.5) doors = (doors * 31 + i + 1) | 0;
        if (Math.abs(p.x - this.px) + Math.abs(p.y - this.py) > 0.01 || doors !== this.doors) { this.px = p.x; this.py = p.y; this.doors = doors; this.left = 0.8; }
        if (this.left <= 0) return;
        this.left -= dt;
        this.hold += dt;
        // Every other frame is plenty for something this soft.
        this.skip = !this.skip;
        if (this.skip && now[0] < 1) return;
        const k = Math.min(1, this.hold * 9), R = 13, first = now[0] === 1;
        this.hold = 0;
        sweep(lv, p.x, p.y, R + 1);
        for (let y = 0; y < H; y++) {
            const dy = (y + 0.5) / F - p.y;
            for (let x = 0; x < W; x++) {
                const i = y * W + x, dx = (x + 0.5) / F - p.x, d2 = dx * dx + dy * dy;
                let g = seen[i] ? SEEN : NEVER;
                if (d2 < R * R) {
                    const d = Math.sqrt(d2), gap = d < 0.6 ? 1 : depth(dx, dy) - d + (wall[i] ? 1.3 : 0.12);
                    if (gap > 0) { const q = Math.min(1, gap * 3) * Math.min(1, (R - d) * 0.5); if (q > 0.5) seen[i] = 1; g = (seen[i] ? SEEN : NEVER) * (1 - q); }
                }
                now[i] = first ? g : now[i] + (g - now[i]) * k;
            }
        }
        // Blurred across and then down, so that the edge of sight has no steps.
        for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { const i = o + x, l = x > 0 ? now[i - 1] : now[i], r = x < W - 1 ? now[i + 1] : now[i], ll = x > 1 ? now[i - 2] : l, rr = x < W - 2 ? now[i + 2] : r; soft[i] = now[i] * 0.3 + (l + r) * 0.23 + (ll + rr) * 0.12; } }
        for (let y = 0; y < H; y++) { const row = (H - 1 - y) * W, u = y > 0 ? -W : 0, d = y < H - 1 ? W : 0, uu = y > 1 ? -2 * W : u, dd = y < H - 2 ? 2 * W : d; for (let x = 0; x < W; x++) { const i = y * W + x; D[(row + x) * 4 + 3] = (soft[i] * 0.3 + (soft[i + u] + soft[i + d]) * 0.23 + (soft[i + uu] + soft[i + dd]) * 0.12) * 255; } }
        this.out.upload();
    }
}
