import { Node } from 'cc';
import { Overlay, Painter, child, mix } from './draw';
import { GADGETS } from './data';
import { LM, T } from './level';
import { Guard, World } from './world';
import { clamp, dist, lerp } from './util';

export const TILE = 64;
interface Fx { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string; r: number }
interface Float { s: string; x: number; y: number; t: number; color: string }

export class WorldView {
    readonly root: Node;
    private back: Painter;
    private front: Painter;
    private top: Painter;
    private light: Overlay;
    private fog: Overlay;
    private fogNow: Float32Array;
    private fogGoal: Float32Array;
    private seen: Uint8Array;
    private seenAt = -1;
    private seenDoors = -1;
    private fogT = 0;
    private fx: Fx[] = [];
    private floats: Float[] = [];
    private shake = 0;
    camX: number;
    camY: number;
    time = 0;

    constructor(parent: Node, public w: World) {
        this.root = child(parent, 'world');
        const lv = w.lv;
        this.back = new Painter(this.root, 'back');
        this.light = new Overlay(this.root, 'light', lv.w * LM, lv.h * LM, lv.w * TILE, lv.h * TILE);
        this.front = new Painter(this.root, 'front');
        this.fog = new Overlay(this.root, 'fog', lv.w, lv.h, lv.w * TILE, lv.h * TILE);
        this.top = new Painter(this.root, 'top');
        this.fogNow = new Float32Array(lv.w * lv.h).fill(1);
        this.fogGoal = new Float32Array(lv.w * lv.h).fill(1);
        this.seen = new Uint8Array(lv.w * lv.h);
        this.camX = w.p.x;
        this.camY = w.p.y;
        this.drawStatic();
    }

    destroy() { this.light.destroy(); this.fog.destroy(); this.root.destroy(); }

    // ------------------------------------------------------------ static scenery
    private drawStatic() {
        const lv = this.w.lv, th = lv.theme, b = this.back, S = TILE;
        b.begin();
        b.rect(-S * 12, -S * 12, (lv.w + 24) * S, (lv.h + 24) * S, '#07080f');
        for (const r of lv.rooms) {
            const tint = r.id === lv.vaultRoom ? mix(th.floorA, th.accent, 0.16) : r.id % 3 === 0 ? mix(th.floorA, '#000000', 0.1) : th.floorA;
            b.rect(r.x * S, r.y * S, r.w * S, r.h * S, tint);
            const alt = mix(tint, th.floorB, 0.75);
            const planks = th.id === 'mansion' || th.id === 'pawn';
            for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
                if (planks) { if (x === 0) b.rect(r.x * S, (r.y + y) * S, r.w * S, 2, '#000000', 0.16); if ((x * 7 + y * 3) % 4 === 0) b.rect((r.x + x) * S, (r.y + y) * S, 2, S, '#000000', 0.14); } else if ((x + y) % 2) b.rect((r.x + x) * S, (r.y + y) * S, S, S, alt);
            }
            // Rug in larger rooms
            if (r.w >= 6 && r.h >= 5 && r.id !== lv.vaultRoom) {
                b.round((r.x + 1.3) * S, (r.y + 1.3) * S, (r.w - 2.6) * S, (r.h - 2.6) * S, 14, th.accent, 0.13);
                b.frame((r.x + 1.5) * S, (r.y + 1.5) * S, (r.w - 3) * S, (r.h - 3) * S, 10, 3, th.trim, 0.28);
            }
        }
        for (const d of lv.doors) b.rect(d.x * S, d.y * S, S, S, mix(th.floorA, '#000000', 0.25));
        // Walls, with a lit face where the wall looks down onto a floor
        for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
            if (lv.tile(x, y) !== T.WALL) continue;
            b.rect(x * S, y * S, S, S, th.wall);
        }
        for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
            if (lv.tile(x, y) !== T.WALL) continue;
            if (y > 0 && lv.tile(x, y - 1) !== T.WALL) { b.rect(x * S, y * S, S, S * 0.42, th.wallFace); b.rect(x * S, y * S + S * 0.42, S, 4, th.trim, 0.75); b.rect(x * S, (y - 1) * S + S * 0.76, S, S * 0.24, '#000000', 0.22); }
            if (y < lv.h - 1 && lv.tile(x, y + 1) !== T.WALL) b.rect(x * S, y * S + S - 4, S, 4, th.trim, 0.4);
            if (lv.tile(x + 1, y) !== T.WALL && x < lv.w - 1) b.rect(x * S + S - 4, y * S, 4, S, th.trim, 0.4);
            if (lv.tile(x - 1, y) !== T.WALL && x > 0) b.rect(x * S, y * S, 4, S, th.trim, 0.4);
        }
        for (let i = 0; i < lv.glass.length; i++) if (lv.glass[i]) {
            const x = (i % lv.w) * S, y = Math.floor(i / lv.w) * S;
            for (let k = 0; k < 6; k++) { const px = x + 10 + ((k * 29 + i * 13) % 44), py = y + 8 + ((k * 37 + i * 7) % 46); b.poly([px, py, px + 9, py + 4, px + 3, py + 11], '#d6f4ff', 0.75); }
        }
        for (const p of lv.props) this.drawProp(p.x * S, p.y * S, p.w * S, p.h * S, p.tall, p.style);
        // Van parking spot
        const ex = lv.exitX * S, ey = lv.exitY * S;
        b.round(ex - 38, ey - 38, 76, 76, 12, '#2fd07f', 0.28);
        b.frame(ex - 38, ey - 38, 76, 76, 12, 4, '#5cff9d', 0.8);
        b.end();
    }

    private drawProp(x: number, y: number, w: number, h: number, tall: boolean, style: number) {
        const b = this.back, th = this.w.lv.theme, c = th.furniture, m = 5;
        b.round(x + m + 3, y + m - 6, w - m * 2, h - m * 2 + 2, 8, '#000000', 0.35);
        if (tall) {
            b.round(x + m, y + m, w - m * 2, h - m * 2, 7, mix(c, '#000000', 0.35));
            b.round(x + m, y + m + 9, w - m * 2, h - m * 2 - 9, 7, c);
            b.round(x + m + 6, y + m + 15, w - m * 2 - 12, h - m * 2 - 21, 5, mix(c, '#ffffff', 0.12));
            if (style === 0) for (let i = 0; i < 4; i++) b.rect(x + 16 + i * ((w - 32) / 4), y + 24, (w - 44) / 5, h - 40, ['#c25a4a', '#4a7ac2', '#d9b04a', '#5aa86a'][i], 0.85);
            else if (style === 1) { b.line(x + 14, y + 22, x + w - 14, y + h - 14, 4, mix(c, '#000000', 0.3)); b.line(x + w - 14, y + 22, x + 14, y + h - 14, 4, mix(c, '#000000', 0.3)); } else if (style === 2) { b.circle(x + w / 2, y + h / 2 + 4, Math.min(w, h) * 0.3, '#2f7a4c'); b.circle(x + w / 2 - 7, y + h / 2 + 10, Math.min(w, h) * 0.17, '#48a866'); } else b.rect(x + w / 2 - 2, y + 20, 4, h - 32, mix(c, '#000000', 0.35));
        } else {
            b.round(x + m + 2, y + m + 2, w - m * 2 - 4, h - m * 2 - 4, 12, mix(c, '#ffffff', 0.18));
            b.round(x + m + 7, y + m + 8, w - m * 2 - 14, h - m * 2 - 15, 9, mix(c, '#ffffff', 0.3));
            if (style === 0) b.rect(x + w / 2 - 9, y + h / 2 - 6, 18, 13, '#f2ead6', 0.9);
            else if (style === 1) { b.circle(x + w / 2, y + h / 2, 7, '#e8e4da'); b.circle(x + w / 2, y + h / 2, 4, '#6b4a34'); } else if (style === 2) b.circle(x + w / 2 + 6, y + h / 2 + 3, 5, th.accent, 0.9);
        }
    }

    // ------------------------------------------------------------ fog of war
    private updateFog(dt: number) {
        const w = this.w, lv = w.lv, p = w.p;
        const at = lv.idx(Math.floor(p.x), Math.floor(p.y));
        let doors = 0;
        lv.doors.forEach((d, i) => { if (d.open >= 0.5) doors = (doors * 31 + i + 1) | 0; });
        if (at !== this.seenAt || doors !== this.seenDoors) {
            this.seenAt = at;
            this.seenDoors = doors;
            for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
                const i = y * lv.w + x, d = dist(x + 0.5, y + 0.5, p.x, p.y);
                let vis = false;
                if (d < 13) {
                    if (lv.opaque(x, y)) {
                        const dx = (x + 0.5 - p.x) / (d || 1), dy = (y + 0.5 - p.y) / (d || 1);
                        vis = lv.ray(p.x, p.y, dx, dy, d) > d - 1.1;
                    } else vis = lv.los(p.x, p.y, x + 0.5, y + 0.5);
                }
                if (vis) this.seen[i] = 1;
                this.fogGoal[i] = vis ? 0 : this.seen[i] ? 0.34 : 0.76;
            }
            this.fogT = 0.6;
        }
        if (this.fogT <= 0) return;
        this.fogT -= dt;
        const k = Math.min(1, dt * 9);
        for (let i = 0; i < this.fogNow.length; i++) this.fogNow[i] = lerp(this.fogNow[i], this.fogGoal[i], k);
        this.fog.fill(6, 7, 16, (x, y) => this.fogNow[y * lv.w + x]);
    }

    // ------------------------------------------------------------ frame
    draw(dt: number, vw: number, vh: number, sfx: (name: string, vol: number) => void) {
        const w = this.w, lv = w.lv, p = w.p, S = TILE, f = this.front, t = this.top;
        this.time += dt;
        for (const e of w.events) {
            const d = dist(e.x, e.y, p.x, p.y);
            if (e.t === 'sfx') sfx(e.name, clamp(1.15 - d / 13, 0, 1));
            else if (e.t === 'text') this.floats.push({ s: e.name, x: e.x * S, y: e.y * S, t: 0, color: e.color || '#ffffff' });
            else if (e.t === 'shake') this.shake = 1;
            else for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 150; this.fx.push({ x: e.x * S, y: e.y * S, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.35 + Math.random() * 0.3, color: e.color || '#ffffff', r: 3 + Math.random() * 4 }); }
        }
        w.events.length = 0;

        // Camera leads slightly in the walking direction and stays inside the building.
        const lead = p.speed > 0 ? 1.1 : 0.4;
        this.camX = lerp(this.camX, p.x + Math.cos(p.ang) * lead, Math.min(1, dt * 4));
        this.camY = lerp(this.camY, p.y + Math.sin(p.ang) * lead, Math.min(1, dt * 4));
        const hw = vw / S / 2, hh = vh / S / 2, M = 1.6, tall = vh > vw;
        // Portrait keeps the thief clear of the status bar above and the thumbs below.
        const up = tall ? 5 : 1.6, down = tall ? 7.5 : 2.2;
        const cx = lv.w + M * 2 < hw * 2 ? lv.w / 2 : clamp(this.camX, hw - M, lv.w - hw + M), cy = lv.h + up + down < hh * 2 ? (lv.h + up - down) / 2 : clamp(this.camY - (tall ? 1.2 : 0), hh - down, lv.h - hh + up);
        this.shake = Math.max(0, this.shake - dt * 2.6);
        this.root.setPosition(-cx * S + Math.sin(this.time * 70) * this.shake * 11, -cy * S + Math.cos(this.time * 59) * this.shake * 11, 0);
        const on = (x: number, y: number, m = 1.5) => Math.abs(x - cx) < hw + m && Math.abs(y - cy) < hh + m;

        if (lv.lightDirty) { lv.lightDirty = false; const W = lv.w * LM; this.light.fill(8, 10, 30, (x, y) => clamp(0.5 - lv.light[y * W + x] * 0.62, 0, 0.44)); }
        this.updateFog(dt);

        f.begin();
        t.begin();
        this.drawDoors(on);
        this.drawItems(on);
        for (const l of lv.loot) if (!l.taken && on(l.x, l.y)) this.drawLoot(l.x * S, l.y * S, l.kind);
        for (const k of lv.pickups) if (!k.taken && on(k.x, k.y)) {
            const y = k.y * S + Math.sin(this.time * 3) * 4, x = k.x * S;
            f.circle(x, y, 22, '#ffffff', 0.13 + 0.06 * Math.sin(this.time * 4));
            if (k.type === 'card') { f.round(x - 14, y - 9, 28, 19, 4, '#5cc8ff'); f.rect(x - 14, y + 2, 28, 4, '#123048'); f.rect(x - 9, y - 5, 9, 4, '#ffffff'); } else if (k.type === 'heart') heart(f, x, y, 12, '#ff5f7f'); else { f.round(x - 12, y - 10, 24, 20, 5, '#4f8a5c'); f.rect(x - 12, y - 2, 24, 4, '#2f5a3a'); f.circle(x, y, 4, '#ffe08a'); }
        }
        for (const l of lv.lasers) {
            const on0 = l.active, soon = !on0 && w.offline <= 0 && l.period - l.t < 0.6;
            f.circle(l.x0 * S, l.y0 * S, 7, '#2a2f3a'); f.circle(l.x1 * S, l.y1 * S, 7, '#2a2f3a');
            if (on0) { f.line(l.x0 * S, l.y0 * S, l.x1 * S, l.y1 * S, 12, '#ff2f4f', 0.22 + 0.06 * Math.sin(this.time * 30)); f.line(l.x0 * S, l.y0 * S, l.x1 * S, l.y1 * S, 3, '#ff8a9a'); } else if (soon) f.line(l.x0 * S, l.y0 * S, l.x1 * S, l.y1 * S, 2, '#ff2f4f', 0.35);
        }
        for (const c of lv.cams) if (on(c.x, c.y, 7)) this.drawCam(c);
        for (const g of w.guards) if (g.vis > 0.05 && g.state !== 'ko' && g.state !== 'stunned' && on(g.x, g.y, 8)) this.drawCone(g);
        for (const b of w.baits) { f.ellipse(b.x * S, b.y * S, 15, 11, '#a8443c'); f.ellipse(b.x * S + 2, b.y * S + 2, 8, 5, '#e08a78'); f.circle(b.x * S - 7, b.y * S, 3, '#fff2e0'); }
        for (const g of w.guards) if (g.vis > 0.05 && on(g.x, g.y)) this.drawGuard(g);
        if (!p.hidden) this.drawThief();
        for (const s of w.shots) { f.line(s.x * S, s.y * S, (s.x - s.dx * 0.05) * S, (s.y - s.dy * 0.05) * S, 6, '#7fe4ff', 0.6); f.circle(s.x * S, s.y * S, 7, '#e8fbff'); }
        for (const q of w.thrown) { const k = q.t / q.dur, z = Math.sin(k * Math.PI) * 34; f.circle(q.x * S, q.y * S, 5, '#000000', 0.3); f.circle(q.x * S, q.y * S + z, 7, GADGETS[q.type].color); }
        for (const s of w.smokes) {
            const a = Math.min(1, s.t / 1.2) * 0.55, R = s.r * S;
            for (let i = 0; i < 9; i++) { const an = i * 0.7 + this.time * (i % 2 ? 0.35 : -0.28), rr = i === 0 ? 0 : R * 0.52; f.circle(s.x * S + Math.cos(an) * rr, s.y * S + Math.sin(an) * rr, R * (0.44 + (i % 3) * 0.05), i % 2 ? '#aab4c6' : '#c6cedb', a * 0.6); }
        }

        // ---- overlay above the fog: things heard, meters, texts
        for (const q of w.pings) {
            const k = q.t / 0.9;
            if (q.kind === 'step') t.ring(q.x * S, q.y * S, 6 + k * 24, 3, '#ffd45e', (1 - k) * 0.6);
            else t.ring(q.x * S, q.y * S, q.r * S * Math.sqrt(k), q.kind === 'emp' ? 6 : 3, q.kind === 'emp' ? '#6cc8ff' : q.kind === 'radio' ? '#ff5f6f' : '#ffffff', (1 - k) * (q.kind === 'noise' ? 0.32 : 0.7));
        }
        for (const g of w.guards) {
            if (g.vis < 0.2 || g.state === 'ko') continue;
            const x = g.x * S, y = g.y * S + 42;
            if (g.state === 'chase') { if (Math.sin(this.time * 14) > -0.4) { t.round(x - 4, y - 3, 8, 18, 3, '#ff4a5a', g.vis); t.circle(x, y - 9, 4.5, '#ff4a5a', g.vis); } } else if (g.state === 'stunned') for (let i = 0; i < 3; i++) t.circle(x + Math.cos(this.time * 5 + i * 2.1) * 16, y - 6 + Math.sin(this.time * 5 + i * 2.1) * 5, 4, '#ffe08a', g.vis);
            else if (g.meter > 0.02 || g.state === 'investigate' || g.state === 'search') {
                t.round(x - 20, y - 4, 40, 9, 4, '#10131f', 0.8 * g.vis);
                t.round(x - 18, y - 2, Math.max(4, 36 * g.meter), 5, 2, g.meter > 0.6 ? '#ff7a4a' : '#ffd45e', g.vis);
                if (g.state !== 'patrol') { t.arc(x, y + 17, 6, -0.6, 3.3, 3.5, '#ffd45e', g.vis); t.line(x, y + 11, x, y + 8, 3.5, '#ffd45e', g.vis); }
            }
        }
        if (w.p.hidden) { const h = w.p.hidden; for (const s of [-1, 1]) t.ellipse(h.x * S + s * 8, h.y * S + 4, 5, Math.abs(Math.sin(this.time * 0.9)) < 0.05 ? 1 : 6, '#ffffff'); t.circle(h.x * S - 7, h.y * S + 4, 2.5, '#101018'); t.circle(h.x * S + 9, h.y * S + 4, 2.5, '#101018'); }
        if (w.victim && !p.hidden) { const g = w.victim; t.ring(g.x * S, g.y * S, 30 + Math.sin(this.time * 9) * 3, 4, '#ffe08a', 0.9); }
        if (w.working > 0) { t.ring(p.x * S, p.y * S, 38, 8, '#10131f', 0.75); t.arc(p.x * S, p.y * S, 38, Math.PI / 2, Math.PI / 2 - w.working * Math.PI * 2, 7, '#8cf0a0'); }
        for (const q of this.fx) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; t.circle(q.x, q.y, q.r * (1 - q.t / q.life), q.color, 0.9); }
        this.fx = this.fx.filter((q) => q.t < q.life * 0.96);
        for (const q of this.floats) { q.t += dt; t.text(q.s, q.x, q.y + 26 + q.t * 44, 24, q.color, 1, clamp(2.4 - q.t * 2, 0, 1)); }
        this.floats = this.floats.filter((q) => q.t < 1.2);
        f.end();
        t.end();
    }

    private drawDoors(on: (x: number, y: number) => boolean) {
        const S = TILE, f = this.front, th = this.w.lv.theme;
        for (const d of this.w.lv.doors) {
            if (!on(d.x, d.y)) continue;
            const x = d.x * S, y = d.y * S, k = 1 - d.open * 0.86, c = d.hard ? '#9aa6b8' : d.locked ? '#a8482f' : mix(th.trim, '#5a3a22', 0.45);
            if (d.vertical) { f.rect(x + S * 0.3, y, S * 0.4, S * k, mix(c, '#000000', 0.35)); f.rect(x + S * 0.36, y + 3, S * 0.28, Math.max(2, S * k - 6), c); } else { f.rect(x, y + S * 0.3, S * k, S * 0.4, mix(c, '#000000', 0.35)); f.rect(x + 3, y + S * 0.36, Math.max(2, S * k - 6), S * 0.28, c); }
            if (d.locked && d.open < 0.5) { f.circle(x + S / 2, y + S / 2, 10, '#1a1420'); f.circle(x + S / 2, y + S / 2, 6, d.hard ? '#ff4a5a' : '#ffd45e'); }
        }
    }

    private drawItems(on: (x: number, y: number) => boolean) {
        const S = TILE, f = this.front, w = this.w, th = w.lv.theme, pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
        for (const it of w.lv.items) {
            if (!on(it.x, it.y)) continue;
            const x = it.x * S, y = it.y * S, hot = w.target === it && !w.p.hidden;
            if (hot) f.ring(x, y, 38 + pulse * 3, 4, '#ffffff', 0.75);
            switch (it.type) {
            case 'safe':
                f.round(x - 28, y - 30, 56, 56, 7, '#2b303c'); f.round(x - 25, y - 23, 50, 48, 6, it.done ? '#1a1d26' : '#6c7688');
                if (it.done) f.round(x - 18, y - 17, 36, 34, 4, '#0c0d13');
                else { f.circle(x, y + 1, 15, '#3c4454'); f.circle(x, y + 1, 11, '#aab4c6'); const a = it.progress * 5; f.line(x, y + 1, x + Math.cos(a) * 10, y + 1 + Math.sin(a) * 10, 3, '#d8323f'); f.circle(x + 19, y + 18, 4, pulse > 0.5 ? '#ff4a5a' : '#7a1f2a'); }
                break;
            case 'terminal':
                f.round(x - 25, y - 24, 50, 46, 6, '#2a3444'); f.round(x - 19, y - 10, 38, 27, 4, it.done ? '#1f6b44' : '#0d2a3c');
                for (let i = 0; i < 3; i++) f.rect(x - 14, y + 9 - i * 8, 12 + ((i * 7 + Math.floor(this.time * 4)) % 16), 3, it.done ? '#8cf0a0' : '#5cf2ff');
                f.rect(x - 17, y - 20, 34, 6, '#4a586e');
                break;
            case 'artifact':
                f.round(x - 26, y - 26, 52, 52, 8, '#39424f'); f.round(x - 21, y - 19, 42, 42, 6, '#8fc4d8', it.done ? 0.2 : 0.5);
                if (!it.done) { f.circle(x, y + 2, 15, '#ffe9a0', 0.25 + pulse * 0.2); f.poly([x - 11, y + 3, x, y + 15, x + 11, y + 3, x, y - 13], '#ffd45e'); f.poly([x - 11, y + 3, x, y + 15, x, y + 3], '#fff2c0'); } else f.line(x - 14, y - 12, x + 12, y + 16, 2, '#ffffff', 0.5);
                break;
            case 'locker':
                f.round(x - 27, y - 30, 54, 60, 6, '#1f3a3c'); f.round(x - 24, y - 24, 48, 52, 5, '#3f7a78'); f.rect(x - 1.5, y - 22, 3, 48, '#234a4a');
                for (let i = 0; i < 3; i++) { f.rect(x - 18, y + 18 - i * 6, 12, 2.5, '#234a4a'); f.rect(x + 6, y + 18 - i * 6, 12, 2.5, '#234a4a'); }
                f.circle(x - 6, y - 4, 2.5, '#d8f0e8'); f.circle(x + 6, y - 4, 2.5, '#d8f0e8');
                break;
            case 'vent':
                f.round(x - 24, y - 24, 48, 48, 5, '#59636f'); f.round(x - 19, y - 19, 38, 38, 3, '#161a22');
                for (let i = 0; i < 4; i++) f.rect(x - 19, y - 15 + i * 9.5, 38, 4, '#7d8896');
                break;
            case 'switch': {
                // Mounted on the wall next to the floor tile it is used from.
                const sx = x - Math.cos(it.face) * 30, sy = y - Math.sin(it.face) * 30, lit = w.lv.rooms[it.room].lit;
                f.round(sx - 9, sy - 11, 18, 22, 4, '#e8e4da'); f.round(sx - 4, lit ? sy : sy - 7, 8, 8, 2, lit ? '#ffc94a' : '#5a6070');
                if (lit) f.circle(sx, sy, 18, '#ffd45e', 0.14);
                break;
            }
            case 'panel':
                f.round(x - 24, y - 26, 48, 52, 5, '#30394a'); f.round(x - 19, y - 20, 38, 40, 4, '#465268');
                for (let i = 0; i < 6; i++) f.circle(x - 10 + (i % 3) * 10, y + 9 - Math.floor(i / 3) * 12, 3.5, it.done ? '#5cff9d' : (i + Math.floor(this.time * 3)) % 3 ? '#8a2a38' : '#ff4a5a');
                f.line(x - 12, y - 14, x + 12, y - 14, 3, th.accent);
                break;
            }
        }
    }

    private drawLoot(x: number, y: number, kind: number) {
        const f = this.front, g = 0.5 + 0.5 * Math.sin(this.time * 3 + x);
        f.ellipse(x + 2, y - 7, 13, 6, '#000000', 0.3);
        if (kind === 0) { f.round(x - 12, y - 7, 24, 15, 3, '#4c9a5e'); f.round(x - 12, y - 4, 24, 15, 3, '#7fd08c'); f.circle(x, y + 3, 4, '#3c7a4a'); } else if (kind === 1) { f.poly([x - 14, y - 7, x + 14, y - 7, x + 9, y + 7, x - 9, y + 7], '#e0a42e'); f.poly([x - 9, y + 7, x + 9, y + 7, x + 7, y + 10, x - 7, y + 10], '#ffe08a'); } else { f.poly([x - 12, y + 4, x - 6, y + 11, x + 6, y + 11, x + 12, y + 4, x, y - 10], '#5cd8ff'); f.poly([x - 12, y + 4, x - 6, y + 11, x, y + 4, x, y - 10], '#c0f4ff'); }
        if (g > 0.92) f.circle(x + 8, y + 9, 3, '#ffffff');
    }

    private fan(x: number, y: number, ang: number, half: number, range: number): number[] {
        const n = Math.max(6, Math.min(40, Math.ceil(half * 22))), out: number[] = [];
        for (let i = 0; i <= n; i++) { const a = ang - half + (2 * half * i) / n, dx = Math.cos(a), dy = Math.sin(a), d = this.w.lv.ray(x, y, dx, dy, range); out.push(dx, dy, d); }
        return out;
    }

    private drawFan(x: number, y: number, rays: number[], range: number, color: string, a: number, full: boolean) {
        const S = TILE;
        // Three stacked layers fake a soft falloff.
        for (const k of [1, 0.72, 0.42]) {
            const pts: number[] = full ? [] : [x * S, y * S];
            for (let i = 0; i < rays.length; i += 3) { const d = Math.min(rays[i + 2], range * k); pts.push((x + rays[i] * d) * S, (y + rays[i + 1] * d) * S); }
            this.front.poly(pts, color, a);
        }
    }

    private drawCone(g: Guard) {
        const w = this.w, p = w.p, def = g.def;
        const lit = p.lit > 0.34 || w.c.mod === 'blackout' && def.darkMul >= 1;
        let range = def.range * (lit ? 1 : def.darkMul);
        if (g.state === 'chase' || g.state === 'search') range *= 1.2;
        if (g.id === 'dog' && w.has('whisperer')) range *= 0.45;
        const c = g.state === 'chase' ? '#ff3f52' : g.state === 'patrol' && g.meter < 0.3 ? (g.id === 'dog' ? '#ffb07a' : g.def.fly ? '#8ce0ff' : '#ffe9a0') : '#ff9a3c';
        const half = Math.min(Math.PI, def.half * (g.state === 'chase' ? 1.5 : 1));
        this.drawFan(g.x, g.y, this.fan(g.x, g.y, g.ang, half, range), range, c, 0.13 * g.vis, half >= 3.1);
        if (g.charge > 0) this.front.line(g.x * TILE, g.y * TILE, (g.x + Math.cos(g.ang) * 6) * TILE, (g.y + Math.sin(g.ang) * 6) * TILE, 2, '#ff3f52', 0.8);
    }

    private drawCam(c: { x: number; y: number; ang: number; half: number; range: number; meter: number; off: number }) {
        const f = this.front, S = TILE, dead = c.off > 0 || this.w.offline > 0;
        const x = c.x * S, y = c.y * S;
        const known = this.fogNow[this.w.lv.idx(Math.floor(c.x), Math.floor(c.y))] < 0.8;
        if (!dead && known) this.drawFan(c.x, c.y, this.fan(c.x, c.y, c.ang, c.half, c.range), c.range, c.meter > 0.05 ? '#ff3f52' : '#59e0b0', 0.1 + c.meter * 0.08, false);
        f.at(x, y, c.ang, 1);
        f.rect(-9, -8, 22, 16, '#252b38'); f.rect(-6, -5, 16, 10, '#c4ccd8'); f.circle(14, 0, 5, dead ? '#3a4050' : '#ff4a5a');
        f.reset();
    }

    // ------------------------------------------------------------ characters (all face +x)
    private drawThief() {
        const p = this.w.p, f = this.front, S = TILE;
        const blink = p.inv > 0 && Math.sin(this.time * 32) > 0.2, a = p.ghost > 0 ? 0.35 : blink ? 0.45 : 1;
        const s = p.speed > 0 ? Math.sin(p.walk * 6.5) : 0, crouch = p.sneaking ? 0.93 : 1;
        f.circle(p.x * S, p.y * S, 46, '#cfe0ff', 0.07); f.circle(p.x * S, p.y * S, 32, '#cfe0ff', 0.1);
        f.at(p.x * S + 3, p.y * S - 6, p.ang, crouch); f.ellipse(0, 0, 17, 21, '#000000', 0.35);
        if (p.dash > 0) for (let i = 1; i < 4; i++) { f.at((p.x - p.dx * i * 0.32) * S, (p.y - p.dy * i * 0.32) * S, p.ang, 1); f.ellipse(0, 0, 14, 18, '#8ca0ff', 0.28 - i * 0.06); }
        f.at(p.x * S, p.y * S, p.ang, crouch, a);
        f.ellipse(s * 11, 8, 9, 5.5, '#15161f'); f.ellipse(-s * 11, -8, 9, 5.5, '#15161f');
        if (this.w.bagged || this.w.loot > 0) { const k = this.w.bagged ? 1.25 : 0.95; f.circle(-14, 5, 12 * k, '#8a6a42'); f.circle(-15, 6, 8.5 * k, '#a8855a'); f.rect(-17, 4, 5, 3, '#4a3820'); }
        // Striped jumper
        f.ellipse(0, 0, 11.5, 18, '#e8e6ee'); f.ellipse(0, 0, 4, 17.6, '#22232f'); f.ellipse(7.5, 0, 2.2, 13, '#22232f'); f.ellipse(-7.5, 0, 2.2, 13, '#22232f');
        f.circle(8 + s * 4, 16, 5, '#1b1c26'); f.circle(8 - s * 4, -16, 5, '#1b1c26');
        // Head with beanie and mask
        f.circle(2, 0, 11.5, '#1b1c26'); f.ellipse(8, 0, 5.5, 8.5, '#f0c49a'); f.ellipse(9, 0, 4, 8.8, '#1b1c26'); f.circle(11, 3.5, 2, '#ffffff'); f.circle(11, -3.5, 2, '#ffffff'); f.circle(-1, 0, 8, '#2c2e3e'); f.circle(-3, 0, 3, '#d8323f');
        f.reset();
        if (p.shield) f.ring(p.x * S, p.y * S, 26, 2.5, '#8cf0a0', 0.6);
    }

    private drawGuard(g: Guard) {
        const f = this.front, S = TILE, x = g.x * S, y = g.y * S, s = g.moving ? Math.sin(g.walk * 6) : 0;
        if (g.state === 'ko') {
            f.at(x, y, g.ang, 1, g.vis);
            f.ellipse(0, 0, 21, 12, '#000000', 0.35); f.ellipse(-8, 0, 17, 10, BODY[g.id][0]); f.circle(12, 0, 9, '#eebf95'); f.ellipse(15, 0, 6, 9, BODY[g.id][1]);
            f.reset();
            return;
        }
        if (g.id === 'drone') {
            const z = 12 + Math.sin(this.time * 3) * 3;
            f.ellipse(x, y - 8, 17, 9, '#000000', 0.3);
            f.at(x, y + z, g.ang, 1, g.vis);
            for (const q of [[13, 13], [13, -13], [-13, 13], [-13, -13]]) { f.line(0, 0, q[0], q[1], 4, '#39404e'); f.circle(q[0], q[1], 10, '#c8dcf0', 0.35); const a = this.time * 40; f.line(q[0] - Math.cos(a) * 9, q[1] - Math.sin(a) * 9, q[0] + Math.cos(a) * 9, q[1] + Math.sin(a) * 9, 2.5, '#e8f4ff', 0.8); }
            f.circle(0, 0, 10, '#59657a'); f.circle(5, 0, 4.5, g.state === 'chase' ? '#ff3f52' : '#6cd8ff');
            const blue = Math.floor(this.time * 6) % 2; f.circle(-4, 5, 3, blue ? '#4a7aff' : '#223355'); f.circle(-4, -5, 3, blue ? '#553322' : '#ff4a5a');
            f.reset();
            return;
        }
        f.at(x + 3, y - 6, g.ang, 1, g.vis);
        if (g.id === 'dog') {
            f.ellipse(0, 0, 22, 10, '#000000', 0.35);
            f.at(x, y, g.ang, 1, g.vis);
            for (const q of [[11, 7, s], [11, -7, -s], [-11, 7, -s], [-11, -7, s]]) f.ellipse(q[0] + q[2] * 6, q[1], 6, 3.5, '#4a3020');
            f.line(-18, 0, -29, Math.sin(this.time * 9) * 6, 5, '#5e3d26'); f.ellipse(-2, 0, 19, 9, '#8a5a34'); f.ellipse(-4, 0, 13, 6.5, '#3a2a22');
            f.rect(1, -8, 6, 16, '#2f5ad0'); f.circle(15, 0, 8.5, '#8a5a34'); f.ellipse(24, 0, 6, 4.5, '#5a3a24'); f.circle(29, 0, 2.5, '#15110e');
            f.poly([9, 5, 14, 11, 16, 5], '#3a2a22'); f.poly([9, -5, 14, -11, 16, -5], '#3a2a22'); f.circle(19, 4, 1.8, '#ffffff'); f.circle(19, -4, 1.8, '#ffffff');
            f.reset();
            return;
        }
        const big = g.id === 'swat' ? 1.13 : g.id === 'kane' ? 1.1 : 1, B = BODY[g.id];
        f.ellipse(0, 0, 17 * big, 21 * big, '#000000', 0.35);
        f.at(x, y, g.ang, big, g.vis);
        f.ellipse(s * 11, 8, 9, 5.5, '#14151c'); f.ellipse(-s * 11, -8, 9, 5.5, '#14151c');
        if (g.id === 'detective' || g.id === 'kane') f.poly([-15, -15, -19, 0, -15, 15, 4, 17, 4, -17], mix(B[0], '#000000', 0.25)); // coat tails
        f.ellipse(0, 0, 11.5, 18.5, B[0]);
        if (g.id === 'swat') { f.round(-7, -13, 15, 26, 4, '#2f3644'); f.rect(-11, -7, 3, 14, '#e8ecf4'); }
        if (g.id === 'fbi') { f.poly([11, 5, 11, -5, 3, 0], '#ffffff'); f.poly([11, 2, 11, -2, 4, 0], '#c22f3c'); }
        if (g.id === 'cop' || g.id === 'guard') f.circle(8, 7, 2.6, '#ffd45e');
        f.circle(12, 15, 5, '#eebf95'); f.circle(11, -15, 5, '#eebf95');
        if (g.def.shoots) { f.rect(11, -14, 20, 5, '#20242e'); f.rect(27, -13.5, 5, 4, g.charge > 0 ? '#ffffff' : '#6cd8ff'); } else { f.rect(12, -17.5, 13, 5, '#2a2d36'); f.circle(26, -15, 4, '#fff2b0'); }
        f.circle(3, 0, 11, '#eebf95');
        switch (g.id) {
        case 'swat': f.circle(1, 0, 12.5, '#1c212c'); f.ellipse(9, 0, 4.5, 9, '#5a8fae'); break;
        case 'fbi': f.circle(-1, 0, 10.5, '#2a1f1a'); f.rect(9, -8, 4, 16, '#ff5a3c'); break;
        case 'detective': f.circle(0, 0, 14.5, '#7a5a3a'); f.circle(-1, 0, 9.5, '#94704a'); f.ring(-1, 0, 9.5, 2.5, '#3a2a1c'); break;
        case 'kane': f.circle(0, 0, 15.5, '#15161d'); f.circle(-1, 0, 10, '#262833'); f.ring(-1, 0, 10, 3, '#c22f3c'); break;
        default: f.poly([8, -9, 15, -7, 17, 0, 15, 7, 8, 9], '#11141d'); f.circle(0, 0, 11.5, B[1]); f.circle(-1, 0, 8.5, mix(B[1], '#ffffff', 0.14)); f.circle(8, 0, 3, '#ffd45e');
        }
        f.reset();
    }
}

const BODY: Record<string, [string, string]> = {
    guard: ['#8b8f7a', '#4f5344'], cop: ['#2f56b0', '#1c336e'], detective: ['#b08a5c', '#7a5a3a'], swat: ['#3c4558', '#1c212c'], fbi: ['#232733', '#2a1f1a'], kane: ['#3a3346', '#15161d'], dog: ['#8a5a34', '#3a2a22'], drone: ['#59657a', '#39404e'],
    riot: ['#26304a', '#141a2a'], sniper: ['#3a4a3a', '#1c261c'], robot: ['#8a96a8', '#4a5468'], captain: ['#22408a', '#f2f0ff'], sarge: ['#2f56b0', '#1c336e'], handler: ['#6a4a3a', '#3a2a22'], fox: ['#c8743a', '#7a3a1a'], commander: ['#2a3a2f', '#16201a'], overseer: ['#59657a', '#ff4a5a'], director: ['#15161d', '#d8dce8'],
};

export function heart(f: Painter, x: number, y: number, r: number, c: string, a = 1) {
    f.circle(x - r * 0.48, y + r * 0.28, r * 0.56, c, a);
    f.circle(x + r * 0.48, y + r * 0.28, r * 0.56, c, a);
    f.poly([x - r * 0.98, y + r * 0.08, x + r * 0.98, y + r * 0.08, x, y - r * 0.95], c, a);
}
