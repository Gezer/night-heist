import { Color, Graphics, HorizontalTextAlignment, Label, Node, Overflow, Sprite, SpriteFrame, Texture2D, UITransform, VerticalTextAlignment } from 'cc';

import { isHebrew, rtl, tr } from './i18n';

const cache: Record<string, Color> = {};
function rgb(hex: string): Color {
    let c = cache[hex];
    if (!c) c = cache[hex] = new Color(parseInt(hex.substr(1, 2), 16), parseInt(hex.substr(3, 2), 16), parseInt(hex.substr(5, 2), 16), 255);
    return c;
}

/** Mixes two #rrggbb colours. */
export function mix(a: string, b: string, t: number): string {
    const p = rgb(a), q = rgb(b), f = (x: number, y: number) => ('0' + Math.round(x + (y - x) * t).toString(16)).slice(-2);
    return '#' + f(p.r, q.r) + f(p.g, q.g) + f(p.b, q.b);
}

export function child(parent: Node, name: string): Node {
    const n = new Node(name);
    n.layer = parent.layer;
    parent.addChild(n);
    n.addComponent(UITransform);
    return n;
}

export const FONT = 'Avenir Next, Futura, Trebuchet MS, Roboto, sans-serif';

let ruler: CanvasRenderingContext2D | null | undefined;
function widthOf(s: string, size: number, bold: boolean): number {
    if (ruler === undefined) { const d = (globalThis as any).document; ruler = d && d.createElement ? d.createElement('canvas').getContext('2d') : null; }
    if (!ruler || !ruler.measureText) return s.length * size * 0.55;
    ruler.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    return ruler.measureText(s).width;
}

/** The engine's own wrapping does not know Hebrew words, so lines are broken here. */
function wrapWords(s: string, max: number, size: number, bold: boolean): string {
    const lines: string[] = [];
    let line = '';
    for (const w of s.split(' ')) { const next = line ? line + ' ' + w : w; if (line && widthOf(next, size, bold) > max) { lines.push(line); line = w; } else line = next; }
    lines.push(line);
    return lines.join('\n');
}

/** Immediate-mode drawing on top of one cc.Graphics and a pool of labels. */
export class Painter {
    readonly node: Node;
    readonly g: Graphics;
    /** Flips the layout left to right, for right-to-left menus. */
    mirror = false;
    private labels: { node: Node; label: Label; tr: UITransform; key: string; color: string; a: number }[] = [];
    private used = 0;
    private tmp = new Color();
    // Local transform used by the character art.
    private ox = 0; private oy = 0; private cs = 1; private sn = 0; private sc = 1; private al = 1;

    constructor(parent: Node, name: string) {
        this.node = child(parent, name);
        this.g = child(this.node, 'shapes').addComponent(Graphics);
    }

    begin() { this.g.clear(); this.used = 0; this.reset(); }
    end() { for (let i = this.used; i < this.labels.length; i++) if (this.labels[i].node.active) this.labels[i].node.active = false; }

    at(x: number, y: number, ang: number, scale: number, alpha = 1) { this.ox = x; this.oy = y; this.cs = Math.cos(ang); this.sn = Math.sin(ang); this.sc = scale; this.al = alpha; }
    reset() { this.at(0, 0, 0, 1, 1); }
    private X(x: number, y: number, w = 0) { const v = this.ox + (x * this.cs - y * this.sn) * this.sc; return this.mirror ? -v - w * this.sc : v; }
    private Y(x: number, y: number) { return this.oy + (x * this.sn + y * this.cs) * this.sc; }

    private color(hex: string, a: number): Color { const c = rgb(hex); return this.tmp.set(c.r, c.g, c.b, Math.max(0, Math.min(255, Math.round(a * this.al * 255)))); }

    circle(x: number, y: number, r: number, hex: string, a = 1) { const g = this.g; g.fillColor = this.color(hex, a); g.circle(this.X(x, y), this.Y(x, y), r * this.sc); g.fill(); }
    ring(x: number, y: number, r: number, w: number, hex: string, a = 1) { const g = this.g; g.lineWidth = w * this.sc; g.strokeColor = this.color(hex, a); g.circle(this.X(x, y), this.Y(x, y), r * this.sc); g.stroke(); }
    arc(x: number, y: number, r: number, a0: number, a1: number, w: number, hex: string, a = 1) {
        const g = this.g, n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * 7));
        g.lineWidth = w * this.sc;
        g.strokeColor = this.color(hex, a);
        for (let i = 0; i <= n; i++) { const t = a0 + ((a1 - a0) * i) / n, px = x + Math.cos(t) * r, py = y + Math.sin(t) * r; if (i) g.lineTo(this.X(px, py), this.Y(px, py)); else g.moveTo(this.X(px, py), this.Y(px, py)); }
        g.stroke();
    }
    ellipse(x: number, y: number, rx: number, ry: number, hex: string, a = 1) {
        const p: number[] = [];
        for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; p.push(x + Math.cos(t) * rx, y + Math.sin(t) * ry); }
        this.poly(p, hex, a);
    }
    poly(p: number[], hex: string, a = 1) {
        const g = this.g;
        g.fillColor = this.color(hex, a);
        g.moveTo(this.X(p[0], p[1]), this.Y(p[0], p[1]));
        for (let i = 2; i < p.length; i += 2) g.lineTo(this.X(p[i], p[i + 1]), this.Y(p[i], p[i + 1]));
        g.close();
        g.fill();
    }
    /** Rectangle from its lower-left corner. */
    rect(x: number, y: number, w: number, h: number, hex: string, a = 1) {
        if (this.sn === 0) { const g = this.g; g.fillColor = this.color(hex, a); g.rect(this.X(x, y, w), this.Y(x, y), w * this.sc, h * this.sc); g.fill(); } else this.poly([x, y, x + w, y, x + w, y + h, x, y + h], hex, a);
    }
    round(x: number, y: number, w: number, h: number, r: number, hex: string, a = 1) { const g = this.g; g.fillColor = this.color(hex, a); g.roundRect(this.X(x, y, w), this.Y(x, y), w * this.sc, h * this.sc, r * this.sc); g.fill(); }
    frame(x: number, y: number, w: number, h: number, r: number, lw: number, hex: string, a = 1) { const g = this.g; g.lineWidth = lw * this.sc; g.strokeColor = this.color(hex, a); g.roundRect(this.X(x, y, w), this.Y(x, y), w * this.sc, h * this.sc, r * this.sc); g.stroke(); }
    line(x0: number, y0: number, x1: number, y1: number, w: number, hex: string, a = 1) { const g = this.g; g.lineWidth = w * this.sc; g.strokeColor = this.color(hex, a); g.moveTo(this.X(x0, y0), this.Y(x0, y0)); g.lineTo(this.X(x1, y1), this.Y(x1, y1)); g.stroke(); }

    /** align: 0 left, 1 centre, 2 right. y is the vertical centre, or the top when wrapping. */
    text(s: string, x: number, y: number, size: number, hex = '#ffffff', align = 1, a = 1, wrap = 0, bold = true) {
        s = tr(s);
        if (this.mirror) { x = -x; align = 2 - align; }
        if (isHebrew()) { if (wrap) s = wrapWords(s, wrap, size, bold); s = rtl(s); }
        const auto = !!wrap && !isHebrew();
        let L = this.labels[this.used];
        if (!L) {
            const node = child(this.node, 'text'), label = node.addComponent(Label);
            label.useSystemFont = true;
            label.fontFamily = FONT;
            label.cacheMode = Label.CacheMode.NONE;
            label.verticalAlign = VerticalTextAlignment.CENTER;
            node.setScale(0.5, 0.5, 1); // rasterise at 2x so text stays crisp on phones
            L = { node, label, tr: node.getComponent(UITransform)!, key: '', color: '', a: -1 };
            this.labels.push(L);
        }
        this.used++;
        if (!L.node.active) L.node.active = true;
        const key = s + '|' + size + '|' + align + '|' + wrap + '|' + auto + '|' + bold;
        if (L.key !== key) {
            L.key = key;
            L.label.isBold = bold;
            L.label.fontSize = Math.round(size * 2);
            L.label.lineHeight = Math.round(size * 2.5);
            L.label.horizontalAlign = align === 0 ? HorizontalTextAlignment.LEFT : align === 1 ? HorizontalTextAlignment.CENTER : HorizontalTextAlignment.RIGHT;
            L.tr.setAnchorPoint(align * 0.5, wrap ? 1 : 0.5);
            L.label.overflow = auto ? Overflow.RESIZE_HEIGHT : Overflow.NONE;
            if (auto) L.tr.setContentSize(wrap * 2, 100);
            L.label.enableWrapText = auto;
            L.label.string = s;
        }
        if (L.color !== hex || L.a !== a) { L.color = hex; L.a = a; const c = rgb(hex); L.label.color = new Color(c.r, c.g, c.b, Math.max(0, Math.min(255, Math.round(a * 255)))); }
        L.node.setPosition(x, y, 0);
    }
}

/** A small CPU texture stretched over the level: used for light and fog. */
export class Overlay {
    readonly node: Node;
    private tex = new Texture2D();
    private data: Uint8Array;
    private sprite: Sprite;

    constructor(parent: Node, name: string, private w: number, private h: number, worldW: number, worldH: number) {
        this.node = child(parent, name);
        this.data = new Uint8Array(w * h * 4);
        this.tex.reset({ width: w, height: h, format: Texture2D.PixelFormat.RGBA8888 });
        this.tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
        this.tex.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
        const sf = new SpriteFrame();
        sf.packable = false;
        sf.texture = this.tex;
        this.sprite = this.node.addComponent(Sprite);
        this.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.sprite.spriteFrame = sf;
        const tr = this.node.getComponent(UITransform)!;
        tr.setAnchorPoint(0, 0);
        tr.setContentSize(worldW, worldH);
    }

    /** f returns darkness 0..1 for the sample at (x, y), y up. */
    fill(r: number, g: number, b: number, f: (x: number, y: number) => number) {
        const d = this.data;
        for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
            const i = ((this.h - 1 - y) * this.w + x) * 4;
            d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.max(0, Math.min(255, f(x, y) * 255));
        }
        this.tex.uploadData(d);
    }

    destroy() {
        const sf = this.sprite.spriteFrame;
        this.node.destroy();
        if (sf) sf.destroy();
        this.tex.destroy();
    }
}
