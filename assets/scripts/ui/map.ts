// The campaign map: ten city districts along one winding road. Upwards in portrait, sideways in landscape.
import type { Node } from 'cc';
import { CHAPTERS, LEVELS_PER_CHAPTER, themeOf } from '../data';
import { Painter, child, mix } from '../draw';
import { tr } from '../i18n';
import type { Main } from '../Main';
import { clamp, hash, lerp } from '../util';
import { enemyArt, landmark, thiefArt } from './art';
import { icon, star } from './icons';
import { DIM, GOLD, INK, Kit, RED, STEEL, Scroller, TXT, outBack, outCubic } from './kit';
import { LAST, bits, chapterStars, current, finished, isBoss, passed, totalStars, unlocked } from './progress';

export class LevelMap {
    private grounds: Painter[] = [];
    private root: Node;
    private key = '';
    private roll = new Scroller();
    private walk = 1; private from = 0; private to = 0;
    private shake = 0; private shook = 0;

    constructor(parent: Node) { this.root = child(parent, 'map'); this.root.active = false; }
    show(on: boolean) { if (this.root.active !== on) this.root.active = on; }

    private step = 156; private head = 400; private len = 1960; private amp = 200; private p = true;
    private measure(ui: Kit) {
        this.p = ui.portrait;
        this.step = this.p ? 156 : 172; this.head = this.p ? 420 : 470; this.amp = this.p ? 205 : 118;
        this.len = this.head + this.step * LEVELS_PER_CHAPTER;
    }
    private along(id: number) { const c = Math.floor((id - 1) / LEVELS_PER_CHAPTER), i = (id - 1) % LEVELS_PER_CHAPTER; return c * this.len + this.head + i * this.step; }
    private bend(s: number) { const c = Math.floor(s / this.len), q = s - c * this.len - this.head, i = q / this.step; return this.amp * Math.sin(i * 1.02 + c * 1.9) * clamp((i + 1.6) / 1.6, 0, 1) * clamp((11 - i) / 2, 0, 1); }
    private view(ui: Kit) { return this.p ? ui.H : ui.R - ui.L; }
    private max(ui: Kit) { return this.len * CHAPTERS.length + (this.p ? 260 : 200) - this.view(ui); }
    private sx(ui: Kit, s: number, c: number) { return this.p ? c : ui.L + s - this.roll.at; }
    private sy(ui: Kit, s: number, c: number) { return this.p ? -ui.H / 2 + 130 + s - this.roll.at : c - 14; }

    /** Centres the map on a level. from: animate the thief walking there from this level. */
    focus(ui: Kit, id: number, from = 0) {
        this.measure(ui);
        const at = (n: number) => clamp(this.along(n) - this.view(ui) * (this.p ? 0.42 : 0.5), 0, this.max(ui));
        this.roll.v = 0; this.to = id; this.from = from || id; this.walk = from ? 0 : 1;
        if (from) { this.roll.at = at(from); this.roll.goal = at(id); } else { this.roll.at = at(id); this.roll.goal = null; }
    }

    // The ground never changes, so each district is drawn once and then only moved.
    private build(ui: Kit) {
        const key = `${Math.round(ui.W)}x${Math.round(ui.H)}${ui.mir}`;
        if (key === this.key) return;
        if (this.key && this.to) { this.measure(ui); this.focus(ui, this.to); }
        this.key = key;
        const wide = this.p ? ui.W : ui.H, lanes = this.p ? 6 : 6, gap = wide / lanes;
        CHAPTERS.forEach((ch, c) => {
            const g = this.grounds[c] || (this.grounds[c] = new Painter(this.root, 'district')), th = themeOf(ch.theme), nx = themeOf(CHAPTERS[Math.min(c + 1, CHAPTERS.length - 1)].theme), base = (t: typeof th) => mix(mix(t.wallFace, t.accent, 0.1), '#0a0c1c', 0.5), n = 24;
            g.mirror = ui.mir;
            g.begin();
            const R = (s: number, k: number, w: number, d: number, hex: string, a = 1) => { if (this.p) g.rect(k, s, d, w, hex, a); else g.rect(s, k, w, d, hex, a); };
            for (let i = 0; i < n; i++) R((this.len * i) / n - 1, -wide / 2, this.len / n + 2, wide, mix(base(th), base(nx), clamp((i - n * 0.72) / (n * 0.28), 0, 1)));
            const road = mix(base(th), '#ffffff', 0.09);
            // Streets
            for (let q = 0; q < this.len; q += this.step) if (q > this.head * 0.8) R(q + this.step * 0.5 - 9, -wide / 2, 18, wide, road, 0.5);
            for (let l = 1; l < lanes; l++) R(0, -wide / 2 + l * gap - 7, this.len, 14, road, 0.35);
            // Roofs
            for (let r = 0; r * this.step < this.len - this.step * 0.5; r++) for (let l = 0; l < lanes; l++) {
                const s = r * this.step + (this.head % this.step) - this.step / 2, k = -wide / 2 + l * gap, h = hash(c, r, l, 5), mid = k + gap / 2, w = this.step - 34, d = gap - 26;
                if (Math.abs(mid - this.bend(s + this.step / 2 + c * this.len)) < gap * 0.92 || (s < this.head - this.step * 0.4 && Math.abs(mid) < (this.p ? 250 : 210))) continue;
                const kind = h % 7, col = mix(mix(th.wallFace, '#0a0c1c', 0.2 + (h % 4) * 0.05), th.accent, 0.05 + (h % 5) * 0.03), x0 = s + 17, y0 = k + 13;
                if (kind === 0) { for (let i = 0; i < 5; i++) { const a = x0 + 16 + ((h >> (i * 3)) % Math.max(20, w - 32)), b = y0 + 14 + ((h >> (i * 4 + 2)) % Math.max(16, d - 28)); const px = this.p ? b : a, py = this.p ? a : b; g.circle(px + 3, py - 4, 17, '#000000', 0.22); g.circle(px, py, 17, '#1e4a3a'); g.circle(px - 3, py + 4, 10, '#2c6a4c'); } continue; }
                const dep = kind === 1 ? d * 0.55 : d, wd = kind === 2 ? w * 0.6 : w;
                R(x0 + 5, y0 - 7, wd, dep, '#000000', 0.28); R(x0, y0, wd, dep, mix(col, '#000000', 0.35)); R(x0 + 5, y0 + 5, wd - 10, dep - 10, col); R(x0 + 5, y0 + 5, wd - 10, 5, '#ffffff', 0.05);
                if (kind < 5) R(x0 + wd * 0.24, y0 + dep * 0.3, 20, 16, mix(col, '#ffffff', 0.16)); else R(x0 + wd * 0.5, y0 + dep * 0.22, wd * 0.3, dep * 0.5, mix(col, '#ffffff', 0.09));
                if (h % 3 === 0) for (let i = 0; i < 3; i++) R(x0 + 14 + i * 22, y0 + dep - 20, 10, 8, '#ffcf70', 0.55); else if (h % 3 === 1) R(x0 + wd - 26, y0 + 12, 12, 12, th.accent, 0.4);
            }
            // The main road
            for (const q of [0, 1]) for (let s = 0; s < this.len; s += 13) { const a = this.bend(c * this.len + s), hex = q ? mix(road, '#ffffff', 0.05) : '#05060f'; g.circle(this.p ? a : s, this.p ? s : a, q ? 27 : 33, hex, q ? 1 : 0.16); }
            // Plaza for the landmark
            const px = this.p ? 0 : this.head * 0.42, py = this.p ? this.head * 0.42 : 0;
            for (const q of [1, 0.86]) g.circle(px, py, 196 * q, q === 1 ? road : mix(base(th), th.accent, 0.12), q === 1 ? 0.8 : 1);
            g.end();
        });
    }

    draw(m: Main, dt: number) {
        const { ui, hud: h, pop: o, save: s } = m, p = ui.portrait;
        this.measure(ui);
        this.build(ui);
        if (!this.to) this.focus(ui, current(s));
        const max = this.max(ui);
        this.roll.step(ui, dt, p ? -ui.dy : -ui.dx, max);
        const at = this.roll.at, span = this.view(ui), now = current(s), t = ui.reduced ? 0 : ui.t, lo = p ? -160 : -200;
        this.grounds.forEach((g, c) => {
            const on = (c + 1) * this.len - at > lo - 200 && c * this.len - at < span + 200;
            if (g.node.active !== on) g.node.active = on;
            if (on) { const x = this.sx(ui, c * this.len, 0), y = this.sy(ui, c * this.len, 0) + (p ? 0 : 14); g.node.setPosition(ui.mir ? -x : x, y, 0); }
        });
        const seen = (q: number) => q - at > lo - 80 && q - at < span + 100;
        // Landmarks with the chapter name
        CHAPTERS.forEach((ch, c) => {
            const q = c * this.len + this.head * 0.42;
            if (q - at < -340 || q - at > span + 340) return;
            const x = this.sx(ui, q, 0), y = this.sy(ui, q, 0) + (p ? 0 : 14), open = unlocked(s, c * LEVELS_PER_CHAPTER + 1), th = themeOf(ch.theme);
            landmark(h, ch.theme, x, y - 44, 1.12, t, 1);
            if (!open) { h.circle(x, y, 172, '#090b18', 0.66); icon(h, 'lock', x, y + 34, 1.8, DIM); }
            h.round(x - 170, y - 142, 340, 90, 22, INK, 0.92); h.frame(x - 170, y - 142, 340, 90, 22, 2.5, open ? th.accent : '#3a3f5c', 0.9);
            h.fit(ch.name, x, y - 82, 29, 310, open ? TXT : DIM);
            h.fit(tr('Chapter {0}', c + 1), x - 150, y - 120, 22, 170, open ? th.accent : DIM, 0, 1, true);
            star(h, x + 138, y - 119, 12, open); h.text(`${chapterStars(s, c + 1)}/30`, x + 118, y - 120, 22, open ? GOLD : DIM, 2);
        });
        // Road
        const first = clamp(Math.floor(at / this.len), 0, 9) * LEVELS_PER_CHAPTER + 1;
        for (let id = Math.max(1, first - 1); id < Math.min(LAST, first + 21); id++) {
            const a = this.along(id), b = this.along(id + 1), done = passed(s, id);
            if (b < at + lo || a > at + span + 100) continue;
            const n = isBoss(id) ? 0 : 5;
            for (let k = done ? 2 : 1; k < n; k++) { const q = lerp(a, b, k / n), c = this.bend(q); if (seen(q)) h.circle(this.sx(ui, q, c), this.sy(ui, q, c), done ? 7 : 5.5, done ? GOLD : '#c8cce8', done ? 0.9 : 0.28); }
        }
        // Levels
        const strict = ui.tap !== null, hy = p ? ui.T - 112 : ui.T - 100, by = ui.B + (p ? 130 : 112);
        for (let id = Math.max(1, first - 1); id <= Math.min(LAST, first + 21); id++) {
            const q = this.along(id);
            if (!seen(q)) continue;
            const c = this.bend(q), x = this.sx(ui, q, c) + (this.shook === id ? Math.sin(this.shake * 50) * this.shake * 14 : 0), y = this.sy(ui, q, c), open = unlocked(s, id), done = finished(s, id), skip = !done && passed(s, id), th = themeOf(CHAPTERS[Math.floor((id - 1) / 10)].theme), boss = isBoss(id), cur = id === now, r = boss ? 56 : 45, down = ui.pressed(x - r, y - r, r * 2, r * 2, true), k = down ? 0.92 : 1;
            if (cur) { const u = (t * 0.7) % 1; h.ring(x, y, r + 6 + u * 34, 5, GOLD, 1 - u); h.circle(x, y, r + 12, GOLD, 0.22); }
            const face = cur ? GOLD : done ? th.accent : skip ? '#7a80a4' : open ? STEEL : '#2c3050';
            h.circle(x, y - 7, r * k, mix(face, '#05060f', 0.6)); h.circle(x, y, r * k, face); h.circle(x, y, (r - 6) * k, mix(face, '#0b0d1c', done || cur ? 0.14 : 0.3));
            if (boss) {
                for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + t * 0.15; h.poly([x + Math.cos(a - 0.17) * r, y + Math.sin(a - 0.17) * r, x + Math.cos(a) * (r + 15), y + Math.sin(a) * (r + 15), x + Math.cos(a + 0.17) * r, y + Math.sin(a + 0.17) * r], open ? RED : '#3a3f5c'); }
                h.circle(x, y, r - 8, open ? '#3a1424' : '#1c2038');
                if (open) enemyArt(h, CHAPTERS[Math.floor((id - 1) / 10)].boss[0], x - 4, y, Math.PI / 2 + Math.sin(t) * 0.2, 1.35, t); else icon(h, 'skull', x, y, 1.25, '#5a6088');
                h.round(x - 30, y - r - 12, 60, 34, 15, open ? RED : '#2c3050'); h.text(String(id), x, y - r + 5, 24, open ? '#ffffff' : DIM);
            } else { if (!open) { icon(h, 'lock', x, y + 12, 0.72, '#6a70a0'); h.text(String(id), x, y - 21, 21, '#8a90b8'); } else h.text(String(id), x, y + 1, id > 99 ? 32 : 37, '#17142a'); }
            if (done || skip) { const v = s.stars[id] || 0, n = bits(v), sy = y - r - (boss ? 28 : 8); for (let i = 0; i < 3; i++) star(h, x + (i - 1) * 27, sy - (i === 1 ? 5 : 0), 14, i < n); }
            if (strict && ui.tap && ui.tap.y < hy && ui.tap.y > by && ui.hot(x - r - 8, y - r - 8, r * 2 + 16, r * 2 + 16, true)) {
                if (open) { m.snd.play('tap'); ui.buzz(8); m.openLevel(id); return; }
                m.snd.play('deny'); this.shake = 0.4; this.shook = id; m.note(tr('Finish level {0} first', id - 1));
            }
        }
        this.shake = Math.max(0, this.shake - dt); if (this.shake) ui.busy = true;
        // The thief, on his way to the next job
        if (this.walk < 1) { this.walk = Math.min(1, this.walk + dt / 1.1); ui.busy = true; }
        const k = outCubic(this.walk), a = this.along(this.from), b = this.along(this.to), q = lerp(a, b, k), c = this.bend(q), r = isBoss(this.to) ? 74 : 62;
        if (seen(q)) thiefArt(h, this.sx(ui, q, c) + (p ? r : 0), this.sy(ui, q, c) + (p ? 0 : r) + Math.abs(Math.sin(t * 2.4)) * 4, p ? Math.PI / 2 : 0, 1.35 * (this.walk < 1 ? 1 : outBack(1)), s.outfit, this.walk < 1 ? k * 20 : 0, t);
        // Bars
        const w = ui.W + 4, ch = clamp(Math.floor((at + span * 0.45) / this.len), 0, 9), th = themeOf(CHAPTERS[ch].theme);
        o.rect(-w / 2, hy, w, ui.H / 2 - hy, INK, 0.94); o.rect(-w / 2, hy - 3, w, 3, th.accent, 0.8); for (let i = 0; i < 4; i++) o.rect(-w / 2, hy - 8 - i * 6, w, 6, '#05060f', 0.32 - i * 0.075);
        o.fit(CHAPTERS[ch].name, 0, ui.T - 44, 36, ui.R - ui.L - 330, TXT); o.fit(tr('Chapter {0}', ch + 1), 0, ui.T - 82, 23, 300, th.accent);
        star(o, ui.R - 40, ui.T - 56, 21, true); o.fit(String(totalStars(s)), ui.R - 70, ui.T - 57, 33, 80, GOLD, 2);
        if (ui.round(o, 'back', ui.L + 58, ui.T - 56, 36) || ui.back) { m.go('title'); return; }
        o.rect(-w / 2, -ui.H / 2, w, by + ui.H / 2 - 10, INK, 0.94); o.rect(-w / 2, by - 10, w, 3, th.accent, 0.8); for (let i = 0; i < 4; i++) o.rect(-w / 2, by - 7 + i * 6, w, 6, '#05060f', 0.32 - i * 0.075);
        const cy = ui.B + (p ? 62 : 52), jump = (d: number) => { m.snd.play('swoosh'); this.roll.goal = clamp((ch + d) * this.len + this.head + this.step * 4 - span / 2, 0, max); };
        if (ui.round(o, 'back', ui.L + 62, cy, 38, ch > 0 ? STEEL : '#4a5078') && ch > 0) jump(-1);
        if (ui.round(o, 'next', ui.R - 62, cy, 38, ch < 9 ? STEEL : '#4a5078') && ch < 9) jump(1);
        const off = Math.abs(this.along(now) - at - span * (p ? 0.42 : 0.5)) > span * 0.75, lab = tr('PLAY LEVEL {0}', now);
        if (ui.button(o, lab, 0, cy, Math.min(430, ui.R - ui.L - 240), 86, GOLD, true, 34, 'play', true)) { if (off) { this.roll.goal = clamp(this.along(now) - span * (p ? 0.42 : 0.5), 0, max); } m.openLevel(now); }
    }
}
