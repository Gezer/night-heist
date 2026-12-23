import { Painter } from '../draw';
import { EnemyId } from '../data';
import { dark, lite } from './props';

// Characters seen from above. Local x points forward, y to their left; about 22 units from the middle to a shoulder.
const PI = Math.PI, INK = '#0a0b12', SKIN = '#f0c49a', BRASS = '#ffd45e';

export type Outfit = 'classic' | 'noir' | 'ninja' | 'gold' | 'santa' | 'ghost' | 'neon' | 'royal';
interface Look { top: string; line: string; hat: string; hat2: string; dot: string; mask: string; hand: string; eye: string }
const LOOKS: Record<Outfit, Look> = {
    classic: { top: '#f0eef6', line: '#23242f', hat: '#262837', hat2: '#383b50', dot: '#ff4a58', mask: '#15161f', hand: '#23242f', eye: '#ffffff' },
    noir: { top: '#8a909e', line: '#5e6472', hat: '#3a3f4c', hat2: '#525968', dot: '#c8323f', mask: '#1a1c24', hand: '#1a1c24', eye: '#ffffff' },
    ninja: { top: '#2b2f5a', line: '#1a1c3a', hat: '#23264c', hat2: '#343a70', dot: '#ff3f52', mask: '#23264c', hand: '#15172e', eye: '#fff2b0' },
    gold: { top: '#ffcb3d', line: '#c8861c', hat: '#e09a1e', hat2: '#ffd95e', dot: '#fff6c8', mask: '#5a3410', hand: '#a86a14', eye: '#ffffff' },
    santa: { top: '#d8283a', line: '#ffffff', hat: '#c81f32', hat2: '#e83a4a', dot: '#ffffff', mask: '#ffffff', hand: '#1c4a34', eye: '#ffffff' },
    ghost: { top: '#e8f0ff', line: '#c4d2f0', hat: '#e8f0ff', hat2: '#ffffff', dot: '#ffffff', mask: '#e8f0ff', hand: '#e8f0ff', eye: '#1c2240' },
    neon: { top: '#1a1236', line: '#27f0ff', hat: '#160e2c', hat2: '#2a1c50', dot: '#ff3fb0', mask: '#ff3fb0', hand: '#27f0ff', eye: '#ffffff' },
    royal: { top: '#7a35c8', line: '#ffffff', hat: '#ffc93c', hat2: '#8a2a5a', dot: '#ff4a6a', mask: '#2a1440', hand: '#fff6e0', eye: '#ffffff' },
};

/** How the thief holds himself. All optional: menus can leave everything out. */
export interface Pose { move?: number; sneak?: boolean; run?: boolean; dash?: boolean; work?: boolean; carry?: boolean; bag?: number; alpha?: number; hurt?: boolean }
const REST: Pose = {};
const blink = (t: number, k = 0) => ((t + k) % 3.7 < 0.13 ? 0.15 : 1);

export function drawThiefArt(f: Painter, x: number, y: number, ang: number, scale: number, outfit: string = 'classic', walk = 0, t = 0, pose: Pose = REST) {
    const L = LOOKS[outfit as Outfit] || LOOKS.classic, a = pose.alpha === undefined ? 1 : pose.alpha, mv = pose.move === undefined ? 1 : pose.move;
    const s = Math.sin(walk * 6.5) * mv, br = Math.sin(t * 2.6) * 0.35 * (1 - mv), run = pose.run ? 1 : 0, low = pose.sneak && mv ? 1 : 0;
    const k = scale * (low ? 0.95 : 1), bob = Math.abs(s) * 0.03;
    f.at(x + 3 * scale, y - 6 * scale, ang, k, a);
    f.soft(0, 0, 21, 25, '#000000', 0.5, 0.5);
    f.at(x, y, ang, k * (1 + bob), a);
    if (pose.dash) f.squash(1.22, 0.84); else if (run) f.squash(1.05, 0.98);
    if (outfit === 'ghost') { sheet(f, L, s, t); f.reset(); return; }
    // Feet
    const st = 9 + run * 4;
    f.limb(-3, 8, s * st, 8, 9, INK); f.limb(-3, -8, -s * st, -8, 9, INK);
    // Things on the back
    if (outfit === 'royal') { const w = Math.sin(t * 5 + walk * 4) * 2; f.poly([2, 18, 2, -18, -22, -21 - w, -26, w, -22, 21 - w], INK); f.poly([2, 16, 2, -16, -20, -19 - w, -24, w, -20, 19 - w], '#a81f4a'); f.limb(-20, -18 - w, -23, w, 4, '#ffffff'); f.limb(-23, w, -20, 18 - w, 4, '#ffffff'); }
    if (outfit === 'ninja') { const w = Math.sin(t * 7 + walk * 5) * 4; f.limb(-9, 2, -20, 4 + w, 4, L.dot); f.limb(-9, -1, -18, -4 + w, 4, L.dot); f.limb(-15, -15, 4, 17, 4.5, INK); f.limb(-14, -14, 3, 16, 2.5, '#c8ccd8'); f.limb(3, 16, 8, 22, 5, '#5a2a3a'); }
    if (outfit === 'noir') f.poly([5, 18, 5, -18, -17, -17 + s, -20, 0, -17, 17 + s], INK), f.poly([4, 16, 4, -16, -15, -15 + s, -18, 0, -15, 15 + s], '#6c7280');
    if (pose.bag) { const q = pose.bag, u = -14 - Math.abs(s); f.circle(u, 4, 12.5 * q + 1.8, INK); f.circle(u, 4, 12.5 * q, outfit === 'santa' ? '#a87a4a' : '#8a6a42'); f.circle(u - 1, 6, 8.5 * q, '#b08e60'); f.limb(u + 7, 9, -2, 14, 3.5, '#4a3820'); f.circle(u - 1, 5, 3.4 * q, BRASS); }
    // Arms
    if (pose.carry) for (const q of [-1, 1]) { f.limb(0, q * 14, 9, q * 17, 8.5, INK); f.limb(0, q * 14, 9, q * 17, 6, L.top); f.circle(10, q * 17, 5, L.hand); }
    else if (pose.work) for (const q of [-1, 1]) { const j = Math.sin(t * 17 + q) * 1.6; f.limb(2, q * 14, 18 + j, q * 6, 8.5, INK); f.limb(2, q * 14, 17 + j, q * 6, 6, L.top); f.circle(19 + j, q * 5.5, 5, INK); f.circle(19 + j, q * 5.5, 3.8, lite(L.hand, 0.12)); }
    else for (const q of [-1, 1]) { const u = low ? 11 + q * s * 2 : 5 - q * s * (6 + run * 5), v = low ? q * 11 : q * 17; f.limb(0, q * 13, u, v, 8.5, INK); f.limb(0, q * 13, u, v, 6, L.top); f.circle(u + 2, v, 5.4, INK); f.circle(u + 2, v, 4, lite(L.hand, 0.12)); }
    // Body
    f.ellipse(-1, 0, 13.4 + br, 20 + br, INK); f.ellipse(-1, 0, 11.4 + br, 18 + br, L.top);
    if (outfit === 'classic' || outfit === 'gold') { f.ellipse(-1, 0, 3.6, 17.6, L.line); f.ellipse(-8, 0, 2.2, 12.6, L.line); f.ellipse(6, 0, 2.4, 13.4, L.line); } else if (outfit === 'santa') { f.rect(-3, -17, 5, 34, L.line); f.circle(8, 0, 3, BRASS); } else if (outfit === 'noir') f.limb(8, 9, 4, -12, 7, L.dot); else if (outfit === 'ninja') { f.limb(6, 13, -7, -12, 3, L.dot); } else if (outfit === 'neon') { f.ellipse(-1, 0, 3, 17.4, L.line); f.ellipse(-1, 0, 1.2, 17, '#ffffff'); f.limb(-9, 8, -9, -8, 2.4, L.dot); } else if (outfit === 'royal') { f.ellipse(1, 0, 10, 18, '#ffffff'); f.ellipse(-1, 0, 9, 14, L.top); for (const q of [-13, -7, 7, 13]) f.circle(8 - Math.abs(q) * 0.25, q, 1.3, INK); }
    // Head
    const hx = 3 + low * 3 + run * 2, by = blink(t);
    f.circle(hx, 0, 13, INK);
    f.ellipse(hx + 5, 0, 6.6, 9.4, SKIN);
    if (outfit === 'santa') { f.ellipse(hx + 9, 0, 5.4, 8.6, '#ffffff'); f.circle(hx + 11, 0, 2.4, '#ff9a8a'); } else f.ellipse(hx + 6.5, 0, 4.4, 9.8, L.mask);
    for (const q of [-1, 1]) { f.ellipse(hx + 8, q * 4, 2.6 * by, 2.7, L.eye); f.circle(hx + 9, q * 3.8, 1.2 * by, INK); }
    if (outfit === 'noir') { f.ellipse(hx - 2, 0, 15, 15.5, INK); f.ellipse(hx - 2, 0, 13.6, 14, L.hat); f.ellipse(hx - 2.5, 0, 9.6, 8.6, L.dot); f.ellipse(hx - 2.5, 0, 8.6, 7.4, L.hat2); f.limb(hx - 7, 0, hx + 3, 0, 2.4, dark(L.hat, 0.3)); } else if (outfit === 'royal') { f.circle(hx - 2, 0, 10.5, '#5a2a1c'); for (let i = 0; i < 7; i++) { const q = i * PI * 2 / 7; f.poly([hx - 2 + Math.cos(q - 0.35) * 8, Math.sin(q - 0.35) * 8, hx - 2 + Math.cos(q) * 14, Math.sin(q) * 14, hx - 2 + Math.cos(q + 0.35) * 8, Math.sin(q + 0.35) * 8], L.hat); f.circle(hx - 2 + Math.cos(q) * 13.4, Math.sin(q) * 13.4, 1.8, L.dot); } f.ring(hx - 2, 0, 8.6, 3.2, L.hat); f.circle(hx - 2, 0, 7, L.hat2); } else {
        f.circle(hx - 3, 0, 11, L.hat); f.circle(hx - 4, 1, 8, L.hat2);
        if (outfit === 'ninja') f.arc(hx - 3, 0, 10, -1.2, 1.2, 4, L.dot);
        else if (outfit === 'neon') { f.arc(hx - 3, 0, 9.5, -1.4, 1.4, 2.4, L.line); f.limb(hx - 11, 0, hx + 3, 0, 2.4, L.dot); } else if (outfit === 'santa') { f.arc(hx - 3, 0, 10.4, -1.7, 1.7, 4.6, '#ffffff'); f.limb(hx - 6, 1, hx - 15, 5 + s * 3, 8, L.hat); f.circle(hx - 17, 6 + s * 4, 4.6, L.dot); } else { f.arc(hx - 3, 0, 9.6, -1.5, 1.5, 3, outfit === 'gold' ? '#fff0a8' : '#50546e'); f.circle(hx - 6 - Math.abs(s), s * 1.4, 4.4, dark(L.dot, 0.35)); f.circle(hx - 6 - Math.abs(s), s * 1.4 + 0.6, 3.6, L.dot); }
    }
    if (outfit === 'gold') { const q = (t * 0.7) % 1, u = Math.sin(q * PI); f.limb(-4, 9 - u * 5, -4, 9 + u * 5, 1.8, '#ffffff', u); f.limb(-4 - u * 5, 9, -4 + u * 5, 9, 1.8, '#ffffff', u); }
    f.reset();
}
function sheet(f: Painter, L: Look, s: number, t: number) {
    for (const g of [INK, L.top]) { const p: number[] = [], e = g === INK ? 2 : 0; for (let i = 0; i < 18; i++) { const q = i / 18 * PI * 2, back = Math.cos(q) < 0 ? 1 : 0.62, r = 20 + e + Math.sin(i * PI / 1.5 + t * 4) * 1.8 * back; p.push(Math.cos(q) * r * (0.75 + back * 0.4) - 3, Math.sin(q) * r); } f.poly(p, g); }
    f.soft(-10, 4, 12, 14, L.line, 0.8); f.limb(-20, 9, -4, 7 + s, 2, L.line); f.limb(-21, -7, -5, -6 + s, 2, L.line);
    f.circle(4, 0, 12.5, L.hat2); const b = blink(t);
    for (const q of [-1, 1]) { f.ellipse(10, q * 4.6, 3.4 * b, 2.7, L.eye); f.circle(11, q * 4.4, 0.9, '#ffffff'); } f.ellipse(14.2, 0, 1.4, 2, '#ff8aa8', 0.8);
}
/** The big golden bust. s is the size, 1 on its stand. */
export function drawStatueArt(f: Painter, x: number, y: number, s: number, t: number, alpha = 1) {
    f.at(x, y, 0, s, alpha);
    f.round(-15, -24, 30, 12, 3, INK); f.round(-13, -22, 26, 8, 2, '#8a5a1c'); f.poly([-18, -13, 18, -13, 14, 3, -14, 3], INK); f.poly([-16, -12, 16, -12, 12, 3, -12, 3], '#e0a02c'); f.poly([-16, -12, 0, -12, -2, 3, -12, 3], '#ffcf52');
    f.circle(0, 9, 12.5, INK); f.circle(0, 9, 10.8, '#ffcb45'); f.ellipse(-3.5, 12, 4.6, 5.4, '#fff0b0', 0.85); f.poly([-10, 15, -7, 26, -2.5, 19, 0, 28, 2.5, 19, 7, 26, 10, 15], '#ffdf6e'); f.circle(0, 27, 2.3, '#ff5f7f');
    f.rect(-5.5, 7, 3.4, 2, '#7a4a10'); f.rect(2.4, 7, 3.4, 2, '#7a4a10'); f.rect(-3, 2, 6, 1.6, '#7a4a10');
    const q = (t * 0.55) % 1, u = Math.sin(Math.min(1, q * 2.4) * PI); f.limb(9, 17 - u * 6, 9, 17 + u * 6, 2, '#ffffff', u); f.limb(9 - u * 6, 17, 9 + u * 6, 17, 2, '#ffffff', u);
    f.reset();
}

export function drawFriendArt(f: Painter, x: number, y: number, ang: number, scale: number, walk: number, t: number, moving: boolean, down: boolean, alpha = 1) {
    const s = moving ? Math.sin(walk * 6.5) : 0, c = '#ff8a3c';
    f.at(x + 3, y - 6, ang, scale, alpha); f.soft(0, 0, 20, 23, '#000000', 0.45, 0.5);
    f.at(x, y, ang, scale, alpha);
    if (down) { for (const q of [-1, 1]) { f.limb(0, q * 7, 18, q * 10, 9, INK); f.limb(0, q * 7, 16, q * 10, 6.5, dark(c, 0.25)); f.circle(19, q * 10, 4.6, '#e8e4da'); } } else { f.limb(-3, 8, s * 11, 8, 9, INK); f.limb(-3, -8, -s * 11, -8, 9, INK); }
    for (const q of [-1, 1]) { const u = down ? 11 : 5 - q * s * 8, v = down ? q * 5 : q * 17; f.limb(0, q * 13, u, v, 8.5, INK); f.limb(0, q * 13, u, v, 6, c); f.circle(u + 2, v, 4.4, SKIN); }
    f.ellipse(-1, 0, 13, 19.5, INK); f.ellipse(-1, 0, 11, 17.5, c); f.rect(-9, -9, 5, 18, '#ffffff', 0.9); for (let i = 0; i < 4; i++) f.rect(-8, -7 + i * 4, 3, 1.8, INK);
    f.circle(3, 0, 12.4, INK); f.circle(4, 0, 10.8, SKIN); for (let i = 0; i < 8; i++) f.circle(-1 + Math.cos(1.2 + i * 0.55) * 8, Math.sin(1.2 + i * 0.55) * 8.6, 4.2, i % 2 ? '#7a4424' : '#935430'); f.circle(-2, 0, 7.4, '#85492a');
    const b = blink(t, 1.3); for (const q of [-1, 1]) { f.ellipse(10.5, q * 4, 2.2 * b, 2.6, '#ffffff'); f.circle(11.3, q * 3.7, 1.2 * b, INK); }
    f.reset();
}

// ---------------------------------------------------------------- the law
/** coat, trousers or second colour, hat, body width */
export const COAT: Record<EnemyId, [string, string, string, number]> = {
    guard: ['#9a9a6c', '#5c5e42', '#6a6c48', 1.1], cop: ['#3a6ae0', '#1f3a86', '#1c2f6e', 1], dog: ['#a8683a', '#3a2820', '#2f5ad0', 1], detective: ['#d0a468', '#8a6436', '#9a6c3e', 1], drone: ['#6a788e', '#39404e', '#6cd8ff', 1],
    swat: ['#3f4a5e', '#1b202a', '#232936', 1.12], fbi: ['#2a2f3e', '#12141c', '#3a261c', 1], riot: ['#24406e', '#101a30', '#d8e4f0', 1.14], sniper: ['#4c6a48', '#26382a', '#38523a', 1], robot: ['#c4ccd8', '#5a6678', '#ff5a4a', 1.08], captain: ['#1f3a80', '#ffd45e', '#ffffff', 1.06],
    sarge: ['#2f62c8', '#7a2a2a', '#c8342f', 1.4], handler: ['#7a4e38', '#d8ccb8', '#b8b0a8', 1.14], fox: ['#e8782c', '#7a3a1a', '#c85a1c', 1.08], commander: ['#5c6e4c', '#2a3524', '#aab6c4', 1.22], overseer: ['#8a96aa', '#3a4454', '#ff3f4a', 1.7], director: ['#15161f', '#f2f4fa', '#dfe4ee', 1.08], kane: ['#3c2f4c', '#17121f', '#17121f', 1.16],
};
export interface Act { walk?: number; alpha?: number; state?: string; aim?: number; wind?: number; act?: string }
const IDLE: Act = {};

/** Any enemy, for the heist and for the guide in the menus. walk is the distance walked, aim 0..1 a weapon charging. */
export function drawEnemyArt(f: Painter, id: EnemyId, x: number, y: number, ang: number, scale: number, t: number, o: Act = IDLE) {
    const C = COAT[id], a = o.alpha === undefined ? 1 : o.alpha, s = o.walk ? Math.sin(o.walk * 6) : 0, mad = o.state === 'chase', aim = o.aim || 0, wind = o.wind || 0, k = scale * C[3] * (1 + Math.abs(s) * 0.025 + (o.walk ? 0 : Math.sin(t * 2.2 + C[3] * 9) * 0.008));
    if (o.state === 'ko') { lying(f, id, x, y, ang, scale * C[3], a, t); return; }
    if (id === 'drone') { drone(f, x, y, ang, scale, t, a, mad); return; }
    const jig = o.state === 'stunned' ? Math.sin(t * 26) * 0.09 : 0;
    f.at(x + 3 * scale, y - 6 * scale, ang, k, a);
    if (id === 'dog') { f.soft(0, 0, 27, 15, '#000000', 0.5, 0.4); f.at(x, y, ang + jig, k, a); dog(f, s, t, mad); f.reset(); return; }
    if (id === 'overseer') { f.soft(0, 0, 25, 25, '#000000', 0.55, 0.6); f.at(x, y, ang + jig, k, a); overseer(f, x, y, ang, k, a, s, t, mad, o.act || ''); f.reset(); return; }
    f.soft(0, 0, 21, 25, '#000000', 0.5, 0.5);
    f.at(x, y, ang + jig, k, a);
    if (id === 'robot') { robot(f, s, t, mad); f.reset(); return; }
    if (id === 'sniper') { sniper(f, C, t, aim); f.reset(); return; }
    const coat = C[0], deep = dark(coat, 0.35);
    // Feet
    f.limb(-3, 8, s * 11, 8, 9.5, INK); f.limb(-3, -8, -s * 11, -8, 9.5, INK);
    // Coat tails
    if (id === 'detective' || id === 'kane' || id === 'fox' || id === 'handler') { const w = s * 2; f.poly([5, 19, 5, -19, -18, -18 + w, -22, 0, -18, 18 + w], INK); f.poly([4, 17, 4, -17, -16, -16 + w, -20, 0, -16, 16 + w], deep); f.line(-19, 0, -4, 0, 1.6, INK, 0.6); }
    if (id === 'swat' || id === 'commander') { f.round(-19, -11, 13, 22, 4, INK); f.round(-17, -9, 11, 18, 3, C[1]); f.rect(-16, -7, 3, 14, id === 'swat' ? '#e8ecf4' : BRASS); }
    // Arms and what they hold
    const arm = (q: number, u: number, v: number, sleeve: string, hand: string) => { f.limb(0, q * 14, u, v, 9, INK); f.limb(0, q * 14, u, v, 6.4, sleeve); f.circle(u + 2, v, 5.2, INK); f.circle(u + 2, v, 4, hand); };
    const torch = (v: number) => { f.round(13, v - 3.5, 16, 7, 2, INK); f.rect(14, v - 2, 11, 4, '#4a5060'); f.round(24, v - 4.4, 6, 8.8, 2, INK); f.round(25, v - 3.2, 4, 6.4, 1.5, '#fff6c8'); };
    const gun = (l: number, c: string) => { f.round(9, -13, l + 2, 8, 2, INK); f.rect(10, -11, l, 4, '#4c5666'); f.rect(7 + l, -11, 5, 4, aim > 0 ? '#ffffff' : c); };
    switch (id) {
    case 'swat': arm(1, 14, 2, coat, '#1b202a'); arm(-1, 11, -10, coat, '#1b202a'); gun(24, '#6cd8ff'); break;
    case 'kane': arm(1, 8 - s * 5, 16, coat, '#1a1420'); arm(-1, 13, -11, coat, '#1a1420'); gun(16, '#ff5a6a'); break;
    case 'riot': arm(1, 13, 11, coat, '#101a30'); arm(-1, 9 + s * 3, -17, coat, '#101a30'); f.limb(12, -17, 27, -20, 5.5, INK); f.limb(12, -17, 26, -20, 3, '#39445a'); break;
    case 'sarge': arm(1, 9 + wind * 6 - s * 5, 17, SKIN, SKIN); arm(-1, 9 + wind * 6 + s * 5, -17, SKIN, SKIN); break;
    case 'fox': case 'detective': arm(1, 7 - s * 5, 16, coat, SKIN); arm(-1, 14, -13, coat, SKIN); f.limb(17, -14, 21, -16, 4, '#5a3424'); f.circle(27, -19, 8.4, INK); f.circle(27, -19, 6.6, BRASS); f.circle(27, -19, 5, '#cdf2ff'); break;
    case 'handler': arm(1, 6 - s * 5, 17, coat, SKIN); if (wind > 0 || o.act === 'whistle') { arm(-1, 13, -5, coat, SKIN); f.limb(15, -4, 20, -3, 4.4, BRASS); } else { arm(-1, 8 + s * 5, -17, coat, SKIN); f.ring(12, -19, 5, 2.6, '#c83a3a'); } break;
    case 'commander': arm(1, 8 - s * 5, 17, coat, '#2a3524'); if (wind > 0 || o.act === 'throw') { arm(-1, -8, -22, coat, '#2a3524'); f.circle(-8, -25, 5.6, INK); f.circle(-8, -25, 4.2, '#fff6c8'); } else arm(-1, 8 + s * 5, -17, coat, '#2a3524'); break;
    case 'director': arm(1, 13, 9, coat, SKIN); arm(-1, 13, -9, coat, SKIN); f.round(13, -10, 13, 20, 2, INK); f.round(15, -8, 9, 16, 1.5, mad ? '#ff5a6a' : '#6cf0ff'); break;
    case 'captain': arm(1, 8 - s * 5, 17, coat, '#ffffff'); arm(-1, 11, -15, coat, '#ffffff'); f.round(12, -19, 9, 7, 2, INK); f.limb(19, -13, 22, -7, 2.4, INK); f.circle(16, -15.5, 1.8, mad ? '#ff4a5a' : '#5cff9d'); break;
    default: arm(1, 7 - s * 6, 16, coat, SKIN); arm(-1, 11, -15, coat, SKIN); torch(-15);
    }
    // Body
    const wide = id === 'sarge' ? 1.12 : 1, belly = id === 'guard' ? 2.6 : id === 'sarge' ? 1 : 0;
    f.ellipse(belly * 0.7 - 1, 0, 13.4 + belly, 20.4 * wide, INK); f.ellipse(belly * 0.7 - 1, 0, 11.4 + belly, 18.4 * wide, coat); f.ellipse(-4, 0, 7, 15.5 * wide, deep, 0.45);
    switch (id) {
    case 'guard': f.limb(12, 4, 12, -4, 2.4, dark(coat, 0.5)); f.circle(9, 9, 2.6, BRASS); break;
    case 'cop': f.poly([12, 3.4, 12, -3.4, 3, 0], '#101c40'); f.circle(8, 9, 3, BRASS); f.rect(-3, -17.6, 6, 5, BRASS, 0.9); f.rect(-3, 12.6, 6, 5, BRASS, 0.9); break;
    case 'swat': f.round(-8, -14, 17, 28, 4, C[1]); f.rect(1, -11, 5, 9, '#4c5870'); f.rect(1, 2, 5, 9, '#4c5870'); break;
    case 'fbi': f.poly([13, 6, 13, -6, 1, 0], '#ffffff'); f.poly([13, 2.4, 13, -2.4, 3, 0], '#e8303f'); break;
    case 'riot': for (const q of [-1, 1]) { f.ellipse(-1, q * 16, 8, 6, INK); f.ellipse(-1, q * 16, 6.4, 4.6, '#3a5a94'); } break;
    case 'captain': for (const q of [-1, 1]) { f.ellipse(-1, q * 16, 6.6, 4.6, BRASS); f.limb(-5, q * 16, 3, q * 16, 1.4, '#a87a1c'); } f.limb(9, 9, 1, -13, 3, BRASS); break;
    case 'sarge': for (const q of [-1, 1]) f.poly([-6, q * 21, 0, q * 14, 6, q * 21, 0, q * 18], BRASS); f.limb(11, 8, 11, -8, 3, '#1f2f5a'); break;
    case 'handler': for (let i = 0; i < 11; i++) { const q = -1.6 + i * 0.32; f.circle(2 + Math.cos(q) * 7, Math.sin(q) * 16, 5, i % 2 ? '#f0e6d4' : C[1]); } break;
    case 'fox': f.limb(9, 9, 4, -12, 7, '#2f7a6a'); f.limb(4, -12, -10, -14 - s * 2, 6, '#2f7a6a'); break;
    case 'commander': f.limb(8, 13, -6, -13, 6, '#2a2018'); for (let i = 0; i < 4; i++) f.circle(6 - i * 3.2, 9.5 - i * 6.2, 2.5, '#c8d0d8'); break;
    case 'director': f.poly([13, 6, 13, -6, 1, 0], '#ffffff'); f.poly([13, 1.8, 13, -1.8, 4, 0], '#22242e'); break;
    case 'kane': for (const q of [-1, 1]) f.limb(8, q * 5, -4, q * 13, 6, dark(coat, 0.5)); f.limb(10, 6, 9, -6, 5.5, '#d8283a'); break;
    }
    head(f, id, C, mad, t);
    // The shield covers everything in front
    if (id === 'riot') { f.arc(-6, 0, 31, -0.86, 0.86, 9, INK); f.arc(-6, 0, 31, -0.83, 0.83, 6, '#a8dcf4', 0.85); f.arc(-6, 0, 33, -0.8, 0.8, 1.6, '#ffffff', 0.9); f.arc(-6, 0, 30, -0.3, 0.3, 4, '#1c3a70'); }
    f.reset();
    if (id === 'director') for (let i = 0; i < 3; i++) { const q = t * 1.1 + i * PI * 2 / 3, u = x + Math.cos(q) * 34 * scale, v = y + Math.sin(q) * 34 * scale; f.at(u, v, ang, scale, a); f.circle(0, 0, 6.6, INK); f.circle(0, 0, 5, '#8a94a8'); f.circle(1.4, 0, 2.8, mad ? '#ff3f52' : '#6cf0ff'); f.reset(); }
}
function eyes(f: Painter, x: number, t: number, mad: boolean) { const b = blink(t, x); for (const q of [-1, 1]) { f.ellipse(x, q * 4, 2.1 * b, 2.5, '#ffffff'); f.circle(x + 0.8, q * 3.8, 1.2 * b, INK); if (mad) f.limb(x - 1, q * 7, x + 2.4, q * 2.4, 1.8, INK); } }
function head(f: Painter, id: EnemyId, C: [string, string, string, number], mad: boolean, t: number) {
    const H = C[2];
    const cap = (peak: string, badge: string) => { f.poly([8, -10.5, 16, -8.5, 19, 0, 16, 8.5, 8, 10.5], INK); f.poly([9, -8.5, 14.5, -7, 17, 0, 14.5, 7, 9, 8.5], peak); f.circle(0, 0, 13.2, INK); f.circle(0, 0, 11.6, H); f.circle(-1, 1, 8.4, lite(H, 0.16)); f.circle(9, 0, 3.2, badge); };
    const brim = (r: number, band: string) => { f.ellipse(1, 0, r + 1.6, r + 2, INK); f.ellipse(1, 0, r, r + 0.4, H); f.ellipse(-0.5, 0, 10.6, 9.6, band); f.ellipse(-0.5, 0, 9, 8, lite(H, 0.14)); f.limb(-5, 0, 5, 0, 2.6, dark(H, 0.3)); };
    switch (id) {
    case 'swat': f.circle(1, 0, 14.4, INK); f.circle(1, 0, 12.6, H); f.circle(-2, 1, 8.6, lite(H, 0.12)); f.ellipse(9.5, 0, 5, 10, INK); f.ellipse(9.8, 0, 3.6, 8.4, mad ? '#ff5a6a' : '#5cd8ff'); f.ellipse(10.6, 3, 1.4, 2.6, '#ffffff', 0.8); return;
    case 'riot': f.circle(1, 0, 14.6, INK); f.circle(1, 0, 12.8, '#2c4c84'); f.circle(-2, 1, 8.8, '#3f66a8'); f.ellipse(8.5, 0, 6.6, 11, H, 0.9); f.ellipse(10.5, 3.4, 1.6, 3, '#ffffff'); f.rect(-11, -1.6, 14, 3.2, '#ffffff', 0.8); return;
    case 'fbi': f.circle(2, 0, 12.8, INK); f.circle(3, 0, 11, SKIN); f.circle(-1.5, 0, 10.8, H); f.circle(-3, 1.5, 7.4, lite(H, 0.12)); f.round(8, -9.4, 5.4, 18.8, 2.4, INK); f.round(9, -8.2, 3.4, 16.4, 1.6, '#ff7a3c'); f.arc(2, 0, 12, -2.2, -1.4, 2.4, '#ffffff'); return;
    case 'director': f.circle(2, 0, 12.8, INK); f.circle(3, 0, 11, '#e8c0a0'); f.circle(-1.5, 0, 10.8, H); f.limb(-9, 3, 5, 6, 2, '#aab2c2'); f.limb(-10, -2, 4, 1, 2, '#aab2c2'); f.limb(9.6, 6.4, 9.6, 2, 5, INK); f.limb(9.6, -2, 9.6, -6.4, 5, INK); f.limb(9.6, 5, 9.6, -5, 1.8, INK); return;
    case 'detective': f.circle(4, 0, 11.6, INK); f.ellipse(9, 0, 5, 8.4, SKIN); brim(14.4, '#4a2e1c'); return;
    case 'kane': f.circle(4, 0, 11.6, INK); f.ellipse(12, 0, 5, 8, '#e0b890'); brim(16.6, '#e8303f'); f.ring(1, 0, 16, 1.4, '#5a4870'); if (mad) { f.circle(16.5, 4, 1.8, '#ff4a5a'); f.circle(16.5, -4, 1.8, '#ff4a5a'); } return;
    case 'handler': for (const q of [-1, 1]) { f.poly([-6, q * 7, -2, q * 17.5, 5, q * 9], INK); f.poly([-4, q * 8, -1.6, q * 14.6, 3, q * 9], '#e8a8a0'); } f.circle(1, 0, 13.2, INK); f.circle(4, 0, 10.4, SKIN); f.circle(-1, 0, 11.4, H); f.circle(-2.6, 0, 7.6, lite(H, 0.3)); for (let i = 0; i < 3; i++) f.circle(-13 - i * 5, 3 + i, 4.6 - i * 0.7, i % 2 ? H : lite(H, 0.2)); eyes(f, 10.4, t, mad); return;
    case 'fox': f.circle(2, 0, 12.6, INK); f.ellipse(8, 0, 6, 9, SKIN); for (const q of [-1, 1]) { f.limb(4, q * 9, -5, q * 13, 9, '#ff9a3c'); } f.ellipse(-1, 0, 12.4, 11.4, INK); f.ellipse(-1, 0, 11, 10, '#8a6a3a'); f.poly([8, -7, 17, -5.5, 17, 5.5, 8, 7], INK); f.poly([8, -5.6, 15.6, -4.4, 15.6, 4.4, 8, 5.6], '#a8854c'); f.limb(-10, 0, 8, 0, 2, '#5a4224'); f.limb(-1, 9, -1, -9, 2, '#5a4224'); f.circle(-1, 0, 3, '#d8b878'); return;
    case 'commander': f.circle(1, 0, 14.4, INK); f.circle(1, 0, 12.8, H); f.circle(-2, 2, 8, lite(H, 0.45)); f.poly([-10, -2.6, 9, -2.6, 9, 2.6, -10, 2.6], '#e8303f'); f.poly([0, 4.6, 1.6, 1.4, 5, 1, 2.4, -1.2, 3.2, -4.6, 0, -2.6, -3.2, -4.6, -2.4, -1.2, -5, 1, -1.6, 1.4], '#ffffff'); f.ellipse(11, 0, 3.6, 8.6, INK); f.circle(11.8, 3.6, 1.5, '#ffd45e'); f.circle(11.8, -3.6, 1.5, '#ffd45e'); return;
    case 'sarge': f.circle(2, 0, 12.6, INK); f.circle(3, 0, 11, '#e8a880'); f.circle(-1, 0, 10.6, '#5a2a1c'); f.ellipse(-2.4, 2.6, 11.6, 10.4, INK); f.ellipse(-2.4, 2.6, 10, 8.8, H); f.ellipse(-4, 4, 6, 5.4, lite(H, 0.2)); f.circle(5, 5, 2.6, BRASS); f.limb(13, 5.4, 14, 0, 4.4, '#5a2a1c'); f.limb(13, -5.4, 14, 0, 4.4, '#5a2a1c'); eyes(f, 9.4, t, true); return;
    case 'captain': f.circle(4, 0, 11.6, INK); f.ellipse(9, 0, 5, 8.4, SKIN); f.poly([8, -11, 17, -9, 20, 0, 17, 9, 8, 11], INK); f.poly([9, -9, 15.5, -7.4, 18, 0, 15.5, 7.4, 9, 9], '#1a2448'); f.circle(-0.5, 0, 14.4, INK); f.circle(-0.5, 0, 12.8, H); f.ring(-0.5, 0, 11.6, 2.8, BRASS); f.circle(-1.5, 1, 7.6, '#e0e6f4'); f.poly([12, 0, 8.6, 1.6, 7.6, 5, 5.6, 2, 2, 2, 4.4, 0, 2, -2, 5.6, -2, 7.6, -5, 8.6, -1.6], BRASS); return;
    default: f.circle(3, 0, 12, INK); f.ellipse(8, 0, 6, 9.4, SKIN); if (id === 'guard') { f.ellipse(12.4, 0, 2, 4.6, '#7a5a3a'); cap('#3c3e2a', BRASS); } else cap('#0c1430', BRASS);
    }
}
function dog(f: Painter, s: number, t: number, mad: boolean) {
    const c = '#b8743e', d = '#6a3e22', w = Math.sin(t * (mad ? 6 : 10)) * 6;
    f.limb(-17, 0, -26, w * 0.5, 7.5, INK); f.limb(-26, w * 0.5, -33, w, 6, INK); f.limb(-17, 0, -26, w * 0.5, 5, d); f.limb(-26, w * 0.5, -33, w, 3.6, c);
    for (const q of [[11, 8, s], [11, -8, -s], [-11, 8, -s], [-11, -8, s]]) { f.limb(q[0], q[1] * 0.8, q[0] + 5 + q[2] * 8, q[1], 8, INK); f.limb(q[0], q[1] * 0.8, q[0] + 5 + q[2] * 8, q[1], 5, d); }
    f.ellipse(-2, 0, 21.5, 11.8, INK); f.ellipse(-2, 0, 19.6, 10, c); f.ellipse(-6, 0, 13, 6.6, '#4a2c1c');
    f.round(-6, -10.4, 13, 20.8, 3, '#2f5ad0'); f.rect(-2.5, -9, 5, 18, '#e8ecf8', 0.95); f.circle(9, 0, 9, '#c83a3a');
    f.circle(17, 0, 11.4, INK); f.limb(20, 0, 30, 0, 12, INK); f.circle(17, 0, 9.6, c); f.limb(20, 0, 29.6, 0, 8.6, dark(c, 0.3)); f.ellipse(34, 0, 3, 3.6, INK);
    for (const q of [-1, 1]) { f.poly([12, q * 5, 9, q * 15.5, 19, q * 8.4], INK); f.poly([13, q * 6, 11, q * 12.8, 17.6, q * 8], d); f.circle(21, q * 4.6, 2.3, '#ffffff'); f.circle(21.8, q * 4.4, 1.3, mad ? '#ff2f3f' : INK); }
    if (mad) for (const q of [-1, 1]) f.poly([27, q * 4, 32, q * 4, 30, q * 7], '#ffffff');
    else if (Math.sin(t * 1.3) > 0) f.limb(33, 1, 38, 2 + Math.sin(t * 8), 3.6, '#ff7a8a');
}
function drone(f: Painter, x: number, y: number, ang: number, scale: number, t: number, a: number, mad: boolean) {
    f.at(x, y - 10 * scale, ang, scale, a); f.soft(0, 0, 25, 22, '#000000', 0.42, 0.2);
    f.at(x, y + (12 + Math.sin(t * 3) * 3) * scale, ang + Math.sin(t * 2.3) * 0.05, scale, a);
    for (const u of [-14, 14]) for (const v of [-14, 14]) { f.limb(0, 0, u, v, 6.5, INK); f.limb(0, 0, u, v, 3.6, '#7a889e'); f.circle(u, v, 11.6, '#d8ecff', 0.24); f.ring(u, v, 11.4, 2, INK, 0.75); const q = t * 41 + u; f.limb(u - Math.cos(q) * 9.6, v - Math.sin(q) * 9.6, u + Math.cos(q) * 9.6, v + Math.sin(q) * 9.6, 2.6, '#f4faff', 0.85); f.circle(u, v, 2.6, INK); }
    f.ellipse(0, 0, 14, 12, INK); f.ellipse(0, 0, 12.2, 10.2, '#6a788e'); f.ellipse(-1.5, 1.5, 8, 6, '#93a2b8'); f.circle(8, 0, 6.4, INK); f.circle(8, 0, 4.8, mad ? '#ff3f52' : '#6cd8ff'); f.circle(9.4, 1.6, 1.5, '#ffffff');
    const b = Math.floor(t * 5) % 2; f.circle(-6, 5.6, 2.8, b ? '#5a8aff' : '#1f2c55'); f.circle(-6, -5.6, 2.8, b ? '#551f26' : '#ff4a5a');
    f.reset();
}
function robot(f: Painter, s: number, t: number, mad: boolean) {
    const c = '#c4ccd8', e = mad ? '#ff3f4a' : '#4ae8ff', r = (Math.abs(s) * 6) % 6;
    for (const q of [-1, 1]) { f.round(-17, q * 16 - 6, 34, 12, 5, INK); f.round(-15, q * 16 - 4, 30, 8, 3, '#39424f'); for (let i = 0; i < 5; i++) f.rect(-14 + i * 6 + r * 0.6, q * 16 - 4, 2, 8, '#6a7688'); }
    f.round(-15, -14, 29, 28, 7, INK); f.round(-13, -12, 25, 24, 6, dark(c, 0.2)); f.round(-12, -9, 21, 20, 5, c); f.rect(-10, -6, 4, 12, '#ffb23c'); for (let i = 0; i < 3; i++) f.rect(-10, -5 + i * 4.4, 4, 2, INK);
    f.limb(4, 12, 17, 13, 6.5, INK); f.limb(4, -12, 17, -13, 6.5, INK); f.limb(4, 12, 16, 13, 3.6, '#8a96a8'); f.limb(4, -12, 16, -13, 3.6, '#8a96a8'); for (const q of [-1, 1]) { f.arc(20, q * 13, 4, 0.7, 5.6, 2.8, INK); }
    f.circle(3, 0, 10.4, INK); f.circle(3, 0, 8.8, lite(c, 0.4)); f.round(5, -7, 7.4, 14, 3.4, INK); f.round(6.4, -5.4, 4.6, 10.8, 2.2, e, 0.5); f.circle(8.8, Math.sin(t * 2.4) * 3.4, 2.4, e); f.circle(8.8, Math.sin(t * 2.4) * 3.4, 1, '#ffffff');
    f.line(-4, 5, -12, 12, 2, INK); f.circle(-12, 12, 2.6, Math.sin(t * 6) > 0 ? '#ff5a4a' : '#7a2a24');
}
function overseer(f: Painter, x: number, y: number, ang: number, k: number, a: number, s: number, t: number, mad: boolean, act: string) {
    const e = mad || act ? '#ff3f4a' : '#ffb23c';
    for (let i = 0; i < 6; i++) { const q = PI / 6 + i * PI / 3, l = 23 + Math.sin(i * PI + s * 3) * 1.6; f.limb(Math.cos(q) * 9, Math.sin(q) * 9, Math.cos(q) * l, Math.sin(q) * l, 7, INK); f.limb(Math.cos(q) * 9, Math.sin(q) * 9, Math.cos(q) * l, Math.sin(q) * l, 4, '#7a869a'); f.circle(Math.cos(q) * l, Math.sin(q) * l, 4.4, INK); f.circle(Math.cos(q) * l, Math.sin(q) * l, 2.8, '#ffb23c'); }
    f.circle(0, 0, 18, INK); f.circle(0, 0, 16.4, '#4a566a'); f.circle(-1, 1, 14, '#8a96aa'); f.circle(-1, 1, 11.6, '#67748a');
    f.at(x, y, t * 0.9, k, a); for (let i = 0; i < 3; i++) f.arc(0, 0, 13.6, i * PI * 2 / 3, i * PI * 2 / 3 + 1.2, 2.8, e, 0.95);
    f.at(x, y, ang, k, a); f.circle(3, 0, 8.6, INK); f.circle(3, 0, 7, '#2a1418'); f.circle(4, 0, 5.2, e); f.circle(5, 0, 2.6, '#fff2e0'); f.limb(13, 6, 19, 6, 4, INK); f.limb(13, -6, 19, -6, 4, INK); f.circle(-9, 7, 2, Math.sin(t * 7) > 0 ? '#5cff9d' : '#1f4a34'); f.circle(-9, -7, 2, Math.sin(t * 7) > 0 ? '#1f2c55' : '#5a8aff');
}
function sniper(f: Painter, C: [string, string, string, number], t: number, aim: number) {
    // Lying flat behind a rifle on a stand
    for (const q of [-1, 1]) { f.limb(-12, q * 5, -32, q * 9, 9.5, INK); f.limb(-12, q * 5, -31, q * 9, 6.6, C[1]); f.circle(-33, q * 9.4, 4.4, INK); }
    f.ellipse(-8, 0, 17, 14, INK); f.ellipse(-8, 0, 15, 12, C[0]); for (let i = 0; i < 6; i++) f.circle(-18 + i * 4, ((i * 5) % 14) - 7, 3, i % 2 ? C[2] : '#6a8a5a');
    f.limb(-2, 11, 12, 6, 8.6, INK); f.limb(-2, -11, 9, -4, 8.6, INK); f.limb(-2, 11, 12, 6, 6, C[0]); f.limb(-2, -11, 9, -4, 6, C[0]);
    f.limb(32, 0, 27, 9, 2.4, INK); f.limb(32, 0, 27, -9, 2.4, INK); f.round(2, -3.4, 46, 6.8, 2, INK); f.rect(4, -1.8, 42, 3.6, '#5a6674'); f.rect(2, -3, 12, 6, '#7a4c30'); f.round(13, -3.8, 15, 7.6, 3, INK); f.rect(15, -2, 11, 4, '#3f4a56'); f.circle(27, 0, 2.8, aim > 0 ? '#ffffff' : '#ff4a5a'); f.rect(46, -2.4, 5, 4.8, INK);
    f.circle(-1, 0, 11.6, INK); f.ellipse(4, 0, 6, 8, SKIN); f.circle(-3, 0, 10, C[2]); f.circle(-4, 1, 7, lite(C[2], 0.14)); f.limb(-12, 4, -12, -4, 4, dark(C[2], 0.3)); f.circle(6.6, 3.4, 1.4, INK); void t;
}
/** Knocked out, flat on the floor. */
function lying(f: Painter, id: EnemyId, x: number, y: number, ang: number, k: number, a: number, t: number) {
    const C = COAT[id];
    f.at(x + 2, y - 4, ang, k, a); f.soft(-5, 0, 32, 20, '#000000', 0.45, 0.4);
    f.at(x, y, ang, k, a);
    if (id === 'dog') { for (const q of [[8, 12], [14, 14], [-14, 13], [-8, 15]]) { f.limb(q[0] * 0.8, 3, q[0], q[1], 7, INK); f.limb(q[0] * 0.8, 3, q[0], q[1], 4, '#6a3e22'); } f.ellipse(-2, 0, 21, 10, INK); f.ellipse(-2, 0, 19, 8.4, C[0]); f.ellipse(-3, 2, 13, 4.6, '#e8c8a0'); f.circle(19, -2, 10, INK); f.circle(19, -2, 8.4, C[0]); f.limb(24, -2, 31, -3, 7, '#6a3e22'); f.limb(18, 0, 22, -1, 2, INK); f.reset(); return; }
    if (id === 'drone' || id === 'robot' || id === 'overseer') { f.circle(0, 0, 17, INK); f.circle(0, 0, 14.6, C[1]); f.circle(2, 2, 9, C[0]); f.limb(-7, -5, 7, 5, 3, INK); f.limb(-7, 5, 7, -5, 3, INK); f.reset(); return; }
    for (const q of [-1, 1]) { f.limb(-16, q * 5, -36, q * 11, 9.5, INK); f.limb(-16, q * 5, -34, q * 11, 6.6, C[1]); f.circle(-37, q * 12, 5, INK); f.limb(2, q * 12, 9 + q * 5, q * 25, 9, INK); f.limb(2, q * 12, 9 + q * 5, q * 25, 6.4, C[0]); f.circle(10 + q * 5, q * 27, 4.2, SKIN); }
    f.ellipse(-7, 0, 19, 14.4, INK); f.ellipse(-7, 0, 17, 12.6, C[0]); f.limb(-20, 0, 8, 0, 1.8, dark(C[0], 0.35));
    f.circle(15, 0, 12, INK); f.circle(15, 0, 10.4, SKIN);
    for (const q of [-1, 1]) { f.limb(13, q * 4 - 1.8, 17, q * 4 + 1.8, 1.7, INK); f.limb(13, q * 4 + 1.8, 17, q * 4 - 1.8, 1.7, INK); } f.ellipse(9.6, 0, 1.8, 2.6 + Math.sin(t * 2) * 0.8, '#7a2a30');
    f.circle(32, 9, 10.6, INK); f.circle(32, 9, 9, C[2]); f.circle(31, 10, 6, lite(C[2], 0.16));
    f.reset();
}
/** Spinning stars above someone who is out cold or dizzy. */
export function stars(f: Painter, x: number, y: number, t: number, a: number, n = 3) {
    for (let i = 0; i < n; i++) { const q = t * 4 + i * PI * 2 / n, z = 0.75 + 0.25 * Math.sin(q); f.at(x + Math.cos(q) * 18, y + Math.sin(q) * 6, t * 3, z, a); f.poly(STAR, INK); f.squash(0.72, 0.72); f.poly(STAR, '#ffe08a'); }
    f.reset();
}
const STAR: number[] = [];
for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.6 : 8.4; STAR.push(Math.cos(i * PI / 5) * r, Math.sin(i * PI / 5) * r); }
