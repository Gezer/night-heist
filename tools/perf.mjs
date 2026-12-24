// Measures a build the way a slow phone would feel it: time per frame with the processor slowed down, draw calls, and whether memory keeps growing.
//   npm run build && npm run perf -- [--dist dist] [--slow 4] [--minutes 3] [--cycles 30] [--size 375x812]
// Frame time is the script and the calls to the graphics card, not the drawing itself: headless Chrome paints in software.
import { arg, open } from './chrome.mjs';
const dist = arg('dist', 'dist'), slow = Number(arg('slow', '4')), minutes = Number(arg('minutes', '3')), cycles = Number(arg('cycles', '30')), [W, H] = arg('size', '375x812').split('x').map(Number);
const LIMIT_MS = 16.7, LIMIT_MB = 3;

function install() {
    let calls = 0;
    for (const C of [self.WebGLRenderingContext, self.WebGL2RenderingContext]) if (C) for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = C.prototype[f]; if (o) C.prototype[f] = function () { calls++; return o.apply(this, arguments); }; }
    const m = heist, W = 87, A = 65, S = 83, D = 68, KEYS = [W, A, S, D];
    m.save.sound = m.save.music = false;
    for (const k in m.scenes) m.save.story[k] = true;
    window.keep = () => { const w = m.world; if (w && !w.outcome) { w.p.hp = 3; w.p.inv = 9; } };
    let turn = 0;
    // Runs around with random keys, so that chases, doors and effects happen.
    window.wander = (i) => { if (i % 25 === 0) { for (const k of KEYS) m.keys[k] = false; m.keys[KEYS[turn++ * 7 % 4]] = true; m.keys[KEYS[(turn * 5 + (turn >> 2)) % 4]] = true; } keep(); };
    window.measure = (n, move) => {
        const t = [], c = [];
        for (let i = 0; i < n; i++) { if (move) wander(i); calls = 0; const a = performance.now(); tick(1); t.push(performance.now() - a); c.push(calls); }
        t.sort((a, b) => a - b); c.sort((a, b) => a - b);
        return { avg: t.reduce((a, b) => a + b, 0) / n, p95: t[Math.floor(n * 0.95)], max: t[n - 1], draws: c[n >> 1], most: c[n - 1] };
    };
    window.rich = () => { for (let i = 1; i < 100; i++) m.save.stars[i] = 3; m.save.load = { perks: ['cloak', 'soles', 'heart'], gadgets: ['smoke', 'emp', 'coin'] }; };
    window.night = () => { m.startRun(false); m.run.stage = 7; m.openContracts(); m.startHeist(0); };
}

const b = await open({ limit: Number(process.env.LIMIT || 420) }), bad = [];
let code = 0;
try {
    await b.size(W, H, 2);
    await b.load(dist);
    await b.ev(`(${install})(); rich()`);
    // Memory still in use after a full clean-up.
    const heap = async () => { for (let i = 0; i < 3; i++) { await b.send('HeapProfiler.collectGarbage'); await b.sleep(40); } return (await b.send('Runtime.getHeapUsage')).usedSize / 1e6; };
    const row = (name, r) => { console.log(`${name.padEnd(22)} ${r.avg.toFixed(1).padStart(6)}ms ${r.p95.toFixed(1).padStart(6)}ms ${r.max.toFixed(0).padStart(5)}ms ${String(r.draws).padStart(6)} ${String(r.most).padStart(6)}${r.p95 > LIMIT_MS ? '  slower than 60 frames a second' : ''}`); if (r.p95 > LIMIT_MS * 2) bad.push(`${name}: 95% of the frames take up to ${r.p95.toFixed(1)}ms`); };
    console.log(`processor ${slow}x slower, ${W}x${H}\nscreen                    avg    95%     max  draws   most`);
    await b.send('Emulation.setCPUThrottlingRate', { rate: slow });
    for (const s of ['title', 'map', 'card', 'loadout', 'hideout', 'badges', 'settings']) { await b.ev(`heist.go(${JSON.stringify(s)}); tick(60)`); row(s, await b.ev('measure(150, false)')); }
    for (const [name, js] of [['level 1', 'heist.startLevel(1)'], ['level 50, boss', 'heist.startLevel(50)'], ['level 100', 'heist.startLevel(100)'], ['night run, last heist', 'night()']]) { const t = await b.ev(`(() => { const a = performance.now(); ${js}; tick(1); return performance.now() - a; })()`); await b.ev('for (let i = 0; i < 60; i++) { wander(i); tick(1); }'); row(name, await b.ev('measure(500, true)')); console.log(`${''.padEnd(22)} opens in ${t.toFixed(0)}ms`); }
    await b.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    const grow = (name, a, per, unit) => { const d = a[a.length - 1] - a[1]; console.log(`${name}: ${a.map((v) => v.toFixed(1)).join(', ')} MB, ${d >= 0 ? '+' : ''}${d.toFixed(2)} MB after the first ${unit}`); if (d > LIMIT_MB) bad.push(`${name}: memory grew by ${d.toFixed(1)} MB over ${per}`); };
    await b.ev('heist.startLevel(100)');
    const a = [await heap()];
    for (let i = 0; i < minutes * 2; i++) { await b.ev('for (let i = 0; i < 1800; i++) { wander(i); if (heist.scr !== "game") heist.startLevel(100); tick(1); }'); a.push(await heap()); }
    grow(`one heist, ${minutes} minutes`, a, `${minutes} minutes`, 'half minute');
    await b.ev('heist.quitLevel(); tick(30)');
    const c = [await heap()], nodes = () => b.ev('(() => { let n = 0; const go = (x) => { n++; x.children.forEach(go); }; go(heist.node); return n; })()'), n0 = await nodes();
    let first = 0;
    for (let i = 0; i < 6; i++) { await b.ev(`for (let k = 0; k < ${Math.ceil(cycles / 6)}; k++) { heist.startLevel(20 + k * 7 + ${i}); tick(20); heist.quitLevel(); tick(5); }`); c.push(await heap()); if (!i) first = await nodes(); }
    const last = await nodes();
    grow(`${cycles} heists opened and closed`, c, `${cycles} heists`, 'round');
    console.log(`scene nodes: ${n0} before, ${first} after the first round, ${last} at the end`);
    if (last > first + 60) bad.push(`scene nodes are left behind: ${first} to ${last}`);
    for (const e of b.errors) bad.push('page error: ' + e.split('\n')[0]);
} catch (e) { console.log(String(e.stack || e)); code = 1; }
await b.close();
console.log(bad.length ? 'PROBLEMS\n - ' + bad.join('\n - ') : 'performance is fine');
process.exit(code || (bad.length ? 1 : 0));
