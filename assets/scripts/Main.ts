import { _decorator, Component, EventKeyboard, EventTouch, Input, input, KeyCode, Node, sys } from 'cc';
import { Sound } from './audio';
import { EnemyId, LevelDef, Run, STAGES, UPGRADE_IDS, campaignRun, levelContract, makeContracts, newRun, offerPerks } from './data';
import { Painter, child } from './draw';
import { isHebrew, setLang, tr } from './i18n';
import { levelById } from './levels';
import { WorldView } from './render';
import { Save, freshSave, loadSave, refresh, store } from './save';
import { SCENES } from './story';
import { drawBadges, drawCops, drawHelp, drawHideout, drawOutfits, drawStats } from './ui/meta';
import { Backdrop } from './ui/backdrop';
import { drawCard, drawLoadout } from './ui/card';
import { Hud } from './ui/hud';
import { icon } from './ui/icons';
import { GOLD, INK, Kit, MINT, RED, TXT, outCubic } from './ui/kit';
import { LevelMap } from './ui/map';
import { drawContracts, drawNightResult, drawOver, drawPerks, drawShop } from './ui/night';
import { Pen } from './ui/pen';
import { Quality, SHARP } from './ui/quality';
import { Badge, Facts, LAST, Report, award, chapterOf, claim, countHeist, current, factsOf, isBoss, loadoutOf, loseLevel, skipLevel, unlocked, winLevel } from './ui/progress';
import { Result, drawFail } from './ui/result';
import { Scene } from './ui/scene';
import { drawNight, drawSettings, drawTitle } from './ui/title';
import { clamp, dist, hash, money, mulberry } from './util';
import { World } from './world';

const { ccclass } = _decorator;

const SPEED_KEY = 'night-heist-speed'; // about this device, not about the player
export type Screen = 'title' | 'map' | 'card' | 'loadout' | 'story' | 'game' | 'result' | 'fail' | 'night' | 'contracts' | 'perks' | 'shop' | 'over' | 'hideout' | 'outfits' | 'badges' | 'stats' | 'help' | 'cops' | 'settings';
interface Toast { s: string; t: number; badge: Badge | null }

/** Owns the game state and the flow between screens. Drawing lives in ui/. */
@ccclass('Main')
export class Main extends Component {
    ui!: Kit;
    back!: Backdrop;
    hud!: Pen; pop!: Pen; top!: Pen;
    save!: Save;
    snd!: Sound;
    scr: Screen = 'title';
    run: Run | null = null;
    world: World | null = null;
    wv: WorldView | null = null;
    paused = false;
    keys: Record<number, boolean> = {};
    /** Campaign: the level being played, the one on the card, and what came out of it. */
    lvl: LevelDef | null = null;
    sel = 1;
    facts: Facts | null = null;
    report: Report | null = null;
    nightResult: ReturnType<World['result']> | null = null;
    overInfo = { won: false, rep: 0, score: 0, best: false };
    confirm: '' | 'new' | 'daily' | 'reset' | 'sure' = '';
    look = ''; lookKind: 'perk' | 'gadget' = 'perk'; // what the loadout screen explains
    readonly scenes = SCENES;
    readonly icon = icon;
    private live!: Pen;
    private stageNode!: Node;
    private map!: LevelMap;
    private play!: Hud;
    private scene = new Scene();
    private result = new Result();
    private toasts: Toast[] = [];
    private overT = 0;
    private track = { hidden: 0, moves: 0, by: '' as EnemyId | '', gadgets: 0, hits: 0 };
    private pace = new Quality();
    private lag = 0; private even = false;
    private metT = 0;

    onLoad() {
        try { const [v, at] = (sys.localStorage.getItem(SPEED_KEY) || '0:0').split(':').map(Number); if (v > 0 && Date.now() - at < 14 * 864e5) { this.pace = new Quality(v); this.tune(false); } } catch (e) { /* storage unavailable */ }
        this.save = loadSave();
        claim(this.save);
        setLang(this.save.lang);
        this.snd = new Sound();
        const still = new Painter(this.node, 'city');
        this.live = new Pen(this.node, 'background');
        this.map = new LevelMap(this.node);
        this.stageNode = child(this.node, 'stage');
        this.hud = new Pen(this.node, 'hud');
        this.pop = new Pen(this.node, 'popup');
        this.top = new Pen(this.node, 'top');
        this.back = new Backdrop(still, this.live);
        this.ui = new Kit(this.hud, this.pop, this.top);
        this.ui.snd = (n) => this.snd.play(n);
        this.ui.buzz = (ms) => { const n = (globalThis as any).navigator; if (this.save.vibrate && n && n.vibrate) try { n.vibrate(ms); } catch (e) { /* not supported */ } };
        this.play = new Hud(this);
        this.applySettings();
        input.on(Input.EventType.TOUCH_START, this.onStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onMove, this);
        input.on(Input.EventType.TOUCH_END, this.onEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        const doc = (globalThis as any).document;
        // Phone calls, app switches and tab changes must not get anyone arrested.
        const leave = () => { this.ui.fingers.clear(); this.keys = {}; if (this.scr === 'game') this.pause(true); };
        if (doc && doc.addEventListener) { doc.addEventListener('visibilitychange', () => { if (doc.hidden) leave(); else if (!this.inHeist) refresh(this.save); }); (globalThis as any).addEventListener('blur', leave); }
        this.ui.layout(false);
    }

    onDestroy() {
        input.off(Input.EventType.TOUCH_START, this.onStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onMove, this);
        input.off(Input.EventType.TOUCH_END, this.onEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }

    // ------------------------------------------------------------ input
    private get inHeist() { return this.scr === 'game' && !this.paused && !!this.world; }
    private spot(e: EventTouch) { const p = e.touch!.getUILocation(); return { x: p.x - this.ui.W / 2, y: p.y - this.ui.H / 2 }; }
    private onStart(e: EventTouch) { const p = this.spot(e); this.ui.start(e.touch!.getID(), p.x, p.y, this.inHeist ? (this.world!.outcome ? 'none' : this.play.claim(p.x, p.y)) : 'ui'); }
    private onMove(e: EventTouch) { const p = this.spot(e); this.ui.move(e.touch!.getID(), p.x, p.y); }
    private onEnd(e: EventTouch) { const p = this.spot(e); this.ui.end(e.touch!.getID(), p.x, p.y); }
    private onCancel(e: EventTouch) { this.ui.fingers.delete(e.touch!.getID()); }
    private onKeyUp(e: EventKeyboard) { this.keys[e.keyCode] = false; }
    private onKeyDown(e: EventKeyboard) {
        const k = e.keyCode;
        if (this.keys[k]) return;
        this.keys[k] = true;
        if (this.inHeist) { if (k === KeyCode.ESCAPE || k === KeyCode.KEY_P) this.pause(true); else this.play.key(k); return; }
        if (k === KeyCode.ESCAPE || (k === KeyCode.KEY_P && this.paused)) this.ui.back = true;
        if (k === KeyCode.ENTER || k === KeyCode.SPACE) this.ui.ok = true;
    }

    // ------------------------------------------------------------ helpers for the screens
    go(s: Screen) {
        this.scr = s;
        this.ui.st = 0; this.ui.tap = null; this.ui.ok = this.ui.back = false; this.ui.fingers.clear();
        this.confirm = '';
        this.lag = 0;
        if (s === 'loadout') this.look = '';
        if (s === 'result') this.result.begin(this);
    }
    /** Once a heist is decided there is nothing left to pause: the menu could only throw the win away. */
    pause(on: boolean) { if (this.paused === on || (on && this.world && this.world.outcome)) return; this.paused = on; this.play.sure = false; this.ui.st = 0; this.ui.tap = null; this.ui.fingers.clear(); this.keys = {}; }
    note(s: string) { this.toasts = this.toasts.filter((t) => t.badge); this.toasts.unshift({ s, t: 0, badge: null }); }
    badges(list: Badge[]) { for (const b of list) this.toasts.push({ s: b.name, t: 0, badge: b }); }
    setLanguage(l: 'he' | 'en') { this.save.lang = l; setLang(l); this.hud.forget(); this.pop.forget(); this.top.forget(); store(this.save); this.ui.st = 0; }
    applySettings(keep = false) { const s = this.save; this.snd.sound = s.sound; this.snd.music = s.music; this.ui.reduced = s.reduced; if (this.wv) this.wv.reduced = s.reduced; if (keep) store(s); }
    wipe() { const o = this.save, s = (this.save = freshSave()); UPGRADE_IDS.forEach((u) => (s.up[u] = 0)); s.sound = o.sound; s.music = o.music; s.lefty = o.lefty; s.lang = o.lang; s.reduced = o.reduced; s.vibrate = o.vibrate; s.born = Date.now(); claim(s); store(s, true); this.run = null; this.lvl = null; this.sel = 1; this.map.focus(this.ui, 1); this.go('title'); this.note('Everything was deleted. A fresh start!'); }
    today(): string { const d = new Date(), z = (n: number) => ('0' + n).slice(-2); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }

    // ------------------------------------------------------------ campaign
    /** Shows a story scene once, then goes on. */
    private tell(key: string, next: () => void) {
        const lines = SCENES[key];
        if (!lines || !lines.length || this.save.story[key]) { next(); return; }
        this.save.story[key] = true;
        store(this.save);
        this.scene.play(key, lines, next);
        this.go('story');
        this.snd.play('page');
    }
    /** From the map or the result towards a level: story first, then the card. The very first level starts at once. */
    openLevel(id: number) {
        if (!unlocked(this.save, id)) return;
        this.sel = id;
        const ch = chapterOf(id).id, next = () => { if (id === 1 && !this.save.stars[1]) this.startLevel(1); else this.go('card'); };
        if (id % 10 === 1) this.tell('c' + ch, next); else if (isBoss(id)) this.tell('b' + ch, next); else next();
    }
    startLevel(id: number) {
        const def = levelById(id), again = this.lvl === def && (this.scr === 'game' || this.scr === 'fail');
        this.sel = id;
        this.lvl = def;
        this.run = campaignRun(def, this.save.up, loadoutOf(this.save));
        this.enter(new World(levelContract(def), this.run), again);
    }
    /** After a win: the closing scene of a chapter belongs right behind its boss. */
    leaveResult(next: () => void) { const id = this.report!.def.id; store(this.save); if (isBoss(id)) this.tell('w' + chapterOf(id).id, next); else next(); }
    nextLevel() { const id = this.report!.def.id; this.leaveResult(() => { if (isBoss(id)) this.toMap(id); else this.openLevel(id + 1); }); }
    toMap(from = 0) { const now = current(this.save); this.map.focus(this.ui, now, from && from !== now ? from : 0); this.go('map'); if (from) this.snd.play('swoosh'); }
    skip(id: number) { skipLevel(this.save, id); store(this.save); this.toMap(id); this.note('You can come back for the stars later'); }
    quitLevel() { this.paused = false; this.closeWorld(); this.toMap(); }

    // ------------------------------------------------------------ night run
    startRun(daily: boolean) {
        const day = this.today(), seed = daily ? hash(...day.split('-').map(Number), 77) : Math.floor(Math.random() * 0x7fffffff), none = {} as Save['up'];
        UPGRADE_IDS.forEach((u) => (none[u] = 0));
        // Everyone plays the daily heist with the same kit, so scores can be compared.
        this.run = newRun(seed, daily ? none : this.save.up, daily ? day : '');
        this.save.runs++;
        if (daily && this.save.lastDaily !== day) { this.save.lastDaily = day; this.save.stats.days++; }
        this.openContracts();
    }
    openContracts() {
        const r = this.run!;
        r.phase = 'contracts';
        r.offers = makeContracts(mulberry(hash(r.seed, r.stage, 11)), r.stage);
        this.save.run = r;
        store(this.save);
        this.go('contracts');
    }
    /** Plays on a copy: gadgets used or found only count in the saved run once the heist is over. */
    startHeist(i: number) { this.lvl = null; this.run = { ...this.run!, gadgets: { ...this.run!.gadgets } }; this.enter(new World(this.run!.offers[i], this.run!), false); }
    resume() { this.run = this.save.run!; this.lvl = null; if (this.run.phase === 'contracts') this.openContracts(); else this.go(this.run.phase); }

    private finishHeist() {
        const run = this.run!, w = this.world!, res = (this.nightResult = w.result());
        countHeist(this.save, this.facts!);
        run.cash += res.total;
        run.earned += res.total;
        run.hp = w.p.hp;
        if (res.ghost) run.ghosts++;
        run.stage++;
        run.healed = false;
        if (run.stage < STAGES) { const n = 3 + (run.daily ? 0 : this.save.up.choice); run.perkOffer = offerPerks(mulberry(hash(run.seed, run.stage, 23)), run, n); run.phase = 'perks'; this.save.run = run; }
        this.badges(award(this.save, this.facts, 0));
        // The last heist is banked at once, so closing the game on the result screen cannot lose the win.
        if (run.stage >= STAGES) this.settle(true);
        store(this.save);
        this.closeWorld();
        this.go('result');
    }

    endRun(won: boolean) {
        if (!won && this.world) countHeist(this.save, this.facts || this.look2());
        this.settle(won);
        this.closeWorld();
        this.go('over');
    }
    /** Pays out a night run and closes it. */
    private settle(won: boolean) {
        const run = this.run!, s = this.save;
        const rep = Math.round((run.stage * 3 + run.ghosts * 2 + run.earned / 900 + (won ? 25 : 0) + 1) * (1 + s.up.rep * 0.2));
        const best = run.earned > (run.daily ? s.daily[run.daily] || 0 : s.best);
        s.rep += rep;
        s.stats.rep += rep;
        if (won) s.wins++;
        s.bestStage = Math.max(s.bestStage, run.stage);
        if (run.daily) s.daily = { [run.daily]: Math.max(run.earned, s.daily[run.daily] || 0) }; else s.best = Math.max(s.best, run.earned);
        s.run = null;
        this.badges(award(s, null, 0));
        store(s);
        this.overInfo = { won, rep, score: run.earned, best: best && run.earned > 0 };
    }

    share() {
        const run = this.run!, g = globalThis as any, n = g.navigator;
        const url = g.location && /^https?:/.test(g.location.href) ? ' ' + g.location.href.split(/[?#]/)[0] : '';
        const text = tr(run.daily ? 'NIGHT HEIST daily {0}: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!' : 'NIGHT HEIST: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!', run.daily, money(run.earned), run.stage, STAGES, run.ghosts) + url;
        const copy = () => { if (n && n.clipboard) n.clipboard.writeText(text).then(() => this.note('Copied! Paste it in the family chat'), () => this.note('Could not copy')); else this.note('Sharing is not available here'); };
        if (n && n.share) n.share({ text }).catch((e: any) => { if (e && e.name !== 'AbortError') copy(); }); else copy();
    }

    // ------------------------------------------------------------ a heist
    private enter(w: World, again: boolean) {
        this.closeWorld();
        this.world = w;
        this.stageNode.active = true; // light layers need a live parent
        this.wv = new WorldView(this.stageNode, w);
        Object.assign(this.wv, { outfit: this.save.outfit, reduced: this.save.reduced, lite: this.pace.level === SHARP.length - 1 });
        this.pace.rest();
        this.paused = false;
        this.overT = 0;
        this.facts = null;
        this.track = { hidden: 0, moves: 0, by: '', gadgets: 0, hits: 0 };
        this.metT = 0;
        // The first visit starts with a look round, from the prize back to the van.
        const tour = !!this.lvl && !again && !this.save.stars[this.lvl.id];
        if (tour) this.wv.look();
        this.play.begin(w, again, tour);
        this.go('game');
        this.snd.play(tour && w.guards.some((g) => g.def.boss) ? 'boss' : 'start');
    }
    /** Applies the sharpness that fits this device and remembers it for two weeks. */
    private tune(keep = true) {
        const v = this.pace.level, scale = (globalThis as any).heistSharpness;
        if (scale) scale(SHARP[v]);
        if (this.wv) this.wv.lite = v === SHARP.length - 1;
        if (keep) try { sys.localStorage.setItem(SPEED_KEY, v + ':' + Date.now()); } catch (e) { /* storage unavailable */ }
    }
    closeWorld() { if (this.wv) { this.wv.destroy(); this.wv = null; } }
    private look2() { return factsOf(this.world!, this.track); }

    private game(dt: number) {
        const w = this.world!, wv = this.wv!, tk = this.track;
        if (this.paused) { this.play.pauseMenu(w); return; }
        if (this.pace.frame(dt)) this.tune();
        const inp = this.play.read(), step = w.outcome ? dt * 0.25 : dt;
        if (wv.tour > 0 && (this.ui.fingers.size || inp.mx || inp.my || inp.actionDown || inp.dash || inp.gadget)) wv.skip();
        if (w.outcome) this.overT += dt; else if (wv.tour <= 0) {
            const hp = w.p.hp, id = w.run.sel, had = w.run.gadgets[id];
            w.step(dt * wv.slow, inp);
            if (w.p.hp < hp) { this.ui.buzz(120); tk.hits += hp - w.p.hp; this.blame(w); }
            if (w.run.gadgets[id] < had) tk.gadgets++;
            if (w.p.hidden) tk.hidden += dt;
            for (const e of w.events) if (e.t === 'style') tk.moves++;
            this.metT -= dt;
            if (this.metT <= 0) { this.metT = 0.4; for (const g of w.guards) if (g.vis > 0.5) this.save.met[g.id] = true; }
        }
        const chase = w.alarm > 0 || w.guards.some((g) => g.state === 'chase');
        this.snd.tension = chase ? 2 : w.guards.some((g) => g.state !== 'patrol' && g.state !== 'ko') ? 1 : 0;
        wv.draw(step, this.ui.W, this.ui.H, (n, v) => this.snd.play(n, v));
        if (!w.outcome) { this.play.draw(w, wv, dt, chase); return; }
        const won = w.outcome === 'won', a = clamp(this.overT * 3, 0, 1);
        if (!this.facts) this.facts = this.look2();
        this.pop.rect(-this.ui.W / 2, -this.ui.H / 2, this.ui.W, this.ui.H, won ? '#0d2a22' : INK, a * 0.6);
        this.pop.zoom = 1.6 - 0.6 * outCubic(this.overT / 0.3);
        this.pop.fit(won ? 'ESCAPED!' : 'BUSTED!', 0, 30, 88, this.ui.W - 60, won ? MINT : RED, 1, a);
        this.pop.zoom = 1;
        if (!this.lvl) { if (this.overT > 1.2) { if (won) this.finishHeist(); else this.endRun(false); } return; }
        if (won && this.overT > 0.9) {
            this.report = winLevel(this.save, this.lvl, this.facts);
            store(this.save);
            this.badges(this.report.badges);
            this.closeWorld();
            this.go('result');
        } else if (!won && this.overT > 0.55) { this.badges(loseLevel(this.save, this.lvl, this.facts)); store(this.save); this.go('fail'); this.snd.play('fail'); }
    }
    /** Remembers who landed the hit, for the hint after a failure. */
    private blame(w: World) { let bd = 1e9; for (const g of w.guards) if (g.state !== 'ko' && g.state !== 'stunned') { const d = dist(g.x, g.y, w.p.x, w.p.y) - (g.state === 'chase' ? 3 : 0) - (g.def.shoots && g.state === 'chase' ? 4 : 0); if (d < bd) { bd = d; this.track.by = g.id; } } }

    // ------------------------------------------------------------ frame
    update(dt: number) {
        const ui = this.ui, s = this.scr;
        dt = Math.min(dt, 0.1);
        // A menu where nothing happens is redrawn at half the frame rate to save battery.
        this.even = !this.even;
        if (s !== 'game' && !ui.busy && !ui.tap && !ui.ok && !ui.back && !ui.fingers.size && !this.toasts.length && ui.st > 0.7 && this.even) { this.lag += dt; this.sound(); return; }
        dt += this.lag;
        this.lag = 0;
        ui.t += dt;
        ui.st += dt;
        const tall = ui.portrait, changed = ui.layout(s === 'game' && !this.paused);
        // Turning the phone takes both thumbs off the controls.
        if (tall !== ui.portrait && s === 'game') { this.pause(true); ui.layout(!this.paused); }
        ui.busy = false;
        ui.touching = false;
        if (ui.fingers.size) ui.fingers.forEach((f) => { if (f.role === 'ui') ui.touching = true; });
        const world = s === 'game' || s === 'fail';
        this.stageNode.active = world;
        this.map.show(s === 'map');
        this.back.show(!world && s !== 'map');
        if (changed && world && this.wv && (this.paused || s === 'fail')) this.wv.draw(0, ui.W, ui.H, () => undefined);
        this.live.begin(); this.hud.begin(); this.pop.begin(); this.top.begin();
        switch (s) {
        case 'title': drawTitle(this); break;
        case 'map': this.map.draw(this, dt); break;
        case 'card': drawCard(this); break;
        case 'loadout': drawLoadout(this); break;
        case 'story': this.scene.draw(this, dt); break;
        case 'game': this.game(dt); break;
        case 'result': if (this.lvl) this.result.draw(this, dt); else drawNightResult(this); break;
        case 'fail': drawFail(this); break;
        case 'night': drawNight(this); break;
        case 'contracts': drawContracts(this); break;
        case 'perks': drawPerks(this); break;
        case 'shop': drawShop(this); break;
        case 'over': drawOver(this); break;
        case 'hideout': drawHideout(this); break;
        case 'outfits': drawOutfits(this); break;
        case 'badges': drawBadges(this, dt); break;
        case 'stats': drawStats(this, dt); break;
        case 'help': drawHelp(this, dt); break;
        case 'cops': drawCops(this, dt); break;
        case 'settings': drawSettings(this); break;
        }
        this.toast(dt);
        this.veil();
        this.live.end(); this.hud.end(); this.pop.end(); this.top.end();
        ui.flush();
        this.sound();
    }

    private sound() {
        const s = this.snd, g = this.scr === 'game';
        s.playing = g && !this.paused;
        s.scene = g || this.scr === 'fail' ? 'game' : this.scr === 'result' || this.scr === 'over' ? 'result' : 'menu';
        s.chapter = this.lvl && (g || this.scr === 'fail' || this.scr === 'result' || this.scr === 'card') ? this.lvl.chapter : this.scr === 'map' || this.scr === 'card' ? chapterOf(Math.min(LAST, this.sel)).id : 0;
        s.boss = g && !!this.world && this.world.guards.some((q) => q.def.boss);
        this.snd.tick();
    }

    /** Screens slide in; a heist opens like the beam of a torch. */
    private veil() {
        const ui = this.ui, st = ui.st, k = outCubic(st / 0.26), heist = this.scr === 'game' && !this.paused, dx = ui.reduced || heist || this.scr === 'map' || this.scr === 'fail' || this.paused ? 0 : (1 - k) * 46 * (isHebrew() ? -1 : 1);
        this.hud.node.setPosition(dx, 0, 0);
        if (this.scr !== 'fail') this.pop.node.setPosition(this.scr === 'result' ? 0 : dx, 0, 0);
        if (heist && st < 0.55 && !ui.reduced && this.overT === 0) { const r = outCubic(st / 0.55) * (ui.W + ui.H) * 0.55, big = ui.W + ui.H; this.top.ring(0, 0, r + big / 2, big, '#05060d', 1); } else if (k < 1 && !this.paused && this.scr !== 'fail') this.top.rect(-ui.W / 2 - 60, -ui.H / 2, ui.W + 120, ui.H, '#0b0d1b', (1 - k) * 0.85);
    }

    private toast(dt: number) {
        const q = this.toasts[0], { ui, top: g } = this;
        if (!q || this.inHeist || this.scr === 'story' || (q.badge && this.scr === 'shop') || (this.scr === 'result' && !!this.lvl && this.result.wrapped)) return;
        if (!q.t && q.badge) { this.snd.play('badge'); ui.buzz(25); }
        q.t += dt;
        const life = q.badge ? 3 : 2.3, a = clamp((life - q.t) * 5, 0, 1), k = outCubic(q.t / 0.3);
        if (q.t > life) { this.toasts.shift(); return; }
        if (q.badge) {
            // Wide screens have room at the side. On tall ones titles stay visible above it.
            const col = (ui.W - 640) / 2 - 24, side = !ui.portrait && col > 260, w = side ? Math.min(420, col) : Math.min(560, ui.W - 40), at = side ? this.scr === 'over' : this.scr !== 'result' && (ui.portrait || this.scr !== 'fail'), y = at ? ui.T - (ui.portrait && this.scr !== 'fail' && this.scr !== 'over' ? 236 : 124) + (1 - k) * 160 : ui.B + (ui.portrait ? 246 + clamp((ui.H - 1280) / 6, 0, 44) : 12) - (1 - k) * 60;
            g.node.setPosition((side ? ui.L + 16 + w / 2 : at || ui.portrait ? 0 : ui.L / 2) * (ui.mir ? -1 : 1), 0, 0);
            g.round(-w / 2, y - 6, w, 104, 26, '#05060d', 0.6 * a); g.round(-w / 2, y, w, 104, 26, '#262048', a); g.frame(-w / 2, y, w, 104, 26, 3, q.badge.color, a);
            g.circle(-w / 2 + 60, y + 52, 38, '#0b0d1c', 0.7 * a); icon(g, q.badge.icon, -w / 2 + 60, y + 52, 1.15, q.badge.color, a);
            g.fit('NEW BADGE', -w / 2 + 114, y + 74, 22, w - 140, GOLD, 0, a); g.fit(q.s, -w / 2 + 114, y + 36, 32, w - 140, TXT, 0, a);
        } else {
            const w = Math.min(ui.W - 30, g.widthOf(q.s, 27) + 60), y = ui.B + (ui.portrait ? 190 : 130) - (1 - k) * 40;
            g.round(-w / 2, y - 34, w, 68, 24, '#05060d', 0.94 * a); g.frame(-w / 2, y - 34, w, 68, 24, 2, '#5a6088', a); g.fit(q.s, 0, y, 27, w - 44, TXT, 1, a);
        }
    }
}
