// Small vector icons, drawn in a box of about 36 units around the middle.
import { GadgetId, Objective, PERKS, PerkId, StarGoal } from '../data';
import { Painter, mix } from '../draw';

const HOLE = '#12142a';
function starPts(r: number, q: number): number[] { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? q : r; p.push(Math.cos(a) * d, Math.sin(a) * d); } return p; }
const STAR = starPts(18, 8.6), STAR_IN = starPts(12, 6);
export function heart(f: Painter, x: number, y: number, r: number, c: string, a = 1) {
    f.circle(x - r * 0.48, y + r * 0.28, r * 0.56, c, a);
    f.circle(x + r * 0.48, y + r * 0.28, r * 0.56, c, a);
    f.poly([x - r * 0.98, y + r * 0.08, x + r * 0.98, y + r * 0.08, x, y - r * 0.95], c, a);
}
/** A star of radius r; dull when off. */
export function star(g: Painter, x: number, y: number, r: number, on: boolean, a = 1, ang = 0) {
    g.at(x, y, ang, r / 18, a);
    if (on) { g.poly(STAR, '#c9851c'); g.at(x, y + r * 0.06, ang, (r / 18) * 0.94, a); g.poly(STAR, '#ffd45e'); g.at(x, y + r * 0.1, ang, (r / 18) * 0.86, a); g.poly(STAR_IN, '#ffeaa0'); } else { g.poly(STAR, '#0b0d1a', 0.8); g.at(x, y, ang, (r / 18) * 0.82, a); g.poly(STAR, '#3a3f5c'); }
    g.reset();
}

/** Icons that point somewhere are mirrored together with the layout, the rest never are. */
const POINTS: Record<string, boolean> = { back: true, next: true, play: true, dash: true, run: true, wind: true, skip: true, door: true };

type Draw = (g: Painter, c: string) => void;
const ICONS: Record<string, Draw> = {
    // perks
    heart: (g, c) => heart(g, 0, 0, 17, c),
    coin: (g, c) => { g.circle(0, 0, 16, c); g.circle(0, 0, 11, mix(c, '#000000', 0.25)); g.rect(-2, -7, 4, 14, '#ffffff'); },
    bolt: (g, c) => g.poly([4, 18, -10, -2, -1, -2, -4, -18, 10, 3, 1, 3], c),
    eye: (g, c) => { g.poly([-18, 0, -8, 10, 8, 10, 18, 0, 8, -10, -8, -10], c); g.circle(0, 0, 6.5, HOLE); g.circle(2, 2, 2, '#ffffff'); },
    shield: (g, c) => { g.poly([-14, 13, 0, 18, 14, 13, 12, -6, 0, -18, -12, -6], c); g.poly([0, 13, 9, 9.5, 8, -4, 0, -12], '#ffffff', 0.3); },
    dash: (g, c) => { for (let i = 0; i < 3; i++) g.poly([-14 + i * 11, 11, -7 + i * 11, 11, 1 + i * 11, 0, -7 + i * 11, -11, -14 + i * 11, -11, -6 + i * 11, 0], c, 0.45 + i * 0.27); },
    run: (g, c) => { g.circle(7, 13, 5, c); g.line(4, 8, -2, -3, 7, c); g.line(-2, -3, 7, -9, 5, c); g.line(7, -9, 4, -18, 5, c); g.line(-2, -3, -13, -9, 5, c); g.line(3, 6, 13, 1, 4, c); g.line(3, 6, -9, 6, 4, c); g.line(-18, 10, -11, 10, 3, c, 0.5); g.line(-19, 1, -11, 1, 3, c, 0.5); },
    wind: (g, c) => { g.line(-17, 6, 6, 6, 4, c); g.arc(6, 11, 5, -Math.PI / 2, Math.PI * 0.8, 4, c); g.line(-17, -2, 11, -2, 4, c); g.arc(11, -7, 5, Math.PI / 2, -Math.PI * 0.8, 4, c); g.line(-12, -10, 0, -10, 4, c, 0.7); },
    laser: (g, c) => { g.line(-17, 0, 17, 0, 4, c); g.circle(-15, 0, 5, '#ffffff'); g.circle(15, 0, 5, '#ffffff'); g.line(-9, 11, 9, 11, 2, c, 0.5); g.line(-9, -11, 9, -11, 2, c, 0.5); },
    ghost: (g, c) => { g.circle(0, 4, 13, c); g.rect(-13, -10, 26, 14, c); for (let i = -1; i < 2; i++) g.circle(i * 8.6, -10, 4.4, c); g.circle(-5, 5, 3, HOLE); g.circle(5, 5, 3, HOLE); },
    smoke: (g, c) => { g.circle(-8, -4, 9, c, 0.8); g.circle(7, -5, 10, c, 0.9); g.circle(0, 6, 11, c); g.circle(4, 9, 4, '#ffffff', 0.4); },
    chip: (g, c) => { g.rect(-11, -11, 22, 22, c); for (let i = -1; i < 2; i++) { g.rect(-17, i * 7 - 1.5, 34, 3, c); g.rect(i * 7 - 1.5, -17, 3, 34, c); } g.rect(-5.5, -5.5, 11, 11, HOLE); },
    paw: (g, c) => { g.ellipse(0, -6, 10, 8, c); for (const q of [-12, -4.5, 4.5, 12]) g.circle(q, Math.abs(q) > 8 ? 4 : 11, 4.5, c); },
    shoe: (g, c) => { g.poly([-14, 11, -4, 11, 0, 2, 14, -3, 17, -9, -14, -9], c); g.rect(-15, -13, 32, 4, '#ffffff'); },
    cloak: (g, c) => { g.circle(0, 10, 7.5, c); g.poly([0, 12, 15, -16, 5, -12, 0, -16, -5, -12, -15, -16], c); },
    magnet: (g, c) => { g.arc(0, 1, 10, Math.PI, Math.PI * 2, 7, c); g.rect(-13.5, 1, 7, 11, '#ffffff'); g.rect(6.5, 1, 7, 11, '#ffffff'); },
    bag: (g, c) => { g.circle(0, -4, 14, c); g.rect(-5, 7, 10, 7, c); g.rect(-8, 7, 16, 3.5, '#ffffff'); g.rect(-1.5, -10, 3, 13, HOLE, 0.5); },
    hand: (g, c) => { g.round(-10, -14, 20, 17, 5, c); for (let i = 0; i < 4; i++) g.round(-10 + i * 5.2, 0, 4.4, 14 + (i === 1 || i === 2 ? 3 : 0), 2, c); g.poly([9, -9, 17, 1, 13, 4, 8, -1], c); },
    fist: (g, c) => { g.round(-11, -14, 22, 18, 6, c); for (let i = 0; i < 4; i++) g.round(-11 + i * 5.6, 1, 4.9, 10, 2.4, c); g.round(-6, -6, 17, 6, 3, mix(c, '#ffffff', 0.35)); },
    dial: (g, c) => { g.circle(0, 0, 17, c); g.circle(0, 0, 13, HOLE); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, s = Math.sin(a), k = Math.cos(a); g.line(k * 9.5, s * 9.5, k * 12, s * 12, 1.8, c); } g.circle(0, 0, 6, c); g.line(0, 0, 6, 9, 3, '#ffffff'); },
    owl: (g, c) => { g.ellipse(0, -2, 13, 15, c); g.poly([-13, 17, -4, 9, -12, 5], c); g.poly([13, 17, 4, 9, 12, 5], c); g.circle(-5.5, 4, 5.5, '#ffffff'); g.circle(5.5, 4, 5.5, '#ffffff'); g.circle(-5, 4, 2.8, HOLE); g.circle(5, 4, 2.8, HOLE); g.poly([-2.5, 0, 2.5, 0, 0, -5], '#ffb454'); for (let i = -1; i < 2; i++) g.poly([i * 5 - 2.5, -7, i * 5 + 2.5, -7, i * 5, -10], HOLE, 0.4); },
    // goals and objectives
    clock: (g, c) => { g.circle(0, -1, 16, c); g.circle(0, -1, 12, HOLE); g.line(0, -1, 0, 8, 3, c); g.line(0, -1, 6, -1, 3, c); g.rect(-3, 14, 6, 4, c); },
    bell: (g, c) => { g.circle(0, 4, 11, c); g.poly([-11, 5, 11, 5, 15, -9, -15, -9], c); g.circle(0, -12, 4, c); g.rect(-2, 13, 4, 5, c); },
    noko: (g, c) => { g.round(-10, -11, 20, 16, 5, c); for (let i = 0; i < 4; i++) g.round(-10 + i * 5.2, 2, 4.5, 8, 2, c); g.line(-15, -15, 15, 15, 7, HOLE); g.line(-15, -15, 15, 15, 3.5, '#ff5a68'); },
    nogear: (g, c) => { g.circle(-1, -4, 11, c); g.rect(-4, 5, 7, 6, c); g.line(2, 11, 9, 17, 3, c); g.line(-15, -15, 15, 15, 7, HOLE); g.line(-15, -15, 15, 15, 3.5, '#ff5a68'); },
    gem: (g, c) => { g.poly([-17, 5, -9, 15, 9, 15, 17, 5, 0, -16], c); g.poly([-17, 5, -7, 5, 0, -16], mix(c, '#000000', 0.25)); g.poly([-7, 5, 7, 5, 0, -16], mix(c, '#ffffff', 0.3)); g.poly([-9, 15, -7, 5, 0, 15], '#ffffff', 0.45); },
    key: (g, c) => { g.ring(-8, 6, 7, 5, c); g.line(-3, 1, 12, -14, 5, c); g.line(7, -9, 12, -4, 4, c); g.line(11, -13, 16, -8, 4, c); },
    statue: (g, c) => { g.circle(0, 12, 6, c); g.poly([-8, 6, 8, 6, 5, -9, -5, -9], c); g.rect(-12, -14, 24, 6, c); g.line(7, 5, 13, 13, 4, c); },
    cell: (g, c) => { g.frame(-14, -15, 28, 30, 3, 4, c); for (let i = -1; i < 2; i++) g.line(i * 7, -14, i * 7, 14, 3.5, c); },
    drill: (g, c) => { g.round(-16, -2, 20, 14, 4, c); g.poly([-14, 0, -5, 0, -8, -16, -16, -16], c); g.rect(4, 1, 5, 8, mix(c, '#ffffff', 0.4)); g.poly([9, 7, 18, 5, 9, 3], '#ffffff'); },
    // actions
    locker: (g, c) => { g.round(-13, -17, 26, 34, 4, c); g.rect(-1.2, -15, 2.4, 30, HOLE); for (let i = 0; i < 3; i++) { g.rect(-10, 10 - i * 5, 7, 2, HOLE); g.rect(3, 10 - i * 5, 7, 2, HOLE); } g.circle(-4, -4, 1.8, HOLE); g.circle(4, -4, 1.8, HOLE); },
    vent: (g, c) => { g.round(-16, -15, 32, 30, 4, c); for (let i = 0; i < 4; i++) g.rect(-12, 7 - i * 6.5, 24, 3.4, HOLE); },
    bulb: (g, c) => { g.circle(0, 4, 12, c); g.rect(-6, -10, 12, 6, c); g.rect(-5, -15, 10, 4, '#ffffff'); g.line(-3, 2, 0, -3, 2, HOLE); g.line(3, 2, 0, -3, 2, HOLE); },
    door: (g, c) => { g.frame(-14, -16, 20, 32, 2, 4, c); g.line(-4, 0, 14, 0, 4, c); g.poly([10, 8, 19, 0, 10, -8], c); },
    zzz: (g, c) => { for (const q of [[-6, -6, 1], [6, 6, 0.7]]) { const x = q[0], y = q[1], s = q[2] * 10; g.line(x - s, y + s, x + s, y + s, 4, c); g.line(x + s, y + s, x - s, y - s, 4, c); g.line(x - s, y - s, x + s, y - s, 4, c); } },
    lift: (g, c) => { g.poly([0, 18, 13, 4, 5, 4, 5, -6, -5, -6, -5, 4, -13, 4], c); g.rect(-14, -14, 28, 5, c); },
    drop: (g, c) => { g.poly([0, -10, 13, 4, 5, 4, 5, 16, -5, 16, -5, 4, -13, 4], c); g.rect(-14, -16, 28, 5, c); },
    wrench: (g, c) => { g.line(-12, -12, 7, 7, 8, c); g.arc(10, 10, 7, -0.4, 4.2, 5.5, c); },
    // menus
    lock: (g, c) => { g.arc(0, 3, 8, 0, Math.PI, 4.5, c); g.round(-12, -14, 24, 18, 4, c); g.circle(0, -4, 3, HOLE); g.rect(-1.4, -10, 2.8, 6, HOLE); },
    pause: (g, c) => { g.round(-10, -13, 7, 26, 2, c); g.round(3, -13, 7, 26, 2, c); },
    play: (g, c) => g.poly([-9, 15, 16, 0, -9, -15], c),
    next: (g, c) => { g.line(-7, 13, 7, 0, 6, c); g.line(7, 0, -7, -13, 6, c); g.circle(7, 0, 3, c); },
    back: (g, c) => { g.line(5, 13, -8, 0, 6, c); g.line(-8, 0, 5, -13, 6, c); g.circle(-8, 0, 3, c); },
    skip: (g, c) => { g.poly([-15, 12, 0, 0, -15, -12], c); g.poly([-1, 12, 13, 0, -1, -12], c); g.rect(12, -12, 4, 24, c); },
    retry: (g, c) => { g.arc(0, 0, 13, 0.75, Math.PI * 2 - 0.35, 5, c); g.poly([4, 7, 18, 14, 17, -1], c); },
    map: (g, c) => { g.poly([-17, 11, -6, 15, -6, -11, -17, -15], c); g.poly([-6, 15, 6, 11, 6, -15, -6, -11], mix(c, '#000000', 0.3)); g.poly([6, 11, 17, 15, 17, -11, 6, -15], c); },
    home: (g, c) => { g.poly([-18, 1, 0, 17, 18, 1], c); g.rect(-12, -15, 24, 17, c); g.rect(-4, -15, 8, 11, HOLE); },
    trophy: (g, c) => { g.poly([-10, 16, 10, 16, 7, -1, 0, -6, -7, -1], c); g.ring(-11, 9, 5, 3, c); g.ring(11, 9, 5, 3, c); g.rect(-2.5, -11, 5, 6, c); g.round(-9, -16, 18, 5, 2, c); },
    book: (g, c) => { g.poly([-17, 12, -1, 9, -1, -13, -17, -10], c); g.poly([17, 12, 1, 9, 1, -13, 17, -10], c); for (let i = 0; i < 3; i++) { g.line(-13, 6 - i * 5, -5, 4.6 - i * 5, 2, HOLE); g.line(13, 6 - i * 5, 5, 4.6 - i * 5, 2, HOLE); } },
    gear: (g, c) => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4, x = Math.cos(a) * 17, y = Math.sin(a) * 17; g.line(-x, -y, x, y, 7, c); } g.circle(0, 0, 12.5, c); g.circle(0, 0, 5.5, HOLE); },
    chart: (g, c) => { g.rect(-15, -14, 8, 14, c); g.rect(-4, -14, 8, 22, c); g.rect(7, -14, 8, 30, c); },
    hanger: (g, c) => { g.arc(0, 11, 4.5, -Math.PI / 2, Math.PI, 3, c); g.line(0, 6, -17, -8, 4, c); g.line(0, 6, 17, -8, 4, c); g.line(-17, -8, 17, -8, 4, c); },
    moon: (g, c) => { const p: number[] = []; for (let i = 0; i <= 16; i++) { const q = 0.9 + (i / 16) * 4.4; p.push(Math.cos(q) * 17, Math.sin(q) * 17); } for (let i = 16; i >= 0; i--) { const q = 1.35 + (i / 16) * 3.5; p.push(8 + Math.cos(q) * 13.6, Math.sin(q) * 13.6); } g.poly(p, c); },
    calendar: (g, c) => { g.round(-15, -15, 30, 28, 4, c); g.rect(-11, -11, 22, 15, HOLE); g.rect(-9, 10, 4, 8, c); g.rect(5, 10, 4, 8, c); for (let i = 0; i < 6; i++) g.rect(-8 + (i % 3) * 6.5, -2 - Math.floor(i / 3) * 6, 3.5, 3.5, c); },
    share: (g, c) => { g.line(-9, 0, 9, 10, 3, c); g.line(-9, 0, 9, -10, 3, c); g.circle(-10, 0, 6, c); g.circle(10, 10, 6, c); g.circle(10, -10, 6, c); },
    sound: (g, c) => { g.poly([-16, 6, -8, 6, 1, 14, 1, -14, -8, -6, -16, -6], c); g.arc(3, 0, 7, -0.9, 0.9, 3, c); g.arc(3, 0, 13, -0.9, 0.9, 3, c); },
    music: (g, c) => { g.ellipse(-8, -11, 6, 4.5, c); g.ellipse(9, -8, 6, 4.5, c); g.rect(-5, -11, 3, 25, c); g.rect(12, -8, 3, 25, c); g.poly([-5, 14, 15, 17, 15, 11, -5, 8], c); },
    phone: (g, c) => { g.round(-8, -15, 16, 30, 3, c); g.rect(-5, -9, 10, 19, HOLE); g.arc(-8, 0, 7, 2.4, 3.9, 2.5, c); g.arc(8, 0, 7, -0.75, 0.75, 2.5, c); },
    globe: (g, c) => { g.ring(0, 0, 15, 3, c); g.line(-15, 0, 15, 0, 2.5, c); g.line(0, -15, 0, 15, 2.5, c); g.arc(-9, 0, 15, -0.93, 0.93, 2.5, c); g.arc(9, 0, 15, Math.PI - 0.93, Math.PI + 0.93, 2.5, c); },
    spark: (g, c) => { g.poly([0, 18, 4, 4, 18, 0, 4, -4, 0, -18, -4, -4, -18, 0, -4, 4], c); },
    trash: (g, c) => { g.poly([-11, 7, 11, 7, 8, -16, -8, -16], c); g.rect(-14, 9, 28, 4, c); g.rect(-4, 13, 8, 4, c); },
    star: (g, c) => g.poly(STAR, c),
    check: (g, c) => { g.line(-14, 0, -4, -11, 6, c); g.line(-4, -11, 15, 11, 6, c); g.circle(-4, -11, 3, c); },
    cross: (g, c) => { g.line(-11, -11, 11, 11, 6, c); g.line(-11, 11, 11, -11, 6, c); },
    plus: (g, c) => { g.rect(-12, -2.5, 24, 5, c); g.rect(-2.5, -12, 5, 24, c); },
    person: (g, c) => { g.circle(0, 8, 8, c); g.ellipse(0, -10, 14, 9, c); },
    skull: (g, c) => { g.circle(0, 4, 14, c); g.round(-8, -15, 16, 12, 3, c); g.circle(-5.5, 3, 4, HOLE); g.circle(5.5, 3, 4, HOLE); g.rect(-1, -15, 2, 6, HOLE); g.rect(-5.5, -15, 2, 5, HOLE); g.rect(3.5, -15, 2, 5, HOLE); },
};

export function icon(g: Painter, id: string, x: number, y: number, s: number, c: string, a = 1) {
    const flip = g.mirror && !POINTS[id];
    if (flip) { g.mirror = false; x = -x; }
    g.at(x, y, 0, s, a);
    (ICONS[id] || ICONS.star)(g, c);
    g.reset();
    if (flip) g.mirror = true;
}

/** Round medal for a trick. */
export function perkIcon(g: Painter, id: PerkId, x: number, y: number, r: number, a = 1) {
    const p = PERKS[id];
    g.circle(x, y, r, mix(p.color, '#0b0d1c', 0.68), a); g.ring(x, y, r - 1.5, 3, p.color, 0.9 * a);
    icon(g, p.icon, x, y, r / 32, p.color, a);
}

const GADGET_ART: Record<GadgetId, (h: Painter) => void> = {
    coin: (h) => { h.circle(0, 0, 18, '#e0a42e'); h.circle(0, 0, 13, '#ffd45e'); h.rect(-2.5, -8, 5, 16, '#a8741a'); },
    smoke: (h) => { h.circle(0, -3, 15, '#5a6478'); h.circle(-5, 2, 4, '#8a94a8'); h.rect(-5, 9, 10, 7, '#8a94a8'); h.circle(9, 19, 6, '#e8ecf4', 0.8); h.circle(16, 24, 5, '#e8ecf4', 0.5); },
    dart: (h) => { h.line(-15, -9, 9, 7, 5, '#d8e4ff'); h.poly([7, 11, 21, 14, 12, 3], '#8cf0a0'); h.poly([-11, -6, -15, -17, -24, -15, -18, -5], '#ff6a88'); },
    emp: (h) => { h.circle(0, 0, 18, '#1f4a78'); h.ring(0, 0, 18, 2.5, '#6cc8ff'); h.poly([4, 15, -9, -1, -1, -1, -4, -15, 9, 2, 1, 2], '#8ce0ff'); },
    steak: (h) => { h.ellipse(0, 0, 20, 14, '#a8443c'); h.ellipse(2, 2, 13, 8, '#e08a78'); h.circle(-9, 1, 4, '#fff2e0'); },
    decoy: (h) => { h.poly([-13, -18, 13, -18, 20, 14, -20, 14], '#c8a0ff', 0.22); h.circle(0, 9, 7.5, '#c8a0ff', 0.9); h.ellipse(0, -5, 11, 8, '#c8a0ff', 0.9); for (let i = 0; i < 4; i++) h.rect(-13, -9 + i * 7, 26, 1.6, '#ffffff', 0.55); h.round(-11, -20, 22, 6, 3, '#6a4aa8'); },
    cloak: (h) => { h.round(-9, -18, 18, 25, 4, '#3f8a9c'); h.rect(-9, -8, 18, 7, '#a8f0ff'); h.rect(-5, 7, 10, 6, '#d8f8ff'); h.circle(12, 14, 3, '#a8f0ff', 0.9); h.circle(18, 18, 3.5, '#a8f0ff', 0.6); h.circle(18, 10, 2.5, '#a8f0ff', 0.6); },
    key: (h) => { h.ring(-8, 7, 8, 5, '#ffc08a'); h.circle(-8, 7, 3, '#ffffff', 0.5); h.line(-2, 1, 14, -15, 5, '#ffc08a'); h.line(8, -9, 13, -4, 4, '#ffc08a'); h.line(12, -13, 17, -8, 4, '#ffc08a'); },
};
export function gadgetIcon(g: Painter, id: GadgetId, x: number, y: number, s: number, a = 1) {
    const flip = g.mirror;
    if (flip) { g.mirror = false; x = -x; }
    g.at(x, y, 0, s, a); GADGET_ART[id](g); g.reset();
    g.mirror = flip;
}

export const GOAL_ICON: Record<StarGoal, string> = { ghost: 'eye', quiet: 'bell', fast: 'clock', loot: 'bag', clean: 'noko', nogadget: 'nogear', nohit: 'heart' };
export const JOB_ICON: Record<Objective, string> = { safe: 'dial', artifacts: 'gem', hack: 'chip', pickpocket: 'key', heavy: 'statue', rescue: 'cell', drill: 'drill' };
/** Icons for World.actionLabel(). Unknown labels show a hand. */
export const ACTION_ICON: Record<string, string> = { 'EXIT': 'door', 'K.O.': 'zzz', 'CRACK': 'dial', 'HACK': 'chip', 'STEAL': 'gem', 'HIDE': 'locker', 'CRAWL': 'vent', 'LIGHTS': 'bulb', 'SEALED': 'lock', 'PICK': 'key', 'LIFT': 'lift', 'DROP': 'drop', 'FREE': 'cell', 'ROB': 'magnet', 'DRILL': 'drill', 'FIX': 'wrench' };
