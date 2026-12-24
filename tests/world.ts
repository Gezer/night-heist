// Rules of the heist: one small scenario per mechanic, then fuzzing with random input that must always stay winnable.
import { Contract, ENEMIES, EnemyId, GADGET_IDS, GadgetId, LevelDef, Objective, PERK_IDS, PerkId, THEMES, UPGRADE_IDS, UpgradeId, levelContract, newRun } from '../assets/scripts/data';
import { Item, ItemType, Level, T } from '../assets/scripts/level';
import { Guard, Input, World } from '../assets/scripts/world';
import { setLang } from '../assets/scripts/i18n';
import { dist, mulberry, pick } from '../assets/scripts/util';

setLang('en');
const up = {} as Record<UpgradeId, number>;
UPGRADE_IDS.forEach((u) => (up[u] = 0));
const fail: string[] = [];
let checks = 0;
const ok = (v: boolean, m: string) => { checks++; if (!v) fail.push(m); };
const DT = 1 / 60;
const idle = (o: Partial<Input> = {}): Input => ({ mx: 0, my: 0, action: false, actionDown: false, dash: false, gadget: false, ...o });

const def = (o: Partial<LevelDef>): LevelDef => ({ id: 1, key: 1, rev: 1, chapter: 1, name: '', theme: 'bank', objective: 'safe', mod: 'none', seed: 5, plan: 'rooms', w: 26, h: 21, roster: ['guard'], cams: 0, lasers: 0, spots: 0, plates: 0, lit: 0.68, par: 70, goals: ['ghost', 'fast'], ...o });
/** Puts the special item of the objective where the safe is, for generators that do not do it themselves. */
function inject(w: World): World {
    const type = ({ heavy: 'statue', rescue: 'cell' } as Record<string, ItemType>)[w.c.objective];
    if (type && !w.lv.items.some((i) => i.type === type)) { const s = w.lv.items.filter((i) => i.type === 'safe')[0]; s.type = type; s.need = type === 'cell' ? 2 : 1.2; }
    return w;
}
function make(o: Partial<LevelDef>, perks: PerkId[] = []): World {
    const run = newRun(1, up, '');
    run.perks = perks;
    return inject(new World(levelContract(def(o)), run));
}
/** A hand-drawn building: # wall, . floor, T tall and L low furniture, D door. The first line is y = 0. Everything is lit. */
function arena(rows: string[], o: Partial<LevelDef> = {}, perks: PerkId[] = []): World {
    const w = make(o, perks), lv = new Level(rows[0].length, rows.length, w.lv.theme);
    lv.rooms.push({ id: 0, x: 1, y: 1, w: lv.w - 2, h: lv.h - 2, links: [], depth: 0, lit: true, lampX: lv.w / 2, lampY: lv.h / 2 });
    rows.forEach((r, y) => r.split('').forEach((c, x) => {
        const i = lv.idx(x, y);
        lv.grid[i] = c === '#' ? T.WALL : c === 'T' ? T.TALL : c === 'L' ? T.LOW : c === 'D' ? T.DOOR : T.FLOOR;
        if (c !== '#' && c !== 'D') lv.roomAt[i] = 0;
        if (c === 'D') { lv.doorAt[i] = lv.doors.length; lv.doors.push({ x, y, open: 0, locked: false, hard: false, vertical: true, a: 0, b: 0 }); }
    }));
    lv.light.fill(1);
    lv.exitX = 1.5; lv.exitY = 1.5; lv.vaultRoom = 9;
    w.lv = lv;
    w.guards = [];
    w.time = 5; // past the opening grace
    w.p.x = 2.5; w.p.y = lv.h / 2;
    return w;
}
const HALL = ['####################', ...Array(9).fill('#..................#'), '####################'];
const put = (w: World, id: EnemyId, x: number, y: number, ang = 0): Guard => { const g = (w as any).addGuard(id, x, y, [x, y]); g.ang = g.base = ang; g.wait = 0; g.met = true; return g; };
const item = (w: World, type: ItemType, x: number, y: number, need = 0, solid = T.TALL): Item => { const it: Item = { type, x, y, need, progress: 0, done: false, room: 0, link: -1, solid: solid !== T.FLOOR, face: 0 }; w.lv.items.push(it); if (it.solid) w.lv.grid[w.lv.idx(Math.floor(x), Math.floor(y))] = solid; return it; };
const seen: Record<string, number> = {};
const note = (w: World) => { for (const e of w.events) { const k = e.t === 'sfx' ? e.name : e.t === 'style' ? 'style:' + e.name : e.t === 'text' ? 'text:' + e.name : e.t; seen[k] = (seen[k] || 0) + 1; } w.events.length = 0; };
const run = (w: World, s: number, f: (t: number) => Input = () => idle(), until?: () => boolean) => { for (let t = 0; t < s && !w.outcome; t += DT) { w.step(DT, f(t)); note(w); if (until && until()) return t; } return s; };
const press = (w: World) => { w.step(DT, idle({ action: true, actionDown: true })); note(w); };
const got = (k: string) => { const v = !!seen[k]; delete seen[k]; return v; };
const test = (name: string, f: () => void) => { const n = fail.length; for (const k in seen) delete seen[k]; try { f(); } catch (e) { fail.push('threw: ' + (e as Error).stack); } for (let i = n; i < fail.length; i++) fail[i] = name + ': ' + fail[i]; };

// ================================================================ scenarios
test('pickpocket', () => {
    const w = make({ objective: 'pickpocket', roster: ['guard', 'cop', 'dog'] });
    const m = w.guards.filter((g) => g.mark);
    ok(m.length === 1 && !m[0].def.noKo, 'one human key holder');
    ok(w.lv.doors.filter((d) => d.a === w.lv.vaultRoom || d.b === w.lv.vaultRoom).every((d) => d.hard && d.locked), 'vault sealed');
    ok(w.goal() === m[0], 'goal is the holder');
    for (const kind of ['rob', 'ko']) {
        const a = arena(HALL, { objective: 'pickpocket' }), g = put(a, kind === 'rob' ? 'swat' : 'guard', 6, 5, 0);
        g.mark = true; a.p.x = 5; a.p.y = 5;
        a.step(DT, idle());
        ok(a.rob === g && a.actionLabel() === 'ROB', 'rob offered');
        if (kind === 'rob') press(a); else { a.run.gadgets.dart = 1; a.run.sel = 'dart'; a.step(DT, idle({ gadget: true })); ok(g.state === 'ko', 'darted'); }
        ok(a.hasKey, 'key after ' + kind);
    }
    const f = arena(HALL, { objective: 'pickpocket' }), g = put(f, 'guard', 6, 5, 0); g.mark = true; f.p.x = 7; f.p.y = 5;
    f.step(DT, idle()); ok(!f.rob, 'not from the front');
    const only = make({ objective: 'pickpocket', roster: ['dog', 'drone'] }); ok(only.guards.some((q) => q.mark), 'a holder is added when nobody has pockets');
});
test('heavy', () => {
    const w = arena(HALL, { objective: 'heavy' }), s = item(w, 'statue', 5.5, 5.5, 1.2);
    w.p.x = 4.3; w.p.y = 5.5;
    run(w, 2, () => idle({ action: true }), () => w.carrying);
    ok(w.carrying && w.bagged && s.done && w.lv.tile(5, 5) === T.FLOOR, 'lifted');
    ok(w.actionLabel() === 'DROP', 'label drop'); note(w); got('dash');
    const x0 = w.p.x; run(w, 1, () => idle({ mx: 1 })); const slow = w.p.x - x0;
    ok(slow > 2.5 && slow < 3.1, '25% slower: ' + slow);
    w.step(DT, idle({ dash: true })); note(w); ok(w.p.dash <= 0 && got('deny'), 'no dash');
    press(w); ok(!w.carrying && !w.bagged && !s.done && dist(s.x, s.y, w.p.x, w.p.y) < 0.1, 'dropped here');
    item(w, 'locker', w.p.x + 1, w.p.y); w.step(DT, idle()); ok(w.actionLabel() === 'HIDE', 'can hide next to it');
    w.lv.items.pop(); press(w); ok(w.carrying, 'picked up at once');
    w.hurt(w.p.x + 1, w.p.y); ok(!w.carrying && w.goal() === s, 'dropped when hit');
    press(w); run(w, 12, () => idle({ mx: Math.sign(1.5 - w.p.x), my: Math.abs(w.p.y - 1.5) > 0.2 ? Math.sign(1.5 - w.p.y) : 0 })); ok(w.outcome === 'won', 'carried out');
    const m = arena(HALL, { objective: 'heavy' }, ['muscle']); m.carrying = true; m.step(DT, idle({ dash: true })); ok(m.p.dash > 0 && m.speedFactor() === 1, 'muscle');
});
test('rescue', () => {
    const w = arena(['####################', '#........#.........#', '#........D.........#', '#........#.........#', '####################'], { objective: 'rescue' });
    item(w, 'cell', 17.5, 2.5, 2); w.p.x = 16.3; w.p.y = 2.5;
    ok(w.goalText().indexOf('cell') > 0, 'goal text');
    run(w, 3, () => idle({ action: true }), () => !!w.follower);
    const f = w.follower!; ok(!!f && w.bagged, 'freed'); f.safe = 0;
    run(w, 4, () => idle({ mx: -1 }), () => w.p.x < 5);
    ok(dist(f.x, f.y, w.p.x, w.p.y) < 2.5, 'follows through the door ' + f.x);
    const l = item(w, 'locker', 4.5, 3.5); w.p.x = 4.5; w.p.y = 2.4; press(w); w.step(DT, idle()); ok(f.hidden && w.p.hidden === l, 'hides too'); press(w);
    const g = put(w, 'guard', f.x + 2.5, 2.5, Math.PI); w.p.hidden = null; w.p.x = 1.5; w.p.y = 3.5; w.p.inv = 1e9;
    f.x = 2.4; f.y = 3.4; g.x = 5.5; g.y = 1.6; w.time = 9; g.onFriend = false; (w as any).startChase(g, true); f.stuck = 0;
    run(w, 2, () => idle(), () => f.down); ok(f.down && got('friend'), 'caught'); ok(w.goal() === f && !w.outcome, 'go back for him');
    w.guards = []; w.p.x = f.x - 1.5; w.p.y = f.y; run(w, 1, () => idle({ mx: 1 }), () => !f.down); ok(!f.down, 'helped up by touch');
    w.p.x = 3; w.p.y = 1.5; run(w, 3, () => idle({ mx: -0.5 })); ok(w.outcome === 'won', 'out together');
    const v = arena(HALL, { objective: 'rescue' }), a = item(v, 'vent', 3.5, 5.5, 0, T.FLOOR), b = item(v, 'vent', 16.5, 5.5, 0, T.FLOOR); a.link = 1; b.link = 0;
    v.bagged = true; v.follower = { ...f, x: 4.5, y: 5.5, down: false }; v.p.x = 3.5; v.p.y = 5.5; press(v); ok(v.p.x > 15 && v.follower.x > 15, 'vents');
});
test('drill', () => {
    const w = arena(HALL, { objective: 'drill' }), s = item(w, 'safe', 5.5, 5.5, 3.8); w.p.x = 4.2; w.p.y = 5.5;
    w.lv.loot.push({ x: 15.5, y: 5.5, value: 10, kind: 0, taken: false });
    w.step(DT, idle()); ok(w.actionLabel() === 'DRILL', 'label');
    run(w, 1.5, () => idle({ action: true }), () => !!w.drill); ok(!!w.drill, 'placed'); w.step(DT, idle()); ok(w.goal().x === 15.5 && w.actionLabel() === '', 'loot meanwhile');
    run(w, 40, () => idle(), () => w.drill!.jam); ok(w.drill!.jam && w.goal() === s, 'jams'); w.step(DT, idle()); ok(w.actionLabel() === 'FIX', 'fix label');
    const t = w.drill!.t; run(w, 2); ok(w.drill!.t === t, 'waits while jammed');
    run(w, 1.5, () => idle({ action: true }), () => !w.drill!.jam); ok(!w.drill!.jam, 'fixed');
    run(w, 60, () => idle(), () => w.drill!.t >= w.drill!.need); w.step(DT, idle()); ok(w.actionLabel() === 'STEAL' && !w.bagged, 'ready'); run(w, 0.1, () => idle({ action: true })); ok(w.bagged && s.done, 'collected');
});
test('skill check', () => {
    for (const late of [0, 0.4]) {
        const w = arena(HALL), s = item(w, 'safe', 5.5, 5.5, 3.8); w.p.x = 4.2; w.p.y = 5.5;
        const c = w.check; ok(!c, 'none yet');
        run(w, 3, () => idle({ action: true }), () => !!w.check && w.check.needle > w.check.at + 0.05 && w.check.needle < w.check.at + w.check.width);
        const b = s.progress; w.step(DT, idle(late ? { action: true, mx: 1 } : {})); note(w);
        if (late) { w.step(DT, idle()); ok(s.progress - b < 0.1 && !w.check, 'walking away gives nothing and costs nothing'); } else { ok(s.progress - b > 1 && got('perfect') && got('style:Perfect!') && w.style > 0, 'perfect'); }
    }
    const w = arena(HALL), s = item(w, 'safe', 5.5, 5.5, 3.8); w.p.x = 4.2; w.p.y = 5.5; const t = run(w, 6, () => idle({ action: true }), () => s.done); ok(t > 3.6 && t < 4, 'holding always works ' + t);
    // After a perfect release the bar fills up without another press; moving, or a new press, takes over.
    const crack = () => { const q = arena(HALL), z = item(q, 'safe', 5.5, 5.5, 3.8); q.p.x = 4.2; q.p.y = 5.5; run(q, 3, () => idle({ action: true }), () => !!q.check && q.check.needle > q.check.at + 0.05); q.step(DT, idle()); return { q, z }; };
    { const { q, z } = crack(); const left = run(q, 5, () => idle(), () => z.done); ok(z.done && left < 3.8 * 0.7, 'finishes by itself ' + left); ok(!q.check, 'no needle meanwhile'); }
    { const { q, z } = crack(); q.step(DT, idle({ mx: -0.4 })); const b = z.progress; run(q, 1); ok(!z.done && z.progress === b, 'moving stops it'); }
    { const { q, z } = crack(); q.step(DT, idle({ action: true, actionDown: true })); q.step(DT, idle({ action: true })); ok(!!q.check && !z.done, 'a new press starts a new needle'); }
    { const { q, z } = crack(); q.hurt(5, 5); const b = z.progress; run(q, 1); ok(!z.done && z.progress === b, 'being hit stops it'); }
    { const q = arena(HALL), z = item(q, 'safe', 5.5, 5.5, 3.8); q.p.x = 4.2; q.p.y = 5.5; run(q, 0.5, () => idle({ action: true })); const b = z.progress; run(q, 1); ok(z.progress === b, 'an ordinary release still pauses'); }
});
test('riot shield', () => {
    const w = arena(HALL), g = put(w, 'riot', 8, 5, Math.PI); w.p.x = 3; w.p.y = 5; w.run.gadgets.dart = 1; w.run.sel = 'dart'; w.step(DT, idle({ gadget: true })); ok(g.state !== 'ko' && w.run.gadgets.dart === 1, 'dart stopped, not lost');
    g.ang = 0; w.run.sel = 'dart'; w.step(DT, idle({ gadget: true })); ok(g.state === 'ko', 'dart from behind');
    const a = arena(HALL), h = put(a, 'riot', 8, 5, Math.PI); (a as any).stun(h, 9); a.p.x = 7; a.p.y = 5; a.step(DT, idle()); ok(!a.victim, 'no front takedown'); a.p.x = 9; a.step(DT, idle()); ok(a.victim === h, 'back takedown');
});
test('sniper', () => {
    for (const mode of ['stand', 'step', 'dash']) {
        const w = arena(HALL), g = put(w, 'sniper', 17, 5, Math.PI); w.p.x = 7; w.p.y = 5; g.look = 0;
        const t = run(w, 6, () => idle(), () => g.charge > 0); ok(t < 5 && got('lock'), 'locks on');
        const t2 = run(w, 2, () => (mode === 'step' && g.charge < 0.35 ? idle({ my: 1 }) : idle({ dash: mode === 'dash' && w.shots.length > 0, my: mode === 'dash' && w.shots.length > 0 ? 1 : 0 })), () => w.hits > 0 || (w.shots.length === 0 && !!seen.snipe));
        ok(mode === 'stand' ? w.hits === 1 && t2 > 0.7 : w.hits === 0, mode + ' hits ' + w.hits + ' after ' + t2);
        ok(dist(g.x, g.y, 17, 5) < 0.01, 'stays put');
    }
    let n = 0; for (let k = 0; k < 40; k++) { const w = make({ seed: k, roster: ['sniper', 'sniper'] }); n += w.guards.length; for (const g of w.guards) ok(!w.lv.los(g.x, g.y, w.p.x, w.p.y), 'never covers the van'); } ok(n >= 70, 'snipers find a place ' + n);
});
test('captain', () => {
    const w = arena(HALL), c = put(w, 'captain', 10, 5, 0), g = put(w, 'guard', 13, 5, 0), h = put(w, 'cop', 14, 8, 0); w.step(DT, idle()); ok(g.led && h.led, 'led');
    w.p.x = 9; w.p.y = 5; press(w); ok(c.state === 'ko' && g.state === 'stunned' && h.state === 'stunned', 'confused'); ok(got('text:?'), 'question marks');
    const a = arena(HALL), d = put(a, 'captain', 10, 5, 0), e = put(a, 'guard', 13, 5, 0); (a as any).startChase(d); ok(e.state === 'chase' && a.spotted === 1, 'joins the chase');
});
test('sarge', () => {
    const w = arena(HALL), g = put(w, 'sarge', 10, 5, Math.PI); w.p.x = 4; w.p.y = 5; (w as any).startChase(g); g.t = 1; g.skill = 0;
    run(w, 1, () => idle(), () => g.act === 'charge'); ok(g.act === 'charge' && g.wind >= 0.6 && got('charge2'), 'telegraphed');
    let hit = -1; const t = run(w, 3, () => idle({ my: g.dashT > 0 || g.wind < 0.25 ? 1 : 0 }), () => { if (w.hits) hit = 1; return g.state === 'stunned'; });
    ok(t > 0.6 && hit < 0 && got('slam') && got('style:Ole!') && g.t > 3, 'dodged into a wall');
    w.p.x = g.x + 1; w.p.y = g.y; w.step(DT, idle()); ok(w.rob === g, 'can be robbed while dizzy'); press(w); ok(g.robbed && w.loot > 0, 'robbed');
});
test('handler', () => {
    const w = arena(HALL), g = put(w, 'handler', 16, 5, 0); w.p.x = 2; w.p.y = 8; w.p.hidden = item(w, 'locker', 1.5, 8.5); g.skill = 0.1;
    run(w, 1, () => idle(), () => g.act === 'whistle'); ok(g.wind >= 0.6, 'telegraphed'); w.noise(15, 6, 4); ok((g.act as string) === '', 'interrupted by noise');
    run(w, 110); ok(w.guards.filter((q) => q.id === 'dog').length === 3, 'at most three dogs');
});
test('fox and lockers', () => {
    const w = arena(HALL), g = put(w, 'fox', 12, 5, 0), l = item(w, 'locker', 5.5, 5.5), s = item(w, 'switch', 14.5, 8.5, 0, T.FLOOR); w.lv.rooms[0].lit = false; s.done = true; g.skill = 0;
    w.p.x = 5.5; w.p.y = 4.3; w.p.hidden = l;
    run(w, 10, () => idle(), () => w.lv.rooms[0].lit); ok(w.lv.rooms[0].lit && !s.done, 'turns the light on'); w.lv.light.fill(1);
    const t = run(w, 40, () => idle(), () => g.act === 'scan'); ok(t < 40 && g.wind >= 0.6, 'checks the locker'); run(w, 1); ok(!w.p.hidden && got('text:FOUND YOU!'), 'finds the thief');
});
test('commander', () => {
    const w = arena(HALL), g = put(w, 'commander', 9, 5, Math.PI); w.p.x = 4; w.p.y = 5; w.p.inv = 99; (w as any).startChase(g); g.t = 1; g.skill = 0;
    run(w, 1, () => idle(), () => g.act === 'throw'); ok(g.wind >= 0.6 && got('flashthrow'), 'telegraphed'); run(w, 3, () => idle(), () => w.blind > 0); ok(w.blind > 1 && w.blind < 3 && got('flash'), 'blinded ' + w.blind);
    ok(w.speedFactor() > 0.5, 'still in control'); run(w, 3); ok(w.blind === 0, 'wears off');
});
test('overseer', () => {
    for (const mode of ['open', 'cloak', 'emp', 'rob']) {
        const w = arena(HALL), g = put(w, 'overseer', 10, 5, 0); w.p.x = mode === 'rob' ? 9 : 6; w.p.y = 5; g.skill = 0;
        run(w, 1, () => idle(), () => g.act === 'scan'); ok(g.wind >= 0.6 && got('scan'), 'telegraphed');
        if (mode === 'rob') { press(w); ok(g.robbed && g.state === 'stunned', 'battery out'); continue; }
        if (mode === 'emp') { w.run.gadgets.emp = 1; w.run.sel = 'emp'; w.step(DT, idle({ gadget: true })); ok(g.state === 'stunned' && g.act === '', 'EMP'); continue; }
        if (mode === 'cloak') { w.run.gadgets.cloak = 1; w.run.sel = 'cloak'; run(w, 0.8); w.step(DT, idle({ gadget: true })); }
        run(w, 1.3); ok((g.state === 'chase') === (mode === 'open'), 'scan ' + mode + ' ' + g.state);
    }
});
test('director', () => {
    const w = arena(['####################', '#........#.........#', '#........#.........#', '#........#.........#', '####################']), g = put(w, 'director', 16, 2, 0); g.skill = 0; w.p.x = 5; w.p.y = 2;
    w.lv.cams.push({ x: 1.2, y: 2, base: 0, sweep: 0, t: 0, speed: 1, ang: 0, range: 5.6, half: 0.36, meter: 0, off: 0 });
    run(w, 3, () => idle(), () => g.act === 'scan'); ok(g.act === 'scan' && g.wind >= 0.6, 'sees through the camera'); (w as any).signalLost(99); ok(g.state === 'stunned' && w.events.some((e) => e.name === 'NO SIGNAL'), 'loses the signal');
});
test('kane final', () => {
    const w = arena(HALL, { chapter: 10, id: 100, roster: ['kane'] }), g = put(w, 'kane', 12, 5, 0); ok(w.final, 'final'); w.lv.rooms[0].lit = false; w.p.x = 3; w.p.y = 5;
    item(w, 'safe', 3.5, 6.3, 1); run(w, 2, () => idle({ action: true }), () => w.bagged); ok(w.lv.rooms[0].lit && w.kaneT < 6, 'last stand'); w.p.inv = 99; (w as any).startChase(g); g.hunts = 2; g.skill = 0; g.shot = 9; w.p.x = 6; w.lv.light.fill(1);
    run(w, 2, () => idle(), () => g.act !== ''); ok(g.act === 'charge' && g.wind > 0.6, 'charges at the end ' + g.act);
});
test('searchlight', () => {
    const spot = () => ({ x: 5, y: 5, r: 1.6, pts: [5, 5, 5.2, 5], i: 0, speed: 0.1, meter: 0, off: 0 });
    for (const mode of ['stay', 'leave', 'emp', 'offline']) {
        const w = arena(HALL); w.lv.spots.push(spot()); w.p.x = 5; w.p.y = 5; if (mode === 'offline') w.offline = 9;
        if (mode === 'emp') { w.run.gadgets.emp = 1; w.run.sel = 'emp'; w.step(DT, idle({ gadget: true })); }
        const t = run(w, 3, (q) => (mode === 'leave' && q > 0.4 ? idle({ mx: 1 }) : idle()), () => w.alarms > 0); ok(mode === 'stay' ? w.alarms === 1 && t > 0.7 : w.alarms === 0, mode + ' alarms ' + w.alarms + ' ' + t);
    }
});
test('plates', () => {
    for (const [mag, n] of [[1, 1], [0.5, 0]]) { const w = arena(HALL), g = put(w, 'guard', 11, 5, 0); w.lv.plates.push({ x: 5.5, y: 5.5, t: 0 }); w.p.x = 3.5; w.p.y = 5.5; g.route = [11, 5]; g.wait = 99; delete seen.click; run(w, 2.6, () => idle({ mx: w.p.x < 5.5 ? mag : 0 })); ok((seen.click || 0) === n, 'clicks ' + seen.click + ' at ' + mag); if (n) ok(g.state !== 'patrol', 'heard'); }
});
test('decoy and cloak', () => {
    const w = arena(HALL), g = put(w, 'cop', 12, 5, Math.PI); w.p.x = 6; w.p.y = 5; w.p.ang = Math.PI / 2; (w as any).startChase(g); w.run.gadgets.decoy = 1; w.run.sel = 'decoy'; w.step(DT, idle({ gadget: true })); ok(w.decoys.length === 1 && w.gadgetsUsed === 1, 'placed');
    w.p.x = 2; w.p.y = 9; run(w, 0.2); ok((g.state as string) === 'investigate', 'chases the hologram'); run(w, 4, () => idle(), () => g.state === 'search'); ok(g.state === 'search' && g.fooled > 0 && w.hits === 0, 'grabs air');
    const a = arena(HALL), h = put(a, 'cop', 10, 5, Math.PI); a.p.x = 6; a.p.y = 5; a.run.gadgets.cloak = 1; a.run.sel = 'cloak'; a.step(DT, idle({ gadget: true })); run(a, 3.5, () => idle()); ok(h.meter === 0 && a.spotted === 0, 'invisible'); run(a, 2); ok(a.spotted > 0, 'wears off');
});
test('skeleton key and spare', () => {
    const w = arena(HALL, {}, ['spare']), s = item(w, 'safe', 5.5, 5.5, 3.8); w.p.x = 4.2; w.p.y = 5.5; w.run.gadgets.key = 2; w.run.sel = 'key'; w.step(DT, idle({ gadget: true })); ok(s.done && w.bagged && w.run.gadgets.key === 1, 'finishes the job');
    w.step(DT, idle({ gadget: true })); ok(w.run.gadgets.key === 1, 'not wasted'); w.run.gadgets.coin = 9; w.run.sel = 'coin'; for (let i = 0; i < 5; i++) w.step(DT, idle({ gadget: true })); ok(w.gadgetsUsed === 6 && w.run.gadgets.coin === 6, 'one in three free ' + w.run.gadgets.coin);
    const d = arena(['##########', '#...D....#', '##########']); d.lv.doors[0].locked = true; d.p.x = 3.4; d.p.y = 1.5; d.run.gadgets.key = 1; d.run.sel = 'key'; d.step(DT, idle({ gadget: true })); ok(!d.lv.doors[0].locked, 'opens a lock');
});
test('perks', () => {
    const w = arena(HALL, {}, ['nightowl']); w.p.lit = 0; const a = w.speedFactor(); w.p.lit = 1; ok(a > w.speedFactor() * 1.1, 'night owl');
    const s = arena(HALL, { objective: 'pickpocket' }, ['sleight']), g = put(s, 'guard', 6, 5, 0); g.mark = true; s.p.x = 6; s.p.y = 6.7; s.step(DT, idle()); ok(s.rob === g, 'from the side');
    const p = arena(HALL, {}, ['perfect']); item(p, 'safe', 5.5, 5.5, 3.8); p.p.x = 4.2; p.p.y = 5.5; p.step(DT, idle({ action: true })); ok(p.check!.width === 0.3, 'wide zone');
});
test('feel', () => {
    const w = arena(HALL), l = item(w, 'locker', 8.5, 5.5); w.p.x = 6.6; w.p.y = 5.5;
    w.step(DT, idle({ mx: 1, actionDown: true })); run(w, 0.14, () => idle({ mx: 1 }), () => !!w.p.hidden); ok(w.p.hidden === l, 'early press is buffered'); run(w, 0.3, () => idle({ mx: 1 })); ok(!!w.p.hidden, 'momentum does not pull the thief out'); run(w, 0.6, () => idle({ mx: 1 })); ok(!w.p.hidden, 'but a held stick does');
    const d = arena(['##########', '#...#....#', '#...D....#', '#...#....#', '##########']); d.p.x = 3; d.p.y = 2.05; run(d, 1.6, () => idle({ mx: 1 })); ok(d.p.x > 5, 'slides into a doorway ' + d.p.x + ',' + d.p.y);
    const g = arena(HALL), c = put(g, 'guard', 9, 5, Math.PI); g.p.x = 7; g.p.y = 5; const t = run(g, 3, () => idle({ mx: 1 }), () => c.state === 'chase'); ok(t > 0.2, 'time to react ' + t);
    const v = make({ objective: 'hack' }), r = v.lv.rooms[v.lv.vaultRoom]; v.guards = []; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (v.lv.tile(x, y) === T.FLOOR) { v.p.x = x + 0.5; v.p.y = y + 0.5; v.step(DT, idle()); if (v.actionLabel() === 'SEALED') ok(false, 'trapped in the vault'); }
});
test('alarm and backup', () => {
    let near = 0, n = 0, most = 0, stay = 0, longest = 0;
    for (let k = 0; k < 12; k++) {
        const w = make({ id: 80, seed: k + 1, roster: ['cop'] }), v = w.lv.rooms[w.lv.vaultRoom], t = (w as any).floorIn(Math.random, v.id); w.p.x = t[0]; w.p.y = t[1]; w.p.hidden = { type: 'locker', x: t[0], y: t[1], need: 0, progress: 0, done: false, room: v.id, link: -1, solid: false, face: 0 };
        for (let a = 0; a < 5; a++) { w.alarm = 0; w.raiseAlarm(w.p.x, w.p.y, 'Laser tripped!'); run(w, 14); }
        most = Math.max(most, w.guards.length);
        run(w, 60, () => { n++; if (w.guards.some((g) => dist(g.x, g.y, w.lv.exitX, w.lv.exitY) < 3)) { near++; stay += DT; longest = Math.max(longest, stay); } else stay = 0; return idle(); }); stay = 0;
    }
    ok(most > 3 && most <= 7, 'backup is limited ' + most); ok(longest < 10 && near / n < 0.15, `nobody camps at the van: ${longest.toFixed(1)}s at a time, ${(near / n).toFixed(2)} of the time`);
    const c = arena(HALL); c.p.x = 3; c.p.y = 5; c.raiseAlarm(3, 5, 'Laser tripped!'); run(c, 20); ok(c.guards.length === 0 && c.reinforce.length > 0, 'nobody appears in front of the thief');
});
test('near miss and chase style', () => {
    const w = arena(HALL), g = put(w, 'cop', 10, 5, Math.PI); w.p.x = 6; w.p.y = 5; run(w, 2, () => idle(), () => g.meter > 0.75); w.p.x = 1.6; w.p.y = 9; w.p.lit = 0; run(w, 2); ok(got('style:Close call') && w.spotted === 0, 'close call');
    const c = arena(HALL), h = put(c, 'guard', 10, 5, Math.PI); (c as any).startChase(h); c.p.x = 6; c.p.y = 5; run(c, 2, () => idle({ mx: -0.3 }), () => c.time > 7); c.p.hidden = item(c, 'locker', 1.5, 9.5); c.p.x = 1.5; c.p.y = 8.3; c.hits = 0; (c as any).chaseHits = 0; run(c, 12); ok(got('style:Slipped away'), 'slipped away');
    const k = arena(HALL); for (const x of [6, 9]) put(k, 'guard', x, 5, 0); k.p.x = 5; k.p.y = 5; press(k); k.p.x = 8; run(k, 1); press(k); ok(k.kos === 2 && got('style:Double takedown'), 'double takedown');
});
test('stars', () => {
    const w = arena(HALL, { goals: ['ghost', 'loot'], par: 50 }); w.lv.loot.push({ x: 9.5, y: 9.5, value: 5, kind: 0, taken: false }); w.bagged = true; w.p.x = 1.6; w.p.y = 1.5; w.step(DT, idle()); const r = w.result();
    ok(w.outcome === 'won' && r.stars === 3 && r.style === w.style, 'bitmask ' + r.stars);
});

// ================================================================ bots and fuzzing
const FREE: number[][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
/** Walks to the goal and works on whatever is there. */
function bot(w: World, s: { path: number[]; re: number }): Input {
    const p = w.p, g = w.goal(), i = idle(), l = w.actionLabel();
    if (p.hidden) { i.actionDown = true; return i; }
    if (l === 'ROB') { i.actionDown = true; return i; }
    if (['CRACK', 'HACK', 'STEAL', 'FREE', 'LIFT', 'DRILL', 'FIX', 'PICK'].indexOf(l) >= 0 && !(w.target && w.target.type === 'panel')) { i.action = true; i.actionDown = l === 'LIFT' && w.target!.need <= 0; return i; }
    s.re -= DT;
    if (s.re <= 0) {
        s.re = 0.35;
        let best: number[] | null = null;
        for (const [dx, dy] of FREE) { const x = g.x + dx, y = g.y + dy; if (w.lv.tile(Math.floor(x), Math.floor(y)) !== T.FLOOR && w.lv.tile(Math.floor(x), Math.floor(y)) !== T.DOOR) continue; const q = w.lv.path(p.x, p.y, x, y, false, true) || w.lv.path(p.x, p.y, x, y, false); if (q && (!best || q.length < best.length)) best = q; }
        s.path = best && best.length ? best : [g.x, g.y];
    }
    while (s.path.length > 2 && dist(p.x, p.y, s.path[0], s.path[1]) < 0.3) s.path.splice(0, 2);
    const d = dist(p.x, p.y, s.path[0], s.path[1]) || 1;
    if (d > 0.05) { i.mx = (s.path[0] - p.x) / d; i.my = (s.path[1] - p.y) / d; }
    return i;
}
function sane(w: World, tag: string): boolean {
    const n = fail.length, p = w.p, lv = w.lv, wall = (x: number, y: number) => lv.tile(Math.floor(x), Math.floor(y)) === T.WALL;
    if (!isFinite(p.x + p.y + p.ang + p.speed + w.style + w.loot + w.blind)) fail.push(tag + ' NaN thief');
    else if (lv.solidPlayer(Math.floor(p.x), Math.floor(p.y))) { const t = lv.tile(Math.floor(p.x), Math.floor(p.y)); if (t !== T.DOOR) fail.push(tag + ' thief inside tile ' + t); }
    for (const g of w.guards) if (!isFinite(g.x + g.y + g.ang + g.meter + g.t + g.wind)) fail.push(tag + ' NaN ' + g.id); else if (wall(g.x, g.y)) fail.push(tag + ' in wall ' + g.id);
    const f = w.follower; if (f && (!isFinite(f.x + f.y + f.ang) || wall(f.x, f.y))) fail.push(tag + ' friend in wall');
    if (w.carrying) for (const q of w.objectiveItems()) if (!q.done) fail.push(tag + ' statue doubled');
    return fail.length === n;
}
const ALL = Object.keys(ENEMIES) as EnemyId[], OBJ: Objective[] = ['safe', 'artifacts', 'hack', 'pickpocket', 'heavy', 'rescue', 'drill'];
function harden(w: World, r: () => number) {
    const lv = w.lv, any = () => [1 + r() * (lv.w - 2), 1 + r() * (lv.h - 2)];
    for (let k = 0; k < 2; k++) { const a = any(), b = any(), c = any(); lv.spots.push({ x: a[0], y: a[1], r: 1.7, pts: [...a, ...b, ...c], i: 0, speed: 1.4, meter: 0, off: 0 }); }
    for (let k = 0; k < 8; k++) { const a = any(); if (lv.tile(Math.floor(a[0]), Math.floor(a[1])) === T.FLOOR) lv.plates.push({ x: Math.floor(a[0]) + 0.5, y: Math.floor(a[1]) + 0.5, t: 0 }); }
}
const FUZZ = Number(process.env.FUZZ || 260);
let t0 = Date.now(), steps = 0, stepMs = 0, worst = 0;
const won: Record<string, number> = {};
for (let k = 0; k < FUZZ; k++) {
    const r = mulberry(k * 7717 + 3), o = OBJ[k % OBJ.length], id = 1 + Math.floor(r() * 100), roster: EnemyId[] = [];
    for (let i = 0; i < 14; i++) roster.push(ALL[(k + i * 5 + Math.floor(r() * 3)) % ALL.length]);
    const w = make({ id, chapter: 1 + Math.floor((id - 1) / 10), theme: THEMES[k % THEMES.length].id, objective: o, seed: k * 31 + 7, roster, mod: pick(r, ['none', 'blackout', 'timer', 'lockdown'] as const) }, PERK_IDS.filter(() => r() < 0.4));
    harden(w, r);
    const tag = `${o}/${k}`, st = { path: [] as number[], re: 0 };
    let inp = idle(), hold = 0;
    try {
        for (let t = 0; w.time < 75 && !w.outcome; t++) {
            w.p.hp = Math.max(w.p.hp, 3);
            if (hold-- <= 0) { hold = 5 + Math.floor(r() * 50); const a = r() * 6.28, m = r() < 0.25 ? 0 : r() < 0.4 ? 0.5 : 1; inp = idle({ mx: Math.cos(a) * m, my: Math.sin(a) * m, action: r() < 0.5 }); }
            // Half random, half purposeful, so that the late stages of a job are fuzzed too.
            const step = Math.floor(w.time / 6) % 2 ? bot(w, st) : { ...inp };
            step.actionDown = step.actionDown || r() < 0.03; step.dash = r() < 0.01;
            if (r() < 0.004) { const g = pick(r, GADGET_IDS) as GadgetId; w.run.gadgets[g] = 1; w.run.sel = g; step.gadget = true; }
            const a = process.hrtime.bigint(); w.step(DT, step); stepMs += Number(process.hrtime.bigint() - a) / 1e6; steps++;
            note(w); if (!sane(w, tag)) break;
            ok(typeof w.actionLabel() === 'string' && w.goalText().length > 0 && isFinite(w.goal().x), tag + ' HUD');
        }
        // Whatever happened, a persistent thief can still finish.
        for (; w.time < 420 && !w.outcome;) { w.p.hp = 3; w.p.inv = 1; w.step(DT, bot(w, st)); note(w); if (!sane(w, tag)) break; }
        ok(w.outcome === 'won', `${tag} stuck at ${w.p.x.toFixed(1)},${w.p.y.toFixed(1)} goal ${w.goalText()} ${w.goal().x.toFixed(1)},${w.goal().y.toFixed(1)} label ${w.actionLabel()} friend ${JSON.stringify(w.follower)} drill ${JSON.stringify(w.drill)}`);
        if (w.outcome === 'won') won[o] = (won[o] || 0) + 1;
    } catch (e) { fail.push(tag + ' threw ' + (e as Error).stack); }
    worst = Math.max(worst, w.guards.length);
}
console.log(`fuzz ${FUZZ} jobs in ${((Date.now() - t0) / 1000).toFixed(0)}s, step ${(stepMs / steps).toFixed(3)}ms with up to ${worst} guards, finished ${JSON.stringify(won)}`);
ok(stepMs / steps < 0.4, 'step too slow');
console.log(`world: ${checks} checks, ${fail.length} failures`);
if (fail.length) { fail.slice(0, 25).forEach((f) => console.log(' -', f)); process.exit(1); }
