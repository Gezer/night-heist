// Short story scenes: portraits, typed lines, tap to go on.
import { CHAPTERS, themeOf } from '../data';
import { mix } from '../draw';
import { tr } from '../i18n';
import type { Main } from '../Main';
import { CAST, Line, Who } from '../story';
import { clamp } from '../util';
import { landmark, portrait } from './art';
import { DIM, INK, STEEL, TXT, outBack, outCubic } from './kit';

export class Scene {
    private lines: Line[] = [];
    private i = 0; private lt = 0; private next: () => void = () => undefined; private ch = 1; private blip = 0;
    private people: Who[] = [];

    play(key: string, lines: Line[], next: () => void) {
        this.lines = lines; this.i = 0; this.lt = 0; this.next = next; this.ch = clamp(parseInt(key.slice(1), 10) || 1, 1, 10); this.blip = 0;
        this.people = lines.map((l) => l.who).filter((w, i, a) => a.indexOf(w) === i);
    }

    draw(m: Main, dt: number) {
        const { ui, hud: h } = m, p = ui.portrait, l = this.lines[this.i], th = themeOf(CHAPTERS[this.ch - 1].theme);
        if (!l) { const f = this.next; this.next = () => undefined; f(); return; }
        ui.busy = true;
        m.back.draw(ui, 0.35, mix(th.wallFace, '#1a1030', 0.4));
        this.lt += dt;
        const text = tr(l.text), full = text.length / 46, done = this.lt > full, shown = done ? text.length : Math.floor(this.lt * 46);
        const boxH = p ? 270 : 210, bw = Math.min(980, ui.R - ui.L - 36), by = ui.B + (p ? 60 : 24), top = by + boxH, talk = done ? 0 : Math.abs(Math.sin(this.lt * 15)) * 0.9;
        landmark(h, th.id, 0, top + (p ? 330 : 110), p ? 2 : 1.7, ui.t, 0.9);
        h.rect(-ui.W / 2, -ui.H / 2, ui.W, top + ui.H / 2 + (p ? 330 : 110), '#0b0d1b', 0.45);
        // Speaker in front, the others wait behind
        const others = this.people.filter((w) => w !== l.who), side = this.people.indexOf(l.who) % 2 ? 1 : -1, pop = outBack(this.lt / 0.28), sc = p ? 1.62 : 1.45, sp = p ? 150 : Math.min(330, bw * 0.3);
        others.slice(0, 2).forEach((w, i) => { const x = i ? side * sp * 0.1 : -side * sp; portrait(h, w, x, top - 6, sc * 0.72, ui.t, 0); });
        h.rect(-ui.W / 2, top - 6, ui.W, sc * 190, '#0b0d1b', others.length ? 0.5 : 0);
        portrait(h, l.who, side * sp, top - 10, sc * (0.9 + 0.1 * pop), ui.t, talk);
        // Speech box
        const c = CAST[l.who].color, bx = -bw / 2, inX = bx + 34;
        h.round(bx, by - 6, bw, boxH, 26, '#05060d', 0.6); h.round(bx, by, bw, boxH, 26, INK, 0.96); h.frame(bx, by, bw, boxH, 26, 3, c, 0.9);
        const nw = Math.max(130, h.widthOf(CAST[l.who].name, 27) + 44), nx = side < 0 ? bx + 28 : bx + bw - 28 - nw;
        h.round(nx, top - 24, nw, 48, 18, c); h.fit(CAST[l.who].name, nx + nw / 2, top, 27, nw - 20, '#17142a');
        h.typed(l.text, inX, top - 44, p ? 33 : 32, bw - 68, boxH - 92, shown, TXT);
        const n = this.lines.length; for (let i = 0; i < n; i++) h.circle((i - (n - 1) / 2) * 22, by + 26, i === this.i ? 6 : 4, i <= this.i ? c : '#3a3f5c');
        if (done) m.icon(h, 'next', bx + bw - 40, by + 34 + Math.sin(ui.t * 6) * 3, 0.7, c);
        if (!done && (this.blip += dt) > 0.075) { this.blip = 0; m.snd.play('typing', 0.5); }
        if (ui.button(h, 'SKIP', ui.R - 100, ui.T - 60, 156, 68, STEEL, true, 26, 'skip') || ui.back) { this.lines = []; return; }
        if ((ui.tap && ui.st > 0.2) || ui.ok) { ui.tap = null; ui.ok = false; if (!done) this.lt = full + 1; else { this.i++; this.lt = 0; m.snd.play('page'); } }
        h.fit(tr('Chapter {0}', this.ch), ui.L + 24, ui.T - 48, 24, 300, th.accent, 0); h.fit(CHAPTERS[this.ch - 1].name, ui.L + 24, ui.T - 80, 28, p ? 400 : 500, outCubic(ui.st) > 0 ? TXT : DIM, 0);
    }
}
