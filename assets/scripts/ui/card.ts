// The level card and the loadout picker.
import { CHAPTERS, EnemyId, ENEMIES, GADGETS, GADGET_CHARGES, GADGET_UNLOCK, GadgetId, LevelDef, MODS, Objective, PERKS, PERK_UNLOCK, PerkId, STAR_GOALS, StarGoal, gadgetSlots, perkSlots, themeOf } from '../data';
import { mix } from '../draw';
import { tr } from '../i18n';
import { levelById } from '../levels';
import { clamp } from '../util';
import type { Main } from '../Main';
import { store } from '../save';
import { LAW, enemyArt, landmark } from './art';
import { GOAL_ICON, JOB_ICON, gadgetIcon, perkIcon, star } from './icons';
import { BLUE, DIM, GOLD, INK, LILAC, LINE, MINT, PANEL, PINK, RED, STEEL, TXT, outBack, outCubic } from './kit';
import { GADGETS_BY_LEVEL, PERKS_BY_LEVEL, canSkip, doneCount, hasChoice, hasGadget, hasPerk, isBoss, loadoutOf } from './progress';
import { Pen } from './pen';

export const JOB_TEXT: Record<Objective, string> = { safe: 'Crack the safe', artifacts: 'Steal 3 artifacts', hack: 'Hack the vault', pickpocket: 'Pickpocket the vault key', heavy: 'Carry out the heavy loot', rescue: 'Free a friend', drill: 'Drill the safe open' };
export const goalText = (g: StarGoal, def: LevelDef) => (g === 'fast' ? tr(STAR_GOALS.fast.name, def.par) : STAR_GOALS[g].name);
export const clock = (t: number) => { const s = Math.floor(t); return `${Math.floor(s / 60)}:${('0' + (s % 60)).slice(-2)}`; };

/** Goal rows with their stars, used by the card and the result. */
export function goalRow(m: Main, g: Pen, ic: string, text: string, on: boolean, x: number, y: number, w: number, k = 1) {
    if (k <= 0) return;
    star(g, x + 30, y, 19 * outBack(k), on, 1, on ? (1 - Math.min(1, k)) * 2 : 0);
    m.icon(g, ic, x + 78, y, 0.86, on ? GOLD : STEEL);
    g.fit(text, x + 108, y, 27, w - 126, on ? TXT : '#c4c9e6', 0);
}

export function drawCard(m: Main) {
    const { ui, hud: h, save: s } = m, def = levelById(m.sel), th = themeOf(def.theme), p = ui.portrait, t = ui.reduced ? 0 : ui.t;
    m.back.draw(ui, 0.5, mix(th.wallFace, '#1a1030', 0.4));
    if (ui.header(h, tr('Level {0}', def.id), tr('Chapter {0}', def.chapter))) { m.go('map'); return; }
    const boss = isBoss(def.id) ? CHAPTERS[def.chapter - 1].boss[0] : null, choice = hasChoice(s) || s.load.perks.length > 0, skip = canSkip(s, def.id), got = s.stars[def.id] || 0;
    const w = Math.min(664, p ? ui.R - ui.L - 40 : (ui.R - ui.L) / 2 - 36), lx = p ? 0 : ui.L * 0.5 + 6, rx = p ? 0 : ui.R * 0.5 - 6, slide = 1 - outCubic(ui.st / 0.35);
    const foot = ui.B + (p ? 84 : 74), room = ui.T - 110 - (foot + 70);
    // Heights of the blocks, spread over the free space
    const ah = p ? Math.min(290, Math.max(150, room - 850)) : 176, ih = 164, gh = 214, kh = choice ? 158 : 0, tall = p ? ah + 118 + ih + gh + kh : 0, gap = p ? Math.max(10, Math.min(56, (room - tall) / 4)) : 14;
    let y = ui.T - 112;
    // Art, name and tip
    const cy = y - ah;
    h.circle(lx, cy + 40, ah * 0.78, th.accent, 0.07); h.circle(lx, cy + 40, ah * 0.58, th.accent, 0.09);
    if (boss) { h.circle(lx, cy + ah * 0.44, ah * 0.4, '#3a1424', 0.95); h.ring(lx, cy + ah * 0.44, ah * 0.4, 4, RED); enemyArt(h, boss, lx, cy + ah * 0.44, Math.PI / 2 + Math.sin(t * 1.2) * 0.25, ah / 62, t); for (const q of CHAPTERS[def.chapter - 1].boss.slice(1)) enemyArt(h, q, lx + ah * 0.6, cy + ah * 0.36, Math.PI / 2, ah / 90, t); } else landmark(h, def.theme, lx, cy + 6, ah / 200, t);
    y = cy - 26;
    if (boss) { const bw = Math.min(w, h.widthOf(ENEMIES[boss].name, 25) + 44); h.round(lx - bw / 2, cy - 2, bw, 40, 15, '#3a1424'); h.frame(lx - bw / 2, cy - 2, bw, 40, 15, 2.5, RED); h.fit(ENEMIES[boss].name, lx, cy + 18, 25, bw - 24, '#ffc4ca'); }
    h.fit(def.name, lx, y, 40, w, boss ? '#ff8a94' : th.accent);
    y -= 28;
    h.para(def.tip || (boss ? ENEMIES[boss].blurb : th.name), lx, y, 25, w - 30, 66, TXT);
    y -= 64 + gap;
    // The job and who guards it
    ui.panel(h, lx - w / 2, y - ih, w, ih, LINE);
    m.icon(h, JOB_ICON[def.objective], lx - w / 2 + 46, y - 42, 1.1, GOLD);
    const modded = def.mod !== 'none';
    h.fit(JOB_TEXT[def.objective], lx - w / 2 + 82, y - 42, 28, modded ? w * 0.66 - 112 : w - 110, TXT, 0);
    if (modded) { const mw = w * 0.34; h.round(lx + w / 2 - mw - 16, y - 64, mw, 44, 16, '#4a2440'); h.fit(MODS[def.mod].name, lx + w / 2 - mw / 2 - 16, y - 42, 23, mw - 20, PINK); }
    const kinds: EnemyId[] = [], many: number[] = [];
    for (const e of def.roster) { const i = kinds.indexOf(e); if (i < 0) { kinds.push(e); many.push(1); } else many[i]++; }
    const extra = [def.cams, def.lasers].filter((q) => q > 0).length, cw = Math.min(100, (w - 30) / Math.max(1, kinds.length + extra)), x0 = lx - w / 2 + 16;
    kinds.forEach((e, i) => {
        const x = x0 + cw * (i + 0.5), ey = y - ih + 52, isNew = !s.met[e], r = Math.min(36, cw * 0.4);
        h.circle(x, ey, r, mix(LAW[e], '#0b0d1c', 0.76)); h.ring(x, ey, r, 2.5, isNew ? GOLD : LAW[e], 0.9);
        enemyArt(h, e, x, ey, Math.PI / 2 + Math.sin(t * 0.9 + i) * 0.3, r / 34, t);
        if (many[i] > 1) { h.circle(x + r * 0.8, ey - r * 0.7, 17, INK); h.text('×' + many[i], x + r * 0.8, ey - r * 0.7, 23, TXT); }
        if (isNew) { h.round(x - 33, ey + r - 12, 66, 29, 11, GOLD); h.fit('NEW', x, ey + r + 2, 22, 58, '#17142a'); }
    });
    for (let i = 0; i < extra; i++) { const cam = def.cams > 0 && i === 0, n = cam ? def.cams : def.lasers, x = x0 + cw * (kinds.length + i + 0.5), ey = y - ih + 52, r = Math.min(36, cw * 0.4); h.circle(x, ey, r, '#1c2440'); h.ring(x, ey, r, 2.5, '#5a6088'); m.icon(h, cam ? 'eye' : 'laser', x, ey, 0.95, cam ? '#59e0b0' : '#ff5f7a'); if (n > 1) { h.circle(x + r * 0.8, ey - r * 0.7, 17, INK); h.text('×' + n, x + r * 0.8, ey - r * 0.7, 23, TXT); } }
    // Star goals
    y = p ? y - ih - gap : ui.T - 104;
    ui.panel(h, rx - w / 2, y - gh, w, gh, mix(GOLD, PANEL, 0.5));
    goalRow(m, h, 'door', 'Finish the level', (got & 1) > 0, rx - w / 2 + 8, y - 42, w - 12);
    def.goals.forEach((g, i) => goalRow(m, h, GOAL_ICON[g], goalText(g, def), (got & (2 << i)) > 0, rx - w / 2 + 8, y - 42 - (i + 1) * 56, w - 12));
    const best = s.times[def.id];
    if (best) h.fit(tr('Best time: {0}', clock(best)), rx + w / 2 - 20, y - gh + 24, 22, w * 0.5, MINT, 2); 
    y -= gh + gap;
    if (choice) {
        const load = loadoutOf(s), n = doneCount(s), ps = perkSlots(n), gs = gadgetSlots(n), cells = ps + gs, sp = Math.min(96, (w - 60) / cells), top = y, x1 = rx - w / 2 + 16, down = ui.pressed(rx - w / 2, y - kh, w, kh);
        ui.panel(h, rx - w / 2, y - kh, w, kh, down ? GOLD : LINE, down ? '#232845' : PANEL);
        h.fit('Your gear', rx - w / 2 + 22, top - 32, 25, w * 0.4, TXT, 0);
        h.round(rx + w / 2 - 158, top - 54, 142, 44, 15, '#31385f'); h.fit('CHANGE', rx + w / 2 - 87, top - 32, 22, 120, GOLD);
        const sy = y - kh + 54, r = Math.min(38, sp * 0.43);
        for (let i = 0; i < ps; i++) { const x = x1 + sp * (i + 0.5); if (load.perks[i]) perkIcon(h, load.perks[i], x, sy, r); else empty(m, h, x, sy, r); }
        for (let i = 0; i < gs; i++) { const x = x1 + sp * (ps + i + 0.5) + 24; if (load.gadgets[i]) gadgetCell(h, load.gadgets[i], x, sy, r, true); else empty(m, h, x, sy, r); }
        if (ps) h.rect(x1 + sp * ps + 11, sy - 32, 2, 64, LINE);
        if (ui.hot(rx - w / 2, y - kh, w, kh)) { m.snd.play('page'); m.go('loadout'); return; }
    }
    const bw = Math.min(w, 560), sk = skip ? 200 : 0;
    if (skip && ui.button(h, 'SKIP LEVEL', rx + bw / 2 - 90, foot, 190, 84, STEEL, true, 24, 'skip')) { m.skip(def.id); return; }
    if (ui.button(h, 'START', rx - sk / 2, foot - slide * 30, bw - sk, 100, boss ? RED : GOLD, true, 40, 'play', true)) m.startLevel(def.id);
}

function empty(m: Main, h: Pen, x: number, y: number, r: number) { h.circle(x, y, r, '#0e1020'); h.ring(x, y, r - 1, 2.5, '#5a6088', 0.8); m.icon(h, 'plus', x, y, 0.75, '#8a90b8'); }
function gadgetCell(h: Pen, id: GadgetId, x: number, y: number, r: number, on: boolean, a = 1) { const c = GADGETS[id].color; h.round(x - r, y - r, r * 2, r * 2, r * 0.42, mix(c, '#0b0d1c', 0.76), a); h.frame(x - r, y - r, r * 2, r * 2, r * 0.42, 2.5, on ? c : '#5a6088', a); gadgetIcon(h, id, x, y, r / 32, a); }

/** Full-screen picker: a tap puts something on or takes it off. */
export function drawLoadout(m: Main) {
    const { ui, hud: h, save: s } = m, p = ui.portrait, n = doneCount(s), ps = perkSlots(n), gs = gadgetSlots(n), load = loadoutOf(s);
    m.back.draw(ui, 0.76);
    if (ui.header(h, 'Your gear')) { m.go('card'); return; }
    const w = p ? ui.R - ui.L - 36 : 0, foot = ui.B + 66;
    const about = m.look, isPerk = about && about in PERKS && m.lookKind === 'perk';
    // Tricks: 24 medals; gadgets: 8 tiles
    const colP = 6, cellP = p ? w / 6 : Math.min(104, (ui.R - ui.L) * 0.53 / 6), topP = ui.T - (p ? 176 : 158), rowP = p ? clamp((topP - foot - 292) / 6, 96, 142) : 104, leftP = p ? ui.L + 18 : ui.L + 26;
    h.fit(tr('Tricks: {0}/{1}', load.perks.length, ps), leftP + 6, topP + 32, 28, 320, LILAC, 0);
    PERKS_BY_LEVEL.forEach((id, i) => {
        const x = leftP + cellP * ((i % colP) + 0.5), y = topP - 42 - Math.floor(i / colP) * rowP, open = hasPerk(s, id), on = load.perks.indexOf(id) >= 0, r = Math.min(38, cellP * 0.42), pick = m.look === id && m.lookKind === 'perk';
        if (pick) h.circle(x, y, r + 8, '#ffffff', 0.2);
        if (on) { h.circle(x, y, r + 7, GOLD); h.circle(x, y, r + 3, '#14172a'); }
        if (open) perkIcon(h, id, x, y, r, on || pick ? 1 : 0.85); else { h.circle(x, y, r, '#151830'); h.ring(x, y, r - 1, 2, '#39406a'); m.icon(h, 'lock', x, y + 9, 0.6, '#6a70a0'); h.text(String(PERK_UNLOCK[id]), x, y - 17, 21, '#9aa0c8'); }
        if (on) { h.circle(x + r * 0.72, y - r * 0.72, 14, GOLD); m.icon(h, 'check', x + r * 0.72, y - r * 0.72, 0.42, '#17142a'); }
        if (ui.hot(x - cellP / 2, y - rowP / 2, cellP, rowP)) tap(m, 'perk', id, open, on, load.perks as string[], ps);
    });
    const gridH = 4 * rowP, colG = 4, cellG = p ? w / 4 : Math.min(140, (ui.R - ui.L) * 0.42 / 4), rowG = p ? rowP : 104, topG = p ? topP - gridH - 62 : topP, leftG = p ? leftP : ui.R - 26 - cellG * 4;
    h.fit(tr('Gadgets: {0}/{1}', load.gadgets.length, gs), leftG + 6, topG + 32, 28, 320, BLUE, 0);
    GADGETS_BY_LEVEL.forEach((id, i) => {
        const x = leftG + cellG * ((i % colG) + 0.5), y = topG - 42 - Math.floor(i / colG) * rowG, open = hasGadget(s, id), on = load.gadgets.indexOf(id) >= 0, r = 39;
        if (on) h.round(x - r - 6, y - r - 6, r * 2 + 12, r * 2 + 12, 22, GOLD); else if (m.look === id && m.lookKind === 'gadget') h.round(x - r - 7, y - r - 7, r * 2 + 14, r * 2 + 14, 22, '#ffffff', 0.2);
        if (open) { h.round(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4, 18, '#14172a'); gadgetCell(h, id, x, y, r, true); const q = GADGET_CHARGES[id] + (id === 'coin' || id === 'smoke' ? s.up.kit : 0) + (load.perks.indexOf('pockets') >= 0 ? 1 : 0); h.circle(x + r * 0.8, y + r * 0.8, 18, INK); h.text('×' + q, x + r * 0.8, y + r * 0.8, 23, TXT); } else { h.round(x - r, y - r, r * 2, r * 2, 16, '#151830'); h.frame(x - r, y - r, r * 2, r * 2, 16, 2, '#39406a'); m.icon(h, 'lock', x, y + 9, 0.6, '#6a70a0'); h.text(String(GADGET_UNLOCK[id]), x, y - 17, 21, '#9aa0c8'); }
        if (on) { h.circle(x + r * 0.8, y - r * 0.8, 14, GOLD); m.icon(h, 'check', x + r * 0.8, y - r * 0.8, 0.42, '#17142a'); }
        if (ui.hot(x - cellG / 2, y - rowG / 2, cellG, rowG)) tap(m, 'gadget', id, open, on, load.gadgets as string[], gs);
    });
    // What it does
    const dw = p ? w : cellG * 4, dx = p ? leftP : leftG, dt = topG - 2 * rowG - (p ? 6 : 2), dh = Math.min(150, dt - foot - 66);
    ui.panel(h, dx, dt - dh, dw, dh, LINE);
    if (about) {
        const open = isPerk ? hasPerk(s, about as PerkId) : hasGadget(s, about as GadgetId), info = isPerk ? PERKS[about as PerkId] : GADGETS[about as GadgetId], lv = isPerk ? PERK_UNLOCK[about as PerkId] : GADGET_UNLOCK[about as GadgetId];
        if (isPerk) perkIcon(h, about as PerkId, dx + 60, dt - dh / 2, 38, open ? 1 : 0.4); else gadgetCell(h, about as GadgetId, dx + 60, dt - dh / 2, 38, true, open ? 1 : 0.4);
        h.fit(info.name, dx + 116, dt - 34, 29, dw - 136, info.color, 0);
        h.para(open ? info.blurb : tr('Unlocked after level {0}', lv), dx + 116, dt - 56, 24, dw - 136, dh - 68, TXT, 0);
    } else h.para('Tap a trick or a gadget to take it with you.', dx + dw / 2, dt - dh / 2, 25, dw - 50, dh - 20, DIM, 1, 1, false, true);
    if (ui.button(h, 'DONE', p ? 0 : leftG + dw / 2, foot, p ? 340 : 300, 84, GOLD, true, 32, 'check', true)) m.go('card');
}

function tap(m: Main, kind: 'perk' | 'gadget', id: string, open: boolean, on: boolean, list: string[], max: number) {
    m.look = id; m.lookKind = kind;
    if (!open) { m.snd.play('deny'); return; }
    if (on) { list.splice(list.indexOf(id), 1); m.snd.play('switch'); } else if (list.length >= max) {
        if (max !== 1) { m.snd.play('deny'); m.note(max ? 'All slots are full. Take something off first.' : 'Your first slot opens after level 2'); return; }
        list[0] = id; m.snd.play('unlock');
    } else { list.push(id); m.snd.play('unlock'); }
    m.ui.buzz(10);
    if (kind === 'perk') m.save.load = { perks: list as PerkId[], gadgets: loadoutOf(m.save).gadgets }; else m.save.load = { perks: loadoutOf(m.save).perks, gadgets: list as GadgetId[] };
    store(m.save);
}
