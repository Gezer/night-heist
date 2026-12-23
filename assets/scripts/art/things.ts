import { Painter, mix } from '../draw';
import { Door, Item, Level, Plate, T } from '../level';
import { Drill, World } from '../world';
import { dark, lite } from './props';
import { drawFriendArt, drawStatueArt } from './people';

const S = 64, PI = Math.PI, INK = '#0a0b12', GOLD = '#ffd45e', MINT = '#8cf0a0', RED = '#ff4a5a';

/** Doors turn on a hinge. side is +1 or -1: the way this door opens. */
export function drawDoor(f: Painter, g: Painter, d: Door, side: number, trim: string, accent: string, t: number) {
    const cx = (d.x + 0.5) * S, cy = (d.y + 0.5) * S, k = d.open * d.open * (3 - 2 * d.open), turn = k * 1.42 * side, base = d.vertical ? PI / 2 : 0, hx = d.vertical ? cx : cx - 31, hy = d.vertical ? cy - 31 : cy, L = 62;
    const c = d.hard ? '#aab6c8' : d.locked ? '#b0502e' : mix(trim, '#6a4024', 0.55);
    f.at(hx + 3, hy - 5, base + turn, 1); f.softRect(2, -5, L - 4, 9, 5, '#000000', 0.4);
    f.at(hx, hy, base + turn, 1);
    const w = d.hard ? 11 : 7.5;
    f.round(-1, -w, L + 2, w * 2, 3, INK); f.round(1, -w + 2, L - 2, w * 2 - 4, 2, dark(c, 0.3)); f.round(1, -w + 5, L - 2, w * 2 - 7, 2, c); f.rect(3, w - 4.4, L - 6, 1.6, lite(c, 0.4));
    if (d.hard) { for (let i = 0; i < 4; i++) f.circle(7 + i * 16, 0, 2.2, '#5a6678'); f.circle(L / 2, 0, 9.5, INK); f.circle(L / 2, 0, 7.6, '#6a7688'); f.circle(L / 2, 0, 3.4, d.locked ? RED : MINT); } else { f.round(9, -w + 6, 18, w * 2 - 10, 1, dark(c, 0.18)); f.round(33, -w + 6, 18, w * 2 - 10, 1, dark(c, 0.18)); f.circle(L - 6, -w - 1, 2.6, GOLD); f.circle(L - 6, w + 1, 2.6, GOLD); }
    f.circle(1, 0, 4, '#4a5060');
    f.reset();
    if (d.locked && d.open < 0.5) {
        const p = 0.5 + 0.5 * Math.sin(t * 3 + d.x);
        if (!d.hard) { f.arc(cx, cy + 4, 6.5, 0, PI, 3.4, INK); f.arc(cx, cy + 4, 6.5, 0, PI, 2, '#e8ecf4'); f.round(cx - 10, cy - 10, 20, 15, 3.5, INK); f.round(cx - 8.4, cy - 8.4, 16.8, 11.8, 2.5, GOLD); f.circle(cx, cy - 2, 2.4, INK); }
        g.glow(cx, cy, 34, d.hard ? RED : accent, 0.22 + p * 0.16);
    }
}

export function drawItem(f: Painter, g: Painter, w: World, it: Item, t: number, open: number, calm: boolean) {
    const x = it.x * S, y = it.y * S, p = calm ? 0.6 : 0.5 + 0.5 * Math.sin(t * 4), th = w.lv.theme;
    switch (it.type) {
    case 'safe': {
        f.softRect(x - 27, y - 33, 54, 52, 9, '#000000', 0.5);
        f.round(x - 30, y - 31, 60, 61, 7, INK); f.round(x - 28, y - 29, 56, 16, 4, '#2a303e'); f.round(x - 28, y - 22, 56, 50, 6, '#5a667a'); f.round(x - 25, y - 18, 50, 43, 4, '#7c8a9e'); f.rect(x - 24, y + 21, 48, 2.4, '#b8c4d4');
        for (const q of [-1, 1]) f.rect(x + q * 18 - 5, y - 32, 10, 5, '#1a1e28');
        if (open > 0.02) {
            f.round(x - 21, y - 14, 42, 35, 3, '#0c0d13'); f.rect(x - 19, y + 1, 38, 2, '#39404e');
            for (let i = 0; i < 3; i++) { f.poly([x - 16 + i * 11, y - 12, x - 6 + i * 11, y - 12, x - 8 + i * 11, y - 5, x - 14 + i * 11, y - 5], GOLD, 0.35 + open * 0.3); f.round(x - 16 + i * 11, y + 4, 9, 5, 1, '#7fd08c', 0.5); }
            f.at(x - 21, y + 21, -open * 2, 1); f.round(-2, -36, 45 * (1 - open * 0.55), 36, 4, INK); f.round(0, -34, 41 * (1 - open * 0.55), 32, 3, '#93a2b6'); f.reset();
            g.glow(x, y, 80, GOLD, 0.35 * open);
        } else {
            const a = it.progress * 5; f.circle(x, y + 3, 17, INK); f.circle(x, y + 3, 15, '#39424f'); f.circle(x, y + 3, 12, '#c0cad8'); f.circle(x, y + 3, 9, '#94a2b4');
            for (let i = 0; i < 8; i++) f.line(x + Math.cos(i * PI / 4 - a) * 9.5, y + 3 + Math.sin(i * PI / 4 - a) * 9.5, x + Math.cos(i * PI / 4 - a) * 12, y + 3 + Math.sin(i * PI / 4 - a) * 12, 1.6, INK);
            for (let i = 0; i < 3; i++) f.limb(x, y + 3, x + Math.cos(i * PI * 2 / 3 - a) * 8, y + 3 + Math.sin(i * PI * 2 / 3 - a) * 8, 3, '#e8303f'); f.circle(x, y + 3, 3, '#ffffff');
            f.poly([x - 3, y + 24, x + 3, y + 24, x, y + 19], RED); f.circle(x + 20, y - 13, 3.6, p > 0.5 ? RED : '#7a1f2a'); g.glow(x, y, 62, GOLD, 0.16 + p * 0.1); g.glow(x + 20, y - 13, 16, RED, p * 0.6);
        }
        break;
    }
    case 'terminal': {
        const c = it.done ? MINT : '#5cf2ff';
        f.softRect(x - 24, y - 29, 48, 48, 9, '#000000', 0.45); f.round(x - 28, y - 28, 56, 55, 7, INK); f.round(x - 26, y - 26, 52, 18, 5, '#1e2836'); f.round(x - 26, y - 14, 52, 39, 5, '#44546c'); f.round(x - 21, y - 9, 42, 30, 4, INK); f.round(x - 19, y - 7, 38, 26, 3, it.done ? '#114a30' : '#0d3048');
        if (it.done) { f.limb(x - 9, y + 6, x - 3, y, 4.4, c); f.limb(x - 3, y, x + 10, y + 13, 4.4, c); } else for (let i = 0; i < 4; i++) f.rect(x - 15, y + 13 - i * 6, 8 + ((i * 7 + Math.floor(t * 5)) % 22), 2.8, c);
        for (let i = 0; i < 6; i++) f.rect(x - 20 + i * 7, y - 23, 5, 5, i === 4 && !it.done ? RED : '#7a8ca8');
        g.glow(x, y + 5, 74, c, 0.34 + (it.done ? 0 : p * 0.1));
        break;
    }
    case 'artifact': {
        const k = it.room % 3;
        f.softRect(x - 23, y - 29, 46, 44, 9, '#000000', 0.45); f.round(x - 27, y - 28, 54, 52, 6, INK); f.round(x - 25, y - 26, 50, 16, 4, '#3a3f4e'); f.round(x - 25, y - 15, 50, 38, 5, '#8a7a5a'); f.round(x - 21, y - 11, 42, 30, 3, '#b3223c'); f.round(x - 18, y - 9, 36, 26, 3, '#d8304c');
        if (!it.done) {
            const z = y + 7 + (calm ? 0 : Math.sin(t * 2.2) * 2); f.ellipse(x, y - 3, 12, 4, '#000000', 0.4);
            if (k === 0) { f.poly([x - 15, z - 7, x + 15, z - 7, x + 17, z + 9, x + 8, z + 1, x, z + 12, x - 8, z + 1, x - 17, z + 9], INK); f.poly([x - 13, z - 5, x + 13, z - 5, x + 14.5, z + 5, x + 8, z - 1, x, z + 8.6, x - 8, z - 1, x - 14.5, z + 5], GOLD); for (const q of [-15, 0, 15]) f.circle(x + q, z + (q ? 8 : 11), 2.8, '#ff5f7f'); } else if (k === 1) { f.poly([x - 14, z + 3, x - 8, z + 11, x + 8, z + 11, x + 14, z + 3, x, z - 13], INK); f.poly([x - 11, z + 3, x - 7, z + 9, x + 7, z + 9, x + 11, z + 3, x, z - 10], '#4adcff'); f.poly([x - 11, z + 3, x - 7, z + 9, x, z + 3, x, z - 10], '#c4f6ff'); } else { f.circle(x, z, 13, INK); f.circle(x, z, 11, GOLD); f.circle(x, z, 7, '#d89a24'); f.poly([x - 6, z - 3, x, z + 7, x + 6, z - 3], '#fff2b0'); }
            f.round(x - 21, y - 13, 42, 36, 5, '#d8f4ff', 0.16); f.poly([x - 16, y + 19, x - 8, y + 19, x - 14, y - 9, x - 18, y - 9], '#ffffff', 0.4); f.frame(x - 21, y - 13, 42, 36, 5, 1.8, '#eafaff', 0.7);
            g.glow(x, z, 60, '#ffe08a', 0.32 + p * 0.16);
        } else { for (const q of [[-14, -8, 8, 5], [9, 14, -6, -4], [2, 15, 11, -2], [-16, 8, -5, 13]]) f.line(x + q[0], y + q[1], x + q[2], y + q[3], 1.6, '#ffffff', 0.55); f.ellipse(x, y, 11, 6, '#8a1a30'); }
        break;
    }
    case 'locker': {
        const me = w.p.hidden === it, j = me && !calm && Math.sin(t * 0.8) > 0.97 ? Math.sin(t * 50) : 0;
        f.softRect(x - 25 + j, y - 34, 50, 52, 9, '#000000', 0.5); f.round(x - 29 + j, y - 31, 58, 62, 6, INK); f.round(x - 27 + j, y - 29, 54, 48, 4, '#246a68'); f.round(x - 27 + j, y + 17, 54, 12, 4, '#4fa8a0');
        for (const q of [0, 1]) { const u = x + j - 25 + q * 25.5; f.round(u, y - 26, 24.5, 42, 3, '#358a86'); f.round(u + 2.5, y - 23.5, 19.5, 37, 2, '#2c7774'); for (let i = 0; i < 4; i++) f.round(u + 5, y + 8 - i * 5, 14.5, 2.6, 1, '#123c3e'); }
        f.circle(x + j - 4, y - 13, 2.6, '#e8fff8'); f.circle(x + j + 4, y - 13, 2.6, '#e8fff8');
        break;
    }
    case 'vent':
        f.round(x - 27, y - 27, 54, 54, 6, INK); f.round(x - 25, y - 25, 50, 50, 5, '#7a8898'); f.round(x - 20, y - 20, 40, 40, 3, '#0c0f16');
        for (let i = 0; i < 5; i++) { f.round(x - 19, y - 18 + i * 7.8, 38, 4.6, 2, '#55626f'); f.rect(x - 18, y - 15 + i * 7.8, 36, 1.3, '#a8b6c4'); }
        for (const u of [-22, 22]) for (const v of [-22, 22]) f.circle(x + u, y + v, 1.8, '#39424f');
        if (!calm) for (let i = 0; i < 2; i++) { const q = (t * 0.5 + i * 0.5) % 1; g.limb(x - 10 + i * 16, y - 12 + q * 30, x - 6 + i * 16, y - 4 + q * 30, 2, '#9fd8ff', 0.3 * Math.sin(q * PI)); }
        break;
    case 'switch': {
        // Mounted on the wall next to the floor tile it is used from.
        const sx = x - Math.cos(it.face) * 34, sy = y - Math.sin(it.face) * 34 + 2, on = w.lv.rooms[it.room].lit;
        f.round(sx - 11, sy - 13, 22, 26, 4, INK); f.round(sx - 9, sy - 11, 18, 22, 3, '#f0ece0'); f.round(sx - 4.5, sy - 7.5, 9, 15, 2.5, '#a8a498'); f.round(sx - 4, on ? sy : sy - 7, 8, 7, 2, on ? '#ffb82e' : '#6a7080');
        g.glow(sx, sy, on ? 34 : 24, on ? '#ffd45e' : '#7fa8ff', on ? 0.42 : 0.3 + p * 0.15);
        break;
    }
    case 'panel':
        f.softRect(x - 23, y - 32, 46, 48, 9, '#000000', 0.45); f.round(x - 27, y - 30, 54, 58, 5, INK); f.round(x - 25, y - 28, 50, 14, 4, '#28303e'); f.round(x - 25, y - 18, 50, 44, 4, '#66748c'); f.round(x - 20, y - 13, 40, 34, 3, '#2a3344');
        f.poly([x + 3, y + 19, x - 9, y + 2, x - 1, y + 2, x - 4, y - 11, x + 9, y + 7, x + 1, y + 7], it.done ? '#5a6678' : GOLD);
        for (const q of [-1, 1]) for (let i = 0; i < 3; i++) f.circle(x + q * 15, y - 7 + i * 10, 2.8, it.done ? '#5cff9d' : (i + Math.floor(t * 3) + q) % 3 ? '#8a2a38' : RED);
        g.glow(x, y + 3, 56, it.done ? '#5cff9d' : th.accent, 0.24 + p * 0.08);
        break;
    case 'statue':
        if (it.done) break;
        drawStatueArt(f, x, y + 2, 1.4, t); g.glow(x, y + 6, 84, GOLD, 0.36 + p * 0.16);
        break;
    case 'cell':
        f.softRect(x - 28, y - 34, 56, 52, 9, '#000000', 0.5); f.round(x - 31, y - 31, 62, 62, 5, INK); f.round(x - 29, y - 29, 58, 58, 4, '#2c3536'); f.rect(x - 25, y + 9, 50, 16, '#4a5a58');
        if (!it.done) { drawFriendArt(f, x, y - 2 + (calm ? 0 : Math.abs(Math.sin(t * 5)) * 2), -PI / 2 + Math.sin(t * 1.4) * 0.35, 0.92, 0, t, false, false); g.glow(x, y, 66, '#ffa24d', 0.24 + p * 0.12); }
        for (let i = 0; i < 6; i++) { const u = it.done ? x - 27 + i * 3 : x - 25 + i * 10; f.rect(u - 2.4, y - 30, 4.8, 60, INK); f.rect(u - 1.3, y - 30, 2.8, 60, '#a8b6bc'); f.rect(u - 1, y - 30, 1, 60, '#e8f2f4'); }
        f.round(x - 31, y - 32, 62, 7, 2, '#7a888c'); f.round(x - 31, y + 25, 62, 7, 2, '#a8b6bc');
        if (!it.done) { f.round(x - 8, y - 9, 16, 14, 3, INK); f.round(x - 6.4, y - 7.4, 12.8, 10.8, 2, GOLD); f.circle(x, y - 2, 2.2, INK); }
        break;
    }
}
/** Empty stand where the heavy statue used to be. */
export function drawStand(f: Painter, x: number, y: number) { f.softRect(x - 25, y - 31, 50, 46, 9, '#000000', 0.45); f.round(x - 29, y - 30, 58, 56, 6, INK); f.round(x - 27, y - 28, 54, 18, 4, '#4a3a5a'); f.round(x - 27, y - 16, 54, 40, 5, '#8a2f4a'); f.round(x - 22, y - 11, 44, 30, 4, '#b8405e'); f.frame(x - 22, y - 11, 44, 30, 4, 2, GOLD); }

export function drawLoot(f: Painter, g: Painter, x: number, y: number, kind: number, t: number, calm: boolean) {
    const h = calm ? 0 : Math.sin(t * 2.6 + x) * 1.6, q = (t * 0.6 + x * 0.013) % 1, u = Math.sin(Math.min(1, q * 4) * PI);
    f.soft(x + 2, y - 8, 18, 9, '#000000', 0.5, 0.3);
    y += h;
    if (kind === 0) { for (let i = 0; i < 3; i++) { f.round(x - 15 + i, y - 10 + i * 4, 28, 14, 3, INK); f.round(x - 13.4 + i, y - 8.4 + i * 4, 24.8, 10.8, 2, i === 2 ? '#86dc94' : '#4c9a5e'); } f.circle(x + 1, y + 5, 3.6, '#2f7a44'); f.rect(x - 11, y - 0.4, 3.4, 10.8, '#f4eed4', 0.9); } else if (kind === 1) { f.poly([x - 18, y - 10, x + 18, y - 10, x + 13, y + 11, x - 13, y + 11], INK); f.poly([x - 15.4, y - 8, x + 15.4, y - 8, x + 11, y + 4, x - 11, y + 4], '#e8a42a'); f.poly([x - 11, y + 4, x + 11, y + 4, x + 9, y + 9, x - 9, y + 9], '#ffe894'); f.line(x - 8, y - 4, x + 8, y - 4, 2, '#b87614'); } else { f.poly([x - 16, y + 4, x - 8, y + 14, x + 8, y + 14, x + 16, y + 4, x, y - 14], INK); f.poly([x - 13, y + 4, x - 7, y + 11.6, x + 7, y + 11.6, x + 13, y + 4, x, y - 10.6], '#36c4f4'); f.poly([x - 13, y + 4, x - 7, y + 11.6, x - 3, y + 4, x, y - 10.6], '#bcf2ff'); f.poly([x + 4, y + 4, x + 7, y + 11.6, x - 7, y + 11.6, x - 3, y + 4], '#7fe2ff'); }
    if (u > 0.02) { f.limb(x + 9, y + 8 - u * 6, x + 9, y + 8 + u * 6, 2.2, '#ffffff', u); f.limb(x + 9 - u * 6, y + 8, x + 9 + u * 6, y + 8, 2.2, '#ffffff', u); }
    g.glow(x, y, 38, kind === 0 ? '#6cff9a' : kind === 1 ? '#ffc84a' : '#5cd8ff', 0.34);
}

export function drawKey(f: Painter, x: number, y: number, s: number, a = 1) { f.at(x, y, -0.6, s, a); f.limb(0, 0, 17, 0, 7, INK); f.limb(12, 0, 12, -6, 6.4, INK); f.limb(17, 0, 17, -7, 6.4, INK); f.circle(-5, 0, 9.6, INK); f.limb(0, 0, 17, 0, 3.6, GOLD); f.limb(12, 0, 12, -5, 3, GOLD); f.limb(17, 0, 17, -6, 3, GOLD); f.circle(-5, 0, 7.6, GOLD); f.circle(-5, 0, 3.2, INK); f.reset(); }

export function drawDrill(f: Painter, g: Painter, top: Painter, lv: Level, k: Drill, t: number, calm: boolean) {
    // Stands on the floor side of the safe and bites into its door.
    let a = -PI / 2;
    for (const i of lv.items) if (Math.abs(i.x - k.x) + Math.abs(i.y - k.y) < 0.1) a = i.face;
    const done = k.t >= k.need, on = !k.jam && !done, j = on && !calm ? Math.sin(t * 90) * 1.3 : 0, x = k.x * S + Math.cos(a) * 22, y = k.y * S + Math.sin(a) * 22;
    f.at(x + 3, y - 6, a + PI, 1); f.softRect(-20, -12, 30, 24, 7, '#000000', 0.5);
    f.at(x + Math.cos(a) * j, y + Math.sin(a) * j, a + PI, 1);
    for (const q of [-1, 1]) { f.limb(-6, q * 8, -20, q * 18, 5, INK); f.limb(-6, q * 8, -20, q * 18, 2.6, '#8a96a8'); }
    f.round(-21, -12, 32, 24, 5, INK); f.round(-19, -10, 28, 20, 4, k.jam ? '#d8483a' : '#ffb02e'); f.rect(-15, -10, 5, 20, INK, 0.75); f.rect(-5, -10, 5, 20, INK, 0.75); f.round(9, -6, 9, 12, 2, INK); f.round(10, -4.4, 6, 8.8, 1.5, '#aab6c8');
    f.poly([16, -5, 30, 0, 16, 5], INK); for (let i = 0; i < 3; i++) { const q = on ? (t * 9 + i / 3) % 1 : i / 3; f.line(17 + q * 10, -4 + q * 3.4, 18.5 + q * 10, 4 - q * 3.4, 1.8, '#e8f0f8'); }
    f.reset();
    if (k.jam) { const b = calm || Math.sin(t * 11) > -0.2 ? 1 : 0.25; g.glow(x, y, 60, '#ff3f3a', 0.5 * b); top.round(x - 16, y + 22, 32, 30, 8, INK, 0.9); top.round(x - 3, y + 33, 6, 14, 2.5, RED, b); top.circle(x, y + 29, 3.2, RED, b); } else {
        const u = Math.min(1, k.t / k.need), X = k.x * S, Y = k.y * S + 47;
        top.round(X - 28, Y - 7, 56, 14, 6, INK, 0.88); top.round(X - 25, Y - 4, Math.max(6, 50 * u), 8, 3.5, done ? MINT : '#ffb02e');
        if (on) g.glow(k.x * S, k.y * S, 44, '#ffce6a', calm ? 0.4 : 0.35 + 0.3 * Math.abs(Math.sin(t * 31)));
    }
}

export function drawPlate(f: Painter, g: Painter, q: Plate, t: number) {
    const x = Math.floor(q.x) * S + 32, y = Math.floor(q.y) * S + 32, down = q.t > 0, z = down ? 0 : 3;
    f.round(x - 27, y - 27, 54, 54, 5, INK, 0.85); f.round(x - 25, y - 25, 50, 50, 4, '#8a6a1c');
    f.round(x - 24, y - 24 + z, 48, 48 - z * 0.5, 4, down ? '#a83a2e' : '#d8b04a'); f.round(x - 18, y - 18 + z, 36, 36, 3, down ? '#6a2420' : '#4a4438');
    for (let i = 0; i < 3; i++) f.line(x - 16 + i * 12, y - 16 + z, x - 8 + i * 12, y + 16 + z, 4, down ? RED : '#e8c050', 0.75);
    for (const u of [-21, 21]) for (const v of [-21, 21]) f.circle(x + u, y + v + z * 0.5, 1.8, INK);
    g.glow(x, y, 42, down ? RED : '#ffc84a', down ? 0.6 : 0.12 + 0.07 * Math.sin(t * 2 + x));
}

export function drawPickup(f: Painter, g: Painter, type: string, x: number, y: number, t: number, calm: boolean, heart: (f: Painter, x: number, y: number, r: number, c: string) => void) {
    const c = type === 'card' ? '#5cc8ff' : type === 'heart' ? '#ff5f7f' : MINT;
    f.soft(x, y - 14, 17, 7, '#000000', 0.45, 0.2); y += calm ? 3 : 3 + Math.sin(t * 3) * 4;
    g.glow(x, y, 54, c, 0.42 + (calm ? 0 : 0.12 * Math.sin(t * 4)));
    if (type === 'card') { f.at(x, y, 0.12, 1); f.round(-19, -13, 38, 26, 5, INK); f.round(-17, -11, 34, 22, 4, '#3aaef0'); f.round(-17, 2, 34, 9, 4, '#8fdcff'); f.rect(-17, -6, 34, 4.4, '#0f2a40'); f.round(-12, 0, 9, 7, 1.5, GOLD); f.reset(); } else if (type === 'heart') { heart(f, x, y, 17, INK); heart(f, x, y, 13.6, c); f.ellipse(x - 6, y + 5, 3.4, 2.6, '#ffd0dc'); } else { f.arc(x, y + 9, 7, 0, PI, 4, INK); f.round(x - 17, y - 14, 34, 27, 6, INK); f.round(x - 15, y - 12, 30, 23, 5, '#4f9a64'); f.rect(x - 15, y - 1, 30, 4, '#2c5c3a'); f.round(x - 5, y - 5, 10, 11, 2, GOLD); f.circle(x, y, 2, INK); }
}
export const openTile = (lv: Level, x: number, y: number) => x >= 0 && y >= 0 && x < lv.w && y < lv.h && lv.tile(x, y) !== T.WALL;
