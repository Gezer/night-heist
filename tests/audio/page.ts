// Runs the real Sound class on an OfflineAudioContext inside a browser and sends the result to run.mjs.
import { Sound } from '../../assets/scripts/audio';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Cue = [number, (s: any) => void];
const make = () => { const s: any = new Sound(); s.live = () => true; s.unlock = () => undefined; s.sound = s.music = true; return s; };
const fillBank = async (s: any) => { let most = 0; for (let i = 0; i < 20000; i++) { const t = performance.now(); s.tick(); most = Math.max(most, performance.now() - t); if (!s.todo.length) break; if (i % 50 === 0) await sleep(0); } return most; };
const bankSize = (s: any) => { let b = 0; s.bank.forEach((c: any) => (b += c.size)); return b / 1e6; };
async function render(s: any, seconds: number, cues: Cue[], sr = 48000, ch = 2, fps = 60) {
    const c: any = new OfflineAudioContext(ch, Math.round(seconds * sr), sr), stat = { made: 0, voices: 0, sounding: 0, stolen: 0, fx: 0, time: 0, ticks: 0, slow: 0, levels: [] as any[], mb: 0 };
    for (const f of ['createGain', 'createBufferSource', 'createStereoPanner', 'createBiquadFilter']) { const o = c[f].bind(c); c[f] = () => { stat.made++; return o(); }; }
    s.build(c);
    const hush = s.hush; s.hush = function (v: any, at: number, tau: number) { if (tau === 0.008 && v.end > at) stat.stolen++; hush.call(s, v, at, tau); };
    const from = new WeakMap(), voice = s.voice; s.voice = function (...a: any[]) { const l = a[5]; voice.apply(s, a); if (l[l.length - 1] && !from.has(l[l.length - 1])) from.set(l[l.length - 1], a[1]); };
    const list = cues.slice().sort((a, b) => a[0] - b[0]); let old = -1, mark = '';
    const frame = () => {
        const t = c.currentTime;
        while (list.length && list[0][0] <= t) list.shift()![1](s);
        const t0 = performance.now(); s.tick(); const d = performance.now() - t0;
        stat.time += d; stat.ticks++; stat.slow = Math.max(stat.slow, d);
        let v = 0, f = 0; for (const x of s.band) if (x.end > t) v++; for (const x of s.fx) if (x.end > t) f++;
        stat.voices = Math.max(stat.voices, v); stat.sounding = Math.max(stat.sounding, s.band.concat(s.fx).filter((x: any) => x.end > t && from.get(x) <= t).length); stat.fx = Math.max(stat.fx, f); stat.mb = Math.max(stat.mb, bankSize(s));
        const m = `${s.level}${s.th.name}`; if (s.level !== old || m !== mark) { stat.levels.push([+t.toFixed(2), m, +s.next.toFixed(2), s.n]); old = s.level; mark = m; }
    };
    const q = 128 / sr; let last = -1;
    for (let i = 0; ; i++) { const k = Math.round(i / fps / q); if (k * q >= seconds - q) break; if (k === last) continue; last = k; const at = k * q; if (at === 0) continue; c.suspend(at).then(() => { frame(); c.resume(); }); }
    frame();
    const buf: AudioBuffer = await c.startRendering();
    return { buf, stat: { ...stat, perTick: stat.time / stat.ticks, live: s.band.length + s.fx.length } };
}
const send = async (name: string, buf: AudioBuffer, info: any) => {
    const n = buf.numberOfChannels, d = new Float32Array(buf.length * n); for (let c = 0; c < n; c++) { const x = buf.getChannelData(c); for (let i = 0; i < x.length; i++) d[i * n + c] = x[i]; }
    await fetch(`/save?name=${name}&ch=${n}&sr=${buf.sampleRate}&info=${encodeURIComponent(JSON.stringify(info))}`, { method: 'POST', body: d });
};
const g = globalThis as any;
g.heist = {};
g.job = {
    async menu(sec = 60) { const s = make(); s.scene = 'menu'; const most = await fillBank(s), r = await render(s, sec, []); await send('menu', r.buf, r.stat); return JSON.stringify({ most, ...r.stat }); },
    /** 'calm' plays the opening, 'chase' goes suspicious, then chase, then calms down. */
    async chapter(n: number, kind: string, sec = 40, boss = false) {
        const s = make(); s.scene = 'game'; s.playing = true; s.chapter = n; s.boss = boss; await fillBank(s);
        const cues: Cue[] = kind === 'chase' ? [[5, (x) => (x.tension = 1)], [11, (x) => { x.tension = 2; x.play('spotted'); }], [sec - 8, (x) => (x.tension = 1)], [sec - 5, (x) => (x.tension = 0)]] : kind === 'hot' ? [[0, (x) => (x.tension = 2)]] : [];
        const r = await render(s, sec, cues); await send(`ch${n}-${kind}${boss ? '-boss' : ''}`, r.buf, r.stat); return JSON.stringify(r.stat);
    },
    /** One kind of part at a time, to judge the balance. */
    async stems(n: number, level: number) {
        for (const kinds of ['lh', 'b', 'ca', 'd']) { const s = make(); s.scene = n === 11 ? 'menu' : 'game'; s.playing = n < 11; s.chapter = n; s.tension = level; await fillBank(s); const f = s.note; s.note = function (x: any, ...a: any[]) { if (kinds.includes(x.k)) f.call(s, x, ...a); }; s.n = 8; if (n === 11 || level) s.drum = () => undefined; const r = await render(s, 24, [[0.01, (x) => (x.n = 8)]]); await send(`stem${n}-${level}-${kinds}`, r.buf, r.stat); }
    },
    async effects() {
        const s = make(); s.music = false; s.scene = 'game'; await fillBank(s);
        const names = 'tap click page typing swoosh start step step step glasssoft glass dash hide door vent switch dial beep saw unlock lock key coin coin coin coin coin pickup steal lift drop drill drill jam fix unlockbig jackpot throw clink dart decoy smoke emp cloak shield huh spotted lost radio bark whistle friend free spot alarm zap taser charge charge2 slam scan snipe flashthrow flash hurt boss ko perfect style style style star star star badge buy deny win busted fail'.split(' ');
        const len: Record<string, number> = { step: 0.3, coin: 0.16, style: 0.4, star: 0.55, drill: 0.45, tap: 0.4, click: 0.4, typing: 0.4 }; let t = 0.3; const cues: Cue[] = [], marks: any[] = [];
        for (const n of names) { cues.push([t, (x) => x.play(n)]); marks.push([n, +t.toFixed(2)]); const c = s.bank.get(`f:${n}:0`); t += len[n] || c.data.length / c.rate + 0.45; }
        const r = await render(s, t + 1, cues); await send('effects', r.buf, { ...r.stat, marks }); return JSON.stringify(r.stat);
    },
    /** A whole play session: every scene and chapter, random tension and effects. */
    async session(minutes = 10) {
        const s = make(), cues: Cue[] = [], all = 'step step step step coin pickup huh spotted dash door dial bark radio alarm ko charge smoke perfect style nosuchname'.split(' '); let ch = 0;
        await fillBank(s);
        for (let t = 0; t < minutes * 60; t += 0.23) cues.push([t, (x) => { x.play(all[Math.floor(Math.random() * all.length)], Math.random()); if (Math.random() < 0.02) x.tension = Math.floor(Math.random() * 3); }]);
        for (let t = 0; t < minutes * 60; t += 50) { const n = ch++ % 11; cues.push([t + 3, (x) => { x.scene = 'game'; x.playing = true; x.chapter = n; x.boss = n % 3 === 0; }], [t + 40, (x) => { x.scene = 'result'; x.playing = false; x.tension = 0; }], [t + 46, (x) => (x.scene = 'menu')]); }
        const r = await render(s, minutes * 60, cues, 24000, 1); return JSON.stringify({ ...r.stat, levels: r.stat.levels.length });
    },
    /** Fire everything at once: nothing may clip, voices stay capped. */
    async stress() {
        const s = make(); s.scene = 'game'; s.playing = true; s.chapter = 10; s.tension = 2; s.boss = true; await fillBank(s); const names = 'spotted alarm charge2 slam boss flash snipe win emp jackpot whistle hurt scan jam zap ko coin star perfect dash glass radio bark unlockbig'.split(' '), cues: Cue[] = [];
        for (let t = 1; t < 7; t += 0.1) for (const n of names) cues.push([t, (x) => x.play(n)]);
        const r = await render(s, 9, cues); await send('stress', r.buf, r.stat); return JSON.stringify(r.stat);
    },
    /** A real context: unlock, stall, interruption, no Web Audio at all. */
    async live() {
        const out: any = {}, s: any = new Sound(); s.scene = 'game'; s.playing = true; s.chapter = 1; await fillBank(s); s.unlock(); await sleep(200);
        out.state = s.ctx.state; for (let i = 0; i < 40; i++) { s.tick(); await sleep(16); } out.running = s.band.length; out.time = s.ctx.currentTime;
        const n0 = s.band.length; await sleep(3000); const b = s.next; s.tick(); out.stall = { behind: +(s.ctx.currentTime - b).toFixed(2), added: s.band.length - n0, next: +(s.next - s.ctx.currentTime).toFixed(2) };
        await s.ctx.suspend(); const t0 = s.ctx.currentTime; s.tick(); s.play('spotted'); await sleep(300); out.frozen = s.ctx.currentTime - t0; s.unlock(); await sleep(200); out.back = s.ctx.state;
        const old = s.ctx; s.stuck = 99; s.unlock(); await sleep(150); out.rebuilt = s.ctx !== old && old.state; for (let i = 0; i < 30; i++) { s.tick(); s.play('coin'); await sleep(16); } out.after = [s.ctx.state, s.band.length, s.fx.length];
        const A = g.AudioContext; g.AudioContext = undefined; const m: any = new Sound(); m.unlock(); m.tick(); m.play('coin'); out.none = m.ctx === null; g.AudioContext = function () { throw new Error('no'); }; const e: any = new Sound(); e.unlock(); e.tick(); e.play('coin'); out.throws = e.ctx === null; g.AudioContext = A;
        for (const n of ['nosuch', 'constructor', 'toString', '__proto__']) s.play(n);
        return JSON.stringify(out);
    },
};
