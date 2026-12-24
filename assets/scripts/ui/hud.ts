// Everything drawn over a running heist, the touch controls and the pause menu. Left and right are never mirrored here.
import { KeyCode } from 'cc';
import { ENEMIES, EnemyId, GADGETS, GADGET_IDS, GadgetId, themeOf } from '../data';
import { mix } from '../draw';
import { isHebrew, tr } from '../i18n';
import type { Main } from '../Main';
import type { WorldView } from '../render';
import { clamp, dist, money } from '../util';
import type { Input, World } from '../world';
import { LAW, enemyArt } from './art';
import { goalRow, goalText } from './card';
import { Hints } from './hints';
import { ACTION_ICON, GOAL_ICON, gadgetIcon, heart, perkIcon } from './icons';
import { BLUE, DIM, GOLD, INK, MINT, OFF, PINK, RED, Role, STEEL, TXT, outCubic } from './kit';

const JOY = 92;
interface Pad { x: number; y: number; r: number }

export class Hud {
    readonly hints = new Hints();
    private press = { action: false, dash: false, gadget: false };
    private lost = [0, 0]; private state = ['', ''];
    private hurtT = 0; private hp = 0; private lootT = 0; private loot = 0;
    private bossT = 0; private boss: EnemyId | null = null; private intro = 0; private shown = false; private tour = false;
    sure = false;

    constructor(private m: Main) {}

    /** tour: the camera shows the place first, and a boss is introduced right there. */
    begin(w: World, again: boolean, tour = false) {
        this.press.action = this.press.dash = this.press.gadget = false;
        this.lost = [0, 0]; this.state = ['', '']; this.hurtT = 0; this.hp = w.p.hp; this.loot = 0; this.lootT = 0; this.sure = false;
        this.boss = w.guards.map((g) => g.id).filter((e) => ENEMIES[e].boss)[0] || null;
        this.shown = again || tour; this.bossT = tour && this.boss ? 3.4 : 0;
        this.intro = !again && w.c.level ? (this.bossT ? 0 : 2.6) : 0;
        this.tour = tour;
        this.hints.begin();
    }

    // ------------------------------------------------------------ controls
    private pads() {
        const { ui, save } = this.m, s = save.lefty ? -1 : 1, x = s > 0 ? ui.R : ui.L, y = ui.B;
        return { action: { x: x - s * 116, y: y + 126, r: 80 }, dash: { x: x - s * 268, y: y + 92, r: 56 }, gadget: { x: x - s * 92, y: y + 296, r: 60 }, chips: [{ x: x - s * 216, y: y + 244, r: 43 }, { x: x - s * 206, y: y + 350, r: 43 }] as Pad[] };
    }
    /** Gadgets on the small buttons: with two or three they are chosen directly, with more the first button steps through them. */
    private others(w: World): GadgetId[] {
        const g = w.run.gadgets, own = GADGET_IDS.filter((q) => g[q] > 0 && q !== w.run.sel);
        if (own.length < 3) return own;
        for (let k = 1; k < GADGET_IDS.length; k++) { const q = GADGET_IDS[(GADGET_IDS.indexOf(w.run.sel) + k) % GADGET_IDS.length]; if (g[q] > 0) return [q]; }
        return [];
    }

    /** Decides what a new finger does. */
    claim(x: number, y: number): Role {
        const m = this.m, { ui } = m, w = m.world!, b = this.pads();
        if (x > ui.R - 110 && y > ui.T - 110) return 'ui';
        let best = 'none' as Role, bd = 1.24;
        const near = (p: Pad, r: Role) => { const d = dist(x, y, p.x, p.y) / p.r; if (d < bd) { bd = d; best = r; } return d; };
        near(b.action, 'action'); near(b.dash, 'dash'); near(b.gadget, 'gadget');
        const chips = this.others(w);
        for (let i = 0; i < chips.length; i++) if (near(b.chips[i], 'none') === bd) { w.run.sel = chips[i]; m.snd.play('switch'); ui.buzz(8); return 'none'; }
        if (best === 'action') this.press.action = true; else if (best === 'dash') this.press.dash = true; else if (best === 'gadget') this.press.gadget = true;
        if (best !== 'none') { ui.buzz(6); return best; }
        return (m.save.lefty ? x > -ui.W * 0.06 : x < ui.W * 0.06) && !ui.held('joy') ? 'joy' : 'none';
    }
    key(k: number) {
        if (k === KeyCode.SPACE || k === KeyCode.KEY_E) this.press.action = true;
        if (k === KeyCode.KEY_J || k === KeyCode.KEY_F) this.press.dash = true;
        if (k === KeyCode.KEY_K || k === KeyCode.KEY_Q) this.press.gadget = true;
        if (k === KeyCode.TAB && this.m.world) this.m.world.cycleGadget();
    }

    private readonly out: Input = { mx: 0, my: 0, action: false, actionDown: false, dash: false, gadget: false };
    read(): Input {
        const { ui, keys: k } = this.m, o = this.out;
        let mx = 0, my = 0;
        ui.fingers.forEach((j) => { if (j.role !== 'joy') return; const d = dist(j.x, j.y, j.sx, j.sy), far = JOY * 1.25; if (d > far) { j.sx = j.x - ((j.x - j.sx) / d) * far; j.sy = j.y - ((j.y - j.sy) / d) * far; } mx = (j.x - j.sx) / JOY; my = (j.y - j.sy) / JOY; const l = Math.sqrt(mx * mx + my * my); if (l > 1) { mx /= l; my /= l; } });
        const kx = (k[KeyCode.KEY_D] || k[KeyCode.ARROW_RIGHT] ? 1 : 0) - (k[KeyCode.KEY_A] || k[KeyCode.ARROW_LEFT] ? 1 : 0), ky = (k[KeyCode.KEY_W] || k[KeyCode.ARROW_UP] ? 1 : 0) - (k[KeyCode.KEY_S] || k[KeyCode.ARROW_DOWN] ? 1 : 0);
        if (kx || ky) { const l = Math.sqrt(kx * kx + ky * ky), v = k[KeyCode.SHIFT_LEFT] || k[KeyCode.SHIFT_RIGHT] ? 0.58 : 1; mx = (kx / l) * v; my = (ky / l) * v; }
        o.mx = mx; o.my = my; o.action = ui.held('action') || !!k[KeyCode.SPACE] || !!k[KeyCode.KEY_E]; o.actionDown = this.press.action; o.dash = this.press.dash; o.gadget = this.press.gadget;
        this.press.action = this.press.dash = this.press.gadget = false;
        return o;
    }

    // ------------------------------------------------------------ drawing
    draw(w: World, wv: WorldView, dt: number, chase: boolean) {
        const m = this.m, { ui, hud: h } = m, p = w.p, run = w.run, { L, R, T, B, portrait } = ui, t = ui.t, he = isHebrew();
        if (p.hp < this.hp) this.hurtT = 0.7;
        this.hp = p.hp; this.hurtT = Math.max(0, this.hurtT - dt);
        if (w.loot > this.loot) this.lootT = 0.35;
        this.loot = w.loot; this.lootT = Math.max(0, this.lootT - dt);
        // Danger at the edges of the screen
        const heat = this.hurtT > 0 ? this.hurtT * 0.5 : chase ? (ui.reduced ? 0.1 : 0.1 + 0.05 * Math.sin(t * 7)) : p.seenBy * 0.14;
        if (heat > 0.01) { const c = this.hurtT > 0 || chase ? '#ff2038' : '#ff9a3c', W = ui.W, H = ui.H; for (let i = 0; i < 4; i++) { const s = 14 + i * 16; h.rect(-W / 2, H / 2 - s, W, s, c, heat * 0.5); h.rect(-W / 2, -H / 2, W, s, c, heat * 0.5); h.rect(-W / 2, -H / 2, s, H, c, heat * 0.5); h.rect(W / 2 - s, -H / 2, s, H, c, heat * 0.5); } }
        // Hearts and loot
        const hs = Math.min(36, 180 / run.maxHp), hw = run.maxHp * hs + 24, wob = this.hurtT > 0 ? Math.sin(this.hurtT * 60) * 5 : 0;
        h.round(L + 12, T - 66, hw, 54, 18, INK, 0.78);
        for (let i = 0; i < run.maxHp; i++) heart(h, L + 24 + hs / 2 + i * hs + wob, T - 40, Math.min(15, hs * 0.42), i < p.hp ? '#ff5f7f' : OFF);
        wv.counterX = L + 46 + hw; wv.counterY = T - 39;
        const cash = money(w.loot), lw = h.widthOf(cash, 26) + 62;
        h.round(L + 20 + hw, T - 66, lw, 54, 18, INK, 0.78); m.icon(h, 'bag', L + 46 + hw, T - 39, 0.72 * (1 + this.lootT), GOLD); h.text(cash, L + 68 + hw, T - 39, 26, GOLD, 0);
        // How visible the thief is right now
        const unseen = p.hidden || p.ghost > 0 || w.cloak > 0, lit = p.lit > 0.34, ec = p.seenBy > 0.02 ? (p.seenBy > 0.6 ? RED : '#ff9a3c') : unseen ? MINT : lit ? GOLD : '#8c9aff', word = unseen ? 'HIDDEN' : lit ? 'IN LIGHT' : 'IN SHADOW', ww = h.widthOf(word, 22) + 66;
        h.round(L + 12, T - 126, ww, 50, 17, INK, 0.78); if (p.seenBy > 0.02) h.round(L + 12, T - 126, Math.max(34, ww * Math.min(1, p.seenBy)), 50, 17, ec, 0.32);
        const ix = he ? L + ww - 18 : L + 42; m.icon(h, unseen ? 'ghost' : 'eye', ix, T - 101, 0.8, ec); h.text(word, he ? ix - 24 : ix + 24, T - 101, 22, TXT, he ? 2 : 0);
        // Star goals: bright while they can still be won, dark once lost
        const def = w.c.level;
        if (def) def.goals.forEach((g, i) => {
            const met = w.goalMet(g), st = met ? 'on' : g === 'loot' ? 'open' : 'lost', x = L + 12 + ww + 36 + i * 58, y = T - 101;
            if (this.state[i] && this.state[i] !== 'lost' && st === 'lost') { this.lost[i] = 1; m.snd.play('lost'); }
            this.state[i] = st; this.lost[i] = Math.max(0, this.lost[i] - dt);
            const sh = this.lost[i] ? Math.sin(this.lost[i] * 50) * 6 * this.lost[i] : 0, c = st === 'lost' ? (this.lost[i] > 0.2 ? RED : '#565c80') : st === 'open' ? STEEL : GOLD;
            h.circle(x + sh, y, 25, INK, 0.78); m.icon(h, GOAL_ICON[g], x + sh, y, 0.74, c);
            let k = st === 'lost' ? 0 : 1;
            if (g === 'fast') k = clamp(1 - w.time / def.par, 0, 1); else if (g === 'loot') { let n = 0; for (const l of w.lv.loot) if (l.taken) n++; k = w.lv.loot.length ? n / w.lv.loot.length : 1; }
            if (k > 0) h.arc(x + sh, y, 24, Math.PI / 2, Math.PI / 2 - k * Math.PI * 2, 3.5, g === 'fast' && k < 0.25 ? '#ff9a3c' : c);
            if (st === 'lost') h.line(x + sh - 15, y - 15, x + sh + 15, y + 15, 3.5, '#ff5a68', 0.85);
            if (g === 'fast' && k > 0 && k < 0.34) { h.text(String(Math.ceil(def.par - w.time)), x, y - 40, 22, '#ffb46a'); }
        });
        // Pause
        const down = ui.pressed(R - 96, T - 96, 96, 96); h.circle(R - 52, T - 50, down ? 40 : 37, INK, 0.78); m.icon(h, 'pause', R - 52, T - 50, 0.95, TXT);
        if (ui.hot(R - 110, T - 110, 110, 110)) { m.pause(true); m.snd.play('tap'); return; }
        // Objective
        const gy = portrait ? T - 172 : T - 40, room = portrait ? R - L - 40 : Math.max(360, R - L - 2 * Math.max(ww + 150, hw + lw + 40, 130)), gt = w.goalText(), gw = Math.min(room, h.widthOf(gt, 25) + 44);
        h.round(-gw / 2, gy - 26, gw, 52, 18, INK, 0.78); h.fit(gt, 0, gy, 25, gw - 32, w.bagged ? MINT : TXT);
        const pill = (y: number, s: string, c: string, a = 0.9) => { const pw = h.widthOf(s, 24) + 44; h.round(-pw / 2, y - 23, pw, 46, 16, c, a); h.text(s, 0, y, 24, '#ffffff'); };
        let sy = gy - 56;
        if (w.alarm > 0) { pill(sy, tr('ALARM  {0}s', Math.ceil(w.alarm)), '#c4203a', ui.reduced ? 0.95 : 0.8 + 0.2 * Math.sin(t * 12)); sy -= 52; }
        if (w.offline > 0) pill(sy, tr('SECURITY OFF {0}s', Math.ceil(w.offline)), '#1f7a66');
        if (wv.tour > 0) { this.banner(w, dt); return; }
        if (this.tour) { this.tour = false; this.bossT = Math.min(this.bossT, 0.3); }
        // Goal arrow around the thief
        const g = w.goal(), gd = dist(g.x, g.y, p.x, p.y);
        if (gd > 2.2) { const a = Math.atan2(g.y - p.y, g.x - p.x), o = wv.root.position, r = 92 + (ui.reduced ? 0 : Math.sin(t * 5) * 5); h.at(o.x + p.x * 64 + Math.cos(a) * r, o.y + p.y * 64 + Math.sin(a) * r, a, 1); h.poly([19, 0, -11, 14, -4, 0, -11, -14], INK, 0.5); h.poly([17, 0, -9, 12, -3, 0, -9, -12], w.bagged ? MINT : GOLD, 0.95); h.reset(); }
        this.stick();
        this.buttons(w);
        this.banner(w, dt);
        // One line of advice
        const say = w.messageT > 0 ? (this.bossT > 0 && this.boss && w.message === tr(ENEMIES[this.boss].blurb) ? '' : w.message) : this.hints.pick(m, w, dt);
        if (say) {
            const y = portrait ? B + 452 : B + 44, max = portrait ? R - L - 30 : Math.max(420, R - L - 2 * 340), tw = Math.min(max, h.widthOf(say, 25) + 48), two = h.widthOf(say, 25) + 48 > max * 1.12, bh = two ? 84 : 52;
            h.round(-tw / 2, y - bh / 2, tw, bh, 18, INK, 0.86); h.frame(-tw / 2, y - bh / 2, tw, bh, 18, 2, GOLD, 0.35);
            if (two) h.para(say, 0, y, 25, tw - 36, bh - 10, '#fff4d0', 1, 1, true, true); else h.fit(say, 0, y, 25, tw - 32, '#fff4d0');
        }
    }

    private stick() {
        const { ui, hud: h, save } = this.m, s = save.lefty ? -1 : 1;
        let jx = (s > 0 ? ui.L : ui.R) + s * 160, jy = ui.B + 160, dx = 0, dy = 0, on = false;
        ui.fingers.forEach((j) => { if (j.role === 'joy') { on = true; jx = j.sx; jy = j.sy; dx = j.x - j.sx; dy = j.y - j.sy; } });
        if (!on && !ui.touch) return;
        const d = Math.sqrt(dx * dx + dy * dy), k = d > JOY ? JOY / d : 1, run = d > JOY * 0.62;
        h.circle(jx, jy, JOY, '#ffffff', on ? 0.1 : 0.05); h.ring(jx, jy, JOY, 3, run ? '#ffb46a' : '#ffffff', on ? 0.45 : 0.16); h.ring(jx, jy, JOY * 0.62, 2, MINT, on ? 0.45 : 0.14);
        h.circle(jx + dx * k, jy + dy * k, 42, run ? '#ffb46a' : '#d8e4ff', on ? 0.8 : 0.25);
    }

    private buttons(w: World) {
        const { ui, hud: h, keys } = this.m, b = this.pads(), p = w.p, label = w.actionLabel(), on = !!label, run = w.run, m = this.m;
        const pad = (q: Pad, c: string, a: number, held: boolean) => { const r = q.r * (held ? 0.93 : 1); h.circle(q.x, q.y, q.r + 3, INK, 0.62); h.circle(q.x, q.y, r - 4, c, held ? Math.min(1, a + 0.25) : a); h.ring(q.x, q.y, r, 3.5, c, 0.95); };
        const A = b.action, held = ui.held('action') || !!keys[KeyCode.SPACE], c = w.check, gold = c && w.working > 0 && Math.abs(((c.needle - c.at + 1.5) % 1) - 0.5) < c.width / 2;
        pad(A, gold ? '#ffffff' : on ? (label === 'K.O.' ? PINK : GOLD) : '#8088a8', on ? 0.66 : 0.12, held);
        if (on) { m.icon(h, ACTION_ICON[label] || 'hand', A.x, A.y + 20, 1.35, '#ffffff'); h.fit(label, A.x, A.y - 36, 26, A.r * 1.62, '#ffffff'); } else m.icon(h, 'hand', A.x, A.y, 1.3, '#ffffff', 0.22);
        if (w.working > 0) { h.arc(A.x, A.y, A.r + 10, 0, Math.PI * 2, 9, INK, 0.7); h.arc(A.x, A.y, A.r + 10, Math.PI / 2, Math.PI / 2 - w.working * Math.PI * 2, 9, MINT); }
        const strong = !w.carrying || w.has('muscle'), ready = p.dashCd <= 0 && strong, D = b.dash;
        pad(D, BLUE, ready ? 0.5 : 0.1, ui.held('dash')); m.icon(h, 'dash', D.x, D.y, 1.35, '#ffffff', ready ? 1 : 0.35);
        if (p.dashCd > 0) h.arc(D.x, D.y, D.r + 3, Math.PI / 2, Math.PI / 2 - (1 - clamp(p.dashCd / 2.4, 0, 1)) * Math.PI * 2, 6, BLUE);
        const id = run.sel, n = run.gadgets[id], G = b.gadget, chips = this.others(w);
        if (n || chips.length) {
            pad(G, GADGETS[id].color, n ? 0.36 : 0.08, ui.held('gadget')); gadgetIcon(h, id, G.x, G.y + 2, 1.35, n ? 1 : 0.35);
            h.circle(G.x + 44, G.y + 42, 21, INK); h.ring(G.x + 44, G.y + 42, 20, 2.5, GADGETS[id].color, n ? 0.9 : 0.3); h.text(String(n), G.x + 44, G.y + 42, 25, n ? TXT : DIM);
            chips.forEach((q, i) => { const C = b.chips[i]; h.circle(C.x, C.y, C.r, INK, 0.7); h.circle(C.x, C.y, C.r - 4, GADGETS[q].color, 0.16); h.ring(C.x, C.y, C.r - 2, 2.5, GADGETS[q].color, 0.7); gadgetIcon(h, q, C.x, C.y, 0.88, 0.95); h.circle(C.x + 30, C.y + 28, 14, INK); h.text(String(run.gadgets[q]), C.x + 30, C.y + 28, 19, TXT); });
        }
        if (!ui.touch && w.time < 25 && w.c.stage === 0) { h.text('Space', A.x, A.y - 104, 20, DIM); h.text('F', D.x, D.y - 78, 20, DIM); if (n) h.text('Q', G.x, G.y + 84, 20, DIM); }
    }

    /** Boss or level name when a heist starts. */
    private banner(w: World, dt: number) {
        const { ui, hud: h } = this.m, y = ui.portrait ? ui.H * 0.2 : ui.H * 0.18;
        // The rules announce a boss the first time he is in view; the banner takes over his line.
        if (this.boss && !this.shown && w.guards.some((g) => g.id === this.boss && g.met)) { this.shown = true; this.bossT = 3.4; }
        if (this.boss && this.bossT > 0) {
            this.bossT -= dt;
            const u = 3.4 - this.bossT, a = clamp(u * 5, 0, 1) * clamp(this.bossT * 3, 0, 1), x = (1 - outCubic(u / 0.45)) * -500, e = this.boss, wd = Math.min(660, ui.W - 40), hh = 168, s = isHebrew() ? -1 : 1;
            h.rect(-ui.W / 2, y - hh / 2, ui.W, hh, INK, 0.86 * a); h.rect(-ui.W / 2, y + hh / 2, ui.W, 4, RED, a); h.rect(-ui.W / 2, y - hh / 2 - 4, ui.W, 4, RED, a);
            const fx = x - s * (wd / 2 - 80), tx = x - s * (wd / 2 - 176);
            if (a > 0.3) { h.circle(fx, y, 66, mix(LAW[e], '#0b0d1c', 0.7), a); enemyArt(h, e, fx, y, Math.PI / 2 + Math.sin(ui.t * 2) * 0.2, 2, ui.t); }
            h.fit('BOSS', tx, y + 50, 22, 200, RED, s > 0 ? 0 : 2, a); h.fit(ENEMIES[e].name, tx, y + 14, 42, wd - 190, TXT, s > 0 ? 0 : 2, a); h.para(ENEMIES[e].blurb, tx, y - 14, 24, wd - 190, 62, '#d8d4f0', s > 0 ? 0 : 2, a);
        } else if (this.intro > 0 && w.c.level) {
            this.intro -= dt;
            const u = 2.6 - this.intro, a = clamp(u * 4, 0, 1) * clamp(this.intro * 2.5, 0, 1), c = themeOf(w.c.theme).accent;
            h.fit(tr('Level {0}', w.c.level.id), 0, y + 38 + (1 - outCubic(u / 0.4)) * 20, 27, ui.W - 60, c, 1, a); h.fit(w.c.level.name, 0, y, 48, ui.W - 60, TXT, 1, a);
        }
    }

    // ------------------------------------------------------------ pause
    pauseMenu(w: World) {
        const m = this.m, { ui, pop: g, save: s } = m, run = w.run, def = w.c.level, p = ui.portrait, wd = Math.min(640, p ? ui.R - ui.L - 36 : (ui.R - ui.L) / 2 - 30), lx = p ? 0 : ui.L * 0.5, rx = p ? 0 : ui.R * 0.5;
        g.rect(-ui.W / 2, -ui.H / 2, ui.W, ui.H, INK, 0.86);
        let y = p ? Math.min(ui.T - 70, 500) : ui.T - 80;
        g.fit('LYING LOW', lx, y, 56, wd, TXT); y -= 54;
        g.fit(def ? tr('Level {0}: {1}', def.id, tr(def.name)) : themeOf(w.c.theme).name, lx, y, 27, wd, themeOf(w.c.theme).accent); y -= 40;
        if (def) { ui.panel(g, lx - wd / 2, y - 132, wd, 132); def.goals.forEach((q, i) => { const on = w.goalMet(q) || q === 'loot'; goalRow(m, g, GOAL_ICON[q], goalText(q, def), on, lx - wd / 2 + 8, y - 38 - i * 56, wd - 12); }); y -= 152; }
        const n = run.perks.length;
        if (n) { const per = Math.min(n, 8), sz = Math.min(74, wd / per); run.perks.slice(0, 16).forEach((id, i) => perkIcon(g, id, lx + ((i % 8) - (Math.min(per, n - Math.floor(i / 8) * 8) - 1) / 2) * sz, y - 34 - Math.floor(i / 8) * 72, Math.min(31, sz * 0.42))); y -= n > 8 ? 150 : 84; } else { g.para('Your tricks will show up here', lx, y - 12, 24, wd, 60, DIM); y -= 60; }
        if (!p) y = ui.T - 110;
        const bw = Math.min(wd, 480);
        if (ui.button(g, 'RESUME', rx, y - 50, bw, 98, MINT, true, 38, 'play', true) || ui.back) { m.pause(false); return; }
        y -= 166;
        const half = bw / 2 - 9;
        if (def) {
            if (ui.button(g, 'RESTART', rx - half / 2 - 9, y, half, 82, STEEL, true, 27, 'retry')) { m.startLevel(def.id); return; }
            if (ui.button(g, 'LEAVE', rx + half / 2 + 9, y, half, 82, RED, true, 27, 'map')) { m.quitLevel(); return; }
        } else if (ui.button(g, this.sure ? 'TAP AGAIN TO GIVE UP' : 'GIVE UP RUN', rx, y, bw, 82, RED, true, 27)) { if (!this.sure) this.sure = true; else { m.pause(false); m.endRun(false); return; } }
        y -= 130;
        const q = bw / 3; let dirty = false;
        if (ui.round(g, 'sound', rx - q, y, 40, s.sound ? MINT : '#6a70a0', s.sound ? 'SOUND ON' : 'SOUND OFF', false, q - 8)) { s.sound = !s.sound; dirty = true; }
        if (ui.round(g, 'music', rx, y, 40, s.music ? MINT : '#6a70a0', s.music ? 'MUSIC ON' : 'MUSIC OFF', false, q - 8)) { s.music = !s.music; dirty = true; }
        if (ui.round(g, 'hand', rx + q, y, 40, BLUE, s.lefty ? 'LEFT HAND' : 'RIGHT HAND', false, q - 8)) { s.lefty = !s.lefty; dirty = true; }
        if (dirty) m.applySettings(true);
    }
}
