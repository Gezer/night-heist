export type Rng = () => number;

export function mulberry(seed: number): Rng {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function hash(...parts: number[]): number {
    let h = 2166136261;
    for (const p of parts) {
        h = Math.imul(h ^ (p | 0), 16777619);
        h ^= h >>> 13;
    }
    return h >>> 0;
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
export const pick = <T>(r: Rng, a: T[]): T => a[Math.floor(r() * a.length)];
export const irand = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

export function shuffle<T>(r: Rng, a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
    return a;
}

/** Signed smallest difference b - a, in (-PI, PI]. */
export function angDiff(a: number, b: number): number {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d <= -Math.PI) d += Math.PI * 2;
    return d;
}

export function turnTo(a: number, b: number, maxStep: number): number {
    const d = angDiff(a, b);
    return Math.abs(d) <= maxStep ? b : a + Math.sign(d) * maxStep;
}

export function money(v: number): string {
    const s = String(Math.round(v));
    let out = '';
    for (let i = 0; i < s.length; i++) {
        if (i && (s.length - i) % 3 === 0) out += ',';
        out += s[i];
    }
    return '$' + out;
}
