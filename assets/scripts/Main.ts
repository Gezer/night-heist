import { _decorator, Component, EventKeyboard, EventTouch, Input, input, KeyCode, Node, ResolutionPolicy, screen, sys, view } from 'cc';
import { Sound } from './audio';
import { ENEMIES, EnemyId, GADGETS, GADGET_IDS, MODS, PERKS, PerkId, Run, STAGES, UPGRADES, UPGRADE_IDS, makeContracts, newRun, offerPerks, themeOf } from './data';
import { Painter, child, mix } from './draw';
import { isHebrew, setLang, tr } from './i18n';
import { WorldView, heart } from './render';
import { Save, loadSave, store } from './save';
import { clamp, dist, hash, money, mulberry } from './util';
import { Input as WorldInput, World } from './world';

const { ccclass } = _decorator;

type Screen = 'title' | 'hideout' | 'help' | 'cops' | 'contracts' | 'game' | 'result' | 'perks' | 'shop' | 'over';
type Role = 'joy' | 'action' | 'dash' | 'gadget' | 'ui';
interface Finger { sx: number; sy: number; x: number; y: number; role: Role }

const INK = '#0c0e1a', PANEL = '#191d31', LINE = '#39406a', TXT = '#f2f0ff', DIM = '#9aa0c4', GOLD = '#ffd45e', RED = '#ff4a5a', MINT = '#7ff0b8', BLUE = '#7fc8ff';
const JOY = 92;

@ccclass('Main')
export class Main extends Component {
    private bg!: Painter;
    private stageNode!: Node;
    private hud!: Painter;
    private pop!: Painter;
    private save!: Save;
    private snd!: Sound;
    private scr: Screen = 'title';
    private run: Run | null = null;
    private world: World | null = null;
    private wv: WorldView | null = null;
    private paused = false;
    private fingers = new Map<number, Finger>();
    private keys: Record<number, boolean> = {};
    private tap: { x: number; y: number; sx: number; sy: number } | null = null;
    private press = { action: false, dash: false, gadget: false };
    private t = 0;
    private st = 0; // time on this screen
    private W = 1280; private H = 720;
    private L = 0; private R = 0; private T = 0; private B = 0; // safe area edges
    private portrait = false;
    private lastKey = '';
    private overT = 0;
    private overInfo = { won: false, rep: 0, score: 0, best: false };
    private toast = ''; private toastT = 0;
    private confirmNew = false;
    private mir = false; // menus run right to left

    onLoad() {
        this.save = loadSave();
        setLang(this.save.lang);
        this.snd = new Sound();
        this.snd.sound = this.save.sound;
        this.snd.music = this.save.music;
        this.bg = new Painter(this.node, 'background');
        this.stageNode = child(this.node, 'stage');
        this.hud = new Painter(this.node, 'hud');
        this.pop = new Painter(this.node, 'popup');
        input.on(Input.EventType.TOUCH_START, this.onStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onMove, this);
        input.on(Input.EventType.TOUCH_END, this.onEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        const doc = (globalThis as any).document;
        // Phone calls, app switches and tab changes must not get anyone arrested.
        if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', () => { if (doc.hidden) { this.fingers.clear(); this.keys = {}; if (this.scr === 'game') this.paused = true; } });
        this.layout();
    }

    private layout() {
        const s = screen.windowSize, key = Math.round(s.width) + 'x' + Math.round(s.height);
        if (key !== this.lastKey && s.width > 0) {
            this.lastKey = key;
            this.portrait = s.height > s.width;
            view.setDesignResolutionSize(720, 720, this.portrait ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.FIXED_HEIGHT);
            this.fingers.clear();
        }
        const v = view.getVisibleSize(), safe = sys.getSafeAreaRect(false);
        this.W = v.width;
        this.H = v.height;
        this.L = -v.width / 2 + Math.max(0, safe.x);
        this.R = -v.width / 2 + Math.min(v.width, safe.x + safe.width);
        this.B = -v.height / 2 + Math.max(0, safe.y);
        this.T = -v.height / 2 + Math.min(v.height, safe.y + safe.height);
        this.mir = isHebrew() && (this.scr !== 'game' || this.paused);
        this.hud.mirror = this.pop.mirror = this.mir;
        if (this.mir) { const l = this.L; this.L = -this.R; this.R = -l; }
    }

    // ------------------------------------------------------------ input
    private loc(e: EventTouch) { const p = e.touch!.getUILocation(); return { x: p.x - this.W / 2, y: p.y - this.H / 2 }; }

    private pads() {
        const s = this.save.lefty ? -1 : 1, x = s > 0 ? this.R : this.L, y = this.B;
        return { action: { x: x - s * 112, y: y + 122, r: 74 }, dash: { x: x - s * 252, y: y + 88, r: 54 }, gadget: { x: x - s * 92, y: y + 282, r: 56 }, cycle: { x: x - s * 206, y: y + 236, r: 38 } };
    }

    private onStart(e: EventTouch) {
        const p = this.loc(e), f: Finger = { sx: p.x, sy: p.y, x: p.x, y: p.y, role: 'ui' };
        if (this.scr === 'game' && !this.paused && this.world && !this.world.outcome) {
            const b = this.pads(), hit = (q: { x: number; y: number; r: number }) => dist(p.x, p.y, q.x, q.y) < q.r * 1.22;
            if (p.x > this.R - 96 && p.y > this.T - 96) f.role = 'ui';
            else if (hit(b.cycle)) { this.world.cycleGadget(); this.snd.play('tap'); f.role = 'ui'; f.sx = 9999; } else if (hit(b.action)) { f.role = 'action'; this.press.action = true; } else if (hit(b.gadget)) { f.role = 'gadget'; this.press.gadget = true; } else if (hit(b.dash)) { f.role = 'dash'; this.press.dash = true; } else if ((this.save.lefty ? p.x > -this.W * 0.06 : p.x < this.W * 0.06) && !this.joy()) f.role = 'joy';
        }
        this.fingers.set(e.touch!.getID(), f);
    }

    private onMove(e: EventTouch) {
        const f = this.fingers.get(e.touch!.getID());
        if (!f) return;
        const p = this.loc(e);
        f.x = p.x;
        f.y = p.y;
        if (f.role === 'joy') {
            // The base follows when the thumb drifts too far.
            const d = dist(f.x, f.y, f.sx, f.sy), max = JOY * 1.25;
            if (d > max) { f.sx = f.x - ((f.x - f.sx) / d) * max; f.sy = f.y - ((f.y - f.sy) / d) * max; }
        }
    }

    private onEnd(e: EventTouch) {
        const id = e.touch!.getID(), f = this.fingers.get(id);
        if (!f) return;
        const p = this.loc(e);
        if (f.role === 'ui') this.tap = { x: p.x, y: p.y, sx: f.sx, sy: f.sy };
        this.fingers.delete(id);
    }

    private onCancel(e: EventTouch) { this.fingers.delete(e.touch!.getID()); }

    private onKeyUp(e: EventKeyboard) { this.keys[e.keyCode] = false; }

    private onKeyDown(e: EventKeyboard) {
        const k = e.keyCode;
        if (this.keys[k]) return;
        this.keys[k] = true;
        if (this.scr !== 'game') return;
        if (k === KeyCode.ESCAPE || k === KeyCode.KEY_P) this.paused = !this.paused;
        if (k === KeyCode.SPACE || k === KeyCode.KEY_E) this.press.action = true;
        if (k === KeyCode.KEY_J || k === KeyCode.KEY_F) this.press.dash = true;
        if (k === KeyCode.KEY_K || k === KeyCode.KEY_Q) this.press.gadget = true;
        if (k === KeyCode.TAB && this.world) this.world.cycleGadget();
    }

    private joy(): Finger | null { let out: Finger | null = null; this.fingers.forEach((f) => { if (f.role === 'joy') out = f; }); return out; }
    private held(role: Role): boolean { let h = false; this.fingers.forEach((f) => { if (f.role === role) h = true; }); return h; }

    private readInput(): WorldInput {
        let mx = 0, my = 0;
        const j = this.joy(), k = this.keys;
        if (j) { mx = (j.x - j.sx) / JOY; my = (j.y - j.sy) / JOY; const l = Math.sqrt(mx * mx + my * my); if (l > 1) { mx /= l; my /= l; } }
        const kx = (k[KeyCode.KEY_D] || k[KeyCode.ARROW_RIGHT] ? 1 : 0) - (k[KeyCode.KEY_A] || k[KeyCode.ARROW_LEFT] ? 1 : 0), ky = (k[KeyCode.KEY_W] || k[KeyCode.ARROW_UP] ? 1 : 0) - (k[KeyCode.KEY_S] || k[KeyCode.ARROW_DOWN] ? 1 : 0);
        if (kx || ky) { const l = Math.sqrt(kx * kx + ky * ky), v = k[KeyCode.SHIFT_LEFT] || k[KeyCode.SHIFT_RIGHT] ? 0.58 : 1; mx = (kx / l) * v; my = (ky / l) * v; }
        const out = { mx, my, action: this.held('action') || !!k[KeyCode.SPACE] || !!k[KeyCode.KEY_E], actionDown: this.press.action, dash: this.press.dash, gadget: this.press.gadget };
        this.press.action = this.press.dash = this.press.gadget = false;
        return out;
    }

    private buzz(ms: number) { const n = (globalThis as any).navigator; if (this.save.sound && n && n.vibrate) try { n.vibrate(ms); } catch (e) { /* not supported */ } }

    // ------------------------------------------------------------ widgets
    private inRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

    /** Tappable area. Returns true once when released inside. */
    private hot(x: number, y: number, w: number, h: number): boolean {
        const r = { x: this.mir ? -x - w : x, y, w, h };
        if (this.tap && this.st > 0.18 && this.inRect(this.tap.x, this.tap.y, r) && this.inRect(this.tap.sx, this.tap.sy, r)) { this.tap = null; return true; }
        return false;
    }
    private pressed(x: number, y: number, w: number, h: number): boolean { let p = false; if (this.mir) x = -x - w; this.fingers.forEach((f) => { if (f.role === 'ui' && this.inRect(f.x, f.y, { x, y, w, h })) p = true; }); return p; }

    private button(g: Painter, label: string, cx: number, cy: number, w: number, h: number, color = GOLD, enabled = true, size = 28): boolean {
        const x = cx - w / 2, y = cy - h / 2, down = enabled && this.pressed(x, y, w, h), o = down ? -4 : 0;
        g.round(x, y - 7, w, h, 18, mix(color, '#000000', 0.55), enabled ? 1 : 0.3);
        g.round(x, y + o, w, h, 18, color, enabled ? 1 : 0.25);
        g.round(x + 5, y + h * 0.52 + o, w - 10, h * 0.42, 13, '#ffffff', enabled ? 0.16 : 0.04);
        g.text(label, cx, cy + o, size, enabled ? '#14121f' : DIM);
        const hit = this.hot(x, y, w, h);
        if (hit && !enabled) this.snd.play('deny');
        if (hit && enabled) this.snd.play('tap');
        return hit && enabled;
    }

    private panel(g: Painter, x: number, y: number, w: number, h: number, edge = LINE) { g.round(x, y - 6, w, h, 22, '#000000', 0.45); g.round(x, y, w, h, 22, PANEL, 0.97); g.frame(x, y, w, h, 22, 3, edge, 0.9); }

    /** Lays out n cards, side by side in landscape and stacked in portrait. */
    private cards(n: number, top: number, bottom: number, maxH: number) {
        const out: { x: number; y: number; w: number; h: number }[] = [], gap = 18;
        if (this.portrait) {
            const w = Math.min(660, this.R - this.L - 40), h = Math.min(maxH, (top - bottom - gap * (n - 1)) / n), total = h * n + gap * (n - 1), y0 = (top + bottom) / 2 + total / 2;
            for (let i = 0; i < n; i++) out.push({ x: -w / 2, y: y0 - h - i * (h + gap), w, h });
        } else {
            const w = Math.min(360, (this.R - this.L - 60 - gap * (n - 1)) / n), h = Math.min(400, top - bottom), total = w * n + gap * (n - 1);
            for (let i = 0; i < n; i++) out.push({ x: -total / 2 + i * (w + gap), y: (top + bottom) / 2 - h / 2, w, h });
        }
        return out;
    }

    private grid(n: number, top: number, bottom: number) {
        const cols = this.portrait ? 2 : 3, rows = Math.ceil(n / cols), gap = 14, w = Math.min(this.portrait ? 330 : 380, (this.R - this.L - 40 - gap * (cols - 1)) / cols), h = Math.min(this.portrait ? 230 : 190, (top - bottom - gap * (rows - 1)) / rows);
        const out: { x: number; y: number; w: number; h: number }[] = [], tw = w * cols + gap * (cols - 1), th = h * rows + gap * (rows - 1), y0 = (top + bottom) / 2 + th / 2;
        for (let i = 0; i < n; i++) out.push({ x: -tw / 2 + (i % cols) * (w + gap), y: y0 - h - Math.floor(i / cols) * (h + gap), w, h });
        return out;
    }

    private go(s: Screen) { this.scr = s; this.st = 0; this.tap = null; this.fingers.clear(); this.confirmNew = false; }
    private note(s: string) { this.toast = s; this.toastT = 2.2; }

    // ------------------------------------------------------------ run flow
    private today(): string { const d = new Date(), z = (n: number) => ('0' + n).slice(-2); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }

    private startRun(daily: boolean) {
        const day = this.today(), seed = daily ? hash(...day.split('-').map(Number), 77) : Math.floor(Math.random() * 0x7fffffff);
        const none = {} as Save['up'];
        UPGRADE_IDS.forEach((u) => (none[u] = 0));
        // Everyone plays the daily heist with the same kit, so scores can be compared.
        this.run = newRun(seed, daily ? none : this.save.up, daily ? day : '');
        this.save.runs++;
        this.openContracts();
    }

    private openContracts() {
        const r = this.run!;
        r.phase = 'contracts';
        r.offers = makeContracts(mulberry(hash(r.seed, r.stage, 11)), r.stage);
        this.save.run = r;
        store(this.save);
        this.go('contracts');
    }

    private startHeist(i: number) {
        const run = this.run!;
        this.world = new World(run.offers[i], run);
        if (this.wv) this.wv.destroy();
        this.wv = new WorldView(this.stageNode, this.world);
        this.paused = false;
        this.overT = 0;
        this.press.action = this.press.dash = this.press.gadget = false;
        this.go('game');
    }

    private closeWorld() { if (this.wv) { this.wv.destroy(); this.wv = null; } }

    private finishHeist() {
        const run = this.run!, w = this.world!, res = w.result();
        run.cash += res.total;
        run.earned += res.total;
        run.hp = w.p.hp;
        if (res.ghost) { run.ghosts++; if (run.perks.indexOf('wind') >= 0) run.hp = Math.min(run.maxHp, run.hp + 1); }
        run.stage++;
        run.healed = false;
        if (run.stage < STAGES) { const n = 3 + (run.daily ? 0 : this.save.up.choice); run.perkOffer = offerPerks(mulberry(hash(run.seed, run.stage, 23)), run, n); run.phase = 'perks'; this.save.run = run; } else this.save.run = null;
        store(this.save);
        this.go('result');
    }

    private endRun(won: boolean) {
        const run = this.run!, s = this.save;
        const rep = Math.round((run.stage * 3 + run.ghosts * 2 + run.earned / 900 + (won ? 25 : 0) + 1) * (1 + s.up.rep * 0.2));
        const best = run.earned > (run.daily ? s.daily[run.daily] || 0 : s.best);
        s.rep += rep;
        if (won) s.wins++;
        s.bestStage = Math.max(s.bestStage, run.stage);
        if (run.daily) s.daily = { [run.daily]: Math.max(run.earned, s.daily[run.daily] || 0) }; else s.best = Math.max(s.best, run.earned);
        s.run = null;
        store(s);
        this.overInfo = { won, rep, score: run.earned, best: best && run.earned > 0 };
        this.closeWorld();
        this.go('over');
    }

    private resume() {
        this.run = this.save.run!;
        this.go(this.run.phase);
    }

    private share() {
        const run = this.run!, g = globalThis as any, n = g.navigator;
        const url = g.location && /^https?:/.test(g.location.href) ? ' ' + g.location.href.split(/[?#]/)[0] : '';
        const text = tr(run.daily ? 'NIGHT HEIST daily {0}: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!' : 'NIGHT HEIST: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!', run.daily, money(run.earned), run.stage, STAGES, run.ghosts) + url;
        const copy = () => { if (n && n.clipboard) n.clipboard.writeText(text).then(() => this.note('Copied! Paste it in the family chat'), () => this.note('Could not copy')); else this.note('Sharing is not available here'); };
        if (n && n.share) n.share({ text }).catch((e: any) => { if (e && e.name !== 'AbortError') copy(); }); else copy();
    }

    // ------------------------------------------------------------ frame
    update(dt: number) {
        dt = Math.min(dt, 0.1);
        this.t += dt;
        this.st += dt;
        this.layout();
        this.bg.begin();
        this.hud.begin();
        this.pop.begin();
        this.snd.playing = this.scr === 'game' && !this.paused;
        this.stageNode.active = this.scr === 'game';
        switch (this.scr) {
        case 'title': this.title(); break;
        case 'hideout': this.hideout(); break;
        case 'help': this.help(); break;
        case 'cops': this.cops(); break;
        case 'contracts': this.contracts(); break;
        case 'game': this.game(dt); break;
        case 'result': this.result(); break;
        case 'perks': this.perks(); break;
        case 'shop': this.shop(); break;
        case 'over': this.over(); break;
        }
        if (this.toastT > 0) { this.toastT -= dt; const w = Math.min(640, this.W - 40), a = clamp(this.toastT * 3, 0, 1); this.pop.round(-w / 2, this.B + 30, w, 60, 18, '#000000', 0.85 * a); this.pop.text(this.toast, 0, this.B + 60, 23, TXT, 1, a); }
        this.bg.end();
        this.hud.end();
        this.pop.end();
        this.snd.tick();
        this.tap = null;
    }

    // ------------------------------------------------------------ backdrop
    private skyline(dim = 0) {
        const b = this.bg, w = this.W, h = this.H, x0 = -w / 2, y0 = -h / 2;
        b.rect(x0, y0, w, h, '#0b0d1e');
        for (let i = 0; i < 6; i++) b.rect(x0, y0 + (h * i) / 6, w, h / 6 + 1, mix('#3a1f52', '#0a0c1c', i / 5), 0.85);
        for (let i = 0; i < 46; i++) { const x = ((i * 137.5) % w) + x0, y = y0 + h * 0.4 + ((i * 89.3) % (h * 0.6)); b.circle(x, y, 1.4 + (i % 3) * 0.6, '#ffffff', 0.25 + 0.3 * Math.abs(Math.sin(this.t * 0.8 + i))); }
        const mx = this.portrait ? w * 0.27 : -w * 0.42, my = this.portrait ? h * 0.42 : h * 0.36;
        if (dim < 0.55) { b.circle(mx, my, 92, '#ffe9b8', 0.07); b.circle(mx, my, 66, '#ffe9b8', 0.12); b.circle(mx, my, 50, '#fff1cf'); b.circle(mx - 14, my + 10, 9, '#ecd9ab'); b.circle(mx + 16, my - 12, 12, '#ecd9ab'); }
        // Police searchlights
        for (const s of [-1, 1]) { const px = s * w * 0.33, a = Math.PI / 2 + Math.sin(this.t * 0.45 + s) * 0.5, l = h * 1.25; b.poly([px, y0, px + Math.cos(a - 0.07) * l, y0 + Math.sin(a - 0.07) * l, px + Math.cos(a + 0.07) * l, y0 + Math.sin(a + 0.07) * l], '#bcd6ff', 0.09); }
        for (let layer = 0; layer < 2; layer++) {
            const c = layer ? '#0d0f1d' : '#1d1a3a', bw = layer ? 118 : 92, base = h * (layer ? 0.2 : 0.3);
            for (let i = -1; i * bw < w + bw; i++) {
                const k = (i * 7 + layer * 5 + 70) % 11, bh = base + k * h * 0.017, bx = x0 + i * bw;
                b.rect(bx, y0, bw - 5, bh, c);
                for (let yy = 0; yy < Math.floor(bh / 34) - 1; yy++) for (let xx = 0; xx < 3; xx++) if ((i * 5 + yy * 3 + xx * 7 + layer) % 5 === 0) b.rect(bx + 16 + xx * 26, y0 + 16 + yy * 34, 11, 15, layer ? '#ffcf70' : '#8a6ac0', layer ? 0.75 : 0.45);
            }
        }
        const f = Math.floor(this.t * 5) % 2;
        b.rect(x0, y0, w / 2, h * 0.2, '#ff2f4f', f ? 0.05 : 0); b.rect(0, y0, w / 2, h * 0.2, '#3f6bff', f ? 0 : 0.07);
        if (dim) b.rect(x0, y0, w, h, INK, dim);
    }

    private header(title: string, sub = '') { const y = this.T - 46; this.hud.text(title, 0, y, 38, TXT); if (sub) this.hud.text(sub, 0, y - 38, 21, DIM); }

    private purse() {
        const r = this.run!, h = this.hud, y = this.T - (this.portrait ? 128 : 46), rx = this.portrait ? 200 : this.R - 30;
        h.text(money(r.cash), rx, y, 28, GOLD, this.portrait ? 1 : 2);
        const lx = this.portrait ? -270 : this.L + 40;
        for (let i = 0; i < r.maxHp; i++) heart(h, lx + i * 36, y, 14, i < r.hp ? '#ff5f7f' : '#3a3f5c');
    }

    // ------------------------------------------------------------ screens
    private title() {
        this.skyline();
        const h = this.hud, p = this.portrait, y = p ? this.H * 0.27 : this.H * 0.27;
        const beat = Math.sin(this.t * 2) * 3;
        h.text('NIGHT', p ? 0 : -this.W * 0.2, y + (p ? 66 : 50) + beat, p ? 112 : 96, TXT);
        h.text('HEIST', p ? 0 : -this.W * 0.2, y - (p ? 40 : 44) + beat, p ? 112 : 96, GOLD);
        h.text('Sneak in. Grab it. Vanish.', p ? 0 : -this.W * 0.2, y - (p ? 124 : 118), 25, DIM);
        const bx = p ? 0 : this.W * 0.24;
        let by = p ? this.H * 0.02 : this.H * 0.28;
        const bw = p ? 460 : 400, step = p ? 98 : 88, bh = p ? 78 : 70;
        if (this.save.run) { if (this.button(h, tr('CONTINUE  (heist {0}/{1})', this.save.run.stage + 1, STAGES), bx, by, bw, bh, MINT, true, 25)) { this.resume(); return; } by -= step; }
        if (this.button(h, this.confirmNew ? 'DROP SAVED RUN?' : 'NEW RUN', bx, by, bw, bh, this.confirmNew ? RED : GOLD)) { if (this.save.run && !this.confirmNew) this.confirmNew = true; else { this.startRun(false); return; } }
        by -= step;
        const best = this.save.daily[this.today()];
        if (this.button(h, best ? tr('DAILY HEIST  {0}', money(best)) : 'DAILY HEIST', bx, by, bw, bh, BLUE)) { if (this.save.run && !this.confirmNew) { this.confirmNew = true; this.note('Tap again to drop your saved run'); } else { this.startRun(true); return; } }
        by -= step;
        if (this.button(h, 'HIDEOUT', bx - bw / 4 - 4, by, bw / 2 - 8, bh, '#c8a0ff')) { this.go('hideout'); return; }
        if (this.button(h, 'HOW TO', bx + bw / 4 + 4, by, bw / 2 - 8, bh, '#aab4d8')) { this.go('help'); return; }
        by -= step * 0.9;
        this.toggles(h, bx, by);
        if (this.button(h, isHebrew() ? 'English' : 'עברית', bx, by - 66, 200, 52, '#e8c48a', true, 20)) { this.save.lang = isHebrew() ? 'en' : 'he'; setLang(this.save.lang); store(this.save); this.st = 0; return; }
        const s = this.save;
        h.text(s.best ? tr('Best haul {0}    Wins {1}', money(s.best), s.wins) : 'Same daily heist for everyone. Compare hauls!', p ? 0 : -this.W * 0.2, p ? this.B + 40 : this.B + 34, 20, DIM);
    }

    private toggles(g: Painter, x: number, y: number) {
        const s = this.save, w = 142;
        if (this.button(g, s.sound ? 'SOUND ON' : 'SOUND OFF', x - w - 8, y, w, 52, s.sound ? '#8fd8c0' : '#6a7090', true, 18)) { s.sound = !s.sound; this.snd.sound = s.sound; store(s); }
        if (this.button(g, s.music ? 'MUSIC ON' : 'MUSIC OFF', x, y, w, 52, s.music ? '#8fd8c0' : '#6a7090', true, 18)) { s.music = !s.music; this.snd.music = s.music; store(s); }
        if (this.button(g, s.lefty ? 'LEFT HAND' : 'RIGHT HAND', x + w + 8, y, w, 52, '#8fb0d8', true, 18)) { s.lefty = !s.lefty; store(s); }
    }

    private hideout() {
        this.skyline(0.62);
        this.header('THE HIDEOUT', tr('Reputation: {0}', this.save.rep));
        const s = this.save, h = this.hud;
        this.grid(UPGRADE_IDS.length, this.T - 112, this.B + 112).forEach((c, i) => {
            const id = UPGRADE_IDS[i], u = UPGRADES[id], lv = s.up[id], cost = u.cost[lv], can = lv < u.max && s.rep >= cost;
            this.panel(h, c.x, c.y, c.w, c.h, can ? GOLD : LINE);
            h.text(u.name, c.x + c.w / 2, c.y + c.h - 32, 25, TXT);
            h.text(u.blurb, c.x + c.w / 2, c.y + c.h - 54, 19, DIM, 1, 1, c.w - 30, false);
            for (let k = 0; k < u.max; k++) h.circle(c.x + c.w / 2 + (k - (u.max - 1) / 2) * 24, c.y + 78, 7, k < lv ? GOLD : '#3a3f5c');
            if (this.button(h, lv >= u.max ? 'MAXED' : tr('{0} REP', cost), c.x + c.w / 2, c.y + 36, c.w - 60, 46, GOLD, can, 21)) { s.rep -= cost; s.up[id]++; store(s); this.snd.play('buy'); }
        });
        if (this.button(h, 'BACK', 0, this.B + 56, 260, 64, '#aab4d8')) this.go('title');
    }

    private help() {
        this.skyline(0.72);
        this.header('HOW TO BE A THIEF');
        const h = this.hud, w = Math.min(this.portrait ? 660 : 1100, this.R - this.L - 40), x = -w / 2 + 10;
        const rows: [string, string, string][] = [
            [GOLD, 'Move', 'Drag one thumb anywhere on the left. A gentle push sneaks silently, a full push runs and makes noise.'],
            [RED, 'Light cones', 'Stay out of them. You are much harder to see in dark rooms, so flip the light switches.'],
            [MINT, 'Big button', 'Tap to hide, crawl through vents or knock out a guard from behind. Hold to pick locks, hack and crack safes.'],
            [BLUE, 'Dash', 'A quick burst. You cannot be grabbed or tased while dashing.'],
            ['#c8a0ff', 'Gadget', 'Coins distract, smoke breaks a chase, EMP kills cameras. The small button swaps gadgets.'],
            ['#ff9ad0', 'The job', 'Steal the prize, then get back to the green van. Eight heists to retire. Lose all hearts and you are busted.'],
        ];
        const top = this.T - 100, step = Math.min(this.portrait ? 160 : 86, (top - this.B - 100) / rows.length);
        rows.forEach((r, i) => { const y = top - i * step; h.circle(x + 14, y - 16, 10, r[0]); h.text(r[1], x + 40, y - 16, 25, r[0], 0); if (this.portrait) h.text(r[2], x + 40, y - 36, 22, TXT, 0, 1, w - 60, false); else h.text(r[2], x + 240, y - 1, 21, TXT, 0, 1, w - 260, false); });
        if (this.button(h, 'BACK', -140, this.B + 52, 240, 62, '#aab4d8')) this.go('title');
        if (this.button(h, 'THE LAW', 140, this.B + 52, 240, 62, RED)) this.go('cops');
    }

    private cops() {
        this.skyline(0.72);
        this.header('KNOW YOUR ENEMY');
        const h = this.hud, ids = Object.keys(ENEMIES) as EnemyId[], cols = this.portrait ? 1 : 2, rows = ids.length / cols, top = this.T - 90, rh = Math.min(118, (top - this.B - 100) / rows), w = Math.min(620, (this.R - this.L - 50) / cols);
        const col: Record<EnemyId, string> = { guard: '#a0a58a', cop: '#5a86e8', dog: '#c08850', detective: '#c8a070', swat: '#7a8aa8', fbi: '#ff7a5c', drone: '#8ce0ff', kane: '#ff4a5a' } as Record<EnemyId, string>;
        ids.forEach((id, i) => { const x = -(w * cols) / 2 + (i % cols) * w, y = top - Math.floor(i / cols) * rh; h.round(x + 6, y - rh + 8, w - 12, rh - 10, 14, PANEL, 0.95); h.circle(x + 40, y - rh / 2 + 3, 15, col[id]); h.text(ENEMIES[id].name, x + 72, y - rh * 0.34, 24, col[id], 0); h.text(ENEMIES[id].blurb, x + 72, y - rh * 0.68, 19, TXT, 0, 1, 0, false); });
        if (this.button(h, 'BACK', 0, this.B + 52, 240, 62, '#aab4d8')) this.go('help');
    }

    private contracts() {
        const run = this.run!, h = this.hud;
        this.skyline(0.66);
        this.header(run.stage === STAGES - 1 ? 'ONE LAST JOB' : 'PICK A JOB', tr('Heist {0} of {1}', run.stage + 1, STAGES) + (run.daily ? '   ' + tr('Daily {0}', run.daily) : ''));
        this.purse();
        const cs = this.cards(run.offers.length, this.T - (this.portrait ? 160 : 104), this.B + 92, 262);
        run.offers.forEach((c, i) => {
            const r = cs[i], th = themeOf(c.theme), down = this.pressed(r.x, r.y, r.w, r.h), cx = r.x + r.w / 2, top = r.y + r.h;
            this.panel(h, r.x, r.y, r.w, r.h, down ? '#ffffff' : th.accent);
            h.round(r.x + 8, top - 66, r.w - 16, 58, 15, mix(th.wallFace, '#000000', 0.1)); h.text(th.name, cx, top - 37, 27, th.accent);
            const job = c.objective === 'safe' ? 'Crack the safe' : c.objective === 'hack' ? 'Hack the vault' : 'Steal 3 artifacts';
            h.text(tr(job) + ': ' + tr(th.prize), cx, top - 80, 21, TXT, 1, 1, r.w - 30);
            const my = this.portrait ? r.y + 92 : r.y + 170;
            h.text(MODS[c.mod].name, cx, my + 14, 22, c.mod === 'none' ? DIM : '#ff9ad0');
            h.text(c.stage === STAGES - 1 ? 'Inspector Kane is waiting for you.' : MODS[c.mod].blurb, cx, my - 4, 18, DIM, 1, 1, r.w - 40, false);
            const by = r.y + 32, tx = this.portrait ? r.x + 40 : r.x + 26;
            for (let k = 0; k < 5; k++) h.circle(tx + k * 21, by, 7, k < c.risk ? RED : '#3a3f5c');
            h.text(money(c.pay), r.x + r.w - 28, by, 28, GOLD, 2);
            if (this.hot(r.x, r.y, r.w, r.h)) { this.snd.play('unlock'); this.startHeist(i); }
        });
        if (this.scr === 'contracts' && this.button(h, 'SAVE & QUIT', 0, this.B + 46, 240, 54, '#aab4d8', true, 21)) this.go('title');
    }

    private result() {
        const run = this.run!, w = this.world!, r = w.result(), h = this.hud;
        this.closeWorld();
        this.skyline(0.62);
        this.header('CLEAN GETAWAY!', w.lv.theme.name);
        const pw = Math.min(640, this.W - 40), rows: [string, string, string][] = [['Contract', money(r.base), TXT], ['Loot', money(r.loot), TXT]];
        for (const b of r.bonus) rows.push([b.name, b.on ? '+' + money(b.v) : '-', b.on ? MINT : '#5a6088']);
        const rh = this.portrait ? 62 : 48, ph = rows.length * rh + 100, y0 = Math.min(ph / 2 + 10, this.T - 104);
        this.panel(h, -pw / 2, y0 - ph, pw, ph, GOLD);
        rows.forEach((q, i) => { if (this.st < 0.15 * i) return; const y = y0 - 34 - i * rh; h.text(q[0], -pw / 2 + 28, y, 23, q[2], 0, 1, 0, false); h.text(q[1], pw / 2 - 28, y, 25, q[2], 2); });
        h.rect(-pw / 2 + 24, y0 - ph + 78, pw - 48, 2, LINE);
        h.text('TOTAL', -pw / 2 + 28, y0 - ph + 42, 30, GOLD, 0);
        h.text(money(r.total * clamp(this.st / 1.1, 0, 1)), pw / 2 - 28, y0 - ph + 42, 34, GOLD, 2);
        if (this.button(h, 'NEXT', 0, this.B + 62, 300, 74)) { if (run.stage >= STAGES) this.endRun(true); else this.go('perks'); }
    }

    private icon(g: Painter, id: PerkId, x: number, y: number, r: number) {
        const p = PERKS[id], k = p.icon;
        g.circle(x, y, r, mix(p.color, '#000000', 0.62)); g.ring(x, y, r, 3, p.color, 0.9);
        g.at(x, y, 0, r / 32);
        const c = p.color;
        if (k === 'heart') heart(g, 0, 0, 16, c);
        else if (k === 'coin') { g.circle(0, 0, 15, c); g.circle(0, 0, 10, mix(c, '#000000', 0.25)); g.rect(-2, -7, 4, 14, '#ffffff'); } else if (k === 'bolt') g.poly([4, 18, -10, -2, -1, -2, -4, -18, 10, 3, 1, 3], c);
        else if (k === 'eye') { g.poly([-18, 0, -8, 9, 8, 9, 18, 0, 8, -9, -8, -9], c); g.circle(0, 0, 6, '#10131f'); } else if (k === 'shield') g.poly([-13, 13, 0, 17, 13, 13, 11, -6, 0, -17, -11, -6], c);
        else if (k === 'dash' || k === 'run' || k === 'wind') { for (let i = 0; i < 3; i++) g.poly([-14 + i * 11, 11, -7 + i * 11, 11, 1 + i * 11, 0, -7 + i * 11, -11, -14 + i * 11, -11, -6 + i * 11, 0], c, 0.45 + i * 0.27); } else if (k === 'laser') { g.line(-17, 0, 17, 0, 4, c); g.circle(-15, 0, 5, '#ffffff'); g.circle(15, 0, 5, '#ffffff'); } else if (k === 'ghost' || k === 'smoke') { g.circle(0, 4, 11, c); g.rect(-11, -12, 22, 16, c); g.circle(-4, 5, 2.5, '#10131f'); g.circle(4, 5, 2.5, '#10131f'); } else if (k === 'chip') { g.rect(-10, -10, 20, 20, c); for (let i = -1; i < 2; i++) { g.rect(-17, i * 7 - 1.5, 34, 3, c); g.rect(i * 7 - 1.5, -17, 3, 34, c); } g.rect(-5, -5, 10, 10, '#10131f'); } else if (k === 'paw') { g.ellipse(0, -5, 9, 7, c); for (const q of [-11, -4, 4, 11]) g.circle(q, Math.abs(q) > 8 ? 4 : 10, 4, c); } else if (k === 'shoe') { g.poly([-14, 10, -4, 10, 0, 1, 14, -3, 16, -10, -14, -10], c); g.rect(-15, -13, 31, 4, '#ffffff'); } else if (k === 'cloak') { g.circle(0, 9, 7, c); g.poly([0, 10, 14, -15, -14, -15], c); } else if (k === 'magnet') { g.arc(0, 1, 10, Math.PI, Math.PI * 2, 7, c); g.rect(-13.5, 1, 7, 9, '#ffffff'); g.rect(6.5, 1, 7, 9, '#ffffff'); } else if (k === 'bag') { g.circle(0, -3, 13, c); g.rect(-5, 8, 10, 7, c); g.rect(-7, 7, 14, 3, '#ffffff'); } else { g.round(-10, -13, 20, 17, 5, c); for (let i = 0; i < 4; i++) g.round(-10 + i * 5.2, k === 'fist' ? 0 : 1, 4.4, k === 'fist' ? 9 : 14, 2, c); g.round(8, -8, 7, 5, 2, c); }
        g.reset();
    }

    private perks() {
        const run = this.run!, h = this.hud;
        this.skyline(0.66);
        this.header('LEARN A NEW TRICK', 'Pick one. It lasts for the whole run.');
        const cs = this.cards(run.perkOffer.length, this.T - 110, this.B + 40, 250);
        run.perkOffer.forEach((id, i) => {
            const r = cs[i], p = PERKS[id];
            this.panel(h, r.x, r.y, r.w, r.h, this.pressed(r.x, r.y, r.w, r.h) ? '#ffffff' : p.color);
            if (this.portrait) { this.icon(h, id, r.x + 74, r.y + r.h / 2, 44); h.text(p.name, r.x + 140, r.y + r.h / 2 + 34, 29, p.color, 0); h.text(p.blurb, r.x + 140, r.y + r.h / 2 + 10, 22, TXT, 0, 1, r.w - 165, false); } else { this.icon(h, id, r.x + r.w / 2, r.y + r.h - 96, 52); h.text(p.name, r.x + r.w / 2, r.y + r.h - 186, 27, p.color); h.text(p.blurb, r.x + r.w / 2, r.y + r.h - 214, 21, TXT, 1, 1, r.w - 40, false); }
            if (this.scr === 'perks' && this.hot(r.x, r.y, r.w, r.h)) {
                if (id === 'heart') { run.maxHp++; run.hp = Math.min(run.maxHp, run.hp + 1); } else if (id === 'pockets') for (const g of GADGET_IDS) run.gadgets[g]++;
                run.perks.push(id);
                run.phase = 'shop';
                store(this.save);
                this.snd.play('pickup');
                this.go('shop');
            }
        });
    }

    private shop() {
        const run = this.run!, h = this.hud;
        this.skyline(0.66);
        this.header('BLACK MARKET', this.portrait ? '' : 'Stock up before the next job');
        this.purse();
        const cells = this.grid(GADGET_IDS.length + 1, this.T - (this.portrait ? 160 : 100), this.B + 116);
        cells.forEach((c, i) => {
            const cx = c.x + c.w / 2, id = GADGET_IDS[i];
            const price = id ? Math.round(GADGETS[id].price * (1.2 + run.stage * 0.35) / 10) * 10 : 350 + run.stage * 200;
            const can = run.cash >= price && (!!id || run.hp < run.maxHp);
            this.panel(h, c.x, c.y, c.w, c.h, can ? (id ? GADGETS[id].color : '#ff6a88') : LINE);
            h.text(id ? GADGETS[id].name : 'Patch Up', cx, c.y + c.h - 30, 24, id ? GADGETS[id].color : '#ff6a88');
            h.text(id ? GADGETS[id].blurb : 'Heal one heart.', cx, c.y + c.h - 50, 18, DIM, 1, 1, c.w - 24, false);
            h.text(id ? tr('Owned: {0}', run.gadgets[id]) : tr('{0}/{1} hearts', run.hp, run.maxHp), cx, c.y + 72, 18, TXT);
            if (this.button(h, money(price), cx, c.y + 34, c.w - 70, 44, GOLD, can, 22)) { run.cash -= price; if (id) run.gadgets[id]++; else run.hp++; store(this.save); this.snd.play('buy'); }
        });
        if (this.button(h, 'TO THE JOBS', 0, this.B + 56, 320, 70, MINT)) this.openContracts();
    }

    private over() {
        const o = this.overInfo, run = this.run!, h = this.hud;
        this.skyline(0.5);
        if (!o.won) for (let i = 0; i < Math.ceil(this.W / 90) + 1; i++) { const drop = clamp(this.st * 2.4 - i * 0.06, 0, 1); this.bg.rect(-this.W / 2 + i * 90 - 8, this.H / 2 - this.H * drop, 16, this.H, '#2a2f44', 0.75); this.bg.rect(-this.W / 2 + i * 90 - 8, this.H / 2 - this.H * drop, 5, this.H, '#5a6488', 0.75); }
        const y = this.portrait ? 300 : 210;
        h.round(-330, y - 420, 660, 490, 24, INK, 0.88);
        h.text(o.won ? 'LEGEND!' : 'BUSTED!', 0, y + 8, 78, o.won ? GOLD : RED);
        h.text(o.won ? 'The Midnight Diamond is yours. Time to retire.' : tr('Caught on heist {0} of {1}', run.stage + 1, STAGES), 0, y - 60, 24, TXT);
        h.text(money(o.score), 0, y - 128, 56, GOLD);
        h.text(o.best ? 'New best haul!' : 'Total haul', 0, y - 178, 23, o.best ? MINT : DIM);
        h.text(tr('+{0} reputation    {1} unseen heists', o.rep, run.ghosts), 0, y - 220, 23, '#c8a0ff');
        if (this.button(h, 'SHARE SCORE', -155, y - 285, 280, 70, BLUE, true, 25)) this.share();
        if (this.button(h, 'HIDEOUT', 155, y - 285, 280, 70, '#c8a0ff', true, 25)) { this.go('hideout'); return; }
        if (this.button(h, 'PLAY AGAIN', -155, y - 370, 280, 70, GOLD, true, 25)) { this.startRun(!!run.daily); return; }
        if (this.button(h, 'MENU', 155, y - 370, 280, 70, '#aab4d8', true, 25)) this.go('title');
    }

    // ------------------------------------------------------------ playing
    private game(dt: number) {
        const w = this.world!, wv = this.wv!;
        if (!this.paused) { const inp = this.readInput(); if (w.outcome) { this.overT += dt; dt *= 0.25; } else { const hp = w.p.hp; w.step(dt, inp); if (w.p.hp < hp) this.buzz(120); } }
        const chase = w.guards.some((g) => g.state === 'chase') || w.alarm > 0;
        this.snd.tension = chase ? 2 : w.guards.some((g) => g.state !== 'patrol' && g.state !== 'ko') ? 1 : 0;
        wv.draw(this.paused ? 0 : dt, this.W, this.H, (n, v) => this.snd.play(n, v));
        if (this.paused) { this.pauseMenu(); return; }
        if (w.outcome) {
            const won = w.outcome === 'won', a = clamp(this.overT * 1.6, 0, 1);
            this.pop.rect(-this.W / 2, -this.H / 2, this.W, this.H, INK, a * 0.75);
            this.pop.text(won ? 'ESCAPED!' : 'BUSTED!', 0, 20, 84, won ? MINT : RED, 1, a);
            if (this.overT > 1.3) { if (won) this.finishHeist(); else this.endRun(false); }
            return;
        }
        this.drawHud(w, wv, chase);
    }

    private hint(w: World): string {
        if (w.messageT > 0) return w.message;
        if (w.c.stage > 1) return '';
        const p = w.p, touch = sys.isMobile;
        if (w.time < 6) return touch ? (this.save.lefty ? 'Right thumb: push gently to sneak, fully to run' : 'Left thumb: push gently to sneak, fully to run') : 'WASD to run, hold Shift to sneak';
        if (w.time < 11) return 'Follow the gold arrow. Stay out of the light cones';
        if (p.hidden) return 'Hidden! Wait for them to pass';
        if (w.victim) return 'Behind him: tap K.O.!';
        if (w.target && w.target.need > 0 && w.working === 0) return touch ? 'Hold the big button' : 'Hold Space';
        if (w.lockedDoor()) return touch ? 'Locked. Hold the big button to pick it' : 'Locked. Hold Space to pick it';
        if (w.guards.some((g) => g.state === 'chase')) return 'Run! Break line of sight, dash or drop smoke';
        return '';
    }

    private drawHud(w: World, wv: WorldView, chase: boolean) {
        const h = this.hud, p = w.p, run = this.run!, L = this.L, R = this.R, T = this.T;
        // Danger vignette
        const heat = chase ? 0.1 + 0.05 * Math.sin(this.t * 7) : p.seenBy * 0.14;
        if (heat > 0.01) { const c = chase ? '#ff2038' : '#ff9a3c', W = this.W, H = this.H; for (let i = 0; i < 4; i++) { const s = 14 + i * 16; h.rect(-W / 2, H / 2 - s, W, s, c, heat * 0.5); h.rect(-W / 2, -H / 2, W, s, c, heat * 0.5); h.rect(-W / 2, -H / 2, s, H, c, heat * 0.5); h.rect(W / 2 - s, -H / 2, s, H, c, heat * 0.5); } }
        // Status
        h.round(L + 12, T - 62, 30 + run.maxHp * 34, 50, 16, INK, 0.72);
        for (let i = 0; i < run.maxHp; i++) heart(h, L + 44 + i * 34, T - 37, 13, i < p.hp ? '#ff5f7f' : '#3a3f5c');
        h.round(L + 12, T - 112, 150, 42, 14, INK, 0.72);
        h.text(money(w.loot), L + 28, T - 91, 23, GOLD, 0);
        const unseen = p.hidden || p.ghost > 0, lit = p.lit > 0.34;
        h.round(L + 12, T - 160, 150, 40, 14, INK, 0.72);
        const he = isHebrew(); h.circle(L + (he ? 140 : 34), T - 140, 9, unseen ? MINT : lit ? GOLD : '#6a7ad8');
        h.text(unseen ? 'HIDDEN' : lit ? 'IN LIGHT' : 'IN SHADOW', L + (he ? 122 : 50), T - 140, he ? 20 : 17, TXT, he ? 2 : 0);
        // Pause
        h.circle(R - 48, T - 46, 32, INK, 0.72); h.rect(R - 58, T - 59, 7, 26, TXT); h.rect(R - 45, T - 59, 7, 26, TXT);
        if (this.hot(R - 96, T - 96, 96, 96)) { this.paused = true; this.st = 0; this.snd.play('tap'); }
        // Objective
        const gy = this.portrait ? T - 190 : T - 36, gt = w.goalText(), gw = 60 + gt.length * 12.5;
        h.round(-gw / 2, gy - 22, gw, 44, 15, INK, 0.72);
        h.text(gt, 0, gy, 22, w.bagged ? MINT : TXT);
        if (w.alarm > 0) { const a = 0.75 + 0.25 * Math.sin(this.t * 12); h.round(-130, gy - 72, 260, 42, 14, '#b81f36', a); h.text(tr('ALARM  {0}s', Math.ceil(w.alarm)), 0, gy - 51, 23, '#ffffff'); } else if (w.offline > 0) { h.round(-130, gy - 72, 260, 42, 14, '#1f6b5c', 0.85); h.text(tr('SECURITY OFF {0}s', Math.ceil(w.offline)), 0, gy - 51, 20, '#ffffff'); }
        // Goal arrow around the thief
        const g = w.goal(), gd = dist(g.x, g.y, p.x, p.y);
        if (gd > 2.2) { const a = Math.atan2(g.y - p.y, g.x - p.x), o = wv.root.position, r = 92 + Math.sin(this.t * 5) * 5; h.at(o.x + p.x * 64 + Math.cos(a) * r, o.y + p.y * 64 + Math.sin(a) * r, a, 1); h.poly([17, 0, -9, 12, -3, 0, -9, -12], w.bagged ? MINT : GOLD, 0.9); h.reset(); }
        const hint = tr(this.hint(w));
        if (hint) { const y = this.portrait ? this.B + 430 : this.B + 40, wd = Math.min(this.W - 30, 50 + hint.length * 12); h.round(-wd / 2, y - 24, wd, 48, 16, INK, 0.8); h.text(hint, 0, y, 21, '#fff4d0'); }
        // Joystick
        const j = this.joy(), s = this.save.lefty ? -1 : 1, jx = j ? j.sx : (s > 0 ? L : R) + s * 160, jy = j ? j.sy : this.B + 160;
        if (j || sys.isMobile) {
            h.circle(jx, jy, JOY, '#ffffff', j ? 0.1 : 0.05); h.ring(jx, jy, JOY, 3, '#ffffff', j ? 0.35 : 0.16); h.ring(jx, jy, JOY * 0.62, 2, MINT, j ? 0.4 : 0.14);
            const dx = j ? j.x - j.sx : 0, dy = j ? j.y - j.sy : 0, d = Math.sqrt(dx * dx + dy * dy), k = d > JOY ? JOY / d : 1;
            h.circle(jx + dx * k, jy + dy * k, 40, d > JOY * 0.62 ? '#ffb46a' : '#d8e4ff', j ? 0.75 : 0.25);
        }
        // Buttons
        const b = this.pads(), label = w.actionLabel(), on = !!label;
        const pad = (q: { x: number; y: number; r: number }, c: string, a: number, held: boolean) => { h.circle(q.x, q.y, q.r + (held ? 4 : 0), INK, 0.6); h.circle(q.x, q.y, q.r - 5, c, held ? a + 0.25 : a); h.ring(q.x, q.y, q.r, 3, c, 0.9); };
        pad(b.action, on ? GOLD : '#8088a8', on ? 0.62 : 0.14, this.held('action'));
        if (on) h.text(label, b.action.x, b.action.y, 26, '#ffffff'); else h.circle(b.action.x, b.action.y, 12, '#ffffff', 0.25);
        if (w.working > 0) h.arc(b.action.x, b.action.y, b.action.r + 8, Math.PI / 2, Math.PI / 2 - w.working * Math.PI * 2, 8, MINT);
        const ready = p.dashCd <= 0;
        pad(b.dash, BLUE, ready ? 0.45 : 0.1, this.held('dash'));
        for (let i = 0; i < 2; i++) h.poly([b.dash.x - 18 + i * 18, b.dash.y + 16, b.dash.x - 6 + i * 18, b.dash.y, b.dash.x - 18 + i * 18, b.dash.y - 16, b.dash.x - 10 + i * 18, b.dash.y - 16, b.dash.x + 3 + i * 18, b.dash.y, b.dash.x - 10 + i * 18, b.dash.y + 16], '#ffffff', ready ? 0.95 : 0.35);
        if (!ready) h.arc(b.dash.x, b.dash.y, b.dash.r + 2, Math.PI / 2, Math.PI / 2 + (1 - p.dashCd / 2.4) * Math.PI * 2, 5, BLUE);
        const gid = run.sel, gn = run.gadgets[gid], gc = GADGETS[gid].color;
        pad(b.gadget, gc, gn ? 0.38 : 0.08, this.held('gadget'));
        this.gadgetIcon(h, gid, b.gadget.x, b.gadget.y + 4, gn ? 1 : 0.35);
        h.circle(b.gadget.x + 38, b.gadget.y + 38, 18, INK); h.text(String(gn), b.gadget.x + 38, b.gadget.y + 38, 21, gn ? TXT : DIM);
        if (GADGET_IDS.filter((q) => run.gadgets[q] > 0).length > 1) { pad(b.cycle, '#aab4d8', 0.25, false); h.arc(b.cycle.x, b.cycle.y, 14, 0.5, 5.4, 4, '#ffffff'); h.poly([b.cycle.x + 6, b.cycle.y + 4, b.cycle.x + 21, b.cycle.y + 5, b.cycle.x + 13, b.cycle.y + 16], '#ffffff'); }
        if (!sys.isMobile && w.c.stage === 0 && w.time < 25) { h.text('Space', b.action.x, b.action.y - 94, 17, DIM); h.text('F', b.dash.x, b.dash.y - 72, 17, DIM); h.text('Q', b.gadget.x - 74, b.gadget.y, 17, DIM); }
    }

    private gadgetIcon(h: Painter, id: string, x: number, y: number, a: number) {
        h.at(x, y, 0, 1, a);
        if (id === 'coin') { h.circle(0, 0, 18, '#e0a42e'); h.circle(0, 0, 13, '#ffd45e'); h.rect(-2.5, -8, 5, 16, '#a8741a'); } else if (id === 'smoke') { h.circle(0, -3, 15, '#5a6478'); h.rect(-5, 9, 10, 7, '#8a94a8'); h.circle(9, 19, 6, '#e8ecf4', 0.8); h.circle(16, 24, 5, '#e8ecf4', 0.5); } else if (id === 'dart') { h.at(x, y, 0.7, 1, a); h.rect(-15, -2.5, 26, 5, '#d8e4ff'); h.poly([11, 5, 23, 0, 11, -5], '#8cf0a0'); h.poly([-10, 0, -21, 10, -21, -10], '#ff6a88'); } else if (id === 'emp') { h.circle(0, 0, 18, '#1f4a78'); h.poly([4, 15, -9, -1, -1, -1, -4, -15, 9, 2, 1, 2], '#8ce0ff'); } else { h.ellipse(0, 0, 20, 14, '#a8443c'); h.ellipse(2, 2, 13, 8, '#e08a78'); h.circle(-9, 1, 4, '#fff2e0'); }
        h.reset();
    }

    private pauseMenu() {
        const g = this.pop, run = this.run!;
        g.rect(-this.W / 2, -this.H / 2, this.W, this.H, INK, 0.8);
        const y = this.portrait ? 330 : 270;
        g.text('LYING LOW', 0, y, 54, TXT);
        if (run.perks.length) { const n = run.perks.length, s = Math.min(74, (this.W - 60) / n); run.perks.forEach((id, i) => this.icon(g, id, (i - (n - 1) / 2) * s, y - 84, 28)); } else g.text('Your tricks will show up here', 0, y - 80, 21, DIM);
        if (this.button(g, 'RESUME', 0, y - 180, 340, 76, MINT)) { this.paused = false; this.fingers.clear(); }
        this.toggles(g, 0, y - 266);
        if (this.button(g, 'GIVE UP RUN', 0, y - 366, 260, 60, RED, true, 22)) { this.paused = false; this.endRun(false); }
    }

    onDestroy() {
        input.off(Input.EventType.TOUCH_START, this.onStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onMove, this);
        input.off(Input.EventType.TOUCH_END, this.onEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }
}
