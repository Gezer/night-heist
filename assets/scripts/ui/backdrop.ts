// The night city behind the menus. Everything that never moves is drawn once per window size.
import { Painter, mix } from '../draw';
import { Kit } from './kit';

export class Backdrop {
    private key = '';
    constructor(private still: Painter, private live: Painter) {}

    show(on: boolean) { if (this.still.node.active !== on) this.still.node.active = on; }

    draw(ui: Kit, dim: number, tint = '#3a1f52') {
        const key = Math.round(ui.W) + 'x' + Math.round(ui.H) + tint;
        if (key !== this.key) { this.key = key; this.city(ui, tint); }
        const b = this.live, w = ui.W, h = ui.H, y0 = -h / 2, t = ui.reduced ? 0 : ui.t;
        if (dim < 0.3) {
            const mx = ui.portrait ? w * 0.3 : (ui.mir ? 0.03 : -0.03) * w, my = ui.portrait ? h * 0.42 : h * 0.24;
            for (let i = 0; i < 6; i++) b.circle(mx, my, 62 + i * 13, '#ffe9b8', 0.045);
            b.circle(mx, my, 50, '#fff1cf'); b.circle(mx - 14, my + 10, 9, '#ecd9ab'); b.circle(mx + 16, my - 12, 12, '#ecd9ab'); b.circle(mx + 10, my + 24, 5, '#ecd9ab');
        }
        if (dim < 0.6) {
            for (let i = 0; i < 14; i++) b.circle(((i * 211.7) % w) - w / 2, y0 + h * 0.5 + ((i * 97.3) % (h * 0.48)), 2.2, '#ffffff', 0.15 + 0.6 * Math.abs(Math.sin(t * 0.9 + i * 1.7)));
            for (const s of [-1, 1]) { const px = s * w * 0.33, a = Math.PI / 2 + Math.sin(t * 0.45 + s) * 0.5, l = h * 1.25; b.poly([px, y0 + h * 0.18, px + Math.cos(a - 0.07) * l, y0 + Math.sin(a - 0.07) * l, px + Math.cos(a + 0.07) * l, y0 + Math.sin(a + 0.07) * l], '#bcd6ff', 0.07); }
            const f = Math.sin(t * 6) > 0;
            b.rect(-w / 2, y0, w / 2, h * 0.16, '#ff2f4f', f ? 0.05 : 0.01); b.rect(0, y0, w / 2, h * 0.16, '#3f6bff', f ? 0.01 : 0.07);
        }
        if (dim) b.rect(-w / 2, y0, w, h, '#0b0d1b', dim);
    }

    private city(ui: Kit, tint: string) {
        const b = this.still, w = ui.W, h = ui.H, x0 = -w / 2, y0 = -h / 2, n = 40;
        b.begin();
        for (let i = 0; i < n; i++) b.rect(x0, y0 + (h * i) / n, w, h / n + 1, mix(mix('#ff8a6a', tint, Math.min(1, 0.72 + i / 26)), '#090b1a', Math.min(1, i / (n * 0.72))));
        for (let i = 0; i < 70; i++) b.circle(((i * 137.5) % w) + x0, y0 + h * 0.36 + ((i * 89.3) % (h * 0.64)), 0.9 + (i % 4) * 0.4, '#ffffff', 0.18 + (i % 5) * 0.08);
        for (let layer = 0; layer < 3; layer++) {
            const c = [mix('#2a2350', tint, 0.35), '#191a38', '#0d0f1f'][layer], bw = [78, 98, 126][layer], base = h * [0.27, 0.2, 0.11][layer];
            for (let i = 0; i * bw < w + bw; i++) {
                const k = (i * 7 + layer * 5 + 3) % 11, bh = base + k * h * 0.014, bx = x0 + i * bw - layer * 21, rw = bw - (layer ? 7 : 3);
                b.rect(bx, y0, rw, bh, c);
                if (k % 4 === 1) b.rect(bx + rw * 0.3, y0 + bh, rw * 0.4, 14, c); else if (k % 4 === 2) b.rect(bx + rw * 0.5, y0 + bh, 4, 34, c); else if (k % 4 === 3) b.poly([bx, y0 + bh, bx + rw, y0 + bh, bx + rw, y0 + bh + 18], c);
                for (let yy = 0; yy < Math.floor(bh / 34) - 1; yy++) for (let xx = 0; xx < 3; xx++) if ((i * 5 + yy * 3 + xx * 7 + layer + ((i * yy) % 3)) % 6 === 0) b.rect(bx + 13 + xx * (rw / 3.6), bh + y0 - 32 - yy * 34, 10, 14, layer === 2 ? '#ffcf70' : layer ? '#c89a6a' : '#8a6ac0', layer === 2 ? 0.85 : 0.45);
            }
        }
        b.end();
    }
}
