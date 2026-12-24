import { Node } from 'cc';
import { Painter, child, textWidth } from './draw';
import { GADGETS } from './data';
import { Item, Laser, T } from './level';
import { CLOAK_TIME, FLASH_R, GameEvent, Guard, SCAN_R, World } from './world';
import { angDiff, clamp, dist, lerp } from './util';
import { Fog, LightMap } from './art/light';
import { Act, Pose, drawEnemyArt, drawFriendArt, drawStatueArt, drawThiefArt, stars } from './art/people';
import { Scenery } from './art/scenery';
import { Ground } from './art/ground';
import { drawDoor, drawDrill, drawItem, drawKey, drawLoot, drawPickup, drawPlate, drawStand, openTile } from './art/things';
import { VanSpot, drawVan, drawZone, vanLight, vanSmoke, vanSpot } from './art/van';
export { drawEnemyArt, drawFriendArt, drawStatueArt, drawThiefArt } from './art/people';
export type { Outfit, Pose, Act } from './art/people';

export const TILE = 64;
const S = TILE, PI = Math.PI, INK = '#0a0b12', GOLD = '#ffd45e', RED = '#ff4a5a', BLUE = '#4a7aff', BODY = 1.42;
const HOLD = 0.75, GLIDE = 0.95; // seconds the opening look round rests on a place and travels to the next
const LEAD_R = 6; // Reach of a captain, as used by the rules

const enum P { DOT, SPARK, DUST, BILL, SHARD, RING }
interface Fx { on: boolean; k: P; x: number; y: number; vx: number; vy: number; t: number; life: number; color: string; r: number; a: number; spin: number }
interface Float { s: string; x: number; y: number; t: number; color: string; style: number; w: number }
interface Fly { x: number; y: number; t: number; kind: number }
interface Spill { a: number; b: number } // rooms on the low and high side of a door
const RIM = [22, 17, 41, 0, 22, -17], TIP = [21, 11, 35, 0, 21, -11]; // arrow head of the marker on the rim
const LAMP: Record<string, string> = { casino: '#ff9ac8', lab: '#a8fff6', evidence: '#c8dcff', museum: '#fff0cc', bank: '#ffe8b8' };

export class WorldView {
    readonly root: Node;
    /** Look of the thief, see Outfit. */
    outfit = 'classic';
    /** Turns shaking, flashing and pulsing off. */
    reduced = false;
    /** Where collected loot flies to, in screen units from the middle. NaN: the usual counter at the top left. */
    counterX = NaN;
    counterY = NaN;
    /** Suggested speed of the game right now, below 1 for a moment after big hits. Multiply the step time by it. */
    slow = 1;
    camX: number;
    camY: number;
    time = 0;
    /** Opening look round: seconds left. The heist waits meanwhile. */
    tour = 0;
    private stops: number[] = []; private open = 0; private hurry = 0;
    private cam: Node;
    private ground: Ground;
    private light: LightMap;
    private glow: Painter;
    private front: Painter;
    // Things that hardly ever move, drawn again only now and then: see furnish().
    private still: Painter;
    private stillGlow: Painter;
    private wait = 0; private spent = 0; private pad = 0; private seenX = NaN; private seenY = NaN; private seenZ = 1; private gone = -1;
    /** Fewer sparkles, for slow phones. */
    lite = false;
    private fog: Fog;
    private top: Painter;
    private scene: Scenery;
    private van: VanSpot;
    private spill: Spill[];
    private swing: Int8Array;
    private opened: Float32Array;
    private taken: Uint8Array;
    private glass: number[] = [];
    private stands: Item[] = [];
    private standAt: number[] = [];
    private rays = new Float32Array(3 * 80);
    private fx: Fx[] = [];
    private next = 0;
    private floats: Float[] = [];
    private flies: Fly[] = [];
    private pose: Pose = {};
    private act: Act = {};
    private shake = 0; private punch = 0; private zoom = 0.86; private halt = 0; private bagT = 0; private left = 0; private dustT = 0; private flare = 0; private wasHp: number; private count = 0;
    private x0 = 0; private x1 = 0; private y0 = 0; private y1 = 0; // visible part of the map in tiles

    constructor(parent: Node, public w: World) {
        const lv = w.lv;
        this.root = child(parent, 'world');
        this.cam = child(this.root, 'camera');
        this.ground = new Ground(parent, this.cam, lv);
        this.light = this.ground.light;
        this.scene = this.ground.scene;
        this.stillGlow = new Painter(this.cam, 'lamps', true);
        this.glow = new Painter(this.cam, 'glow', true);
        this.still = new Painter(this.cam, 'still');
        this.front = new Painter(this.cam, 'front');
        this.fog = new Fog(this.cam, w);
        this.top = new Painter(this.cam, 'top');
        this.camX = w.p.x;
        this.camY = w.p.y;
        this.wasHp = w.p.hp;
        this.van = vanSpot(lv);
        this.swing = new Int8Array(lv.doors.length).fill(1);
        this.opened = new Float32Array(lv.items.length);
        this.taken = new Uint8Array(lv.loot.length);
        lv.items.forEach((i, k) => { this.opened[k] = i.done ? 1 : 0; if (i.type === 'statue') { this.stands.push(i); this.standAt.push(i.x, i.y); } });
        for (let i = 0; i < lv.glass.length; i++) if (lv.glass[i]) this.glass.push(i);
        this.spill = lv.doors.map((d) => ({ a: lv.roomAt[lv.idx(d.vertical ? d.x - 1 : d.x, d.vertical ? d.y : d.y - 1)], b: lv.roomAt[lv.idx(d.vertical ? d.x + 1 : d.x, d.vertical ? d.y : d.y + 1)] }));
        for (let i = 0; i < 220; i++) this.fx.push({ on: false, k: P.DOT, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, color: '#ffffff', r: 1, a: 1, spin: 0 });
    }

    /** Shows the boss, the prize and then the thief, so that the way in can be planned. */
    look() {
        const w = this.w, s = this.stops, boss = w.guards.filter((g) => g.def.boss)[0], prize = w.lv.items.filter((i) => i.type === 'safe' || i.type === 'statue' || i.type === 'cell' || i.type === 'artifact')[0], key = w.guards.filter((g) => g.mark)[0];
        s.length = 0;
        // The boss gets a longer look, unless the camera stays there for the prize anyway.
        if (boss) { s.push(boss.x, boss.y); if (!prize || dist(boss.x, boss.y, prize.x, prize.y) > 5) s.push(boss.x, boss.y); }
        if (key) s.push(key.x, key.y);
        if (prize) s.push(prize.x, prize.y);
        s.push(w.p.x, w.p.y);
        this.tour = (s.length / 2 - 1) * (HOLD + GLIDE);
        this.open = 1; this.zoom = 1; this.camX = s[0]; this.camY = s[1];
    }
    /** A touch ends the look round at once and the camera hurries home. */
    skip() { if (this.tour > 0) { this.tour = 0; this.hurry = 1; } }

    destroy() { this.ground.destroy(); this.fog.destroy(); this.root.destroy(); }

    private on(x: number, y: number, m = 1.5) { m += this.pad; return x > this.x0 - m && x < this.x1 + m && y > this.y0 - m && y < this.y1 + m; }

    // ------------------------------------------------------------ effects
    private emit(k: P, x: number, y: number, vx: number, vy: number, life: number, color: string, r: number, a = 0.95) {
        const q = this.fx[this.next];
        this.next = (this.next + 1) % this.fx.length;
        q.on = true; q.k = k; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.t = 0; q.life = life; q.color = color; q.r = r; q.a = a; q.spin = Math.random() * 6;
    }
    private spray(k: P, n: number, x: number, y: number, v: number, life: number, color: string, r: number) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = v * (0.35 + Math.random() * 0.8); this.emit(k, x, y, Math.cos(a) * u, Math.sin(a) * u, life * (0.7 + Math.random() * 0.6), color, r * (0.7 + Math.random() * 0.6)); } }

    private event(e: GameEvent, sfx: (name: string, vol: number) => void) {
        const p = this.w.p, x = e.x * S, y = e.y * S;
        if (e.t === 'sfx') { sfx(e.name, clamp(1.15 - dist(e.x, e.y, p.x, p.y) / 13, 0, 1)); if (e.name === 'dash') this.spray(P.DUST, 6, p.x * S, p.y * S - 8, 40, 0.5, '#c8d0e0', 9); if (e.name === 'ko') { this.halt = 0.09; this.punch = Math.max(this.punch, 0.35); } if (e.name === 'flash') { this.flare = 1; this.emit(P.RING, x, y, 0, 0, 0.45, '#ffffff', FLASH_R * S); } } else if (e.t === 'text' || e.t === 'style') { if (this.floats.length > 7) this.floats.shift(); this.floats.push({ s: e.name, x, y, t: 0, color: e.color || (e.t === 'style' ? GOLD : '#ffffff'), style: e.t === 'style' ? 1 : 0, w: e.t === 'style' ? textWidth(e.name, 27) : 0 }); if (e.t === 'style') this.spray(P.SPARK, 8, x, y + 40, 210, 0.45, GOLD, 9); } else if (e.t === 'shake') { this.shake = 1; this.halt = 0.1; } else { this.spray(P.DOT, 9, x, y, 170, 0.45, e.color || '#ffffff', 5); this.spray(P.SPARK, 6, x, y, 260, 0.32, e.color || '#ffffff', 10); this.emit(P.RING, x, y, 0, 0, 0.34, e.color || '#ffffff', 44, 0.7); }
    }

    private drawFx(dt: number) {
        const t = this.top;
        for (const q of this.fx) {
            if (!q.on) continue;
            q.t += dt;
            const k = q.t / q.life;
            if (k >= 1) { q.on = false; continue; }
            q.x += q.vx * dt; q.y += q.vy * dt;
            const drag = q.k === P.BILL ? 0.965 : 0.94;
            q.vx *= drag; q.vy *= drag;
            if (q.k === P.BILL) { q.vy -= 46 * dt; q.vx += Math.sin(q.t * 5 + q.spin) * 60 * dt; const f = Math.cos(q.t * 7 + q.spin), a = q.a * Math.min(1, (1 - k) * 3); t.at(q.x, q.y, q.spin + q.t * 1.6, 1, a); t.squash(1, 0.25 + 0.75 * Math.abs(f)); t.rect(-10, -6, 20, 12, f > 0 ? '#7fd890' : '#4fa868'); t.rect(-8, -4, 16, 8, f > 0 ? '#a8f0b0' : '#6cc480'); t.circle(0, 0, 2.6, '#2f7a44'); t.reset(); } else if (q.k === P.DUST) t.soft(q.x, q.y, q.r * (0.6 + k), q.r * (0.6 + k), q.color, 0.34 * q.a * (1 - k), 0.1); else if (q.k === P.SPARK) { const l = q.r * (1 - k) / (Math.sqrt(q.vx * q.vx + q.vy * q.vy) || 1); t.line(q.x, q.y, q.x - q.vx * l, q.y - q.vy * l, 3 * (1 - k) + 0.6, q.color, q.a); } else if (q.k === P.RING) t.ring(q.x, q.y, q.r * (1 - (1 - k) * (1 - k)), 5 * (1 - k) + 0.5, q.color, q.a * (1 - k)); else t.circle(q.x, q.y, q.r * (1 - k), q.color, q.a);
        }
    }

    // ------------------------------------------------------------ frame
    draw(dt: number, vw: number, vh: number, sfx: (name: string, vol: number) => void) {
        const w = this.w, lv = w.lv, p = w.p, f = this.front, g = this.glow, t = this.top, calm = this.reduced;
        this.time += dt;
        const T0 = this.time;
        for (const e of w.events) this.event(e, sfx);
        w.events.length = 0;
        this.halt = Math.max(0, this.halt - dt);
        this.slow = calm || this.halt <= 0 ? 1 : 0.12;
        this.shake = Math.max(0, this.shake - dt * 2.6);
        this.punch = Math.max(0, this.punch - dt * 2.2);
        this.flare = Math.max(0, this.flare - dt * 3.4);
        this.bagT = w.bagged ? this.bagT + dt : 0;
        if (w.outcome === 'won') this.left += dt * 4;
        if (p.hp < this.wasHp) this.spray(P.SPARK, 14, p.x * S, p.y * S, 330, 0.4, RED, 14);
        this.wasHp = p.hp;

        if (this.open > 0) {
            this.open = this.tour > 0.5 ? 1 : Math.max(0, this.open - dt * 2.2);
            this.fog.lift(this.open);
            if (this.tour > 0) for (const q of w.guards) q.vis = Math.max(q.vis, this.open);
        }
        this.camera(dt, vw, vh);
        lv.lightDirty = false;
        const go2 = p.speed > 0 && this.tour <= 0 ? 1 : 0;
        this.ground.draw(dt, calm, vw, vh, this.x0 * S, this.y0 * S, this.x1 * S, this.y1 * S, Math.cos(p.ang) * go2, Math.sin(p.ang) * go2);
        this.fog.update(dt);
        f.begin(); g.begin(); t.begin();

        this.furnish(dt, calm);
        this.aim(calm);
        for (const l of lv.lasers) this.laser(l, calm);
        for (const c of lv.cams) if (this.on(c.x, c.y, 7)) this.camEye(c);
        for (const s of lv.spots) if (this.on(s.x, s.y, s.r + 8)) this.searchlight(s.x, s.y, s.r, s.meter, s.off > 0 || w.offline > 0);
        for (const q of w.guards) if (q.vis > 0.05 && q.state !== 'ko' && q.state !== 'stunned' && this.on(q.x, q.y, q.id === 'sniper' ? 13 : 8)) { this.cone(q); if (q.act || q.dashT > 0) this.omen(q, calm); if (q.def.leads) this.aura(q, calm); }
        for (const b of w.baits) { const x = b.x * S, y = b.y * S; f.soft(x + 2, y - 5, 22, 15, '#000000', 0.45); f.ellipse(x, y, 19, 14, INK); f.ellipse(x, y, 17, 12, '#a8443c'); f.ellipse(x + 2, y + 2, 11, 7, '#e88a78'); f.limb(x - 9, y - 3, x - 5, y + 4, 5, '#fff2e0'); }
        if (w.drill) drawDrill(f, g, t, lv, w.drill, T0, calm);
        if (w.drill && !w.drill.jam && w.drill.t < w.drill.need && Math.random() < dt * 34) { const a = Math.random() * 6.28; this.emit(P.SPARK, w.drill.x * S, w.drill.y * S, Math.cos(a) * 240, Math.sin(a) * 240, 0.3, '#ffd88a', 13); }
        for (const q of w.guards) if (q.vis > 0.05 && this.on(q.x, q.y)) this.guard(q);
        if (w.follower && !w.follower.hidden && this.on(w.follower.x, w.follower.y)) this.friend(calm);
        for (const d of w.decoys) this.decoy(d.x * S, d.y * S, d.t, calm);
        if (!p.hidden && w.outcome !== 'won') this.thief(dt, calm);
        this.missiles();
        this.overlay(dt, vw, vh, calm);
        f.end(); g.end(); t.end();
    }

    /** True while something in the still layers is moving, or the view has left what they cover. */
    private bustle(): boolean {
        const w = this.w, lv = w.lv;
        if (this.left > 0 || (this.bagT > 0 && this.bagT < 1.5) || Math.abs(this.camX - this.seenX) > 0.9 || Math.abs(this.camY - this.seenY) > 0.9 || Math.abs(this.zoom - this.seenZ) > 0.03) return true;
        // Every other frame is enough for a swinging door.
        if (this.spent > 0.03) {
            for (const d of lv.doors) if (d.open > 0 && d.open < 1 && this.on(d.x, d.y)) return true;
            for (let i = 0; i < lv.items.length; i++) if (this.opened[i] !== (lv.items[i].done ? 1 : 0)) return true;
        }
        let n = 0;
        for (const l of lv.loot) if (l.taken) n++;
        for (const k of lv.pickups) if (k.taken) n++;
        if (n === this.gone) return false;
        this.gone = n;
        return true;
    }

    /** Lamps, furniture, doors, loot and the van. About 15 times a second is enough for their slow shimmer. */
    private furnish(dt: number, calm: boolean) {
        const w = this.w, lv = w.lv, f = this.still, g = this.stillGlow, T0 = this.time;
        this.wait -= dt;
        this.spent += dt;
        if (!this.bustle() && this.wait > 0.004 && dt > 0) return;
        this.wait = w.alarm > 0 ? 1 / 30 : this.lite ? 1 / 10 : 1 / 15;
        this.seenX = this.camX; this.seenY = this.camY; this.seenZ = this.zoom;
        this.pad = 1.2;
        f.begin(); g.begin();
        this.ambience(calm);
        const go = this.bagT > 0 ? 1 : 0, vx = this.van.x, vy = this.van.y, away = this.left * this.left * 420;
        drawZone(f, this.van, T0, go, calm);
        this.van.x += Math.cos(this.van.ang) * away; this.van.y += Math.sin(this.van.ang) * away;
        vanLight(g, this.van, T0, go, calm); drawVan(f, this.van, T0, go, calm); if (!calm) vanSmoke(f, this.van, T0, go);
        this.van.x = vx; this.van.y = vy;
        for (const q of lv.plates) if (this.on(q.x, q.y)) drawPlate(f, g, q, T0);
        for (let i = 0; i < this.stands.length; i++) if (this.on(this.standAt[i * 2], this.standAt[i * 2 + 1])) drawStand(f, this.standAt[i * 2] * S, this.standAt[i * 2 + 1] * S);
        this.items(this.spent, calm);
        this.loot(calm);
        this.doors();
        f.end(); g.end();
        this.pad = 0;
        this.spent = 0;
    }

    /** Corners around the thing the action button would use. */
    private aim(calm: boolean) {
        const w = this.w, it = w.target, f = this.front, pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 5);
        if (!it || w.p.hidden || w.carrying || !this.on(it.x, it.y)) return;
        const x = it.x * S, y = it.y * S, r = 37 + pulse * 3;
        this.glow.glow(x, y, 74, '#ffffff', 0.2 + pulse * 0.1);
        for (let q = 0; q < 4; q++) { const u = q % 2 ? 1 : -1, v = q > 1 ? 1 : -1; f.limb(x + u * r, y + v * r, x + u * (r - 13), y + v * r, 4.5, '#ffffff', 0.95); f.limb(x + u * r, y + v * r, x + u * r, y + v * (r - 13), 4.5, '#ffffff', 0.95); }
    }

    private camera(dt: number, vw: number, vh: number) {
        const w = this.w, lv = w.lv, p = w.p, calm = this.reduced;
        // Leads slightly in the walking direction and stays inside the building.
        const lead = p.speed > 0 ? 1.1 : 0.4;
        if (this.tour > 0) {
            this.tour = Math.max(0, this.tour - dt);
            const s = this.stops, leg = HOLD + GLIDE, n = s.length / 2 - 1, u = n - this.tour / leg, i = Math.min(n - 1, Math.floor(u)), k = clamp(((u - i) * leg - HOLD) / GLIDE, 0, 1), e = k * k * (3 - 2 * k);
            this.camX = lerp(s[i * 2], s[i * 2 + 2], e); this.camY = lerp(s[i * 2 + 1], s[i * 2 + 3], e);
        } else {
            const q = Math.min(1, dt * (4 + this.hurry * 8));
            this.hurry = Math.max(0, this.hurry - dt * 1.5);
            this.camX = lerp(this.camX, p.x + Math.cos(p.ang) * lead, q);
            this.camY = lerp(this.camY, p.y + Math.sin(p.ang) * lead, q);
        }
        const hw = vw / S / 2, hh = vh / S / 2, M = 1.6, tall = vh > vw;
        // Portrait keeps the thief clear of the status bar above and the thumbs below.
        const up = tall ? 5 : 1.6, down = tall ? 7.5 : 2.2;
        const cx = lv.w + M * 2 < hw * 2 ? lv.w / 2 : clamp(this.camX, hw - M, lv.w - hw + M), cy = lv.h + up + down < hh * 2 ? (lv.h + up - down) / 2 : clamp(this.camY - (tall ? 1.2 : 0), hh - down, lv.h - hh + up);
        const sh = calm ? 0 : this.shake * this.shake * 13;
        this.root.setPosition(-cx * S + Math.sin(this.time * 70) * sh, -cy * S + Math.cos(this.time * 59) * sh, 0);
        // The camera scales around the thief, so his place on screen stays root + position.
        const chased = w.guards.some((q) => q.state === 'chase'), want = calm ? 1 : 1 + (chased ? 0.03 : 0.08 * p.seenBy) + (p.hidden ? 0.05 : 0);
        this.zoom = lerp(this.zoom, want, Math.min(1, dt * 3.2));
        const z = this.zoom + (calm ? 0 : Math.sin(this.punch * PI) * 0.06 * this.punch), px = p.x * S, py = p.y * S;
        this.cam.setScale(z, z, 1);
        this.cam.setPosition(px * (1 - z), py * (1 - z), 0);
        this.x0 = p.x + (cx - hw - p.x) / z; this.x1 = p.x + (cx + hw - p.x) / z; this.y0 = p.y + (cy - hh - p.y) / z; this.y1 = p.y + (cy + hh - p.y) / z;
    }

    // ------------------------------------------------------------ light and air
    private ambience(calm: boolean) {
        const w = this.w, lv = w.lv, g = this.stillGlow, t = this.time, alarm = w.alarm > 0 ? Math.min(1, w.alarm) : 0, warm = LAMP[lv.theme.id] || '#ffd89a';
        for (const r of lv.rooms) {
            if (!this.on(r.lampX, r.lampY, Math.max(r.w, r.h))) continue;
            const c0 = r.kind === 'court' ? '#a8ccff' : warm, l = this.light.level(r.id), R = Math.min(r.w, r.h) * S, x = r.lampX * S, y = r.lampY * S;
            if (l > 0) {
                const k = l * (calm || r.id % 5 !== 2 ? 1 : 0.86 + 0.14 * Math.sin(t * 23 + Math.sin(t * 7) * 4));
                g.glow(x, y, R * 0.8, c0, 0.2 * k); g.glow(x, y, R * 0.28, '#ffffff', 0.13 * k);
                // Dust in the light
                if (!calm && !this.lite) for (let i = 0; i < 5; i++) { const q = t * 0.13 + i * 1.7 + r.id; g.glow(x + Math.sin(q * 1.3 + i) * R * 0.38, y + Math.cos(q + i * 2) * R * 0.34, 5, c0, 0.3 * k * (0.5 + 0.5 * Math.sin(q * 5))); }
            }
            if (alarm) {
                // Red and blue light swells in every room. No beams here: those belong to eyes and cameras.
                if (calm) g.glow(x, y, R * 0.85, RED, 0.14 * alarm);
                else { const a = Math.sin(t * 5 + r.id), q = a * a, c = a > 0 ? '#ff2f45' : BLUE; g.glow(x, y, R * 0.95, c, 0.34 * q * alarm); g.glow(x, y, 54, c, 0.4 * q * alarm); }
            }
        }
        for (const q of this.scene.shines) { if (!this.on(q.x / S, q.y / S, q.r / S)) continue; const k = calm || !q.kind ? 1 : q.kind === 1 ? 0.8 + 0.2 * Math.sin(t * 13 + q.x) * Math.sin(t * 5.3 + q.y) : 0.74 + 0.26 * Math.sin(t * 2.4 + q.x * 0.07); g.glow(q.x, q.y, q.r, q.c, q.a * k); }
        for (const q of this.scene.shafts) {
            if (!this.on(q.x / S, q.y / S, 3)) continue;
            const L = 150, h = q.w / 2;
            for (const s of [-1, 1]) { const a = s * h * 0.55, b = h * 0.42; if (q.side) g.quad(q.x, q.y + a - b, q.x, q.y + a + b, q.x + q.dx * L, q.y + q.dy * L + (a + b) * 1.25, q.x + q.dx * L, q.y + q.dy * L + (a - b) * 1.25, '#7fb4ff', 0.3, 0); else g.quad(q.x + a - b, q.y, q.x + a + b, q.y, q.x + q.dx * L + (a + b) * 1.25, q.y + q.dy * L, q.x + q.dx * L + (a - b) * 1.25, q.y + q.dy * L, '#7fb4ff', 0.3, 0); }
        }
        if (!calm && !this.lite) for (const i of this.glass) { const x = i % lv.w, y = (i / lv.w) | 0; if (!this.on(x, y)) continue; const q = (t * 0.7 + i * 0.37) % 1; if (q < 0.3) { const u = Math.sin(q / 0.3 * PI) * 9, X = x * S + 10 + ((i * 37) % 44), Y = y * S + 10 + ((i * 53) % 44); g.limb(X - u, Y, X + u, Y, 1.8, '#dff6ff', 0.9); g.limb(X, Y - u, X, Y + u, 1.8, '#dff6ff', 0.9); } }
    }

    private doors() {
        const lv = this.w.lv, p = this.w.p, th = lv.theme, warm = LAMP[th.id] || '#ffd89a';
        for (let i = 0; i < lv.doors.length; i++) {
            const d = lv.doors[i], cx = d.x + 0.5, cy = d.y + 0.5;
            if (!this.on(cx, cy, 3)) continue;
            if (d.open < 0.04) {
                // Swings away from whoever comes through.
                let x = p.x, y = p.y, b = dist(x, y, cx, cy);
                for (const q of this.w.guards) { const e = dist(q.x, q.y, cx, cy); if (e < b) { b = e; x = q.x; y = q.y; } }
                this.swing[i] = d.vertical ? (x < cx ? -1 : 1) : y < cy ? 1 : -1;
            }
            const s = this.spill[i], la = s.a >= 0 ? this.light.level(s.a) : 0, lb = s.b >= 0 ? this.light.level(s.b) : 0, k = (la - lb) * d.open;
            if (Math.abs(k) > 0.05) {
                // Lamp light falls through the doorway into the darker room.
                const q = k > 0 ? 1 : -1, a = Math.abs(k) * 0.34, X = cx * S, Y = cy * S, L = 150 * q, e = 32 * q;
                if (d.vertical) g4(this.stillGlow, X + e, Y - 26, X + e, Y + 26, X + e + L, Y + 74, X + e + L, Y - 74, warm, a); else g4(this.stillGlow, X - 26, Y + e, X + 26, Y + e, X + 74, Y + e + L, X - 74, Y + e + L, warm, a);
            }
            drawDoor(this.still, this.stillGlow, d, this.swing[i], th.trim, th.accent, this.time);
        }
    }

    private items(dt: number, calm: boolean) {
        const w = this.w, f = this.still, its = w.lv.items;
        for (let i = 0; i < its.length; i++) {
            const it = its[i], was = this.opened[i];
            this.opened[i] = clamp(was + (it.done ? dt * 2.4 : -dt * 4), 0, 1);
            if (it.done && was === 0 && (it.type === 'safe' || it.type === 'artifact' || it.type === 'statue') && this.time > 0.1) {
                const n = it.type === 'safe' ? 34 : 10;
                for (let k = 0; k < n; k++) { const a = it.face + (Math.random() - 0.5) * 2.4, v = 120 + Math.random() * 300; this.emit(P.BILL, it.x * S, it.y * S, Math.cos(a) * v, Math.sin(a) * v, 1.1 + Math.random() * 0.9, '#7fd890', 1); }
                this.punch = 1; this.halt = 0.07; this.emit(P.RING, it.x * S, it.y * S, 0, 0, 0.6, GOLD, 130);
            }
            if (!this.on(it.x, it.y)) continue;
            const e = this.opened[i];
            drawItem(f, this.stillGlow, w, it, this.time, e * e * (3 - 2 * e), calm);
        }
    }

    private loot(calm: boolean) {
        const lv = this.w.lv;
        for (let i = 0; i < lv.loot.length; i++) {
            const l = lv.loot[i];
            if (l.taken && !this.taken[i]) { this.taken[i] = 1; if (this.time > 0.1) { this.flies.push({ x: l.x * S, y: l.y * S, t: 0, kind: l.kind }); this.spray(P.SPARK, 5, l.x * S, l.y * S, 170, 0.3, GOLD, 8); } }
            if (!l.taken && this.on(l.x, l.y)) drawLoot(this.still, this.stillGlow, l.x * S, l.y * S, l.kind, this.time, calm);
        }
        for (const k of lv.pickups) if (!k.taken && this.on(k.x, k.y)) drawPickup(this.still, this.stillGlow, k.type, k.x * S, k.y * S, this.time, calm, heart);
    }

    private laser(l: Laser, calm: boolean) {
        const w = this.w, f = this.front, g = this.glow, t = this.time;
        if (!this.on((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, 7)) return;
        const x0 = l.x0 * S, y0 = l.y0 * S, x1 = l.x1 * S, y1 = l.y1 * S, soon = !l.active && w.offline <= 0 && l.period - l.t < 0.6, h = l.y0 === l.y1;
        if (l.active) {
            const a = calm ? 0.5 : 0.46 + 0.1 * Math.sin(t * 34 + x0);
            for (const s of [-1, 1]) if (h) g.quad(x0, y0, x1, y1, x1, y1 + s * 26, x0, y0 + s * 26, '#ff2445', a, 0); else g.quad(x0, y0, x1, y1, x1 + s * 26, y1, x0 + s * 26, y0, '#ff2445', a, 0);
            f.line(x0, y0, x1, y1, 7, '#ff2f4f', 0.75); f.line(x0, y0, x1, y1, 2.6, '#ffe0e4');
            if (!calm && Math.random() < 0.05) { const e = Math.random() < 0.5; this.spray(P.SPARK, 1, e ? x0 : x1, e ? y0 : y1, 120, 0.25, '#ff8a9a', 7); }
        } else if (soon) { const n = 12, k = calm ? 0 : t * 3 % 1; for (let i = 0; i < n; i++) { const a = (i + k) / n, b = Math.min(1, a + 0.4 / n); f.line(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, 3, '#ff4f68', 0.75); } }
        for (let i = 0; i < 2; i++) { const x = i ? x1 : x0, y = i ? y1 : y0; f.circle(x, y, 10, INK); f.circle(x, y, 8, '#5a6478'); f.circle(x, y, 4.4, l.active || soon ? '#ff4a62' : '#39404e'); if (l.active) g.glow(x, y, 32, '#ff2f4f', 0.8); }
    }

    // ------------------------------------------------------------ eyes of the law
    private fan(x: number, y: number, ang: number, half: number, range: number): number {
        const n = clamp(Math.ceil(half * 44) + 6, 8, 72), r = this.rays, lv = this.w.lv;
        for (let i = 0; i < n; i++) { const a = ang - half + (2 * half * i) / (n - 1), dx = Math.cos(a), dy = Math.sin(a); r[i * 3] = dx; r[i * 3 + 1] = dy; r[i * 3 + 2] = lv.ray(x, y, dx, dy, range); }
        return n;
    }
    /** Light on the floor plus a thin wash of colour, so cones read on dark and on bright floors. */
    private shed(x: number, y: number, n: number, range: number, c: string, a: number, full: boolean) { this.glow.beam(x, y, this.rays, n, range, S, c, 0.42 * a, 0.16 * a, 0.22 * a, full); this.front.beam(x, y, this.rays, n, range, S, c, 0.2 * a, 0.09 * a, 0.24 * a, full); }

    private cone(q: Guard) {
        const w = this.w, p = w.p, def = q.def, lit = p.lit > 0.34 || w.c.mod === 'blackout' && def.darkMul >= 1;
        let range = def.range * (lit ? 1 : def.darkMul);
        if (q.state === 'chase' || q.state === 'search') range *= 1.2;
        if (q.id === 'dog' && w.has('whisperer')) range *= 0.45;
        const c = q.state === 'chase' ? '#ff3048' : q.state === 'patrol' && q.meter < 0.3 ? (q.id === 'dog' ? '#ffa468' : q.id === 'drone' ? '#6cd8ff' : q.id === 'robot' || q.id === 'overseer' ? '#5cf0e0' : q.id === 'fbi' ? '#ff9a6a' : '#ffe28a') : '#ff8a2c';
        const half = Math.min(PI, def.half * (q.state === 'chase' ? 1.5 : 1)), full = half >= 3.1;
        if (q.id === 'sniper') { this.sniper(q, range, half); return; }
        this.shed(q.x, q.y, this.fan(q.x, q.y, q.ang, half, range), range, c, q.vis * (q.state === 'chase' ? 0.72 : 1), full);
        if (q.charge > 0) { const k = 1 - clamp(q.charge / 0.6, 0, 1), l = w.lv.ray(q.x, q.y, Math.cos(q.ang), Math.sin(q.ang), 7), x1 = (q.x + Math.cos(q.ang) * l) * S, y1 = (q.y + Math.sin(q.ang) * l) * S; this.front.line(q.x * S, q.y * S, x1, y1, 2 + k * 5, '#ff3f52', 0.5 + k * 0.4, 0.2); this.glow.glow((q.x + Math.cos(q.ang) * 0.6) * S, (q.y + Math.sin(q.ang) * 0.6) * S, 16 + k * 30, '#8cecff', 0.9); }
    }

    private sniper(q: Guard, range: number, half: number) {
        const f = this.front, g = this.glow, p = this.w.p, lock = q.charge > 0 ? 1 - clamp(q.charge / 0.8, 0, 1) : 0, hot = q.state === 'chase' || q.charge > 0 || q.meter > 0.3;
        this.shed(q.x, q.y, this.fan(q.x, q.y, q.ang, half, range), range, '#ff4a5a', q.vis * 0.9, false);
        const dx = Math.cos(q.ang), dy = Math.sin(q.ang), l = this.w.lv.ray(q.x, q.y, dx, dy, range), X = (q.x + dx * l) * S, Y = (q.y + dy * l) * S, x0 = (q.x + dx * 0.85) * S, y0 = (q.y + dy * 0.85) * S;
        g.line(x0, y0, X, Y, 12 + lock * 14, '#ff2030', 0.5 * q.vis, 0.3 * q.vis); f.line(x0, y0, X, Y, 2.4 + lock * 4, hot ? '#ffd0d0' : '#ff5a68', q.vis, 0.8 * q.vis);
        g.glow(X, Y, 24, '#ff3040', 0.9 * q.vis); f.circle(X, Y, 4.5, '#ffe0e0', q.vis);
        if (hot && !p.hidden) { const r = 58 - 24 * lock, a = this.reduced ? 0 : this.time * 1.6; for (let i = 0; i < 4; i++) this.top.arc(p.x * S, p.y * S, r, a + i * PI / 2 + 0.25, a + i * PI / 2 + 1.1, 4.5, RED, 0.5 + 0.5 * lock); }
    }

    private camEye(c: { x: number; y: number; ang: number; half: number; range: number; meter: number; off: number }) {
        const f = this.front, dead = c.off > 0 || this.w.offline > 0, x = c.x * S, y = c.y * S, see = c.meter > 0.05, col = dead ? '#3a4050' : see ? RED : '#4af0b0';
        if (!dead && this.fog.at(c.x, c.y) < 0.6) { this.shed(c.x, c.y, this.fan(c.x, c.y, c.ang, c.half, c.range), c.range, see ? '#ff3048' : '#4af0b0', 0.8 + c.meter * 0.4, false); this.glow.glow(x + Math.cos(c.ang) * 16, y + Math.sin(c.ang) * 16, 26, col, 0.9); }
        f.circle(x, y, 11, INK); f.circle(x, y, 8.6, '#4a5468');
        f.at(x, y, c.ang, 1.1); f.round(-11, -9, 28, 18, 5, INK); f.round(-9, -7, 23, 14, 4, '#e0e6ee'); f.rect(-9, -7, 23, 4, '#98a4b4'); f.circle(15, 0, 7, INK); f.circle(15, 0, 5, col); f.circle(16.4, 1.6, 1.6, '#ffffff', dead ? 0.2 : 1); f.reset();
        if (see && !dead) { this.top.round(x - 19, y + 18, 38, 10, 5, INK, 0.85); this.top.round(x - 17, y + 20, Math.max(6, 34 * c.meter), 6, 3, c.meter > 0.6 ? RED : '#ffb84a'); }
    }

    private searchlight(sx: number, sy: number, r: number, meter: number, dead: boolean) {
        const f = this.front, g = this.glow, x = sx * S, y = sy * S, R = r * S;
        if (dead) { f.ring(x, y, R, 2, '#7a88a0', 0.35); return; }
        const c = meter > 0.05 ? '#ff5a5a' : '#b8dcff', u = -300, v = 640, l = Math.sqrt(u * u + v * v), nx = -v / l, ny = u / l;
        g.quad(x + nx * R, y + ny * R, x - nx * R, y - ny * R, x + u - nx * 18, y + v - ny * 18, x + u + nx * 18, y + v + ny * 18, c, 0.13, 0.02);
        g.soft(x, y, R, R, c, 0.4 + meter * 0.15, 0.8); f.soft(x, y, R, R, c, 0.14, 0.85);
        f.ring(x, y, R - 1, 4, meter > 0.05 ? RED : '#f0f8ff', 0.85);
        if (meter > 0.03) this.top.arc(x, y, R + 9, PI / 2, PI / 2 - meter * PI * 2, 7, RED);
    }

    /** Warnings for the special moves of the bosses. */
    private omen(q: Guard, calm: boolean) {
        const f = this.front, g = this.glow, t = this.top, x = q.x * S, y = q.y * S, T0 = this.time, tx = q.skillX * S, ty = q.skillY * S;
        if (q.act === 'charge' || q.dashT > 0) {
            if (q.wind <= 0) { this.emit(P.DUST, x - Math.cos(q.ang) * 16, y - Math.sin(q.ang) * 16, 0, 0, 0.45, '#e8d8c0', 15); for (let i = 1; i < 4; i++) f.limb(x - Math.cos(q.ang) * (22 + i * 13) - Math.sin(q.ang) * (i - 2) * 13, y - Math.sin(q.ang) * (22 + i * 13) + Math.cos(q.ang) * (i - 2) * 13, x - Math.cos(q.ang) * (44 + i * 15) - Math.sin(q.ang) * (i - 2) * 13, y - Math.sin(q.ang) * (44 + i * 15) + Math.cos(q.ang) * (i - 2) * 13, 3.4, '#ffffff', 0.6); return; }
            const a = Math.atan2(ty - y, tx - x), k = 1 - clamp(q.wind / 0.75, 0, 1), L = this.w.lv.ray(q.x, q.y, Math.cos(a), Math.sin(a), 11) * S;
            f.at(x, y, a, 1); f.rect(0, -30, L, 60, '#ff2f45', 0.2); f.rect(0, -30, L * k, 60, '#ff2f45', 0.32); f.rect(0, -31, L, 3, '#ff6a78', 0.95); f.rect(0, 28, L, 3, '#ff6a78', 0.95);
            const run = calm ? 0 : T0 * 2.4 % 1; for (let i = 0; i < L / 62 - 0.6; i++) { const u = (i + run) * 62 + 26; if (u < L - 8) { f.limb(u - 11, 15, u, 0, 6, '#ffd0d4', 0.85); f.limb(u - 11, -15, u, 0, 6, '#ffd0d4', 0.85); } }
            f.reset(); f.ring(x, y, 38 - 12 * k, 5, RED, 0.9);
        } else if (q.act === 'throw') {
            const k = 1 - clamp(q.wind / 0.75, 0, 1); this.landing(tx, ty, k);
            for (let i = 1; i < 11; i++) { const u = i / 11; t.circle(x + (tx - x) * u, y + (ty - y) * u + Math.sin(u * PI) * 52, 3.6, u < k ? '#ffffff' : '#ffe08a', 0.9); }
        } else if (q.act === 'whistle') {
            for (let i = 0; i < 3; i++) { const k = calm ? (i + 1) / 3 : (T0 * 1.3 + i / 3) % 1; g.ring(x, y, 24 + k * 120, 7 * (1 - k) + 1, '#ffb878', 0.8 * (1 - k * 0.8)); f.arc(x, y, 34 + k * 26, q.ang - 0.6, q.ang + 0.6, 4, '#fff0d8', 1 - k); }
            t.limb(x + 14, y + 40, x + 14, y + 62, 4, '#ffe0b0'); t.limb(x + 14, y + 62, x + 26, y + 58, 4, '#ffe0b0'); t.ellipse(x + 10, y + 40, 6.5, 5, '#ffe0b0');
        } else if (q.id === 'overseer') {
            const k = 1 - clamp(q.wind / 1.1, 0, 1), R = SCAN_R * S, a = calm ? k * PI * 2 : T0 * 5;
            f.circle(x, y, R, '#ff2f45', 0.1); f.circle(x, y, R * k, '#ff2f45', 0.16); f.ring(x, y, R, 5, '#ff5a6a', 0.95); g.ring(x, y, R * k, 12, '#ff5060', 0.6);
            for (let i = 0; i < 6; i++) g.quad(x, y, x, y, x + Math.cos(a - i * 0.12) * R, y + Math.sin(a - i * 0.12) * R, x + Math.cos(a - i * 0.12 - 0.12) * R, y + Math.sin(a - i * 0.12 - 0.12) * R, '#ff5060', 0.5 - i * 0.07, 0.4 - i * 0.06);
        } else {
            // A look at one spot: a hiding place or a camera picture
            const k = 1 - clamp(q.wind / 0.8, 0, 1), r = 56 - 22 * k; g.line(x, y, tx, ty, 9, '#ff5a6a', 0.4, 0.4); f.line(x, y, tx, ty, 2.4, '#ffb0b8', 0.8);
            for (let i = 0; i < 4; i++) t.arc(tx, ty, r, i * PI / 2 + 0.3 + k, i * PI / 2 + 1.2 + k, 5, RED);
        }
    }
    private landing(x: number, y: number, k: number) { const R = FLASH_R * S; this.front.circle(x, y, R, '#fff2c0', 0.15); this.front.circle(x, y, R * k, '#fff6d8', 0.17); this.front.ring(x, y, R, 6.5, '#ffe890', 0.95); this.front.limb(x - 11, y, x + 11, y, 4, '#ffffff'); this.front.limb(x, y - 11, x, y + 11, 4, '#ffffff'); }

    private aura(q: Guard, calm: boolean) {
        const x = q.x * S, y = q.y * S, g = this.glow, a = q.vis;
        g.glow(x, y, 84, GOLD, 0.34 * a);
        const o = calm ? 0 : this.time * 0.5; for (let i = 0; i < 10; i++) this.front.arc(x, y, 50, o + i * PI / 5, o + i * PI / 5 + 0.36, 3.4, GOLD, 0.85 * a);
        for (const n of this.w.guards) if (n !== q && n.vis > 0.05 && n.state !== 'ko' && n.state !== 'stunned' && !n.def.mech && dist(n.x, n.y, q.x, q.y) < LEAD_R) { g.line(x, y, n.x * S, n.y * S, 5, GOLD, 0.4 * a, 0.12); this.front.ring(n.x * S, n.y * S, 29, 2.6, GOLD, 0.7 * n.vis); }
    }

    // ------------------------------------------------------------ people
    private guard(q: Guard) {
        const o = this.act, x = q.x * S, y = q.y * S;
        o.walk = q.moving ? q.walk : 0; o.alpha = q.vis; o.state = q.state; o.aim = q.charge > 0 ? 1 : 0; o.wind = q.wind; o.act = q.act;
        drawEnemyArt(this.front, q.id, x, y, q.ang, BODY, this.time, o);
        if (q.moving && q.state === 'chase' && !q.def.fly && Math.random() < 0.12) this.emit(P.DUST, x, y - 10, 0, 0, 0.4, '#b8b0a8', 8);
    }

    private friend(calm: boolean) {
        const q = this.w.follower!, x = q.x * S, y = q.y * S, t = this.top;
        this.glow.glow(x, y, 58, '#ffa85a', 0.34);
        drawFriendArt(this.front, x, y, q.ang, BODY, q.walk, this.time, q.moving, q.down);
        if (q.down) { const b = calm ? 0 : Math.sin(this.time * 5) * 3; this.front.ring(x, y, 40 + b, 4, '#ffa24d', 0.9); t.circle(x, y + 50 + b, 15, INK, 0.9); t.circle(x, y + 50 + b, 12.6, '#ffa24d'); t.limb(x, y + 57 + b, x, y + 50 + b, 4.6, INK); t.circle(x, y + 43.6 + b, 2.6, INK); }
    }

    private decoy(x: number, y: number, left: number, calm: boolean) {
        const t = this.time, f = this.front, g = this.glow, a = (left < 1.2 && !calm ? 0.35 + 0.35 * Math.sin(t * 38) : 0.9), o = this.pose;
        g.glow(x, y, 86, '#a860ff', 0.5); f.ring(x, y, 27, 3, '#d8b0ff', 0.9); f.soft(x, y, 26, 26, '#a860ff', 0.4, 0.4);
        clear(o); o.alpha = a; o.move = 1;
        drawThiefArt(f, x + (calm ? 0 : Math.sin(t * 47) * 1.2), y, t * 0.9, BODY, 'neon', t * 0.9, t, o);
        // Scan lines running through the picture
        for (let i = 0; i < 6; i++) { const q = ((calm ? 0 : t * 0.7) + i / 6) % 1, h = q * 52 - 26, l = Math.sqrt(Math.max(0, 1 - h * h / 700)) * 25; f.line(x - l, y + h, x + l, y + h, 2, '#e8ccff', 0.55); }
        for (let i = 0; i < 3; i++) g.arc(x, y, 34, t * 2 + i * PI * 2 / 3, t * 2 + i * PI * 2 / 3 + 0.9, 4, '#d090ff', 0.8);
    }

    private thief(dt: number, calm: boolean) {
        const w = this.w, p = w.p, f = this.front, g = this.glow, x = p.x * S, y = p.y * S, o = this.pose, t = this.time, gone = p.ghost > 0 || w.cloak > 0, run = p.speed > 2.4 && !p.sneaking;
        clear(o);
        o.alpha = gone ? 0.34 + (calm ? 0 : 0.08 * Math.sin(t * 9)) : p.inv > 0 && !calm && Math.sin(t * 32) > 0.2 ? 0.5 : 1;
        o.move = p.speed > 0 ? 1 : 0; o.sneak = p.sneaking; o.run = run; o.dash = p.dash > 0; o.work = w.working > 0; o.carry = w.carrying; o.bag = w.bagged && !w.carrying ? 1.2 : w.loot > 0 ? 0.92 : 0;
        // A pool of cool light keeps him readable everywhere.
        g.glow(x, y, 74, '#9ab8ff', gone ? 0.16 : 0.3); f.soft(x, y, 40, 40, '#e4eeff', gone ? 0.1 : 0.34, 0.35);
        if (p.dash > 0) for (let i = 4; i > 0; i--) { o.alpha = 0.34 - i * 0.06; drawThiefArt(f, x - p.dx * i * 21, y - p.dy * i * 21, p.ang, BODY, this.outfit, p.walk, t, o); }
        if (p.dash > 0) { o.alpha = 1; g.line(x, y, x - p.dx * 120, y - p.dy * 120, 34, '#8cb0ff', 0.5, 0); }
        drawThiefArt(f, x, y, p.ang, BODY, this.outfit, p.walk, t, o);
        if (w.carrying) { const b = p.speed > 0 ? Math.abs(Math.sin(p.walk * 6.5)) * 3 : 0; drawStatueArt(f, x + Math.cos(p.ang) * 5, y + 9 + b + Math.sin(p.ang) * 5, 0.92, t, o.alpha); g.glow(x, y + 10, 70, GOLD, 0.35); }
        if (gone) { for (let i = 0; i < 3; i++) { const k = calm ? i / 3 : (t * 0.8 + i / 3) % 1; f.ring(x, y, 20 + k * 18, 2.6, '#a8f4ff', 0.75 * (1 - k)); } g.glow(x, y, 60, '#5ce8ff', 0.36); if (w.cloak > 0) this.top.arc(x, y, 44, PI / 2, PI / 2 - Math.min(1, w.cloak / CLOAK_TIME) * PI * 2, 5, '#a8f4ff', 0.95); }
        if (p.shield) { f.ring(x, y, 34, 3, '#8cf0a0', 0.75); g.ring(x, y, 34, 9, '#5cff9a', 0.3); }
        // Dust from running feet, sparks from sawing
        if (run && !calm) { this.dustT -= dt; if (this.dustT <= 0) { this.dustT = 0.13; this.emit(P.DUST, x - Math.cos(p.ang) * 14 + (Math.random() - 0.5) * 12, y - Math.sin(p.ang) * 14 + (Math.random() - 0.5) * 12, -Math.cos(p.ang) * 26, -Math.sin(p.ang) * 26, 0.42, '#c8ccd8', 8); } }
        if (w.working > 0 && w.target && (w.target.type === 'artifact' || w.target.type === 'cell' || w.target.type === 'safe') && Math.random() < dt * 16) this.spray(P.SPARK, 2, x + Math.cos(p.ang) * 30, y + Math.sin(p.ang) * 30, 190, 0.26, '#ffe0a0', 9);
    }

    private missiles() {
        const w = this.w, f = this.front, g = this.glow, t = this.time;
        for (const s of w.shots) { const x = s.x * S, y = s.y * S, l = Math.sqrt(s.dx * s.dx + s.dy * s.dy) || 1, u = s.dx / l, v = s.dy / l; g.line(x, y, x - u * 70, y - v * 70, 16, '#5cd8ff', 0.8, 0); g.glow(x, y, 34, '#7fe4ff', 0.9); f.line(x, y, x - u * 34, y - v * 34, 5, '#c8f4ff', 1, 0); f.circle(x, y, 6.5, '#ffffff'); }
        for (const q of w.thrown) { const k = q.t / q.dur, z = Math.sin(k * PI) * 38, x = q.x * S, y = q.y * S; f.soft(x, y, 11, 7, '#000000', 0.5); f.at(x, y + z, 0, 1); f.squash(q.type === 'coin' ? 0.35 + 0.65 * Math.abs(Math.cos(t * 16)) : 1, 1); f.circle(0, 0, 10, INK); f.circle(0, 0, 8, GADGETS[q.type].color); f.circle(-2, 2, 2.6, '#ffffff', 0.8); f.reset(); }
        for (const q of w.flashes) { const k = clamp(q.t / q.dur, 0, 1), x = q.x * S, y = q.y * S; this.landing(q.ex * S, q.ey * S, k); f.soft(x, y, 13, 8, '#000000', 0.5); f.at(x, y + Math.sin(k * PI) * 52, t * 14, 1.1); f.round(-11, -7, 22, 14, 4, INK); f.round(-9, -5, 18, 10, 3, '#c8d0dc'); f.rect(-3, -5, 6, 10, RED); f.reset(); g.glow(x, y + Math.sin(k * PI) * 52, 36, '#fff2c0', 0.5 + 0.5 * k); }
        for (const s of w.smokes) {
            const a = Math.min(1, s.t / 1.2), R = s.r * S, x = s.x * S, y = s.y * S;
            f.soft(x, y, R * 1.06, R * 1.06, '#8a94a8', 0.62 * a, 0.55);
            for (let i = 0; i < 9; i++) { const an = i * 0.7 + t * (i % 2 ? 0.35 : -0.28), rr = i === 0 ? 0 : R * 0.5; f.soft(x + Math.cos(an) * rr, y + Math.sin(an) * rr, R * (0.42 + (i % 3) * 0.06), R * (0.42 + (i % 3) * 0.06), i % 2 ? '#aab4c6' : '#d8dee8', a * 0.5, 0.3); }
        }
    }

    // ------------------------------------------------------------ above the fog: things heard, meters, texts
    private overlay(dt: number, vw: number, vh: number, calm: boolean) {
        const w = this.w, p = w.p, t = this.top, T0 = this.time, x = p.x * S, y = p.y * S;
        for (const q of w.pings) {
            const k = q.t / 0.9, X = q.x * S, Y = q.y * S;
            if (q.kind === 'step') { t.ring(X, Y, 6 + k * 26, 3.4 * (1 - k) + 0.6, GOLD, (1 - k) * 0.75); t.circle(X, Y, 3.4 * (1 - k), GOLD, 0.8); } else { const c = q.kind === 'emp' ? '#6cc8ff' : q.kind === 'radio' ? '#ff5f6f' : '#ffffff', R = q.r * S * Math.sqrt(k); t.ring(X, Y, R, q.kind === 'noise' ? 3 : 7, c, (1 - k) * (q.kind === 'noise' ? 0.42 : 0.8)); if (q.kind !== 'noise') t.ring(X, Y, R * 0.8, 3, c, (1 - k) * 0.5); if (q.kind === 'emp') { t.circle(X, Y, R, c, 0.14 * (1 - k)); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4, b = a + 0.12 * Math.sin(T0 * 40 + i); t.line(X + Math.cos(a) * R * 0.72, Y + Math.sin(a) * R * 0.72, X + Math.cos(b) * R, Y + Math.sin(b) * R, 3, '#e0f6ff', 1 - k); } } }
        }
        for (const q of w.guards) {
            if (q.state === 'chase' ? !p.hidden : q.seen && q.meter > 0.05 && !q.def.still) this.watched(q, x, y, vw, vh);
            if (q.vis < 0.2) continue;
            const X = q.x * S, Y = q.y * S + (q.def.boss ? 56 : 48), b = calm ? 0 : Math.sin(T0 * 3) * 2;
            if (q.mark && !w.hasKey) { drawKey(t, X + (q.state === 'patrol' ? 0 : 34), Y + 6 + b, 0.95, q.vis); this.glow.glow(q.x * S, q.y * S, 62, GOLD, 0.4 * q.vis); }
            if (q.state === 'ko' || q.state === 'stunned') { stars(t, X, Y - (q.state === 'ko' ? 34 : 18), T0, q.vis, 3); continue; }
            this.mood(q, X, Y);
        }
        for (const c of w.lv.cams) if (c.meter > 0.05 && c.off <= 0 && w.offline <= 0) this.thread(c.x * S, c.y * S, x, y, c.meter);
        if (this.tour > 0) { const r = 50 + (calm ? 0 : Math.sin(T0 * 6) * 5); for (const i of w.lv.items) if (i.type === 'safe' || i.type === 'statue' || i.type === 'cell' || i.type === 'artifact' || i.type === 'terminal') { const X = i.x * S, Y = i.y * S; t.ring(X, Y, r, 11, INK, 0.45 * this.open); t.ring(X, Y, r, 5, GOLD, this.open); this.glow.glow(X, Y, 120, GOLD, 0.4 * this.open); } }
        if (p.hidden) {
            // Two eyes in the dark
            const X = p.hidden.x * S, Y = p.hidden.y * S + 1, b = T0 % 3.4 < 0.12 ? 0.12 : 1, a = Math.atan2(this.camY - p.y, this.camX - p.x) + Math.sin(T0 * 0.9) * 1.4;
            for (const s of [-1, 1]) { t.ellipse(X + s * 11, Y, 8, 8.6 * b, INK); t.ellipse(X + s * 11, Y, 6.2, 6.8 * b, '#ffffff'); if (b === 1) t.circle(X + s * 11 + Math.cos(a) * 2.6, Y + Math.sin(a) * 2.6, 3, INK); }
            t.ring(X, Y, 40, 3, '#7ff0b8', calm ? 0.7 : 0.5 + 0.25 * Math.sin(T0 * 2.4));
        }
        const near = w.rob || w.victim;
        if (near && !p.hidden) { const q = near, r = 34 + (calm ? 0 : Math.sin(T0 * 9) * 3); for (let i = 0; i < 4; i++) t.arc(q.x * S, q.y * S, r, i * PI / 2 + 0.25, i * PI / 2 + 1.32, 5.5, w.rob ? '#6cf0ff' : GOLD); }
        this.work(x, y, calm);
        this.drawFx(dt);
        this.fly(dt, vw, vh);
        this.words(dt);
        // Dazzled: the edges burn out, but the thief always stays visible.
        const far = Math.max(vw, vh) * 1.25, bl = clamp(w.blind / 0.8, 0, 1);
        if (bl > 0) { t.circle(x, y, 78, '#fffdf0', 0.16 * bl); t.halo(x, y, 78, 235, '#fffdf0', 0.16 * bl, 0.8 * bl); t.halo(x, y, 235, far, '#fffdf0', 0.8 * bl, 0.97 * bl); t.ring(x, y, 34, 4, '#3a4470', 0.8 * bl); }
        if (this.flare > 0 && !calm) t.halo(x, y, 60, far, '#ffffff', 0.25 * this.flare, 0.85 * this.flare);
    }

    /** Who has noticed the thief: the thread fills from the eye that sees him, and an arrow on the rim stands for eyes off the screen. */
    private watched(q: Guard, x: number, y: number, vw: number, vh: number) {
        const w = this.w, hot = q.state === 'chase', f = q.onFriend && w.follower ? w.follower : null;
        if (!hot && q.vis > 0.2) this.thread(q.x * S, q.y * S, f ? f.x * S : x, f ? f.y * S : y, q.meter);
        if (this.on(q.x, q.y, 0) || dist(q.x, q.y, w.p.x, w.p.y) > 14) return;
        const tall = vh > vw, X = clamp(q.x, this.x0 + 0.6, this.x1 - 0.6) * S, Y = clamp(q.y, this.y0 + (tall ? 5.4 : 0.8), this.y1 - (tall ? 3.6 : 1.4)) * S, a = Math.atan2(q.y * S - Y, q.x * S - X), t = this.top, c = hot ? RED : q.meter > 0.6 ? '#ff6a3c' : GOLD, z = this.reduced || !hot ? 1 : 1 + 0.12 * Math.sin(this.time * 13);
        t.at(X, Y, a, z); t.circle(0, 0, 25, INK, 0.9); t.poly(RIM, INK, 0.9); t.poly(TIP, c); t.circle(0, 0, 19, c); t.reset();
        t.at(X, Y, 0, z); t.round(-3, -3, 6, 15, 2.6, hot ? '#ffffff' : INK); t.circle(0, -8.5, 3.4, hot ? '#ffffff' : INK); t.reset();
    }
    private thread(x0: number, y0: number, x1: number, y1: number, k: number) {
        const t = this.top, c = k > 0.6 ? '#ff5a3c' : GOLD, dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1, a = 26 / l, b = Math.max(a, 1 - 30 / l), m = a + (b - a) * k;
        t.line(x0 + dx * a, y0 + dy * a, x0 + dx * b, y0 + dy * b, 3, c, 0.35); t.line(x0 + dx * a, y0 + dy * a, x0 + dx * m, y0 + dy * m, 8, INK, 0.5); t.line(x0 + dx * a, y0 + dy * a, x0 + dx * m, y0 + dy * m, 5, c, 0.95); t.circle(x0 + dx * m, y0 + dy * m, 6, c);
    }

    /** What a guard thinks: a ring that fills while he notices, a red alarm sign once he is sure. */
    private mood(q: Guard, x: number, y: number) {
        const t = this.top, T0 = this.time, a = q.vis;
        if (q.state === 'chase') { const z = this.reduced ? 1 : 1 + 0.12 * Math.sin(T0 * 13); t.at(x, y, 0, z, a); t.circle(0, 0, 17, INK); t.circle(0, 0, 14.6, RED); t.round(-2.8, -2.4, 5.6, 12.4, 2.4, '#ffffff'); t.circle(0, -7, 3.1, '#ffffff'); t.reset(); return; }
        if (q.meter <= 0.02 && q.state !== 'investigate' && q.state !== 'search' && q.state !== 'suspicious') return;
        const c = q.meter > 0.6 ? '#ff6a3c' : GOLD;
        t.circle(x, y, 17, INK, 0.92 * a); t.ring(x, y, 13.4, 4.4, '#3a3f54', a);
        if (q.meter > 0.02) t.arc(x, y, 13.4, PI / 2, PI / 2 - q.meter * PI * 2, 4.4, c, a);
        if (q.state === 'patrol') { t.ellipse(x, y, 7, 4.6, '#ffffff', a); t.circle(x, y, 2.8, INK, a); } else { t.arc(x, y + 2.4, 3.8, -0.9, 3.4, 3.2, c, a); t.limb(x + 1.4, y - 1.6, x, y - 3.4, 3, c, a); t.circle(x, y - 7.6, 1.9, c, a); }
    }

    /** Progress ring round the thief, with the gold zone of the skill check. */
    private work(x: number, y: number, calm: boolean) {
        const w = this.w, t = this.top, c = w.check, top = PI / 2, R = 62;
        if (w.working <= 0 && !c) return;
        if (!c) { t.ring(x, y, 46, 11, INK, 0.82); t.arc(x, y, 46, top, top - clamp(w.working, 0.02, 1) * PI * 2, 7, '#8cf0a0'); return; }
        const inside = c.needle >= c.at && c.needle <= c.at + c.width, a0 = top - c.at * PI * 2, a1 = top - (c.at + c.width) * PI * 2, n = top - c.needle * PI * 2;
        t.ring(x, y, R, 22, INK, 0.86); t.ring(x, y, R, 15, '#2c3148', 0.95);
        t.arc(x, y, R, a0, a1, 15, inside ? '#ffe04a' : '#ffb41e'); t.arc(x, y, R + 9, a0, a1, 3, '#ffffff', inside ? 1 : 0.5);
        t.ring(x, y, 44, 9, INK, 0.8); t.arc(x, y, 44, top, top - clamp(w.working, 0.02, 1) * PI * 2, 5.5, '#8cf0a0');
        const u = Math.cos(n), v = Math.sin(n), l = inside && !calm ? 4 : 0;
        t.limb(x + u * (R - 14 - l), y + v * (R - 14 - l), x + u * (R + 14 + l), y + v * (R + 14 + l), 9, INK); t.limb(x + u * (R - 14 - l), y + v * (R - 14 - l), x + u * (R + 14 + l), y + v * (R + 14 + l), 5, '#ffffff');
        
    }

    /** Collected loot flies to the money counter. */
    private fly(dt: number, vw: number, vh: number) {
        if (!this.flies.length) return;
        const o = this.root.position, z = this.cam.scale.x, c = this.cam.position, X = ((isNaN(this.counterX) ? -vw / 2 + 44 : this.counterX) - o.x - c.x) / z, Y = ((isNaN(this.counterY) ? vh / 2 - 91 : this.counterY) - o.y - c.y) / z;
        for (const q of this.flies) {
            q.t += dt * 1.7;
            const k = clamp(q.t, 0, 1), e = k * k * (3 - 2 * k), x = q.x + (X - q.x) * e + Math.sin(k * PI) * 60, y = q.y + (Y - q.y) * e + Math.sin(k * PI) * 34, s = 1.15 - 0.5 * k;
            const t = this.top; t.at(x, y, k * 5, s); if (q.kind === 0) { t.round(-14, -9, 28, 18, 3, INK); t.round(-12, -7, 24, 14, 2, '#86dc94'); t.circle(0, 0, 4, '#2f7a44'); } else if (q.kind === 1) { t.poly([-16, -9, 16, -9, 11, 9, -11, 9], INK); t.poly([-13, -7, 13, -7, 9, 7, -9, 7], '#ffcf4a'); } else { t.poly([-14, 4, -7, 12, 7, 12, 14, 4, 0, -13], INK); t.poly([-11, 4, -6, 10, 6, 10, 11, 4, 0, -10], '#7fe8ff'); } t.reset();
            if (Math.random() < 0.4) this.emit(P.DOT, x, y, 0, 0, 0.3, GOLD, 3.4);
        }
        this.flies = this.flies.filter((q) => q.t < 1);
    }

    private words(dt: number) {
        const t = this.top;
        for (const q of this.floats) {
            q.t += dt;
            if (q.style) {
                // Callout: pops in, hangs for a moment, drifts off
                const k = clamp(q.t / 0.16, 0, 1), z = this.reduced ? 1 : k < 1 ? 0.5 + k * 0.7 : 1 + 0.2 * Math.max(0, 1 - (q.t - 0.16) / 0.14), a = clamp((1.7 - q.t) * 3, 0, 1), y = q.y + 74 + q.t * 16, w = q.w * z / 2;
                t.softRect(q.x - w - 6, y - 14 * z, w * 2 + 12, 28 * z, 12, INK, 0.72 * a); t.fade(q.x - w - 20, y - 19 * z, w + 20, 3, GOLD, 0, a, true); t.fade(q.x, y - 19 * z, w + 20, 3, GOLD, a, 0, true);
                t.text(q.s, q.x, y, 27, q.color, 1, a, 0, true, z);
            } else { const a = clamp(2.4 - q.t * 2, 0, 1), z = this.reduced ? 1 : 1 + 0.35 * Math.max(0, 1 - q.t / 0.14); t.text(q.s, q.x, q.y + 30 + 44 * (1 - Math.exp(-q.t * 2.6)), 25, q.color, 1, a, 0, true, z); }
        }
        this.floats = this.floats.filter((q) => q.t < (q.style ? 1.7 : 1.2));
    }
}

function g4(g: Painter, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: string, a: number) { g.quad(x0, y0, x1, y1, x2, y2, x3, y3, c, a, 0); }
function clear(o: Pose) { o.move = 0; o.sneak = o.run = o.dash = o.work = o.carry = false; o.bag = 0; o.alpha = 1; }

export function heart(f: Painter, x: number, y: number, r: number, c: string, a = 1) {
    f.circle(x - r * 0.48, y + r * 0.28, r * 0.56, c, a);
    f.circle(x + r * 0.48, y + r * 0.28, r * 0.56, c, a);
    f.poly([x - r * 0.98, y + r * 0.08, x + r * 0.98, y + r * 0.08, x, y - r * 0.95], c, a);
}
