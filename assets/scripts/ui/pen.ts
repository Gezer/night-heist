// Painter for the screens: labels are matched by content, so scrolling lists do not redraw their text, and any text can be fitted to a box.
import { HorizontalTextAlignment, Color, Label, Node, UITransform, VerticalTextAlignment } from 'cc';
import { FONT, Painter, child } from '../draw';
import { isHebrew, rtl, tr } from '../i18n';

// The usual fonts have no Hebrew letters.
const FONT_HE = 'system-ui, -apple-system, Roboto, Noto Sans Hebrew, Arial, sans-serif', HEB = /[\u0590-\u05ff]/;
const face = (s: string) => (isHebrew() || HEB.test(s) ? FONT_HE : FONT);

let ruler: CanvasRenderingContext2D | null | undefined, font = '';
const widths = new Map<string, number>();
/** Width of one line, in design units. */
export function measure(s: string, size: number, bold = true): number {
    const key = bold ? s : s + '\u0001';
    let w = widths.get(key);
    if (w === undefined) {
        if (ruler === undefined) { const d = (globalThis as any).document; ruler = d && d.createElement ? d.createElement('canvas').getContext('2d') : null; }
        if (!ruler || !ruler.measureText) w = s.length * 58;
        else { const f = `${bold ? 'bold ' : ''}100px ${face(s)}`; if (font !== f) ruler.font = font = f; w = ruler.measureText(s).width; }
        if (widths.size > 3000) widths.clear();
        widths.set(key, w);
    }
    return (w * size) / 100;
}

function breakLines(s: string, max: number, size: number, bold: boolean): string[] {
    const out: string[] = [];
    for (const part of s.split('\n')) {
        let line = '';
        for (const w of part.split(' ')) { const next = line ? line + ' ' + w : w; if (line && measure(next, size, bold) > max) { out.push(line); line = w; } else line = next; }
        out.push(line);
    }
    return out;
}

interface Block { size: number; w: number; h: number; bold: boolean; text: string; fit: number; lines: number }
interface Slot { node: Node; label: Label; box: UITransform; text: string; size: number; align: number; mode: number; bold: boolean; color: string; a: number; z: number; stamp: number }
const MID = 0, TOP = 1;

export class Pen extends Painter {
    /** Scale for the next texts; set back to 1 afterwards. */
    zoom = 1;
    private slots: Slot[] = [];
    private byText = new Map<string, Slot[]>();
    private blocks = new Map<string, Block[]>();
    private shaped = new Map<string, string>();
    private stamp = 1;

    begin() { super.begin(); this.stamp++; this.zoom = 1; }
    end() { super.end(); for (const l of this.slots) if (l.stamp !== this.stamp && l.node.active) l.node.active = false; }
    /** Call when the language changes. */
    forget() { widths.clear(); this.blocks.clear(); this.shaped.clear(); }

    private shape(s: string): string {
        let v = this.shaped.get(s);
        if (v === undefined) { if (this.shaped.size > 1500) this.shaped.clear(); v = rtl(tr(s)); this.shaped.set(s, v); }
        return v;
    }

    text(s: string, x: number, y: number, size: number, hex = '#ffffff', align = 1, a = 1, wrap = 0, bold = true) {
        if (wrap) { this.para(s, x, y, size, wrap, 1e5, hex, align, a, bold); return; }
        this.put(this.shape(s), x, y, size, hex, align, a, bold, MID);
    }

    /** One line that shrinks to stay inside max. Returns its width. */
    fit(s: string, x: number, y: number, size: number, max: number, hex = '#ffffff', align = 1, a = 1, bold = true): number {
        const w = measure(tr(s), size, bold), k = w > max ? max / w : 1;
        this.put(this.shape(s), x, y, Math.floor(size * k * 2) / 2, hex, align, a, bold, MID);
        return w * k;
    }

    private block(s: string, size: number, w: number, h: number, bold: boolean): Block {
        let list = this.blocks.get(s);
        if (!list) { if (this.blocks.size > 500) this.blocks.clear(); this.blocks.set(s, (list = [])); }
        for (const b of list) if (b.size === size && Math.abs(b.w - w) < 0.5 && Math.abs(b.h - h) < 0.5 && b.bold === bold) return b;
        const src = tr(s);
        let fit = size, lines = breakLines(src, w, fit, bold);
        while (fit > 9 && (lines.length * fit * 1.25 > h || lines.some((l) => measure(l, fit, bold) > w))) { fit -= 1; lines = breakLines(src, w, fit, bold); }
        const b = { size, w, h, bold, text: rtl(lines.join('\n')), fit, lines: lines.length };
        if (list.length > 6) list.length = 0;
        list.push(b);
        return b;
    }

    /** Wrapped text that shrinks to fit w by h. y is the top, or the middle when mid is set. Returns the height used. */
    para(s: string, x: number, y: number, size: number, w: number, h: number, hex = '#ffffff', align = 1, a = 1, bold = false, mid = false): number {
        if (!s) return 0;
        const b = this.block(s, size, w, h, bold);
        this.put(b.text, x, y, b.fit, hex, align, a, bold, mid ? MID : TOP);
        return b.lines * b.fit * 1.25;
    }
    /** Like para, but only the first n characters are visible. Lines are broken as for the whole text, so nothing jumps. */
    typed(s: string, x: number, y: number, size: number, w: number, h: number, n: number, hex: string) {
        const src = tr(s);
        if (n >= src.length) { this.para(s, x, y, size, w, h, hex, 0); return; }
        const b = this.block(s, size, w, h, false), raw = breakLines(src, w, b.fit, false).join('\n');
        const cut = raw.slice(0, n);
        if (cut.trim()) this.put(rtl(cut), x, y, b.fit, hex, 0, 1, false, TOP);
    }
    widthOf(s: string, size: number, bold = true) { return measure(tr(s), size, bold); }
    tall(s: string, size: number, w: number, h = 1e5, bold = false): number { const b = this.block(s, size, w, h, bold); return b.lines * b.fit * 1.25; }

    private put(s: string, x: number, y: number, size: number, hex: string, align: number, a: number, bold: boolean, mode: number) {
        if (!s || a <= 0.01) return;
        if (this.mirror) { x = -x; align = 2 - align; }
        a = Math.round(Math.min(1, a) * 20) / 20;
        let L: Slot | undefined;
        const same = this.byText.get(s);
        if (same) for (const q of same) if (q.stamp !== this.stamp && q.size === size && q.align === align && q.bold === bold && q.mode === mode) { L = q; if (q.color === hex) break; }
        if (!L) {
            // Leave labels of the previous frame alone: they are probably about to be drawn again.
            for (const q of this.slots) if (q.stamp < this.stamp - 1) { L = q; break; }
            if (!L) L = this.make();
            this.rekey(L, s);
            L.size = size; L.align = align; L.bold = bold; L.mode = mode;
            const l = L.label;
            l.isBold = bold;
            l.fontFamily = face(s);
            l.fontSize = Math.round(size * 2);
            l.lineHeight = Math.round(size * 2.5);
            l.horizontalAlign = align === 0 ? HorizontalTextAlignment.LEFT : align === 1 ? HorizontalTextAlignment.CENTER : HorizontalTextAlignment.RIGHT;
            L.box.setAnchorPoint(align * 0.5, mode === TOP ? 1 : 0.5);
            l.string = s;
        }
        L.stamp = this.stamp;
        if (!L.node.active) L.node.active = true;
        if (L.color !== hex || L.a !== a) { L.color = hex; L.a = a; L.label.color = new Color(parseInt(hex.substr(1, 2), 16), parseInt(hex.substr(3, 2), 16), parseInt(hex.substr(5, 2), 16), Math.round(a * 255)); }
        const z = Math.max(0.01, this.zoom) * 0.5;
        if (L.z !== z) { L.z = z; L.node.setScale(z, z, 1); }
        L.node.setPosition(x, y, 0);
    }

    private rekey(L: Slot, s: string) {
        const old = this.byText.get(L.text);
        if (old) { const i = old.indexOf(L); if (i >= 0) old.splice(i, 1); if (!old.length) this.byText.delete(L.text); }
        L.text = s;
        const now = this.byText.get(s);
        if (now) now.push(L); else this.byText.set(s, [L]);
    }

    private make(): Slot {
        const node = child(this.node, 'text'), label = node.addComponent(Label);
        label.useSystemFont = true;
        label.fontFamily = FONT;
        label.cacheMode = Label.CacheMode.NONE;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.overflow = Label.Overflow.NONE;
        label.enableWrapText = false;
        const L: Slot = { node, label, box: node.getComponent(UITransform)!, text: '', size: 0, align: -1, mode: -1, bold: false, color: '', a: -1, z: 0, stamp: 0 };
        this.slots.push(L);
        return L;
    }
}
