// Screens of the night run: contracts, result, perks, shop and the end.
import { GADGETS, GADGET_IDS, MODS, PERKS, STAGES, themeOf } from '../data';
import { mix } from '../draw';
import { tr } from '../i18n';
import type { Main } from '../Main';
import { store } from '../save';
import { clamp, money } from '../util';
import { landmark } from './art';
import { JOB_TEXT } from './card';
import { JOB_ICON, gadgetIcon, heart, perkIcon } from './icons';
import { BLUE, Box, DIM, GOLD, INK, Kit, LILAC, LINE, MINT, OFF, PANEL, RED, STEEL, TXT, outBack, outCubic } from './kit';

/** Cards side by side in landscape, stacked in portrait. */
function cards(ui: Kit, n: number, top: number, bottom: number, maxH: number): Box[] {
    return ui.portrait ? ui.grid(n, 1, top, bottom, 664, maxH, 20) : ui.grid(n, n, top, bottom, 400, 440, 20);
}

/** Hearts and cash in one line. Returns nothing; sits under the header in portrait. */
function purse(m: Main) {
    const r = m.run!, { ui, hud: h } = m, p = ui.portrait, y = p ? ui.T - 140 : ui.T - 56, lx = p ? ui.L + 26 : ui.L + 118, hp = Math.min(34, 190 / r.maxHp);
    h.round(lx - 6, y - 25, r.maxHp * hp + 18, 50, 18, INK, 0.8);
    for (let i = 0; i < r.maxHp; i++) heart(h, lx + 20 + i * hp, y, Math.min(14, hp * 0.42), i < r.hp ? '#ff5f7f' : OFF);
    h.round(ui.R - 214, y - 27, 192, 54, 20, INK, 0.8); m.icon(h, 'coin', ui.R - 186, y, 0.85, GOLD); h.fit(money(r.cash), ui.R - 38, y, 30, 122, GOLD, 2);
}

export function drawContracts(m: Main) {
    const run = m.run!, { ui, hud: h } = m, p = ui.portrait;
    m.back.draw(ui, 0.62);
    if (ui.header(h, run.stage === STAGES - 1 ? 'ONE LAST JOB' : 'PICK A JOB', run.daily ? tr('Daily heist {0} of {1}', run.stage + 1, STAGES) : tr('Heist {0} of {1}', run.stage + 1, STAGES), p ? 0 : 340)) { m.go('title'); return; }
    purse(m);
    cards(ui, run.offers.length, ui.T - (p ? 184 : 112), ui.B + (p ? 60 : 30), 330).forEach((r, i) => {
        const c = run.offers[i], th = themeOf(c.theme), down = ui.pressed(r.x, r.y, r.w, r.h), cx = r.x + r.w / 2, top = r.y + r.h, a = outCubic((ui.st - i * 0.07) / 0.3), y0 = r.y - (1 - a) * 40;
        ui.panel(h, r.x, y0, r.w, r.h, down ? '#ffffff' : th.accent, down ? '#242a4a' : PANEL);
        const art = p ? Math.min(150, r.h - 150) : Math.min(180, r.h - 296), ax = p ? r.x + 128 : cx, ay = p ? top - 28 - art : top - 20 - art, s = art / 200;
        h.round(p ? r.x + 10 : r.x + 10, ay - 8, p ? 236 : r.w - 20, art + 26, 18, mix(th.wall, '#0b0d1c', 0.3));
        landmark(h, c.theme, ax, ay, s * (p ? 0.95 : 1), ui.t);
        const tx = p ? r.x + 266 : cx, al = p ? 0 : 1, tw = p ? r.w - 290 : r.w - 36;
        let y = p ? top - 42 : ay - 40;
        h.fit(th.name, tx, y, 31, tw, th.accent, al); y -= 38;
        if (p) { m.icon(h, JOB_ICON[c.objective], tx + 14, y, 0.72, GOLD); h.fit(JOB_TEXT[c.objective], tx + 40, y, 24, tw - 40, TXT, 0); } else h.fit(JOB_TEXT[c.objective], tx, y, 25, tw, TXT);
        y -= 33;
        h.fit(tr('Prize: {0}', tr(th.prize)), tx, y, 22, tw, DIM, al);
        const my = p ? r.y + 92 : y - 38;
        if (p) { h.fit(MODS[c.mod].name, r.x + 26, my, 25, r.w * 0.36, c.mod === 'none' ? STEEL : '#ff9ad0', 0); h.fit(c.stage === STAGES - 1 ? 'Inspector Kane is waiting for you.' : MODS[c.mod].blurb, r.x + r.w - 24, my, 23, r.w * 0.55, DIM, 2); } else { h.fit(MODS[c.mod].name, cx, my, 25, tw, c.mod === 'none' ? STEEL : '#ff9ad0'); h.para(c.stage === STAGES - 1 ? 'Inspector Kane is waiting for you.' : MODS[c.mod].blurb, cx, my - 18, 22, tw, Math.max(30, my - r.y - 84), DIM); }
        const by = r.y + 40;
        for (let k = 0; k < 5; k++) h.circle(r.x + 36 + k * 24, by, 8.5, k < c.risk ? RED : OFF);
        h.fit(money(c.pay), r.x + r.w - 26, by, 34, r.w * 0.45, GOLD, 2);
        if (m.scr === 'contracts' && ui.hot(r.x, r.y, r.w, r.h)) { m.snd.play('unlock'); ui.buzz(10); m.startHeist(i); }
    });
}

export function drawNightResult(m: Main) {
    const run = m.run!, r = m.nightResult!, { ui, hud: h } = m, p = ui.portrait;
    m.back.draw(ui, 0.6);
    if (ui.st < 1.6) ui.busy = true;
    const pw = Math.min(660, ui.R - ui.L - 40);
    h.zoom = outBack(ui.st / 0.35); h.fit('CLEAN GETAWAY!', 0, ui.T - 62, 50, pw, GOLD); h.zoom = 1;
    h.fit(tr('Heist {0} of {1}', run.stage, STAGES), 0, ui.T - 108, 25, pw, DIM);
    const rows: [string, string, string][] = [['Contract', money(r.base), TXT], ['Loot', money(r.loot), TXT]];
    rows.push(['Style', money(r.style), r.style ? '#ff9ad0' : '#6a70a0']);
    for (const b of r.bonus) rows.push([b.name, b.on ? '+' + money(b.v) : '', b.on ? MINT : '#6a70a0']);
    const rh = p ? 70 : 46, ph = rows.length * rh + 112, y0 = p ? Math.min(ph / 2 + 40, ui.T - 150) : ui.T - 134;
    ui.panel(h, -pw / 2, y0 - ph, pw, ph, GOLD);
    rows.forEach((q, i) => { const a = outCubic((ui.st - 0.12 * i) / 0.25), y = y0 - 42 - i * rh; if (a <= 0) return; m.icon(h, q[1] && q[1] !== '$0' ? 'check' : 'cross', -pw / 2 + 40, y, 0.6, q[2], a); h.fit(q[0], -pw / 2 + 70, y, 27, pw - 240, q[2], 0, a); h.fit(q[1], pw / 2 - 28, y, 28, 140, q[2], 2, a); });
    h.rect(-pw / 2 + 24, y0 - ph + 92, pw - 48, 2, LINE);
    h.fit('TOTAL', -pw / 2 + 28, y0 - ph + 48, 34, 220, GOLD, 0);
    h.fit(money(r.total * outCubic(ui.st / 1.2)), pw / 2 - 28, y0 - ph + 48, 42, 320, GOLD, 2);
    if (ui.button(h, 'NEXT', 0, ui.B + (p ? 110 : 66), 380, 92, GOLD, true, 36, 'play', true)) { if (run.stage >= STAGES) m.endRun(true); else m.go('perks'); }
}

export function drawPerks(m: Main) {
    const run = m.run!, { ui, hud: h } = m, p = ui.portrait;
    m.back.draw(ui, 0.66);
    h.fit('LEARN A NEW TRICK', 0, ui.T - 52, 42, ui.R - ui.L - 60, TXT); h.fit('Pick one. It lasts for the whole run.', 0, ui.T - 98, 25, ui.R - ui.L - 60, DIM);
    cards(ui, run.perkOffer.length, ui.T - 136, ui.B + 30, 250).forEach((r, i) => {
        const id = run.perkOffer[i], q = PERKS[id], a = outCubic((ui.st - i * 0.07) / 0.3), y = r.y - (1 - a) * 50, down = ui.pressed(r.x, r.y, r.w, r.h), cx = r.x + r.w / 2;
        ui.panel(h, r.x, y, r.w, r.h, down ? '#ffffff' : q.color, down ? '#242a4a' : PANEL);
        if (p) { const s = Math.min(54, r.h * 0.3); perkIcon(h, id, r.x + 86, y + r.h / 2, s); h.fit(q.name, r.x + 164, y + r.h / 2 + 42, 34, r.w - 190, q.color, 0); h.para(q.blurb, r.x + 164, y + r.h / 2 + 16, 27, r.w - 190, r.h / 2 + 4, TXT, 0); } else { perkIcon(h, id, cx, y + r.h - 96, 60); h.fit(q.name, cx, y + r.h - 196, 31, r.w - 30, q.color); h.para(q.blurb, cx, y + r.h - 222, 26, r.w - 40, r.h - 240, TXT); }
        if (m.scr === 'perks' && ui.hot(r.x, r.y, r.w, r.h)) {
            if (id === 'heart') { run.maxHp++; run.hp = Math.min(run.maxHp, run.hp + 1); } else if (id === 'pockets') for (const g of GADGET_IDS) run.gadgets[g]++;
            run.perks.push(id);
            run.phase = 'shop';
            store(m.save);
            m.snd.play('pickup'); ui.buzz(12);
            m.go('shop');
        }
    });
}

export function drawShop(m: Main) {
    const run = m.run!, { ui, hud: h } = m, p = ui.portrait;
    m.back.draw(ui, 0.66);
    if (ui.header(h, 'BLACK MARKET', p ? '' : 'Stock up before the next job', p ? 0 : 340)) { m.go('title'); return; }
    purse(m);
    const cells = ui.grid(GADGET_IDS.length + 1, 3, ui.T - (p ? 180 : 108), ui.B + (p ? 150 : 104), 460, p ? 330 : 190, 12);
    cells.forEach((c, i) => {
        const id = GADGET_IDS[i], cx = c.x + c.w / 2, top = c.y + c.h, col = id ? GADGETS[id].color : '#ff6a88';
        const price = id ? Math.round((GADGETS[id].price * (1.2 + run.stage * 0.35)) / 10) * 10 : 350 + run.stage * 200;
        const full = !id && run.hp >= run.maxHp, can = run.cash >= price && !full, down = can && ui.pressed(c.x, c.y, c.w, c.h);
        ui.panel(h, c.x, c.y, c.w, c.h, can ? col : LINE, down ? '#262c4e' : PANEL);
        const own = id ? tr('Owned: {0}', run.gadgets[id]) : tr('{0}/{1} hearts', run.hp, run.maxHp), bh = p ? 52 : 46, bw = p ? c.w - 28 : 132, by = c.y + (p ? 38 : 36), bx = p ? cx : c.x + c.w - bw / 2 - 14;
        const ix = p ? cx : c.x + 50, iy = p ? top - 48 : top - 46;
        h.circle(ix, iy, p ? 36 : 32, mix(col, '#0b0d1c', 0.76)); if (id) gadgetIcon(h, id, ix, iy, p ? 1.05 : 0.95, can ? 1 : 0.6); else heart(h, ix, iy, 18, col, can ? 1 : 0.6);
        if (p) { h.fit(id ? GADGETS[id].name : 'Patch Up', cx, top - 106, 25, c.w - 20, col); h.para(id ? GADGETS[id].blurb : 'Heal one heart.', cx, top - 122, 21, c.w - 20, c.h - 122 - 102, DIM); h.fit(own, cx, c.y + 82, 21, c.w - 20, TXT); } else { h.fit(id ? GADGETS[id].name : 'Patch Up', c.x + 94, top - 30, 25, c.w - 108, col, 0); h.para(id ? GADGETS[id].blurb : 'Heal one heart.', c.x + 94, top - 47, 20, c.w - 108, c.h - 114, DIM, 0); h.fit(own, c.x + 20, by, 22, c.w - bw - 50, TXT, 0); }
        h.round(bx - bw / 2, by - bh / 2, bw, bh, 16, can ? GOLD : '#2a2f48'); h.fit(full ? 'FULL' : money(price), bx, by, 25, bw - 16, can ? '#17142a' : '#8a90b4');
        if (ui.hot(c.x, c.y, c.w, c.h)) { if (can) { run.cash -= price; if (id) run.gadgets[id]++; else run.hp++; store(m.save); m.snd.play('buy'); ui.buzz(10); } else { m.snd.play('deny'); if (!full) m.note('Not enough money'); } }
    });
    if (ui.button(h, 'TO THE JOBS', 0, ui.B + (p ? 84 : 52), p ? 460 : 380, p ? 96 : 78, MINT, true, 32, 'play', true)) m.openContracts();
}

export function drawOver(m: Main) {
    const o = m.overInfo, run = m.run!, { ui, hud: h } = m, t = ui.st;
    m.back.draw(ui, 0.45);
    if (t < 1.5) ui.busy = true;
    if (!o.won) for (let i = 0; i < Math.ceil(ui.W / 90) + 1; i++) { const drop = clamp(t * 2.4 - i * 0.06, 0, 1), x = -ui.W / 2 + i * 90 - 8; h.rect(x, ui.H / 2 - ui.H * drop, 16, ui.H, '#2a2f44', 0.75); h.rect(x, ui.H / 2 - ui.H * drop, 5, ui.H, '#5a6488', 0.75); }
    const w = Math.min(664, ui.R - ui.L - 36), hh = 700, y = -hh / 2, top = y + hh, half = (w - 78) / 2;
    ui.panel(h, -w / 2, y, w, hh, o.won ? GOLD : LINE, INK);
    h.zoom = outBack(t / 0.4); h.fit(o.won ? 'LEGEND!' : 'BUSTED!', 0, top - 68, 74, w - 60, o.won ? GOLD : RED); h.zoom = 1;
    h.fit(o.won ? 'The Midnight Diamond is yours. Time to retire.' : tr('Caught on heist {0} of {1}', run.stage + 1, STAGES), 0, top - 134, 26, w - 50, TXT);
    for (let i = 0; i < STAGES; i++) h.circle((i - (STAGES - 1) / 2) * 42, top - 180, 12, i < run.stage ? MINT : i === run.stage && !o.won ? RED : OFF);
    h.fit(money(o.score * outCubic(t / 1.1)), 0, top - 246, 62, w - 60, GOLD);
    h.fit(o.best ? 'New best haul!' : 'Total haul', 0, top - 296, 25, w - 60, o.best ? MINT : DIM);
    h.fit(tr('Reputation: +{0}', o.rep), 0, top - 340, 27, w - 60, LILAC); h.fit(tr('Unseen heists: {0}', run.ghosts), 0, top - 376, 24, w - 60, DIM);
    if (ui.button(h, 'PLAY AGAIN', 0, top - 448, w - 60, 94, GOLD, true, 34, 'retry', true)) { m.startRun(!!run.daily); return; }
    if (ui.button(h, 'SHARE SCORE', -half / 2 - 9, top - 552, half, 78, BLUE, true, 25, 'share')) m.share();
    if (ui.button(h, 'HIDEOUT', half / 2 + 9, top - 552, half, 78, '#ffb454', true, 25, 'home')) { m.go('hideout'); return; }
    if (ui.button(h, 'MENU', 0, top - 650, w - 60, 66, STEEL, true, 24) || ui.back) m.go('title');
}
