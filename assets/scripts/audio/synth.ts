// Sample-by-sample synthesis. Everything the game plays is computed here once, in small slices, and then replayed from buffers.
export type Gen = () => number;
export interface Part { at: number; dur: number; g: Gen }

export const TONAL = 24000, CRISP = 32000;
/** Sample rate of the parts being built. */
let R = TONAL;
let seed = 0x2545f491;
const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2147483648; };
const TAU = Math.PI * 2;
export const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Linear attack, optional hold (share of the rest), then exponential decay to -60 dB. */
export const env = (dur: number, a = 0.004, h = 0): Gen => {
    const na = Math.max(1, a * R), n = dur * R, nh = na + h * (n - na), k = Math.exp(-6.9 / Math.max(1, n - nh));
    let i = 0, e = 0;
    return () => { if (i < na) e = (i + 1) / na; else if (i > nh) e *= k; i++; return e; };
};

type Mode = 'lp' | 'bp' | 'hp';
/** State variable filter whose cutoff glides from f0 to f1 within `time` seconds. */
export const filter = (mode: Mode, f0: number, f1 = f0, q = 0.7, time = 1) => {
    const r = R, k = 1 / q, n = time * r, m = mode === 'lp' ? 0 : mode === 'bp' ? 1 : 2, lim = r * 0.45;
    let i = 0, c1 = 0, c2 = 0, g = 0, a = 0;
    return (x: number) => {
        if (i < n + 32 && !(i & 31)) { g = Math.tan(Math.PI * Math.min(lim, f0 * Math.pow(f1 / f0, Math.min(1, i / n))) / r); a = 1 / (1 + g * (g + k)); }
        i++;
        const v3 = x - c2, v1 = a * (c1 + g * v3), v2 = c2 + g * v1;
        c1 = 2 * v1 - c1; c2 = 2 * v2 - c2;
        return m === 0 ? v2 : m === 1 ? k * v1 : x - k * v1 - v2;
    };
};

export type Shape = 'sin' | 'tri' | 'saw' | 'sqr';
/** Oscillator gliding from f0 to f1; saw and square are band-limited. */
export const osc = (shape: Shape, f0: number, f1 = f0, glide = 1, vib = 0, rate = 5.3, late = 0.25): Gen => {
    const r = R, k = Math.pow(f1 / f0, 1 / Math.max(1, glide * r)), n = glide * r;
    let p = 0, f = f0, i = 0, v = 1;
    const blep = (t: number, d: number) => { if (t < d) { t /= d; return t + t - t * t - 1; } if (t > 1 - d) { t = (t - 1) / d; return t * t + t + t + 1; } return 0; };
    return () => {
        if (i < n) f *= k;
        if (vib && !(i & 31)) v = 1 + vib * Math.min(1, Math.max(0, i / r - late) * 4) * Math.sin(TAU * rate * i / r);
        i++;
        const d = f * v / r;
        p += d; if (p >= 1) p -= 1;
        if (shape === 'sin') return Math.sin(TAU * p);
        if (shape === 'tri') return 4 * Math.abs(p - 0.5) - 1;
        if (shape === 'saw') return 2 * p - 1 - blep(p, d);
        return (p < 0.5 ? 1 : -1) + blep(p, d) - blep(p < 0.5 ? p + 0.5 : p - 0.5, d);
    };
};

/** A struck object: sine modes [ratio, level, seconds to -60 dB], each a tiny resonator. */
export const modes = (f: number, list: number[][]): Gen => {
    const l = list.filter((m) => m[0] * f < R * 0.44), n = l.length, a = new Float64Array(n), b = new Float64Array(n), y1 = new Float64Array(n), y2 = new Float64Array(n);
    l.forEach((m, j) => { const w = TAU * m[0] * f / R, d = Math.exp(-6.9 / (m[2] * R)); a[j] = 2 * d * Math.cos(w); b[j] = d * d; y1[j] = m[1] * Math.sin(w); });
    let i = 0; const na = R * 0.002;
    return () => {
        let s = 0;
        for (let j = 0; j < n; j++) { const y = a[j] * y1[j] - b[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; s += y; }
        return i < na ? s * (i++ / na) : s;
    };
};
/** A plucked string: harmonics shaped by the plucking point, the high ones dying first. */
const string = (f: number, count: number, pick: number, tilt: number, long: number, damp: number, root = 1) =>
    modes(f, Array.from({ length: count }, (_, i) => i + 1).map((n) => [n, (n < 2 ? root : 1) * Math.sin(Math.PI * n * pick) / Math.pow(n, tilt), long / (1 + damp * (n - 1))]));

export const mul = (a: Gen, b: Gen, v = 1): Gen => () => a() * b() * v;
const add = (...l: Gen[]): Gen => () => { let s = 0; for (let i = 0; i < l.length; i++) s += l[i](); return s; };
const sweep = (g: Gen, f: (x: number) => number): Gen => () => f(g());
const drive = (g: Gen, k: number): Gen => () => Math.tanh(g() * k);
const wobble = (g: Gen, rate: number, depth: number): Gen => { let i = 0; const w = TAU * rate / R; return () => g() * (1 - depth * (0.5 - 0.5 * Math.cos(w * i++))); };
const saws = (f: number, spread: number, n: number, vib = 0): Gen => add(...Array.from({ length: n }, (_, i) => osc('saw', f * (1 + spread * (i - (n - 1) / 2)), undefined, 1, vib, 5 + i * 0.3)));

// ------------------------------------------------------------ building blocks for effects and drums
export const T = (shape: Shape, f0: number, f1: number, dur: number, v: number, at = 0, a = 0.004, h = 0, cut = 0): Part => {
    const o = osc(shape, f0, f1, dur), g = cut ? sweep(o, filter('lp', cut)) : o;
    return { at, dur, g: mul(g, env(dur, a, h), v) };
};
export const H = (mode: Mode, f0: number, f1: number, q: number, dur: number, v: number, at = 0, a = 0.002, h = 0): Part =>
    ({ at, dur, g: mul(sweep(noise, filter(mode, f0, f1, q, dur)), env(dur, a, h), v) });
export const M = (f: number, list: number[][], v: number, at = 0): Part => ({ at, dur: Math.max(...list.map((m) => m[2])) * 0.9, g: mul(modes(f, list), () => 1, v) });
export const N = (inst: string, m: number, at: number, dur: number, v: number): Part => ({ at, dur, g: mul(INST[inst].g(hz(m)), env(dur, 0.001, 0.75), v) });
export const FM = (f0: number, f1: number, ratio: number, index: number, dur: number, v: number, at = 0, a = 0.004): Part => {
    const m = osc('sin', f0 * ratio, f1 * ratio, dur), e = env(dur, a), r = R, k = Math.pow(f1 / f0, 1 / (dur * r));
    let p = 0, f = f0;
    return { at, dur, g: () => { const x = e(); f *= k; p += f / r; return Math.sin(TAU * p + index * x * m()) * x * v; } };
};

// ------------------------------------------------------------ instruments
/** Range of written notes, seconds rendered, level, pan, reverb send, release time. */
export interface Inst { lo: number; hi: number; dur: number; v: number; pan: number; wet: number; rel: number; g: (f: number) => Gen }
const I = (lo: number, hi: number, dur: number, v: number, pan: number, wet: number, rel: number, g: (f: number) => Gen): Inst => ({ lo, hi, dur, v, pan, wet, rel, g });
export const INST: Record<string, Inst> = {
    bass: I(28, 56, 1.5, 0.62, 0, 0.05, 0.05, (f) => drive(add(string(f, 14, 0.21, 0.6, 1.9, 0.25, 0.55), mul(sweep(noise, filter('bp', 900, 500, 1.2, 0.05)), env(0.05), 0.35)), 1.25)),
    ebass: I(28, 58, 1.1, 0.56, 0, 0.03, 0.03, (f) => drive(add(string(f, 22, 0.13, 0.55, 1.7, 0.2, 0.7), mul(sweep(noise, filter('bp', 1900, 900, 1.5, 0.03)), env(0.03), 0.5)), 1.5)),
    sbass: I(28, 58, 0.9, 0.5, 0, 0.03, 0.03, (f) => mul(drive(sweep(add(osc('saw', f), osc('sqr', f * 1.004)), filter('lp', 1900, 380, 1.6, 0.28)), 1.1), env(1.6, 0.003, 0.3))),
    vibes: I(52, 92, 2, 0.3, -0.25, 0.3, 0.25, (f) => wobble(modes(f, [[1, 1, 3], [2, 0.05, 1.2], [3.98, 0.3, 0.7], [9.6, 0.1, 0.12]]), 5.2, 0.3)),
    marimba: I(48, 88, 0.7, 0.32, 0.25, 0.22, 0.1, (f) => modes(f, [[1, 1, 0.75], [3.93, 0.35, 0.18], [9.4, 0.14, 0.05]])),
    bell: I(60, 94, 1.5, 0.25, 0.3, 0.4, 0.3, (f) => modes(f, [[1, 1, 1.6], [2.01, 0.4, 0.9], [3.02, 0.22, 0.5], [5.15, 0.12, 0.2]])),
    keys: I(46, 84, 1.8, 0.3, -0.15, 0.16, 0.08, (f) => {
        const w = TAU * f / R, k = Math.exp(-3.2 / R), k2 = Math.exp(-28 / R); let i = 0, e = 1, e2 = 1;
        return wobble(() => { e *= k; e2 *= k2; const p = w * i++; return Math.min(1, i / 60) * (Math.sin(p + 1.15 * e * e * Math.sin(p)) * e + 0.16 * e2 * Math.sin(p * 7.01)); }, 4.6, 0.22);
    }),
    clav: I(46, 78, 0.6, 0.27, 0.22, 0.1, 0.03, (f) => sweep(string(f, 24, 0.09, 0.3, 0.8, 0.12), filter('bp', 1100, 700, 0.5, 0.3))),
    harpsi: I(48, 86, 1, 0.22, 0.2, 0.22, 0.06, (f) => add(string(f, 24, 0.11, 0.35, 1.5, 0.12), modes(f * 2, [[1, 0.35, 1.1], [2, 0.2, 0.7]]))),
    organ: I(46, 80, 2.2, 0.24, -0.1, 0.14, 0.05, (f) => {
        const o = [0.5, 1, 1.5, 2, 3, 4].map((h) => osc('sin', f * h, undefined, 1, 0.0035, 6.1, 0)), v = [0.5, 1, 0.35, 0.5, 0.25, 0.12], e = env(0.25, 0.002), a = env(9, 0.006, 0.9);
        return () => { let s = 0; for (let i = 0; i < 6; i++) s += o[i]() * v[i]; return (s + o[4]() * e() * 0.35) * a(); };
    }),
    trumpet: I(53, 86, 1.9, 0.3, 0.08, 0.26, 0.07, (f) => {
        const o = osc('saw', f * 0.97, f, 0.05, 0.009, 5.4, 0.22), a = filter('bp', 1050, 1500, 1.5, 0.09), b = filter('bp', 2500, 2700, 2.2, 0.1), c = filter('lp', 520), air = filter('bp', 2300, 2300, 0.8), e = env(4, 0.028, 0.45);
        return () => { const x = o(); return (a(x) + b(x) * 0.42 + c(x) * 0.5 + air(noise()) * 0.035) * e(); };
    }),
    brass: I(38, 80, 1.3, 0.34, 0.14, 0.2, 0.06, (f) => { const e = env(2.4, 0.022, 0.4), up = filter('lp', 500, Math.min(4200, 1100 + f * 5), 0.8, 0.07), dn = filter('lp', 5200, 1500, 0.6, 0.8), s = saws(f, 0.007, 3, 0.004); return () => dn(up(s())) * e(); }),
    twang: I(40, 82, 1.7, 0.32, -0.2, 0.32, 0.06, (f) => drive(wobble(add(string(f, 20, 0.12, 0.7, 2.3, 0.16), string(f * 1.003, 8, 0.2, 0.9, 1.8, 0.2)), 6.2, 0.38), 0.9)),
    nylon: I(40, 82, 1.1, 0.3, 0.2, 0.22, 0.05, (f) => add(string(f, 14, 0.27, 1, 1.4, 0.3), mul(sweep(noise, filter('bp', 1300, 700, 1, 0.02)), env(0.025), 0.2))),
    pizz: I(40, 86, 0.5, 0.33, 0.16, 0.28, 0.05, (f) => add(string(f, 10, 0.23, 1, 0.55, 0.35), mul(sweep(noise, filter('bp', 700, 400, 1, 0.03)), env(0.04), 0.25))),
    strings: I(43, 84, 2.6, 0.2, -0.05, 0.3, 0.2, (f) => mul(sweep(saws(f, 0.0055, 4, 0.004), filter('lp', 900, Math.min(3000, 1100 + f * 2), 0.6, 0.6)), env(9, 0.2, 0.9))),
    stac: I(43, 88, 0.42, 0.26, -0.12, 0.26, 0.05, (f) => mul(sweep(saws(f, 0.006, 3), filter('lp', 3400, 900, 0.7, 0.3)), env(0.5, 0.012, 0.25))),
    pad: I(43, 80, 2.8, 0.2, 0, 0.3, 0.35, (f) => mul(sweep(add(osc('tri', f), saws(f, 0.008, 2)), filter('lp', 450, 1000, 0.8, 1.6)), env(9, 0.3, 0.9))),
    pluck: I(45, 92, 0.6, 0.24, 0.24, 0.3, 0.05, (f) => mul(sweep(add(osc('saw', f), osc('sqr', f * 1.005)), filter('lp', Math.min(5200, f * 9), Math.min(1100, f * 2), 1.4, 0.16)), env(0.65, 0.002, 0.1))),
    lead: I(52, 88, 1.7, 0.24, 0.05, 0.28, 0.07, (f) => mul(sweep(add(osc('sqr', f, f, 1, 0.006, 5.6), osc('saw', f * 1.006, undefined, 1, 0.006, 5.2)), filter('lp', Math.min(4200, f * 7), Math.min(2200, f * 3.5), 1, 0.35)), env(3.5, 0.008, 0.5))),
    whistle: I(58, 90, 1.8, 0.24, 0.1, 0.4, 0.08, (f) => { const o = osc('sin', f * 0.96, f, 0.06, 0.011, 5.7, 0.2), h = osc('sin', f * 2, undefined, 1, 0.011, 5.7, 0.2), n = filter('bp', f * 1.01, undefined, 9), e = env(4, 0.035, 0.6); return () => (o() + h() * 0.09 + n(noise()) * 0.3) * e(); }),
};

// ------------------------------------------------------------ drums
const metal = [[1, 0.5, 0.7], [1.34, 0.45, 0.55], [1.73, 0.4, 0.6], [2.31, 0.3, 0.4], [2.76, 0.25, 0.35]];
const D = (v: number, pan: number, wet: number, p: () => Part[]) => ({ v, pan, wet, p });
export const DRUM: Record<string, { v: number; pan: number; wet: number; p: () => Part[] }> = {
    kick: D(0.5, 0, 0.03, () => [T('sin', 150, 58, 0.09, 0.5), T('sin', 72, 52, 0.26, 1), T('tri', 210, 90, 0.05, 0.5), H('lp', 1800, 500, 0.7, 0.02, 0.4)]),
    thud: D(0.62, 0, 0.03, () => [T('sin', 260, 60, 0.06, 0.8), T('sin', 64, 46, 0.3, 1.1, 0, 0.002, 0.15), T('tri', 170, 110, 0.09, 0.5), H('bp', 3200, 2200, 1, 0.012, 0.6)]),
    brush: D(0.32, 0.12, 0.14, () => [H('bp', 2400, 3600, 0.6, 0.2, 1, 0, 0.05)]),
    tap: D(0.32, 0.1, 0.16, () => [H('bp', 2700, 1900, 0.7, 0.13, 1), T('tri', 230, 180, 0.07, 0.35)]),
    snare: D(0.46, 0.05, 0.15, () => [H('hp', 1500, 1900, 0.7, 0.17, 0.6), T('tri', 270, 185, 0.11, 0.8), T('sin', 410, 330, 0.06, 0.3), H('bp', 1100, 900, 1, 0.09, 0.4)]),
    clap: D(0.36, -0.1, 0.24, () => [0, 0.011, 0.023].map((t) => H('bp', 1500, 1300, 1.4, 0.022, 0.8, t)).concat(H('bp', 1450, 1150, 1.1, 0.16, 0.8, 0.032))),
    snap: D(0.42, -0.2, 0.32, () => [H('bp', 2300, 1900, 3, 0.05, 1), M(1750, [[1, 0.4, 0.05], [1.5, 0.25, 0.03]], 0.6)]),
    hat: D(0.19, 0.28, 0.05, () => [H('hp', 6500, 7000, 0.8, 0.05, 1), H('bp', 5200, 5200, 2, 0.03, 0.4)]),
    open: D(0.17, 0.28, 0.08, () => [H('hp', 6000, 6500, 0.8, 0.28, 1), H('bp', 4800, 4800, 2, 0.2, 0.3)]),
    ride: D(0.21, 0.3, 0.14, () => [M(3100, metal, 0.5), M(5230, [[1, 0.4, 0.4], [1.21, 0.3, 0.3]], 0.4), H('hp', 6000, 6000, 0.7, 0.5, 0.18), H('bp', 4200, 4200, 2, 0.012, 0.5)]),
    crash: D(0.3, -0.25, 0.2, () => [H('hp', 3500, 5500, 0.6, 1.4, 1), H('bp', 2600, 3400, 0.8, 0.7, 0.6), M(2410, metal, 0.25)]),
    swell: D(0.26, 0.1, 0.25, () => [H('bp', 1200, 5200, 0.7, 1.2, 1, 0, 1.1)]),
    rim: D(0.3, -0.18, 0.2, () => [M(820, [[1, 1, 0.05], [2.13, 0.7, 0.03], [3.4, 0.3, 0.02]], 0.7), H('bp', 2600, 2600, 2, 0.01, 0.4)]),
    tom: D(0.46, -0.2, 0.16, () => [T('sin', 185, 105, 0.3, 1), T('tri', 260, 150, 0.12, 0.4), H('bp', 900, 500, 1, 0.03, 0.3)]),
    low: D(0.5, 0.15, 0.2, () => [T('sin', 125, 72, 0.42, 1), T('tri', 190, 110, 0.16, 0.6), H('bp', 700, 350, 1, 0.04, 0.3)]),
    conga: D(0.32, 0.3, 0.16, () => [M(236, [[1, 1, 0.24], [1.6, 0.4, 0.1], [2.4, 0.3, 0.07]], 0.8), H('bp', 1400, 900, 1.5, 0.018, 0.5)]),
    slap: D(0.3, 0.3, 0.16, () => [M(395, [[1, 0.8, 0.11], [1.7, 0.6, 0.07], [2.9, 0.4, 0.04]], 0.7), H('bp', 2100, 1700, 1.5, 0.04, 0.7)]),
    shaker: D(0.2, -0.3, 0.08, () => [H('bp', 5600, 6400, 1, 0.075, 1, 0, 0.025)]),
    clank: D(0.22, -0.3, 0.32, () => [M(610, [[1, 0.7, 0.24], [1.47, 0.6, 0.2], [2.09, 0.5, 0.15], [3.31, 0.35, 0.1], [4.6, 0.2, 0.05]], 0.6), H('bp', 1800, 1500, 1, 0.02, 0.6)]),
    type: D(0.18, 0.25, 0.14, () => [H('bp', 2500, 2100, 2.5, 0.018, 1), M(980, [[1, 0.5, 0.035], [2.6, 0.4, 0.02]], 0.6), H('bp', 1500, 1500, 2, 0.02, 0.3, 0.045)]),
    boom: D(0.6, 0, 0.22, () => [T('sin', 130, 48, 0.7, 1), T('tri', 180, 75, 0.3, 0.6), H('lp', 900, 160, 0.7, 0.4, 0.5)]),
};

// ------------------------------------------------------------ rendering in slices
/** Renders parts into one array. Call `work` until it returns true; the result is level-matched in `data`. */
export class Render {
    data: Float32Array;
    private parts: Part[] | null = null;
    private p = 0;
    private i = 0;
    constructor(readonly rate: number, private make: () => Part[], private level: number, private cut = 0) { this.data = new Float32Array(0); }
    work(until: () => boolean): boolean {
        if (!this.parts) { R = this.rate; this.parts = this.make(); this.data = new Float32Array(Math.ceil((this.cut || Math.max(...this.parts.map((q) => q.at + q.dur)) + 0.005) * this.rate)); }
        const d = this.data;
        for (; this.p < this.parts.length; this.p++, this.i = 0) {
            const q = this.parts[this.p], o = Math.round(q.at * this.rate), n = Math.min(d.length - o, Math.round(q.dur * this.rate)), tail = Math.min(n, 0.01 * this.rate);
            while (this.i < n) {
                const e = Math.min(n, this.i + 400), g = q.g;
                for (let i = this.i; i < e; i++) d[o + i] += g() * (n - i < tail ? (n - i) / tail : 1);
                this.i = e;
                if (until()) return false;
            }
        }
        // Loudness is judged by the loudest 50 ms after thinning out the lows, like the ear and a phone speaker do; steady sounds count for more.
        const w = Math.round(this.rate * 0.05), k = 1 - Math.exp(-TAU * 260 / this.rate);
        let l = 0, s = 0, top = 1e-9, peak = 1e-9, slow = 0;
        for (let i = 0; i < d.length; i++) { const x = d[i]; l += k * (x - l); const y = x - l * 0.75; s += y * y; if ((i + 1) % w === 0 || i === d.length - 1) { slow += (s / w - slow) * 0.3; top = Math.max(top, s / w, slow * 2.4); s = 0; } peak = Math.max(peak, Math.abs(x)); }
        const v = Math.min(this.level / Math.sqrt(top), 0.98 / peak), fade = Math.min(d.length, 0.03 * this.rate);
        for (let i = 0; i < d.length; i++) d[i] *= v * (this.cut && d.length - i < fade ? (d.length - i) / fade : 1);
        this.parts = null;
        return true;
    }
}
