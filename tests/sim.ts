// Headless checks: every level must be solvable, and a simple bot must be able to finish it.
import { makeContracts, newRun, STAGES, UPGRADE_IDS, UpgradeId, MODS, ModId, THEMES, Contract, Objective } from '../assets/scripts/data';
import { generate, T } from '../assets/scripts/level';
import { World, Input } from '../assets/scripts/world';
import { mulberry, dist } from '../assets/scripts/util';

const up = {} as Record<UpgradeId, number>;
UPGRADE_IDS.forEach((u) => (up[u] = 0));
const fail: string[] = [];
let levels = 0;
const contracts: Contract[] = [];
for (let s = 0; s < STAGES; s++) for (const th of THEMES.filter((t) => s >= t.from && s <= t.to)) for (const o of th.objectives) for (const mod of Object.keys(MODS) as ModId[]) for (let k = 0; k < 4; k++)
    contracts.push({ theme: th.id, objective: o as Objective, mod, stage: s, seed: 1000 * s + k * 77 + contracts.length, pay: 1000, risk: 1 });

let t0 = Date.now(), worst = 0;
for (const c of contracts) {
    const a = Date.now();
    const lv = generate(c);
    worst = Math.max(worst, Date.now() - a);
    levels++;
    const tag = `${c.theme}/${c.objective}/${c.mod}/s${c.stage}/${c.seed}`;
    const flood = (vault: boolean) => {
        const seen = new Set<number>([lv.idx(Math.floor(lv.exitX), Math.floor(lv.exitY))]), st = [...seen];
        while (st.length) { const i = st.pop()!; for (const d of [1, -1, lv.w, -lv.w]) { const n = i + d, t = lv.grid[n]; if (seen.has(n) || (t !== T.FLOOR && t !== T.DOOR)) continue; if (!vault && t === T.DOOR && lv.doors[lv.doorAt[n]].locked) continue; seen.add(n); st.push(n); } }
        return seen;
    };
    const all = flood(true), open = flood(false);
    const near = (s: Set<number>, x: number, y: number) => { const i = lv.idx(Math.floor(x), Math.floor(y)); return s.has(i) || s.has(i + 1) || s.has(i - 1) || s.has(i + lv.w) || s.has(i - lv.w); };
    for (const it of lv.items) if (!near(all, it.x, it.y)) fail.push(tag + ' unreachable ' + it.type);
    for (const it of lv.items) if (it.type === 'terminal' && !near(open, it.x, it.y)) fail.push(tag + ' terminal behind sealed door');
    for (const p of lv.pickups) if (p.type === 'card' && !near(open, p.x, p.y)) fail.push(tag + ' card behind lock');
    for (const l of lv.loot) if (!near(all, l.x, l.y)) fail.push(tag + ' loot unreachable');
}
console.log(`levels ${levels}, avg ${((Date.now() - t0) / levels).toFixed(2)}ms, worst ${worst}ms, failures ${fail.length}`);

// ---- bots
function play(c: Contract, god: boolean, careful: boolean) {
    const run = newRun(1, up, '');
    const w = new World(c, run);
    let path: number[] = [], re = 0;
    const inp: Input = { mx: 0, my: 0, action: false, actionDown: false, dash: false, gadget: false };
    const limit = 400;
    while (!w.outcome && w.time < limit) {
        if (god) { w.p.hp = 3; w.p.inv = 1; }
        const g = w.goal(), p = w.p;
        re -= 1 / 30;
        inp.mx = inp.my = 0; inp.action = inp.actionDown = inp.dash = inp.gadget = false;
        const chased = w.guards.some((q) => q.state === 'chase');
        const atGoal = !w.bagged && dist(p.x, p.y, g.x, g.y) < 1.25 && w.target && w.target.need > 0;
        const door = w.lockedDoor();
        if (atGoal && !(chased && careful)) inp.action = true;
        else if (door && !door.hard && !w.target && (god || !chased)) inp.action = true;
        else {
            if (careful && w.victim && !w.victim.seen) inp.actionDown = true;
            if (re <= 0) {
                re = 0.4;
                // Items are solid, so aim for the closest free neighbour.
                let best: number[] | null = null;
                for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = g.x + dx, y = g.y + dy; if (w.lv.tile(Math.floor(x), Math.floor(y)) !== T.FLOOR) continue; const q = w.lv.path(p.x, p.y, x, y, false, true) || w.lv.path(p.x, p.y, x, y, false); if (q && (!best || q.length < best.length)) best = q; }
                path = best && best.length ? best : [g.x, g.y];
            }
            while (path.length > 2 && dist(p.x, p.y, path[0], path[1]) < 0.3) path.splice(0, 2);
            if (path.length) {
                const d = dist(p.x, p.y, path[0], path[1]) || 1;
                let m = chased || !careful ? 1 : 0.6;
                // Careful bot waits while a cone is ahead.
                if (careful && !chased && w.p.seenBy > 0.05) m = -0.6;
                if (careful && !chased && w.guards.some((q) => q.vis > 0.9 && q.state !== 'ko' && dist(q.x, q.y, p.x, p.y) < q.def.range + 0.7 && Math.cos(q.ang) * (p.x - q.x) + Math.sin(q.ang) * (p.y - q.y) > 0)) m = w.p.seenBy > 0 ? -1 : 0;
                for (const l of w.lv.lasers) { const hz = l.y0 === l.y1, k = hz ? Math.abs(p.y - l.y0) : Math.abs(p.x - l.x0); const inside = hz ? p.x > l.x0 && p.x < l.x1 : p.y > l.y0 && p.y < l.y1; if (inside && k < 0.75 && k > 0.25 && !chased) { const left = l.active ? 0 : l.period - l.t; if (left < 0.75) m = 0; } }
                inp.mx = ((path[0] - p.x) / d) * m; inp.my = ((path[1] - p.y) / d) * m;
                if (chased && p.dashCd <= 0) inp.dash = true;
                if (chased && careful && run.gadgets.smoke > 0 && w.guards.some((q) => q.state === 'chase' && dist(q.x, q.y, p.x, p.y) < 2)) { run.sel = 'smoke'; inp.gadget = true; }
            }
        }
        w.step(1 / 30, inp);
        w.events.length = 0;
        if (!isFinite(p.x) || !isFinite(p.y)) { fail.push('NaN player'); break; }
        for (const q of w.guards) if (!isFinite(q.x) || w.lv.tile(Math.floor(q.x), Math.floor(q.y)) === T.WALL) { fail.push(`guard ${q.id} in wall ${c.theme}/${c.seed}`); return w; }
    }
    return w;
}
t0 = Date.now();
for (const mode of ['god', 'careful', 'rush']) {
    const row: string[] = [];
    for (let s = 0; s < STAGES; s++) {
        let win = 0, n = 0, time = 0, spotted = 0;
        for (let k = 0; k < (mode === 'god' ? 250 : 40); k++) {
            const c = makeContracts(mulberry(s * 100 + k + 5), s)[0];
            const w = play(c, mode === 'god', mode === 'careful');
            n++;
            if (w.outcome === 'won') win++; else if (mode === 'god') fail.push(`god bot stuck: ${c.theme}/${c.objective}/${c.mod}/s${s}/${c.seed} at ${w.p.x.toFixed(1)},${w.p.y.toFixed(1)} goal ${w.goalText()} ${w.goal().x},${w.goal().y} target ${w.target && w.target.type} door ${JSON.stringify(w.lockedDoor())} hidden ${!!w.p.hidden}`);
            time += w.time; spotted += w.spotted;
        }
        row.push(`s${s}: ${Math.round((win / n) * 100)}% ${Math.round(time / n)}s sp${(spotted / n).toFixed(1)}`);
    }
    console.log(mode.padEnd(8), row.join(' | '));
}
console.log(`bots took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (fail.length) { console.log('FAILURES', fail.length); fail.slice(0, 12).forEach((f) => console.log(' -', f)); process.exit(1); }
console.log('all checks passed');
