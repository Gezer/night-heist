// Hideout with upgrades and outfits, badges and statistics, the guide.
import { ENEMIES, EnemyId, UPGRADES, UPGRADE_IDS } from '../data';
import { mix } from '../draw';
import { tr } from '../i18n';
import type { Main } from '../Main';
import { store } from '../save';
import { clamp, money } from '../util';
import { LAW, enemyArt, thiefArt } from './art';
import { star } from './icons';
import { BLUE, DIM, GOLD, Kit, LILAC, LINE, MINT, PANEL, PINK, RED, Scroller, TXT } from './kit';
import { BADGES, LAST, OUTFITS, hasOutfit, award, finished, totalStars } from './progress';

const roll = new Scroller();
let rollOf = '';

/** Rows of a scrolling list between the header and the bottom edge; only visible ones are drawn. */
function list(m: Main, dt: number, n: number, cols: number, rowH: number, top: number, maxW: number, cell: (i: number, x: number, y: number, w: number, h: number) => void) {
    const ui = m.ui, gap = 14, w = Math.min(maxW, (ui.R - ui.L - 40 - gap * (cols - 1)) / cols), rows = Math.ceil(n / cols), all = rows * (rowH + gap), low = ui.B + 12, max = Math.max(0, all - (top - low) + 20);
    if (rollOf !== m.scr) { rollOf = m.scr; roll.at = roll.v = 0; roll.goal = null; }
    roll.step(ui, dt, ui.dy, max);
    const x0 = -(w * cols + gap * (cols - 1)) / 2;
    for (let i = 0; i < n; i++) { const y = top - 10 + roll.at - (Math.floor(i / cols) + 1) * (rowH + gap) + gap; if (y > top || y + rowH < -ui.H / 2) continue; cell(i, x0 + (i % cols) * (w + gap), y, w, rowH); }
    if (max > 0) { const vis = top - low, bh = Math.max(60, (vis * vis) / (all + 20)); m.hud.round(ui.R - 12, top - bh - clamp(roll.at / max, 0, 1) * (vis - bh), 6, bh, 3, '#ffffff', 0.25); }
}
/** Covers what scrolls under the title. */
function lid(m: Main, title: string, bottom: number, sub = ''): boolean { const { ui, pop: o } = m; o.rect(-ui.W / 2, bottom, ui.W, ui.H / 2 - bottom, '#0e1020', 0.98); for (let i = 0; i < 4; i++) o.rect(-ui.W / 2, bottom - 6 - i * 6, ui.W, 6, '#0e1020', 0.7 - i * 0.18); return ui.header(o, title, sub); }
const TABW = (ui: Kit) => Math.min(600, ui.R - ui.L - 40);

export function drawHideout(m: Main) {
    const { ui, hud: h, save: s } = m, p = ui.portrait;
    m.back.draw(ui, 0.64);
    if (ui.header(h, 'THE HIDEOUT')) { m.go('title'); return; }
    const ty = ui.T - (p ? 150 : 138);
    if (ui.tabs(h, ['UPGRADES', 'OUTFITS'], 0, ty, TABW(ui)) === 1) { m.go('outfits'); return; }
    h.round(-150, ty - 98, 300, 48, 18, '#2a2148', 0.95); h.fit(tr('Reputation: {0}', s.rep), 0, ty - 74, 27, 280, LILAC);
    ui.grid(UPGRADE_IDS.length, p ? 2 : 3, ty - 112, ui.B + 24, p ? 330 : 420, p ? 290 : 210, 16).forEach((c, i) => {
        const id = UPGRADE_IDS[i], u = UPGRADES[id], lv = s.up[id], cost = u.cost[lv], full = lv >= u.max, can = !full && s.rep >= cost, cx = c.x + c.w / 2, top = c.y + c.h;
        ui.panel(h, c.x, c.y, c.w, c.h, can ? GOLD : full ? mix(MINT, PANEL, 0.4) : LINE);
        m.icon(h, { vest: 'shield', wallet: 'coin', kit: 'bag', choice: 'eye', shoes: 'shoe', rep: 'star' }[id], c.x + 40, top - 42, 0.95, full ? MINT : GOLD);
        h.fit(u.name, c.x + 72, top - 42, 28, c.w - 88, TXT, 0);
        h.para(u.blurb, cx, top - 72, 23, c.w - 30, c.h - 172, DIM);
        for (let k = 0; k < u.max; k++) { h.circle(cx + (k - (u.max - 1) / 2) * 28, c.y + 86, 9, '#0b0d1a'); h.circle(cx + (k - (u.max - 1) / 2) * 28, c.y + 86, 7, k < lv ? GOLD : '#3a3f5c'); }
        if (full) h.fit('MAXED', cx, c.y + 40, 25, c.w - 40, MINT);
        else if (ui.button(h, tr('{0} REP', cost), cx, c.y + 40, c.w - 50, 54, GOLD, can, 24)) { s.rep -= cost; s.up[id]++; m.snd.play('buy'); m.badges(award(s, null, 0)); store(s); }
    });
}

export function drawOutfits(m: Main) {
    const { ui, hud: h, save: s } = m, p = ui.portrait, have = totalStars(s);
    m.back.draw(ui, 0.64);
    if (ui.header(h, 'THE HIDEOUT')) { m.go('title'); return; }
    const ty = ui.T - (p ? 150 : 138);
    if (ui.tabs(h, ['UPGRADES', 'OUTFITS'], 1, ty, TABW(ui)) === 0) { m.go('hideout'); return; }
    star(h, 40, ty - 76, 17, true); h.text(String(have), 14, ty - 77, 30, GOLD, 2);
    ui.grid(OUTFITS.length, p ? 2 : 4, ty - 108, ui.B + 24, p ? 330 : 350, 280, 16).forEach((c, i) => {
        const o = OUTFITS[i], open = hasOutfit(s, o), on = s.outfit === o.id, cx = c.x + c.w / 2, top = c.y + c.h, r = Math.min(74, c.h * 0.3), cy = top - r - 18, down = ui.pressed(c.x, c.y, c.w, c.h);
        ui.panel(h, c.x, c.y, c.w, c.h, on ? GOLD : open ? mix(o.color, PANEL, 0.45) : LINE, down ? '#262c4e' : PANEL);
        h.circle(cx, cy, r, mix(o.color, '#0b0d1c', 0.78)); h.circle(cx, cy, r * 0.8, mix(o.color, '#0b0d1c', 0.68));
        thiefArt(h, cx, cy, Math.PI / 2 + Math.sin(ui.t * 0.8 + i) * 0.5, r / 34, o.id, on ? ui.t * 6 : 0, ui.t);
        if (!open) h.circle(cx, cy, r, '#0b0d1c', 0.55);
        h.fit(o.name, cx, c.y + 72, 26, c.w - 24, open ? TXT : DIM);
        if (open) h.fit(on ? 'WEARING' : 'TAP TO WEAR', cx, c.y + 34, 22, c.w - 24, on ? GOLD : MINT); else { m.icon(h, 'lock', cx, cy, 1.2, '#c8cce8'); star(h, cx + 24, c.y + 35, 13, true); h.text(String(o.stars), cx + 4, c.y + 34, 25, GOLD, 2); }
        if (ui.hot(c.x, c.y, c.w, c.h)) { if (open) { s.outfit = o.id; store(s); m.snd.play('hide'); ui.buzz(10); } else { m.snd.play('deny'); m.note(tr('Stars still needed: {0}', o.stars - have)); } }
    });
}

export function drawBadges(m: Main, dt: number) {
    const { ui, hud: h, pop: o, save: s } = m, p = ui.portrait, top = ui.T - (p ? 196 : 182), got = BADGES.filter((b) => s.badges[b.id]).length;
    m.back.draw(ui, 0.7);
    // Earned ones first
    const order = BADGES.slice().sort((a, b) => (s.badges[b.id] ? 1 : 0) - (s.badges[a.id] ? 1 : 0));
    list(m, dt, order.length, p ? 1 : 2, 118, top, p ? 664 : 640, (i, x, y, w, rh) => {
        const b = order[i], on = !!s.badges[b.id], fresh = on && !s.hints['b:' + b.id];
        h.round(x, y, w, rh, 20, on ? '#232848' : PANEL, 0.95); h.frame(x, y, w, rh, 20, fresh ? 4 : 2, fresh ? GOLD : on ? mix(b.color, PANEL, 0.4) : LINE, 0.9);
        h.circle(x + 62, y + rh / 2, 43, on ? mix(b.color, '#0b0d1c', 0.66) : '#14172a'); h.ring(x + 62, y + rh / 2, 41, 3.5, on ? b.color : '#3a3f5c');
        m.icon(h, on ? b.icon : 'lock', x + 62, y + rh / 2, on ? 1.2 : 0.9, on ? b.color : '#6a70a0');
        const bar = !on && b.have && b.need! > 1, tx = x + 122, tw = w - 142;
        h.fit(b.name, tx, y + rh - 32, 28, tw, on ? TXT : '#c4c9e6', 0);
        h.para(b.blurb, tx, y + rh - 50, 22, tw, bar ? 32 : 60, DIM, 0);
        if (bar) { const v = Math.min(b.need!, b.have!(s)), k = v / b.need!, bw = tw - 140; h.round(tx, y + 15, bw, 14, 7, '#0b0d1a'); if (k > 0.02) h.round(tx, y + 15, Math.max(14, bw * k), 14, 7, b.color); h.fit(b.id === 'rich' ? money(v) : `${v}/${b.need}`, x + w - 20, y + 22, 21, 128, TXT, 2); }
    });
    if (lid(m, 'BADGES', top, tr('Earned: {0}/{1}', got, BADGES.length))) { leave(m); m.go('title'); return; }
    if (ui.tabs(o, ['BADGES', 'STATISTICS'], 0, top + 36, TABW(ui)) === 1) { leave(m); m.go('stats'); }
}
function leave(m: Main) { for (const b of BADGES) if (m.save.badges[b.id]) m.save.hints['b:' + b.id] = true; store(m.save); }

export function drawStats(m: Main, dt: number) {
    const { ui, hud: h, pop: o, save: s } = m, a = s.stats, p = ui.portrait, top = ui.T - (p ? 196 : 182), hr = Math.floor(a.seconds / 3600), mn = Math.floor(a.seconds / 60) % 60;
    m.back.draw(ui, 0.7);
    let done = 0; for (let i = 1; i <= LAST; i++) if (finished(s, i)) done++;
    const rows: [string, string, string, string][] = [
        ['map', 'Levels finished', `${done}/${LAST}`, GOLD], ['star', 'Stars', `${totalStars(s)}/${LAST * 3}`, GOLD], ['clock', 'Time on the job', `${hr}:${('0' + mn).slice(-2)}`, BLUE], ['door', 'Heists completed', String(a.heists), MINT], ['ghost', 'Heists without being seen', String(a.unseen), '#d8e6ff'], ['lock', 'Times caught', String(a.busted), RED], ['coin', 'Total stolen', money(a.loot), GOLD],
        ['zzz', 'Guards knocked out', String(a.kos), LILAC], ['eye', 'Times spotted', String(a.spotted), '#ffb454'], ['bell', 'Alarms set off', String(a.alarms), RED], ['bolt', 'Gadgets used', String(a.gadgets), BLUE], ['spark', 'Stylish moves', String(a.moves), PINK], ['moon', 'Night runs won', String(s.wins), LILAC], ['trophy', 'Best night haul', money(s.best), GOLD],
    ];
    list(m, dt, rows.length, p ? 1 : 2, 76, top, p ? 664 : 640, (i, x, y, w, rh) => { const r = rows[i]; h.round(x, y, w, rh, 18, PANEL, 0.95); m.icon(h, r[0], x + 44, y + rh / 2, 0.95, r[3]); h.fit(r[1], x + 82, y + rh / 2, 27, w - 290, TXT, 0); h.fit(r[2], x + w - 24, y + rh / 2, 31, 190, r[3], 2); });
    if (lid(m, 'STATISTICS', top)) { m.go('title'); return; }
    if (ui.tabs(o, ['BADGES', 'STATISTICS'], 1, top + 36, TABW(ui)) === 0) m.go('badges');
}

const HOW: [string, string, string, string][] = [
    ['run', MINT, 'Move', 'Drag one thumb anywhere on the left. A gentle push sneaks silently, a full push runs and makes noise.'],
    ['eye', RED, 'Light cones', 'Stay out of them. You are much harder to see in dark rooms, so flip the light switches.'],
    ['hand', GOLD, 'Big button', 'Tap to hide, crawl through vents or knock out a guard from behind. Hold to pick locks, hack and crack safes.'],
    ['dial', '#ffd76a', 'Perfect crack', 'While you hold, a needle goes round. Let go inside the gold zone: the work jumps ahead and finishes by itself.'],
    ['dash', BLUE, 'Dash', 'A quick burst. You cannot be grabbed or tased while dashing.'],
    ['bag', LILAC, 'Gadget', 'Coins distract, smoke breaks a chase, EMP kills cameras. Tap a small button to swap gadgets.'],
    ['star', GOLD, 'Stars', 'Finishing a level is one star. Each level has two more goals, and you can come back for them any time.'],
    ['door', PINK, 'The way out', 'Steal the prize, then get back to the green van. Lose all hearts and you are busted.'],
];
export function drawHelp(m: Main, dt: number) {
    const { ui, hud: h, pop: o } = m, p = ui.portrait, top = ui.T - (p ? 196 : 182);
    m.back.draw(ui, 0.7);
    list(m, dt, HOW.length, p ? 1 : 2, 164, top, p ? 664 : 640, (i, x, y, w, rh) => { const r = HOW[i]; h.round(x, y, w, rh, 20, PANEL, 0.95); h.circle(x + 60, y + rh / 2, 40, mix(r[1], '#0b0d1c', 0.72)); m.icon(h, r[0], x + 60, y + rh / 2, 1.15, r[1]); h.fit(r[2], x + 118, y + rh - 34, 29, w - 136, r[1], 0); h.para(r[3], x + 118, y + rh - 54, 24, w - 136, rh - 64, TXT, 0); });
    if (lid(m, 'HOW TO BE A THIEF', top)) { m.go('title'); return; }
    if (ui.tabs(o, ['HOW TO', 'THE LAW'], 0, top + 36, TABW(ui)) === 1) m.go('cops');
}

const LAWS = Object.keys(ENEMIES) as EnemyId[];
export function drawCops(m: Main, dt: number) {
    const { ui, hud: h, pop: o, save: s } = m, p = ui.portrait, top = ui.T - (p ? 196 : 182), met = LAWS.filter((e) => s.met[e]).length;
    m.back.draw(ui, 0.7);
    const order = LAWS.slice().sort((a, b) => (ENEMIES[a].boss ? 1 : 0) - (ENEMIES[b].boss ? 1 : 0));
    list(m, dt, order.length, p ? 1 : 2, 126, top, p ? 664 : 640, (i, x, y, w, rh) => {
        const id = order[i], d = ENEMIES[id], on = !!s.met[id], c = LAW[id], cy = y + rh / 2;
        h.round(x, y, w, rh, 20, PANEL, 0.95); h.frame(x, y, w, rh, 20, 2, on ? mix(c, PANEL, 0.4) : LINE, 0.9);
        h.circle(x + 66, cy, 48, on ? mix(c, '#0b0d1c', 0.74) : '#14172a');
        if (on) enemyArt(h, id, x + 66, cy, Math.PI / 2 + Math.sin(ui.t + i) * 0.35, 1.5, ui.t); else h.text('?', x + 66, cy, 46, '#5a6088');
        const tx = x + 130, tw = w - 150;
        h.fit(on ? d.name : 'Not met yet', tx, y + rh - 34, 28, d.boss ? tw - 90 : tw, on ? c : '#8a90b8', 0);
        if (d.boss) { h.round(x + w - 92, y + rh - 50, 76, 32, 12, on ? '#5a1c30' : '#1c2038'); h.fit('BOSS', x + w - 54, y + rh - 34, 22, 70, on ? '#ff9aa4' : DIM); }
        h.para(on ? d.blurb : 'You will know when you see them.', tx, y + rh - 54, 24, tw, rh - 62, on ? TXT : '#7a80a8', 0);
    });
    if (lid(m, 'KNOW YOUR ENEMY', top, tr('Met: {0}/{1}', met, LAWS.length))) { m.go('title'); return; }
    if (ui.tabs(o, ['HOW TO', 'THE LAW'], 1, top + 36, TABW(ui)) === 0) m.go('help');
}
