// Small signal analysis helpers shared by the audio checks.
export const fft = (re: Float64Array, im: Float64Array) => {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + l / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
};
/** Average power spectrum. */
export const spectrum = (d: Float32Array, n = 2048, max = 200) => {
    const p = new Float64Array(n / 2), hop = Math.max(n / 2, Math.floor((d.length - n) / max));
    for (let o = 0; o === 0 || o + n <= d.length; o += hop) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (d[o + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); fft(re, im); for (let i = 0; i < n / 2; i++) p[i] += re[i] * re[i] + im[i] * im[i]; }
    return p;
};
export const centroid = (d: Float32Array, sr: number) => { const p = spectrum(d); let a = 0, b = 0; for (let i = 1; i < p.length; i++) { const m = Math.sqrt(p[i]); a += m * i; b += m; } return b ? a / b * sr / p.length / 2 : 0; };
/** Share of energy between two frequencies. */
export const band = (d: Float32Array, sr: number, lo: number, hi: number) => { const p = spectrum(d); let a = 0, b = 0; p.forEach((x, i) => { const f = i * sr / p.length / 2; b += x; if (f >= lo && f < hi) a += x; }); return b ? a / b : 0; };
/** Loudest 50 ms after thinning the lows, the same yardstick the synthesiser uses. */
export const loud = (d: Float32Array, sr: number) => { const w = Math.round(sr * 0.05), k = 1 - Math.exp(-2 * Math.PI * 260 / sr); let l = 0, s = 0, top = 0, slow = 0; for (let i = 0; i < d.length; i++) { l += k * (d[i] - l); const y = d[i] - l * 0.75; s += y * y; if ((i + 1) % w === 0 || i === d.length - 1) { slow += (s / w - slow) * 0.3; top = Math.max(top, s / w, slow * 2.4); s = 0; } } return Math.sqrt(top); };
/** Integrated loudness in LUFS (BS.1770 with gating), channels at any rate. */
export const lufs = (ch: Float32Array[], sr: number) => {
    const bi = (d: Float32Array, b: number[], a: number[]) => { const o = new Float32Array(d.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = b[0] * x + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y; } return o; };
    const kw = (d: Float32Array) => {
        let K = Math.tan(Math.PI * 1681.97 / sr), Q = 0.7071752, V = Math.pow(10, 3.99984 / 20), Vb = Math.pow(V, 0.4996667), n = 1 + K / Q + K * K;
        const s = bi(d, [(V + Vb * K / Q + K * K) / n, 2 * (K * K - V) / n, (V - Vb * K / Q + K * K) / n], [2 * (K * K - 1) / n, (1 - K / Q + K * K) / n]);
        K = Math.tan(Math.PI * 38.1355 / sr); Q = 0.5003270; n = 1 + K / Q + K * K;
        return bi(s, [1, -2, 1], [2 * (K * K - 1) / n, (1 - K / Q + K * K) / n]);
    };
    const f = ch.map(kw), w = Math.round(sr * 0.4), h = Math.round(sr * 0.1), z: number[] = [];
    for (let o = 0; o + w <= f[0].length; o += h) { let s = 0; for (const c of f) { let q = 0; for (let i = o; i < o + w; i++) q += c[i] * c[i]; s += q / w; } z.push(s); }
    const L = (x: number) => -0.691 + 10 * Math.log10(Math.max(1e-12, x)), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), g1 = z.filter((x) => L(x) > -70), rel = L(mean(g1)) - 10;
    return { all: L(mean(g1.filter((x) => L(x) > rel))), max: Math.max(...z.map(L)), min: Math.min(...z.map(L)) };
};
