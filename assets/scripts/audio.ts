// All sound is synthesised, so there are no audio files to download.
// audio/synth.ts computes samples, audio/score.ts writes the music, audio/sfx.ts holds the effects; this file mixes and schedules.
// Uses Web Audio; on native builds without it the game simply stays silent.
import { CRISP, DRUM, INST, Render, TONAL, hz } from './audio/synth';
import { Note, THEMES, Theme, bar, needs } from './audio/score';
import { FX } from './audio/sfx';

interface Voice { s: AudioBufferSourceNode; g: GainNode; at: number; end: number; keep: boolean }
/** Rendered sound: plain samples first, wrapped in a buffer when first played. */
interface Clip { data: Float32Array | null; rate: number; buf: AudioBuffer | null; size: number }

/** Seconds of music scheduled ahead; also how late a frame may be. */
const AHEAD = 0.22, MUSIC_VOICES = 32, FX_VOICES = 14, ZONE = 4, BANK = 17e6;
const FIRST = ['tap', 'click', 'swoosh', 'typing'], SOON = ['start', 'step', 'dash', 'spotted', 'huh', 'coin', 'pickup', 'hide', 'door', 'alarm', 'dial', 'beep', 'unlock', 'ko', 'bark', 'hurt', 'perfect', 'style', 'lost', 'saw', 'switch', 'win', 'busted'];
/** Balance of the parts: tune, second voice, bass, arpeggios, chords, drums. */
const PART: Record<string, number> = { l: 3, h: 2.4, b: 0.74, a: 2, c: 1.9, d: 1.15 };
const clock = () => { const p = (globalThis as any).performance; return p ? p.now() : Date.now(); };
const MENU = THEMES[11];

export class Sound {
    sound = true;
    music = true;
    /** 0 calm, 1 suspicious, 2 chase or alarm. */
    tension = 0;
    playing = false;
    scene: 'menu' | 'game' | 'result' = 'menu';
    /** 0 is the night run, 1 to 10 the campaign chapters. */
    chapter = 0;
    boss = false;
    private ctx: AudioContext | null = null;
    private able = false;
    // Mixer: voice -> channel -> duck -> tone -> limiter, with one shared reverb.
    private out: AudioNode | null = null;
    private room: AudioNode | null = null;
    private duck: GainNode | null = null;
    private tone: BiquadFilterNode | null = null;
    private bus: GainNode | null = null;
    private chan: Record<string, AudioNode> = {};
    private band: Voice[] = [];
    private fx: Voice[] = [];
    // Sample bank and the work queue that fills it.
    private bank = new Map<string, Clip>();
    private jobs = new Map<string, Render>();
    private todo: string[] = [];
    private wait: { name: string; vol: number; till: number } | null = null;
    // Musical position.
    private th: Theme | null = null;
    private spot = new Map<Theme, number>();
    private n = 0;
    private beat = 0;
    private next = 0;
    private bpm = 100;
    private level = 0;
    private bars: Note[][] = [];
    private barBoss = false;
    private look = '';
    private last: Record<string, number> = {};
    private rung: Record<string, number> = {};
    private duckTill = 0;
    private duckTo = 1;
    private seen = -1;
    private stuck = 0;
    private tries = 0;

    constructor() {
        const g = globalThis as any;
        this.able = !!(g.AudioContext || g.webkitAudioContext);
        if (typeof g.addEventListener !== 'function') return;
        // Mobile browsers only allow audio after a real touch.
        for (const e of ['touchend', 'pointerup', 'keydown', 'mousedown']) g.addEventListener(e, () => this.unlock(), { passive: true, capture: true });
        const wake = () => { if (!this.ctx) return; if (g.document && g.document.hidden) this.quiet(this.ctx.suspend()); else if (this.ctx.state !== 'running') this.quiet(this.ctx.resume()); };
        if (g.document) g.document.addEventListener('visibilitychange', wake);
        g.addEventListener('pageshow', wake);
    }

    private quiet(p: any) { if (p && p.catch) p.catch(() => undefined); }

    private unlock() {
        const g = globalThis as any;
        // iOS can leave a context 'interrupted' for good after a call, or 'running' with a frozen clock. Then start afresh.
        if (this.ctx && (this.stuck > 60 || this.tries > 3)) { try { this.quiet(this.ctx.close()); } catch (e) { /* already closed */ } this.ctx = null; }
        if (!this.ctx) {
            const C = g.AudioContext || g.webkitAudioContext;
            if (!C) return;
            try { this.build(new C()); } catch (e) { this.ctx = null; this.able = false; return; }
        }
        if (this.ctx!.state !== 'running') { this.tries++; this.quiet(this.ctx!.resume()); }
    }

    private build(ctx: AudioContext) {
        this.ctx = ctx;
        this.chan = {}; this.band = []; this.fx = []; this.look = ''; this.th = null; this.last = {}; this.stuck = this.tries = 0; this.seen = -1; this.duckTill = 0; this.gainTo = 0.58;
        const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
        // A fast compressor does the limiting; the curve behind it makes clipping impossible.
        const clip = ctx.createWaveShaper(), curve = new Float32Array(1025);
        for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.2 * Math.tanh((a - 0.75) / 0.2)); }
        clip.curve = curve; clip.connect(ctx.destination);
        const lim = ctx.createDynamicsCompressor();
        lim.threshold.value = -9; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16;
        lim.connect(clip);
        const out = (this.out = gain(0.82, lim));
        // One small dark room for everything.
        const rev = ctx.createConvolver(), len = Math.round(ctx.sampleRate * 0.95), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = ir.getChannelData(c); let l = 0;
            for (let i = 0; i < len; i++) { const t = i / len, k = 0.5 - 0.42 * t; l += k * (Math.random() * 2 - 1 - l); d[i] = i < 300 ? 0 : l * Math.exp(-5.5 * t); }
            for (const [ms, v] of [[13, 0.5], [21, -0.4], [34, 0.3], [47, -0.22]]) d[Math.round((ms + c * 3.1) * ctx.sampleRate / 1000)] += v;
        }
        rev.buffer = ir; rev.connect(gain(0.9, out));
        this.room = rev;
        this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 16000; this.tone.Q.value = 0.4; this.tone.connect(out);
        this.duck = gain(1, this.tone);
        this.bus = gain(0.58, this.duck);
        this.next = ctx.currentTime + 0.1;
    }

    /** A fixed strip per instrument: level, place in the stereo field, share of reverb. */
    private strip(name: string, pan: number, wet: number, to: AudioNode): AudioNode {
        const had = this.chan[name];
        if (had) return had;
        const c = this.ctx!, g = c.createGain(), send = c.createGain();
        send.gain.value = wet;
        if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to);
        g.connect(send); send.connect(this.room!);
        return (this.chan[name] = g);
    }

    // ------------------------------------------------------------ sample bank
    private render(key: string): Render {
        const [kind, name, i] = key.split(':');
        if (kind === 'i') { const t = INST[name]; return new Render(TONAL, () => [{ at: 0, dur: t.dur, g: t.g(hz(t.lo + ZONE / 2 + +i * ZONE)) }], 0.2, t.dur); }
        if (kind === 'd') return new Render(CRISP, DRUM[name].p, 0.2);
        return new Render(CRISP, FX[name].make, FX[name].v);
    }
    private keys(name: string): string[] {
        if (DRUM[name]) return ['d:' + name];
        const t = INST[name], out: string[] = [];
        for (let i = 0; t.lo + i * ZONE < t.hi; i++) out.push(`i:${name}:${i}`);
        return out;
    }
    private takes(name: string): string[] { return Array.from({ length: FX[name].n }, (_, i) => `f:${name}:${i}`); }

    /** Orders the work: first taps, then the music at hand, common effects, the chase, the rest. */
    private plan() {
        const fx = (l: string[]) => l.reduce<string[]>((o, n) => o.concat(this.takes(n)), []), th = this.th, ins = th && this.music ? needs(th, this.boss) : [], calm = th ? th.calm.length + 3 : 0;
        const mus = (l: string[]) => l.reduce<string[]>((o, n) => o.concat(this.keys(n)), []);
        // Instruments of an earlier theme stay only while there is room for everything the new one needs.
        let room = BANK - mus(ins).reduce((s, k) => s + (this.bank.has(k) ? 0 : INST[k.split(':')[1]] ? INST[k.split(':')[1]].dur * TONAL * 4 : 4e4), 0);
        this.bank.forEach((c, k) => { if (k[0] !== 'f') room -= c.size; });
        for (const k of Array.from(this.bank.keys())) if (room < 0 && k[0] === 'i' && !ins.includes(k.split(':')[1])) { room += this.bank.get(k)!.size; this.bank.delete(k); }
        const all = [...fx(FIRST), ...mus(ins.slice(0, calm)), ...fx(SOON), ...mus(ins.slice(calm)), ...fx(Object.keys(FX))];
        this.todo = all.filter((k, i) => !this.bank.has(k) && all.indexOf(k) === i);
        for (const k of Array.from(this.jobs.keys())) if (!this.todo.includes(k)) this.jobs.delete(k);
    }

    /** Renders queued sounds for at most `ms`. */
    private work(ms: number, only = '') {
        const end = clock() + ms, over = () => clock() > end;
        while (this.todo.length || only) {
            const k = only || this.todo[0];
            let j = this.jobs.get(k);
            if (!j) this.jobs.set(k, (j = this.render(k)));
            if (!j.work(over)) return false;
            this.bank.set(k, { data: j.data, rate: j.rate, buf: null, size: j.data.length * 4 });
            this.jobs.delete(k);
            const i = this.todo.indexOf(k); if (i >= 0) this.todo.splice(i, 1);
            if (only || over()) return true;
        }
        return true;
    }

    private voice(key: string, at: number, rate: number, vol: number, to: AudioNode, list: Voice[], cap: number, dur = 0, rel = 0, keep = false) {
        const c = this.ctx!, clip = this.bank.get(key);
        if (!clip) return;
        if (!clip.buf) { clip.buf = c.createBuffer(1, clip.data!.length, clip.rate); clip.buf.getChannelData(0).set(clip.data!); clip.data = null; }
        const s = c.createBufferSource(), g = c.createGain(), full = clip.buf.duration / rate, end = dur && dur + rel * 6 < full ? dur + rel * 6 : full;
        s.buffer = clip.buf; s.playbackRate.value = rate; g.gain.value = vol;
        if (end < full) g.gain.setTargetAtTime(0, at + dur, rel);
        s.connect(g); g.connect(to);
        s.onended = () => { s.disconnect(); g.disconnect(); };
        s.start(at); s.stop(at + end);
        // Too many at the moment this one starts: the oldest makes room.
        let n = 0, first: Voice | null = null, old: Voice | null = null;
        for (const v of list) if (v.at <= at && v.end > at) { n++; first = first || v; if (!v.keep) old = old || v; }
        if (n >= cap) this.hush((old || first)!, at, 0.008);
        list.push({ s, g, at, end: at + end, keep });
    }
    private hush(v: Voice, at: number, tau: number) {
        if (v.end <= at) return;
        v.g.gain.cancelScheduledValues(at); v.g.gain.setTargetAtTime(0, at, tau);
        v.s.stop(Math.min(v.end, at + tau * 7)); v.end = Math.min(v.end, Math.max(at, v.at) + (tau < 0.01 ? 0 : tau * 7));
    }

    // ------------------------------------------------------------ effects
    play(name: string, vol = 1) {
        const c = this.ctx, f = Object.prototype.hasOwnProperty.call(FX, name) ? FX[name] : null;
        if (!f || !this.sound || !c || !this.live() || !(vol >= 0.03)) return;
        const now = c.currentTime, gap = now - (this.last[name] === undefined ? -9 : this.last[name]);
        if (gap < 0.045) return;
        const ready = this.takes(name).filter((k) => this.bank.has(k));
        if (!ready.length) {
            // Not rendered yet (first seconds only): short ones are done on the spot, long ones follow as soon as they are ready.
            const k = `f:${name}:0`;
            if (!this.work(9, k)) { this.todo = [k, ...this.todo.filter((x) => x !== k)]; this.wait = { name, vol, till: now + 0.25 }; return; }
            ready.push(k);
        }
        this.last[name] = now;
        let semi = 0;
        if (f.ladder) { const r = gap < f.streak! ? Math.min(f.ladder.length - 1, (this.rung[name] || 0) + 1) : 0; this.rung[name] = r; semi = f.ladder[r]; }
        if (f.tuned && this.th) semi += this.th.key;
        const rate = Math.pow(2, semi / 12) * (1 + (Math.random() * 2 - 1) * f.vary), v = Math.min(1, vol) * (f.vary ? 0.92 + Math.random() * 0.12 : 1);
        this.voice(ready[Math.floor(Math.random() * ready.length)], now, rate, v, this.strip('fx' + f.wet, 0, f.wet, this.out!), this.fx, FX_VOICES, 0, 0, f.danger);
        if (f.duck < 1 && vol > 0.25 && (now > this.duckTill || f.duck <= this.duckTo)) {
            const g = this.duck!.gain, to = 1 - (1 - f.duck) * Math.min(1, vol);
            g.cancelScheduledValues(now); g.setTargetAtTime(to, now, 0.025); g.setTargetAtTime(1, now + f.hold, 0.28);
            this.duckTo = f.duck; this.duckTill = now + f.hold;
        }
    }

    // ------------------------------------------------------------ music
    private live() { return this.ctx!.state === 'running'; }

    /** Prepares sounds and schedules the music a little ahead of time. Call every frame. */
    tick() {
        if (!this.able) return;
        const c = this.ctx, scene = this.scene === 'result' ? 'result' : this.scene === 'game' || this.playing ? 'game' : 'menu';
        const th = scene === 'menu' ? MENU : THEMES[Math.max(0, Math.min(10, this.chapter | 0))], look = `${th.name}${scene}${this.boss && scene === 'game'}${this.music}`;
        if (look !== this.look) this.change(th, scene, look);
        if (this.todo.length) this.work(c && this.th && this.ready() ? 2 : 4);
        if (!c || !this.live()) return;
        const now = c.currentTime;
        if (now === this.seen) this.stuck++; else { this.stuck = 0; this.tries = 0; this.seen = now; }
        if (this.fx.length && this.fx[0].end < now) this.fx = this.fx.filter((v) => v.end >= now);
        if (this.band.length && this.band[0].end < now) this.band = this.band.filter((v) => v.end >= now);
        if (this.wait) { const w = this.wait; if (now > w.till) this.wait = null; else if (this.bank.has(`f:${w.name}:0`)) { this.wait = null; this.play(w.name, w.vol); } }
        if (!this.music) return;
        const calm = scene === 'game' && !this.playing;
        const g = calm ? 0.26 : scene === 'result' ? 0.38 : 0.58;
        if (this.gainTo !== g) { this.gainTo = g; this.bus!.gain.setTargetAtTime(g, now, 0.12); this.tone!.frequency.setTargetAtTime(calm ? 900 : 16000, now, 0.12); }
        if (!this.ready()) { this.next = Math.max(this.next, now + 0.06); return; }
        // After a pause or a stall carry on from here instead of catching up.
        if (this.next < now - 0.02) this.next = now + 0.05;
        while (this.next < now + AHEAD) this.step(scene === 'result' ? 3 : calm || scene === 'menu' ? 0 : Math.max(0, Math.min(2, this.tension | 0)));
    }
    private gainTo = 0.58;

    /** Bass and drums are enough to begin; the others join as they get ready. */
    private ready() { return this.has(this.th!.calm.find((l) => l[1] === 'b' || l[1] === 'w')![0]) && this.th!.calm.every((l) => l[1] !== 'd' || this.has(l[0])); }
    private has(name: string) { return this.bank.has(DRUM[name] ? 'd:' + name : `i:${name}:${Math.ceil((INST[name].hi - INST[name].lo) / ZONE) - 1}`); }

    private change(th: Theme, scene: string, look: string) {
        const c = this.ctx, now = c ? c.currentTime : 0, same = this.th === th, was = this.look;
        this.look = look;
        // Resume a theme at its next section, so that a quick retry never replays the same opening.
        if (this.th) this.spot.set(this.th, Math.ceil((this.n + 1) / 8) * 8);
        this.th = th;
        this.plan();
        if (!c || !this.music) { this.band.forEach((v) => this.hush(v, now, 0.05)); this.band = []; return; }
        if (same && was.includes('game') && scene === 'game' && was.includes('true') === look.includes('true')) return;
        this.band.forEach((v) => this.hush(v, now, 0.09));
        this.n = this.spot.get(th) || 0; this.beat = 0; this.bars = []; this.level = scene === 'result' ? 3 : 0; this.bpm = th.bpm;
        this.next = now + (scene === 'result' ? 2.6 : 0.3);
    }

    /** Schedules one beat. Tension rises on the next beat and falls on the next bar. */
    private step(want: number) {
        const th = this.th!, t = this.next, up = want > this.level && want < 3;
        if (this.beat === 0) { this.bars = []; this.barBoss = this.boss && want < 3; }
        let from = -1;
        if (want !== this.level && (up || this.beat === 0 || want === 3)) {
            from = this.level; this.level = want;
            this.band.forEach((v) => this.hush(v, t, up ? 0.07 : 0.2));
            this.band = this.band.filter((v) => v.end > t - AHEAD);
            if (want === 2) { this.drum('boom', t, 0.8); this.drum('crash', t, 0.8); } else if (want === 1) this.drum('boom', t, 0.45); else if (want === 0 && from === 2) this.drum('crash', t, 0.35);
        }
        const goal = th.bpm * (this.level === 2 ? th.fast : this.level === 1 ? 1.04 : 1) * (this.barBoss ? 1.05 : 1);
        this.bpm += (goal - this.bpm) * (goal > this.bpm ? 0.6 : 0.35);
        const len = 60 / this.bpm;
        for (const x of this.notes(this.level)) if (x.t >= this.beat && x.t < this.beat + 1) this.note(x, t, len, 1);
        // The old layer's chords overlap for one beat; both share the harmony.
        if (from >= 0 && from < 3) for (const x of this.notes(from)) if ((x.k === 'c' || x.k === 'a') && x.t >= this.beat && x.t < this.beat + 0.9) this.note(x, t, len, 0.45);
        this.next = t + len;
        if (++this.beat >= th.beats) { this.beat = 0; this.n++; }
    }
    private notes(level: number) { return this.bars[level] || (this.bars[level] = bar(this.th!, this.n, level, this.barBoss)); }
    private drum(name: string, t: number, v: number) { const d = DRUM[name]; this.voice('d:' + name, t, 1, v * d.v, this.strip(name, d.pan, d.wet, this.bus!), this.band, MUSIC_VOICES); }
    private note(x: Note, t: number, len: number, v: number) {
        const at = t + (x.t - this.beat) * len, d = DRUM[x.i];
        v *= PART[x.k] * this.th!.vol[this.level === 3 ? 0 : this.level];
        if (d) { this.voice('d:' + x.i, at, 0.97 + Math.random() * 0.06, x.v * d.v * v, this.strip(x.i, d.pan, d.wet, this.bus!), this.band, MUSIC_VOICES); return; }
        if (!this.has(x.i)) return;
        const s = INST[x.i], top = Math.ceil((s.hi - s.lo) / ZONE) - 1, z = Math.max(0, Math.min(top, Math.floor((x.m - s.lo) / ZONE)));
        this.voice(`i:${x.i}:${z}`, at, Math.pow(2, (x.m - s.lo - ZONE / 2 - z * ZONE) / 12), x.v * s.v * v, this.strip(x.i, s.pan, s.wet, this.bus!), this.band, MUSIC_VOICES, x.d * len, s.rel);
    }
}
