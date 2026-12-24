import { Color, Graphics, HorizontalTextAlignment, Label, Node, Overflow, Sprite, SpriteFrame, Texture2D, UITransform, VerticalTextAlignment, gfx } from 'cc';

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
/** The stack above has no Hebrew letters and would fall back to a dated face. */
export const FONT_HE = 'system-ui, -apple-system, Roboto, Noto Sans Hebrew, Arial, sans-serif';
const font = () => (isHebrew() ? FONT_HE : FONT);

/** Width of a translated line, for boxes that hug their text. */
export const textWidth = (s: string, size: number, bold = true) => widthOf(tr(s), size, bold);

let ruler: CanvasRenderingContext2D | null | undefined;
function widthOf(s: string, size: number, bold: boolean): number {
    if (ruler === undefined) { const d = (globalThis as any).document; ruler = d && d.createElement ? d.createElement('canvas').getContext('2d') : null; }
    if (!ruler || !ruler.measureText) return s.length * size * 0.55;
    ruler.font = `${bold ? 'bold ' : ''}${size}px ${font()}`;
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

/** Changes how a renderer combines with what is below it. The engine has no public setter for this. */
export function blend(r: Graphics | Sprite, src: gfx.BlendFactor, dst: gfx.BlendFactor) { const q = r as any; q._srcBlendFactor = src; q._dstBlendFactor = dst; if (q.getRenderMaterial(0)) q._updateBlendFunc(); }

const TAU = Math.PI * 2, MAXV = 40000, MAXI = 120000;
/** Points needed for a round shape of radius r to look round. */
const segs = (r: number) => (r < 1 ? 7 : r > 236 ? 64 : 4 + Math.ceil(3.9 * Math.sqrt(r)));
let buf = new Float64Array(256);
let len = 0;
const put = (x: number, y: number) => { if (len + 2 > buf.length) { const n = new Float64Array(buf.length * 2); n.set(buf); buf = n; } buf[len++] = x; buf[len++] = y; };

/**
 * Immediate-mode drawing on top of one cc.Graphics and a pool of labels.
 * Shapes are written straight into the mesh of the Graphics: no path parsing, no garbage, smooth edges, and colours may fade across a shape.
 */
export class Painter {
    readonly node: Node;
    readonly g: Graphics;
    /** Flips the layout left to right, for right-to-left menus. */
    mirror = false;
    private labels: { node: Node; label: Label; tr: UITransform; key: string; color: string; a: number; zoom: number }[] = [];
    private used = 0;
    private tmp = new Color();
    // Local transform used by the character art.
    private ox = 0; private oy = 0; private cs = 1; private sn = 0; private sc = 1; private al = 1; private kx = 1; private ky = 1;
    // Mesh being written and the current colour.
    private vd!: Float32Array; private id!: Uint16Array; private vn = 0; private nn = 0;
    private r = 1; private gr = 1; private b = 1; private a = 1;

    /** glow: colours are added to what is below, for light. */
    constructor(parent: Node, name: string, glow = false) {
        this.node = child(parent, name);
        this.g = child(this.node, 'shapes').addComponent(Graphics);
        if (glow) blend(this.g, gfx.BlendFactor.ONE, gfx.BlendFactor.ONE);
    }

    begin() {
        const g = this.g as any, im = g.impl;
        this.used = 0;
        this.reset();
        // Like Graphics.clear(), but keeps the buffers for the next frame.
        if (!im || !g.model || g._graphicsNativeProxy) { this.g.clear(); return; }
        const list = im.getRenderDataList(), subs = g.model.subModels;
        for (let i = 0; i < list.length; i++) list[i].reset();
        for (let i = 0; i < subs.length; i++) { const ia = subs[i].inputAssembler; ia.indexCount = 0; ia.vertexCount = 0; }
        im.pathLength = im.pathOffset = im.pointsOffset = im.dataOffset = 0;
        im.paths.length = 0;
        g._isDrawing = false;
        g._markForUpdateRenderData();
    }
    end() { for (let i = this.used; i < this.labels.length; i++) if (this.labels[i].node.active) this.labels[i].node.active = false; }

    at(x: number, y: number, ang: number, scale: number, alpha = 1) { this.ox = x; this.oy = y; this.cs = Math.cos(ang); this.sn = Math.sin(ang); this.sc = scale; this.al = alpha; this.kx = this.ky = 1; }
    /** After at(): stretches everything drawn next along its own x and y. */
    squash(kx: number, ky: number) { this.kx = kx; this.ky = ky; }
    reset() { this.at(0, 0, 0, 1, 1); }
    private X(x: number, y: number, w = 0) { const v = this.ox + (x * this.kx * this.cs - y * this.ky * this.sn) * this.sc; return this.mirror ? -v - w * this.sc : v; }
    private Y(x: number, y: number) { return this.oy + (x * this.kx * this.sn + y * this.ky * this.cs) * this.sc; }

    // ------------------------------------------------------------ mesh writing
    private ink(hex: string, a: number) { const c = rgb(hex), k = a * this.al; this.r = c.r / 255; this.gr = c.g / 255; this.b = c.b / 255; this.a = k < 0 ? 0 : k > 1 ? 1 : k; }
    private color(hex: string, a: number): Color { const c = rgb(hex); return this.tmp.set(c.r, c.g, c.b, Math.max(0, Math.min(255, Math.round(a * this.al * 255)))); }

    /** Makes room for n points and m indices and returns the first point number. Call done() after writing them. */
    private open(n: number, m: number): number {
        const g = this.g as any, im = g.impl, list = im.getRenderDataList();
        let d = list[im.dataOffset];
        if (d.vertexStart + n > MAXV || d.indexStart + m > MAXI) { im.dataOffset++; d = list[im.dataOffset] || im.requestRenderData(); }
        const at = d.vertexStart;
        if (d.vertexCount < at + n || d.indexCount < d.indexStart + m) d.request(n, Math.max(m, n * 3));
        this.vd = d.vData;
        this.id = d.iData;
        this.vn = at * 8;
        this.nn = d.indexStart;
        d.vertexStart += n;
        d.indexStart += m;
        if (!g._isDrawing) { g._isDrawing = true; g._isNeedUploadData = true; g._markForUpdateRenderData(); }
        return at;
    }
    /** One point: k is the distance to the edge used for smoothing (0 inside, 1 on the edge), a its opacity. */
    private v(x: number, y: number, k: number, a: number) {
        const d = this.vd, i = this.vn;
        d[i] = this.X(x, y); d[i + 1] = this.Y(x, y); d[i + 2] = 0;
        d[i + 3] = this.r; d[i + 4] = this.gr; d[i + 5] = this.b; d[i + 6] = a; d[i + 7] = k;
        this.vn = i + 8;
    }
    private t(a: number, b: number, c: number) { const d = this.id, i = this.nn; d[i] = a; d[i + 1] = b; d[i + 2] = c; this.nn = i + 3; }

    /** Fills the outline collected in buf, which must be visible from (cx, cy). */
    private star(cx: number, cy: number, smooth: number, a0 = this.a, a1 = this.a) {
        const n = len >> 1, o = this.open(n + 1, n * 3);
        this.v(cx, cy, 0, a0);
        for (let i = 0; i < n; i++) { this.v(buf[i * 2], buf[i * 2 + 1], smooth, a1); this.t(o, o + 1 + i, i + 1 < n ? o + 2 + i : o + 1); }
    }
    /** Strip between two outlines of n points: first the inner points, then the outer ones. */
    private strip(n: number, loop: boolean, k0: number, k1: number, a0: number, a1: number) {
        const m = loop ? n : n - 1, o = this.open(n * 2, m * 6);
        for (let i = 0; i < n; i++) this.v(buf[i * 2], buf[i * 2 + 1], k0, a0);
        for (let i = n; i < n * 2; i++) this.v(buf[i * 2], buf[i * 2 + 1], k1, a1);
        for (let i = 0; i < m; i++) { const j = i + 1 < n ? i + 1 : 0; this.t(o + i, o + n + i, o + n + j); this.t(o + i, o + n + j, o + j); }
    }
    private oval(x: number, y: number, rx: number, ry: number, n: number) {
        const c = Math.cos(TAU / n), s = Math.sin(TAU / n);
        let ux = 1, uy = 0;
        for (let i = 0; i < n; i++) { put(x + ux * rx, y + uy * ry); const t = ux * c - uy * s; uy = ux * s + uy * c; ux = t; }
    }
    private corner(x: number, y: number, r: number, q: number, n: number) { for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; put(x + Math.cos(a) * r, y + Math.sin(a) * r); } }
    private box(x: number, y: number, w: number, h: number, r: number, n: number) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        this.corner(x + w - r, y + h - r, r, 0, n); this.corner(x + r, y + h - r, r, 1, n); this.corner(x + r, y + r, r, 2, n); this.corner(x + w - r, y + r, r, 3, n);
    }

    // ------------------------------------------------------------ shapes
    circle(x: number, y: number, r: number, hex: string, a = 1) { this.ink(hex, a); len = 0; this.oval(x, y, r, r, segs(r * this.sc)); this.star(x, y, 1); }
    ring(x: number, y: number, r: number, w: number, hex: string, a = 1) { this.ink(hex, a); len = 0; const n = segs(r * this.sc); this.oval(x, y, Math.max(0, r - w / 2), Math.max(0, r - w / 2), n); this.oval(x, y, r + w / 2, r + w / 2, n); this.strip(n, true, -1, 1, this.a, this.a); }
    arc(x: number, y: number, r: number, a0: number, a1: number, w: number, hex: string, a = 1) {
        this.ink(hex, a);
        len = 0;
        const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * segs(r * this.sc) / TAU * 1.2)) + 1;
        for (const q of SIDES) for (let i = 0; i < n; i++) { const t = a0 + ((a1 - a0) * i) / (n - 1); put(x + Math.cos(t) * (r + w * 0.5 * q), y + Math.sin(t) * (r + w * 0.5 * q)); }
        this.strip(n, false, -1, 1, this.a, this.a);
    }
    ellipse(x: number, y: number, rx: number, ry: number, hex: string, a = 1) { this.ink(hex, a); len = 0; this.oval(x, y, rx, ry, segs(Math.max(rx, ry) * this.sc)); this.star(x, y, 1); }
    poly(p: number[], hex: string, a = 1) {
        let cx = 0, cy = 0, side = 0;
        const n = p.length;
        for (let i = 0; i < n; i += 2) { cx += p[i]; cy += p[i + 1]; }
        cx /= n / 2;
        cy /= n / 2;
        // Outlines that cannot be seen from their middle take the slow road through the engine.
        for (let i = 0; i < n; i += 2) { const j = i + 2 < n ? i + 2 : 0, c = (p[i] - cx) * (p[j + 1] - cy) - (p[j] - cx) * (p[i + 1] - cy); if (c > 1e-6) { if (side < 0) { this.slow(p, hex, a); return; } side = 1; } else if (c < -1e-6) { if (side > 0) { this.slow(p, hex, a); return; } side = -1; } }
        this.ink(hex, a);
        len = 0;
        for (let i = 0; i < n; i += 2) put(p[i], p[i + 1]);
        this.star(cx, cy, 1);
    }
    private slow(p: number[], hex: string, a: number) {
        const g = this.g;
        g.fillColor = this.color(hex, a);
        g.moveTo(this.X(p[0], p[1]), this.Y(p[0], p[1]));
        for (let i = 2; i < p.length; i += 2) g.lineTo(this.X(p[i], p[i + 1]), this.Y(p[i], p[i + 1]));
        g.close();
        g.fill();
    }
    /** Rectangle from its lower-left corner. */
    rect(x: number, y: number, w: number, h: number, hex: string, a = 1) { this.fade(x, y, w, h, hex, a, a, false); }
    round(x: number, y: number, w: number, h: number, r: number, hex: string, a = 1) { this.ink(hex, a); len = 0; this.box(x, y, w, h, r, r * this.sc < 5 ? 2 : r * this.sc < 14 ? 4 : 6); this.star(x + w / 2, y + h / 2, 1); }
    frame(x: number, y: number, w: number, h: number, r: number, lw: number, hex: string, a = 1) { this.ink(hex, a); len = 0; const n = r * this.sc < 5 ? 2 : 5, q = lw / 2; this.box(x + q, y + q, w - lw, h - lw, r - q, n); this.box(x - q, y - q, w + lw, h + lw, r + q, n); this.strip(n * 4 + 4, true, -1, 1, this.a, this.a); }
    line(x0: number, y0: number, x1: number, y1: number, w: number, hex: string, a = 1, a1 = a) {
        const l = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) || 1, nx = -(y1 - y0) / l * w / 2, ny = (x1 - x0) / l * w / 2;
        this.ink(hex, a1);
        const e = this.a;
        this.ink(hex, a);
        const o = this.open(4, 6);
        this.v(x0 + nx, y0 + ny, 1, this.a); this.v(x0 - nx, y0 - ny, -1, this.a); this.v(x1 + nx, y1 + ny, 1, e); this.v(x1 - nx, y1 - ny, -1, e);
        this.t(o, o + 1, o + 3); this.t(o, o + 3, o + 2);
    }

    // ------------------------------------------------------------ soft shapes
    /** Line with round ends. */
    limb(x0: number, y0: number, x1: number, y1: number, w: number, hex: string, a = 1) {
        const t = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2, r = w / 2;
        this.ink(hex, a);
        len = 0;
        for (let i = 0; i <= 5; i++) put(x1 + Math.cos(t + i * Math.PI / 5) * r, y1 + Math.sin(t + i * Math.PI / 5) * r);
        for (let i = 5; i <= 10; i++) put(x0 + Math.cos(t + i * Math.PI / 5) * r, y0 + Math.sin(t + i * Math.PI / 5) * r);
        this.star((x0 + x1) / 2, (y0 + y1) / 2, 1);
    }
    /** Disc of light: strongest in the middle, gone at the rim. */
    glow(x: number, y: number, r: number, hex: string, a = 1) { this.soft(x, y, r, r, hex, a, 0); }
    /** Ellipse with a feathered rim. core is the share of the radius that stays solid. */
    soft(x: number, y: number, rx: number, ry: number, hex: string, a = 1, core = 0.35) {
        this.ink(hex, a);
        const n = Math.min(40, segs(Math.max(rx, ry) * this.sc)), k = core + (1 - core) * 0.45, o = this.open(1 + n * 2, n * 9);
        len = 0;
        this.oval(x, y, rx * k, ry * k, n);
        this.oval(x, y, rx, ry, n);
        this.v(x, y, 0, this.a);
        for (let i = 0; i < n * 2; i++) this.v(buf[i * 2], buf[i * 2 + 1], 0, i < n ? this.a * (core ? 0.62 : 0.36) : 0);
        for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : 0; this.t(o, o + 1 + i, o + 1 + j); this.t(o + 1 + i, o + 1 + n + i, o + 1 + n + j); this.t(o + 1 + i, o + 1 + n + j, o + 1 + j); }
    }
    /** Rounded rectangle with a feathered rim of width f outside it. */
    softRect(x: number, y: number, w: number, h: number, f: number, hex: string, a = 1) {
        this.ink(hex, a);
        len = 0;
        this.box(x, y, w, h, 3, 3);
        this.star(x + w / 2, y + h / 2, 0);
        len = 0;
        this.box(x, y, w, h, 3, 3);
        this.box(x - f, y - f, w + f * 2, h + f * 2, f, 3);
        this.strip(16, true, 0, 0, this.a, 0);
    }
    /** Rectangle whose opacity runs from a0 to a1, upwards or (side) to the right. */
    fade(x: number, y: number, w: number, h: number, hex: string, a0: number, a1: number, side = false) {
        if (this.sn !== 0 && a0 === a1) { this.ink(hex, a0); len = 0; put(x, y); put(x + w, y); put(x + w, y + h); put(x, y + h); this.star(x + w / 2, y + h / 2, 1); return; }
        const o = this.open(4, 6);
        this.ink(hex, a1);
        const e = this.a;
        this.ink(hex, a0);
        this.v(x, y, 0, this.a); this.v(x + w, y, 0, side ? e : this.a); this.v(x + w, y + h, 0, e); this.v(x, y + h, 0, side ? this.a : e);
        this.t(o, o + 1, o + 2); this.t(o, o + 2, o + 3);
    }
    /** Four-sided patch of light, opacity a0 at the first two corners and a1 at the last two. */
    quad(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, hex: string, a0: number, a1: number) {
        this.ink(hex, a1);
        const e = this.a;
        this.ink(hex, a0);
        const o = this.open(4, 6);
        this.v(x0, y0, 0, this.a); this.v(x1, y1, 0, this.a); this.v(x2, y2, 0, e); this.v(x3, y3, 0, e);
        this.t(o, o + 1, o + 2); this.t(o, o + 2, o + 3);
    }
    /** Ring of colour: opacity a0 at radius r0, a1 at radius r1. Used for vignettes and glare around a clear middle. */
    halo(x: number, y: number, r0: number, r1: number, hex: string, a0: number, a1: number) {
        this.ink(hex, a1);
        const e = this.a;
        this.ink(hex, a0);
        len = 0;
        this.oval(x, y, r0, r0, 36);
        this.oval(x, y, r1, r1, 36);
        this.strip(36, true, 0, 0, this.a, e);
    }
    /**
     * Beam from (x, y) along rays of [dx, dy, length] triples, all times scale. Opacity runs from a0 at the eye to a1 at full range,
     * with a crisp rim of strength rim where the light ends.
     */
    beam(x: number, y: number, rays: Float32Array, n: number, range: number, scale: number, hex: string, a0: number, a1: number, rim: number, loop: boolean) {
        this.ink(hex, 1);
        const m = loop ? n : n - 1, o = this.open(1 + n * 4, m * 21), al = this.a;
        this.v(x * scale, y * scale, 0, a0 * al);
        for (let ring = 0; ring < 4; ring++) for (let i = 0; i < n; i++) {
            const l = rays[i * 3 + 2], d = ring === 0 ? l * 0.45 : ring === 3 ? l : Math.max(l * 0.5, l - 0.07), k = d / range;
            this.v((x + rays[i * 3] * d) * scale, (y + rays[i * 3 + 1] * d) * scale, 0, (a0 + (a1 - a0) * Math.sqrt(k) + (ring > 1 ? rim : 0)) * al);
        }
        for (let i = 0; i < m; i++) {
            const j = i + 1 < n ? i + 1 : 0;
            this.t(o, o + 1 + i, o + 1 + j);
            for (let ring = 0; ring < 3; ring++) { const p = o + 1 + ring * n; this.t(p + i, p + n + i, p + n + j); this.t(p + i, p + n + j, p + j); }
        }
    }

    /** align: 0 left, 1 centre, 2 right. y is the vertical centre, or the top when wrapping. zoom scales without drawing the letters again. */
    text(s: string, x: number, y: number, size: number, hex = '#ffffff', align = 1, a = 1, wrap = 0, bold = true, zoom = 1) {
        s = tr(s);
        if (this.mirror) { x = -x; align = 2 - align; }
        if (isHebrew()) { if (wrap) s = wrapWords(s, wrap, size, bold); s = rtl(s); }
        const auto = !!wrap && !isHebrew();
        let L = this.labels[this.used];
        if (!L) {
            const node = child(this.node, 'text'), label = node.addComponent(Label);
            label.useSystemFont = true;
            label.cacheMode = Label.CacheMode.NONE;
            label.verticalAlign = VerticalTextAlignment.CENTER;
            node.setScale(0.5, 0.5, 1); // rasterise at 2x so text stays crisp on phones
            L = { node, label, tr: node.getComponent(UITransform)!, key: '', color: '', a: -1, zoom: 1 };
            this.labels.push(L);
        }
        this.used++;
        if (!L.node.active) L.node.active = true;
        const face = font(), key = face + '|' + s + '|' + size + '|' + align + '|' + wrap + '|' + auto + '|' + bold;
        if (L.key !== key) {
            L.key = key;
            L.label.fontFamily = face;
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
        if (L.zoom !== zoom) { L.zoom = zoom; L.node.setScale(0.5 * zoom, 0.5 * zoom, 1); }
        L.node.setPosition(x, y, 0);
    }
}

const SIDES = [-1, 1];

/** A small CPU texture stretched over the level: used for light and fog. */
export class Overlay {
    readonly node: Node;
    private tex = new Texture2D();
    /** RGBA rows, top row first. Call upload() after changing it. */
    readonly data: Uint8Array;
    private sprite: Sprite;
    private tint = new Color();

    constructor(parent: Node, name: string, private w: number, private h: number, worldW: number, worldH: number, multiply = false) {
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
        // Twice the product: 128 leaves what is below as it is, more makes it brighter.
        if (multiply) blend(this.sprite, gfx.BlendFactor.DST_COLOR, gfx.BlendFactor.SRC_COLOR);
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
        this.upload();
    }
    upload() { this.tex.uploadData(this.data); }
    /** Shows the whole layer weaker, 0..1. */
    fade(a: number) { this.sprite.color = this.tint.set(255, 255, 255, Math.round(a * 255)); }

    destroy() {
        const sf = this.sprite.spriteFrame;
        this.node.destroy();
        if (sf) sf.destroy();
        this.tex.destroy();
    }
}
