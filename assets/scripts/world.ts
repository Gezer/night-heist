import { Contract, ENEMIES, EnemyDef, EnemyId, GADGET_IDS, GadgetId, MODS, PerkId, Run, STAGES, StarGoal, enemyRoster } from './data';
import { Door, Item, Level, T, generate } from './level';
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
    base: number; // sniper: middle of the sweep
    tx: number; ty: number; // where a search is heading
    rush: boolean; // investigates at a run
    dashT: number; // seconds left of a charge
    brink: number; // how long the meter has been full, just before a chase
    peak: number; // highest meter since last calm, for near misses
    grab: number; // how long he has had his hands on the thief
    fooled: number; // seconds during which holograms no longer work on him
    bored: number; // seconds during which the drill no longer interests him
    led: boolean; // sharpened by a captain nearby
    robbed: boolean; // a boss who lost his tool
    missing: number; // seconds until he notices the stolen key
    met: boolean; // boss intro shown
    onFriend: boolean; // chases the friend instead of the thief
    errand: Item | null; // hiding spot or light switch he is walking to
}
export interface Shot { x: number; y: number; dx: number; dy: number; t: number; fast?: boolean; near?: boolean }
export interface Smoke { x: number; y: number; t: number; r: number }
export interface Ping { x: number; y: number; t: number; r: number; kind: 'step' | 'noise' | 'radio' | 'emp' }
export interface Thrown { type: 'coin' | 'steak'; x: number; y: number; sx: number; sy: number; ex: number; ey: number; t: number; dur: number }
export interface Bait { x: number; y: number; t: number }
export interface Friend { x: number; y: number; ang: number; walk: number; moving: boolean; down: boolean; hidden: boolean; safe: number; stuck: number }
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
const BUFFER = 0.15; // presses made slightly too early still count
const DARK = 0.34;
export const SCAN_R = 5.5; // The Overseer's full circle scan
export const FLASH_R = 3.4;
export const DECOY_TIME = 6;
export const CLOAK_TIME = 4;

/** What the thief takes from each boss, once, by sneaking up behind him. It switches his ability off. */
const ROBBED: Partial<Record<EnemyId, string>> = {
    sarge: 'You tied his laces together. No more charging!',
    handler: 'You stole the whistle. No more dogs!',
    fox: 'You stole his magnifying glass. Hiding spots are safe!',
    commander: 'You stole his flashbangs!',
    overseer: 'You pulled out its battery!',
    director: 'You stole his tablet. He lost the cameras!',
    kane: 'You stole his taser!',
};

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
    rob: Guard | null = null; // guard or boss whose pocket is in reach, wins over victim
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
    final = false; // the last showdown with Kane
    private rnd: Rng;
    private trailT = 0;
    private aimed: Item | null = null;
    private captains: Guard[] = [];
    private flairAt: Record<string, number> = {};
    private lastFlair = -9;
    private lastKo = -99;
    private chain = 0;
    private chaseT = 0;
    private chaseHits = 0;
    private bufA = 0;
    private bufD = 0;
    private hideT = 0;
    private lifted = false;
    private fresh = 0; // until when a statue that was just put down leaves room for hiding
    private vaultDone = false;
    private jams: number[] = [];
    private pulse = 0;
    private drillHold = 0;
    private plateOn = -1;
    private nagT = 0;
    private backup = 0;

    constructor(public c: Contract, public run: Run) {
        this.lv = generate(c);
        const lv = this.lv, r = mulberry(c.seed ^ 0x5bd1e995);
        // The same job always plays by the same dice, so a retry can be learned.
        this.rnd = mulberry(c.seed ^ 0x2c1b3c6d);
        this.p = {
            x: lv.exitX, y: lv.exitY, ang: 0, hp: run.hp, hidden: null, inv: 0, dash: 0, dashCd: 0, dx: 1, dy: 0, ghost: 0, step: 0, walk: 0, speed: 0,
            sneaking: true, lit: 0, shield: this.has('insulated'), seenBy: 0, card: false,
        };
        this.final = !!c.level && c.level.chapter === 10;
        this.totalLoot = lv.loot.reduce((a, l) => a + l.value, 0);
        if (this.has('hacker')) this.offline = 30;
        const roster = enemyRoster(r, c);
        // Someone with pockets has to carry the key.
        const human = (id: EnemyId) => { const d = ENEMIES[id]; return !d.noKo && !d.mech && !d.still && !d.boss; };
        if (c.objective === 'pickpocket' && !roster.some(human)) roster.push('guard');
        const markAt = c.objective === 'pickpocket' ? roster.map((id, i) => ({ id, i })).filter((q) => human(q.id)).sort((a, b) => (ENEMIES[a.id].armored || ENEMIES[a.id].shield ? 1 : 0) - (ENEMIES[b.id].armored || ENEMIES[b.id].shield ? 1 : 0) || a.i - b.i)[0].i : -1;
        const inner = lv.rooms.filter((q) => q.id !== lv.startRoom), deep = inner.filter((q) => q.depth >= 2);
        const far = deep.length ? deep : inner.length ? inner : lv.rooms;
        const near = inner.filter((q) => q.depth === 1);
        roster.forEach((id, i) => {
            if (ENEMIES[id].still) { this.perch(id, r); return; }
            // The first guard and any boss watch the vault area, the rest spread out.
            const mark = i === markAt, open = far.filter((q) => q.id !== lv.vaultRoom);
            const home = mark ? pick(r, open.length ? open : far) : i === 0 || ENEMIES[id].boss ? pick(r, open.concat(lv.rooms[lv.vaultRoom])) : pick(r, far);
            const pool = far.concat(far === deep ? near : []).filter((q) => q.id !== home.id && !(mark && q.id === lv.vaultRoom));
            const route: number[] = [], stops = [home];
            for (let k = 0; k < 2 + (r() < 0.5 ? 1 : 0) && pool.length; k++) {
                const last = stops[stops.length - 1];
                const linked = pool.filter((q) => last.links.indexOf(q.id) >= 0 && stops.indexOf(q) < 0);
                stops.push(linked.length ? pick(r, linked) : pick(r, pool));
            }
            for (const s of stops) for (let n = 0; n < 2; n++) {
                const t = this.floorIn(r, s.id);
                if (t) route.push(t[0], t[1]);
            }
            if (!route.length) return;
            // Nobody stands in view of the van when the job begins.
            let at = 0;
            for (let k = 0; k < route.length; k += 2) if (dist(route[k], route[k + 1], lv.exitX, lv.exitY) > 9 || !lv.los(route[k], route[k + 1], lv.exitX, lv.exitY)) { at = k; break; }
            const g = this.addGuard(id, route[at], route[at + 1], route);
            g.ri = at;
            g.mark = mark;
        });
        if (c.objective === 'pickpocket') for (const d of lv.doors) if (d.a === lv.vaultRoom || d.b === lv.vaultRoom) d.locked = d.hard = true;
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
            id, def: ENEMIES[id], x, y, ang: this.rnd() * 6.28, aim: 0, state: 'patrol', meter: 0, t: 0, route, ri: 0, wait: this.rnd() * 2,
            path: [], pi: 0, repath: 0, lastX: x, lastY: y, lost: 0, seen: false, vis: 0, radio: 0, shot: 0, charge: 0, step: 0, walk: 0, hunts: 0, stuck: 0, look: this.rnd() * 6, moving: false,
            mark: false, skill: id === 'handler' ? 14 : id === 'overseer' ? 7 : id === 'fox' ? 6 : 1.5, wind: 0, skillX: 0, skillY: 0, act: '',
            base: 0, tx: x, ty: y, rush: false, dashT: 0, brink: 0, peak: 0, grab: 0, fooled: 0, bored: 0, led: false, robbed: false, missing: 0, met: false, onFriend: false, errand: null,
        };
        this.guards.push(g);
        return g;
    }

    /** Snipers get the spot with the longest view that leaves room to sneak up from behind and never covers the van. */
    private perch(id: EnemyId, r: Rng) {
        const lv = this.lv, rooms = lv.rooms.filter((q) => q.id !== lv.startRoom);
        let best: number[] | null = null, bs = -1;
        for (let k = 0; k < 40; k++) {
            const t = this.floorIn(r, pick(r, rooms.length ? rooms : lv.rooms).id);
            if (!t || lv.los(t[0], t[1], lv.exitX, lv.exitY)) continue;
            if (this.guards.some((g) => g.def.still && dist(g.x, g.y, t[0], t[1]) < 7)) continue;
            const a = Math.floor(r() * 16) * Math.PI / 8;
            if (lv.tile(Math.floor(t[0] - Math.cos(a) * 1.1), Math.floor(t[1] - Math.sin(a) * 1.1)) !== T.FLOOR) continue;
            let s = r() * 2;
            for (let j = -2; j <= 2; j++) s += lv.ray(t[0], t[1], Math.cos(a + j * 0.3), Math.sin(a + j * 0.3), 12) / 2;
            if (s > bs) { bs = s; best = [t[0], t[1], a]; }
        }
        if (!best) { const t = this.floorIn(r, lv.vaultRoom); if (!t) return; best = [t[0], t[1], r() * 6.28]; }
        const g = this.addGuard(id, best[0], best[1], [best[0], best[1]]);
        g.ang = g.base = best[2];
    }

    sfx(name: string, x = this.p.x, y = this.p.y) { this.events.push({ t: 'sfx', name, x, y }); }
    text(name: string, x: number, y: number, color = '#ffffff') { this.events.push({ t: 'text', name: tr(name), x, y, color }); }
    burst(x: number, y: number, color: string) { this.events.push({ t: 'burst', name: '', x, y, color }); }
    say(m: string, t = 3) { this.message = tr(m); this.messageT = t; }

    /** Style callout. Each kind has its own cooldown and two never overlap, so they stay special. */
    private flair(name: string, value: number, x = this.p.x, y = this.p.y, cd = 8) {
        if (this.time - this.lastFlair < 0.9 || this.time - (this.flairAt[name] || -99) < cd) return;
        this.lastFlair = this.flairAt[name] = this.time;
        this.style += value;
        this.events.push({ t: 'style', name: tr(name), value, x, y, color: '#ffd76a' });
        this.sfx('style', x, y);
    }

    // ------------------------------------------------------------ objective helpers
    objectiveItems(): Item[] {
        const o = this.c.objective, type = o === 'artifacts' ? 'artifact' : o === 'heavy' ? 'statue' : o === 'rescue' ? 'cell' : 'safe';
        return this.lv.items.filter((i) => i.type === type);
    }
    terminals(): Item[] { return this.lv.items.filter((i) => i.type === 'terminal'); }
    private keyHolder(): Guard | null { return this.c.objective === 'pickpocket' && !this.hasKey ? this.guards.filter((g) => g.mark)[0] || null : null; }
    private drilling(): boolean { return !!this.drill && this.drill.t < this.drill.need && !this.drill.jam; }

    /** Where the player should head next. */
    goal(): { x: number; y: number } {
        const f = this.follower;
        if (f && f.down) return f;
        if (this.bagged) return { x: this.lv.exitX, y: this.lv.exitY };
        const holder = this.keyHolder();
        if (holder) return holder;
        if (this.drilling()) {
            // Nothing to do at the safe for now: point at the nearest loot.
            let b: { x: number; y: number } | null = null, m = 1e9;
            for (const l of this.lv.loot) if (!l.taken) { const d = dist(l.x, l.y, this.p.x, this.p.y); if (d < m) { m = d; b = l; } }
            if (b) return b;
        }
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
        const o = this.c.objective, prize = tr(this.lv.theme.prize), k = this.drill;
        if (this.follower) return tr(this.follower.down ? 'Your friend is down. Go and help!' : 'Bring your friend to the van!');
        if (this.carrying) return tr('Carry it to the van!');
        if (this.bagged) return tr('Get back to the van!');
        const t = this.terminals();
        const left = t.filter((i) => !i.done).length;
        if (left) return tr('Hack the terminals  {0}/{1}', t.length - left, t.length);
        if (o === 'artifacts') { const a = this.objectiveItems(); return tr('Steal the artifacts  {0}/{1}', a.filter((i) => i.done).length, a.length); }
        if (o === 'heavy') return this.lifted ? tr('Pick it up again') : tr('Find and lift: {0}', prize);
        if (o === 'rescue') return tr('Free your friend from the cell');
        if (this.keyHolder()) return tr('Pick the key holder\'s pocket from behind');
        if (o === 'drill') {
            if (!k) return tr('Put the drill on the safe');
            if (k.jam) return tr('The drill is jammed. Go fix it!');
            if (k.t < k.need) return tr('Drilling: {0}%. Grab loot meanwhile', Math.floor((k.t / k.need) * 100));
            return tr('The safe is open. Take: {0}', prize);
        }
        return tr('Crack the safe: {0}', prize);
    }

    // ------------------------------------------------------------ noise and alarm
    noise(x: number, y: number, radius: number, show = true) {
        if (show) this.pings.push({ x, y, t: 0, r: radius, kind: 'noise' });
        for (const g of this.guards) {
            if (g.state === 'ko' || g.state === 'stunned' || g.state === 'chase' || g.def.fly || g.dashT > 0) continue;
            const d = dist(g.x, g.y, x, y), r = radius * (g.id === 'fox' ? 1.3 : 1);
            if (d > r || (d > r * 0.65 && !this.lv.los(g.x, g.y, x, y))) continue;
            this.investigate(g, x, y);
        }
    }

    private investigate(g: Guard, x: number, y: number, rush = false) {
        if (g.state !== 'investigate' && g.state !== 'search') this.sfx('huh', g.x, g.y);
        // A good distraction also breaks a boss's concentration.
        if (g.act) { g.act = ''; g.wind = 0; g.skill = Math.max(g.skill, 7); }
        g.state = 'investigate';
        const t = this.stand(x + (this.rnd() - 0.5) * 0.8, y + (this.rnd() - 0.5) * 0.8, g.def.fly);
        g.lastX = t[0];
        g.lastY = t[1];
        g.t = 0;
        g.wait = 0.45;
        g.repath = 0;
        g.path = [];
        g.rush = rush;
        g.errand = null;
        g.onFriend = false;
        g.charge = 0;
    }

    /** The point itself, or the closest place next to it where someone can stand. */
    private stand(x: number, y: number, fly = false): [number, number] {
        const lv = this.lv, cx = Math.floor(x), cy = Math.floor(y);
        if (!lv.solidGuard(cx, cy, fly)) return [x, y];
        for (let R = 1; R < 4; R++) {
            let b: [number, number] | null = null, bd = 1e9;
            for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (!lv.solidGuard(cx + i, cy + j, fly)) { const d = dist(cx + i + 0.5, cy + j + 0.5, x, y); if (d < bd) { bd = d; b = [cx + i + 0.5, cy + j + 0.5]; } }
            if (b) return b;
        }
        return [x, y];
    }

    raiseAlarm(x: number, y: number, why: string) {
        if (this.alarm <= 0) {
            this.alarms++;
            this.sfx('alarm');
            this.say(why, 3);
            // Reinforcements grow with every alarm but stay beatable.
            const n = Math.min(2, this.alarms) + (this.c.stage >= 5 && this.alarms > 1 ? 1 : 0);
            for (let i = 0; i < n && this.guards.length + this.reinforce.length < 18 && this.backup < 6; i++) { this.backup++; this.reinforce.push({ t: 7 + i * 1.6, id: this.c.stage >= 5 && i === 0 ? 'swat' : 'cop' }); }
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
        if (this.nagT > 0) this.nagT -= dt;
        this.blind = Math.max(0, this.blind - dt);
        this.cloak = Math.max(0, this.cloak - dt);
        for (const l of this.lv.lasers) { l.t = (l.t + dt) % l.period; l.active = this.offline <= 0 && l.t < l.period * l.on; }
        this.updateDoors(dt);
        this.updatePlayer(dt, inp);
        if (this.outcome) return;
        this.updateFriend(dt);
        this.p.seenBy = 0;
        this.captains = this.guards.filter((g) => g.def.leads && g.state !== 'ko' && g.state !== 'stunned');
        // Handlers add dogs while this runs, those start on the next frame.
        for (let i = 0, n = this.guards.length; i < n; i++) { this.updateGuard(this.guards[i], dt); if (this.outcome) return; }
        this.updateCams(dt);
        this.updateSpots(dt);
        this.updateDrill(dt);
        this.updateMisc(dt);
        if (this.outcome) return;
        if (this.guards.some((g) => g.state === 'chase')) this.chaseT += dt;
        else if (this.chaseT > 0) { if (this.chaseT > 1.6 && this.hits === this.chaseHits) this.flair('Slipped away', 60); this.chaseT = 0; }
        else this.chaseHits = this.hits;
        if (this.c.mod === 'timer' && !this.timerFired && this.time > 100) {
            this.timerFired = true;
            this.raiseAlarm(this.p.x, this.p.y, 'Silent alarm! Police are here!');
        }
        for (const r of this.reinforce) {
            r.t -= dt;
            if (r.t > 0) continue;
            // Do not materialise in front of a thief who is about to leave.
            const d = dist(this.p.x, this.p.y, this.lv.exitX, this.lv.exitY);
            if (d < 6 || (d < 11 && this.lv.los(this.p.x, this.p.y, this.lv.exitX, this.lv.exitY))) { r.t = 2; continue; }
            const route: number[] = [], rooms = this.lv.rooms.filter((q) => q.id !== this.lv.startRoom);
            for (let k = 0; k < 5; k++) { const t = this.floorIn(this.rnd, pick(this.rnd, rooms.length ? rooms : this.lv.rooms).id); if (t) route.push(t[0], t[1]); }
            if (!route.length) route.push(this.lv.exitX, this.lv.exitY);
            const g = this.addGuard(r.id, this.lv.exitX, this.lv.exitY, route);
            this.investigate(g, this.p.x, this.p.y);
            this.sfx('radio', g.x, g.y);
        }
        this.reinforce = this.reinforce.filter((q) => q.t > 0);
    }

    private updateDoors(dt: number) {
        const f = this.follower;
        for (const d of this.lv.doors) {
            const cx = d.x + 0.5, cy = d.y + 0.5;
            let want = !d.locked && !this.p.hidden && dist(this.p.x, this.p.y, cx, cy) < 0.95;
            // Never close on the player.
            if (dist(this.p.x, this.p.y, cx, cy) < 0.8 && d.open > 0.4) want = true;
            if (!want && f && !f.hidden && dist(f.x, f.y, cx, cy) < 0.95 && (!d.locked || d.open > 0.4)) want = true;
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
        if (this.has('nightowl') && this.p.lit <= DARK) s *= 1.15;
        if (this.carrying && !this.has('muscle')) s *= 0.75;
        if (this.blind > 0) s *= lerp(1, 0.6, Math.min(1, this.blind / 0.6));
        return s;
    }

    private updatePlayer(dt: number, inp: Input) {
        const p = this.p, lv = this.lv;
        p.inv = Math.max(0, p.inv - dt);
        p.dashCd = Math.max(0, p.dashCd - dt);
        p.ghost = Math.max(0, p.ghost - dt);
        this.bufA = inp.actionDown ? BUFFER : this.bufA - dt;
        this.bufD = inp.dash ? BUFFER : this.bufD - dt;
        let mag = Math.min(1, Math.sqrt(inp.mx * inp.mx + inp.my * inp.my));
        if (mag < 0.12) mag = 0;
        this.findTargets();
        if (this.bufA > 0 && this.pressAction()) this.bufA = 0;
        if (this.outcome) return;
        if (p.hidden) {
            p.speed = 0;
            this.check = null;
            this.working = 0;
            // The push that carried the thief to the locker must not pull him out again.
            this.hideT = mag < 0.3 ? 0 : this.hideT - dt;
            if ((mag > 0.6 && this.hideT <= 0) || inp.dash) this.leaveHiding();
            else return;
        }
        // Holding the button works a lock, terminal or safe.
        const busy = this.holdAction(dt, inp.action, mag < 0.5);
        if (this.bufD > 0 && p.dashCd <= 0 && !busy) {
            this.bufD = 0;
            if (this.carrying && !this.has('muscle')) { this.sfx('deny'); this.say('Too heavy to dash. Drop it first.', 2); } else {
                const d = mag > 0 ? [inp.mx / (mag || 1), inp.my / (mag || 1)] : [Math.cos(p.ang), Math.sin(p.ang)];
                const n = Math.sqrt(d[0] * d[0] + d[1] * d[1]) || 1;
                p.dx = d[0] / n;
                p.dy = d[1] / n;
                p.dash = this.has('longdash') ? 0.26 : 0.18;
                p.dashCd = 2.4;
                if (this.has('ghost')) p.ghost = 0.8 + p.dash;
                this.sfx('dash');
            }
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
            const l = Math.sqrt(inp.mx * inp.mx + inp.my * inp.my) || 1, ix = inp.mx / l, iy = inp.my / l;
            const hop = Math.ceil((v * dt) / 0.15);
            for (let k = 0; k < hop; k++) { p.x += ix * v * dt / hop; p.y += iy * v * dt / hop; lv.collide(p, 0.3, solid); }
            if (dist(ox, oy, p.x, p.y) < v * dt * 0.45) this.slide(ix, iy, v * dt * 0.75, solid);
            p.ang = turnTo(p.ang, Math.atan2(inp.my, inp.mx), dt * 14);
            p.speed = v;
        } else {
            p.speed = 0;
            p.sneaking = true;
        }
        const moved = dist(ox, oy, p.x, p.y);
        p.walk += moved;
        p.step += moved;
        const quiet = (this.has('soles') ? 0.55 : 1) * (this.carrying ? 1.45 : 1);
        const at = lv.idx(Math.floor(p.x), Math.floor(p.y));
        if (p.step > (p.sneaking ? 0.9 : 1.05)) {
            p.step = 0;
            const onGlass = lv.glass[at];
            if (!p.sneaking && p.dash <= 0) {
                if (onGlass) { this.sfx('glass'); this.noise(p.x, p.y, 6.5); } else { this.sfx('step'); this.noise(p.x, p.y, 3.6 * quiet); }
            } else if (onGlass && p.dash <= 0) { this.sfx('glasssoft'); this.noise(p.x, p.y, 1.6); }
        }
        // Pressure plates: each step onto one counts once.
        if (at !== this.plateOn) {
            this.plateOn = at;
            for (const q of lv.plates) if (Math.floor(q.x) === Math.floor(p.x) && Math.floor(q.y) === Math.floor(p.y) && !p.sneaking && q.t <= 0) { q.t = 1.5; this.sfx('click', p.x, p.y); this.text('CLICK', p.x, p.y + 0.4, '#ffb454'); this.noise(p.x, p.y, 8); }
        }
        p.lit = lv.lightAt(p.x, p.y);
        // Lasers
        for (const l of lv.lasers) {
            const horiz = l.y0 === l.y1;
            const cross = horiz ? (Math.abs(p.y - l.y0) < 0.2 || (oy - l.y0) * (p.y - l.y0) < 0) && p.x > l.x0 && p.x < l.x1 : (Math.abs(p.x - l.x0) < 0.2 || (ox - l.x0) * (p.x - l.x0) < 0) && p.y > l.y0 && p.y < l.y1;
            if (!cross) continue;
            if (!l.active) { if (this.offline <= 0 && l.period - l.t < 0.4 && moved > 0 && (horiz ? (oy - l.y0) * (p.y - l.y0) : (ox - l.x0) * (p.x - l.x0)) < 0) this.flair('Close call', 25); continue; }
            if (!(p.dash > -dt && p.speed === 13 && this.has('acrobat')) && this.alarm < 16) { this.sfx('zap'); this.raiseAlarm(p.x, p.y, 'Laser tripped!'); }
        }
        // Loot and pickups
        const reach = this.has('magnet') ? 1.9 : 0.75;
        for (const l of lv.loot) if (!l.taken && dist(l.x, l.y, p.x, p.y) < reach && (reach < 1 || lv.los(p.x, p.y, l.x, l.y))) {
            l.taken = true;
            this.gain(l.value, l.x, l.y);
            if (this.guards.some((g) => g.state === 'patrol' && !g.def.scent && !g.def.still && dist(g.x, g.y, p.x, p.y) < 3 && lv.los(g.x, g.y, p.x, p.y))) this.flair('Right under their nose', 40);
            this.cleanVault();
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
        if (this.bagged && dist(p.x, p.y, lv.exitX, lv.exitY) < 0.9) {
            const f = this.follower;
            if (!f || (!f.down && dist(f.x, f.y, lv.exitX, lv.exitY) < 2.6)) { this.outcome = 'won'; this.sfx('win'); } else if (this.nagT <= 0) { this.nagT = 4; this.say(f.down ? 'You cannot leave without your friend!' : 'Wait for your friend!', 2); }
        }
    }

    /** Walking straight at the edge of an opening nudges the thief into it. */
    private slide(ix: number, iy: number, step: number, solid: (x: number, y: number) => boolean) {
        const p = this.p, h = Math.abs(ix) > Math.abs(iy);
        if (Math.min(Math.abs(ix), Math.abs(iy)) > 0.35) return;
        const cx = Math.floor(p.x), cy = Math.floor(p.y), sx = h ? Math.sign(ix) : 0, sy = h ? 0 : Math.sign(iy), at = h ? p.y - cy : p.x - cx;
        let to = 0;
        if (!solid(cx + sx, cy + sy)) to = 0.5 - at;
        else for (const s of [-1, 1]) if ((s > 0 ? 1 - at : at) < 0.42 && !solid(cx + (h ? 0 : s), cy + (h ? s : 0)) && !solid(cx + sx + (h ? 0 : s), cy + sy + (h ? s : 0))) to = s;
        const m = clamp(to, -step, step);
        if (h) p.y += m; else p.x += m;
        this.lv.collide(p, 0.3, solid);
    }

    gain(v: number, x: number, y: number) {
        const g = Math.round(v * (this.has('greed') ? 1.3 : 1));
        this.loot += g;
        this.sfx('coin', x, y);
        this.text('+$' + g, x, y, '#ffd45e');
    }

    private cleanVault() {
        if (this.vaultDone || !(this.bagged || this.lifted) || this.alarms > 0) return;
        const id = this.lv.vaultRoom, mine = this.lv.loot.filter((l) => { const r = this.lv.roomOf(l.x, l.y); return !!r && r.id === id; });
        if (!mine.length || mine.some((l) => !l.taken)) return;
        this.vaultDone = true;
        this.flair('Clean vault', 80);
    }

    private findTargets() {
        const p = this.p, lv = this.lv;
        this.target = this.victim = this.rob = null;
        if (p.hidden) { this.target = p.hidden; return; }
        if (this.carrying) return;
        let bd = 1e9;
        const here = lv.roomOf(p.x, p.y);
        for (const it of lv.items) {
            if (it.done && it.type !== 'switch') continue;
            const loose = it.type === 'statue' && !it.solid;
            const d = dist(p.x, p.y, it.x, it.y);
            if (d >= (it.solid ? 1.4 : loose ? 1.1 : 0.85)) continue;
            // Nothing can be used through a wall.
            if (loose ? !lv.los(p.x, p.y, it.x, it.y) : here && it.room !== here.id) continue;
            if (it.type === 'vent' && it.link < 0) continue;
            if (it.type === 'safe' && (this.drilling() || this.terminals().some((t) => !t.done))) continue;
            // Jobs beat furniture when both are in reach, but a statue that was just put down does not block a hiding spot.
            if (loose && d > 0.6) this.fresh = 0;
            const score = d + (loose && this.time < this.fresh ? 1.5 : loose || it.need > 0 ? -2 : it.type === 'switch' ? 2 : 0);
            if (score < bd) { bd = score; this.target = it; }
        }
        // A lock that is closer than the item wins.
        const door = this.lockedDoor();
        if (door && this.target && dist(p.x, p.y, door.x + 0.5, door.y + 0.5) < dist(p.x, p.y, this.target.x, this.target.y)) this.target = null;
        const slick = this.has('sleight');
        let rd = slick ? 1.9 : 1.25, vd = 1.25;
        for (const g of this.guards) {
            if (g.state === 'ko' || g.state === 'chase' || g.dashT > 0) continue;
            const d = dist(p.x, p.y, g.x, g.y);
            if (d > rd && d > vd) continue;
            if (!lv.los(p.x, p.y, g.x, g.y)) continue;
            const off = Math.abs(angDiff(g.ang, Math.atan2(p.y - g.y, p.x - g.x))), down = g.state === 'stunned';
            if (d <= rd && (g.mark && !this.hasKey || g.def.boss && !g.robbed) && (down || off > (slick ? 0.8 : 1.5))) { rd = d; this.rob = g; }
            if (g.def.noKo || (g.def.armored && !this.has('chokehold')) || d > vd) continue;
            if (off > 1.5 || (down && !g.def.shield)) { vd = d; this.victim = g; }
        }
        if (this.rob) this.victim = null;
    }

    /** Locked door next to the player, if any. */
    lockedDoor() {
        for (const d of this.lv.doors) if (d.locked && d.open < 0.5 && dist(this.p.x, this.p.y, d.x + 0.5, d.y + 0.5) < 1.15) return d;
        return null;
    }

    /** Sealed doors can always be opened from inside the vault, so nobody gets trapped. */
    private sealed(d: Door): boolean { const r = this.lv.roomOf(this.p.x, this.p.y); return d.hard && !(r && r.id === this.lv.vaultRoom); }

    actionLabel(): string {
        if (this.p.hidden) return 'EXIT';
        const d = this.target ? null : this.lockedDoor();
        if (this.carrying) return d && !this.sealed(d) ? 'PICK' : 'DROP';
        if (this.rob) return 'ROB';
        if (this.victim) return 'K.O.';
        const t = this.target;
        if (t && t.type === 'safe' && this.c.objective === 'drill') return !this.drill ? 'DRILL' : this.drill.jam ? 'FIX' : 'STEAL';
        if (t) return { safe: 'CRACK', terminal: 'HACK', artifact: 'STEAL', locker: 'HIDE', statue: 'LIFT', cell: 'FREE', vent: 'CRAWL', switch: 'LIGHTS', panel: 'HACK' }[t.type];
        if (d) return this.sealed(d) ? 'SEALED' : 'PICK';
        return '';
    }

    pick = { x: -1, y: -1, t: 0, need: 2.4 };
    working = 0; // 0..1 progress for the HUD

    /** Returns false when there was nothing to do, so the press can be tried again a moment later. */
    private pressAction(): boolean {
        const p = this.p;
        if (p.hidden) { this.leaveHiding(); return true; }
        if (this.carrying) { const d = this.lockedDoor(); if (!d || this.sealed(d)) this.dropStatue(false); return true; }
        if (this.rob) { this.pickpocket(this.rob); return true; }
        if (this.victim) {
            const g = this.victim;
            p.ang = Math.atan2(g.y - p.y, g.x - p.x);
            this.burst(g.x, g.y, '#ffe08a');
            this.sfx('ko', g.x, g.y);
            this.knockOut(g);
            this.victim = null;
            return true;
        }
        const t = this.target;
        if (!t) {
            const d = this.lockedDoor();
            if (d && this.sealed(d)) { this.sfx('deny'); this.say(this.c.objective === 'pickpocket' ? 'Sealed. Steal the key from the guard first.' : 'Sealed. Hack the terminals first.'); }
            return !!d;
        }
        if (t.type === 'locker') {
            p.hidden = t;
            p.speed = 0;
            this.hideT = 0.6;
            this.sfx('hide');
            // Hiding in plain sight does not work.
            for (const g of this.guards) if (g.state === 'chase' && g.lost < 0.3 && !g.onFriend) { g.lastX = p.x; g.lastY = p.y; }
        } else if (t.type === 'vent') {
            const o = this.lv.items[t.link], f = this.follower;
            this.burst(p.x, p.y, '#8898a8');
            p.x = o.x;
            p.y = o.y;
            this.trail.length = 0;
            if (f && !f.down) { f.x = o.x; f.y = o.y; f.stuck = 0; }
            this.burst(p.x, p.y, '#8898a8');
            this.sfx('vent');
        } else if (t.type === 'switch') {
            this.flip(t);
            const rm = this.lv.rooms[t.room];
            for (const g of this.guards) if (g.state === 'patrol' && !g.def.fly && this.lv.roomOf(g.x, g.y) === rm) this.investigate(g, t.x, t.y);
        } else if (t.need <= 0 && (t.type === 'statue' || t.type === 'cell')) this.complete(t);
        return true;
    }

    private flip(t: Item) {
        const rm = this.lv.rooms[t.room];
        rm.lit = !rm.lit;
        t.done = !rm.lit;
        this.lv.computeLight();
        this.sfx('switch', t.x, t.y);
    }

    private leaveHiding() {
        const p = this.p;
        p.hidden = null;
        this.fresh = 0;
        this.sfx('hide');
    }

    // ------------------------------------------------------------ takedowns and pockets
    private knockOut(g: Guard) {
        this.stun(g, this.has('chokehold') ? 1e9 : KO_TIME);
        g.state = 'ko';
        this.kos++;
        this.text('ZZZ', g.x, g.y, '#c8d8ff');
        if (g.mark) this.takeKey(g);
        if (g.def.leads) {
            // Without their captain the others do not know what to do for a moment.
            for (const o of this.guards) if (o !== g && !o.def.mech && !o.def.boss && o.state !== 'ko' && dist(o.x, o.y, g.x, g.y) < 8) { this.stun(o, 3.5); this.text('?', o.x, o.y + 0.6, '#ffd45e'); }
            this.say('The captain is out. His team is confused!');
        }
        this.chain = this.time - this.lastKo < 9 ? this.chain + 1 : 1;
        this.lastKo = this.time;
        if (this.chain === 2) this.flair('Double takedown', 50, g.x, g.y);
        else if (this.chain > 2) this.flair('Takedown spree', 80, g.x, g.y);
    }

    private stun(g: Guard, t: number) {
        g.state = 'stunned';
        g.t = t;
        g.meter = g.peak = g.brink = g.charge = g.dashT = g.wind = g.grab = 0;
        g.act = '';
        g.errand = null;
        g.onFriend = false;
        g.moving = false;
    }

    private takeKey(g: Guard) {
        if (this.hasKey) return;
        this.hasKey = true;
        for (const d of this.lv.doors) if (d.a === this.lv.vaultRoom || d.b === this.lv.vaultRoom) d.locked = d.hard = false;
        this.sfx('key', g.x, g.y);
        this.text('GOT THE KEY', g.x, g.y + 0.4, '#ffd45e');
        this.say('You have the key. The vault door is open!');
    }

    private pickpocket(g: Guard) {
        const p = this.p;
        p.ang = Math.atan2(g.y - p.y, g.x - p.x);
        this.sfx('steal', g.x, g.y);
        this.burst(g.x, g.y, '#ffd45e');
        if (g.def.boss) {
            g.robbed = true;
            if (g.act !== '') { g.act = ''; g.wind = 0; }
            this.gain(Math.round(this.c.pay * 0.15 / 5) * 5, g.x, g.y);
            this.say(ROBBED[g.id]!);
            this.flair('Outsmarted the boss', 100, g.x, g.y, 0);
            if (g.id === 'overseer') this.stun(g, 12);
        } else {
            this.takeKey(g);
            g.missing = 6;
            this.flair('Smooth hands', 50, g.x, g.y);
        }
        this.rob = null;
    }

    // ------------------------------------------------------------ heavy loot
    private lift(t: Item) {
        const lv = this.lv, first = !this.lifted, i = lv.idx(Math.floor(t.x), Math.floor(t.y));
        if (t.solid) { const tall = lv.grid[i] === T.TALL; t.solid = false; lv.grid[i] = T.FLOOR; if (tall) lv.computeLight(); }
        t.need = 0;
        t.done = true;
        this.carrying = this.bagged = this.lifted = true;
        this.sfx('lift');
        if (first) this.jackpot(t.x, t.y);
    }

    /** Puts the statue down right where the thief stands, so it can always be reached again. */
    private dropStatue(hit: boolean) {
        const t = this.objectiveItems()[0], p = this.p;
        this.carrying = this.bagged = false;
        this.sfx('drop');
        if (!t) return;
        this.fresh = hit ? 0 : this.time + 3;
        t.done = false;
        t.x = p.x;
        t.y = p.y;
        const r = this.lv.roomOf(p.x, p.y);
        if (r) t.room = r.id;
        if (hit) this.text('DROPPED IT', p.x, p.y + 0.9, '#ffb454');
        else this.noise(p.x, p.y, 2);
    }

    // ------------------------------------------------------------ working
    private holdAction(dt: number, held: boolean, still: boolean): boolean {
        const was = this.check;
        this.working = 0;
        const p = this.p, rate = dt * (this.has('hands') ? 1.67 : 1);
        const t = this.target, d = t ? null : this.lockedDoor(), door = d && !this.sealed(d) ? d : null, drill = !!t && t.type === 'safe' && this.c.objective === 'drill';
        const job = t && !drill && t.need > 0 && !t.done ? t : null;
        if (!held) {
            this.check = null;
            this.drillHold = 0;
            // Letting go at the right moment is worth 30% of the work. A little late still counts.
            if (was && (job || door) && was.needle > was.at - 0.012 && was.needle < was.at + was.width + 0.035) this.perfect(job, door);
            return false;
        }
        if (!still) { this.check = null; return false; }
        if (drill && t) {
            if (this.drill && !this.drill.jam) { this.complete(t); return true; }
            this.drillHold += rate;
            this.working = clamp(this.drillHold / 0.9, 0, 1);
            p.ang = turnTo(p.ang, Math.atan2(t.y - p.y, t.x - p.x), dt * 12);
            if (this.drillHold >= 0.9) { this.drillHold = 0; if (this.drill) this.fixDrill(); else this.startDrill(t); }
            return true;
        }
        if (!job && !door) { this.check = null; return false; }
        if (door && (this.pick.x !== door.x || this.pick.y !== door.y)) { this.pick.x = door.x; this.pick.y = door.y; this.pick.t = 0; }
        const need = job ? job.need : this.pick.need;
        if (!was && need >= 1.2) this.check = { needle: 0, at: 0.42 + this.rnd() * 0.38, width: this.has('perfect') ? 0.3 : 0.15 };
        else if (was) was.needle = (was.needle + dt / 1.4) % 1;
        const before = job ? job.progress : this.pick.t, now = before + rate;
        if (job) job.progress = now; else this.pick.t = now;
        this.working = clamp(now / need, 0, 1);
        p.ang = turnTo(p.ang, job ? Math.atan2(job.y - p.y, job.x - p.x) : Math.atan2(door!.y + 0.5 - p.y, door!.x + 0.5 - p.x), dt * 12);
        if (Math.floor(now * 5) !== Math.floor(before * 5)) this.sfx(!job || job.type === 'safe' ? 'dial' : job.type === 'artifact' || job.type === 'cell' ? 'saw' : 'beep');
        if (now >= need) { this.check = null; if (job) this.complete(job); else this.unlock(door!); }
        return true;
    }

    private perfect(job: Item | null, door: Door | null) {
        this.sfx('perfect');
        this.flair('Perfect!', 40, this.p.x, this.p.y, 0);
        if (job) { job.progress += job.need * 0.3; if (job.progress >= job.need) this.complete(job); } else if (door) { this.pick.t += this.pick.need * 0.3; if (this.pick.t >= this.pick.need) this.unlock(door); }
    }

    private unlock(d: Door) {
        d.locked = d.hard = false;
        this.pick.t = 0;
        this.sfx('unlock');
        this.text('UNLOCKED', d.x + 0.5, d.y + 0.5, '#8cf0a0');
    }

    private complete(t: Item) {
        t.progress = t.need;
        if (t.type === 'statue') { this.burst(t.x, t.y, this.lv.theme.accent); this.lift(t); this.cleanVault(); return; }
        t.done = true;
        this.burst(t.x, t.y, this.lv.theme.accent);
        if (t.type === 'panel') { this.offline = 32; this.sfx('unlock'); this.say('Cameras and lasers offline for 32s'); this.signalLost(1e9); return; }
        if (t.type === 'terminal') {
            this.sfx('unlock');
            if (this.terminals().every((i) => i.done)) { for (const d of this.lv.doors) { d.locked = false; d.hard = false; } this.say('Vault door released!'); }
            return;
        }
        if (t.type === 'cell') {
            const p = this.p;
            this.bagged = true;
            this.follower = { x: p.x, y: p.y, ang: p.ang, walk: 0, moving: false, down: false, hidden: false, safe: 2, stuck: 0 };
            this.sfx('free');
            this.text('FREE AT LAST', t.x, t.y, '#8cf0a0');
            this.say('Your friend is free. Get to the van together!', 4);
            this.lastStand();
            this.noise(t.x, t.y, 5 + this.c.stage * 0.4);
            this.cleanVault();
            return;
        }
        if (this.objectiveItems().every((i) => i.done)) {
            this.bagged = true;
            this.drill = null;
            this.jackpot(t.x, t.y);
            this.cleanVault();
        } else this.sfx('unlock');
    }

    private jackpot(x: number, y: number) {
        this.sfx('jackpot');
        this.say(tr('Got it: {0}. Now get out!', tr(this.lv.theme.prize)), 4);
        this.text('JACKPOT', x, y, '#ffd45e');
        this.lastStand();
        // The place wakes up a little once the prize is gone.
        this.noise(x, y, 5 + this.c.stage * 0.4);
    }

    /** Final act: Kane turns every light on and comes for the thief himself. */
    private lastStand() {
        if (!this.final || !this.guards.some((g) => g.id === 'kane')) return;
        for (const r of this.lv.rooms) r.lit = true;
        for (const i of this.lv.items) if (i.type === 'switch') i.done = false;
        this.lv.computeLight();
        this.sfx('boss');
        this.say('"Lights on! Nobody leaves this building!"', 4);
        this.kaneT = 5;
    }

    // ------------------------------------------------------------ drill
    private startDrill(t: Item) {
        // Generators may give the running time as need; a normal safe value is far too short for a drill.
        this.drill = { x: t.x, y: t.y, t: 0, need: t.need >= 10 ? t.need : 24 + this.c.stage * 1.5, jam: false };
        this.jams = [0.3 + this.rnd() * 0.2].concat(this.c.stage >= 5 ? [0.68 + this.rnd() * 0.15] : []);
        this.pulse = 2;
        this.sfx('drill');
        this.say('The drill is running. Loot the place meanwhile!');
    }

    private fixDrill() {
        if (!this.drill) return;
        this.drill.jam = false;
        this.pulse = 2.5;
        this.sfx('fix');
        this.text('FIXED', this.drill.x, this.drill.y + 0.4, '#8cf0a0');
    }

    private updateDrill(dt: number) {
        const k = this.drill;
        if (!k || !this.drilling()) return;
        const a = k.t / k.need;
        k.t = Math.min(k.need, k.t + dt);
        const b = k.t / k.need, it = this.objectiveItems()[0];
        if (it) it.progress = it.need * b;
        if (b >= 1) { this.sfx('unlock', k.x, k.y); this.text('OPEN', k.x, k.y + 0.4, '#8cf0a0'); this.say('The drill is through. Get the prize!', 4); return; }
        if (this.jams.some((j) => a < j && b >= j)) { k.jam = true; this.sfx('jam', k.x, k.y); this.text('JAMMED', k.x, k.y + 0.4, '#ff7a6a'); this.say('The drill is jammed. Go fix it!', 4); return; }
        this.pulse -= dt;
        if (this.pulse > 0) return;
        this.pulse = 5;
        this.sfx('drill', k.x, k.y);
        this.pings.push({ x: k.x, y: k.y, t: 0, r: 6, kind: 'noise' });
        // Each guard comes to look once in a while instead of camping there.
        for (const g of this.guards) if (g.state === 'patrol' && g.bored <= 0 && !g.def.fly && dist(g.x, g.y, k.x, k.y) < 6) { g.bored = 24; this.investigate(g, k.x, k.y); }
    }

    // ------------------------------------------------------------ the friend
    private updateFriend(dt: number) {
        const f = this.follower, p = this.p, lv = this.lv;
        if (!f) return;
        f.moving = false;
        f.safe = Math.max(0, f.safe - dt);
        const d = dist(f.x, f.y, p.x, p.y);
        if (f.down) {
            f.hidden = false;
            if (d < 0.9 && !p.hidden) { f.down = false; f.safe = 3; f.stuck = 0; this.sfx('free', f.x, f.y); this.text('ON YOUR FEET!', f.x, f.y + 0.5, '#8cf0a0'); }
            return;
        }
        f.hidden = !!p.hidden;
        if (f.hidden || d < 0.95) { f.stuck = 0; return; }
        const solid = (x: number, y: number) => lv.solidPlayer(x, y);
        let nx = p.x, ny = p.y, ok = true;
        if (!lv.clearWalk(f.x, f.y, p.x, p.y, false) || !lv.los(f.x, f.y, p.x, p.y)) {
            const path = lv.path(f.x, f.y, p.x, p.y, false, true);
            if (!path) ok = false;
            else if (path.length) { let i = 0; if (path.length > 3 && lv.clearWalk(f.x, f.y, path[2], path[3], false) && lv.los(f.x, f.y, path[2], path[3])) i = 2; nx = path[i]; ny = path[i + 1]; }
        }
        const ox = f.x, oy = f.y, l = dist(f.x, f.y, nx, ny);
        if (ok && l > 0.01) {
            const step = Math.min(l, clamp((d - 0.6) * 3.2, 1, 5) * dt);
            f.x += ((nx - f.x) / l) * step;
            f.y += ((ny - f.y) / l) * step;
            lv.collide(f, 0.25, solid);
            f.ang = turnTo(f.ang, Math.atan2(ny - oy, nx - ox), dt * 12);
        }
        const moved = dist(ox, oy, f.x, f.y);
        f.walk += moved;
        f.moving = moved > 0.002;
        f.stuck = moved < dt * 0.4 ? f.stuck + dt : 0;
        // Left behind or wedged in: catch up, preferably where the thief is not looking.
        if ((f.stuck > 1.2 || d > 8) && !lv.los(p.x, p.y, f.x, f.y) || f.stuck > 3) {
            let to: { x: number; y: number } = p;
            for (let i = this.trail.length - 1; i >= 0; i--) { const q = this.trail[i], qd = dist(q.x, q.y, p.x, p.y); if (qd > 4) break; if (qd > 1 && !solid(Math.floor(q.x), Math.floor(q.y)) && lv.los(q.x, q.y, p.x, p.y)) { to = q; break; } }
            f.x = to.x;
            f.y = to.y;
            f.stuck = 0;
        }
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
        else if (id === 'decoy') {
            const d = clamp(lv.ray(p.x, p.y, cx, cy, 2.2) - 0.5, 0, 1.7), t = this.stand(p.x + cx * d, p.y + cy * d);
            this.decoys.push({ x: t[0], y: t[1], t: DECOY_TIME });
            this.sfx('decoy');
        } else if (id === 'cloak') { this.cloak = CLOAK_TIME; this.sfx('cloak'); this.burst(p.x, p.y, '#a8f0ff'); }
        else if (id === 'key') { if (!this.useKey()) { this.sfx('deny'); this.say('Stand next to something locked first'); return; } }
        else if (id === 'dart') {
            let best: Guard | null = null, bd = 8, shielded = false;
            for (const g of this.guards) {
                const d = dist(g.x, g.y, p.x, p.y);
                if (g.state === 'ko' || g.def.noKo || g.def.mech || d >= bd || !lv.los(p.x, p.y, g.x, g.y)) continue;
                if (g.def.shield && Math.abs(angDiff(g.ang, Math.atan2(p.y - g.y, p.x - g.x))) < 1.5) { shielded = true; continue; }
                bd = d;
                best = g;
            }
            if (!best) { this.sfx('deny'); this.say(shielded ? 'The shield stops darts. Aim from behind!' : 'No human target in sight'); return; }
            p.ang = Math.atan2(best.y - p.y, best.x - p.x);
            this.sfx('dart');
            this.burst(best.x, best.y, '#8cf0a0');
            this.knockOut(best);
        } else {
            this.sfx('emp');
            this.pings.push({ x: p.x, y: p.y, t: 0, r: 8, kind: 'emp' });
            for (const c of lv.cams) if (dist(c.x, c.y, p.x, p.y) < 8) { c.off = 20; c.meter = 0; }
            for (const s of lv.spots) if (dist(s.x, s.y, p.x, p.y) < 8 + s.r) { s.off = 20; s.meter = 0; }
            this.offline = Math.max(this.offline, 6);
            for (const g of this.guards) if (g.def.mech && g.state !== 'ko' && dist(g.x, g.y, p.x, p.y) < 8) this.stun(g, g.def.boss ? 9 : 14);
            this.signalLost(12);
        }
        this.gadgetsUsed++;
        if (this.has('spare') && this.gadgetsUsed % 3 === 0) { this.text('FREE GADGET!', p.x, p.y + 0.5, '#ffb8e0'); return; }
        run.gadgets[id]--;
        if (run.gadgets[id] <= 0) this.cycleGadget();
    }

    /** Skeleton key: finishes whatever the action button would work on. */
    private useKey(): boolean {
        const t = this.target, k = this.drill, d = t ? null : this.lockedDoor();
        if (this.c.objective === 'drill' && ((t && t.type === 'safe') || (k && dist(k.x, k.y, this.p.x, this.p.y) < 1.6))) {
            if (k && k.t >= k.need) return false;
            if (!k) this.startDrill(t!);
            this.drill!.jam = false;
            this.drill!.t = this.drill!.need * 0.9999;
            this.jams = [];
        } else if (t && t.need > 0 && !t.done) this.complete(t);
        else if (d && !this.sealed(d)) this.unlock(d);
        else return false;
        this.sfx('key');
        return true;
    }

    cycleGadget() {
        const g = this.run.gadgets, i = GADGET_IDS.indexOf(this.run.sel);
        for (let k = 1; k <= GADGET_IDS.length; k++) { const id: GadgetId = GADGET_IDS[(i + k) % GADGET_IDS.length]; if (g[id] > 0) { this.run.sel = id; return; } }
    }

    /** The Director works through the cameras: without a signal he is lost for a moment. */
    private signalLost(radius: number) {
        for (const g of this.guards) if (g.id === 'director' && !g.robbed && g.state !== 'ko' && dist(g.x, g.y, this.p.x, this.p.y) < radius) { this.stun(g, 4); this.text('NO SIGNAL', g.x, g.y + 0.5, '#8ce0ff'); }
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
    /** 0 = not visible, otherwise how strongly the thief (or the friend) is seen this frame. */
    private sees(g: Guard, friend = false): number {
        const p = this.p, f = this.follower, def = g.def;
        if (this.cloak > 0) return 0;
        if (friend ? !f || f.hidden || f.down || f.safe > 0 : p.hidden || p.ghost > 0) return 0;
        const q = friend ? f! : p, d = dist(g.x, g.y, q.x, q.y);
        if (d > def.range * 1.3 && d > def.sense) return 0;
        const lit = (friend ? this.lv.lightAt(q.x, q.y) : p.lit) > DARK || this.c.mod === 'blackout' && def.darkMul >= 1;
        let range = def.range * (lit ? 1 : def.darkMul);
        if (g.state === 'chase' || g.state === 'search') range *= 1.2;
        if (this.alarm > 0) range *= 1.08;
        const calm = g.id === 'dog' && this.has('whisperer');
        if (calm) range *= 0.45;
        const ang = Math.abs(angDiff(g.ang, Math.atan2(q.y - g.y, q.x - g.x)));
        const inCone = d < range && ang < def.half * (g.state === 'chase' ? 1.5 : 1);
        const near = d < def.sense * (p.sneaking ? 0.55 : 1) * (calm ? 0.4 : 1);
        if (!inCone && !near) return 0;
        if (!this.lv.los(g.x, g.y, q.x, q.y) || this.smoked(g.x, g.y, q.x, q.y)) return 0;
        const close = 1 - clamp(d / Math.max(range, 0.1), 0, 1);
        let s = (0.75 + close * close * 3.2 + close * 1.1) * (p.sneaking ? 0.8 : 1.2) * (lit ? 1.1 : 0.8);
        if (def.still) s *= 3; // the beam is so thin that it has to notice quickly
        if (g.led) s *= 1.35;
        if (friend) s *= 0.65;
        // Nobody is caught in the first moments of a job.
        return this.time < 3 ? s * 0.3 : s;
    }

    private startChase(g: Guard, friend = false) {
        if (g.state !== 'chase') {
            this.spotted++;
            this.alert(g);
            g.shot = Math.max(g.shot, 0.7);
            this.sfx(g.id === 'dog' ? 'bark' : 'spotted', g.x, g.y);
            this.text('!', g.x, g.y + 0.6, '#ff4a5a');
            for (const o of this.guards) if (o !== g && (o.state === 'patrol' || o.state === 'suspicious' || o.state === 'investigate' || o.state === 'search') && dist(o.x, o.y, g.x, g.y) < 6) {
                if (g.def.leads && !o.def.still && !o.def.fly) { this.alert(o); o.lost = 0.8; o.lastX = this.p.x; o.lastY = this.p.y; } else if (o.state === 'patrol' || o.state === 'suspicious') this.investigate(o, this.p.x, this.p.y);
            }
        }
        g.onFriend = friend;
        const q = friend && this.follower ? this.follower : this.p;
        g.lost = 0;
        g.repath = 0;
        g.lastX = q.x;
        g.lastY = q.y;
    }

    private alert(g: Guard) {
        g.state = 'chase';
        g.t = 0;
        g.meter = 1;
        g.peak = g.brink = g.radio = g.charge = g.grab = 0;
        g.hunts++;
        g.repath = 0;
        g.path = [];
        g.act = '';
        g.wind = 0;
        g.errand = null;
        g.onFriend = false;
    }

    // ------------------------------------------------------------ guard brain
    private updateGuard(g: Guard, dt: number) {
        const p = this.p, def = g.def;
        const pd = dist(g.x, g.y, p.x, p.y);
        const visible = pd < 13 && (pd < 1.2 || this.lv.los(p.x, p.y, g.x, g.y)) && !p.hidden || (p.hidden && pd < 5);
        const sense = this.has('senses') ? 13 : 7;
        g.vis = lerp(g.vis, visible ? 1 : pd < sense ? (this.has('senses') ? 0.6 : 0.34) : 0, Math.min(1, dt * 8));
        g.moving = false;
        g.fooled = Math.max(0, g.fooled - dt);
        g.bored = Math.max(0, g.bored - dt);
        if (def.boss && !g.met && visible && !p.hidden && pd < 9) { g.met = true; this.sfx('boss', g.x, g.y); this.text(def.name, g.x, g.y + 0.9, '#ff9a4a'); this.say(def.blurb, 4); }
        if (g.state === 'ko' || g.state === 'stunned') {
            g.t -= dt;
            if (g.state === 'ko' && g.t > 2.5) for (const o of this.guards) {
                // Colleagues wake sleeping guards they stumble upon.
                if (o === g || o.state === 'ko' || o.state === 'stunned' || o.state === 'chase' || o.id === 'dog' || o.def.mech || o.def.still) continue;
                const d = dist(o.x, o.y, g.x, g.y);
                if (d < 3.4 && Math.abs(angDiff(o.ang, Math.atan2(g.y - o.y, g.x - o.x))) < o.def.half && this.lv.los(o.x, o.y, g.x, g.y)) {
                    this.text('MAN DOWN!', o.x, o.y + 0.5, '#ffb454');
                    g.t = 2.5;
                    this.investigate(o, g.x, g.y);
                    break;
                }
            }
            if (g.t <= 0) { g.state = 'search'; g.t = 6; g.wait = 0.6; g.lastX = g.x; g.lastY = g.y; g.path = []; g.repath = 0; }
            return;
        }
        if (g.missing > 0) { g.missing -= dt; if (g.missing <= 0 && g.state === 'patrol') { this.text('MY KEY!', g.x, g.y + 0.5, '#ffb454'); this.investigate(g, g.x, g.y); } }

        // A hologram beats everything except a thief standing right there.
        const d = this.lure(g);
        if (d && !(pd < 2 && this.sees(g) > 0)) { this.follow(g, d, dt); return; }

        g.led = !def.leads && !def.mech && this.captains.some((c) => dist(c.x, c.y, g.x, g.y) < 6);
        let s = this.sees(g), sf = this.follower && !def.still ? this.sees(g, true) : 0;
        // Whoever is closer gets the attention.
        if (s > 0 && sf > 0) { if (dist(g.x, g.y, this.follower!.x, this.follower!.y) < pd) s = 0; else sf = 0; }
        if (g.state === 'chase' && s + sf > 0) g.onFriend = sf > 0;
        const both = s + sf;
        g.seen = both > 0;
        const wary = this.has('cloak') ? 0.65 : 1;
        if (g.state !== 'chase') {
            if (both > 0) {
                g.meter = Math.min(1, g.meter + both * wary * dt * (g.state === 'patrol' ? 0.95 : 1.3));
                g.peak = Math.max(g.peak, g.meter);
                p.seenBy = Math.max(p.seenBy, g.meter);
                g.brink = g.meter >= 1 ? g.brink + dt : 0;
            } else {
                g.meter = Math.max(0, g.meter - dt * (g.meter > 0.9 ? 1 : 0.35));
                g.brink = 0;
                if (g.peak > 0.7 && g.meter < g.peak - 0.15) this.flair('Close call', 25);
                if (g.meter < g.peak - 0.15) g.peak = 0;
            }
            // A last instant to slip out of the cone.
            if (g.brink > 0.14) this.startChase(g, sf > 0);
            else if (both > 0) {
                const q = sf > 0 ? this.follower! : p;
                if (g.meter > 0.35 && g.state !== 'suspicious' && !g.act && !def.still) { if (g.state === 'patrol') this.sfx('huh', g.x, g.y); g.state = 'suspicious'; g.errand = null; }
                if (g.state === 'suspicious') { g.t = 1.1; g.lastX = q.x; g.lastY = q.y; }
            }
        }
        if (def.still) { this.snipe(g, s > 0, pd, dt); return; }
        if ((def.boss || g.act || g.dashT > 0) && this.ability(g, s > 0, pd, dt)) return;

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
            if (this.go(g, tx, ty, def.walk * (this.alarm > 0 ? 1.25 : 1), dt)) { g.ri = (g.ri + 2) % g.route.length; g.wait = this.alarm > 0 ? 0.4 : 0.7 + this.rnd() * 1.6; }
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
            if (this.go(g, g.lastX, g.lastY, g.rush ? def.run : def.walk * 1.35, dt) || g.t > 14) {
                g.state = 'search'; g.t = 4.5; g.wait = 1.2; g.path = []; g.repath = 0;
                if (g.errand && g.errand.type === 'switch') { if (!this.lv.rooms[g.errand.room].lit) { this.flip(g.errand); this.text('LET THERE BE LIGHT', g.x, g.y + 0.5, '#ffd45e'); } g.errand = null; }
            }
            break;
        case 'search':
            g.t -= dt;
            if (g.wait > 0) { g.wait -= dt; g.look += dt; g.ang += Math.sin(g.look * 2.6) * dt * 2.4; break; }
            if (!g.path.length && g.repath <= 0) {
                const rm = this.lv.roomOf(g.lastX, g.lastY);
                let t = rm ? this.floorIn(this.rnd, rm.id) : null;
                // Investigators walk up to hiding spots instead of wandering.
                if (def.checksHiding && !g.robbed && rm && !g.errand) { const lk = this.lv.items.filter((i) => i.type === 'locker' && i.room === rm.id)[0]; if (lk && this.rnd() < 0.7) { t = this.stand(lk.x + Math.cos(lk.face), lk.y + Math.sin(lk.face)); g.errand = lk; } }
                g.tx = t ? t[0] : g.x;
                g.ty = t ? t[1] : g.y;
                g.path = [g.tx, g.ty];
                g.repath = 0;
            }
            if (this.go(g, g.tx, g.ty, def.walk * 1.25, dt)) {
                g.path = [];
                g.repath = 0;
                g.wait = 0.9;
                // Opening a locker takes a moment: the last chance to jump out and run.
                if (g.errand && g.errand.type === 'locker' && dist(g.x, g.y, g.errand.x, g.errand.y) < 1.8) { g.act = 'scan'; g.wind = 0.8; g.skillX = g.errand.x; g.skillY = g.errand.y; g.wait = 0.5; } else g.errand = null;
            }
            if (g.t <= 0 && !g.act) { g.state = 'patrol'; g.wait = 0.3; g.path = []; g.repath = 0; g.errand = null; g.rush = false; }
            break;
        case 'chase':
            this.chase(g, both > 0, dt);
            break;
        }
    }

    private lure(g: Guard): Decoy | null {
        if (!this.decoys.length || g.fooled > 0 || g.dashT > 0) return null;
        for (const d of this.decoys) {
            const l = dist(g.x, g.y, d.x, d.y);
            if (l > 10 || (g.state === 'patrol' && l > 5 && Math.abs(angDiff(g.ang, Math.atan2(d.y - g.y, d.x - g.x))) > g.def.half + 0.4)) continue;
            if (this.lv.los(g.x, g.y, d.x, d.y) && !this.smoked(g.x, g.y, d.x, d.y)) return d;
        }
        return null;
    }

    private follow(g: Guard, d: Decoy, dt: number) {
        if (g.state !== 'investigate') { this.investigate(g, d.x, d.y, true); this.text('!', g.x, g.y + 0.6, '#c8a0ff'); }
        g.meter = Math.max(0.3, g.meter - dt);
        g.lastX = d.x;
        g.lastY = d.y;
        if (g.def.still) { g.ang = turnTo(g.ang, Math.atan2(d.y - g.y, d.x - g.x), dt * 2); return; }
        if (dist(g.x, g.y, d.x, d.y) > 0.8 && !this.go(g, d.x, d.y, g.def.run, dt)) return;
        // His hands go straight through it.
        g.fooled = 9;
        g.state = 'search';
        g.t = 5;
        g.wait = 1.6;
        g.path = [];
        g.repath = 0;
        this.text('?', g.x, g.y + 0.6, '#ffd45e');
    }

    private chase(g: Guard, sees: boolean, dt: number) {
        const p = this.p, def = g.def, f = this.follower;
        if (g.onFriend && (!f || f.down)) { g.onFriend = false; g.lost = 3; }
        const fr = g.onFriend ? f : null, q = fr || p, pd = dist(g.x, g.y, q.x, q.y), gone = this.cloak > 0 || !!p.hidden || (!fr && p.ghost > 0);
        g.t += dt;
        if (sees) { g.lost = 0; g.lastX = q.x; g.lastY = q.y; g.radio += dt; } else {
            g.lost += dt;
            // A moment of memory lets guards follow around the first corner.
            if (g.lost < 0.7 && !gone && !this.smoked(g.x, g.y, q.x, q.y)) { g.lastX = q.x; g.lastY = q.y; }
        }
        if (!fr && p.hidden && g.lost < 0.9 && pd < 2.2) { this.leaveHiding(); this.text('GOTCHA!', g.x, g.y + 0.5, '#ff4a5a'); }
        if (def.radio && g.radio > 2.2 && this.alarm <= 0) { this.pings.push({ x: g.x, y: g.y, t: 0, r: 3, kind: 'radio' }); this.raiseAlarm(p.x, p.y, 'Backup called in!'); }
        if (def.shoots && !fr && !g.robbed) {
            g.shot -= dt;
            if (g.charge > 0) {
                g.charge -= dt;
                g.ang = turnTo(g.ang, Math.atan2(p.y - g.y, p.x - g.x), dt * 3.2);
                if (g.charge <= 0) { this.fire(g, 7.5, 1.3); g.shot = 2.3; this.sfx('taser', g.x, g.y); }
                return;
            }
            if (g.shot <= 0 && sees && pd < 6 && pd > 1.4) { g.charge = 0.65; this.sfx('charge', g.x, g.y); return; }
        }
        if (g.lost > (g.id === 'dog' ? 3.2 : 2.2) && dist(g.x, g.y, g.lastX, g.lastY) < 0.7 || g.lost > 6) {
            g.state = 'search';
            g.t = 7;
            g.wait = 0.7;
            g.meter = 0.3;
            g.path = [];
            g.repath = 0;
            g.onFriend = false;
            this.sfx('lost', g.x, g.y);
            this.text('?', g.x, g.y + 0.6, '#ffd45e');
            return;
        }
        this.go(g, g.lastX, g.lastY, def.run, dt);
        // Hands need a moment to close, so a door that opens onto a guard is not an instant hit.
        const free = fr ? fr.safe <= 0 : p.inv <= 0 && p.dash <= 0;
        if (pd < 0.72 && free && !gone && g.t > 0.35 && this.lv.los(g.x, g.y, q.x, q.y)) g.grab += dt; else g.grab = 0;
        if (g.grab <= 0.1) return;
        if (fr) { this.catchFriend(g, fr); return; }
        this.hurt(g.x, g.y);
        this.stun(g, 2.4);
        g.meter = 0.6;
    }

    private catchFriend(g: Guard, f: Friend) {
        f.down = true;
        f.moving = false;
        this.sfx('friend', f.x, f.y);
        this.text('HELP!', f.x, f.y + 0.6, '#ff7a6a');
        this.say('They caught your friend. Get close to help them up!', 4);
        // Proud of himself, he soon goes back to work.
        this.stun(g, 1.2);
        for (const o of this.guards) if (o.onFriend) { o.onFriend = false; o.lost = 3; o.lastX = f.x; o.lastY = f.y; }
    }

    private fire(g: Guard, v: number, t: number, fast = false) { this.shots.push({ x: g.x + Math.cos(g.ang) * 0.5, y: g.y + Math.sin(g.ang) * 0.5, dx: Math.cos(g.ang) * v, dy: Math.sin(g.ang) * v, t, fast }); }

    // ------------------------------------------------------------ sniper
    private snipe(g: Guard, sees: boolean, pd: number, dt: number) {
        const p = this.p, to = Math.atan2(p.y - g.y, p.x - g.x);
        g.shot -= dt;
        // Once locked on he follows with the whole rifle, not just the thin beam.
        const track = g.state === 'chase' && !p.hidden && p.ghost <= 0 && this.cloak <= 0 && pd < 14 && Math.abs(angDiff(g.ang, to)) < 0.6 && this.lv.los(g.x, g.y, p.x, p.y) && !this.smoked(g.x, g.y, p.x, p.y);
        if (g.charge > 0) {
            g.charge -= dt;
            // The barrel freezes just before the shot: that is the moment to step aside.
            if (g.charge > 0.3) { if (track) { g.lost = 0; g.ang = turnTo(g.ang, to, dt * 1.6); } else { g.lost += dt; if (g.lost > 0.25) { g.charge = 0; g.shot = 0.9; } } }
            if (g.charge <= 0 && g.lost <= 0.25) { this.fire(g, 17, 0.9, true); g.shot = 1.5; this.sfx('snipe', g.x, g.y); }
            return;
        }
        switch (g.state) {
        case 'chase':
            if (track || sees) { g.lost = 0; g.ang = turnTo(g.ang, to, dt * 0.9); if (g.shot <= 0) { g.charge = 0.8; this.sfx('lock', g.x, g.y); } } else g.lost += dt;
            if (g.lost > 2) { g.state = 'search'; g.t = 4; g.meter = 0; g.look = 0; this.text('?', g.x, g.y + 0.6, '#ffd45e'); }
            break;
        case 'investigate':
            g.t += dt;
            g.ang = turnTo(g.ang, Math.atan2(g.lastY - g.y, g.lastX - g.x), dt * 1.4);
            if (g.t > 3.5) g.state = 'patrol';
            break;
        case 'search':
            g.t -= dt;
            g.look += dt;
            g.ang += Math.sin(g.look * 1.6) * dt * 0.6;
            if (g.t <= 0) g.state = 'patrol';
            break;
        default:
            g.state = 'patrol';
            // Something moved in the scope: he lingers, so standing still in the beam is a bad idea.
            if (sees) { g.ang = turnTo(g.ang, to, dt * 0.35); break; }
            g.look += dt;
            g.ang = turnTo(g.ang, g.base + Math.sin(g.look * 0.5) * 0.75, dt * 0.8);
        }
    }

    // ------------------------------------------------------------ boss abilities
    /** Runs wind-ups and special moves. Returns true while one is in progress. */
    private ability(g: Guard, sees: boolean, pd: number, dt: number): boolean {
        const p = this.p, id = g.id;
        g.skill -= dt;
        if (g.dashT > 0) { this.charging(g, dt); return true; }
        if (g.act) {
            g.wind -= dt;
            // The aim follows until the last quarter second, then it is fixed.
            if ((g.act === 'charge' || g.act === 'throw') && g.wind > 0.25 && sees) { g.skillX = p.x; g.skillY = p.y; }
            g.ang = turnTo(g.ang, Math.atan2(g.skillY - g.y, g.skillX - g.x), dt * 9);
            if (g.wind <= 0) this.unleash(g);
            return true;
        }
        if (g.robbed) return false;
        const begin = (act: Guard['act'], wind: number, sfx: string, x = p.x, y = p.y) => { g.act = act; g.wind = wind; g.skillX = x; g.skillY = y; this.sfx(sfx, g.x, g.y); return true; };
        const last = id === 'kane' && this.final, angry = last && this.bagged;
        if (g.state === 'chase' && sees && !g.onFriend && g.skill <= 0 && g.charge <= 0 && g.t > 0.5) {
            if ((id === 'sarge' || (angry && g.hunts % 2 === 0)) && pd > 2.2 && pd < 8) return begin('charge', 0.75, 'charge2');
            if ((id === 'commander' || last) && pd > 2.6 && pd < 7.5) return begin('throw', 0.75, 'flashthrow');
        }
        if (g.state === 'chase') return false;
        if (id === 'handler' && g.skill <= 0) {
            if (this.guards.length < 20 && this.guards.filter((o) => o.id === 'dog').length < 3) return begin('whistle', 1, 'whistle', g.x + Math.cos(g.ang), g.y + Math.sin(g.ang));
            g.skill = 20;
        }
        if (id === 'overseer' && g.skill <= 0 && pd < 10) return begin('scan', 1.1, 'scan', g.x + Math.cos(g.ang), g.y + Math.sin(g.ang));
        if (id === 'fox' && g.skill <= 0 && g.state === 'patrol') {
            g.skill = 10;
            const lv = this.lv, dark = lv.items.filter((i) => i.type === 'switch' && !lv.rooms[i.room].lit).sort((a, b) => dist(a.x, a.y, g.x, g.y) - dist(b.x, b.y, g.x, g.y))[0];
            const here = lv.roomOf(g.x, g.y), lk = here ? lv.items.filter((i) => i.type === 'locker' && i.room === here.id)[0] : undefined;
            if (dark) { this.investigate(g, dark.x, dark.y); g.errand = dark; } else if (lk) {
                const t = this.stand(lk.x + Math.cos(lk.face), lk.y + Math.sin(lk.face));
                g.state = 'search'; g.t = 6; g.wait = 0; g.errand = lk; g.tx = t[0]; g.ty = t[1]; g.path = [t[0], t[1]]; g.repath = 0;
            }
        }
        return false;
    }

    private unleash(g: Guard) {
        const p = this.p, act = g.act;
        g.wind = 0;
        if (act === 'charge') { g.dashT = 1.1; g.stuck = 0; g.ang = Math.atan2(g.skillY - g.y, g.skillX - g.x); return; }
        g.act = '';
        if (act === 'throw') {
            const d = dist(g.x, g.y, g.skillX, g.skillY) || 1, m = Math.min(d, Math.max(0.3, this.lv.ray(g.x, g.y, (g.skillX - g.x) / d, (g.skillY - g.y) / d, d + 0.3) - 0.3));
            this.flashes.push({ x: g.x, y: g.y, sx: g.x, sy: g.y, ex: g.x + ((g.skillX - g.x) / d) * m, ey: g.y + ((g.skillY - g.y) / d) * m, t: 0, dur: 0.65 });
            this.sfx('throw', g.x, g.y);
            g.skill = 8;
            return;
        }
        if (act === 'whistle') {
            g.skill = 20;
            const dog = this.addGuard('dog', g.x, g.y, g.route.slice());
            dog.ri = g.ri;
            dog.ang = g.ang;
            this.say('Mama Wolf called another dog!');
            if (g.state !== 'patrol') this.investigate(dog, g.lastX, g.lastY);
            return;
        }
        if (g.errand && g.errand.type === 'locker') {
            const lk = g.errand;
            g.errand = null;
            if (p.hidden === lk) { this.text('FOUND YOU!', g.x, g.y + 0.5, '#ff4a5a'); this.leaveHiding(); p.inv = Math.max(p.inv, 0.5); this.startChase(g); }
            return;
        }
        if (g.id === 'overseer') {
            g.skill = 8;
            this.pings.push({ x: g.x, y: g.y, t: 0, r: SCAN_R, kind: 'radio' });
            if (!p.hidden && p.ghost <= 0 && this.cloak <= 0 && dist(g.x, g.y, p.x, p.y) < SCAN_R && this.lv.los(g.x, g.y, p.x, p.y) && !this.smoked(g.x, g.y, p.x, p.y)) this.startChase(g);
            return;
        }
        if (g.id === 'director') { g.skill = 6; this.investigate(g, g.skillX, g.skillY, true); }
    }

    /** A charging bull does not turn. Walls and furniture hurt him more than he hurts them. */
    private charging(g: Guard, dt: number) {
        const p = this.p, step = 9.5 * dt / 3, c = Math.cos(g.ang), s = Math.sin(g.ang), fly = !!g.def.fly;
        g.dashT -= dt;
        g.moving = true;
        const ox = g.x, oy = g.y;
        for (let k = 0; k < 3; k++) { g.x += c * step; g.y += s * step; this.lv.collide(g, 0.28, (x, y) => this.lv.solidGuard(x, y, fly)); }
        g.walk += dist(ox, oy, g.x, g.y);
        const d = dist(g.x, g.y, p.x, p.y);
        if (d < 0.85 && p.inv <= 0 && p.dash <= 0 && !p.hidden) { this.hurt(g.x, g.y); this.stun(g, 1.8); g.skill = 5; return; }
        if ((g.x - ox) * c + (g.y - oy) * s < step * 3 * 0.55) {
            this.sfx('slam', g.x, g.y);
            this.events.push({ t: 'shake', name: '', x: g.x, y: g.y });
            this.burst(g.x, g.y, '#ffd45e');
            this.stun(g, 3.8);
            g.skill = 5;
            if (d < 7) this.flair('Ole!', 60, g.x, g.y);
            return;
        }
        if (g.dashT <= 0) { g.act = ''; g.skill = 4; g.repath = 0; g.path = []; }
    }

    hurt(fx: number, fy: number) {
        const p = this.p;
        if (p.inv > 0) return;
        const a = Math.atan2(p.y - fy, p.x - fx);
        for (let k = 0; k < 6; k++) { p.x += Math.cos(a) * 0.14; p.y += Math.sin(a) * 0.14; this.lv.collide(p, 0.3, (x, y) => this.lv.solidPlayer(x, y)); }
        p.inv = 2.2;
        p.dashCd = 0;
        this.check = null;
        this.events.push({ t: 'shake', name: '', x: 0, y: 0 });
        if (p.shield) { p.shield = false; this.sfx('shield'); this.text('BLOCKED', p.x, p.y + 0.5, '#8cf0a0'); return; }
        p.hp--;
        this.hits++;
        this.sfx('hurt');
        this.burst(p.x, p.y, '#ff4a5a');
        this.text('-1', p.x, p.y + 0.5, '#ff4a5a');
        if (this.carrying) this.dropStatue(true);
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
        // Shields are heavy: running circles round a riot officer works.
        g.ang = turnTo(g.ang, want, dt * (g.state === 'chase' ? 9 : 4.5) * (g.def.shield ? 0.55 : 1));
        const v = speed * (off > 1.1 ? 0.25 : lerp(1, 0.7, off / 1.1));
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

    // ------------------------------------------------------------ cameras and searchlights
    private updateCams(dt: number) {
        const p = this.p;
        for (const c of this.lv.cams) {
            c.off = Math.max(0, c.off - dt);
            if (c.off > 0 || this.offline > 0) { c.meter = 0; continue; }
            const d = dist(c.x, c.y, p.x, p.y), a = Math.atan2(p.y - c.y, p.x - c.x);
            const see = !p.hidden && p.ghost <= 0 && this.cloak <= 0 && d < c.range && Math.abs(angDiff(c.ang, a)) < c.half && this.lv.los(c.x, c.y, p.x, p.y) && !this.smoked(c.x, c.y, p.x, p.y);
            if (see) {
                if (c.meter === 0) this.sfx('beep', c.x, c.y);
                c.ang = turnTo(c.ang, a, dt * 0.9);
                c.meter = Math.min(1, c.meter + dt * (this.has('cloak') ? 0.55 : 0.85) * (p.lit > DARK ? 1.1 : 0.7));
                p.seenBy = Math.max(p.seenBy, c.meter);
                if (c.meter > 0.25) for (const g of this.guards) if (g.id === 'director' && !g.robbed && !g.act && g.skill <= 0 && (g.state === 'patrol' || g.state === 'investigate' || g.state === 'search')) {
                    g.act = 'scan'; g.wind = 0.8; g.skillX = p.x; g.skillY = p.y;
                    this.sfx('scan', g.x, g.y);
                    this.say('The Director sees you on camera!', 2);
                }
                if (c.meter >= 1 && this.alarm < 15) this.raiseAlarm(p.x, p.y, 'Camera caught you!');
            } else {
                c.meter = Math.max(0, c.meter - dt * 0.6);
                c.t += dt * c.speed;
                c.ang = turnTo(c.ang, c.base + Math.sin(c.t) * c.sweep, dt * 1.4);
            }
        }
    }

    private updateSpots(dt: number) {
        const p = this.p;
        for (const s of this.lv.spots) {
            let left = s.speed * dt;
            for (let k = 0; k < 4 && left > 0 && s.pts.length >= 4; k++) {
                const i = (s.i * 2) % s.pts.length, d = dist(s.x, s.y, s.pts[i], s.pts[i + 1]);
                if (d <= left) { s.x = s.pts[i]; s.y = s.pts[i + 1]; left -= d; s.i = (s.i + 1) % (s.pts.length / 2); } else { s.x += ((s.pts[i] - s.x) / d) * left; s.y += ((s.pts[i + 1] - s.y) / d) * left; left = 0; }
            }
            s.off = Math.max(0, s.off - dt);
            if (s.off > 0 || this.offline > 0) { s.meter = 0; continue; }
            const d = dist(s.x, s.y, p.x, p.y), inside = d < s.r && !p.hidden && p.ghost <= 0 && this.cloak <= 0 && !this.smokes.some((q) => dist(q.x, q.y, p.x, p.y) < q.r * 0.85);
            if (inside) {
                p.lit = 1;
                if (s.meter === 0) this.sfx('spot');
                s.meter = Math.min(1, s.meter + dt * (this.time < 3 ? 0.2 : 1.05) * (this.has('cloak') ? 0.65 : 1) * lerp(1, 0.7, d / s.r));
                p.seenBy = Math.max(p.seenBy, s.meter);
                if (s.meter >= 1 && this.alarm < 15) this.raiseAlarm(p.x, p.y, 'The searchlight found you!');
            } else {
                if (s.meter > 0.7 && this.alarm <= 0) this.flair('Close call', 25);
                s.meter = Math.max(0, s.meter - dt * 0.7);
            }
        }
    }

    private updateMisc(dt: number) {
        const p = this.p, lv = this.lv;
        for (const s of this.shots) {
            s.t -= dt;
            const ox = s.x, oy = s.y, gx = s.dx * dt, gy = s.dy * dt, l2 = gx * gx + gy * gy || 1e-6;
            s.x += gx;
            s.y += gy;
            // Fast shots cover almost a tile per frame, so test the whole stretch.
            const k = clamp(((p.x - ox) * gx + (p.y - oy) * gy) / l2, 0, 1), d = dist(ox + gx * k, oy + gy * k, p.x, p.y);
            if (d < 0.42 && !p.hidden && lv.los(ox, oy, p.x, p.y)) {
                if (p.inv <= 0 && p.dash <= 0) { s.t = 0; this.hurt(ox, oy); if (this.outcome) return; continue; }
                if (p.dash > 0) s.near = true;
            } else if (d < 0.95 && !p.hidden && p.inv <= 0) s.near = true;
            if (s.near && (p.x - s.x) * s.dx + (p.y - s.y) * s.dy < 0) { s.near = false; this.flair('Dodged!', 40); }
            if (lv.ray(ox, oy, s.dx / Math.sqrt(l2) * dt, s.dy / Math.sqrt(l2) * dt, Math.sqrt(l2)) < Math.sqrt(l2) - 1e-6) { s.t = 0; this.burst(s.x, s.y, '#8ce0ff'); }
        }
        this.shots = this.shots.filter((s) => s.t > 0);
        for (const s of this.smokes) s.t -= dt;
        this.smokes = this.smokes.filter((s) => s.t > 0);
        for (const d of this.decoys) d.t -= dt;
        this.decoys = this.decoys.filter((d) => d.t > 0);
        for (const q of this.pings) q.t += dt;
        this.pings = this.pings.filter((q) => q.t < 0.9);
        for (const b of this.baits) b.t -= dt;
        this.baits = this.baits.filter((b) => b.t > 0);
        for (const q of lv.plates) q.t = Math.max(0, q.t - dt);
        for (const t of this.thrown) {
            t.t += dt;
            const k = clamp(t.t / t.dur, 0, 1);
            t.x = lerp(t.sx, t.ex, k);
            t.y = lerp(t.sy, t.ey, k);
            if (k >= 1) { if (t.type === 'coin') { this.sfx('clink', t.x, t.y); this.noise(t.x, t.y, 6.5); } else this.baits.push({ x: t.x, y: t.y, t: 11 }); }
        }
        this.thrown = this.thrown.filter((t) => t.t < t.dur);
        for (const f of this.flashes) {
            f.t += dt;
            const k = clamp(f.t / f.dur, 0, 1);
            f.x = lerp(f.sx, f.ex, k);
            f.y = lerp(f.sy, f.ey, k);
            if (k >= 1) this.bang(f.x, f.y);
        }
        this.flashes = this.flashes.filter((f) => f.t < f.dur);
        // Kane always works out roughly where you are.
        this.kaneT -= dt;
        if (this.kaneT <= 0) {
            const angry = this.final && this.bagged;
            this.kaneT = angry ? 8 : 16;
            for (const g of this.guards) if (g.id === 'kane' && g.state === 'patrol') { this.say('"I know you are here, thief."', 2.5); this.investigate(g, p.x + (this.rnd() - 0.5) * 6, p.y + (this.rnd() - 0.5) * 6, angry); }
        }
    }

    /** Looking away or having something in between saves the eyes. Colleagues who stand close are dazed too. */
    private bang(x: number, y: number) {
        const p = this.p, d = dist(x, y, p.x, p.y);
        this.sfx('flash', x, y);
        this.burst(x, y, '#ffffff');
        if (d < FLASH_R && !p.hidden && this.lv.los(x, y, p.x, p.y)) {
            const away = d > 0.7 && Math.abs(angDiff(p.ang, Math.atan2(y - p.y, x - p.x))) > 1.7;
            this.blind = Math.max(this.blind, lerp(2.4, 1.2, d / FLASH_R) * (away ? 0.35 : 1));
        }
        let own = 0;
        for (const g of this.guards) if (g.state !== 'ko' && !g.def.mech && !g.def.still && dist(g.x, g.y, x, y) < 2 && this.lv.los(g.x, g.y, x, y)) { this.stun(g, 2.5); own++; }
        if (own) this.flair('Friendly fire', 50, x, y);
    }

    // ------------------------------------------------------------ results
    private par(): number { return this.c.level ? this.c.level.par : 75 + this.c.stage * 14; }

    /** Is this star goal currently met? */
    goalMet(g: StarGoal): boolean {
        switch (g) {
        case 'ghost': return this.spotted === 0;
        case 'quiet': return this.alarms === 0;
        case 'fast': return this.time < this.par();
        case 'loot': return this.lv.loot.every((l) => l.taken);
        case 'clean': return this.kos === 0;
        case 'nogadget': return this.gadgetsUsed === 0;
        case 'nohit': return this.hits === 0;
        }
    }

    result() {
        const ghost = this.spotted === 0 && this.alarms === 0;
        const clean = this.kos === 0;
        const par = this.par();
        const fast = this.time < par;
        const full = this.lv.loot.every((l) => l.taken);
        const base = this.c.pay, def = this.c.level;
        const bonus = [
            { name: 'Ghost: never spotted', on: ghost, v: Math.round(base * 0.35) },
            { name: 'Clean hands: no takedowns', on: clean, v: Math.round(base * 0.12) },
            { name: tr('Speedy: under {0}s', par), on: fast, v: Math.round(base * 0.18) },
            { name: 'Everything must go: all loot', on: full, v: Math.round(base * 0.2) },
        ];
        // Bit 0: finished, bits 1 and 2: the goals of the level. 0 in a night run.
        const stars = def && this.outcome === 'won' ? 1 | (this.goalMet(def.goals[0]) ? 2 : 0) | (this.goalMet(def.goals[1]) ? 4 : 0) : 0;
        return { ghost, base, loot: this.loot, bonus, style: this.style, stars, total: base + this.loot + this.style + bonus.reduce((a, b) => a + (b.on ? b.v : 0), 0) };
    }
}

export const isFinale = (c: Contract) => c.stage === STAGES - 1;
export const modName = (c: Contract) => MODS[c.mod].name;
