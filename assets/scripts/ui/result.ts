// Campaign result with the star reveal, unlock cards, and the failure panel over the frozen heist.
import { ENEMIES, EnemyId, GADGETS, GadgetId, PERKS, PerkId, themeOf } from '../data';
import { mix } from '../draw';
import { tr } from '../i18n';
import type { Main } from '../Main';
import { store } from '../save';
import { clamp, money } from '../util';
import { LAW, enemyArt, thiefArt } from './art';
import { clock, goalRow, goalText } from './card';
import { GOAL_ICON, gadgetIcon, icon, perkIcon, star } from './icons';
import { DIM, GOLD, INK, LILAC, LINE, MINT, PANEL, RED, STEEL, TXT, outBack, outCubic } from './kit';
import { Pen } from './pen';
import { Facts, LAST, OUTFITS, Unlock, canSkip } from './progress';

/** Turning beams and confetti. */
export function party(g: Pen, x: number, y: number, r: number, t: number, c: string, a = 1) { for (let i = 0; i < 10; i++) { const q = (i * Math.PI) / 5 + t * 0.35; g.poly([x, y, x + Math.cos(q - 0.13) * r, y + Math.sin(q - 0.13) * r, x + Math.cos(q + 0.13) * r, y + Math.sin(q + 0.13) * r], c, 0.09 * a); } }
export function confetti(g: Pen, w: number, h: number, t: number) {
    if (t > 4) return;
    const col = ['#ffd45e', '#ff5fa8', '#5cf2e0', '#7fc8ff', '#7ff0b8'];
    for (let i = 0; i < 40; i++) { const d = (i % 9) * 0.06, u = t - d; if (u <= 0) continue; const x = (((i * 97.3) % 100) / 100 - 0.5) * w + Math.sin(u * 3 + i) * 26, y = h * 0.56 - u * (190 + ((i * 53) % 130)) - u * u * 30, k = Math.abs(Math.cos(u * 5 + i)); g.rect(x, y, 13, 3 + 11 * k, col[i % 5], clamp(4 - t, 0, 1)); }
}

const STARS_AT = [0.35, 0.8, 1.25];

export class Result {
    private rung = 0; private cards: Unlock[] = []; private card = 0; private skip = 0;
    begin(m: Main) { this.rung = 0; this.card = 0; this.skip = 0; this.cards = m.report ? m.report.unlocks.slice() : []; }

    /** Something new is still waiting to be unwrapped. */
    get wrapped() { return this.cards.length > this.card; }

    draw(m: Main, dt: number) {
        const { ui, hud: h } = m, r = m.report!, def = r.def, th = themeOf(def.theme), p = ui.portrait, t = ui.st + this.skip, f = r.facts;
        m.back.draw(ui, 0.55, mix(th.wallFace, '#1a1030', 0.4));
        if (t < 4.2) ui.busy = true;
        const got = [true, f.goals[0], f.goals[1]], n = got.filter((q) => q).length, revealed = STARS_AT[2] + 0.5;
        const lx = p ? 0 : ui.L * 0.5, rx = p ? 0 : ui.R * 0.5, w = Math.min(640, p ? ui.R - ui.L - 40 : (ui.R - ui.L) / 2 - 40), spare = p ? clamp((ui.H - 1280) / 6, 0, 44) : 0;
        let y = ui.T - 62 - spare;
        const cap = def.id === LAST ? 'LEGEND!' : n === 3 ? 'PERFECT HEIST!' : 'CLEAN GETAWAY!';
        h.zoom = outBack(t / 0.35); h.fit(cap, lx, y, 54, w, n === 3 ? GOLD : TXT); h.zoom = 1;
        h.fit(tr('Level {0}: {1}', def.id, tr(def.name)), lx, y - 48, 27, w, th.accent);
        // Three big stars
        y -= p ? 176 : 190;
        if (n === 3 && t > revealed) party(h, lx, y, p ? 330 : 300, ui.reduced ? 0 : ui.t, GOLD);
        for (let i = 0; i < 3; i++) {
            // Collected stars fill from the left; the middle one is the biggest.
            const at = STARS_AT[i], on = i < n, k = clamp((t - at) / 0.38, 0, 1), sx = lx + (i - 1) * 164, sy = y + (i === 1 ? 24 : 0), sr = i === 1 ? 86 : 68, ang = (i - 1) * -0.16;
            star(h, sx, sy, sr, false, 1, ang);
            if (on && k > 0) { const e = outBack(k); star(h, sx, sy, sr * (2 - e), true, Math.min(1, k * 2.5), ang + (1 - k) * 1.4); const u = clamp((t - at - 0.2) / 0.5, 0, 1); if (u > 0 && u < 1) { h.ring(sx, sy, sr + u * 60, 6 * (1 - u) + 1, '#ffeaa0', 1 - u); for (let q = 0; q < 8; q++) { const a = (q * Math.PI) / 4, d = sr + u * 70; h.circle(sx + Math.cos(a) * d, sy + Math.sin(a) * d, 7 * (1 - u), '#ffffff', 1 - u); } } }
            if (on && this.rung <= i && t >= at + 0.12) { this.rung = i + 1; m.snd.play('star'); ui.buzz(20); }
        }
        if (n === 3 && t > revealed && !ui.reduced) confetti(m.pop, ui.W, ui.H, t - revealed);
        // Goals
        y -= p ? 106 : 118;
        const gh = 186;
        ui.panel(h, lx - w / 2, y - gh, w, gh, LINE);
        const rows: [string, string, boolean][] = [['door', 'Finish the level', true], [GOAL_ICON[def.goals[0]], goalText(def.goals[0], def), f.goals[0]], [GOAL_ICON[def.goals[1]], goalText(def.goals[1], def), f.goals[1]]];
        rows.forEach((q, i) => { const on = q[2] && t > STARS_AT[i] - 0.05; goalRow(m, h, q[0], q[1], on, lx - w / 2 + 8, y - 36 - i * 57, w - 12); });
        if (p) y -= gh + 18 + spare * 0.5; else y = ui.T - 60;
        // Numbers count up
        const c = outCubic((t - 0.4) / 1.1), tw = (w - 28) / 3, bh = 124;
        const tiles: [string, string, string, string][] = [['clock', 'Time', clock(f.time * c), '#7fc8ff'], ['bag', 'Loot', money(f.loot * c), GOLD], ['spark', 'Style', String(Math.round(f.style * c)), '#ff9ad0']];
        tiles.forEach((q, i) => { const x = rx - w / 2 + i * (tw + 14), a = outCubic((t - 0.25 - i * 0.1) / 0.35), yy = y - bh - (1 - a) * 30; h.round(x, yy, tw, bh, 20, PANEL, 0.95 * a); h.frame(x, yy, tw, bh, 20, 2, LINE, a); m.icon(h, q[0], x + 34, yy + bh - 34, 0.85, q[3], a); h.fit(q[1], x + 62, yy + bh - 34, 23, tw - 72, DIM, 0, a); h.fit(q[2], x + tw / 2, yy + 42, 38, tw - 20, TXT, 1, a); });
        y -= bh + 14;
        const line = r.best && r.old ? tr('New best time! Before: {0}', clock(r.old)) : r.old ? tr('Best time: {0}', clock(Math.min(r.old, f.time))) : '';
        const fact = clamp((t - 1.3) * 3, 0, 1);
        h.round(rx - w / 2, y - 66, w, 66, 20, '#2a2148', 0.95); h.fit(tr('Reputation: +{0}', r.rep), rx - w / 2 + 26, y - 33, 28, line ? w * 0.42 : w - 40, LILAC, 0); if (line) h.fit(line, rx + w / 2 - 22, y - 33, 24, w * 0.5, r.best ? MINT : DIM, 2, fact);
        // Buttons
        const foot = p ? ui.B + 176 + spare : ui.B + 200, last = def.id === LAST;
        if (this.wrapped && t > revealed) { this.celebrate(m, dt); return; }
        if (t < revealed && (ui.tap || ui.ok) && ui.st > 0.3) { this.skip = revealed - ui.st; ui.tap = null; ui.ok = false; }
        if (t < 0.6) return;
        if (ui.button(h, last ? 'TO THE MAP' : 'NEXT LEVEL', rx, foot, Math.min(w, 540), 108, GOLD, true, 40, last ? 'map' : 'play', true)) { if (last) m.leaveResult(() => m.toMap()); else m.nextLevel(); return; }
        const half = Math.min(w, 540) / 2 - 9;
        if (ui.button(h, 'PLAY AGAIN', rx - half / 2 - 9, foot - 112, half, 82, STEEL, true, 27, 'retry')) { m.startLevel(def.id); return; }
        if (ui.button(h, 'MAP', rx + half / 2 + 9, foot - 112, half, 82, STEEL, true, 27, 'map')) { m.leaveResult(() => m.toMap()); return; }
    }

    private at = 0; private seen = -1;
    /** One new thing at a time, on top of the result. */
    private celebrate(m: Main, dt: number) {
        const { ui, pop: g, save: s } = m, u = this.cards[this.card];
        if (this.seen !== this.card) { this.seen = this.card; this.at = 0; m.snd.play('unlockbig'); ui.buzz(40); }
        this.at += dt; ui.busy = true;
        const k = outBack(this.at / 0.4), w = Math.min(600, ui.R - ui.L - 60), hh = ui.portrait ? 640 : 560, y = -hh / 2, wear = u.kind === 'outfit';
        const info = u.kind === 'perk' ? PERKS[u.id] : u.kind === 'gadget' ? GADGETS[u.id] : u.kind === 'outfit' ? OUTFITS.filter((o) => o.id === u.id)[0] : { name: u.kind === 'perkSlot' ? 'One more trick slot' : 'One more gadget slot', color: GOLD };
        g.rect(-ui.W / 2, -ui.H / 2, ui.W, ui.H, INK, 0.86 * clamp(this.at * 5, 0, 1));
        party(g, 0, 60, Math.max(ui.W, ui.H) * 0.7, ui.reduced ? 0 : ui.t, info.color);
        g.round(-w / 2, y - (1 - k) * 80, w, hh, 30, PANEL, 0.97); g.frame(-w / 2, y - (1 - k) * 80, w, hh, 30, 4, info.color);
        const top = y + hh;
        g.fit({ perk: 'NEW TRICK', gadget: 'NEW GADGET', perkSlot: 'MORE ROOM', gadgetSlot: 'MORE ROOM', outfit: 'NEW OUTFIT' }[u.kind], 0, top - 52, 30, w - 60, DIM);
        const cy = top - 170, sc = k * (1 + 0.03 * Math.sin(ui.t * 3));
        g.circle(0, cy, 88 * sc, info.color, 0.14);
        if (u.kind === 'perk') perkIcon(g, u.id as PerkId, 0, cy, 72 * sc); else if (u.kind === 'gadget') { g.circle(0, cy, 72 * sc, '#14172a'); gadgetIcon(g, u.id as GadgetId, 0, cy, 2.2 * sc); } else if (wear) thiefArt(g, 0, cy, Math.PI / 2 + Math.sin(ui.t) * 0.4, 3 * sc, u.id, ui.t * 4, ui.t); else icon(g, u.kind === 'perkSlot' ? 'spark' : 'bag', 0, cy, 2.6 * sc, GOLD);
        g.fit(info.name, 0, top - 292, 40, w - 60, info.color);
        const text = u.kind === 'perk' ? PERKS[u.id].blurb : u.kind === 'gadget' ? GADGETS[u.id].blurb : wear ? tr('For collecting {0} stars.', OUTFITS.filter((o) => o.id === u.id)[0].stars) : 'You can take more with you on every level.';
        g.para(text, 0, top - 326, 28, w - 80, 110, TXT);
        if (u.worn) g.fit('Already in your bag for the next level.', 0, y + 144, 23, w - 60, MINT);
        const done = () => { this.card++; if (this.card >= this.cards.length) this.seen = -1; store(s); };
        if (wear) {
            if (ui.button(g, 'WEAR IT', w / 4 - 8, y + 74, w / 2 - 34, 88, GOLD, true, 30, 'hanger', true)) { s.outfit = u.id; done(); return; }
            if (ui.button(g, 'LATER', -w / 4 + 8, y + 74, w / 2 - 34, 88, STEEL, true, 30)) done();
        } else if (ui.button(g, 'GREAT!', 0, y + 74, w - 80, 92, GOLD, true, 34, 'check', true)) done();
        else if (this.at > 0.5 && ui.tap) { ui.tap = null; done(); }
    }
}

const BY: Partial<Record<EnemyId, string>> = {
    dog: 'Dogs follow your scent. Crawling through a vent cuts the trail.', detective: 'Detectives check hiding spots. Slip away before they get close.', fox: 'Fox checks every hiding spot. Do not trust the closets, keep moving.', swat: 'A taser needs a moment to charge. Get behind a wall or dash.', sniper: 'The red beam sweeps back and forth. Wait until it passes, then cross.',
    drone: 'Drones fear EMP, and walls block their view too.', robot: 'Robots see in the dark, but an EMP switches them off.', fbi: 'FBI agents see in the dark. Hide behind walls, not in shadows.', riot: 'The shield only covers the front. Circle around it.', captain: 'Guards near the captain are sharper. Take the captain out first.', sarge: 'Brick is charging? Step aside and let the wall do the work.', handler: 'The longer you stay, the more dogs arrive. Plan a short route.',
    commander: 'When a flashbang flies, get behind a wall.', overseer: 'When the big robot scans, stay behind cover. An EMP stops it for a while.', director: 'The Director sees through every camera. Stay out of the picture.', kane: 'Kane always has a rough idea where you are. Never stay in one place.',
};
const TIPS = ['Push the stick gently. Running makes noise.', 'Watch their route for a moment before you move.', 'Being chased? Dash around a corner and hide.', 'Throw a coin to send guards the other way.', 'Every dark room is a friend. Turn off the lights.'];
/** The most useful thing to say about this failure. */
export function failHint(f: Facts, tries: number): string {
    if (tries % 2 && f.by && BY[f.by]) return BY[f.by]!;
    if (f.alarms > 0 && tries % 3 !== 2) return 'After an alarm, hide and wait until it is over.';
    if (f.lit && tries % 3 === 0) return 'You were caught in the light. Look for switches and dark corners.';
    if (f.by && BY[f.by]) return BY[f.by]!;
    return TIPS[tries % TIPS.length];
}

export function drawFail(m: Main) {
    const { ui, pop: g, save: s } = m, f = m.facts!, def = m.lvl!, p = ui.portrait, k = outCubic(ui.st / 0.25), tries = s.fails[def.id] || 1, skip = canSkip(s, def.id);
    ui.busy = ui.st < 0.6;
    g.rect(-ui.W / 2, -ui.H / 2, ui.W, ui.H, INK, 0.72 * k);
    const w = Math.min(640, ui.R - ui.L - 40), hh = 560 + (skip ? 96 : 0), y = Math.max(ui.B + 16, -hh / 2 - (p ? 40 : 0)) - (1 - k) * 60, top = y + hh;
    g.round(-w / 2, y - 8, w, hh, 30, '#05060d', 0.6); g.round(-w / 2, y, w, hh, 30, PANEL, 0.98); g.frame(-w / 2, y, w, hh, 30, 3, mix(RED, PANEL, 0.3));
    g.fit(f.bagged ? 'SO CLOSE!' : tries % 3 === 2 ? 'NOT TODAY!' : 'BUSTED!', 0, top - 58, 58, w - 60, RED);
    g.fit(f.bagged ? 'You already had the prize!' : tr('Level {0}: {1}', def.id, tr(def.name)), 0, top - 112, 27, w - 60, TXT);
    // Hint
    const by = f.by, hy = top - 290;
    g.round(-w / 2 + 24, hy, w - 48, 146, 22, '#0f1224', 0.95);
    if (by) { g.circle(-w / 2 + 92, hy + 73, 46, mix(LAW[by], '#0b0d1c', 0.72)); enemyArt(g, by, -w / 2 + 92, hy + 73, Math.PI / 2, 1.35, ui.t); } else m.icon(g, 'bulb', -w / 2 + 92, hy + 73, 1.9, GOLD);
    g.fit(by ? tr('Caught by: {0}', tr(ENEMIES[by].name)) : 'Tip', -w / 2 + 156, hy + 116, 24, w - 200, by ? LAW[by] : GOLD, 0);
    g.para(failHint(f, tries), -w / 2 + 156, hy + 96, 26, w - 200, 88, TXT, 0);
    if (ui.button(g, 'TRY AGAIN', 0, top - 360, w - 60, 112, GOLD, true, 42, 'retry', true)) { m.startLevel(def.id); return; }
    const by2 = top - 478, half = (w - 78) / 2;
    if (ui.button(g, 'CHANGE GEAR', -half / 2 - 9, by2, half, 82, STEEL, true, 26, 'bag')) { m.sel = def.id; m.closeWorld(); m.go('card'); return; }
    if (ui.button(g, 'MAP', half / 2 + 9, by2, half, 82, STEEL, true, 26, 'map') || ui.back) { m.closeWorld(); m.toMap(); return; }
    if (skip && ui.button(g, 'Skip this level for now', 0, by2 - 96, w - 60, 78, LILAC, true, 26, 'skip')) { m.closeWorld(); m.skip(def.id); }
}
