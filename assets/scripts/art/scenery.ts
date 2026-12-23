import { Painter, mix } from '../draw';
import { Level, Prop, Room, T } from '../level';
import { Theme } from '../data';
import { Rng, mulberry } from '../util';
import { AddShine, Shine, dark, drawProp, lite } from './props';

const S = 64, PI = Math.PI, FACE = 32;
/** Moonlight falling through a window: a slanted patch from (x, y) along (dx, dy), w wide. */
export interface Shaft { x: number; y: number; dx: number; dy: number; w: number; side: boolean }
export interface Scenery { shines: Shine[]; shafts: Shaft[] }
const pick = (r: Rng, a: string[]) => a[Math.floor(r() * a.length)];

/** Everything that never moves: ground outside, floors, walls and furniture. */
export function drawScenery(b: Painter, lv: Level): Scenery {
    const out: Scenery = { shines: [], shafts: [] }, th = lv.theme, r = mulberry(lv.w * 97 + lv.h * 31 + lv.props.length);
    const shine: AddShine = (x, y, q, c, a, kind = 0) => { out.shines.push({ x, y, r: q, c, a, kind }); };
    outside(b, lv, th, r, shine);
    const yard = (x: number, y: number) => { const i = x >= 0 && y >= 0 && x < lv.w && y < lv.h ? lv.roomAt[lv.idx(x, y)] : -1; return i >= 0 && lv.rooms[i].kind === 'court'; };
    for (const q of lv.rooms) { if (q.kind === 'court') { court(b, q, th, r); continue; } floor(b, q, th, r, q.id === lv.vaultRoom); if (q.kind === 'hall') runner(b, q, th); else if (q.w >= 6 && q.h >= 5) rug(b, q, th, q.id === lv.vaultRoom); }
    for (const d of lv.doors) doorway(b, d.x * S, d.y * S, d.vertical, th);
    // Floor below walls that are not part of a room, for plans with open passages.
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (lv.tile(x, y) !== T.WALL && lv.tile(x, y) !== T.DOOR && lv.roomAt[lv.idx(x, y)] < 0) { b.rect(x * S, y * S, S, S, th.floorA); if ((x + y) % 2) b.rect(x * S, y * S, S, S, th.floorB); }
    walls(b, lv, th, r, shine, out.shafts, yard);
    for (let i = 0; i < lv.glass.length; i++) if (lv.glass[i]) shards(b, (i % lv.w) * S, Math.floor(i / lv.w) * S, i);
    for (const p of lv.props.slice().sort((a, q) => q.y - a.y)) if (yard(p.x, p.y)) green(b, p, th); else drawProp(b, p, th, shine);
    return out;
}

function shards(b: Painter, x: number, y: number, seed: number) {
    const r = mulberry(seed * 77 + 5);
    b.soft(x + 32, y + 32, 34, 30, '#cfefff', 0.16, 0.1);
    for (let k = 0; k < 11; k++) { const px = x + 7 + r() * 48, py = y + 7 + r() * 48, a = r() * 6, l = 4 + r() * 8; b.poly([px, py, px + Math.cos(a) * l, py + Math.sin(a) * l, px + Math.cos(a + 1.1) * l * 0.7, py + Math.sin(a + 1.1) * l * 0.7], k % 3 ? '#c4ecff' : '#ffffff', k % 3 ? 0.7 : 0.95); }
}

function doorway(b: Painter, x: number, y: number, v: boolean, th: Theme) {
    b.rect(x, y, S, S, dark(th.floorA, 0.3));
    if (v) { b.rect(x + 12, y, S - 24, S, dark(th.floorA, 0.12)); for (const q of [12, S - 14]) b.rect(x + q, y, 2, S, th.trim, 0.6); } else { b.rect(x, y + 12, S, S - 24, dark(th.floorA, 0.12)); for (const q of [12, S - 14]) b.rect(x, y + q, S, 2, th.trim, 0.6); }
}

// ---------------------------------------------------------------- floors
function floor(b: Painter, q: Room, th: Theme, r: Rng, vault: boolean) {
    const X = q.x * S, Y = q.y * S, W = q.w * S, H = q.h * S, base = vault ? mix(th.floorA, th.accent, 0.12) : q.id % 3 === 0 ? dark(th.floorA, 0.1) : th.floorA, alt = mix(base, th.floorB, 0.8);
    b.rect(X, Y, W, H, base);
    const tiles = (f: (x: number, y: number, i: number, j: number) => void) => { for (let j = 0; j < q.h; j++) for (let i = 0; i < q.w; i++) f(X + i * S, Y + j * S, i, j); };
    const stain = (n: number, c: string, a: number) => { for (let k = 0; k < n; k++) b.soft(X + 40 + r() * (W - 80), Y + 40 + r() * (H - 80), 20 + r() * 34, 14 + r() * 26, c, a, 0.3); };
    const crack = () => { let x = X + 20 + r() * (W - 60), y = Y + 20 + r() * (H - 60), a = r() * 6; for (let k = 0; k < 4; k++) { const u = x + Math.cos(a) * 13, v = y + Math.sin(a) * 13; b.line(x, y, u, v, 1.6, '#000000', 0.3); x = u; y = v; a += (r() - 0.5) * 1.6; } };
    switch (th.id) {
    case 'pawn': case 'harbor': {
        // Long boards
        const h = th.id === 'pawn' ? 16 : 21.33, n = Math.round(H / h);
        for (let j = 0; j < n; j++) { let x = X - r() * 90; while (x < X + W) { const w = 90 + r() * 90, a = Math.max(x, X), e = Math.min(x + w, X + W); if (e > a) { b.rect(a, Y + j * h, e - a, h, r() < 0.5 ? lite(base, r() * 0.07) : dark(base, r() * 0.14)); b.rect(e - 1.5, Y + j * h, 1.5, h, '#000000', 0.28); if (th.id === 'harbor') for (const u of [a + 4, e - 7]) b.circle(u, Y + j * h + h / 2, 1.6, '#000000', 0.35); } x += w; } b.rect(X, Y + j * h, W, 1.5, '#000000', 0.26); }
        stain(1 + Math.floor(q.w * q.h / 26), th.id === 'pawn' ? '#1c0f0a' : '#9fd4e8', th.id === 'pawn' ? 0.2 : 0.13);
        break;
    }
    case 'mansion':
        // Basket parquet
        tiles((x, y, i, j) => { for (let k = 0; k < 4; k++) { const u = x + (k % 2) * 32, v = y + (k >> 1) * 32, c = (k + (k >> 1)) % 2 === 0; b.rect(u, v, 32, 32, c ? lite(base, 0.03 + r() * 0.05) : dark(base, 0.05 + r() * 0.08)); for (let l = 1; l < 3; l++) if (c) b.rect(u, v + l * 10.7, 32, 1.2, '#000000', 0.2); else b.rect(u + l * 10.7, v, 1.2, 32, '#000000', 0.2); } void i; void j; });
        break;
    case 'museum': case 'bank':
        tiles((x, y, i, j) => {
            const c = (i + j) % 2 ? base : th.id === 'bank' ? dark(alt, 0.16) : alt;
            b.rect(x, y, S, S, r() < 0.5 ? c : lite(c, 0.04));
            if (r() < 0.45) { let u = x + r() * 30, v = y + 6; for (let k = 0; k < 3; k++) { const u1 = Math.min(x + 60, u + 4 + r() * 18), v1 = v + 10 + r() * 8; b.line(u, v, u1, v1, 1.3, '#ffffff', 0.13); u = u1; v = v1; } }
            b.rect(x, y, S, 1.4, '#000000', 0.2); b.rect(x, y, 1.4, S, '#000000', 0.2); b.rect(x, y + S - 1.5, S, 1.5, '#ffffff', 0.1);
            if (i && j) b.poly([x - 6, y, x, y - 6, x + 6, y, x, y + 6], th.id === 'bank' ? th.trim : '#4a545c', 0.8);
        });
        break;
    case 'casino':
        // Loud carpet
        tiles((x, y, i, j) => { const c = x + 32, d = y + 32; b.poly([c - 32, d, c, d - 32, c + 32, d, c, d + 32], alt); b.poly([c - 19, d, c, d - 19, c + 19, d, c, d + 19], mix(base, th.accent, 0.2)); b.poly([c - 9, d, c, d - 9, c + 9, d, c, d + 9], (i + j) % 2 ? th.trim : '#5a48b8', 0.55); b.circle(x, y, 4.5, th.trim, i && j ? 0.55 : 0); b.ring(x, y, 11, 1.6, '#5a48b8', i && j ? 0.5 : 0); });
        break;
    case 'lab':
        tiles((x, y, i, j) => { b.round(x + 1.5, y + 1.5, S - 3, S - 3, 5, (i * 3 + j * 5) % 7 === 0 ? dark(base, 0.12) : (i + j) % 2 ? lite(base, 0.07) : base); if ((i * 7 + j * 11) % 23 === 5) { for (let k = 0; k < 5; k++) b.round(x + 14, y + 13 + k * 8, 36, 4, 2, '#1a2c34', 0.6); } });
        for (const y of [Y + 14, Y + H - 17]) b.rect(X + 12, y, W - 24, 3, th.accent, 0.55);
        break;
    case 'evidence':
        tiles((x, y, i, j) => { b.rect(x, y, S, S, (i + j) % 2 ? alt : lite(base, 0.04)); for (let k = 0; k < 4; k++) b.rect(x + r() * 60, y + r() * 60, 3, 3, k % 2 ? '#ffffff' : '#000000', 0.1); b.rect(x, y, S, 1.2, '#000000', 0.16); b.rect(x, y, 1.2, S, '#000000', 0.16); });
        b.frame(X + 15, Y + 15, W - 30, H - 30, 4, 5, th.accent, 0.4);
        break;
    case 'reserve':
        tiles((x, y, i, j) => { b.rect(x, y, S, S, (i + j) % 2 ? dark(base, 0.16) : dark(base, 0.06)); for (let k = 0; k < 3; k++) b.circle(x + 6 + r() * 52, y + 6 + r() * 52, 1.4, '#ffffff', 0.16); if (i % 2 === 0) b.rect(x - 1, y, 2, S, th.trim, 0.5); if (j % 2 === 0) b.rect(x, y - 1, S, 2, th.trim, 0.5); });
        break;
    default: // jail: concrete slabs
        tiles((x, y, i, j) => { if (i % 2 === 0 && j % 2 === 0) { const w = Math.min(2, q.w - i) * S, h = Math.min(2, q.h - j) * S; b.rect(x, y, w, h, r() < 0.5 ? lite(base, r() * 0.06) : dark(base, r() * 0.12)); b.rect(x, y, w, 2.5, '#000000', 0.26); b.rect(x, y, 2.5, h, '#000000', 0.26); b.rect(x, y + h - 1.5, w, 1.5, '#ffffff', 0.08); } });
        stain(1 + Math.floor(q.w * q.h / 22), '#0c1412', 0.24); crack(); crack();
        b.rect(X + 16, Y + 12, W - 32, 5, '#e0b83c', 0.5); b.rect(X + 16, Y + H - 17, W - 32, 5, '#e0b83c', 0.5);
    }
    if (vault) { b.frame(X + 7, Y + 7, W - 14, H - 14, 4, 4, '#ffd45e', 0.7); b.frame(X + 14, Y + 14, W - 28, H - 28, 3, 1.6, '#ffd45e', 0.5); }
}

/** Centre piece of larger rooms. */
function rug(b: Painter, q: Room, th: Theme, vault: boolean) {
    const cx = (q.x + q.w / 2) * S, cy = (q.y + q.h / 2) * S, w = (q.w - 3) * S, h = (q.h - 2.8) * S, x = cx - w / 2, y = cy - h / 2, R = Math.min(w, h) / 2, gold = '#ffd45e';
    if (vault || th.id === 'reserve') { b.ring(cx, cy, R, 5, gold, 0.6); b.ring(cx, cy, R - 10, 2, gold, 0.5); for (let i = 0; i < 12; i++) { const a = i * PI / 6; b.poly([cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14), cx + Math.cos(a + 0.13) * R * 0.42, cy + Math.sin(a + 0.13) * R * 0.42, cx + Math.cos(a - 0.13) * R * 0.42, cy + Math.sin(a - 0.13) * R * 0.42], gold, 0.28); } b.poly([cx - R * 0.3, cy + 5, cx - R * 0.16, cy + R * 0.22, cx + R * 0.16, cy + R * 0.22, cx + R * 0.3, cy + 5, cx, cy - R * 0.32], gold, 0.4); return; }
    switch (th.id) {
    case 'mansion': case 'pawn': {
        const c = th.id === 'mansion' ? ['#7e1f35', '#2f4a72', '#3f5a3a'][q.id % 3] : ['#5a4a6a', '#6a3a34', '#3a5258'][q.id % 3], t = th.id === 'mansion' ? '#e8c070' : '#c8b08a';
        b.softRect(x + 2, y - 2, w - 4, h - 2, 6, '#000000', 0.35);
        for (let k = 0; k < h / 9; k++) for (const u of [x - 6, x + w]) b.rect(u, y + 2 + k * 9, 6, 3, t, 0.8);
        b.round(x, y, w, h, 3, dark(c, 0.15)); b.frame(x + 6, y + 6, w - 12, h - 12, 2, 4, t, 0.85); b.round(x + 13, y + 13, w - 26, h - 26, 2, c); b.frame(x + 19, y + 19, w - 38, h - 38, 2, 1.6, t, 0.6);
        for (let k = 0; k <= Math.floor((w - 60) / 32); k++) for (const v of [y + 28, y + h - 28]) b.poly([x + 34 + k * 32 - 7, v, x + 34 + k * 32, v - 5, x + 34 + k * 32 + 7, v, x + 34 + k * 32, v + 5], t, 0.5);
        for (const s of [1, 0.72, 0.42]) b.poly([cx - R * s, cy, cx, cy - R * 0.62 * s, cx + R * s, cy, cx, cy + R * 0.62 * s], s === 0.72 ? dark(c, 0.25) : t, s === 0.72 ? 1 : 0.55);
        break;
    }
    case 'museum': b.circle(cx, cy, R, '#5c666c', 0.55); b.ring(cx, cy, R, 4, th.trim, 0.8); b.ring(cx, cy, R * 0.72, 2, th.trim, 0.7); for (let i = 0; i < 8; i++) { const a = i * PI / 4, l = i % 2 ? R * 0.5 : R * 0.92; b.poly([cx + Math.cos(a) * l, cy + Math.sin(a) * l, cx + Math.cos(a + 0.6) * R * 0.18, cy + Math.sin(a + 0.6) * R * 0.18, cx, cy, cx + Math.cos(a - 0.6) * R * 0.18, cy + Math.sin(a - 0.6) * R * 0.18], i % 2 ? th.accent : th.trim, 0.6); } break;
    case 'casino': b.circle(cx, cy, R, '#2b1250', 0.8); b.ring(cx, cy, R - 4, 5, th.trim, 0.9); b.ring(cx, cy, R - 13, 2, th.accent, 0.9); b.circle(cx - R * 0.17, cy - R * 0.05, R * 0.21, th.accent, 0.85); b.circle(cx + R * 0.17, cy - R * 0.05, R * 0.21, th.accent, 0.85); b.poly([cx - R * 0.36, cy + R * 0.02, cx, cy + R * 0.5, cx + R * 0.36, cy + R * 0.02], th.accent, 0.85); b.poly([cx, cy, cx - R * 0.13, cy - R * 0.42, cx + R * 0.13, cy - R * 0.42], th.accent, 0.85); break;
    case 'bank': b.ring(cx, cy, R, 5, th.trim, 0.85); b.ring(cx, cy, R * 0.8, 2, th.trim, 0.7); b.circle(cx, cy, R * 0.6, '#2f4a68', 0.55); for (let i = 0; i < 5; i++) { const a = PI / 2 + i * PI * 0.4; b.poly([cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, cx + Math.cos(a + 0.63) * R * 0.2, cy + Math.sin(a + 0.63) * R * 0.2, cx, cy, cx + Math.cos(a - 0.63) * R * 0.2, cy + Math.sin(a - 0.63) * R * 0.2], th.trim, 0.8); } break;
    case 'evidence': { const p: number[] = []; for (let i = 0; i < 7; i++) p.push(cx + Math.cos(PI / 2 + i * PI * 2 / 7) * R * 0.9, cy + Math.sin(PI / 2 + i * PI * 2 / 7) * R * 0.9); b.poly(p, '#2f4c8c', 0.55); b.ring(cx, cy, R * 0.6, 4, th.trim, 0.7); b.circle(cx, cy, R * 0.3, th.trim, 0.45); break; }
    case 'lab': b.ring(cx, cy, R, 5, th.accent, 0.5); b.circle(cx, cy, R - 9, '#5c7480', 0.6); for (let i = 0; i < 6; i++) b.arc(cx, cy, R * 0.72, i * PI / 3 + 0.12, (i + 1) * PI / 3 - 0.12, 5, th.accent, 0.4); break;
    case 'harbor': for (let i = 0; i < 6; i++) { const q0 = i % 2 ? '#e8b83c' : '#22262a'; b.rect(x + i * w / 6, y, w / 6, 8, q0, 0.6); b.rect(x + i * w / 6, y + h - 8, w / 6, 8, q0, 0.6); } b.frame(x, y, w, h, 2, 3, '#e8b83c', 0.6); break;
    case 'jail': b.ring(cx, cy, 20, 4, '#2a3230', 0.8); b.circle(cx, cy, 17, '#1a2120', 0.8); for (let i = -2; i < 3; i++) b.rect(cx + i * 6 - 1.2, cy - 14, 2.4, 28, '#5a6664'); b.frame(x, y, w, h, 3, 4, '#f0f0e0', 0.22); break;
    }
}

/** Strip of carpet along a corridor. */
function runner(b: Painter, q: Room, th: Theme) {
    const wide = q.w >= q.h, L = (wide ? q.w : q.h) * S - 40, m = (wide ? q.h : q.w) * S;
    if (m < 2 * S || L < 3 * S || th.id === 'harbor' || th.id === 'jail' || th.id === 'lab') return;
    const w = Math.min(m - 44, 92), c = { pawn: '#5a3a3e', mansion: '#7e1f35', museum: '#3a5a78', casino: '#3a1a6a', evidence: '#2c3f70', bank: '#2f4a68', reserve: '#6a2030' }[th.id] || '#4a4a5a', cx = (q.x + q.w / 2) * S, cy = (q.y + q.h / 2) * S;
    const box = (l: number, k: number, d: string, a: number) => (wide ? b.rect(cx - l / 2, cy - k / 2, l, k, d, a) : b.rect(cx - k / 2, cy - l / 2, k, l, d, a));
    box(L + 4, w + 4, '#000000', 0.3); box(L, w, dark(c, 0.12), 1); box(L - 10, w - 12, th.trim, 0.75); box(L - 14, w - 18, c, 1);
    for (let i = 0; i < Math.floor((L - 60) / 64); i++) { const u = (i - (Math.floor((L - 60) / 64) - 1) / 2) * 64, x = wide ? cx + u : cx, y = wide ? cy : cy + u; b.poly([x - 12, y, x, y - 12, x + 12, y, x, y + 12], th.trim, 0.4); b.poly([x - 6, y, x, y - 6, x + 6, y, x, y + 6], c); }
}

// ---------------------------------------------------------------- courtyards, open to the sky
const STONE: Record<string, string> = { pawn: '#5a6070', mansion: '#6c7568', museum: '#75808a', casino: '#5e5280', evidence: '#5c6880', bank: '#6c7888', lab: '#5a7884', reserve: '#77705e', jail: '#646e68', harbor: '#5a6a74' };
const LEAF = ['#1f5238', '#2a6a44', '#3a8450', '#57a35c'];
function court(b: Painter, q: Room, th: Theme, r: Rng) {
    const X = q.x * S, Y = q.y * S, W = q.w * S, H = q.h * S, c = STONE[th.id] || STONE.pawn, g = th.id === 'jail' || th.id === 'harbor' ? '#48584a' : '#2f5a3e', e = Math.min(q.w, q.h) >= 5 ? 46 : 18;
    b.rect(X, Y, W, H, g);
    for (let i = 0; i < q.w * q.h * 3; i++) { const x = X + 6 + r() * (W - 12), y = Y + 4 + r() * (H - 14); b.limb(x, y, x + 3, y + 8, 2, lite(g, 0.08 + r() * 0.16), 0.8); }
    for (let i = 0; i < q.w + q.h; i++) { const s = r() < 0.5, x = s ? X + r() * W : X + (r() < 0.5 ? 14 : W - 14), y = s ? Y + (r() < 0.5 ? 14 : H - 14) : Y + r() * H; b.circle(x, y, 3, pick(r, ['#ffd0e0', '#fff2b0', '#c8d8ff']), 0.75); }
    // Uneven paving with moss in the joints
    b.round(X + e - 4, Y + e - 4, W - e * 2 + 8, H - e * 2 + 8, 14, dark(c, 0.5));
    const n = Math.max(1, Math.round((H - e * 2) / 34)), h = (H - e * 2) / n;
    for (let j = 0; j < n; j++) { let x = X + e; const y = Y + e + j * h; while (x < X + W - e - 2) { let w = 34 + r() * 40; if (X + W - e - x - w < 26) w = X + W - e - x; const k = r() < 0.5 ? lite(c, r() * 0.09) : dark(c, r() * 0.14); b.round(x + 1.5, y + 1.5, w - 3, h - 3, 6, k); b.rect(x + 6, y + h - 4.5, w - 12, 1.6, '#ffffff', 0.13); if (r() < 0.12) b.soft(x + w / 2, y + 4, 15, 8, '#4a7a4a', 0.55, 0.2); x += w; } }
    if (r() < 0.7) { const x = X + W * (0.3 + r() * 0.4), y = Y + H * (0.3 + r() * 0.4); b.soft(x, y, 52, 28, '#9cc8ff', 0.3, 0.6); b.soft(x + 10, y + 6, 24, 9, '#ffffff', 0.25, 0.3); } // puddle
}
function ivy(b: Painter, X: number, Y: number, r: Rng) { for (let i = 0; i < 4; i++) { const x = X + 6 + r() * 52, l = 12 + r() * 20; for (let y = Y + FACE + 4; y > Y + FACE - l; y -= 6) b.ellipse(x + (r() - 0.5) * 9, y, 5.4, 4.2, LEAF[1 + Math.floor(r() * 3)]); } }
/** Hedges, flower beds and trees take the place of furniture. Tall ones hide the view, low ones do not. */
function green(b: Painter, p: Prop, th: Theme) {
    const x = p.x * S + 4, y = p.y * S + 4, w = p.w * S - 8, h = p.h * S - 8, r = mulberry(p.x * 91 + p.y * 53 + p.style), crate = th.id === 'jail' || th.id === 'harbor' || th.id === 'evidence', pot = crate ? '#6a7480' : th.id === 'casino' ? '#6a4a9a' : '#a8704e';
    b.softRect(x - 4, y - 12, w + 10, h + 8, 12, '#000000', 0.5);
    // Clumps of leaves, dark at the rim and lighter towards the moon
    const leaves = (cx: number, cy: number, R: number, up: number) => {
        const rim = Math.round(9 + R / 9); for (let i = 0; i < rim; i++) { const a = i / rim * PI * 2; b.circle(cx + Math.cos(a) * R * 0.74, cy + up + Math.sin(a) * R * 0.74, R * (0.26 + r() * 0.07), LEAF[0]); }
        b.circle(cx, cy + up, R * 0.8, LEAF[0]);
        const n = Math.round(R * 0.9); for (let i = 0; i < n; i++) { const k = i / n, a = r() * PI * 2, d = Math.sqrt(r()) * R * (0.84 - k * 0.34), q = R * (0.12 + r() * 0.1) + 2, u = cx + Math.cos(a) * d - R * 0.14 * k, v = cy + up + Math.sin(a) * d + R * 0.18 * k; b.circle(u + 1.5, v - 2.5, q, LEAF[0], 0.55); b.circle(u, v, q, LEAF[k < 0.45 ? 1 : k < 0.82 ? 2 : 3]); }
    };
    if (p.tall) {
        if (p.w === p.h) { b.round(x, y - 4, w, h, 9, '#10131c'); b.round(x + 3, y, w - 6, h - 7, 7, pot); b.rect(x + 6, y + 6, w - 12, h - 18, '#2c2018'); b.soft(x + w / 2, y + h / 2, w * 0.62, h * 0.62, '#0c1a14', 0.8, 0.8); leaves(x + w / 2, y + h / 2, w * 0.6, 7); return; }
        // Clipped hedge
        b.round(x, y - 5, w, h + 9, 11, '#0d1a16'); b.round(x + 2, y - 3, w - 4, h, 9, LEAF[0]); b.round(x + 2, y + 8, w - 4, h - 6, 9, LEAF[1]);
        for (let i = 0; i < w * h / 130; i++) b.ellipse(x + 8 + r() * (w - 16), y + 14 + r() * (h - 20), 4.4, 3.4, r() < 0.5 ? LEAF[2] : LEAF[3], 0.8);
        b.rect(x + 9, y + h - 1.5, w - 18, 2, '#a0e0a0', 0.35);
    } else {
        // Flower bed with a kerb
        b.round(x, y - 3, w, h + 2, 8, '#10131c'); b.round(x + 2, y - 1, w - 4, h - 2, 7, dark(pot, 0.35)); b.round(x + 2, y + 5, w - 4, h - 8, 7, lite(pot, 0.12)); b.round(x + 8, y + 11, w - 16, h - 20, 5, '#2a2a20');
        const F = [['#ff8ab0', '#ffd0e0'], ['#ffd45e', '#fff2b0'], ['#a8a0ff', '#e0dcff'], ['#ff9a5a', '#ffd8b0']][p.style % 4];
        for (let i = 0; i < w * h / 150; i++) { const u = x + 14 + r() * (w - 28), v = y + 15 + r() * (h - 28); b.circle(u, v, 6, LEAF[1 + i % 3]); if (i % 2) { b.circle(u + 1, v + 2, 4, F[0]); b.circle(u + 1, v + 2.6, 1.7, F[1]); } }
    }
}

// ---------------------------------------------------------------- walls
function walls(b: Painter, lv: Level, th: Theme, r: Rng, shine: AddShine, shafts: Shaft[], yard: (x: number, y: number) => boolean) {
    const open = (x: number, y: number) => x >= 0 && y >= 0 && x < lv.w && y < lv.h && lv.tile(x, y) !== T.WALL, top = th.wall, hi = lite(mix(top, th.wallFace, 0.35), 0.03);
    for (let y = 0; y < lv.h; y++) {
        // Runs keep the mesh small and free of seams.
        for (let x = 0; x < lv.w; x++) { if (open(x, y)) continue; let n = 1; while (x + n < lv.w && !open(x + n, y)) n++; b.rect(x * S, y * S, n * S, S, top); x += n - 1; }
    }
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
        if (open(x, y)) continue;
        const X = x * S, Y = y * S, front = open(x, y - 1);
        // Raised middle strip of the wall top
        b.rect(X + (open(x - 1, y) ? 12 : 0), Y + (front ? FACE + 9 : open(x, y - 1) ? 12 : 0), S - (open(x - 1, y) ? 12 : 0) - (open(x + 1, y) ? 12 : 0), S - (front ? FACE + 9 : 0) - (open(x, y + 1) ? 12 : 0), hi, 0.55);
        if (open(x, y + 1)) b.rect(X, Y + S - 4, S, 4, th.trim, 0.55);
        if (open(x + 1, y)) b.rect(X + S - 4, Y, 4, S, th.trim, 0.5);
        if (open(x - 1, y)) b.rect(X, Y, 4, S, th.trim, 0.5);
        if (front) { face(b, X, Y, x, y, th, r, shine); if (yard(x, y - 1) && (x * 5 + y) % 3) ivy(b, X, Y, r); }
    }
    // Windows on the outer walls
    const glassy = th.id !== 'jail';
    for (let x = 1; x < lv.w - 1; x++) if (open(x, lv.h - 2) && lv.tile(x, lv.h - 2) === T.FLOOR && x % 4 === 2 && !yard(x, lv.h - 2)) { pane(b, x * S + 6, (lv.h - 1) * S + 5, S - 12, 23, glassy); shafts.push({ x: (x + 0.5) * S, y: (lv.h - 1) * S, dx: 0.42, dy: -1, w: 50, side: false }); }
    for (let y = 2; y < lv.h - 2; y++) if (open(1, y) && lv.tile(1, y) === T.FLOOR && y % 4 === 2 && !yard(1, y)) { b.rect(8, y * S + 6, S - 12, S - 12, '#0b1424'); b.rect(12, y * S + 10, S - 18, S - 20, '#5f8ec0', 0.55); b.rect(12, y * S + 30, S - 18, 3, dark(th.trim, 0.3)); shafts.push({ x: S, y: (y + 0.5) * S, dx: 1, dy: -0.42, w: 46, side: true }); }
}

function pane(b: Painter, x: number, y: number, w: number, h: number, glassy: boolean) {
    b.rect(x - 2, y - 2, w + 4, h + 4, '#0b101c'); b.fade(x, y, w, h, '#4a78b0', 1, 1); b.fade(x, y, w, h, '#cfe6ff', 0, 0.55);
    if (glassy) { b.rect(x + w / 2 - 1.5, y, 3, h, '#141a28'); b.rect(x, y + h / 2 - 1, w, 2.4, '#141a28'); b.poly([x + 5, y + 2, x + 11, y + 2, x + 18, y + h - 2, x + 12, y + h - 2], '#ffffff', 0.3); } else for (let i = 0; i < 6; i++) b.rect(x + 3 + i * (w - 6) / 5, y, 2.6, h, '#1c2426');
    b.rect(x - 4, y - 5, w + 8, 4, '#c8d0dc', 0.7);
}

/** Front of a wall that looks down onto a floor. */
function face(b: Painter, X: number, Y: number, x: number, y: number, th: Theme, r: Rng, shine: AddShine) {
    const c = th.wallFace, H = FACE, k = (x * 7 + y * 13) % 12;
    b.rect(X, Y, S, H, c); b.fade(X, Y, S, H, '#000000', 0.42, 0);
    const picture = (w: number, h: number, a: string, d: string) => { const u = X + 32 - w / 2, v = Y + 9; b.rect(u - 3, v - 3, w + 6, h + 6, th.trim); b.rect(u, v, w, h, a); b.poly([u, v, u + w * 0.45, v + h * 0.7, u + w, v], d); b.circle(u + w * 0.75, v + h * 0.72, 2.6, '#fff2c0'); };
    switch (th.id) {
    case 'pawn': for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) if (r() < 0.6) b.rect(X + i * 22 + (j % 2) * 9, Y + 2 + j * 7.5, 18, 5.6, r() < 0.5 ? lite(c, 0.09) : '#6a4048', 0.55); if (k === 4) picture(22, 15, '#c8a878', '#8a5a3a'); if (k === 8) { b.round(X + 12, Y + 9, 40, 15, 4, '#1c1220'); for (let i = 0; i < 3; i++) b.circle(X + 21 + i * 11, Y + 16.5, 4, '#ffb454'); shine(X + 32, Y + 14, 52, '#ffa040', 0.4, 1); } break;
    case 'mansion': for (let i = 0; i < 4; i++) b.rect(X + 4 + i * 16, Y + 12, 6, H - 12, lite(c, 0.09), 0.8); b.rect(X, Y, S, 11, '#4a2a22'); for (let i = 0; i < 2; i++) b.frame(X + 5 + i * 30, Y + 2, 24, 7, 1, 1.4, '#7a4a34'); b.rect(X, Y + 11, S, 2, th.trim); if (k % 6 === 3) picture(26, 14, ['#6a8ab0', '#8a5a4a', '#5a7a5a'][k % 3], '#2f4a3a'); if (k === 7) { b.rect(X + 30, Y + 14, 4, 9, th.trim); b.circle(X + 32, Y + 26, 4.5, '#fff2c0'); shine(X + 32, Y + 22, 62, '#ffc070', 0.42, 1); } break;
    case 'museum': b.rect(X, Y, S, 5, dark(c, 0.3)); b.rect(X + 1, Y + 8, S - 2, H - 11, lite(c, 0.07)); if (k % 6 === 2) { picture(34, 15, ['#c88a4a', '#4a7aa0', '#a04a5a'][k % 3], ['#7a4a2a', '#2f5a4a', '#e0b060'][(k + 1) % 3]); shine(X + 32, Y + 16, 44, '#ffe8b8', 0.32); } break;
    case 'casino': b.fade(X, Y, S, H, '#c03cff', 0, 0.22); b.round(X + 2, Y + 8, S - 4, 3, 1.5, th.accent); b.round(X + 2, Y + 22, S - 4, 3, 1.5, '#5ad8ff'); if (x % 2 === 0) { shine(X + 32, Y + 6, 78, th.accent, 0.26); } if (k === 5) { b.circle(X + 32, Y + 16, 10, '#1a0f30'); b.poly([X + 32, Y + 24, X + 39, Y + 16, X + 32, Y + 8, X + 25, Y + 16], '#ffd45e'); shine(X + 32, Y + 14, 60, '#ffd45e', 0.45, 2); } break;
    case 'bank': b.rect(X + 1, Y + 7, S - 2, H - 10, lite(c, 0.09)); b.line(X + 8, Y + 26, X + 30, Y + 9, 1.3, '#ffffff', 0.16); b.line(X + 36, Y + 28, X + 56, Y + 11, 1.3, '#ffffff', 0.13); b.rect(X, Y, S, 6, dark(c, 0.35)); if (x % 3 === 0) { b.rect(X + 23, Y, 18, H, '#d8d0bc'); b.rect(X + 26, Y, 3, H, '#ffffff', 0.6); b.rect(X + 36, Y, 4, H, '#8a8474', 0.7); b.rect(X + 20, Y, 24, 5, '#b8ae98'); b.rect(X + 20, Y + H - 4, 24, 5, '#e8e0cc'); } break;
    case 'lab': b.round(X + 2, Y + 3, S - 4, H - 6, 3, lite(c, 0.16)); b.rect(X + 2, Y + 13, S - 4, 3.4, th.accent); if (x % 2) shine(X + 32, Y + 12, 70, th.accent, 0.22); if (k === 4) { b.round(X + 14, Y + 17, 36, 11, 2, '#0c2230'); b.rect(X + 18, Y + 20, 20, 2, th.accent); b.rect(X + 18, Y + 24, 12, 2, '#ff7ac0'); } break;
    case 'evidence': b.rect(X, Y, S, 12, dark(c, 0.3)); b.rect(X, Y + 12, S, 5, th.accent, 0.85); for (let i = 0; i < 2; i++) b.rect(X + i * 32, Y + 17, 1.4, H - 17, '#000000', 0.25); if (k === 3) { b.rect(X + 10, Y + 6, 44, 21, '#c0a070'); for (let i = 0; i < 4; i++) b.rect(X + 13 + i * 10, Y + 9 + (i % 2) * 5, 8, 9, i % 2 ? '#ffffff' : '#ffe9a0'); } if (k === 9) { b.circle(X + 32, Y + 16, 6, '#3a6cff'); shine(X + 32, Y + 14, 62, '#4a78ff', 0.45, 2); } break;
    case 'reserve': b.rect(X + 2, Y + 7, S - 4, H - 10, lite(c, 0.06)); b.frame(X + 6, Y + 10, S - 12, H - 16, 1, 1.4, th.trim, 0.7); b.rect(X, Y, S, 5, th.trim, 0.55); if (x % 3 === 1) { b.rect(X + 25, Y, 14, H, '#c89a34'); b.rect(X + 27, Y, 3, H, '#fff0b0', 0.8); b.rect(X + 22, Y, 20, 5, '#a87a20'); } if (k === 6) shine(X + 32, Y + 16, 60, '#ffcf6a', 0.34); break;
    case 'jail': for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) b.round(X + i * 32 + (j % 2) * 12 - 5, Y + 1.5 + j * 10, 30, 8.6, 1.5, r() < 0.5 ? lite(c, 0.09) : dark(c, 0.1)); if (k === 5) for (let i = 0; i < 5; i++) b.line(X + 18 + i * 5, Y + 12, X + 18 + i * 5 + (i === 4 ? -22 : 0), Y + 24 - (i === 4 ? 9 : 0), 1.6, '#e8ece0', 0.6); if (k === 10) { b.round(X + 24, Y + 13, 16, 10, 3, '#2a3432'); b.circle(X + 32, Y + 17, 4, '#ffdf9a'); shine(X + 32, Y + 14, 64, '#ffb85a', 0.42, 1); } break;
    default: for (let i = 0; i < 8; i++) { b.rect(X + i * 8, Y, 4, H, dark(c, 0.24)); b.rect(X + i * 8 + 5, Y, 1.4, H, lite(c, 0.18)); } if (r() < 0.4) b.soft(X + 14 + r() * 36, Y + 8, 12, 9, '#a8542a', 0.5); if (k === 4) { b.ring(X + 32, Y + 17, 9, 5, '#ff7a3c'); b.ring(X + 32, Y + 17, 9, 1.4, '#ffffff'); } if (k === 9) { b.circle(X + 32, Y + 18, 5, '#ffe0a0'); shine(X + 32, Y + 15, 70, '#ffa850', 0.44, 1); }
    }
    b.rect(X, Y + H, S, 5, th.trim, 0.95); b.rect(X, Y + H + 3.4, S, 1.6, '#ffffff', 0.25); b.rect(X, Y, S, 3, '#000000', 0.35);
}

// ---------------------------------------------------------------- outside
const YARD: Record<string, string> = { pawn: '#1c1f2e', mansion: '#16281f', museum: '#1b2630', casino: '#1d1530', evidence: '#181d2a', bank: '#1a212c', lab: '#152630', reserve: '#1c1a22', jail: '#20261f', harbor: '#0b2234' };
function outside(b: Painter, lv: Level, th: Theme, r: Rng, shine: AddShine) {
    const W = lv.w * S, H = lv.h * S, M = 12 * S, c = YARD[th.id] || YARD.pawn;
    b.rect(-M, -M, W + M * 2, H + M * 2, c);
    /** A random point in the ring around the building, d tiles or more away from the wall. */
    const spot = (d: number): [number, number] => { const q = Math.floor(r() * 4), u = r(), k = (d + r() * 5) * S; return q === 0 ? [u * W, -k] : q === 1 ? [u * W, H + k] : q === 2 ? [-k, u * H] : [W + k, u * H]; };
    if (th.id === 'harbor') {
        for (let i = 0; i < 90; i++) { const p = spot(1.4); b.limb(p[0], p[1], p[0] + 22 + r() * 40, p[1], 2.6, '#4a90b8', 0.16 + r() * 0.22); }
        b.rect(-60, -60, W + 120, H + 120, '#3a3a40'); for (let i = 0; i < (W + 120) / 26; i++) for (const y of [-60, H]) b.rect(-60 + i * 26, y, 23, 60, i % 2 ? '#5a4636' : '#66503c'); for (let i = 0; i < H / 26; i++) for (const x of [-60, W]) b.rect(x, i * 26, 60, 23, i % 2 ? '#5a4636' : '#66503c');
        for (let i = 0; i < W / 260; i++) for (const y of [-46, H + 46]) { b.circle(120 + i * 260, y, 11, '#14161c'); b.circle(120 + i * 260, y + 2, 8, '#4a4e58'); }
        return;
    }
    if (th.id === 'mansion' || th.id === 'jail') {
        for (let i = 0; i < 150; i++) { const p = spot(0.6); b.limb(p[0], p[1], p[0] + 3, p[1] + 9, 2.2, lite(c, 0.14 + r() * 0.12), 0.8); }
        if (th.id === 'mansion') { for (let i = 0; i < 34; i++) { const p = spot(2.6), q = 30 + r() * 22; b.soft(p[0] + 8, p[1] - 12, q * 1.2, q, '#000000', 0.5); for (let k = 0; k < 6; k++) b.circle(p[0] + Math.cos(k) * q * 0.45, p[1] + Math.sin(k) * q * 0.45, q * 0.62, k % 2 ? '#1f4a34' : '#26583c'); b.circle(p[0] - 5, p[1] + 9, q * 0.5, '#327049'); } } else for (const y of [-150, H + 150]) { b.rect(-M, y, W + M * 2, 4, '#7a8688'); for (let i = 0; i < (W + M * 2) / 40; i++) { b.rect(-M + i * 40, y - 22, 3, 40, '#7a8688'); b.ring(-M + i * 40 + 20, y + 8, 14, 2, '#98a4a6', 0.7); } }
    } else {
        // City block: road, kerb and parked cars
        for (const y of [-M, H + 150]) b.rect(-M, y, W + M * 2, M - 150, dark(c, 0.3));
        for (const x of [-M, W + 150]) b.rect(x, -M, M - 150, H + M * 2, dark(c, 0.3));
        for (let i = 0; i < (W + 300) / 90; i++) for (const y of [-300, H + 296]) b.rect(-150 + i * 90, y, 46, 5, '#d8c890', 0.35);
        for (let i = 0; i < (H + 300) / 90; i++) for (const x of [-300, W + 296]) b.rect(x, -150 + i * 90, 5, 46, '#d8c890', 0.35);
        for (let i = 0; i < W / 330; i++) for (const s of [0, 1]) { if (r() < 0.35) continue; const x = 60 + i * 330 + r() * 90, y = s ? H + 186 : -248, q = pick(r, ['#8a2f3a', '#2f5a8a', '#4a5060', '#a88a3a', '#3a6a5a']); b.softRect(x + 4, y - 4, 122, 56, 10, '#000000', 0.5); b.round(x, y, 130, 60, 16, dark(q, 0.4)); b.round(x + 2, y + 5, 126, 53, 15, dark(q, 0.12)); b.round(x + 30, y + 10, 70, 42, 9, '#141c28'); b.round(x + 42, y + 11, 44, 40, 6, dark(q, 0.05)); }
    }
    b.softRect(0, 0, W, H, 70, '#000000', 0.55);
    b.frame(-34, -34, W + 68, H + 68, 6, 60, lite(c, 0.09)); b.frame(-66, -66, W + 132, H + 132, 6, 4, lite(c, 0.24));
    for (let i = 0; i < (W + 60) / 64; i++) for (const y of [-64, H + 4]) b.rect(-32 + i * 64, y, 2, 60, '#000000', 0.22);
    for (let i = 0; i < (H + 60) / 64; i++) for (const x of [-64, W + 4]) b.rect(x, -32 + i * 64, 60, 2, '#000000', 0.22);
    // Street lamps
    for (let i = 0; i < W / 420; i++) for (const y of [-92, H + 92]) { const x = 170 + i * 420; b.limb(x, y, x, y + (y < 0 ? 26 : -26), 5, '#0c0f18'); b.circle(x, y + (y < 0 ? 28 : -28), 8, '#ffe0a0'); shine(x, y + (y < 0 ? 24 : -24), 170, '#ffb860', 0.4); }
}
