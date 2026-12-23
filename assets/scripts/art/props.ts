import { Painter, mix } from '../draw';
import { Prop } from '../level';
import { Theme } from '../data';
import { Rng, mulberry } from '../util';

const S = 64, PI = Math.PI;
/** Something that glows: kind 0 steady, 1 flickering, 2 pulsing. */
export interface Shine { x: number; y: number; r: number; c: string; a: number; kind: number }
export type AddShine = (x: number, y: number, r: number, c: string, a: number, kind?: number) => void;
interface Ctx { c: string; a: string; t: string; r: Rng; shine: AddShine }
type Art = (b: Painter, x: number, y: number, w: number, h: number, k: Ctx) => void;

export const dark = (c: string, t: number) => mix(c, '#05060c', t);
export const lite = (c: string, t: number) => mix(c, '#ffffff', t);
const pick = (k: Ctx, a: string[]) => a[Math.floor(k.r() * a.length)];
const STEEL = '#7d8898', BRASS = '#d9a441';
const BOOKS = ['#b8503f', '#3f6fae', '#d3a043', '#4e9163', '#8a5aa8', '#c9bfa8'];

/** Solid block: a top face lifted by z and its front below. */
function block(b: Painter, x: number, y: number, w: number, h: number, z: number, top: string, r = 5, face = dark(top, 0.42)) {
    b.softRect(x + 3, y - 3, w - 6, h - 8, 10, '#000000', 0.42);
    b.round(x, y, w, h - 1, r, face);
    b.round(x, y + z, w, h - z, r, top);
    b.rect(x + r, y + z + 0.5, w - r * 2, 2, lite(top, 0.32), 0.8);
}
/** Shadow for things without a block. */
const drop = (b: Painter, x: number, y: number, w: number, h: number) => b.softRect(x + 3, y - 2, w - 6, h - 6, 9, '#000000', 0.42);
/** Front view of a shelf: n columns and m rows of cells, each filled by cell(). */
function rack(b: Painter, x: number, y: number, w: number, h: number, body: string, n: number, m: number, cell: (x: number, y: number, w: number, h: number, i: number) => void) {
    b.softRect(x + 3, y - 4, w - 6, h - 8, 10, '#000000', 0.45);
    b.round(x, y, w, h + 3, 4, dark(body, 0.35));
    b.round(x, y + h - 8, w, 11, 4, lite(body, 0.12));
    const cw = (w - 6) / n, ch = (h - 14) / m;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const cx = x + 3 + i * cw + 1.5, cy = y + 4 + j * ch + 1.5; b.rect(cx, cy, cw - 3, ch - 3, dark(body, 0.72)); cell(cx, cy, cw - 3, ch - 3, j * n + i); }
}
/** Calls f with the long side running along x and the origin in the middle. */
function along(b: Painter, x: number, y: number, w: number, h: number, f: (w: number, h: number) => void) { b.at(x + w / 2, y + h / 2, h > w ? PI / 2 : 0, 1); f(Math.max(w, h), Math.min(w, h)); b.reset(); }
const cols = (w: number) => Math.max(1, Math.round(w / S)), rows = cols;
/** Calls f for the middle of every tile, back rows first. */
function each(w: number, h: number, x: number, y: number, f: (cx: number, cy: number, i: number, j: number) => void) { const n = cols(w), m = rows(h); for (let j = m - 1; j >= 0; j--) for (let i = 0; i < n; i++) f(x + (i + 0.5) * w / n, y + (j + 0.5) * h / m, i, j); }
function chair(b: Painter, x: number, y: number, c: string) { b.soft(x + 1, y - 2, 13, 12, '#000000', 0.4); b.circle(x, y, 9.5, dark(c, 0.35)); b.circle(x, y + 1, 7.5, c); }
function leaf(b: Painter, x: number, y: number, a: number, l: number, w: number, c: string) { const u = Math.cos(a), v = Math.sin(a); b.poly([x, y, x + u * l * 0.5 - v * w, y + v * l * 0.5 + u * w, x + u * l, y + v * l, x + u * l * 0.5 + v * w, y + v * l * 0.5 - u * w], c); }
function screen(b: Painter, x: number, y: number, w: number, h: number, c: string, k: Ctx) { b.round(x - 2, y - 2, w + 4, h + 4, 2, '#161a24'); b.rect(x, y, w, h, dark(c, 0.55)); for (let i = 0; i < 3; i++) b.rect(x + 2, y + h - 4 - i * 4, (w - 4) * (0.35 + k.r() * 0.6), 1.6, c); k.shine(x + w / 2, y + h / 2, w * 1.5, c, 0.3, 0); }

// ---------------------------------------------------------------- tall furniture
const books: Art = (b, x, y, w, h, k) => rack(b, x, y, w, h, k.c, cols(w), rows(h) * 2, (cx, cy, cw, ch) => { let q = cx + 1; while (q < cx + cw - 4) { const bw = 3.5 + k.r() * 4, bh = ch * (0.6 + k.r() * 0.32); if (k.r() > 0.12) b.rect(q, cy, Math.min(bw, cx + cw - q - 1), bh, pick(k, BOOKS)); q += bw + 0.7; } });
const boxes: Art = (b, x, y, w, h, k) => rack(b, x, y, w, h, STEEL, cols(w) * 2, rows(h) * 2, (cx, cy, cw, ch) => { if (k.r() < 0.15) return; const c = pick(k, ['#b58a5c', '#a87c50', '#c49a6a']); b.rect(cx + 1, cy, cw - 2, ch * 0.8, c); b.rect(cx + 1, cy + ch * 0.66, cw - 2, ch * 0.14, dark(c, 0.25)); b.rect(cx + cw * 0.3, cy + ch * 0.2, cw * 0.4, ch * 0.28, '#f0ead8'); b.rect(cx + cw * 0.36, cy + ch * 0.3, cw * 0.28, 1.5, '#c23a3a'); });
const cabinet: Art = (b, x, y, w, h) => rack(b, x, y, w, h, '#66728a', cols(w) * 2, rows(h) * 3, (cx, cy, cw, ch) => { b.rect(cx - 0.5, cy - 0.5, cw + 1, ch + 1, '#77849c'); b.rect(cx + cw / 2 - 5, cy + ch / 2 - 2, 10, 3, '#2c3444'); b.rect(cx + cw / 2 - 6, cy + ch / 2 + 3, 12, 3.5, '#f0ead8', 0.8); });
const deposit: Art = (b, x, y, w, h, k) => rack(b, x, y, w, h, '#a58a55', cols(w) * 3, rows(h) * 4, (cx, cy, cw, ch) => { const o = k.r() < 0.07; b.rect(cx - 0.5, cy - 0.5, cw + 1, ch + 1, o ? '#1a1610' : k.r() < 0.5 ? '#c9b07a' : '#bba06a'); if (!o) { b.rect(cx, cy + ch - 1.5, cw, 1.5, '#ecdcae'); b.circle(cx + cw * 0.72, cy + ch / 2, 1.7, '#4a3a1c'); } });
const servers: Art = (b, x, y, w, h, k) => rack(b, x, y, w, h, '#2c3a48', cols(w), rows(h) * 4, (cx, cy, cw, ch, i) => { b.rect(cx, cy, cw, ch - 1, '#1a2430'); for (let q = 0; q < 5; q++) b.circle(cx + 5 + q * 5, cy + ch / 2, 1.5, k.r() < 0.6 ? k.a : k.r() < 0.5 ? '#ffb84a' : '#33485a'); b.rect(cx + cw - 16, cy + ch / 2 - 1.5, 13, 3, '#33485a'); if (i % 3 === 0) k.shine(cx + 14, cy + ch / 2, 26, k.a, 0.3, 1); });
const bottles: Art = (b, x, y, w, h, k) => { rack(b, x, y, w, h, '#4a2458', cols(w), rows(h) * 2, (cx, cy, cw, ch) => { b.fade(cx, cy, cw, ch, k.a, 0.55, 0.05); for (let q = cx + 3; q < cx + cw - 5; q += 8) { const c = pick(k, ['#58d68a', '#ffb04a', '#5ac8ff', '#ff6a7a', '#e8e0ff']); b.rect(q, cy, 5, ch * 0.5, c); b.rect(q + 1.5, cy + ch * 0.5, 2, ch * 0.24, lite(c, 0.3)); } }); k.shine(x + w / 2, y + 10, w * 0.8, k.a, 0.28); };
const slots: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy, i, j) => {
    const X = cx - 26, Y = cy - 28, W = 52, H = 55, c = pick(k, ['#c8304e', '#7a3cc8', '#2a78c8', '#d88a24']);
    block(b, X, Y, W, H, 14, c, 7);
    b.round(X + 5, Y + 20, W - 10, 18, 3, '#f8f0da');
    for (let q = 0; q < 3; q++) { b.rect(X + 7 + q * 13, Y + 22, 11.5, 14, '#fffdf4'); b.circle(X + 12.8 + q * 13, Y + 29, 3.4, ['#e0304a', '#f0b020', '#38a858'][(i + q + j) % 3]); }
    b.round(X + 7, Y + H - 13, W - 14, 9, 4, '#ffe08a');
    for (let q = 0; q < 4; q++) b.circle(X + 13 + q * 8.7, Y + H - 8.5, 1.8, '#ffffff');
    b.rect(X + 8, Y + 4, W - 16, 5, '#1a1020'); b.limb(X + W - 1, Y + 18, X + W + 3, Y + 32, 3, '#c8ccd8'); b.circle(X + W + 3, Y + 34, 4, '#ff5a6a');
    k.shine(cx, Y + H - 8, 46, '#ffcf6a', 0.32, 2); k.shine(cx, Y + 29, 34, k.a, 0.25, 0);
});
const plant: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy) => {
    const a0 = k.r() * 6;
    cy -= 4;
    b.soft(cx + 3, cy - 4, 27, 24, '#000000', 0.5); b.circle(cx, cy - 4, 15, '#6a3a2a'); b.circle(cx, cy, 15, '#b0623f'); b.circle(cx, cy, 11.5, '#33241c');
    for (let q = 0; q < 9; q++) leaf(b, cx, cy + 2, a0 + q * 0.7, 25 + (q % 3) * 3, 6, q % 2 ? '#2f7a4a' : '#256640');
    for (let q = 0; q < 6; q++) leaf(b, cx, cy + 4, a0 + 0.3 + q * 1.05, 17, 5, q % 2 ? '#58b06c' : '#47995d');
});
const crates: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy) => {
    const X = cx - 28, Y = cy - 28, W = 56, H = 56, c = pick(k, ['#a8743e', '#96653a', '#b5824a']);
    block(b, X, Y, W, H, 17, c, 3); b.frame(X + 3, Y + 20, W - 6, H - 23, 2, 4, dark(c, 0.3)); b.line(X + 6, Y + 23, X + W - 6, Y + H - 6, 5, dark(c, 0.22)); b.line(X + 6, Y + H - 6, X + W - 6, Y + 23, 5, dark(c, 0.22));
    for (let q = 1; q < 4; q++) b.rect(X + q * W / 4, Y + 2, 1.5, 14, dark(c, 0.65));
    if (k.r() < 0.4) b.rect(cx - 9, Y + 5, 18, 7, '#e8dcc0', 0.55);
});
const pillar: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy) => { const c = '#c9c2b2'; b.softRect(cx - 24, cy - 28, 48, 46, 10, '#000000', 0.45); b.round(cx - 27, cy - 27, 54, 52, 4, dark(c, 0.45)); b.round(cx - 27, cy - 18, 54, 46, 4, dark(c, 0.12)); b.circle(cx, cy + 3, 22, dark(c, 0.3)); b.circle(cx, cy + 6, 20, c); b.ring(cx, cy + 6, 14, 2, dark(c, 0.18)); b.ring(cx, cy + 6, 19, 2, k.t, 0.9); b.soft(cx - 6, cy + 13, 9, 6, '#ffffff', 0.45); });
const statue: Art = (b, x, y, w, h) => {
    block(b, x + 2, y, w - 4, h - 2, 13, '#8f9aa0', 4);
    const c = '#d9ddd8', cx = x + w / 2, cy = y + h / 2 + 8, d = dark(c, 0.3);
    b.soft(cx + 3, cy - 5, 20, 15, '#000000', 0.45);
    if (w > 70 || h > 70) { along(b, x, y + 8, w, h, () => { b.ellipse(0, 0, 34, 13, d); b.ellipse(0, 1.5, 32, 11, c); b.ellipse(30, 2, 14, 10, c); b.circle(38, 2, 9, lite(c, 0.25)); for (const q of [-1, 1]) { b.limb(18, q * 9, 38, q * 14, 7, d); b.limb(-22, q * 9, -34, q * 13, 7, d); } b.limb(-32, 0, -46, 7, 4, d); b.poly([34, 8, 38, 16, 41, 7], c); b.poly([34, -5, 38, -12, 41, -4], c); }); return; }
    b.ellipse(cx, cy - 2, 17, 9, d); b.ellipse(cx, cy, 16, 8, c); b.circle(cx, cy + 5, 8.5, lite(c, 0.3)); b.circle(cx + 1, cy + 7, 6, dark(c, 0.12)); b.limb(cx + 12, cy + 1, cx + 17, cy + 13, 5, c); b.rect(cx - 9, y + 4, 18, 6, BRASS);
};
const dino: Art = (b, x, y, w, h, k) => {
    block(b, x, y, w, h, 11, '#55606a', 5, '#2c343c'); b.frame(x + 4, y + 15, w - 8, h - 19, 4, 2, k.t, 0.7);
    const c = '#efe6cc', d = '#a8997a', eye = '#2a2620';
    if (w < 70 && h < 70) { const X = x + w / 2, Y = y + h / 2 + 5; b.soft(X + 2, Y - 5, 24, 16, '#000000', 0.5); b.poly([X - 20, Y - 8, X + 8, Y - 13, X + 23, Y - 7, X + 22, Y + 1, X - 18, Y - 2], d); b.poly([X - 21, Y - 1, X + 23, Y - 2, X + 23, Y + 8, X + 4, Y + 14, X - 16, Y + 16, X - 23, Y + 8], c); b.ellipse(X - 9, Y + 7, 5, 4.5, eye); b.ellipse(X + 9, Y + 6, 3.4, 2.6, eye); for (let i = 0; i < 6; i++) b.poly([X - 3 + i * 4.4, Y - 1, X + 1 + i * 4.4, Y - 1, X - 1 + i * 4.4, Y - 7], '#fffbe8'); return; }
    along(b, x, y + 7, w, h, (W, H) => {
        const L = W / 2 - 14, bend = Math.min(8, H * 0.16), px = (t: number) => -L + t * L * 2, py = (t: number) => Math.sin(t * 5.2) * bend;
        for (let i = 0; i < 9; i++) { const t = 0.3 + i * 0.045, l = H * 0.32 * Math.sin(0.5 + i * 0.27); for (const q of [-1, 1]) { b.limb(px(t), py(t) - 3, px(t) - 5, py(t) + q * l - 3, 3.4, '#000000', 0.35); b.limb(px(t), py(t), px(t) - 5, py(t) + q * l, 3, i % 2 ? c : lite(c, 0.4)); } }
        for (const q of [-1, 1]) { b.limb(px(0.66), py(0.66), px(0.74), py(0.66) + q * H * 0.28, 4, c); b.limb(px(0.28), py(0.28), px(0.34), py(0.28) + q * H * 0.32, 6, d); b.limb(px(0.34), py(0.28) + q * H * 0.32, px(0.24), py(0.28) + q * H * 0.36, 4.5, c); }
        for (let i = 0; i < 24; i++) b.circle(px(i / 30), py(i / 30), 1.6 + Math.min(3.2, i * 0.28), i % 2 ? c : d);
        const X = px(0.86), Y = py(0.86);
        b.poly([X - 13, Y - 10, X + 8, Y - 9, X + 25, Y - 4, X + 25, Y + 4, X + 8, Y + 9, X - 13, Y + 10], d); b.poly([X - 11, Y - 8, X + 8, Y - 7, X + 23, Y - 3, X + 23, Y + 3, X + 8, Y + 7, X - 11, Y + 8], c);
        for (const q of [-1, 1]) { b.ellipse(X - 2, Y + q * 5, 4.4, 2.5, eye); b.circle(X + 17, Y + q * 1.8, 1.3, eye); }
    });
};
const vitrine: Art = (b, x, y, w, h, k) => {
    block(b, x, y, w, h, 15, '#4a5862', 4, '#29323a');
    b.round(x + 4, y + 17, w - 8, h - 20, 4, '#9fd0dc', 0.4);
    each(w, h, x, y + 8, (cx, cy) => { const c = pick(k, ['#c8643c', '#3f86b0', '#d8a83c', '#6aa86a']); b.soft(cx, cy, 20, 16, '#fff2c8', 0.5, 0); b.ellipse(cx, cy - 7, 8, 3, '#000000', 0.4); b.poly([cx - 6, cy - 9, cx + 6, cy - 9, cx + 10, cy + 1, cx + 5, cy + 9, cx - 5, cy + 9, cx - 10, cy + 1], c); b.rect(cx - 9, cy - 1, 18, 2.4, lite(c, 0.5)); b.rect(cx - 5, cy + 8, 10, 3.5, dark(c, 0.25)); k.shine(cx, cy, 40, '#ffe9b0', 0.2); });
    b.poly([x + 8, y + h - 8, x + 15, y + h - 8, x + 9 + h * 0.2, y + 20, x + 5 + h * 0.1, y + 20], '#ffffff', 0.22); b.frame(x + 4, y + 17, w - 8, h - 20, 4, 1.5, '#dff6ff', 0.65);
};
const sarcophagus: Art = (b, x, y, w, h) => { block(b, x, y, w, h, 11, '#5a4f42', 4); along(b, x, y + 7, w, h, (W, H) => { const L = W / 2 - 6, R = H / 2 - 12; b.poly([-L, -R * 0.6, L * 0.5, -R, L * 0.8, -R * 0.85, L, -R * 0.4, L, R * 0.4, L * 0.8, R * 0.85, L * 0.5, R, -L, R * 0.6], '#b87f24'); b.poly([-L + 3, -R * 0.45, L * 0.5, -R + 3, L - 3, -R * 0.3, L - 3, R * 0.3, L * 0.5, R - 3, -L + 3, R * 0.45], '#f0bf48'); for (let i = 0; i < 5; i++) b.rect(-L + 7 + i * L * 0.24, -R * 0.62, 3, R * 1.24, i % 2 ? '#2f6fa8' : '#b0402f'); b.ellipse(L * 0.62, 0, L * 0.2 + 3, R * 0.6, '#2f6fa8'); b.ellipse(L * 0.64, 0, L * 0.14 + 2, R * 0.42, '#ffdf8a'); for (const q of [-1, 1]) b.circle(L * 0.68, q * R * 0.18, 1.6, '#2a2018'); }); };
const clock: Art = (b, x, y, w, h, k) => { if (w > 70 || h > 70) { books(b, x, y, w, h, k); return; } const X = x + w / 2; block(b, x + 10, y, w - 20, h, 38, dark(k.c, 0.1), 5, k.c); b.circle(X, y + 27, 11, BRASS); b.circle(X, y + 27, 9, '#fff6dc'); b.line(X, y + 27, X, y + 34, 2, '#2a2020'); b.line(X, y + 27, X + 4, y + 25, 2, '#2a2020'); b.rect(X - 6, y + 3, 12, 12, '#2a1a14'); b.circle(X, y + 7, 3, BRASS); };
const tvs: Art = (b, x, y, w, h, k) => rack(b, x, y, w, h, '#5a4636', cols(w), rows(h), (cx, cy, cw, ch, i) => { b.round(cx + 3, cy + 1, cw - 6, ch - 5, 4, ['#8a5a34', '#4a4a54', '#8a3a3a'][i % 3]); b.round(cx + 7, cy + 6, cw - 22, ch - 14, 5, '#8fd0d8'); b.fade(cx + 9, cy + 8, cw - 26, ch - 18, '#1c3a48', 0.9, 0.3); b.circle(cx + cw - 9, cy + ch - 13, 2.6, BRASS); b.circle(cx + cw - 9, cy + ch - 21, 2.6, '#c8c0b0'); k.shine(cx + cw / 2 - 5, cy + ch / 2, 40, '#8fd8e8', 0.26, 1); });
const guitars: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 12, dark(k.c, 0.25), 4); const n = Math.max(2, Math.round(w / 30)); for (let i = 0; i < n; i++) { const cx = x + (i + 0.5) * w / n, c = pick(k, ['#c8542f', '#e0a83c', '#3f7fae', '#8a3a4a']); b.ellipse(cx + 2, y + 21, 10, 10, '#000000', 0.35); b.circle(cx, y + 22, 9.5, c); b.circle(cx, y + 32, 7, c); b.circle(cx, y + 26, 3.2, '#1a1210'); b.rect(cx - 1.6, y + 30, 3.2, h - 38, '#3a261a'); b.rect(cx - 3, y + h - 10, 6, 7, '#1a1210'); } };
const wardrobe: Art = (b, x, y, w, h, k) => { const c = k.c, n = cols(w); block(b, x, y, w, h, h - 16, lite(c, 0.05), 5, lite(c, 0.1)); for (let i = 0; i < n; i++) { const X = x + i * w / n + 4, W = w / n - 8; for (const q of [0, 1]) { b.round(X + q * W / 2 + 1, y + 6, W / 2 - 2, h - 28, 3, dark(c, 0.2)); b.round(X + q * W / 2 + 3, y + 9, W / 2 - 6, h - 34, 3, lite(c, 0.16)); b.circle(X + W / 2 - 3 + q * 6, y + h / 2 - 6, 2, BRASS); } } };
const armour: Art = (b, x, y, w, h, k) => { if (w > 70 || h > 70) { wardrobe(b, x, y, w, h, k); return; } block(b, x + 6, y, w - 12, h - 6, 9, '#4a3038', 4); const X = x + w / 2, Y = y + 30, c = '#aeb8c8'; b.soft(X + 3, Y - 6, 22, 16, '#000000', 0.5); b.ellipse(X, Y - 2, 19, 9, dark(c, 0.35)); b.ellipse(X, Y, 18, 8.5, c); b.circle(X, Y + 5, 9, lite(c, 0.25)); b.rect(X - 6, Y + 1, 12, 3, '#1a1e28'); b.poly([X - 2, Y + 11, X + 2, Y + 11, X + 5, Y + 23, X - 5, Y + 23], '#c83a4a'); b.line(X + 21, Y - 20, X + 21, Y + 20, 3, '#6a4a30'); b.poly([X + 16, Y + 18, X + 26, Y + 18, X + 21, Y + 29], lite(c, 0.4)); };
const tank: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy, i, j) => { const g = (i + j) % 2 ? '#7dffb0' : k.a; b.soft(cx + 2, cy - 8, 28, 24, '#000000', 0.5); b.round(cx - 23, cy - 28, 46, 20, 6, '#33424e'); b.round(cx - 19, cy - 16, 38, 34, 9, dark(g, 0.45)); b.fade(cx - 17, cy - 14, 34, 30, g, 0.75, 0.25); b.ellipse(cx, cy + 1, 7, 10, dark(g, 0.65), 0.8); b.circle(cx, cy + 9, 6, dark(g, 0.65), 0.8); for (let q = 0; q < 4; q++) b.circle(cx - 12 + k.r() * 24, cy - 10 + k.r() * 24, 1.6, '#ffffff', 0.8); b.rect(cx - 14, cy - 10, 3.5, 24, '#ffffff', 0.4); b.round(cx - 23, cy + 14, 46, 13, 6, '#4a5c6a'); b.rect(cx - 14, cy + 20, 28, 2, g); k.shine(cx, cy, 66, g, 0.36, 2); });
const flasks: Art = (b, x, y, w, h, k) => rack(b, x, y, w, h, '#c8d6dc', cols(w), rows(h) * 2, (cx, cy, cw, ch) => { for (let q = cx + 6; q < cx + cw - 5; q += 12) { const c = pick(k, ['#5cf2e0', '#ff7ac0', '#ffd45e', '#8c9cff', '#7dffb0']); b.poly([q - 5, cy, q + 5, cy, q + 1.8, cy + ch * 0.55, q - 1.8, cy + ch * 0.55], c); b.rect(q - 1.6, cy + ch * 0.5, 3.2, ch * 0.3, '#eafcff', 0.8); } });
const arm: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 13, '#6a7c88', 5); const X = x + w / 2, Y = y + h / 2 + 4, a = k.r() * 6, u = Math.cos(a) * 15, v = Math.sin(a) * 11; b.circle(X, Y - 2, 17, '#2a3640'); b.circle(X, Y, 14, '#ffb23c'); b.circle(X, Y + 1, 8, '#c87a1c'); b.limb(X, Y + 4, X + u, Y + 6 + v, 9, '#ffb23c'); b.circle(X + u, Y + 6 + v, 5.5, '#2a3640'); b.circle(X + u, Y + 7 + v, 3, k.a); k.shine(X + u, Y + 7 + v, 26, k.a, 0.4, 2); };
const container: Art = (b, x, y, w, h, k) => {
    const c = pick(k, ['#b8482f', '#2f6f9a', '#c9862c', '#4a7a52']);
    b.softRect(x + 2, y - 5, w - 2, h, 12, '#000000', 0.5); b.round(x - 1, y - 1, w + 2, h + 3, 3, dark(c, 0.5)); b.round(x - 1, y + 21, w + 2, h - 18, 3, c);
    if (w >= h) for (let q = x + 5; q < x + w - 3; q += 8) { b.rect(q, y + 24, 3, h - 25, dark(c, 0.22)); b.rect(q + 3, y + 24, 1.3, h - 25, lite(c, 0.22)); b.rect(q, y + 2, 3, 17, dark(c, 0.68)); }
    else { for (let q = y + 28; q < y + h - 3; q += 8) { b.rect(x + 3, q, w - 6, 3, dark(c, 0.22)); b.rect(x + 3, q + 3, w - 6, 1.3, lite(c, 0.22)); } for (const q of [0.28, 0.44, 0.62, 0.78]) b.rect(x + w * q, y + 2, 2.5, 17, '#c8ccd0', 0.7); b.rect(x + w / 2 - 1, y + 1, 2, 19, '#14100e'); }
    b.rect(x, y + 20, w, 2.5, lite(c, 0.4));
    if (w > 70) b.rect(x + w / 2 - 14, y + 6, 28, 8, '#ffffff', 0.55);
};
const barrels: Art = (b, x, y, w, h, k) => { const n = cols(w) * 2, m = rows(h) * 2; for (let j = m - 1; j >= 0; j--) for (let i = 0; i < n; i++) { if (k.r() < 0.1) continue; const cx = x + (i + 0.5) * w / n, cy = y + (j + 0.5) * h / m, c = pick(k, ['#c8542f', '#3a78a0', '#c8a23a', '#5a6a72']); b.soft(cx + 1, cy - 5, 17, 14, '#000000', 0.4); b.round(cx - 13, cy - 14, 26, 18, 7, dark(c, 0.45)); b.circle(cx, cy + 2, 13, dark(c, 0.1)); b.circle(cx, cy + 2.5, 10.5, lite(c, 0.12)); b.circle(cx + 4, cy + 6, 2.4, dark(c, 0.5)); b.arc(cx, cy + 2.5, 10.5, 1.6, 3, 1.8, '#ffffff', 0.4); } };
const cage: Art = (b, x, y, w, h) => {
    b.softRect(x + 2, y - 3, w - 4, h - 4, 10, '#000000', 0.45); b.round(x, y, w, h + 2, 3, '#20282a'); b.round(x + 3, y + 3, w - 6, h - 6, 2, '#3a4543');
    along(b, x, y, w, h, (W, H) => { b.round(-W / 2 + 6, -H / 2 + 8, W - 12, H * 0.45, 4, '#7a8a78'); b.round(-W / 2 + 8, -H / 2 + 11, 13, H * 0.45 - 6, 4, '#e8e6da'); b.rect(-W / 2 + 24, -H / 2 + 9, W - 32, H * 0.45 - 3, '#8a5a3a'); });
    for (let q = x + 4; q < x + w - 1; q += 9) { b.rect(q, y - 1, 3.4, h + 3, '#8e9a9c'); b.rect(q, y - 1, 1.2, h + 3, '#d8e0e0'); }
    b.round(x - 1, y - 2, w + 2, 6, 2, '#6a7678'); b.round(x - 1, y + h - 4, w + 2, 7, 2, '#a8b4b4');
};
const lockers: Art = (b, x, y, w, h) => { block(b, x, y, w, h, h - 10, '#8a9698', 3, '#4a5a5e'); const n = cols(w) * 3; for (let i = 0; i < n; i++) { const W = (w - 6) / n, X = x + 3 + i * W; b.round(X + 1, y + 4, W - 2, h - 18, 2, i % 2 ? '#7a8f94' : '#6d8288'); for (let q = 0; q < 3; q++) b.rect(X + 4, y + h - 22 - q * 4, W - 8, 1.6, '#2c383c'); b.rect(X + W - 6, y + h * 0.4, 2, 7, '#1c2628'); } };
const board: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, h - 12, '#5a4632', 3, '#2c3a56'); b.round(x + 3, y + 6, w - 6, h - 20, 2, '#b98a58'); const p: number[] = []; for (let i = 0; i < Math.round(w / 13); i++) { const X = x + 7 + k.r() * (w - 24), Y = y + 9 + k.r() * (h - 38); b.rect(X, Y, 10, 12, pick(k, ['#ffffff', '#fff2b0', '#d0e4ff'])); b.rect(X + 2, Y + 5, 6, 5, '#3a4458', 0.7); p.push(X + 5, Y + 11); } for (let i = 2; i < p.length; i += 2) b.line(p[i - 2], p[i - 1], p[i], p[i + 1], 1.6, '#e8303f'); };
const goldRack: Art = (b, x, y, w, h, k) => { rack(b, x, y, w, h, '#4a4650', cols(w), rows(h) * 2, (cx, cy, cw, ch) => { for (let j = 0; j < 2; j++) for (let q = cx + 2 + j * 4; q < cx + cw - 10; q += 13) b.poly([q, cy + j * ch * 0.4, q + 11, cy + j * ch * 0.4, q + 9, cy + (j + 1) * ch * 0.4, q + 2, cy + (j + 1) * ch * 0.4], j ? '#ffd860' : '#e8ae30'); }); k.shine(x + w / 2, y + h / 2, w * 0.7, '#ffcf5a', 0.22, 2); };
const aquarium: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, h - 11, '#3a2a4c', 5, '#2a1c3a'); b.round(x + 5, y + 6, w - 10, h - 20, 4, '#1a7fb8'); b.fade(x + 6, y + 7, w - 12, h - 22, '#8cf0ff', 0.05, 0.6); for (let i = 0; i < cols(w) * 3; i++) { const X = x + 13 + k.r() * (w - 28), Y = y + 13 + k.r() * (h - 38), c = pick(k, ['#ff9a3c', '#ff5fa8', '#ffe05a']); b.ellipse(X, Y, 5, 3, c); b.poly([X - 4, Y, X - 9, Y + 3.5, X - 9, Y - 3.5], c); } for (let i = 0; i < 4; i++) b.limb(x + 11 + i * (w - 24) / 3, y + 8, x + 13 + i * (w - 24) / 3, y + 18, 2.6, '#3fc07a'); k.shine(x + w / 2, y + h / 2, w * 0.85, '#4ac8ff', 0.36, 2); };

// ---------------------------------------------------------------- low furniture
const roulette: Art = (b, x, y, w, h, k) => {
    drop(b, x, y, w, h); b.round(x, y, w, h, 16, '#5a2e1c'); b.round(x + 1, y + 5, w - 2, h - 5, 15, '#8a4a2c'); b.round(x + 5, y + 9, w - 10, h - 13, 11, '#1f7a50');
    along(b, x, y + 2, w, h, (W, H) => {
        const R = Math.min(H / 2 - 9, 24), X = W > 80 ? -W / 2 + R + 10 : 0;
        if (W > 80) { const cw = (W - R * 2 - 28) / 4, ch = (H - 30) / 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.rect(X + R + 7 + i * cw, -H / 2 + 14 + j * ch, cw - 2, ch - 2, (i + j) % 2 ? '#c8283c' : '#17171f'); for (let i = 0; i < 4; i++) b.circle(X + R + 16 + k.r() * (W - R * 2 - 34), (k.r() - 0.5) * (H - 34), 4, pick(k, ['#ffd45e', '#5ac8ff', '#ffffff', '#ff7ac0'])); }
        b.circle(X, 0, R + 3, '#3a1c10'); b.circle(X, 0, R + 1, BRASS);
        for (let i = 0; i < 12; i++) b.arc(X, 0, R * 0.74, i * PI / 6, (i + 1) * PI / 6, R * 0.44, i % 2 ? '#c8283c' : '#17171f');
        b.circle(X, 0, R * 0.52, '#8a4a2c'); for (let i = 0; i < 4; i++) b.limb(X, 0, X + Math.cos(i * PI / 2 + 0.4) * R * 0.42, Math.sin(i * PI / 2 + 0.4) * R * 0.42, 2, BRASS); b.circle(X, 0, R * 0.2, '#ffe9a0'); b.circle(X + R * 0.62, R * 0.5, 2.3, '#ffffff');
    });
};
const poker: Art = (b, x, y, w, h, k) => { const X = x + w / 2, Y = y + h / 2; b.soft(X + 1, Y - 5, w * 0.6, h * 0.58, '#000000', 0.45, 0.7); b.ellipse(X, Y - 2, w / 2, h / 2 - 2, '#4a2618'); b.ellipse(X, Y + 2, w / 2, h / 2 - 2, '#7e4328'); b.ellipse(X, Y + 2, w / 2 - 6, h / 2 - 8, '#1d7450'); b.ellipse(X, Y + 2, w / 2 - 12, h / 2 - 14, '#24865c'); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.5, u = X + Math.cos(a) * (w / 2 - 17), v = Y + 2 + Math.sin(a) * (h / 2 - 18); b.rect(u - 6, v - 4, 6, 9, '#ffffff'); b.rect(u + 0.6, v - 3, 6, 9, i % 2 ? '#ffffff' : '#c8283c'); b.circle(u + 9, v - 5, 3, pick(k, ['#ffd45e', '#5ac8ff', '#ff7ac0'])); } b.circle(X, Y, 5, '#ffd45e'); b.circle(X + 5, Y + 4, 5, '#ff5f7f'); b.circle(X - 3, Y + 5, 5, '#e8ecf4'); };
const craps: Art = (b, x, y, w, h) => { drop(b, x, y, w, h); b.round(x, y, w, h, 9, '#4a2618'); b.round(x + 1, y + 5, w - 2, h - 5, 9, '#7e4328'); b.round(x + 6, y + 10, w - 12, h - 15, 6, '#7a2a8c'); b.frame(x + 11, y + 15, w - 22, h - 25, 4, 1.6, '#ffe9a0', 0.8); for (const q of [[-7, -2, 0.3], [6, 5, 0.9]]) { b.at(x + w / 2 + q[0], y + h / 2 + 2 + q[1], q[2], 1); b.round(-5, -5, 10, 10, 2, '#ffffff'); b.circle(-2, -2, 1.2, '#c8283c'); b.circle(2, 2, 1.2, '#c8283c'); b.reset(); } };
const sofa = (c: string): Art => (b, x, y, w, h) => { drop(b, x, y, w, h); b.round(x, y, w, h, 12, dark(c, 0.5)); b.round(x, y + 5, w, h - 5, 12, dark(c, 0.16)); along(b, x, y + 3, w, h - 3, (W, H) => { const n = Math.max(1, Math.round((W - 20) / 40)); b.round(-W / 2 + 2, H / 2 - 15, W - 4, 13, 6, lite(c, 0.12)); for (let i = 0; i < n; i++) { b.round(-W / 2 + 11 + i * (W - 22) / n, -H / 2 + 6, (W - 22) / n - 2, H - 23, 6, c); b.round(-W / 2 + 14 + i * (W - 22) / n, -H / 2 + 12, (W - 22) / n - 8, H - 32, 5, lite(c, 0.14)); } }); if (w > 70) { b.at(x + 20, y + h / 2, 0.4, 1); b.round(-8, -8, 16, 16, 4, '#ffe0a0'); b.reset(); } };
const desk = (c0: string, pc: boolean): Art => (b, x, y, w, h, k) => {
    block(b, x, y + 2, w, h - 3, 11, lite(c0 || k.c, 0.12), 4);
    const X = x + w / 2, Y = y + h / 2 + 4;
    if (pc) { screen(b, X - 13, Y + 1, 26, 14, k.a, k); b.round(X - 12, Y - 11, 24, 7, 2, '#d8dce4'); for (let i = 0; i < 5; i++) b.rect(X - 10 + i * 4.4, Y - 9, 3, 3, '#8a92a4'); } else { b.at(X - 6, Y, 0.2, 1); b.rect(-9, -10, 18, 22, '#f4eedd'); for (let i = 0; i < 4; i++) b.rect(-6, -5 + i * 4, 12, 1.3, '#8a8a94'); b.reset(); b.circle(X + 15, Y + 5, 6, '#e8e4da'); b.circle(X + 15, Y + 5, 4, '#5a3824'); }
    if (w > 70) { b.at(x + 18, Y + 1, -0.3, 1); b.rect(-7, -9, 14, 18, '#fffdf4'); b.rect(-4, -4, 8, 1.3, '#8a8a94'); b.reset(); b.circle(x + w - 17, Y + 7, 7, '#2f7a55'); b.circle(x + w - 17, Y + 7, 4, '#ffe9a0'); k.shine(x + w - 17, Y + 3, 60, '#ffdf9a', 0.3); }
    if (h > 70) { b.rect(X - 14, y + h - 27, 12, 16, '#c24a3a'); b.rect(X, y + h - 25, 14, 14, '#3f6fae'); }
};
const table: Art = (b, x, y, w, h, k) => { const cx = x + w / 2, cy = y + h / 2, wide = w > 70, p = wide ? 9 : 11; if (wide) for (let i = 0; i < 3; i++) for (const q of [y + h - 5, y + 4]) chair(b, x + w * (0.22 + i * 0.28), q, '#8a3a44'); else for (const q of [-1, 1]) chair(b, cx + q * 23, cy, '#8a3a44'); block(b, x + (wide ? 3 : p), y + p, w - (wide ? 6 : p * 2), h - p * 2, 7, lite(k.c, 0.16), 8); b.round(cx - 11, y + p + 9, 22, h - p * 2 - 12, 3, '#f0e6d4', 0.9); b.circle(cx, cy + 3, 4, BRASS); b.circle(cx, cy + 4, 2, '#fff2b0'); k.shine(cx, cy + 3, 58, '#ffc86a', 0.34, 1); };
const piano: Art = (b, x, y, w, h, k) => {
    if (w < 70 && h < 70) { block(b, x + 8, y + 6, w - 16, h - 14, 8, lite(k.c, 0.16), 14); b.circle(x + w / 2, y + h / 2 + 4, 10, '#ffe9b0'); b.circle(x + w / 2, y + h / 2 + 4, 6, '#fffbe8'); k.shine(x + w / 2, y + h / 2 + 4, 78, '#ffd890', 0.42); return; }
    along(b, x, y, w, h, (W, H) => { const L = W / 2, Q = H / 2; b.softRect(-L + 3, -Q - 1, W - 6, H - 6, 9, '#000000', 0.45); b.poly([-L, -Q, L, -Q, L, 0, L * 0.35, Q * 0.35, 0, Q, -L, Q], '#0c0b10'); b.poly([-L + 3, -Q + 5, L - 3, -Q + 5, L - 4, -2, L * 0.3, Q * 0.28, -2, Q - 4, -L + 3, Q - 4], '#2c2a38'); b.poly([-L + 16, -Q + 9, L - 8, -Q + 9, L * 0.25, Q * 0.1, -6, Q - 9, -L + 16, Q - 9], '#8a5a24'); for (let i = 0; i < 5; i++) b.line(-L + 18, -Q + 13 + i * (H - 30) / 5, L * 0.3 - i * 5, -Q + 11 + i * (H - 30) / 5, 1, '#ffe9a0', 0.8); b.rect(-L + 3, -Q + 5, 11, H - 9, '#f8f6ee'); for (let i = 0; i < H / 7 - 2; i++) b.rect(-L + 7, -Q + 8 + i * 7, 7, 3.4, '#101018'); });
};
const bed = (c: string, wood = ''): Art => (b, x, y, w, h, k) => { if (w < 70 && h < 70) { sofa(c)(b, x, y, w, h, k); return; } const f = wood || k.c; drop(b, x, y, w, h); along(b, x, y, w, h, (W, H) => { b.round(-W / 2, -H / 2, W, H, 6, dark(f, 0.3)); b.round(-W / 2 + 6, -H / 2 + 4, W - 10, H - 8, 6, '#f0ece0'); b.round(-W / 2 + 34, -H / 2 + 3, W - 38, H - 6, 6, dark(c, 0.15)); b.rect(-W / 2 + 34, -H / 2 + 4, 9, H - 8, lite(c, 0.4)); for (let i = 1; i < 4; i++) b.line(-W / 2 + 46 + i * 12, -H / 2 + 6, -W / 2 + 40 + i * 14, H / 2 - 6, 1.6, dark(c, 0.32)); const n = H > 80 ? 2 : 1; for (let i = 0; i < n; i++) b.round(-W / 2 + 10, -H / 2 + 8 + i * (H / 2 - 4), 19, H / n - 16, 7, '#ffffff'); b.round(-W / 2 - 1, -H / 2, 7, H, 3, lite(f, 0.1)); }); };
const jewels: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 11, '#6a4a34', 4); b.round(x + 5, y + 15, w - 10, h - 20, 3, '#1c3a5a'); const n = cols(w) * 2, m = rows(h); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const X = x + 6 + (i + 0.5) * (w - 12) / n, Y = y + 13 + (j + 0.5) * (h - 16) / m; if (k.r() < 0.5) { b.ring(X, Y, 7, 3, '#ffd45e'); b.circle(X, Y + 7, 3.4, pick(k, ['#ff5f7f', '#5cd8ff', '#8cf0a0'])); } else { b.rect(X - 3, Y - 12, 6, 24, '#8a5a34'); b.circle(X, Y, 7, '#ffd45e'); b.circle(X, Y, 5, '#ffffff'); b.line(X, Y, X, Y + 4, 1.4, '#22222c'); } } b.poly([x + 9, y + h - 8, x + 18, y + h - 8, x + 12, y + 17, x + 7, y + 17], '#ffffff', 0.25); b.frame(x + 5, y + 15, w - 10, h - 20, 3, 1.6, '#dff6ff', 0.6); k.shine(x + w / 2, y + h / 2, w * 0.7, '#cfe8ff', 0.2); };
const register: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 13, lite(k.c, 0.1), 4); const X = x + w / 2, Y = y + h / 2 + 4; b.round(X - 15, Y - 11, 30, 23, 4, '#8a2f3a'); b.round(X - 12, Y + 3, 24, 11, 3, '#2a3a34'); b.rect(X - 9, Y + 6, 15, 4, '#8cf0a0'); for (let i = 0; i < 8; i++) b.circle(X - 9 + (i % 4) * 6, Y - 2 - Math.floor(i / 4) * 5, 1.9, '#ffe9c0'); if (w > 70) { b.rect(x + 9, Y - 8, 14, 9, '#7fd08c'); b.circle(x + w - 16, Y, 7, BRASS); } if (h > 70) b.round(X - 12, y + h - 28, 24, 16, 3, '#3f6fae'); };
const cases: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy) => { const X = cx - 25, Y = cy - 24, c = pick(k, ['#8a4a34', '#4a5a7a', '#7a6a3a']); block(b, X, Y, 50, 48, 11, c, 6); b.rect(X + 9, Y + 12, 4, 34, lite(c, 0.35)); b.rect(X + 37, Y + 12, 4, 34, lite(c, 0.35)); b.arc(cx, Y + 9, 6, 0, PI, 2.6, '#1c1614'); });
const bench: Art = (b, x, y, w, h, k) => along(b, x, y, w, h, (W, H) => { b.softRect(-W / 2 + 5, -H / 4 - 5, W - 10, H / 2, 8, '#000000', 0.4); const c = pick(k, ['#9a6a40', '#8a5a38']); for (let i = 0; i < 4; i++) b.round(-W / 2 + 3, -H / 4 - 3 + i * (H / 8 + 2), W - 6, H / 8, 2, i % 2 ? c : lite(c, 0.12)); for (const q of [-1, 1]) b.rect(q * (W / 2 - 12) - 2.5, -H / 4 - 3, 5, H / 2 + 6, '#2c3238', 0.8); });
const amphora: Art = (b, x, y, w, h, k) => { const cx = x + w / 2, cy = y + h / 2, c = pick(k, ['#c8643c', '#3f86b0', '#d8b04c']); b.frame(x + 5, y + 6, w - 10, h - 12, 3, 3, '#b0283c'); for (const u of [-1, 1]) for (const v of [-1, 1]) b.circle(cx + u * (w / 2 - 5), cy + v * (h / 2 - 6), 4.5, BRASS); b.soft(cx + 3, cy - 5, 21, 17, '#000000', 0.45); b.circle(cx, cy - 2, 16, '#59646c'); b.circle(cx, cy + 1, 16, '#87949c'); b.circle(cx, cy + 3, 11, dark(c, 0.25)); b.circle(cx, cy + 4, 10, c); b.ring(cx, cy + 4, 7, 2, '#22222c', 0.7); b.circle(cx, cy + 4, 4, '#1a1410'); k.shine(cx, cy + 3, 46, '#ffe9b0', 0.24); };
const model: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 11, '#7a5a3c', 4); b.round(x + 4, y + 15, w - 8, h - 19, 3, '#d8c28a'); const cx = x + w / 2, cy = y + h / 2 + 6, u = Math.min(w, h) * 0.26; b.poly([cx - u, cy - u * 0.8, cx + u, cy - u * 0.8, cx, cy + 3], '#e8b850'); b.poly([cx + u, cy - u * 0.8, cx + u, cy + u, cx, cy + 3], '#a87828'); b.poly([cx - u, cy + u, cx + u, cy + u, cx, cy + 3], '#c89438'); b.poly([cx - u, cy - u * 0.8, cx - u, cy + u, cx, cy + 3], '#f8d880'); for (let i = 0; i < 5; i++) b.circle(x + 9 + k.r() * (w - 18), y + 19 + k.r() * (h - 27), 2.6, '#3f8a54'); };
const evidence: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 11, '#9aa6b8', 4); each(w, h, x, y + 5, (X, Y) => { b.round(X - 20, Y - 14, 40, 29, 4, '#e8f4ff', 0.45); b.frame(X - 20, Y - 14, 40, 29, 4, 1.4, '#ffffff', 0.6); b.rect(X - 20, Y + 10, 40, 5, '#e83a4a'); const q = Math.floor(k.r() * 3); if (q === 0) { b.rect(X - 12, Y - 2, 22, 6, '#23262e'); b.rect(X - 12, Y - 10, 7, 11, '#23262e'); } else if (q === 1) { b.at(X, Y - 2, 0.5, 1); b.poly([0, 2.5, 16, 0, 0, -2.5], '#c8d4e0'); b.rect(-13, -2.5, 13, 5, '#5a3424'); b.reset(); } else { b.round(X - 11, Y - 9, 22, 15, 2, '#5aa868'); b.circle(X, Y - 1.5, 4, '#2f6a40'); } }); };
const controls: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 13, '#3c4e5c', 6); each(w, h, x, y + 3, (X, Y) => { screen(b, X - 20, Y - 1, 25, 18, k.a, k); b.round(X + 9, Y - 1, 13, 18, 3, '#22303a'); for (let q = 0; q < 6; q++) b.circle(X + 12.5 + (q % 2) * 6, Y + 3 + Math.floor(q / 2) * 5, 1.9, ['#ff5f7f', '#ffd45e', '#8cf0a0'][q % 3]); b.round(X - 19, Y - 12, 24, 7, 2, '#c8d6dc'); }); };
const FLASK: [number, number, string][] = [[-14, 3, '#ff7ac0'], [0, -5, '#7dffb0'], [13, 6, '#ffd45e']];
const lab: Art = (b, x, y, w, h, k) => { block(b, x, y, w, h, 11, '#c8d6dc', 4); each(w, h, x, y + 5, (X, Y, i, j) => { if ((i + j) % 2) { b.circle(X - 6, Y, 13, '#2c3a44'); b.limb(X - 6, Y - 6, X - 6, Y + 13, 7, '#ffffff'); b.limb(X - 6, Y + 11, X + 4, Y + 11, 6, '#8a9aa6'); b.circle(X - 6, Y - 8, 4.5, k.a); } else for (const q of FLASK) { b.circle(X + q[0], Y + q[1], 8.5, '#eafcff', 0.95); b.circle(X + q[0], Y + q[1], 6.6, q[2]); b.circle(X + q[0] - 2, Y + q[1] + 2.4, 1.8, '#ffffff'); k.shine(X + q[0], Y + q[1], 22, q[2], 0.22); } }); };
const cryo: Art = (b, x, y, w, h, k) => { drop(b, x, y, w, h); along(b, x, y, w, h, (W, H) => { b.round(-W / 2, -H / 2, W, H, 14, '#4c5f6c'); b.round(-W / 2 + 2, -H / 2 + 5, W - 4, H - 8, 13, '#8aa0ac'); b.round(-W / 2 + 9, -H / 2 + 12, W - 18, H - 22, 10, '#123a48'); b.soft(0, 1, W / 2 - 8, H / 2 - 9, k.a, 0.75, 0.2); if (W > 70) { b.ellipse(-3, 1, W * 0.24, 8, '#0c2a34', 0.75); b.circle(W * 0.26, 1, 7, '#0c2a34', 0.75); } b.poly([-W / 2 + 16, H / 2 - 13, -W / 2 + 27, H / 2 - 13, -W / 2 + 21, -H / 2 + 15, -W / 2 + 14, -H / 2 + 15], '#ffffff', 0.3); }); k.shine(x + w / 2, y + h / 2, Math.max(w, h) * 0.75, k.a, 0.36, 2); };
const planks = (b: Painter, x: number, y: number, w: number, h: number) => { drop(b, x, y, w, h); for (let i = 0; i < 5; i++) b.rect(x + 1, y + 1 + i * (h - 4) / 5, w - 2, (h - 4) / 5 - 2.5, i % 2 ? '#8a6238' : '#7a5430'); };
const pallet = (gold: boolean): Art => (b, x, y, w, h, k) => {
    planks(b, x, y, w, h);
    const p = 7, n = Math.max(2, Math.floor((w - p * 2) / 16)), m = Math.max(3, Math.floor((h - p * 2) / 11)), H = (h - p * 2) / m, W = (w - p * 2) / n - 1.5;
    for (let j = m - 1; j >= 0; j--) for (let i = 0; i < n; i++) { const X = x + p + i * (W + 1.5), Y = y + p + j * H; if (gold) { b.rect(X, Y, W, H, '#a86f14'); b.round(X, Y + 3, W, H - 2, 1.5, (i + j) % 2 ? '#ffd650' : '#f6c238'); b.rect(X + 2, Y + H - 2, W - 4, 1.6, '#fff4b8'); } else { b.rect(X, Y, W, H, '#2f6a44'); b.round(X, Y + 3, W, H - 2, 1.5, (i + j) % 2 ? '#7fd08c' : '#6cbf7c'); b.rect(X + W / 2 - 2, Y + 3, 4, H - 2, '#f0ead0'); } }
    if (gold) k.shine(x + w / 2, y + h / 2, w * 0.8, '#ffcf5a', 0.3, 2);
};
const counting: Art = (b, x, y, w, h, k) => { desk('#3c4450', false)(b, x, y, w, h, k); const X = x + w / 2, Y = y + h / 2 + 4; b.round(X - 16, Y - 10, 32, 22, 4, '#dde3ea'); b.rect(X - 12, Y + 3, 24, 5, '#22303a'); b.rect(X - 10, Y + 4, 11, 3, '#8cf0a0'); b.rect(X - 9, Y - 14, 18, 9, '#7fd08c'); };
const bunk = bed('#6f8094', '#59666a');
const mess: Art = (b, x, y, w, h) => { const cx = x + w / 2, cy = y + h / 2; for (const u of [-1, 1]) for (const v of [-1, 1]) chair(b, cx + u * (w / 2 - 12), cy + v * (h / 2 - 8), '#8a9698'); block(b, x + 7, y + 13, w - 14, h - 25, 7, '#b4bfc0', 5); b.round(cx - 12, cy - 5, 24, 15, 3, '#d88a3c'); b.circle(cx - 5, cy + 3, 4.6, '#f4ecd8'); b.rect(cx + 3, cy - 1, 6, 8, '#7fb05a'); };
const toilet: Art = (b, x, y, w, h, k) => { if (w > 70 || h > 70) { bunk(b, x, y, w, h, k); return; } const cx = x + w / 2, cy = y + h / 2, c = '#cfd8d8'; b.soft(cx + 2, cy - 8, 24, 22, '#000000', 0.45); b.round(cx - 17, cy + 8, 34, 17, 4, dark(c, 0.25)); b.round(cx - 17, cy + 11, 34, 14, 4, c); b.circle(cx + 9, cy + 18, 2.4, '#7d8898'); b.ellipse(cx, cy - 7, 14, 17, dark(c, 0.35)); b.ellipse(cx, cy - 4, 14, 16, c); b.ellipse(cx, cy - 5, 9, 11, '#4a7a8a'); b.ellipse(cx, cy - 7, 7, 8, '#8fd0e0'); };
const weights: Art = (b, x, y, w, h) => along(b, x, y, w, h, (W, H) => { const q = W / 2 - 18; b.softRect(-W / 2 + 6, -10, W - 12, 18, 8, '#000000', 0.4); b.round(-W / 2 + 5, -10, W - 10, 20, 6, '#6a2c30'); b.round(-W / 2 + 7, -8, W - 14, 17, 5, '#b0444a'); b.limb(q, -H / 2 + 5, q, H / 2 - 5, 4, '#d8dee4'); for (const v of [-1, 1]) { b.round(q - 10, v * (H / 2 - 9) - 4, 20, 8, 2, '#1c2226'); b.round(q - 7, v * (H / 2 - 16) - 3, 14, 6, 2, '#39444a'); } });
const sacks: Art = (b, x, y, w, h, k) => { planks(b, x, y, w, h); const n = cols(w) * 2, m = rows(h) * 2, W = (w - 10) / n, H = (h - 10) / m; for (let j = m - 1; j >= 0; j--) for (let i = 0; i < n; i++) { if (k.r() < 0.2) continue; const c = pick(k, ['#d8c8a0', '#c8b48a', '#b8a078']); b.round(x + 5 + i * W, y + 5 + j * H, W - 2, H, 7, dark(c, 0.35)); b.round(x + 5 + i * W, y + 9 + j * H, W - 2, H - 4, 7, c); } };
const rope: Art = (b, x, y, w, h, k) => each(w, h, x, y, (cx, cy) => { b.soft(cx + 2, cy - 4, 28, 25, '#000000', 0.45, 0.6); for (let q = 0; q < 4; q++) { b.ring(cx, cy + q * 0.8, 23 - q * 5, 5.6, '#7a5a34'); b.ring(cx, cy + q * 0.8 + 1, 23 - q * 5, 3.6, q % 2 ? '#d8b27a' : '#c89e62'); } b.limb(cx + 18, cy - 14, cx + 27, cy - 22, 5, '#c89e62'); if (k.r() < 0.4) b.ring(cx, cy + 2, 13, 8, '#ff7a3c'); });
const boat: Art = (b, x, y, w, h, k) => { if (w < 70 && h < 70) { rope(b, x, y, w, h, k); return; } along(b, x, y, w, h, (W, H) => { const L = W / 2, Q = H / 2 - 5, hull = (s: number) => [-L * s, -Q * 0.75 * s, L * 0.35 * s, -Q * s, L * s, 0, L * 0.35 * s, Q * s, -L * s, Q * 0.75 * s]; b.softRect(-L + 6, -Q, W - 14, H - 14, 9, '#000000', 0.42); b.poly(hull(1), '#e8e2d2'); b.poly(hull(0.93), '#2f6f9a'); b.poly(hull(0.8), '#7a4c30'); for (const q of [-0.45, 0, 0.35]) b.rect(L * q, -Q * 0.72, 8, Q * 1.44, '#b8824c'); b.limb(-L * 0.6, -Q * 0.9, L * 0.4, Q * 0.7, 3.4, '#d8b27a'); }); };
const trolley: Art = (b, x, y, w, h, k) => { for (const u of [6, w - 6]) for (const v of [5, h - 7]) b.circle(x + u, y + v, 4.5, '#14161c'); block(b, x + 2, y + 3, w - 4, h - 7, 8, '#8a94a4', 5); pallet(true)(b, x + 7, y + 12, w - 14, h - 22, k); b.limb(x + 5, y + h - 4, x + w - 5, y + h - 4, 4, '#d8dee8'); };

/** Tall furniture (blocks sight) and low furniture (does not) for every building, by Prop.style. */
const SETS: Record<string, [Art[], Art[]]> = {
    pawn: [[books, tvs, guitars, clock], [jewels, register, sofa('#8a5a3a'), cases]],
    mansion: [[books, wardrobe, plant, armour], [bed('#a03a50'), sofa('#3f6a5a'), piano, table]],
    museum: [[dino, statue, sarcophagus, vitrine], [jewels, bench, amphora, model]],
    casino: [[slots, bottles, plant, aquarium], [roulette, poker, craps, sofa('#b0306a')]],
    evidence: [[boxes, cabinet, lockers, board], [desk('#5c6a80', true), evidence, cases, desk('#5c6a80', false)]],
    bank: [[deposit, pillar, plant, cabinet], [desk('', true), sofa('#2f5a80'), trolley, desk('', false)]],
    lab: [[servers, tank, flasks, arm], [lab, controls, desk('#8a9aa4', true), cryo]],
    reserve: [[goldRack, pillar, servers, deposit], [pallet(true), pallet(false), counting, desk('', true)]],
    jail: [[cage, lockers, boxes, barrels], [bunk, mess, toilet, weights]],
    harbor: [[container, crates, barrels, container], [sacks, rope, boat, cases]],
};

export function drawProp(b: Painter, p: Prop, th: Theme, shine: AddShine) {
    const set = (SETS[th.id] || SETS.pawn)[p.tall ? 0 : 1];
    set[p.style % set.length](b, p.x * S + 4, p.y * S + 5, p.w * S - 8, p.h * S - 8, { c: th.furniture, a: th.accent, t: th.trim, r: mulberry(p.x * 7919 + p.y * 104729 + p.style), shine });
    b.reset();
}
