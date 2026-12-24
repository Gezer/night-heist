// Layout, touch input and widgets shared by every screen.
import { ResolutionPolicy, screen, sys, view } from 'cc';
import { mix } from '../draw';
import { isHebrew } from '../i18n';
import { clamp, dist } from '../util';
import { icon } from './icons';
import { Pen } from './pen';

export const INK = '#0c0e1a', PANEL = '#191d31', LINE = '#39406a', TXT = '#f2f0ff', DIM = '#a9afd2', GOLD = '#ffd45e', RED = '#ff5a68', MINT = '#7ff0b8', BLUE = '#7fc8ff', LILAC = '#c8a0ff', STEEL = '#aab4d8', PINK = '#ff9ad0', OFF = '#3a3f5c';
export const outCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const outBack = (t: number) => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
/** 44 CSS pixels in design units on a 375 pixel wide phone. */
export const TOUCH = 85;

export type Role = 'joy' | 'action' | 'dash' | 'gadget' | 'ui' | 'none';
export interface Finger { sx: number; sy: number; x: number; y: number; role: Role; far: number }
export interface Box { x: number; y: number; w: number; h: number }

/** A list or map that follows the finger and glides on after a flick. */
export class Scroller {
    at = 0; v = 0; goal: number | null = null; held = false;
    step(ui: Kit, dt: number, delta: number, max: number) {
        if (ui.touching) {
            if (delta) this.goal = null;
            const out = this.at < 0 || this.at > max;
            this.at += delta * (out ? 0.35 : 1);
            this.v = this.v * 0.6 + (delta / Math.max(dt, 0.004)) * 0.4;
            this.held = true;
            return;
        }
        this.held = false;
        if (this.goal !== null) { const g = clamp(this.goal, 0, max); this.at += (g - this.at) * Math.min(1, dt * 7); this.v = 0; if (Math.abs(g - this.at) < 0.6) { this.at = g; this.goal = null; } else ui.busy = true; return; }
        if (this.at < 0 || this.at > max) { const g = clamp(this.at, 0, max); this.at += (g - this.at) * Math.min(1, dt * 12); this.v = 0; if (Math.abs(g - this.at) < 0.5) this.at = g; ui.busy = true; } else if (Math.abs(this.v) > 12) { this.at += this.v * dt; this.v *= Math.exp(-dt * 3); ui.busy = true; } else this.v = 0;
    }
}

export class Kit {
    W = 1280; H = 720;
    L = 0; R = 0; T = 0; B = 0; // safe area edges
    portrait = false;
    mir = false; // menus run right to left
    t = 0;
    st = 0; // time on this screen
    fingers = new Map<number, Finger>();
    tap: { x: number; y: number; sx: number; sy: number; far: number } | null = null;
    dx = 0; dy = 0; // drag since the last frame
    touching = false;
    ok = false; back = false; // keyboard: Enter and Escape
    busy = false; // something moves, keep the full frame rate
    reduced = false;
    snd: (name: string) => void = () => undefined;
    buzz: (ms: number) => void = () => undefined;
    readonly touch: boolean;
    private lastKey = '';

    constructor(public hud: Pen, public pop: Pen, public top: Pen) {
        const n = (globalThis as any).navigator;
        this.touch = sys.isMobile || !!(n && n.maxTouchPoints > 0);
    }

    /** Returns true when the window changed. */
    private shape = 0;
    layout(game: boolean): boolean {
        const s = screen.windowSize, key = Math.round(s.width) + 'x' + Math.round(s.height), changed = key !== this.lastKey && s.width > 0;
        if (changed) {
            const shape = s.width / s.height, same = Math.abs(shape - this.shape) < 0.01;
            this.lastKey = key;
            this.shape = shape;
            this.portrait = s.height > s.width;
            view.setDesignResolutionSize(720, 720, this.portrait ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.FIXED_HEIGHT);
            // Only the sharpness changed: thumbs stay where they are.
            if (!same) this.fingers.clear();
        }
        const v = view.getVisibleSize(), safe = sys.getSafeAreaRect(false);
        this.W = v.width;
        this.H = v.height;
        this.L = -v.width / 2 + Math.max(0, safe.x);
        this.R = -v.width / 2 + Math.min(v.width, safe.x + safe.width);
        this.B = -v.height / 2 + Math.max(0, safe.y);
        this.T = -v.height / 2 + Math.min(v.height, safe.y + safe.height);
        this.mir = isHebrew() && !game;
        this.hud.mirror = this.pop.mirror = this.top.mirror = this.mir;
        if (this.mir) { const l = this.L; this.L = -this.R; this.R = -l; }
        return changed;
    }

    // ------------------------------------------------------------ fingers
    start(id: number, x: number, y: number, role: Role) { this.fingers.set(id, { sx: x, sy: y, x, y, role, far: 0 }); }
    move(id: number, x: number, y: number): Finger | undefined {
        const f = this.fingers.get(id);
        if (!f) return f;
        if (f.role === 'ui') { this.dx += (x - f.x) * (this.mir ? -1 : 1); this.dy += y - f.y; f.far = Math.max(f.far, dist(x, y, f.sx, f.sy)); }
        f.x = x; f.y = y;
        return f;
    }
    end(id: number, x: number, y: number) {
        const f = this.fingers.get(id);
        if (!f) return;
        if (f.role === 'ui') this.tap = { x, y, sx: f.sx, sy: f.sy, far: f.far };
        this.fingers.delete(id);
    }
    held(role: Role): boolean { let h = false; this.fingers.forEach((f) => { if (f.role === role) h = true; }); return h; }
    /** Call once at the end of a drawn frame. */
    flush() { this.tap = null; this.dx = this.dy = 0; this.ok = this.back = false; }

    // ------------------------------------------------------------ hit tests
    private inRect(x: number, y: number, bx: number, by: number, w: number, h: number) { return x >= bx && x <= bx + w && y >= by && y <= by + h; }
    /** Tappable area. True once when released inside. still: a drag does not count. */
    hot(x: number, y: number, w: number, h: number, still = false): boolean {
        const t = this.tap;
        if (!t || this.st < 0.14) return false;
        if (this.mir) x = -x - w;
        if ((still && t.far > 22) || !this.inRect(t.x, t.y, x, y, w, h) || !this.inRect(t.sx, t.sy, x, y, w, h)) return false;
        this.tap = null;
        return true;
    }
    pressed(x: number, y: number, w: number, h: number, still = false): boolean {
        if (!this.fingers.size) return false;
        let p = false;
        if (this.mir) x = -x - w;
        this.fingers.forEach((f) => { if (f.role === 'ui' && !(still && f.far > 22) && this.inRect(f.x, f.y, x, y, w, h) && this.inRect(f.sx, f.sy, x, y, w, h)) p = true; });
        return p;
    }

    // ------------------------------------------------------------ widgets
    /** Chunky button. The hit area is never smaller than a fingertip. main: glows and reacts to Enter. */
    button(g: Pen, label: string, cx: number, cy: number, w: number, h: number, color = GOLD, enabled = true, size = 30, ic = '', main = false): boolean {
        const hw = Math.max(w, TOUCH), hh = Math.max(h, TOUCH), down = enabled && this.pressed(cx - hw / 2, cy - hh / 2, hw, hh), k = down ? 0.965 : 1, x = cx - (w * k) / 2, y = cy - (h * k) / 2 - (down ? 4 : 0), bw = w * k, bh = h * k, r = Math.min(24, bh * 0.32);
        if (main && enabled) { const p = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.t * 3); g.round(x - 7 - p * 3, y - 12 - p * 3, bw + 14 + p * 6, bh + 19 + p * 6, r + 8, color, 0.1 + p * 0.1); }
        g.round(x, y - (down ? 3 : 7), bw, bh, r, mix(color, '#0a0b18', 0.58), enabled ? 1 : 0.5);
        g.round(x, y, bw, bh, r, enabled ? color : '#2a2f48');
        if (enabled) g.round(x + 5, y + bh * 0.5, bw - 10, bh * 0.44, r * 0.75, '#ffffff', 0.2);
        const ink = enabled ? '#17142a' : '#8a90b4', is = ic ? Math.min(bh * 0.62, 44) : 0, room = bw - 34 - (ic ? is + 12 : 0), tw = Math.min(room, this.width(label, size)), ty = cy - (down ? 4 : 0);
        if (ic) icon(g, ic, cx - (tw + (label ? 12 : 0)) / 2, ty, is / 36, ink);
        if (label) g.fit(label, cx + (ic ? (is + 12) / 2 : 0), ty, size, room, ink);
        let hit = this.hot(cx - hw / 2, cy - hh / 2, hw, hh);
        if (main && this.ok && this.st > 0.25) { hit = true; this.ok = false; }
        if (hit) { this.snd(enabled ? 'tap' : 'deny'); if (enabled) this.buzz(8); }
        return hit && enabled;
    }
    private width(s: string, size: number) { return this.hud.widthOf(s, size); }

    /** Round button with an icon and an optional caption below it. */
    round(g: Pen, ic: string, cx: number, cy: number, r: number, color = STEEL, label = '', dot = false, max = 0): boolean {
        const hr = Math.max(r + 4, TOUCH / 2), hy = label ? cy - r - 34 : cy - hr, hh = label ? r * 2 + 40 : hr * 2, down = this.pressed(cx - hr, hy, hr * 2, hh), k = down ? 0.92 : 1, y = cy - (down ? 3 : 0);
        g.circle(cx, y - 5 * k, r * k, mix(color, '#0a0b18', 0.62));
        g.circle(cx, y, r * k, mix(color, '#14172a', 0.72));
        g.ring(cx, y, r * k - 1.5, 3, color, 0.9);
        icon(g, ic, cx, y, (r * k) / 34, color);
        if (dot) { const p = 1 + 0.12 * Math.sin(this.t * 5); g.circle(cx + r * 0.72, y + r * 0.72, 13 * p, '#14172a'); g.circle(cx + r * 0.72, y + r * 0.72, 9 * p, RED); }
        if (label) g.fit(label, cx, cy - r - 22, 22, max || r * 2 + 44, TXT);
        const hit = this.hot(cx - hr, hy, hr * 2, hh);
        if (hit) { this.snd('tap'); this.buzz(8); }
        return hit;
    }

    panel(g: Pen, x: number, y: number, w: number, h: number, edge = LINE, fill = PANEL) { g.round(x, y - 7, w, h, 24, '#05060d', 0.5); g.round(x, y, w, h, 24, fill, 0.97); g.round(x + 4, y + h - 36, w - 8, 32, 18, '#ffffff', 0.035); g.frame(x, y, w, h, 24, 2.5, edge, 0.85); }

    /** Title bar with a back button. Returns true when going back. */
    header(g: Pen, title: string, sub = '', side = 0): boolean {
        const y = this.T - 56, room = this.R - this.L - 2 * Math.max(120, side);
        g.fit(title, 0, y + (sub ? 12 : 0), 40, room, TXT);
        if (sub) g.fit(sub, 0, y - 26, 23, room, DIM);
        return this.round(g, 'back', this.L + 60, y, 36) || this.back;
    }

    /** Segmented control. Returns the chosen index. */
    tabs(g: Pen, labels: string[], on: number, cy: number, w: number): number {
        const n = labels.length, s = w / n, h = 66;
        g.round(-w / 2, cy - h / 2, w, h, 22, '#0c0e1a', 0.9);
        g.frame(-w / 2, cy - h / 2, w, h, 22, 2, LINE, 0.9);
        let out = on;
        labels.forEach((l, i) => {
            const x = -w / 2 + i * s;
            if (i === on) g.round(x + 5, cy - h / 2 + 5, s - 10, h - 10, 18, GOLD);
            g.fit(l, x + s / 2, cy, 25, s - 28, i === on ? '#17142a' : DIM);
            if (this.hot(x, cy - TOUCH / 2, s, TOUCH) && i !== on) { out = i; this.snd('page'); }
        });
        return out;
    }

    /** Lays out n boxes in cols columns, centred between top and bottom. */
    grid(n: number, cols: number, top: number, bottom: number, maxW: number, maxH: number, gap = 14): Box[] {
        const rows = Math.ceil(n / cols), w = Math.min(maxW, (this.R - this.L - 36 - gap * (cols - 1)) / cols), h = Math.min(maxH, (top - bottom - gap * (rows - 1)) / rows);
        const out: Box[] = [], tw = w * cols + gap * (cols - 1), th = h * rows + gap * (rows - 1), y0 = top - (top - bottom - th) * 0.34, cx = (this.L + this.R) / 2;
        for (let i = 0; i < n; i++) out.push({ x: cx - tw / 2 + (i % cols) * (w + gap), y: y0 - h - Math.floor(i / cols) * (h + gap), w, h });
        return out;
    }
}
