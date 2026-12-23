import { Contract, ENEMIES, EnemyDef, EnemyId, GADGET_IDS, GadgetId, MODS, PerkId, Run, STAGES, StarGoal, enemyRoster } from './data';
import { Item, Level, T, generate } from './level';
import { tr } from './i18n';
import { angDiff, clamp, dist, lerp, mulberry, pick, Rng, turnTo } from './util';

export type GState = 'patrol' | 'suspicious' | 'investigate' | 'chase' | 'search' | 'stunned' | 'ko';

export interface Guard {
    id: EnemyId; def: EnemyDef;
    x: number; y: number; ang: number; aim: number;
    state: GState; meter: number; t: number; // t = time left or spent in the state
    route: number[]; ri: number; wait: number;
    path: number[]; pi: number; repath: number;
    lastX: number; lastY: number; lost: number;
    seen: boolean; vis: number; // vis: how clearly the player can see this guard
    radio: number; shot: number; charge: number; step: number; walk: number; hunts: number; stuck: number; look: number; moving: boolean;
    mark: boolean; // carries the vault key
    skill: number; // boss ability: seconds until the next use
    wind: number; // boss ability wind-up, > 0 while telegraphing
    skillX: number; skillY: number; // where the ability is aimed
    act: '' | 'charge' | 'scan' | 'whistle' | 'throw'; // ability in progress
}
export interface Shot { x: number; y: number; dx: number; dy: number; t: number }
export interface Smoke { x: number; y: number; t: number; r: number }
export interface Ping { x: number; y: number; t: number; r: number; kind: 'step' | 'noise' | 'radio' | 'emp' }
export interface Thrown { type: 'coin' | 'steak'; x: number; y: number; sx: number; sy: number; ex: number; ey: number; t: number; dur: number }
export interface Bait { x: number; y: number; t: number }
export interface Friend { x: number; y: number; ang: number; walk: number; moving: boolean; down: boolean; hidden: boolean }
export interface Drill { x: number; y: number; t: number; need: number; jam: boolean }
export interface Decoy { x: number; y: number; t: number }
export interface Flash { x: number; y: number; sx: number; sy: number; ex: number; ey: number; t: number; dur: number }
/** Skill check while working: needle and zone positions run 0..1 round the ring. */
export interface Check { needle: number; at: number; width: number }
/** 'style' events carry a callout in name and its points in value. */
export interface GameEvent { t: 'sfx' | 'text' | 'burst' | 'shake' | 'style'; value?: number; name: string; x: number; y: number; color?: string }

export interface Input { mx: number; my: number; action: boolean; actionDown: boolean; dash: boolean; gadget: boolean }
export type Outcome = '' | 'won' | 'busted';

export interface Player {
    x: number; y: number; ang: number; hp: number; hidden: Item | null; inv: number; dash: number; dashCd: number; dx: number; dy: number;
    ghost: number; step: number; walk: number; speed: number; sneaking: boolean; lit: number; shield: boolean; seenBy: number; card: boolean;
}

const KO_TIME = 26;

export class World {
    lv: Level;
    guards: Guard[] = [];
    shots: Shot[] = [];
    smokes: Smoke[] = [];
    pings: Ping[] = [];
    thrown: Thrown[] = [];
    baits: Bait[] = [];
    events: GameEvent[] = [];
    trail: { x: number; y: number; t: number }[] = [];
    p: Player;
    time = 0;
    alarm = 0;
    alarms = 0;
    spotted = 0;
    kos = 0;
    loot = 0;
    bagged = false; // objective completed
    outcome: Outcome = '';
    target: Item | null = null; // interactable in reach
    victim: Guard | null = null; // guard in takedown range
    offline = 0; // cameras and lasers disabled
    follower: Friend | null = null; // rescue
    drill: Drill | null = null;
    carrying = false; // heavy loot in hand
    hasKey = false; // pickpocket objective: vault key taken
    decoys: Decoy[] = [];
    flashes: Flash[] = []; // flashbangs in the air
    blind = 0; // seconds left of being dazzled
    cloak = 0; // seconds of Vanish Spray left
    check: Check | null = null;
    style = 0;
    hits = 0;
    gadgetsUsed = 0;
    message = '';
    messageT = 0;
    reinforce: { t: number; id: EnemyId }[] = [];
    kaneT = 14;
    timerFired = false;
    totalLoot = 0;
    private rnd: Rng = Math.random;
    private trailT = 0;
    private aimed: Item | null = null;

    constructor(public c: Contract, public run: Run) {
        this.lv = generate(c);
        const lv = this.lv, r = mulberry(c.seed ^ 0x5bd1e995);
        this.p = {
            x: lv.exitX, y: lv.exitY, ang: 0, hp: run.hp, hidden: null, inv: 0, dash: 0, dashCd: 0, dx: 1, dy: 0, ghost: 0, step: 0, walk: 0, speed: 0,
            sneaking: true, lit: 0, shield: this.has('insulated'), seenBy: 0, card: false,
        };
        this.totalLoot = lv.loot.reduce((a, l) => a + l.value, 0);
        if (this.has('hacker')) this.offline = 30;
        const far = lv.rooms.filter((q) => q.depth >= 2);
        const near = lv.rooms.filter((q) => q.depth === 1);
        enemyRoster(r, c).forEach((id, i) => {
            // The first guard watches the vault area, the rest spread out.
            const home = i === 0 ? pick(r, far.filter((q) => q.depth >= 2 && q.id !== lv.vaultRoom).concat(lv.rooms[lv.vaultRoom])) : pick(r, far);
            const route: number[] = [];
            const pool = far.concat(near).filter((q) => q.id !== home.id);
            const stops = [home];
            for (let k = 0; k < 2 + (r() < 0.5 ? 1 : 0); k++) {
                const last = stops[stops.length - 1];
                const linked = pool.filter((q) => last.links.indexOf(q.id) >= 0 && stops.indexOf(q) < 0);
                stops.push(linked.length ? pick(r, linked) : pick(r, pool));
            }
            for (const s of stops) for (let n = 0; n < 2; n++) {
                const t = this.floorIn(r, s.id);
                if (t) route.push(t[0], t[1]);
            }
            this.addGuard(id, route[0], route[1], route);
        });
    }

    has(p: PerkId): boolean { return this.run.perks.indexOf(p) >= 0; }

    private floorIn(r: Rng, room: number): [number, number] | null {
        const q = this.lv.rooms[room];
        for (let k = 0; k < 40; k++) {
            const x = q.x + Math.floor(r() * q.w), y = q.y + Math.floor(r() * q.h);
            if (this.lv.tile(x, y) === T.FLOOR) return [x + 0.5, y + 0.5];
        }
        return null;
    }

    private addGuard(id: EnemyId, x: number, y: number, route: number[]): Guard {
        const g: Guard = {
            id, def: ENEMIES[id], x, y, ang: Math.random() * 6.28, aim: 0, state: 'patrol', meter: 0, t: 0, route, ri: 0, wait: Math.random() * 2,
            path: [], pi: 0, repath: 0, lastX: x, lastY: y, lost: 0, seen: false, vis: 0, radio: 0, shot: 0, charge: 0, step: 0, walk: 0, hunts: 0, stuck: 0, look: 0, moving: false, mark: false, skill: 8, wind: 0, skillX: 0, skillY: 0, act: '',
        };
        this.guards.push(g);
        return g;
    }

    sfx(name: string, x = this.p.x, y = this.p.y) { this.events.push({ t: 'sfx', name, x, y }); }
    text(name: string, x: number, y: number, color = '#ffffff') { this.events.push({ t: 'text', name: tr(name), x, y, color }); }
    burst(x: number, y: number, color: string) { this.events.push({ t: 'burst', name: '', x, y, color }); }
    say(m: string, t = 3) { this.message = tr(m); this.messageT = t; }

    // ------------------------------------------------------------ objective helpers
    objectiveItems(): Item[] {
        const type = this.c.objective === 'artifacts' ? 'artifact' : 'safe';
        return this.lv.items.filter((i) => i.type === type);
    }
    terminals(): Item[] { return this.lv.items.filter((i) => i.type === 'terminal'); }

    /** Where the player should head next. */
    goal(): { x: number; y: number } {
        if (this.bagged) return { x: this.lv.exitX, y: this.lv.exitY };
        const t = this.terminals().filter((i) => !i.done);
        const list = t.length ? t : this.objectiveItems().filter((i) => !i.done);
        let best = list[0], bd = 1e9;
        for (const i of list) { const d = dist(i.x, i.y, this.p.x, this.p.y); if (d < bd) { bd = d; best = i; } }
        // Stay on the same target unless another one is clearly closer, so the arrow does not flicker.
        const cur = this.aimed;
        if (cur && best && list.indexOf(cur) >= 0 && bd > dist(cur.x, cur.y, this.p.x, this.p.y) * 0.45) return cur;
        this.aimed = best || null;
        return best || { x: this.lv.exitX, y: this.lv.exitY };
    }

    goalText(): string {
        if (this.bagged) return tr('Get back to the van!');
        const t = this.terminals();
        const left = t.filter((i) => !i.done).length;
        if (left) return tr('Hack the terminals  {0}/{1}', t.length - left, t.length);
        if (this.c.objective === 'artifacts') { const a = this.objectiveItems(); return tr('Steal the artifacts  {0}/{1}', a.filter((i) => i.done).length, a.length); }
        return tr('Crack the safe: {0}', tr(this.lv.theme.prize));
    }

    // ------------------------------------------------------------ noise and alarm
    noise(x: number, y: number, radius: number, show = true) {
        if (show) this.pings.push({ x, y, t: 0, r: radius, kind: 'noise' });
        for (const g of this.guards) {
            if (g.state === 'ko' || g.state === 'stunned' || g.state === 'chase' || g.id === 'drone') continue;
            const d = dist(g.x, g.y, x, y);
            if (d > radius || (d > radius * 0.65 && !this.lv.los(g.x, g.y, x, y))) continue;
            this.investigate(g, x, y);
        }
    }

    private investigate(g: Guard, x: number, y: number) {
        if (g.state !== 'investigate' && g.state !== 'search') this.sfx('huh', g.x, g.y);
        g.state = 'investigate';
        g.lastX = x + (this.rnd() - 0.5) * 0.8;
        g.lastY = y + (this.rnd() - 0.5) * 0.8;
        g.t = 0;
        g.wait = 0.45;
        g.repath = 0;
        g.path = [];
    }

    raiseAlarm(x: number, y: number, why: string) {
        if (this.alarm <= 0) {
            this.alarms++;
            this.sfx('alarm');
            this.say(why, 3);
            // Reinforcements grow with every alarm but stay beatable.
            const n = Math.min(3, this.alarms) + (this.c.stage >= 5 ? 1 : 0);
            if (this.guards.length < 20) for (let i = 0; i < n; i++) this.reinforce.push({ t: 6 + i * 1.4, id: this.c.stage >= 5 && i === 0 ? 'swat' : 'cop' });
        }
        this.alarm = 18;
        for (const g of this.guards) if ((g.state === 'patrol' || g.state === 'suspicious' || g.state === 'search') && dist(g.x, g.y, x, y) < 15) this.investigate(g, x, y);
    }

    // ------------------------------------------------------------ main step
    step(dt: number, inp: Input) {
        if (this.outcome) return;
        dt = Math.min(dt, 0.05);
        this.time += dt;
        if (this.messageT > 0) this.messageT -= dt;
        if (this.offline > 0) this.offline -= dt;
        if (this.alarm > 0) this.alarm -= dt;
        for (const l of this.lv.lasers) { l.t = (l.t + dt) % l.period; l.active = this.offline <= 0 && l.t < l.period * l.on; }
        this.updateDoors(dt);
        this.updatePlayer(dt, inp);
        if (this.outcome) return;
        this.p.seenBy = 0;
        for (const g of this.guards) this.updateGuard(g, dt);
        this.updateCams(dt);
        this.updateMisc(dt);
        if (this.c.mod === 'timer' && !this.timerFired && this.time > 100) {
            this.timerFired = true;
            this.raiseAlarm(this.p.x, this.p.y, 'Silent alarm! Police are here!');
        }
        for (const r of this.reinforce) r.t -= dt;
        for (const r of this.reinforce.filter((q) => q.t <= 0)) {
            const route: number[] = [];
            for (let k = 0; k < 5; k++) { const t = this.floorIn(this.rnd, Math.floor(this.rnd() * this.lv.rooms.length)); if (t) route.push(t[0], t[1]); }
            // Do not materialise on top of a thief who is about to leave.
            if (dist(this.p.x, this.p.y, this.lv.exitX, this.lv.exitY) < 5) { r.t = 2; continue; }
            const g = this.addGuard(r.id, this.lv.exitX, this.lv.exitY, route);
            this.investigate(g, this.p.x, this.p.y);
            this.sfx('radio', g.x, g.y);
        }
        this.reinforce = this.reinforce.filter((q) => q.t > 0);
    }

    private updateDoors(dt: number) {
        for (const d of this.lv.doors) {
            const cx = d.x + 0.5, cy = d.y + 0.5;
            let want = !d.locked && !this.p.hidden && dist(this.p.x, this.p.y, cx, cy) < 0.95;
            // Never close on the player.
            if (dist(this.p.x, this.p.y, cx, cy) < 0.8 && d.open > 0.4) want = true;
            if (!want) for (const g of this.guards) if (dist(g.x, g.y, cx, cy) < 1.0) { want = true; break; }
            const was = d.open;
            d.open = clamp(d.open + (want ? dt * 6 : -dt * 3), 0, 1);
            if (want && was === 0) this.sfx('door', cx, cy);
        }
    }

    speedFactor(): number {
        let s = this.run.speedMul;
        if (this.has('sprinter')) s *= 1.1;
        if (this.has('adrenaline') && this.guards.some((g) => g.state === 'chase')) s *= 1.18;
        return s;
    }

    private updatePlayer(dt: number, inp: Input) {
        const p = this.p, lv = this.lv;
        p.inv = Math.max(0, p.inv - dt);
        p.dashCd = Math.max(0, p.dashCd - dt);
        p.ghost = Math.max(0, p.ghost - dt);
        let mag = Math.min(1, Math.sqrt(inp.mx * inp.mx + inp.my * inp.my));
        if (mag < 0.12) mag = 0;
        this.findTargets();
        if (inp.actionDown) this.pressAction();
        if (this.outcome) return;
        if (p.hidden) {
            p.speed = 0;
            if (mag > 0.6 || inp.dash) this.leaveHiding();
            else return;
        }
        // Holding the button works a lock, terminal or safe.
        const busy = this.holdAction(dt, inp.action && mag < 0.5);
        if (inp.dash && p.dashCd <= 0 && !busy) {
            const d = mag > 0 ? [inp.mx / (mag || 1), inp.my / (mag || 1)] : [Math.cos(p.ang), Math.sin(p.ang)];
            const n = Math.sqrt(d[0] * d[0] + d[1] * d[1]) || 1;
            p.dx = d[0] / n;
            p.dy = d[1] / n;
            p.dash = this.has('longdash') ? 0.26 : 0.18;
            p.dashCd = 2.4;
            if (this.has('ghost')) p.ghost = 0.8 + p.dash;
            this.sfx('dash');
        }
        const ox = p.x, oy = p.y;
        const solid = (x: number, y: number) => lv.solidPlayer(x, y);
        if (p.dash > 0) {
            const step = Math.min(dt, p.dash);
            p.dash -= dt;
            for (let k = 0; k < 4; k++) { p.x += p.dx * 13 * step / 4; p.y += p.dy * 13 * step / 4; lv.collide(p, 0.3, solid); }
            p.ang = Math.atan2(p.dy, p.dx);
            p.speed = 13;
            p.sneaking = false;
        } else if (mag > 0 && !busy) {
            p.sneaking = mag < 0.62;
            const v = (p.sneaking ? lerp(1.0, 2.05, mag / 0.62) : lerp(2.9, 3.85, (mag - 0.62) / 0.38)) * this.speedFactor();
            const l = Math.sqrt(inp.mx * inp.mx + inp.my * inp.my) || 1;
            const hop = Math.ceil((v * dt) / 0.15);
            for (let k = 0; k < hop; k++) { p.x += (inp.mx / l) * v * dt / hop; p.y += (inp.my / l) * v * dt / hop; lv.collide(p, 0.3, solid); }
            p.ang = turnTo(p.ang, Math.atan2(inp.my, inp.mx), dt * 14);
            p.speed = v;
        } else {
            p.speed = 0;
            p.sneaking = true;
        }
        const moved = dist(ox, oy, p.x, p.y);
        p.walk += moved;
        p.step += moved;
        const quiet = this.has('soles') ? 0.55 : 1;
        if (p.step > (p.sneaking ? 0.9 : 1.05)) {
            p.step = 0;
            const onGlass = lv.glass[lv.idx(Math.floor(p.x), Math.floor(p.y))];
            if (!p.sneaking && p.dash <= 0) {
                if (onGlass) { this.sfx('glass'); this.noise(p.x, p.y, 6.5); } else { this.sfx('step'); this.noise(p.x, p.y, 3.6 * quiet); }
            } else if (onGlass && p.dash <= 0) { this.sfx('glasssoft'); this.noise(p.x, p.y, 1.6); }
        }
        p.lit = lv.lightAt(p.x, p.y);
        // Lasers
        for (const l of lv.lasers) {
            if (!l.active) continue;
            const horiz = l.y0 === l.y1;
            const cross = horiz ? (Math.abs(p.y - l.y0) < 0.2 || (oy - l.y0) * (p.y - l.y0) < 0) && p.x > l.x0 && p.x < l.x1 : (Math.abs(p.x - l.x0) < 0.2 || (ox - l.x0) * (p.x - l.x0) < 0) && p.y > l.y0 && p.y < l.y1;
            if (cross && !(p.dash > -dt && p.speed === 13 && this.has('acrobat')) && this.alarm < 16) { this.sfx('zap'); this.raiseAlarm(p.x, p.y, 'Laser tripped!'); }
        }
        // Loot and pickups
        const reach = this.has('magnet') ? 1.9 : 0.75;
        for (const l of lv.loot) if (!l.taken && dist(l.x, l.y, p.x, p.y) < reach && (reach < 1 || lv.los(p.x, p.y, l.x, l.y))) {
            l.taken = true;
            this.gain(l.value, l.x, l.y);
        }
        for (const k of lv.pickups) if (!k.taken && dist(k.x, k.y, p.x, p.y) < 0.8) {
            if (k.type === 'heart' && p.hp >= this.run.maxHp) continue;
            k.taken = true;
            this.sfx('pickup');
            if (k.type === 'card') { p.card = true; for (const d of lv.doors) if (!d.hard) d.locked = false; this.text('KEYCARD', k.x, k.y, '#7fe0ff'); this.say('Keycard: every lock is open'); }
            if (k.type === 'heart') { p.hp++; this.text('+1 HEART', k.x, k.y, '#ff6a88'); }
            if (k.type === 'gadget') { const id = GADGET_IDS[Math.floor(this.rnd() * GADGET_IDS.length)]; this.run.gadgets[id]++; this.run.sel = id; this.text('+1 GADGET', k.x, k.y, '#8cf0a0'); }
        }
        if (inp.gadget) this.useGadget();
        this.trailT -= dt;
        if (this.trailT <= 0) { this.trailT = 0.3; this.trail.push({ x: p.x, y: p.y, t: this.time }); if (this.trail.length > 30) this.trail.shift(); }
        if (this.bagged && dist(p.x, p.y, lv.exitX, lv.exitY) < 0.9) { this.outcome = 'won'; this.sfx('win'); }
    }

    gain(v: number, x: number, y: number) {
        const g = Math.round(v * (this.has('greed') ? 1.3 : 1));
        this.loot += g;
        this.sfx('coin', x, y);
        this.text('+$' + g, x, y, '#ffd45e');
    }

    private findTargets() {
        const p = this.p;
        this.target = null;
        this.victim = null;
        if (p.hidden) { this.target = p.hidden; return; }
        let bd = 1e9;
        const here = this.lv.roomOf(p.x, p.y);
        for (const it of this.lv.items) {
            // Nothing can be used through a wall.
            if (here && it.room !== here.id) continue;
            if (it.done && it.type !== 'switch') continue;
            if (it.type === 'safe' && this.terminals().some((t) => !t.done)) continue;
            const d = dist(p.x, p.y, it.x, it.y);
            // Jobs beat furniture when both are in reach.
            const score = d - (it.need > 0 ? 2 : 0);
            if (d < (it.solid ? 1.4 : 0.85) && score < bd) { bd = score; this.target = it; }
        }
        // A lock that is closer than the item wins.
        const door = this.lockedDoor();
        if (door && this.target && dist(p.x, p.y, door.x + 0.5, door.y + 0.5) < dist(p.x, p.y, this.target.x, this.target.y)) this.target = null;
        for (const g of this.guards) {
            if (g.state === 'ko' || g.state === 'chase' || g.def.noKo || (g.def.armored && !this.has('chokehold'))) continue;
            const d = dist(p.x, p.y, g.x, g.y);
            if (d > 1.25 || !this.lv.los(p.x, p.y, g.x, g.y)) continue;
            const behind = Math.abs(angDiff(g.ang, Math.atan2(p.y - g.y, p.x - g.x))) > 1.5;
            if (behind || g.state === 'stunned') this.victim = g;
        }
    }

    /** Locked door next to the player, if any. */
    lockedDoor() {
        for (const d of this.lv.doors) if (d.locked && d.open < 0.5 && dist(this.p.x, this.p.y, d.x + 0.5, d.y + 0.5) < 1.15) return d;
        return null;
    }

    actionLabel(): string {
        if (this.p.hidden) return 'EXIT';
        if (this.victim) return 'K.O.';
        const t = this.target;
        if (t) return { safe: 'CRACK', terminal: 'HACK', artifact: 'STEAL', locker: 'HIDE', statue: 'LIFT', cell: 'FREE', vent: 'CRAWL', switch: 'LIGHTS', panel: 'HACK' }[t.type];
        const d = this.lockedDoor();
        if (d) return d.hard ? 'SEALED' : 'PICK';
        return '';
    }

    pick = { x: -1, y: -1, t: 0, need: 2.4 };
    working = 0; // 0..1 progress for the HUD

    private pressAction() {
        const p = this.p;
        if (p.hidden) { this.leaveHiding(); return; }
        if (this.victim) {
            const g = this.victim;
            g.state = 'ko';
            g.t = this.has('chokehold') ? 1e9 : KO_TIME;
            g.meter = 0;
            this.kos++;
            this.sfx('ko', g.x, g.y);
            this.burst(g.x, g.y, '#ffe08a');
            this.text('ZZZ', g.x, g.y, '#c8d8ff');
            p.ang = Math.atan2(g.y - p.y, g.x - p.x);
            this.victim = null;
            return;
        }
        const t = this.target;
        if (!t) { const d = this.lockedDoor(); if (d && d.hard) { this.sfx('deny'); this.say('Sealed. Hack the terminals first.'); } return; }
        if (t.type === 'locker') {
            p.hidden = t;
            p.speed = 0;
            this.sfx('hide');
            // Hiding in plain sight does not work.
            for (const g of this.guards) if (g.state === 'chase' && g.lost < 0.3) { g.lastX = p.x; g.lastY = p.y; }
        } else if (t.type === 'vent' && t.link >= 0) {
            const o = this.lv.items[t.link];
            this.burst(p.x, p.y, '#8898a8');
            p.x = o.x;
            p.y = o.y;
            this.trail.length = 0;
            this.burst(p.x, p.y, '#8898a8');
            this.sfx('vent');
        } else if (t.type === 'switch') {
            const rm = this.lv.rooms[t.room];
            rm.lit = !rm.lit;
            t.done = !rm.lit;
            this.lv.computeLight();
            this.sfx('switch');
            for (const g of this.guards) if (g.state === 'patrol' && g.id !== 'drone' && this.lv.roomOf(g.x, g.y) === rm) this.investigate(g, t.x, t.y);
        }
    }

    private leaveHiding() {
        const p = this.p;
        p.hidden = null;
        this.sfx('hide');
    }

    private holdAction(dt: number, held: boolean): boolean {
        this.working = 0;
        const p = this.p, rate = dt * (this.has('hands') ? 1.67 : 1);
        if (!held) return false;
        const t = this.target;
        if (t && t.need > 0 && !t.done) {
            t.progress += rate;
            this.working = clamp(t.progress / t.need, 0, 1);
            p.ang = turnTo(p.ang, Math.atan2(t.y - p.y, t.x - p.x), dt * 12);
            if (Math.floor(t.progress * 5) !== Math.floor((t.progress - rate) * 5)) this.sfx(t.type === 'safe' ? 'dial' : t.type === 'artifact' ? 'saw' : 'beep');
            if (t.progress >= t.need) this.complete(t);
            return true;
        }
        const d = t ? null : this.lockedDoor();
        if (d && !d.hard) {
            if (this.pick.x !== d.x || this.pick.y !== d.y) { this.pick.x = d.x; this.pick.y = d.y; this.pick.t = 0; }
            this.pick.t += rate;
            this.working = clamp(this.pick.t / this.pick.need, 0, 1);
            if (Math.floor(this.pick.t * 5) !== Math.floor((this.pick.t - rate) * 5)) this.sfx('dial');
            if (this.pick.t >= this.pick.need) { d.locked = false; this.sfx('unlock'); this.text('UNLOCKED', d.x + 0.5, d.y + 0.5, '#8cf0a0'); }
            return true;
        }
        return false;
    }

    private complete(t: Item) {
        t.done = true;
        this.burst(t.x, t.y, this.lv.theme.accent);
        if (t.type === 'panel') { this.offline = 32; this.sfx('unlock'); this.say('Cameras and lasers offline for 32s'); return; }
        if (t.type === 'terminal') {
            this.sfx('unlock');
            if (this.terminals().every((i) => i.done)) { for (const d of this.lv.doors) { d.locked = false; d.hard = false; } this.say('Vault door released!'); }
            return;
        }
        const items = this.objectiveItems();
        if (items.every((i) => i.done)) {
            this.bagged = true;
            this.sfx('jackpot');
            this.say(tr('Got it: {0}. Now get out!', tr(this.lv.theme.prize)), 4);
            this.text('JACKPOT', t.x, t.y, '#ffd45e');
            // The place wakes up a little once the prize is gone.
            this.noise(t.x, t.y, 5 + this.c.stage * 0.4);
        } else this.sfx('unlock');
    }

    // ------------------------------------------------------------ gadgets
    private useGadget() {
        const p = this.p, run = this.run, id = run.sel, lv = this.lv;
        if (run.gadgets[id] <= 0) { this.sfx('deny'); return; }
        const cx = Math.cos(p.ang), cy = Math.sin(p.ang);
        if (id === 'coin' || id === 'steak') {
            const d = Math.max(0.3, lv.ray(p.x, p.y, cx, cy, id === 'coin' ? 6 : 3.5) - 0.4);
            this.thrown.push({ type: id, x: p.x, y: p.y, sx: p.x, sy: p.y, ex: p.x + cx * d, ey: p.y + cy * d, t: 0, dur: 0.25 + d * 0.07 });
            this.sfx('throw');
        } else if (id === 'smoke') this.dropSmoke();
        else if (id === 'dart') {
            let best: Guard | null = null, bd = 8;
            for (const g of this.guards) { const d = dist(g.x, g.y, p.x, p.y); if (g.state !== 'ko' && !g.def.noKo && d < bd && lv.los(p.x, p.y, g.x, g.y)) { bd = d; best = g; } }
            if (!best) { this.sfx('deny'); this.say('No human target in sight'); return; }
            best.state = 'ko';
            best.t = this.has('chokehold') ? 1e9 : KO_TIME;
            best.meter = 0;
            this.kos++;
            p.ang = Math.atan2(best.y - p.y, best.x - p.x);
            this.sfx('dart');
            this.burst(best.x, best.y, '#8cf0a0');
        } else {
            this.sfx('emp');
            this.pings.push({ x: p.x, y: p.y, t: 0, r: 8, kind: 'emp' });
            for (const c of lv.cams) if (dist(c.x, c.y, p.x, p.y) < 8) { c.off = 20; c.meter = 0; }
            this.offline = Math.max(this.offline, 6);
            for (const g of this.guards) if (g.def.mech && dist(g.x, g.y, p.x, p.y) < 8) { g.state = 'stunned'; g.t = 14; g.meter = 0; }
        }
        run.gadgets[id]--;
        if (run.gadgets[id] <= 0) this.cycleGadget();
    }

    cycleGadget() {
        const g = this.run.gadgets, i = GADGET_IDS.indexOf(this.run.sel);
        for (let k = 1; k <= GADGET_IDS.length; k++) { const id: GadgetId = GADGET_IDS[(i + k) % GADGET_IDS.length]; if (g[id] > 0) { this.run.sel = id; return; } }
    }

    private dropSmoke() { this.smokes.push({ x: this.p.x, y: this.p.y, t: 6.5, r: 2.1 }); this.sfx('smoke'); }

    private smoked(ax: number, ay: number, bx: number, by: number): boolean {
        for (const s of this.smokes) {
            const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-6;
            const t = clamp(((s.x - ax) * dx + (s.y - ay) * dy) / l2, 0, 1);
            if (dist(ax + dx * t, ay + dy * t, s.x, s.y) < s.r * 0.85) return true;
        }
        return false;
    }

    // ------------------------------------------------------------ detection
    /** 0 = not visible, otherwise how strongly the player is seen this frame. */
    private sees(g: Guard): number {
        const p = this.p, d = dist(g.x, g.y, p.x, p.y), def = g.def;
        if (p.hidden || p.ghost > 0) return 0;
        const lit = p.lit > 0.34 || this.c.mod === 'blackout' && def.darkMul >= 1;
        let range = def.range * (lit ? 1 : def.darkMul);
        if (g.state === 'chase' || g.state === 'search') range *= 1.2;
        if (this.alarm > 0) range *= 1.08;
        if (g.id === 'dog' && this.has('whisperer')) range *= 0.45;
        const ang = Math.abs(angDiff(g.ang, Math.atan2(p.y - g.y, p.x - g.x)));
        const inCone = d < range && ang < def.half * (g.state === 'chase' ? 1.5 : 1);
        const sense = def.sense * (p.sneaking ? 0.55 : 1) * (g.id === 'dog' && this.has('whisperer') ? 0.4 : 1);
        const near = d < sense;
        if (!inCone && !near) return 0;
        if (!this.lv.los(g.x, g.y, p.x, p.y) || this.smoked(g.x, g.y, p.x, p.y)) return 0;
        const close = 1 - clamp(d / Math.max(range, 0.1), 0, 1);
        return (0.75 + close * close * 5 + close * 1.4) * (p.sneaking ? 0.85 : 1.2) * (lit ? 1.1 : 0.8);
    }

    private startChase(g: Guard) {
        if (g.state !== 'chase') {
            this.spotted++;
            g.hunts++;
            g.radio = 0;
            g.charge = 0;
            g.shot = Math.max(g.shot, 0.7);
            this.sfx(g.id === 'dog' ? 'bark' : 'spotted', g.x, g.y);
            this.text('!', g.x, g.y + 0.6, '#ff4a5a');
            for (const o of this.guards) if (o !== g && (o.state === 'patrol' || o.state === 'suspicious') && dist(o.x, o.y, g.x, g.y) < 6) this.investigate(o, this.p.x, this.p.y);
        }
        g.state = 'chase';
        g.meter = 1;
        g.lost = 0;
        g.repath = 0;
        g.lastX = this.p.x;
        g.lastY = this.p.y;
    }

    // ------------------------------------------------------------ guard brain
    private updateGuard(g: Guard, dt: number) {
        const p = this.p, def = g.def;
        const pd = dist(g.x, g.y, p.x, p.y);
        const visible = pd < 13 && (pd < 1.2 || this.lv.los(p.x, p.y, g.x, g.y)) && !p.hidden || (p.hidden && pd < 5);
        const sense = this.has('senses') ? 13 : 7;
        g.vis = lerp(g.vis, visible ? 1 : pd < sense ? (this.has('senses') ? 0.6 : 0.34) : 0, Math.min(1, dt * 8));
        g.moving = false;
        if (g.state === 'ko' || g.state === 'stunned') {
            g.t -= dt;
            if (g.state === 'ko') for (const o of this.guards) {
                // Colleagues wake sleeping guards they stumble upon.
                if (o === g || o.state === 'ko' || o.state === 'stunned' || o.state === 'chase' || o.id === 'dog' || o.id === 'drone') continue;
                const d = dist(o.x, o.y, g.x, g.y);
                if (d < 3.4 && Math.abs(angDiff(o.ang, Math.atan2(g.y - o.y, g.x - o.x))) < o.def.half && this.lv.los(o.x, o.y, g.x, g.y)) {
                    this.text('MAN DOWN!', o.x, o.y + 0.5, '#ffb454');
                    g.t = Math.min(g.t, 2.5);
                    this.investigate(o, g.x, g.y);
                    break;
                }
            }
            if (g.t <= 0) { g.state = 'search'; g.t = 6; g.wait = 0.6; g.lastX = g.x; g.lastY = g.y; g.path = []; g.repath = 0; }
            return;
        }

        const s = this.sees(g);
        g.seen = s > 0;
        const wary = this.has('cloak') ? 0.65 : 1;
        if (s > 0) { g.meter = Math.min(1, g.meter + s * wary * dt * (g.state === 'patrol' ? 0.95 : 1.35)); if (g.state !== 'chase') this.p.seenBy = Math.max(this.p.seenBy, g.meter); } else if (g.state !== 'chase') g.meter = Math.max(0, g.meter - dt * 0.3);
        if (g.state !== 'chase') {
            if (g.meter >= 1) this.startChase(g);
            else if (s > 0 && g.meter > 0.35 && g.state !== 'suspicious') { if (g.state === 'patrol') this.sfx('huh', g.x, g.y); g.state = 'suspicious'; g.t = 1.1; g.lastX = p.x; g.lastY = p.y; } else if (s > 0 && g.state === 'suspicious') { g.t = 1.1; g.lastX = p.x; g.lastY = p.y; }
        }

        if (def.scent && g.state !== 'chase') {
            const bait = this.baits.filter((b) => dist(b.x, b.y, g.x, g.y) < 9)[0];
            if (bait) { if (dist(bait.x, bait.y, g.x, g.y) > 0.6) this.go(g, bait.x, bait.y, def.run, dt); else g.meter = 0; return; }
            if (g.state === 'patrol' && !this.has('whisperer') && !p.hidden) {
                // Pick up a fresh trail and follow it.
                for (let i = this.trail.length - 1; i >= 0; i--) { const t = this.trail[i]; if (this.time - t.t < 6 && dist(t.x, t.y, g.x, g.y) < 1.4 && pd > 2) { const n = this.trail[Math.min(this.trail.length - 1, i + 5)]; this.investigate(g, n.x, n.y); break; } }
            }
        }

        switch (g.state) {
        case 'patrol': {
            if (g.wait > 0) {
                g.wait -= dt;
                g.look += dt;
                g.ang += Math.sin(g.look * 1.7) * dt * 0.9;
                break;
            }
            const tx = g.route[g.ri], ty = g.route[g.ri + 1];
            if (this.go(g, tx, ty, def.walk * (this.alarm > 0 ? 1.35 : 1), dt)) { g.ri = (g.ri + 2) % g.route.length; g.wait = this.alarm > 0 ? 0.3 : 0.7 + this.rnd() * 1.6; }
            break;
        }
        case 'suspicious':
            g.t -= dt;
            g.ang = turnTo(g.ang, Math.atan2(g.lastY - g.y, g.lastX - g.x), dt * 4);
            if (g.t <= 0) this.investigate(g, g.lastX, g.lastY);
            break;
        case 'investigate':
            g.t += dt;
            if (g.wait > 0) { g.wait -= dt; g.ang = turnTo(g.ang, Math.atan2(g.lastY - g.y, g.lastX - g.x), dt * 6); break; }
            if (this.go(g, g.lastX, g.lastY, def.walk * 1.35, dt) || g.t > 14) { g.state = 'search'; g.t = 4.5; g.wait = 1.2; g.path = []; g.repath = 0; }
            break;
        case 'search':
            g.t -= dt;
            if (def.checksHiding && p.hidden && pd < 1.7) { this.text('FOUND YOU!', g.x, g.y + 0.5, '#ff4a5a'); this.leaveHiding(); this.startChase(g); break; }
            if (g.wait > 0) { g.wait -= dt; g.look += dt; g.ang += Math.sin(g.look * 2.6) * dt * 2.4; break; }
            if (!g.path.length && g.repath <= 0) {
                const rm = this.lv.roomOf(g.lastX, g.lastY);
                let t = rm ? this.floorIn(this.rnd, rm.id) : null;
                // Investigators walk up to hiding spots instead of wandering.
                if (def.checksHiding && rm) { const lk = this.lv.items.filter((i) => i.type === 'locker' && i.room === rm.id)[0]; if (lk && this.rnd() < 0.7) t = [lk.x + Math.cos(lk.face), lk.y + Math.sin(lk.face)]; }
                g.aim = t ? t[0] : g.x;
                g.look = t ? t[1] : g.y;
                g.path = [g.aim, g.look];
                g.repath = 0;
            }
            if (this.go(g, g.aim, g.look, def.walk * 1.25, dt)) { g.path = []; g.repath = 0; g.wait = 0.9; }
            if (g.t <= 0) { g.state = 'patrol'; g.wait = 0.3; g.path = []; g.repath = 0; }
            break;
        case 'chase':
            this.chase(g, s > 0, pd, dt);
            break;
        }
    }

    private chase(g: Guard, sees: boolean, pd: number, dt: number) {
        const p = this.p, def = g.def;
        if (sees) { g.lost = 0; g.lastX = p.x; g.lastY = p.y; g.radio += dt; } else {
            g.lost += dt;
            // A moment of memory lets guards follow around the first corner.
            if (g.lost < 0.7 && !p.hidden && p.ghost <= 0 && !this.smoked(g.x, g.y, p.x, p.y)) { g.lastX = p.x; g.lastY = p.y; }
        }
        if (p.hidden && g.lost < 0.9 && pd < 2.2) { this.leaveHiding(); this.text('GOTCHA!', g.x, g.y + 0.5, '#ff4a5a'); }
        if (def.radio && g.radio > 1.9 && this.alarm <= 0) { this.pings.push({ x: g.x, y: g.y, t: 0, r: 3, kind: 'radio' }); this.raiseAlarm(p.x, p.y, 'Backup called in!'); }
        if (def.shoots) {
            g.shot -= dt;
            if (g.charge > 0) {
                g.charge -= dt;
                g.ang = turnTo(g.ang, Math.atan2(p.y - g.y, p.x - g.x), dt * 3.2);
                if (g.charge <= 0) { this.shots.push({ x: g.x + Math.cos(g.ang) * 0.5, y: g.y + Math.sin(g.ang) * 0.5, dx: Math.cos(g.ang) * 7.5, dy: Math.sin(g.ang) * 7.5, t: 1.3 }); g.shot = 2.1; this.sfx('taser', g.x, g.y); }
                return;
            }
            if (g.shot <= 0 && sees && pd < 6 && pd > 1.4) { g.charge = 0.6; this.sfx('charge', g.x, g.y); return; }
        }
        if (g.lost > (g.id === 'dog' ? 3.2 : 2.2) && dist(g.x, g.y, g.lastX, g.lastY) < 0.7 || g.lost > 6) {
            g.state = 'search';
            g.t = 7;
            g.wait = 0.7;
            g.meter = 0.4;
            g.path = [];
            g.repath = 0;
            this.sfx('lost', g.x, g.y);
            this.text('?', g.x, g.y + 0.6, '#ffd45e');
            return;
        }
        this.go(g, g.lastX, g.lastY, def.run, dt);
        if (pd < 0.72 && p.inv <= 0 && !p.hidden && p.dash <= 0) { this.hurt(g.x, g.y); g.state = 'stunned'; g.t = 2.4; g.meter = 0.6; }
    }

    hurt(fx: number, fy: number) {
        const p = this.p;
        if (p.inv > 0) return;
        const a = Math.atan2(p.y - fy, p.x - fx);
        for (let k = 0; k < 6; k++) { p.x += Math.cos(a) * 0.14; p.y += Math.sin(a) * 0.14; this.lv.collide(p, 0.3, (x, y) => this.lv.solidPlayer(x, y)); }
        p.inv = 2.2;
        p.dashCd = 0;
        this.events.push({ t: 'shake', name: '', x: 0, y: 0 });
        if (p.shield) { p.shield = false; this.sfx('shield'); this.text('BLOCKED', p.x, p.y + 0.5, '#8cf0a0'); return; }
        p.hp--;
        this.sfx('hurt');
        this.burst(p.x, p.y, '#ff4a5a');
        this.text('-1', p.x, p.y + 0.5, '#ff4a5a');
        if (this.has('escape')) this.dropSmoke();
        if (p.hp <= 0) { this.outcome = 'busted'; this.sfx('busted'); }
    }

    /** Walks a guard towards a point. Returns true on arrival. */
    private go(g: Guard, tx: number, ty: number, speed: number, dt: number): boolean {
        if (dist(g.x, g.y, tx, ty) < 0.35) return true;
        const fly = !!g.def.fly;
        g.repath -= dt;
        if (g.repath <= 0 || !g.path.length) {
            const path = this.lv.path(g.x, g.y, tx, ty, fly);
            g.repath = g.state === 'chase' ? 0.3 : 1.2;
            if (!path) return true;
            g.path = path;
            g.pi = 0;
        }
        let nx = tx, ny = ty;
        if (!this.lv.clearWalk(g.x, g.y, tx, ty, fly)) {
            // Skip ahead along the path while a straight walk is possible.
            while (g.pi + 3 < g.path.length && this.lv.clearWalk(g.x, g.y, g.path[g.pi + 2], g.path[g.pi + 3], fly)) g.pi += 2;
            if (g.pi + 1 < g.path.length) { nx = g.path[g.pi]; ny = g.path[g.pi + 1]; if (dist(g.x, g.y, nx, ny) < 0.12 && g.pi + 3 < g.path.length) { g.pi += 2; nx = g.path[g.pi]; ny = g.path[g.pi + 1]; } }
        }
        const want = Math.atan2(ny - g.y, nx - g.x), off = Math.abs(angDiff(g.ang, want));
        g.ang = turnTo(g.ang, want, dt * (g.state === 'chase' ? 9 : 4.5));
        const v = speed * (off > 1.1 ? 0.25 : 1);
        const step = Math.min(v * dt, dist(g.x, g.y, nx, ny)), ox = g.x, oy = g.y;
        g.x += Math.cos(want) * step;
        g.y += Math.sin(want) * step;
        // Keep colleagues from stacking on top of each other.
        for (const o of this.guards) if (o !== g && o.state !== 'ko') { const d = dist(g.x, g.y, o.x, o.y); if (d < 0.55 && d > 0.001) { g.x += ((g.x - o.x) / d) * dt * 0.8; g.y += ((g.y - o.y) / d) * dt * 0.8; } }
        this.lv.collide(g, 0.28, (x, y) => this.lv.solidGuard(x, y, fly));
        const moved = dist(ox, oy, g.x, g.y);
        g.moving = moved > 0.002;
        g.walk += moved;
        g.step += moved;
        g.stuck = moved < v * dt * 0.2 ? g.stuck + dt : 0;
        if (g.stuck > 2.5) { g.stuck = 0; return true; }
        if (g.step > 1.1) {
            g.step = 0;
            if (g.vis < 0.8 && dist(g.x, g.y, this.p.x, this.p.y) < 11 && !fly) this.pings.push({ x: g.x, y: g.y, t: 0, r: 0.7, kind: 'step' });
        }
        return false;
    }

    private updateCams(dt: number) {
        const p = this.p;
        for (const c of this.lv.cams) {
            c.off = Math.max(0, c.off - dt);
            if (c.off > 0 || this.offline > 0) { c.meter = 0; continue; }
            const d = dist(c.x, c.y, p.x, p.y), a = Math.atan2(p.y - c.y, p.x - c.x);
            const see = !p.hidden && p.ghost <= 0 && d < c.range && Math.abs(angDiff(c.ang, a)) < c.half && this.lv.los(c.x, c.y, p.x, p.y) && !this.smoked(c.x, c.y, p.x, p.y);
            if (see) {
                if (c.meter === 0) this.sfx('beep', c.x, c.y);
                c.ang = turnTo(c.ang, a, dt * 0.9);
                c.meter = Math.min(1, c.meter + dt * (this.has('cloak') ? 0.55 : 0.85) * (p.lit > 0.34 ? 1.1 : 0.7));
                p.seenBy = Math.max(p.seenBy, c.meter);
                if (c.meter >= 1 && this.alarm < 15) this.raiseAlarm(p.x, p.y, 'Camera caught you!');
            } else {
                c.meter = Math.max(0, c.meter - dt * 0.6);
                c.t += dt * c.speed;
                c.ang = turnTo(c.ang, c.base + Math.sin(c.t) * c.sweep, dt * 1.4);
            }
        }
    }

    private updateMisc(dt: number) {
        const p = this.p, lv = this.lv;
        for (const s of this.shots) {
            s.t -= dt;
            s.x += s.dx * dt;
            s.y += s.dy * dt;
            if (lv.opaque(Math.floor(s.x), Math.floor(s.y))) { s.t = 0; this.burst(s.x, s.y, '#8ce0ff'); }
            if (dist(s.x, s.y, p.x, p.y) < 0.42 && p.inv <= 0 && p.dash <= 0 && !p.hidden) { s.t = 0; this.hurt(s.x, s.y); if (this.outcome) return; }
        }
        this.shots = this.shots.filter((s) => s.t > 0);
        for (const s of this.smokes) s.t -= dt;
        this.smokes = this.smokes.filter((s) => s.t > 0);
        for (const q of this.pings) q.t += dt;
        this.pings = this.pings.filter((q) => q.t < 0.9);
        for (const b of this.baits) b.t -= dt;
        this.baits = this.baits.filter((b) => b.t > 0);
        for (const t of this.thrown) {
            t.t += dt;
            const k = clamp(t.t / t.dur, 0, 1);
            t.x = lerp(t.sx, t.ex, k);
            t.y = lerp(t.sy, t.ey, k);
            if (k >= 1) { if (t.type === 'coin') { this.sfx('clink', t.x, t.y); this.noise(t.x, t.y, 6.5); } else this.baits.push({ x: t.x, y: t.y, t: 11 }); }
        }
        this.thrown = this.thrown.filter((t) => t.t < t.dur);
        // Kane always works out roughly where you are.
        this.kaneT -= dt;
        if (this.kaneT <= 0) {
            this.kaneT = 16;
            for (const g of this.guards) if (g.id === 'kane' && g.state === 'patrol') { this.say('"I know you are here, thief."', 2.5); this.investigate(g, p.x + (this.rnd() - 0.5) * 6, p.y + (this.rnd() - 0.5) * 6); }
        }
    }

    // ------------------------------------------------------------ results
    /** Is this star goal currently met? */
    goalMet(g: StarGoal): boolean {
        const par = this.c.level ? this.c.level.par : 75 + this.c.stage * 14;
        switch (g) {
        case 'ghost': return this.spotted === 0;
        case 'quiet': return this.alarms === 0;
        case 'fast': return this.time < par;
        case 'loot': return this.lv.loot.every((l) => l.taken);
        case 'clean': return this.kos === 0;
        case 'nogadget': return this.gadgetsUsed === 0;
        case 'nohit': return this.hits === 0;
        }
    }

    result() {
        const ghost = this.spotted === 0 && this.alarms === 0;
        const clean = this.kos === 0;
        const par = 75 + this.c.stage * 14;
        const fast = this.time < par;
        const full = this.lv.loot.every((l) => l.taken);
        const base = this.c.pay;
        const bonus = [
            { name: 'Ghost: never spotted', on: ghost, v: Math.round(base * 0.35) },
            { name: 'Clean hands: no takedowns', on: clean, v: Math.round(base * 0.12) },
            { name: tr('Speedy: under {0}s', par), on: fast, v: Math.round(base * 0.18) },
            { name: 'Everything must go: all loot', on: full, v: Math.round(base * 0.2) },
        ];
        return { ghost, base, loot: this.loot, bonus, total: base + this.loot + bonus.reduce((a, b) => a + (b.on ? b.v : 0), 0) };
    }
}

export const isFinale = (c: Contract) => c.stage === STAGES - 1;
export const modName = (c: Contract) => MODS[c.mod].name;
