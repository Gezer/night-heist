// Pictures for the menus: characters, talking portraits and the ten chapter landmarks.
import { EnemyId, themeOf } from '../data';
import { Painter, mix } from '../draw';
import * as Render from '../render';
import type { Who } from '../story';

// render.ts draws the real characters. Until it exports them, the simple versions below are used.
const R: any = Render;
export function thiefArt(g: Painter, x: number, y: number, ang: number, scale: number, outfit: string, walk = 0, t = 0) { if (R.drawThiefArt) R.drawThiefArt(g, x, y, ang, scale, outfit, walk, t); else plainThief(g, x, y, ang, scale, outfit, walk); g.reset(); }
export function enemyArt(g: Painter, id: EnemyId, x: number, y: number, ang: number, scale: number, t = 0) { if (R.drawEnemyArt) R.drawEnemyArt(g, id, x, y, ang, scale, t); else plainEnemy(g, id, x, y, ang, scale, t); g.reset(); }

const WEAR: Record<string, [string, string, string]> = { classic: ['#e8e6ee', '#22232f', '#d8323f'], noir: ['#6a7080', '#2a2d38', '#c8ccd8'], ninja: ['#23253a', '#12131e', '#ff4a5a'], santa: ['#d83a44', '#f4f0ea', '#ffffff'], neon: ['#1c2a4a', '#5cf2e0', '#ff5fa8'], ghost: ['#dfe8ff', '#a8b8e0', '#ffffff'], gold: ['#ffd45e', '#b8841c', '#fff2c0'], royal: ['#7a4ac8', '#ffd45e', '#ffd45e'] };
function plainThief(f: Painter, x: number, y: number, ang: number, s: number, outfit: string, walk: number) {
    const c = WEAR[outfit] || WEAR.classic, k = Math.sin(walk);
    f.at(x, y - 4 * s, ang, s); f.ellipse(0, 0, 18, 22, '#000000', 0.35);
    f.at(x, y, ang, s);
    f.ellipse(k * 11, 8, 9, 5.5, '#15161f'); f.ellipse(-k * 11, -8, 9, 5.5, '#15161f');
    f.ellipse(0, 0, 11.5, 18, c[0]); f.ellipse(0, 0, 4, 17.6, c[1]); f.ellipse(7.5, 0, 2.2, 13, c[1]); f.ellipse(-7.5, 0, 2.2, 13, c[1]);
    f.circle(8 + k * 4, 16, 5, '#1b1c26'); f.circle(8 - k * 4, -16, 5, '#1b1c26');
    f.circle(2, 0, 11.5, '#1b1c26'); f.ellipse(8, 0, 5.5, 8.5, '#f0c49a'); f.ellipse(9, 0, 4, 8.8, '#1b1c26'); f.circle(11, 3.5, 2, '#ffffff'); f.circle(11, -3.5, 2, '#ffffff'); f.circle(-1, 0, 8, mix(c[1], '#2c2e3e', 0.5)); f.circle(-3, 0, 3, c[2]);
}

export const LAW: Record<EnemyId, string> = { guard: '#a0a58a', cop: '#5a86e8', dog: '#c08850', detective: '#c8a070', swat: '#7a8aa8', fbi: '#ff7a5c', drone: '#8ce0ff', kane: '#ff4a5a', riot: '#6a84c8', sniper: '#7aa07a', robot: '#a8b4c8', captain: '#7fa0ff', sarge: '#7fa0ff', handler: '#c89070', fox: '#ff9a5a', commander: '#8ab08a', overseer: '#ff6a78', director: '#d8dce8' };
const SUIT: Record<EnemyId, [string, string]> = { guard: ['#8b8f7a', '#4f5344'], cop: ['#2f56b0', '#1c336e'], detective: ['#b08a5c', '#7a5a3a'], swat: ['#3c4558', '#1c212c'], fbi: ['#232733', '#2a1f1a'], kane: ['#3a3346', '#c22f3c'], dog: ['#8a5a34', '#3a2a22'], drone: ['#59657a', '#39404e'], riot: ['#26304a', '#141a2a'], sniper: ['#3a4a3a', '#1c261c'], robot: ['#8a96a8', '#4a5468'], captain: ['#22408a', '#f2f0ff'], sarge: ['#2f56b0', '#ffd45e'], handler: ['#6a4a3a', '#3a2a22'], fox: ['#c8743a', '#7a3a1a'], commander: ['#2a3a2f', '#5a7a5a'], overseer: ['#59657a', '#ff4a5a'], director: ['#15161d', '#d8dce8'] };
function plainEnemy(f: Painter, id: EnemyId, x: number, y: number, ang: number, s: number, t: number) {
    const c = SUIT[id];
    f.at(x, y, ang, s);
    if (id === 'drone') { for (const q of [[13, 13], [13, -13], [-13, 13], [-13, -13]]) { f.line(0, 0, q[0], q[1], 4, c[1]); f.circle(q[0], q[1], 10, '#c8dcf0', 0.35); } f.circle(0, 0, 11, c[0]); f.circle(5, 0, 5, '#6cd8ff'); return; }
    if (id === 'dog') { f.line(-18, 0, -29, Math.sin(t * 9) * 6, 5, '#5e3d26'); f.ellipse(-2, 0, 19, 9, c[0]); f.ellipse(-4, 0, 13, 6.5, c[1]); f.rect(1, -8, 6, 16, '#2f5ad0'); f.circle(15, 0, 8.5, c[0]); f.ellipse(24, 0, 6, 4.5, '#5a3a24'); f.circle(29, 0, 2.5, '#15110e'); return; }
    if (id === 'robot' || id === 'overseer') { f.poly([-16, -16, 12, -16, 18, -8, 18, 8, 12, 16, -16, 16], c[0]); f.poly([-10, -10, 8, -10, 8, 10, -10, 10], mix(c[0], '#000000', 0.35)); f.circle(9, 0, 6, id === 'overseer' ? '#ff4a5a' : '#6cd8ff'); return; }
    f.ellipse(0, 0, 12, 19, c[0]); f.circle(12, 15, 5, '#eebf95'); f.circle(11, -15, 5, '#eebf95'); f.circle(3, 0, 11, '#eebf95');
    if (id === 'riot') f.rect(19, -18, 5, 36, '#a8d0ff', 0.8);
    f.poly([8, -9, 15, -7, 17, 0, 15, 7, 8, 9], '#11141d'); f.circle(0, 0, 12, c[1]); f.circle(-1, 0, 8.5, mix(c[1], '#ffffff', 0.18));
}

// ---------------------------------------------------------------- portraits
/** Head and shoulders, about 200 wide and 230 tall, standing on (x, y). talk: 0..1 mouth opening. */
export function portrait(g: Painter, who: Who, x: number, y: number, s: number, t: number, talk: number, a = 1) {
    const bob = Math.sin(t * 1.7 + who.length) * 2 + talk * 2, blink = (t * 0.9 + who.length * 0.37) % 3.4 < 0.12, hy = 128 + bob;
    const P = (c: string, ...p: number[]) => g.poly(p, c);
    const skin = { thief: '#f0c49a', nina: '#d99a74', gus: '#f2c4a4', pixel: '#8a5a40', kane: '#e8c0a0' }[who], dark = mix(skin, '#5a1f2a', 0.28);
    g.at(x, y, 0, s, a);
    const body = (c: string, w = 92) => { P(c, -w, 0, -w + 6, 34, -w * 0.62, 62, -24, 72, 24, 72, w * 0.62, 62, w - 6, 34, w, 0); };
    const neck = () => { g.rect(-16, 58, 32, 34, dark); };
    const head = (w = 44, h = 52) => { g.ellipse(-w, hy - 4, 8, 12, dark); g.ellipse(w, hy - 4, 8, 12, dark); g.ellipse(0, hy, w, h, skin); };
    const eyes = (c: string, dy = 0, r = 6) => { for (const q of [-17, 17]) { if (blink) g.line(q - 8, hy + 6 + dy, q + 8, hy + 6 + dy, 3.5, '#2a1c22'); else { g.ellipse(q, hy + 6 + dy, 9, 8, '#ffffff'); g.circle(q + 1.5, hy + 5 + dy, r, c); g.circle(q + 3.5, hy + 8 + dy, 2, '#ffffff'); } } };
    const brows = (c: string, tilt: number, w = 5) => { g.line(-28, hy + 19 - tilt, -9, hy + 20 - tilt, w, c); g.line(28, hy + 19 - tilt, 9, hy + 20 - tilt, w, c); };
    const mouth = (c: string, w = 13, smile = 5) => { if (talk > 0.15) { g.ellipse(0, hy - 27, w * 0.8, 3 + talk * 8, '#5a1c28'); g.ellipse(0, hy - 29 - talk * 3, w * 0.45, 1 + talk * 3, '#ff8a90'); } else { g.line(-w, hy - 25 + smile * 0.4, 0, hy - 28, 3.5, c); g.line(0, hy - 28, w, hy - 25 + smile * 0.4, 3.5, c); } };
    if (who === 'thief') {
        body('#e8e6ee'); for (let i = 0; i < 3; i++) g.rect(-84 + i * 3, 6 + i * 19, 168 - i * 6 - (i === 2 ? 40 : 0), 9, '#22232f');
        g.rect(-21, 60, 42, 20, '#22232f'); head();
        g.poly([-46, hy + 18, 46, hy + 18, 44, hy - 7, 14, hy - 10, 0, hy - 3, -14, hy - 10, -44, hy - 7], '#1b1c26');
        eyes('#3a2a1c'); mouth('#8a4a3a', 14, 9);
        g.ellipse(0, hy + 34, 48, 30, '#2c2e3e'); g.round(-49, hy + 16, 98, 15, 7, '#1b1c26'); g.circle(0, hy + 66, 9, '#d8323f');
    } else if (who === 'nina') {
        g.ellipse(0, hy - 4, 62, 68, '#3a1a2c'); body('#b8306a'); P('#8a1f4c', -24, 72, 0, 22, 24, 72); neck(); g.circle(0, 46, 6, '#ffd45e'); head(41, 50);
        P('#3a1a2c', -46, hy + 2, -44, hy + 44, 0, hy + 62, 46, hy + 42, 46, hy + 4, 30, hy + 30, -8, hy + 34); eyes('#3a7a5a'); brows('#3a1a2c', 1, 4); mouth('#d8304a', 13, 8);
        g.circle(-44, hy - 20, 5, '#ffd45e'); g.circle(44, hy - 20, 5, '#ffd45e');
    } else if (who === 'gus') {
        body('#5a7a4a', 100); P('#3f5a36', -30, 70, 0, 20, 30, 70); g.rect(-20, 56, 40, 32, dark); head(48, 50);
        g.ellipse(0, hy - 24, 40, 26, '#a8a4a0'); g.ellipse(0, hy - 10, 26, 12, skin); g.circle(0, hy - 5, 10, mix(skin, '#ff5a5a', 0.3)); g.ellipse(-12, hy - 16, 15, 6, '#c8c4be'); g.ellipse(12, hy - 16, 15, 6, '#c8c4be');
        eyes('#3a5a8a', 2, 5); brows('#a8a4a0', 0, 6); if (talk > 0.15) g.ellipse(0, hy - 28, 10, 2 + talk * 8, '#5a1c28');
        g.ellipse(0, hy + 36, 51, 24, '#c8962c'); g.rect(-50, hy + 22, 100, 12, '#a8761c'); g.poly([-8, hy + 26, 62, hy + 26, 58, hy + 16, -8, hy + 16], '#7a5414');
    } else if (who === 'pixel') {
        body('#22384a'); P('#2f5266', -60, 60, -34, 84, 34, 84, 60, 60, 0, 40); g.line(-12, 52, -12, 26, 3, '#5cf2e0'); g.line(12, 52, 12, 26, 3, '#5cf2e0'); neck(); head(42, 48);
        g.ellipse(0, hy + 32, 47, 28, '#5cf2e0'); g.poly([-47, hy + 32, -52, hy - 2, -38, hy + 20], '#5cf2e0'); g.poly([47, hy + 32, 52, hy - 2, 38, hy + 20, 4, hy + 16], '#36c8ba'); g.poly([-36, hy + 34, -20, hy + 12, -4, hy + 30, 12, hy + 10, 34, hy + 34], '#5cf2e0');
        eyes('#1c2a3a'); g.ring(-17, hy + 6, 14, 3.5, '#ff5fa8'); g.ring(17, hy + 6, 14, 3.5, '#ff5fa8'); g.line(-3, hy + 6, 3, hy + 6, 3.5, '#ff5fa8'); mouth('#4a2418', 11, 8);
        g.arc(0, hy + 4, 56, 0.25, Math.PI - 0.25, 7, '#e8ecf4'); g.round(-62, hy - 14, 16, 34, 7, '#e8ecf4'); g.round(46, hy - 14, 16, 34, 7, '#e8ecf4');
    } else {
        body('#3a3346', 98); P('#ffffff', -20, 72, 0, 26, 20, 72); P('#c22f3c', -6, 64, 0, 18, 6, 64); P('#2a2434', -24, 74, -52, 62, -14, 0, 0, 24); P('#2a2434', 24, 74, 52, 62, 14, 0, 0, 24); neck(); head(43, 54);
        g.ellipse(0, hy - 38, 27, 14, mix(skin, '#6a6a72', 0.45)); eyes('#2a4a6a', 0, 5); g.line(-30, hy + 20, -8, hy + 14, 6, '#4a3a34'); g.line(30, hy + 20, 8, hy + 14, 6, '#4a3a34'); mouth('#7a3a34', 13, -8); g.line(24, hy - 2, 32, hy - 20, 2.5, '#b8806a');
        g.ellipse(0, hy + 30, 74, 13, '#15161d'); g.poly([-44, hy + 32, -36, hy + 74, 0, hy + 68, 36, hy + 74, 44, hy + 32], '#262833'); g.poly([-44, hy + 34, -42, hy + 46, 42, hy + 46, 44, hy + 34], '#c22f3c');
    }
    g.reset();
}

// ---------------------------------------------------------------- landmarks
/** A small night-time building for each chapter, about 240 wide and 190 tall, standing on (x, y). */
export function landmark(g: Painter, theme: string, x: number, y: number, s: number, t: number, a = 1) {
    const th = themeOf(theme), c = th.accent, w = mix(th.wallFace, '#ffffff', 0.08), d = th.wall, lit = '#ffe08a', f = Math.floor(t * 3) % 2;
    g.at(x, y, 0, s, a);
    g.ellipse(0, 0, 138, 13, '#000000', 0.35);
    const win = (px: number, py: number, pw: number, ph: number, on = true) => g.rect(px, py, pw, ph, on ? lit : '#141a30', on ? 0.92 : 0.8);
    const cols = (n: number, w0: number, y0: number, h: number, cw: number) => { for (let i = 0; i < n; i++) { const px = -w0 + (i * 2 * w0) / (n - 1); g.rect(px - cw / 2, y0, cw, h, mix(w, '#ffffff', 0.35)); g.rect(px + cw * 0.12, y0, cw * 0.38, h, '#000000', 0.16); } };
    switch (theme) {
    case 'pawn':
        g.rect(-86, 0, 172, 120, w); g.rect(-86, 112, 172, 12, d); g.rect(-70, 10, 84, 52, '#1a1524'); win(-66, 14, 76, 44); for (let i = 0; i < 3; i++) g.circle(-50 + i * 22, 24, 6, th.trim);
        g.rect(28, 0, 42, 66, d); win(34, 30, 30, 28); g.circle(62, 22, 3, c);
        for (let i = 0; i < 9; i++) g.poly([-92 + i * 20.5, 84, -71.5 + i * 20.5, 84, -73 + i * 20, 62, -90 + i * 20, 62], i % 2 ? '#f4ead8' : '#d8483f');
        g.line(0, 124, 0, 142, 4, d); for (const q of [[-15, 154], [15, 154], [0, 176]]) { g.circle(q[0], q[1], 13, '#c98a1c'); g.circle(q[0] - 2, q[1] + 3, 9, '#ffd45e'); } break;
    case 'mansion':
        g.rect(-104, 0, 208, 76, w); g.rect(-38, 0, 76, 104, mix(w, '#ffffff', 0.1)); g.poly([-114, 76, -88, 112, -30, 112, -30, 76], d); g.poly([114, 76, 88, 112, 30, 112, 30, 76], d); g.poly([-52, 104, 0, 150, 52, 104], mix(d, '#7a3040', 0.5));
        g.rect(66, 100, 16, 34, d); for (let i = 0; i < 2; i++) for (const q of [-88, -60, 44, 72]) win(q, 14 + i * 32, 17, 20, (i + q) % 3 !== 0); win(-26, 62, 16, 26); win(10, 62, 16, 26); g.circle(0, 122, 8, lit); g.rect(-13, 0, 26, 44, '#3a1c1c'); g.circle(7, 20, 2.5, c);
        for (const q of [-122, 122]) { g.circle(q, 20, 20, '#1f5a3c'); g.circle(q * 0.97, 30, 13, '#2f7a4c'); } break;
    case 'museum':
        g.rect(-112, 0, 224, 10, mix(w, '#ffffff', 0.4)); g.rect(-104, 10, 208, 9, mix(w, '#ffffff', 0.25)); g.rect(-96, 19, 192, 78, d); g.rect(-20, 19, 40, 56, lit, 0.85); cols(6, 86, 19, 78, 15); g.rect(-106, 97, 212, 14, mix(w, '#ffffff', 0.3)); g.poly([-110, 111, 0, 160, 110, 111], mix(w, '#ffffff', 0.2)); g.poly([-78, 116, 0, 150, 78, 116], mix(d, '#ffffff', 0.08)); g.circle(0, 128, 10, c); break;
    case 'casino':
        g.rect(-96, 0, 192, 62, w); g.rect(-60, 62, 120, 78, mix(w, '#000000', 0.2)); g.round(-74, 118, 148, 56, 12, '#160f2a'); g.frame(-74, 118, 148, 56, 12, 4, c); g.poly([0, 164, 17, 146, 0, 128, -17, 146], f ? '#ff5fa8' : '#ffd45e'); g.circle(-44, 146, 10, '#5cf2e0'); g.circle(44, 146, 10, '#5cf2e0');
        for (let i = 0; i < 11; i++) g.circle(-90 + i * 18, 62, 5, (i + f) % 2 ? '#ffd45e' : '#ff5fa8'); for (let i = 0; i < 4; i++) win(-50 + i * 28, 78, 16, 26, (i + f) % 3 !== 0); g.rect(-30, 0, 60, 44, '#160f2a'); win(-25, 0, 23, 38); win(2, 0, 23, 38); break;
    case 'jail': {
        const sw = Math.sin(t * 0.8); g.poly([-92, 146, -92 + sw * 120 - 26, 30, -92 + sw * 120 + 26, 30], '#fff2c0', 0.12);
        g.rect(-96, 0, 192, 92, w); for (let i = 0; i < 10; i++) g.rect(-96 + i * 20, 92, 11, 9, w); for (let i = 0; i < 5; i++) { const px = -62 + i * 27; win(px, 48, 17, 24, i !== 3); for (let k = 0; k < 3; k++) g.rect(px + 2.5 + k * 5, 46, 2, 28, '#141a20'); }
        for (const q of [-104, 104]) { g.rect(q - 17, 0, 34, 126, mix(w, '#000000', 0.18)); g.rect(q - 23, 126, 46, 26, d); win(q - 17, 132, 34, 13); g.poly([q - 27, 152, q, 172, q + 27, 152], mix(d, c, 0.25)); }
        g.rect(-22, 0, 44, 38, '#15191a'); for (let i = 0; i < 5; i++) g.rect(-19 + i * 9, 0, 3, 38, '#7a8a8a'); break; }
    case 'bank':
        g.rect(-100, 0, 200, 12, mix(w, '#ffffff', 0.35)); g.rect(-90, 12, 180, 88, d); cols(5, 78, 12, 80, 17); g.rect(-98, 92, 196, 16, mix(w, '#ffffff', 0.28)); g.poly([-60, 108, -46, 146, 46, 146, 60, 108], mix(w, '#ffffff', 0.12)); g.ellipse(0, 144, 44, 26, th.trim); g.rect(-3, 166, 6, 18, th.trim);
        g.circle(0, 126, 15, '#c98a1c'); g.circle(0, 126, 11.5, '#ffd45e'); g.rect(-2, 118, 4, 16, '#a8741a'); g.rect(-19, 12, 38, 56, '#101722'); g.circle(0, 40, 14, '#8a96a8'); g.circle(0, 40, 8, '#4a5468'); break;
    case 'harbor':
        g.rect(-136, -6, 272, 18, '#12304a'); for (let i = 0; i < 6; i++) g.line(-126 + i * 44 + Math.sin(t * 1.4 + i) * 6, 3, -104 + i * 44 + Math.sin(t * 1.4 + i) * 6, 3, 3, '#4a86a8', 0.8);
        g.poly([-112, 40, 66, 40, 48, 8, -92, 8], '#8a3a30'); g.rect(-112, 38, 178, 7, '#f2e8da'); g.rect(-100, 45, 40, 44, '#e8ecf0'); win(-94, 66, 28, 12); g.rect(-86, 89, 14, 24, '#d8483f'); ['#e0823c', '#3f8a9c', '#d9b04a', '#5a7ac2'].forEach((q, i) => g.rect(-52 + (i % 2) * 42, 45 + Math.floor(i / 2) * 20, 39, 18, q));
        g.rect(88, 0, 12, 160, th.trim); g.line(-20, 158, 126, 158, 9, th.trim); g.line(94, 182, -10, 160, 3, th.trim); g.line(94, 182, 124, 160, 3, th.trim); g.line(94, 158, 94, 182, 5, th.trim); g.line(0, 156, 0, 112 + Math.sin(t) * 6, 2.5, '#c8d0d8'); g.rect(-14, 96 + Math.sin(t) * 6, 28, 16, '#c2503c'); win(100, 122, 18, 16); break;
    case 'lab':
        g.rect(-108, 0, 216, 50, w); g.ellipse(0, 50, 70, 62, mix(c, '#0a2030', 0.62)); g.rect(-72, 0, 144, 50, w); g.arc(0, 50, 66, 0, Math.PI, 4, c); g.arc(0, 50, 38, 0, Math.PI, 2, c, 0.5); g.line(0, 50, 0, 112, 2, c, 0.5); for (let i = 0; i < 7; i++) win(-98 + i * 29, 14, 20, 20, i % 3 !== 1);
        g.ring(0, 78, 6 + ((t * 14) % 30), 2, c, 1 - ((t * 14) % 30) / 30); g.circle(0, 78, 8, c); g.rect(88, 50, 6, 74, th.trim); g.circle(91, 128, 7, f ? '#ff4a5a' : '#5a1f2a'); g.ellipse(-90, 62, 18, 12, '#d8e4ec'); break;
    case 'evidence':
        g.rect(-92, 0, 184, 104, w); g.rect(-100, 104, 200, 12, d); g.rect(-44, 116, 88, 40, mix(w, '#000000', 0.15)); for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) if (Math.abs(k - 2.5) > 1 || i > 1) win(-80 + k * 29, 12 + i * 30, 17, 18, (i * 5 + k * 3) % 4 !== 0);
        g.poly([0, 150, 18, 143, 15, 126, 0, 116, -15, 126, -18, 143], '#ffd45e'); g.circle(0, 134, 6, '#a8741a'); g.rect(-26, 0, 52, 50, '#101728'); win(-22, 0, 20, 42); win(2, 0, 20, 42); g.round(-30, 156, 27, 13, 4, '#3f6bff', f ? 1 : 0.35); g.round(3, 156, 27, 13, 4, '#ff3f52', f ? 0.35 : 1); break;
    default:
        g.poly([-122, 0, -108, 96, 108, 96, 122, 0], w); g.rect(-114, 92, 228, 12, d); g.poly([-74, 104, -66, 148, 66, 148, 74, 104], mix(w, '#ffffff', 0.1)); for (let i = 0; i < 6; i++) win(-92 + i * 35, 56, 10, 26, i % 2 === 0);
        g.circle(0, 34, 33, '#2a2830'); g.circle(0, 34, 27, '#8a8478'); g.circle(0, 34, 18, '#5a564c'); for (let i = 0; i < 4; i++) { const q = t * 0.4 + (i * Math.PI) / 2; g.line(0, 34, Math.cos(q) * 22, 34 + Math.sin(q) * 22, 5, th.trim); } g.circle(0, 34, 7, th.trim);
        g.circle(0, 176, 36 + Math.sin(t * 2) * 4, '#bfe8ff', 0.12); g.poly([-24, 182, -13, 196, 13, 196, 24, 182, 0, 152], '#8fd8ff'); g.poly([-9, 182, 9, 182, 0, 152], '#e8f8ff'); g.poly([-24, 182, -9, 182, 0, 152], '#5cb0e8');
    }
    g.reset();
}
