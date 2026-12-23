import { Painter } from '../draw';
import { Level, T } from '../level';
import { mulberry } from '../util';

const S = 64, PI = Math.PI;
/** The getaway van stands behind the exit tile with its back doors to the zone. ang points from the zone into the van. */
export interface VanSpot { x: number; y: number; ang: number; outside: boolean }

/** Prefers a wall on the edge of the map, so the van really is outside. */
export function vanSpot(lv: Level): VanSpot {
    const x = Math.floor(lv.exitX), y = Math.floor(lv.exitY), sides = [[0, 1], [-1, 0], [1, 0], [0, -1]];
    const edge = (d: number[]) => x + d[0] <= 0 || y + d[1] <= 0 || x + d[0] >= lv.w - 1 || y + d[1] >= lv.h - 1;
    const walls = sides.filter((d) => lv.tile(x + d[0], y + d[1]) === T.WALL), d = walls.filter(edge)[0] || walls[0] || sides[0];
    return { x: (x + 0.5) * S, y: (y + 0.5) * S, ang: Math.atan2(d[1], d[0]), outside: edge(d) };
}

/** go: 0 parked and waiting, 1 job done with the engine running. Local x runs from the back doors to the nose. */
export function drawVan(b: Painter, v: VanSpot, t: number, go: number, calm: boolean) {
    const shake = go && !calm ? Math.sin(t * 38) * 0.7 : 0, L = v.outside ? 150 : 60;
    const ux = Math.cos(v.ang), uy = Math.sin(v.ang), body = '#2f8f8a', deep = '#1b5a5c', W = 33;
    b.at(v.x + ux * 34 - uy * shake, v.y + uy * 34 + ux * shake, v.ang, 1);
    b.softRect(4, -W + 2, L - 4, W * 2 - 4, 12, '#000000', 0.5);
    for (const q of [-1, 1]) for (const x of v.outside ? [30, 114] : [30]) b.round(x - 12, q * (W - 1) - 5, 24, 10, 3, '#0d0f16');
    b.round(0, -W, L, W * 2, 11, deep); b.round(1.5, -W + 3, L - 3, W * 2 - 6, 9, body);
    // Open cargo hold with bags already inside.
    b.round(0, -W + 7, 60, W * 2 - 14, 4, '#141a24'); b.fade(2, -W + 9, 56, W * 2 - 18, '#ffcf7a', 0.55 + 0.25 * go, 0, true);
    b.circle(44, 9, 9, '#8a6a42'); b.circle(45, 10, 6, '#a8855a'); b.circle(46, -10, 7, '#7a5c38');
    if (v.outside) {
        b.rect(L * 0.46, -W + 6, 3, W * 2 - 12, deep); b.rect(L * 0.5, -3, L * 0.18, 6, '#ffd45e', 0.9);
        // Windscreen, bonnet and Gus at the wheel.
        b.round(L * 0.7, -W + 6, L * 0.15, W * 2 - 12, 5, '#12202c'); b.round(L * 0.72, -W + 9, L * 0.11, W * 2 - 18, 4, '#5a9ab0', 0.65);
        b.circle(L * 0.76, 11, 8, '#d9a27a'); b.circle(L * 0.755, 11, 6.5, '#c8542f'); b.ellipse(L * 0.79, 11, 3, 6, '#c8542f');
        for (const q of [-1, 1]) { b.round(L - 7, q * 21 - 6, 7, 12, 3, '#fff2b0'); b.limb(L * 0.75, q * W, L * 0.72, q * (W + 7), 5, deep); }
    }
    for (const q of [-1, 1]) {
        // Back doors swing right open when it is time to go.
        const a = 2.2 + 0.35 * go, x1 = Math.cos(a) * 30, y1 = Math.sin(a) * 12 + 1;
        b.limb(1, q * (W - 3), 1 + x1, q * (W - 3 + y1), 6, deep); b.limb(1, q * (W - 3), 1 + x1 * 0.92, q * (W - 3 + y1), 3, body);
        b.round(-1, q * (W - 8) - 4, 5, 8, 2, go && Math.sin(t * 9) > 0 ? '#ff6a5a' : '#c8323f');
    }
    b.reset();
}

/** Green zone on the floor in front of the doors: calm while waiting, arrows running to the van once the job is done. */
export function drawZone(b: Painter, v: VanSpot, t: number, go: number, calm: boolean) {
    const p = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * (go ? 5 : 1.8)), c = '#5cff9d';
    b.at(v.x, v.y, v.ang, 1);
    b.round(-31, -31, 62, 62, 9, '#1fae68', 0.26 + go * (0.14 + p * 0.12));
    b.frame(-31, -31, 62, 62, 9, 3.5, c, 0.7 + p * 0.3);
    const run = calm ? 0 : (t * (go ? 1.6 : 0.45)) % 1;
    for (let i = 0; i < 3; i++) { const q = (i + run) / 3, x = -24 + q * 46, a = Math.sin(q * PI) * (go ? 1 : 0.55); b.limb(x - 7, 11, x + 3, 0, 4.5, c, a); b.limb(x - 7, -11, x + 3, 0, 4.5, c, a); }
    b.reset();
}

/** Additive light of the van: tail lamps, cargo light, exhaust and headlamps when it is ready to leave. */
export function vanLight(b: Painter, v: VanSpot, t: number, go: number, calm: boolean) {
    const p = calm ? 0.6 : 0.5 + 0.5 * Math.sin(t * 9);
    b.at(v.x + Math.cos(v.ang) * 34, v.y + Math.sin(v.ang) * 34, v.ang, 1);
    b.glow(8, 0, 58, '#ffc870', 0.28 + 0.2 * go); b.glow(-34, 0, 60, '#3cff94', 0.16 + go * 0.2);
    for (const q of [-1, 1]) { b.glow(0, q * 25, 20, '#ff3c3c', 0.3 + go * p * 0.5); if (go && v.outside) b.quad(150, q * 21 - 5, 150, q * 21 + 5, 300, q * 34 + 42, 300, q * 34 - 42, '#ffe9a8', 0.4, 0); }
    b.reset();
}
export function vanSmoke(b: Painter, v: VanSpot, t: number, go: number) {
    if (!go) return;
    const r = mulberry(7);
    b.at(v.x + Math.cos(v.ang) * 34, v.y + Math.sin(v.ang) * 34, v.ang, 1);
    for (let i = 0; i < 5; i++) { const q = (t * 0.9 + i / 5 + r() * 0.05) % 1; b.soft(-4 - q * 26, -36 - q * 14, 5 + q * 12, 5 + q * 12, '#c8d0dc', 0.3 * (1 - q)); }
    b.reset();
}
