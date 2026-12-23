// Title screen, the night run lobby and settings.
import { STAGES } from '../data';
import { isHebrew, tr } from '../i18n';
import type { Main } from '../Main';
import { store } from '../save';
import { clamp, money } from '../util';
import { portrait } from './art';
import { star } from './icons';
import { BLUE, DIM, GOLD, LILAC, LINE, MINT, PANEL, RED, STEEL, TXT, outBack } from './kit';
import { BADGES, LAST, canBuy, current, passed, totalStars } from './progress';

export function drawTitle(m: Main) {
    const { ui, hud: h, save: s } = m, p = ui.portrait, cx = p ? 0 : ui.L * 0.48, k = ui.reduced ? 1 : outBack(ui.st / 0.5), t = ui.reduced ? 0 : ui.t;
    m.back.draw(ui, 0);
    // Logo
    const big = p ? clamp(ui.H * 0.098, 118, 152) : 122, ly = p ? ui.T - 40 - big * 1.9 : 60, py = ly + (p ? 26 : 30);
    const hr = p ? big : 118; h.circle(cx, py + hr * 0.73, hr * k, '#ffe9a0', 0.1); h.circle(cx, py + hr * 0.73, hr * 0.82 * k, '#ffe9a0', 0.14);
    portrait(h, 'thief', cx, py - 44, (p ? big / 128 : 0.92) * k, ui.t, 0);
    const beat = Math.sin(t * 2) * 3;
    for (const q of [0, 1]) { const c = q ? null : '#0a0817', o = q ? 0 : -7; h.zoom = k; h.text('NIGHT', cx, ly - 70 + beat + o, big, c || TXT); h.text('HEIST', cx, ly - 70 - big * 0.96 + beat + o, big, c || GOLD); h.zoom = 1; }
    h.fit('Sneak in. Grab it. Vanish.', cx, ly - 86 - big * 1.62, 30, p ? 620 : 520, '#d8d4f0');
    // Buttons
    const bx = p ? 0 : ui.R * 0.5, bw = p ? 560 : Math.min(560, ui.R - 60), now = current(s), fresh = !passed(s, 1), all = passed(s, LAST);
    let y = p ? Math.min(ly - 86 - big * 1.62 - 150, ui.B + ui.H * 0.4) : ui.T - 158;
    if (ui.button(h, fresh ? 'PLAY' : all ? 'CAMPAIGN' : tr('PLAY LEVEL {0}', now), bx, y, bw, 112, GOLD, true, 42, 'play', true)) { if (fresh) m.openLevel(1); else m.go('map'); return; }
    if (!fresh) { const n = totalStars(s), sy = y + 74; star(h, bx + bw / 2 - 40, sy, 17, true); h.text(`${n}/${LAST * 3}`, bx + bw / 2 - 64, sy, 25, '#ffeaa0', 2); }
    y -= 128;
    const half = bw / 2 - 9;
    if (ui.button(h, 'NIGHT RUN', bx - half / 2 - 9, y, half, 92, LILAC, true, 29, 'moon')) { m.go('night'); return; }
    if (ui.button(h, 'DAILY HEIST', bx + half / 2 + 9, y, half, 92, BLUE, true, 29, 'calendar')) { if (s.run) { m.go('night'); m.note('Finish or drop your saved run first'); } else m.startRun(true); return; }
    y -= p ? 152 : 140;
    const news = BADGES.some((b) => s.badges[b.id] && !s.hints['b:' + b.id]), gap = bw / 4;
    if (ui.round(h, 'home', bx - gap * 1.5, y, 44, '#ffb454', 'HIDEOUT', canBuy(s), gap - 8)) { m.go('hideout'); return; }
    if (ui.round(h, 'trophy', bx - gap * 0.5, y, 44, GOLD, 'BADGES', news, gap - 8)) { m.go('badges'); return; }
    if (ui.round(h, 'book', bx + gap * 0.5, y, 44, MINT, 'GUIDE', false, gap - 8)) { m.go('help'); return; }
    if (ui.round(h, 'gear', bx + gap * 1.5, y, 44, STEEL, 'SETTINGS', false, gap - 8)) { m.go('settings'); return; }
    if (ui.button(h, isHebrew() ? 'English' : 'עברית', bx, y - (p ? 142 : 124), 190, 56, STEEL, true, 24, 'globe')) m.setLanguage(isHebrew() ? 'en' : 'he');
}

/** Lobby of the night run: continue, start over, daily. */
export function drawNight(m: Main) {
    const { ui, hud: h, save: s } = m, p = ui.portrait;
    m.back.draw(ui, 0.6);
    if (ui.header(h, 'NIGHT RUN')) { m.go('title'); return; }
    const w = Math.min(660, ui.R - ui.L - 40), cx = p ? 0 : ui.L * 0.5, bx = p ? 0 : ui.R * 0.5, pw = p ? w : Math.min(620, ui.R - 40), top = ui.T - 130, ph = p ? 400 : 470;
    ui.panel(h, cx - pw / 2, top - ph, pw, ph, LILAC);
    portrait(h, 'kane', cx - pw / 2 + 104, top - ph + 20, 0.78, ui.t, 0);
    const tx = cx - pw / 2 + 210, tw = pw - 236;
    let y = top - 30;
    y -= h.para('Eight heists in a row, with a single set of hearts. Choose your jobs, learn tricks and shop between heists.', tx, y, 27, tw, ph - 190, TXT, 0) + 16;
    h.para('Get caught and the run is over, but you keep your reputation.', tx, y, 24, tw, Math.max(60, y - (top - ph) - 96), DIM, 0);
    h.fit(tr('Best haul: {0}', money(s.best)), cx + pw / 2 - 24, top - ph + 76, 25, tw, GOLD, 2); h.fit(tr('Wins: {0}', s.wins), cx + pw / 2 - 24, top - ph + 38, 25, tw, MINT, 2);
    const bw = p ? w - 60 : Math.min(520, ui.R - 60);
    y = p ? top - ph - 90 : top - 60;
    if (s.run) { if (ui.button(h, tr('CONTINUE  (heist {0}/{1})', s.run.stage + 1, STAGES), bx, y, bw, 100, MINT, true, 32, 'play', true)) { m.resume(); return; } y -= 124; }
    if (ui.button(h, m.confirm === 'new' ? 'DROP SAVED RUN?' : 'NEW RUN', bx, y, bw, 92, m.confirm === 'new' ? RED : GOLD, true, 32, 'moon', !s.run)) { if (s.run && m.confirm !== 'new') m.confirm = 'new'; else { m.startRun(false); return; } }
    y -= 124;
    const best = s.daily[m.today()];
    if (ui.button(h, m.confirm === 'daily' ? 'DROP SAVED RUN?' : best ? tr('DAILY HEIST  {0}', money(best)) : 'DAILY HEIST', bx, y, bw, 92, m.confirm === 'daily' ? RED : BLUE, true, 32, 'calendar')) { if (s.run && m.confirm !== 'daily') m.confirm = 'daily'; else { m.startRun(true); return; } }
    h.para('Same daily heist for everyone. Compare hauls!', bx, y - 62, 24, bw, 70, DIM);
}

export function drawSettings(m: Main) {
    const { ui, hud: h, save: s } = m, p = ui.portrait;
    m.back.draw(ui, 0.66);
    if (m.confirm) { reset(m); return; }
    if (ui.header(h, 'SETTINGS')) { m.go('title'); return; }
    const row = (i: number, ic: string, label: string, on: boolean | string): boolean => {
        const cols = p ? 1 : 2, w = Math.min(p ? 660 : 640, (ui.R - ui.L - 50) / cols), rh = 98, x = -(w * cols + (cols - 1) * 16) / 2 + (i % cols) * (w + 16), y = ui.T - 220 - Math.floor(i / cols) * (rh + 12), down = ui.pressed(x, y, w, rh);
        h.round(x, y, w, rh, 20, down ? '#262b48' : PANEL, 0.95); h.frame(x, y, w, rh, 20, 2, LINE, 0.8);
        m.icon(h, ic, x + 52, y + rh / 2, 1.15, on === false ? DIM : GOLD);
        const cy = y + rh / 2, rx = x + w - 28;
        if (typeof on === 'string') { const cw = 190; h.round(rx - cw, cy - 30, cw, 60, 18, '#31385f'); h.fit(on, rx - cw / 2, cy, 26, cw - 24, TXT); h.fit(label, x + 96, cy, 29, w - 340, TXT, 0); } else { h.round(rx - 92, cy - 24, 92, 48, 24, on ? '#2f9a72' : '#2a2f48'); h.circle(on ? rx - 24 : rx - 68, cy, 19, on ? '#ffffff' : '#8a90b4'); h.fit(label, x + 96, cy, 29, w - 230, TXT, 0); }
        const hit = ui.hot(x, y, w, rh);
        if (hit) { m.snd.play('tap'); ui.buzz(8); }
        return hit;
    };
    let i = 0, dirty = false;
    if (row(i++, 'sound', 'Sound', s.sound)) { s.sound = !s.sound; dirty = true; }
    if (row(i++, 'music', 'Music', s.music)) { s.music = !s.music; dirty = true; }
    if (row(i++, 'phone', 'Vibration', s.vibrate)) { s.vibrate = !s.vibrate; dirty = true; ui.buzz(30); }
    if (row(i++, 'spark', 'Reduced effects', s.reduced)) { s.reduced = !s.reduced; dirty = true; }
    if (row(i++, 'hand', 'Action buttons', s.lefty ? 'On the left' : 'On the right')) { s.lefty = !s.lefty; dirty = true; }
    if (row(i++, 'globe', 'Language', isHebrew() ? 'עברית' : 'English')) { m.setLanguage(isHebrew() ? 'en' : 'he'); return; }
    if (dirty) { m.applySettings(); store(s); }
    const y = p ? ui.T - 220 - 6 * 110 : ui.T - 220 - 3 * 110 + 20;
    if (ui.button(h, 'RESET PROGRESS', 0, y, 380, 76, RED, true, 26, 'trash')) m.confirm = 'reset';
    h.para('Everything is saved on this device only.', 0, y - 62, 23, Math.min(640, ui.R - ui.L - 40), 60, DIM);
}

function reset(m: Main) {
    const { ui, hud: h, save: s } = m, w = Math.min(640, ui.R - ui.L - 40), hh = 560, y = -hh / 2, sure = m.confirm === 'sure';
    ui.panel(h, -w / 2, y, w, hh, RED);
    m.icon(h, 'trash', 0, y + hh - 80, 1.9, RED);
    h.fit(sure ? 'Are you completely sure?' : 'Start from scratch?', 0, y + hh - 160, 38, w - 50, TXT);
    h.para(sure ? 'There is no way back after this.' : 'All levels, stars, reputation, outfits and badges on this device will be deleted.', 0, y + hh - 200, 27, w - 80, 120, DIM);
    if (!sure) { h.fit(tr('Stars: {0}', totalStars(s)), -w / 4, y + 226, 28, w / 2 - 30, GOLD); h.fit(tr('Reputation: {0}', s.rep), w / 4, y + 226, 28, w / 2 - 30, LILAC); }
    // The two dangerous buttons sit in different places, so a double tap cannot erase anything.
    const keep = sure ? y + 64 : y + 156, wipe = sure ? y + 156 : y + 64;
    if (ui.button(h, 'KEEP MY PROGRESS', 0, keep, w - 80, 84, MINT, true, 30) || ui.back) { m.confirm = ''; return; }
    if (ui.button(h, sure ? 'DELETE EVERYTHING' : 'CONTINUE TO DELETE', 0, wipe, w - 80, 72, RED, true, 26)) { if (sure) m.wipe(); else { m.confirm = 'sure'; ui.st = 0; } }
}
