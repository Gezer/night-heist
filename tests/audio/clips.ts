// Renders every sample in Node and measures it: length, peak, loudness, brightness, silence, cost, memory. -v lists them all.
import { CRISP, DRUM, INST, Render, TONAL, hz } from '../../assets/scripts/audio/synth';
import { FX } from '../../assets/scripts/audio/sfx';
import { THEMES, needs } from '../../assets/scripts/audio/score';
import { centroid, loud } from './measure';
let bad = 0; const v = process.argv.includes('-v'), size: Record<string, number> = {}, cost: Record<string, number> = {}; let fxBytes = 0, worst = 0;
const db = (x: number) => (20 * Math.log10(Math.max(1e-6, x))).toFixed(1);
const measure = (key: string, group: string, r: Render) => {
    const t0 = performance.now(); while (true) { const t = performance.now(); if (r.work(() => performance.now() - t > 2)) break; worst = Math.max(worst, performance.now() - t); }
    const ms = performance.now() - t0, d = r.data; let peak = 0, dc = 0, nan = false; for (const x of d) { peak = Math.max(peak, Math.abs(x)); dc += x; if (!(Math.abs(x) < 9)) nan = true; }
    let first = 0; while (first < d.length && Math.abs(d[first]) < peak * 0.1) first++;
    const l = loud(d, r.rate), c = centroid(d, r.rate), end = Math.abs(d[d.length - 1]);
    size[group] = (size[group] || 0) + d.length * 4; cost[group] = (cost[group] || 0) + ms;
    const warn = [nan && 'NaN', peak > 1 && 'clips', l < 0.02 && 'silent', Math.abs(dc / d.length) > 0.05 && 'dc', first / r.rate > 0.15 && group !== 'swell' && 'late', end > 0.02 && 'click at end', c > 6500 && !DRUM[group] && 'harsh'].filter(Boolean).join();
    if (warn) bad++;
    if (v || warn) console.log(key.padEnd(18), `${(d.length / r.rate).toFixed(2)}s peak ${db(peak)} loud ${db(l)} dB centroid ${c.toFixed(0)} Hz onset ${(first / r.rate * 1000).toFixed(0)} ms ${ms.toFixed(1)} ms ${warn}`);
};
for (const n of Object.keys(INST)) { const t = INST[n]; for (let i = 0; t.lo + i * 4 < t.hi; i++) measure(`${n}:${t.lo + 2 + i * 4}`, n, new Render(TONAL, () => [{ at: 0, dur: t.dur, g: t.g(hz(t.lo + 2 + i * 4)) }], 0.2, t.dur)); }
for (const n of Object.keys(DRUM)) measure(n, n, new Render(CRISP, DRUM[n].p, 0.2));
for (const n of Object.keys(FX)) for (let i = 0; i < FX[n].n; i++) { measure(`fx ${n}:${i}`, 'fx', new Render(CRISP, FX[n].make, FX[n].v)); }
fxBytes = size.fx;
for (const th of THEMES) { const s = needs(th, true).reduce((a, n) => a + size[n], 0), c = needs(th, true).reduce((a, n) => a + cost[n], 0); console.log(th.name.padEnd(9), 'music', (s / 1e6).toFixed(1), 'MB', c.toFixed(0), 'ms;', 'calm start', needs(th, false).slice(0, th.calm.length + 3).reduce((a, n) => a + cost[n], 0).toFixed(0), 'ms'); }
console.log('effects', (fxBytes / 1e6).toFixed(1), 'MB', cost.fx.toFixed(0), 'ms; every instrument', (Object.keys(size).reduce((a, n) => a + size[n], 0) / 1e6 - fxBytes / 1e6).toFixed(1), 'MB; longest slice', worst.toFixed(1), 'ms;', bad, 'problems');
process.exit(bad ? 1 : 0);
