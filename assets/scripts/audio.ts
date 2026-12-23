// All sound is synthesised, so there are no audio files to download.
// Uses Web Audio; on native builds without it the game simply stays silent.
type Ctx = AudioContext;

export class Sound {
    sound = true;
    music = true;
    /** 0 calm, 1 suspicious, 2 chase or alarm. */
    tension = 0;
    playing = false;
    private ctx: Ctx | null = null;
    private out: GainNode | null = null;
    private mus: GainNode | null = null;
    private noiseBuf: AudioBuffer | null = null;
    private next = 0;
    private beat = 0;
    private last: Record<string, number> = {};

    constructor() {
        const g = globalThis as any;
        if (typeof g.addEventListener !== 'function') return;
        // Mobile browsers only allow audio after a real touch.
        for (const e of ['touchend', 'pointerup', 'keydown', 'mousedown']) g.addEventListener(e, () => this.unlock(), { passive: true, capture: true });
        if (g.document) g.document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (g.document.hidden) this.ctx.suspend(); else this.ctx.resume(); });
    }

    private unlock() {
        const g = globalThis as any;
        if (!this.ctx) {
            const C = g.AudioContext || g.webkitAudioContext;
            if (!C) return;
            try {
                const ctx: Ctx = (this.ctx = new C());
                const out = (this.out = ctx.createGain());
                out.gain.value = 0.5;
                const comp = ctx.createDynamicsCompressor();
                out.connect(comp);
                comp.connect(ctx.destination);
                const mus = (this.mus = ctx.createGain());
                mus.gain.value = 0.5;
                mus.connect(out);
                const buf = (this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate));
                const d = buf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
                this.next = ctx.currentTime + 0.1;
            } catch (e) { this.ctx = null; return; }
        }
        const ctx = this.ctx;
        if (ctx!.state !== 'running') { const p = ctx!.resume(); if (p && p.catch) p.catch(() => undefined); }
    }

    private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0, dest: GainNode | null = this.out, cut = 0) {
        const c = this.ctx;
        if (!c || !dest) return;
        const t = Math.max(c.currentTime, at || c.currentTime), o = c.createOscillator(), g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.3));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); f.connect(g); } else o.connect(g);
        g.connect(dest);
        o.start(t);
        o.stop(t + dur + 0.02);
    }

    private hiss(freq: number, q: number, dur: number, vol: number, at = 0, dest: GainNode | null = this.out, type: BiquadFilterType = 'bandpass') {
        const c = this.ctx;
        if (!c || !dest || !this.noiseBuf) return;
        const t = Math.max(c.currentTime, at || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = this.noiseBuf;
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g); g.connect(dest);
        s.start(t, Math.random() * 0.5, dur + 0.02);
    }

    play(name: string, vol = 1) {
        const c = this.ctx;
        if (!this.sound || !c || c.state !== 'running' || vol < 0.03) return;
        const now = c.currentTime;
        if (now - (this.last[name] || 0) < 0.045) return;
        this.last[name] = now;
        const v = vol, T = (ty: OscillatorType, a: number, b: number, d: number, g: number, at = 0) => this.tone(ty, a, b, d, g * v, now + at), H = (f: number, q: number, d: number, g: number, at = 0) => this.hiss(f, q, d, g * v, now + at);
        switch (name) {
        case 'step': H(300 + Math.random() * 120, 1.4, 0.07, 0.35); break;
        case 'glass': H(4200, 3, 0.2, 0.6); T('triangle', 2600, 1900, 0.12, 0.15); break;
        case 'glasssoft': H(4600, 5, 0.09, 0.2); break;
        case 'dash': H(900, 0.8, 0.22, 0.5); T('sine', 220, 520, 0.16, 0.12); break;
        case 'door': H(240, 2, 0.16, 0.4); T('square', 90, 70, 0.08, 0.05); break;
        case 'coin': T('square', 988, 988, 0.07, 0.1); T('square', 1319, 1319, 0.22, 0.1, 0.07); break;
        case 'pickup': [523, 659, 784].forEach((f, i) => T('triangle', f, f, 0.14, 0.25, i * 0.06)); break;
        case 'clink': T('triangle', 2100, 2000, 0.3, 0.3); T('sine', 3150, 3100, 0.2, 0.12, 0.05); break;
        case 'throw': H(1400, 0.7, 0.14, 0.25); break;
        case 'huh': T('triangle', 330, 440, 0.14, 0.28); break;
        case 'spotted': T('sawtooth', 440, 440, 0.09, 0.28); T('sawtooth', 622, 622, 0.28, 0.3, 0.09); break;
        case 'bark': [0, 0.16].forEach((t) => { T('sawtooth', 330, 140, 0.1, 0.4, t); H(900, 1, 0.08, 0.35, t); }); break;
        case 'lost': T('triangle', 440, 300, 0.25, 0.2); break;
        case 'alarm': for (let i = 0; i < 5; i++) { T('square', 740, 740, 0.17, 0.16, i * 0.4); T('square', 554, 554, 0.17, 0.16, i * 0.4 + 0.2); } break;
        case 'radio': H(2400, 6, 0.3, 0.35); T('square', 1200, 1200, 0.05, 0.08, 0.3); break;
        case 'zap': T('sawtooth', 1600, 120, 0.25, 0.3); H(3000, 1, 0.2, 0.3); break;
        case 'taser': T('sawtooth', 1800, 300, 0.2, 0.25); H(5000, 1, 0.12, 0.3); break;
        case 'charge': T('sawtooth', 300, 1100, 0.55, 0.12); break;
        case 'dial': H(2600, 7, 0.035, 0.5); break;
        case 'beep': T('square', 1240, 1240, 0.05, 0.08); break;
        case 'saw': H(1900, 3, 0.09, 0.22); break;
        case 'unlock': T('triangle', 660, 660, 0.09, 0.3); T('triangle', 990, 990, 0.24, 0.3, 0.09); H(500, 2, 0.12, 0.4); break;
        case 'deny': T('square', 180, 150, 0.16, 0.14); break;
        case 'hide': H(420, 1, 0.2, 0.4); break;
        case 'vent': H(700, 1.5, 0.35, 0.4); T('sine', 140, 90, 0.3, 0.3); break;
        case 'switch': H(1800, 4, 0.04, 0.6); break;
        case 'ko': T('sine', 190, 50, 0.22, 0.7); H(500, 1, 0.1, 0.5); break;
        case 'dart': H(3200, 2, 0.1, 0.4); T('sine', 900, 300, 0.12, 0.2); break;
        case 'emp': T('sawtooth', 90, 900, 0.18, 0.25); T('sine', 900, 40, 0.6, 0.5, 0.16); break;
        case 'smoke': H(600, 0.5, 0.7, 0.6); break;
        case 'hurt': T('sawtooth', 260, 70, 0.3, 0.5); H(700, 0.7, 0.2, 0.6); break;
        case 'shield': T('triangle', 500, 1400, 0.25, 0.35); break;
        case 'jackpot': [523, 659, 784, 1047, 1319].forEach((f, i) => { T('square', f, f, 0.16, 0.1, i * 0.08); T('triangle', f, f, 0.3, 0.2, i * 0.08); }); break;
        case 'win': [392, 523, 659, 784, 1047].forEach((f, i) => T('triangle', f, f, 0.4, 0.28, i * 0.11)); break;
        case 'busted': [392, 330, 262, 196].forEach((f, i) => T('sawtooth', f, f * 0.97, 0.38, 0.22, i * 0.2)); break;
        case 'tap': T('triangle', 700, 900, 0.05, 0.2); break;
        case 'buy': T('square', 784, 784, 0.06, 0.1); T('square', 1175, 1175, 0.16, 0.1, 0.06); break;
        }
    }

    /** Schedules the sneaky walking bass a little ahead of time. Call every frame. */
    tick() {
        const c = this.ctx;
        if (!c || !this.mus || c.state !== 'running') return;
        if (!this.music) { this.next = c.currentTime + 0.05; return; }
        if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
        const hot = this.playing && this.tension >= 2, warm = this.playing && this.tension >= 1;
        const len = 60 / (hot ? 152 : 104) / 2;
        const bass = [40, 0, 43, 0, 45, 0, 46, 45, 40, 0, 43, 0, 38, 0, 39, 0, 40, 0, 47, 0, 45, 0, 43, 0, 45, 46, 47, 0, 38, 0, 39, 0];
        const lead = [0, 0, 0, 64, 0, 0, 67, 0, 0, 0, 0, 0, 70, 69, 0, 0, 0, 0, 0, 64, 0, 0, 62, 0, 0, 0, 0, 0, 0, 59, 0, 0];
        while (this.next < c.currentTime + 0.18) {
            const i = this.beat % 32, t = this.next, swing = i % 2 && !hot ? len * 0.28 : 0, f = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
            if (hot) {
                this.tone('sawtooth', f([40, 40, 43, 40, 46, 45, 43, 38][i % 8]), f(40), len * 0.8, 0.2, t, this.mus, 700);
                this.hiss(7000, 1, 0.04, 0.16, t, this.mus, 'highpass');
                if (i % 2 === 0) this.tone('sine', 120, 45, 0.12, 0.6, t, this.mus);
                if (i % 8 === 4) this.hiss(1800, 0.8, 0.12, 0.35, t, this.mus);
            } else {
                if (bass[i]) this.tone('triangle', f(bass[i]), f(bass[i]), len * 1.5, 0.5, t + swing, this.mus, 500);
                if (i % 4 === 2) this.hiss(6000, 2, 0.05, 0.1, t, this.mus);
                if (i % 2 && warm) this.hiss(8000, 2, 0.03, 0.12, t + swing, this.mus);
                if (lead[i] && this.beat % 64 >= 32) this.tone('sine', f(lead[i]), f(lead[i]), len * 2.2, 0.12, t + swing, this.mus);
            }
            this.next += len;
            this.beat++;
        }
    }
}
