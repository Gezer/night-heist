// Level design tool. Bundle with esbuild, then:
//   node levelcheck.cjs                 check all campaign levels and a sample of night-run contracts
//   node levelcheck.cjs dump 7 12-15    draw levels (also: dump ring court ...; add seed=123 to try a seed)
//   node levelcheck.cjs search [ids]    look for better seeds; add "write" to store them and the par times in levels.ts
import * as fs from 'fs';
import { LEVELS } from '../assets/scripts/levels';
import { Contract, ENEMIES, LevelDef, MODS, ModId, Objective, Plan, STAGES, THEMES, enemyRoster, levelContract } from '../assets/scripts/data';
import { Level, T, generate, patrolRoutes } from '../assets/scripts/level';
import { dist, mulberry } from '../assets/scripts/util';

const PLANS: Plan[] = ['rooms', 'ring', 'hall', 'wings', 'maze', 'court', 'tower', 'corridor'];
const at = (lv: Level, x: number, y: number) => lv.idx(Math.floor(x), Math.floor(y));
const beside = (lv: Level, f: Int16Array, x: number, y: number) => { let b = -1; const i = at(lv, x, y); for (const d of [0, 1, -1, lv.w, -lv.w]) if (f[i + d] >= 0 && (b < 0 || f[i + d] < b)) b = f[i + d]; return b; };
const routesOf = (c: Contract, lv: Level) => { const r = mulberry(c.seed ^ 0x5bd1e995); return patrolRoutes(lv, r, enemyRoster(r, c)); };

const rosterOf = (c: Contract) => enemyRoster(mulberry(c.seed ^ 0x5bd1e995), c);

/** Walks every guard round his route and returns, for each tile of the way in, the share of time it is being looked at. */
function exposure(c: Contract, lv: Level, routes: number[][], way: number[]): number[] {
    const seen = way.map(() => 0), roster = rosterOf(c), N = 160, STEP = 0.5, open = lv.doors.map((d) => d.open);
    lv.doors.forEach((d) => { d.open = d.a === lv.startRoom || d.b === lv.startRoom ? 0 : 1; }); // the worst case: doors stand open
    const eyes: number[][] = way.map(() => []);
    routes.forEach((o, g) => {
        const def = ENEMIES[roster[g]], line: number[] = [];
        if (def.still) for (let k = 0; k < N; k++) line.push(o[0], o[1], Math.atan2(o[3] - o[1], o[2] - o[0]) + Math.sin(k * 0.25) * 0.75);
        else {
            let x = o[0], y = o[1], a = 0, ri = 2 % o.length, path: number[] = [], wait = 1.5;
            for (let k = 0; k < N; k++) {
                let go = def.walk * STEP;
                if (wait > 0) { wait -= STEP; go = 0; }
                while (go > 0) {
                    if (!path.length) { path = lv.path(x, y, o[ri], o[ri + 1], !!def.fly) || []; ri = (ri + 2) % o.length; if (!path.length) { wait = 1.5; break; } }
                    const d = dist(x, y, path[0], path[1]);
                    if (d > 0.01) a = Math.atan2(path[1] - y, path[0] - x);
                    if (d <= go) { x = path[0]; y = path[1]; go -= d; path.splice(0, 2); if (!path.length) { wait = 1.5; break; } } else { x += Math.cos(a) * go; y += Math.sin(a) * go; go = 0; }
                }
                line.push(x, y, a);
            }
        }
        way.forEach((i, w) => { const px = (i % lv.w) + 0.5, py = Math.floor(i / lv.w) + 0.5; for (let k = 0; k < N; k++) { const d = dist(line[k * 3], line[k * 3 + 1], px, py); if (d < def.range * 0.85 && (d < 0.8 || Math.cos(Math.atan2(py - line[k * 3 + 1], px - line[k * 3]) - line[k * 3 + 2]) > Math.cos(def.half)) && lv.los(line[k * 3], line[k * 3 + 1], px, py)) eyes[w][k] = 1; } });
    });
    lv.doors.forEach((d, i) => { d.open = open[i]; });
    eyes.forEach((e, w) => { for (let k = 0; k < N; k++) if (e[k]) seen[w] += 1 / N; });
    return seen;
}

export function judge(c: Contract, lv: Level) {
    const bad: string[] = [], dull: string[] = [];
    let score = 100;
    const lose = (n: number, why: string) => { if (n > 0) { score -= n; dull.push(`${why} -${n.toFixed(0)}`); } };
    const d = c.level, all = lv.flood(lv.exitX, lv.exitY), open = lv.flood(lv.exitX, lv.exitY, true), noVault = lv.flood(lv.exitX, lv.exitY, false, lv.vaultRoom);
    const start = lv.rooms[lv.startRoom], vault = lv.rooms[lv.vaultRoom], doors = (id: number) => lv.doors.filter((q) => q.a === id || q.b === id);
    // ---- hard rules
    for (let i = 0; i < lv.grid.length; i++) if ((lv.grid[i] === T.FLOOR || lv.grid[i] === T.DOOR) && all[i] < 0) { bad.push('cut off floor'); break; }
    for (const it of lv.items) {
        if (beside(lv, all, it.x, it.y) < 0) bad.push('unreachable ' + it.type);
        if (it.room !== lv.vaultRoom && beside(lv, noVault, it.x, it.y) < 0) bad.push(it.type + ' only through the vault');
        if (it.type === 'terminal' && beside(lv, open, it.x, it.y) < 0) bad.push('terminal behind a lock');
        if (it.need > 0 && ['safe', 'statue', 'cell'].indexOf(it.type) >= 0 && it.room !== lv.vaultRoom) bad.push(it.type + ' outside the vault');
    }
    const n = (t: string) => lv.items.filter((i) => i.type === t).length, want: Record<Objective, [string, number]> = { safe: ['safe', 1], artifacts: ['artifact', 3], hack: ['terminal', c.stage >= 7 ? 3 : 2], pickpocket: ['safe', 1], heavy: ['statue', 1], rescue: ['cell', 1], drill: ['safe', 1] };
    if (n(want[c.objective][0]) !== want[c.objective][1]) bad.push('objective items missing');
    for (const p of lv.pickups) if (p.type === 'card' && open[at(lv, p.x, p.y)] < 0) bad.push('card behind a lock');
    for (const l of lv.loot) if (all[at(lv, l.x, l.y)] < 0) bad.push('loot unreachable');
    for (const m of lv.cams) if (lv.los(m.x, m.y, lv.exitX, lv.exitY) || lv.roomOf(m.x, m.y) === start) bad.push('camera on the start');
    for (const l of lv.lasers) if (lv.roomOf((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2) === start) bad.push('laser in the start room');
    for (const s of lv.spots) for (let i = 0; i < s.pts.length; i += 2) { const k = (i + 2) % s.pts.length; for (let t = 0; t <= 1; t += 0.05) if (dist(s.pts[i] + (s.pts[k] - s.pts[i]) * t, s.pts[i + 1] + (s.pts[k + 1] - s.pts[i + 1]) * t, lv.exitX, lv.exitY) < s.r + 2) { bad.push('searchlight on the exit'); break; } }
    for (const p of lv.plates) if (all[at(lv, p.x, p.y)] < 5) bad.push('plate at the start');
    if (d) for (const [have, need, name] of [[lv.cams.length, d.cams, 'cameras'], [lv.lasers.length, d.lasers, 'lasers'], [lv.spots.length, d.spots, 'searchlights'], [lv.plates.length, d.plates, 'plates']] as [number, number, string][]) if (have !== need) bad.push(`${have} of ${need} ${name}`);
    const routes = routesOf(c, lv), roster = rosterOf(c);
    routes.forEach((o, i) => {
        if (o.length < 2) { bad.push('no route'); return; }
        const still = ENEMIES[roster[i]].still;
        if (all[at(lv, o[0], o[1])] < 8) bad.push('guard starts near the van');
        if (!still && o.length < 4) lose(6, 'guard has a single stop');
        for (let k = 0; !still && k < o.length; k += 2) {
            const p = lv.path(o[k], o[k + 1], o[(k + 2) % o.length], o[(k + 3) % o.length], !!ENEMIES[roster[i]].fly) || [];
            for (let q = 0; q < p.length; q += 2) if (lv.roomOf(p[q], p[q + 1]) === start) { bad.push('route through the start room'); break; }
        }
    });
    if (d) { // what the tips promise
        if (d.id === 13 && n('vent') < 2) bad.push('no vent to show');
        if (d.id === 15 && !lv.glass.some((v) => v > 0)) bad.push('no glass to show');
        if (d.id === 18 && !lv.doors.some((q) => q.locked && q.a !== lv.vaultRoom && q.b !== lv.vaultRoom)) bad.push('no locked side room to show');
        if (d.id === 7 && n('switch') < 5) bad.push('no switches to show');
        if (d.id === 4 && n('locker') < 3) bad.push('no lockers to show');
    }
    if (d) { // what the bosses need
        const has = (e: string) => d.roster.indexOf(e as any) >= 0;
        if (has('director') && lv.cams.length < 4) bad.push('the Director needs four cameras');
        if (has('fox') && (n('locker') < 4 || n('switch') < 3)) bad.push('the Fox needs lockers and switches');
        if (has('sarge') && !lv.rooms.some((q) => q.w * q.h > 60)) bad.push('the sergeant needs room to charge');
    }
    // ---- taste
    let path = 0, px = lv.exitX, py = lv.exitY;
    const goals = lv.items.filter((i) => i.type === 'terminal').concat(lv.items.filter((i) => i.type === want[c.objective][0] && i.type !== 'terminal' || c.objective === 'hack' && i.type === 'safe'));
    const legs = goals.slice();
    while (legs.length) { const f = lv.flood(px, py); legs.sort((a, b) => (a.type === 'safe' ? 1 : 0) - (b.type === 'safe' ? 1 : 0) || beside(lv, f, a.x, a.y) - beside(lv, f, b.x, b.y)); const g = legs.shift()!; path += Math.max(0, beside(lv, f, g.x, g.y)); const i = at(lv, g.x, g.y); for (const s of [1, -1, lv.w, -lv.w]) if (f[i + s] >= 0) { px = ((i + s) % lv.w) + 0.5; py = Math.floor((i + s) / lv.w) + 0.5; break; } }
    const last = goals.filter((g) => g.room === lv.vaultRoom)[0] || goals[goals.length - 1], back = Math.max(0, all[at(lv, px, py)]), whole = path + back, target = (lv.w + lv.h) * 0.72;
    const deep = Math.max(0, ...goals.map((g) => beside(lv, all, g.x, g.y)));
    lose(Math.max(0, target - deep) * 1.6, 'prize too close');
    lose(Math.max(0, deep - target * 1.7) * 0.8, 'walk too long');
    const cuts = lv.rooms.filter((q) => { // rooms everybody has to cross
        if (q === start || q === vault) return false;
        const f = lv.flood(lv.exitX, lv.exitY, false, q.id);
        return beside(lv, f, last.x, last.y) < 0;
    });
    lose(cuts.length * (d && d.plan === 'corridor' || lv.rooms.some((q) => q.kind === 'court') ? 4 : 7), 'only one way through');
    const dead = lv.rooms.filter((q) => q !== start && q !== vault && q.links.length < 2 && doors(q.id).length < 2);
    lose(dead.length * 3, 'dead ends');
    if (doors(vault.id).length < 2) lose(12, 'one vault door');
    if (doors(start.id).length < 2) lose(8, 'one way out of the start');
    const per = (lv.doors.length * 2) / lv.rooms.length;
    lose(Math.max(0, per - 3.9) * 8 + Math.max(0, 2.1 - per) * 12, 'door count');
    const empty = lv.rooms.filter((q) => q !== start && q.kind !== 'hall' && !lv.items.some((i) => i.room === q.id && (i.need > 0 || i.type === 'vent' || i.type === 'locker')) && lv.loot.filter((l) => lv.roomOf(l.x, l.y) === q).length < 1);
    lose(empty.length * 4, 'pointless rooms');
    for (const q of lv.rooms) {
        const a = q.w * q.h, ratio = Math.max(q.w, q.h) / Math.min(q.w, q.h);
        if (q.kind === 'room' && ratio > 2.6) lose(3, 'sausage room');
        if (q.kind !== 'hall' && a >= 30) { // open floor should be near something that blocks sight
            let naked = 0, floor = 0, solid = 0;
            for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) {
                if (lv.tile(x, y) !== T.FLOOR) { solid++; continue; }
                floor++;
                let near = false;
                for (let j = -2; j <= 2 && !near; j++) for (let i = -2; i <= 2; i++) if (lv.tile(x + i, y + j) === T.TALL) { near = true; break; }
                if (!near) naked++;
            }
            lose((Math.max(0, naked / floor - 0.4) * a) / 6, 'bare room');
            lose((Math.max(0, solid / a - 0.42) * a) / 4, 'cramped room');
        }
    }
    const hides = lv.items.filter((i) => i.type === 'locker'), first = Math.min(99, ...routes.map((o) => all[at(lv, o[0], o[1])]));
    if (!d || d.id > 3) lose(Math.max(0, 3 - hides.length) * 5, 'few hiding spots');
    if (d && d.id > 12 && n('vent') < 2) lose(d.id === 13 ? 40 : 3, 'no vent');
    lose(Math.max(0, 11 - first) * 2, 'guard early');
    if (d && d.id > 3 && routes.length > 1) { // the way in should be contested
        const f = lv.flood(last.x === px ? px : px, py);
        lose(Math.max(0, Math.min(99, ...routes.map((o) => { let m = 99; for (let i = 0; i < o.length; i += 2) if (f[at(lv, o[i], o[i + 1])] >= 0) m = Math.min(m, f[at(lv, o[i], o[i + 1])]); return m; })) - 7) * 2, 'prize unguarded');
    }
    // ---- the way in: watched, but never all the time, with a place to hide close by
    const way: number[] = [];
    for (const g of goals) {
        let i = at(lv, g.x, g.y);
        for (const s of [1, -1, lv.w, -lv.w]) if (all[i + s] >= 0 && (all[i] < 0 || all[i + s] < all[i])) i += s;
        for (let k = 0; k < 200 && all[i] > 0; k++) { if (way.indexOf(i) < 0) way.push(i); for (const s of [1, -1, lv.w, -lv.w]) if (all[i + s] === all[i] - 1) { i += s; break; } }
    }
    const eyes = exposure(c, lv, routes, way), most = Math.max(0, ...eyes), mean = eyes.reduce((a, b) => a + b, 0) / Math.max(1, way.length), want0 = d ? 0.03 + d.id * 0.0007 : 0.05;
    lose(Math.max(0, most - 0.55) * 60, 'a tile watched ' + Math.round(most * 100) + '% of the time');
    lose(Math.max(0, mean - want0 * 3.5) * 150, 'way in too exposed');
    lose(Math.max(0, want0 - mean) * 300, 'way in hardly watched');
    if (hides.length) lose(Math.max(0, Math.max(...way.map((i) => Math.min(...hides.map((q) => dist(q.x, q.y, (i % lv.w) + 0.5, Math.floor(i / lv.w) + 0.5))))) - 7.5) * 2, 'far from any locker');
    const cross = new Set(way.map((i) => lv.roomAt[i]).filter((i) => i >= 0 && i !== lv.startRoom && i !== lv.vaultRoom)), size = lv.rooms.map((q) => q.w * q.h), avg = size.reduce((a, b) => a + b, 0) / size.length;
    lose(Math.max(0, 3 - cross.size) * 4, 'way in crosses few rooms');
    lose(Math.max(0, 0.4 - Math.sqrt(size.reduce((a, b) => a + (b - avg) * (b - avg), 0) / size.length) / avg) * 25, 'rooms all alike');
    const vd = doors(vault.id);
    if (vd.length > 1) lose(Math.max(0, 6 - Math.abs(vd[0].x - vd[1].x) - Math.abs(vd[0].y - vd[1].y)) * 1.5, 'vault doors side by side');
    const used = new Set<number>();
    routes.forEach((o) => { for (let i = 0; i < o.length; i += 2) used.add(lv.roomAt[at(lv, o[i], o[i + 1])]); });
    if (routes.length > 2) lose(Math.max(0, 0.5 - used.size / lv.rooms.length) * 40, 'patrols clumped');
    // Time for a decent player: a mix of sneaking and running, the work itself, and some waiting.
    const work = goals.reduce((a, g) => a + (c.objective === 'drill' ? 0 : g.need), 0) + (doors(vault.id).some((q) => q.locked && !q.hard) ? 2.4 : 0) + (c.objective === 'drill' ? last.need + 20 : 0) + (c.objective === 'pickpocket' ? 9 : 0);
    const slow = c.objective === 'heavy' || c.objective === 'rescue' ? 1.3 : 1;
    const par = Math.round((path / 2.5 + (back / 2.7) * slow + work + 6 + Math.min(18, routes.length * 2.2) + (lv.cams.length + lv.lasers.length + lv.spots.length) * 1.1) / 5) * 5;
    return { score, bad, dull, path, whole, par, most, mean, cuts: cuts.length, routes };
}

function draw(c: Contract, lv: Level): string {
    const g: string[] = [];
    for (let i = 0; i < lv.grid.length; i++) {
        const t = lv.grid[i], rm = lv.roomAt[i] >= 0 ? lv.rooms[lv.roomAt[i]] : null, door = t === T.DOOR ? lv.doors[lv.doorAt[i]] : null;
        g.push(t === T.WALL ? '#' : door ? (door.hard ? 'H' : door.locked ? 'L' : '+') : t === T.TALL ? 'T' : t === T.LOW ? 'o' : lv.glass[i] ? '%' : rm && rm.lit ? '.' : ' ');
    }
    const set = (x: number, y: number, s: string) => { g[at(lv, x, y)] = s; };
    for (const s of lv.spots) for (let i = 0; i < s.pts.length; i += 2) { const k = (i + 2) % s.pts.length, n = Math.ceil(dist(s.pts[i], s.pts[i + 1], s.pts[k], s.pts[k + 1])); for (let t = 0; t < n; t++) { const q = at(lv, s.pts[i] + ((s.pts[k] - s.pts[i]) * t) / n, s.pts[i + 1] + ((s.pts[k + 1] - s.pts[i + 1]) * t) / n); if (g[q] === ' ' || g[q] === '.') g[q] = '*'; } }
    for (const l of lv.lasers) for (let k = 0; k < Math.max(l.x1 - l.x0, l.y1 - l.y0); k++) set(l.x0 + (l.y0 === l.y1 ? k + 0.5 : 0), l.y0 + (l.y0 === l.y1 ? 0 : k + 0.5), l.y0 === l.y1 ? '=' : '|');
    for (const l of lv.loot) set(l.x, l.y, '$');
    for (const p of lv.pickups) set(p.x, p.y, { card: 'k', heart: 'h', gadget: 'g' }[p.type]);
    for (const p of lv.plates) set(p.x, p.y, '_');
    for (const it of lv.items) set(it.x, it.y, { safe: 'S', terminal: 't', artifact: 'A', locker: 'K', vent: 'v', switch: 's', panel: 'P', statue: 'U', cell: 'C' }[it.type]);
    for (const m of lv.cams) set(m.x, m.y, '^');
    routesOf(c, lv).forEach((o, i) => { for (let k = 0; k < o.length; k += 2) set(o[k], o[k + 1], (i < 10 ? String(i) : String.fromCharCode(87 + i))); });
    set(lv.exitX, lv.exitY, 'X');
    const rows: string[] = [];
    for (let y = lv.h - 1; y >= 0; y--) rows.push(g.slice(y * lv.w, (y + 1) * lv.w).join(''));
    return rows.join('\n');
}

const ids = (args: string[]) => { const out: number[] = []; for (const a of args) { const m = /^(\d+)(?:-(\d+))?$/.exec(a); if (m) for (let i = +m[1]; i <= +(m[2] || m[1]); i++) out.push(i); } return out; };
const args = process.argv.slice(2), mode = args[0] || 'check', seedArg = args.map((a) => /^seed=(\d+)$/.exec(a)).filter((m) => m)[0];
const report = (c: Contract) => { const lv = generate(c), j = judge(c, lv), d = c.level; return `${d ? `${d.id} ${d.name} [${d.plan}/${d.objective}/${d.mod}] ${d.roster.join(' ')}` : `${c.theme}/${c.objective}/s${c.stage}`} seed ${c.seed}  score ${j.score.toFixed(0)} watched ${(j.mean * 100).toFixed(0)}%/${(j.most * 100).toFixed(0)}% path ${j.path}/${j.whole} par ${j.par} rooms ${lv.rooms.length} doors ${lv.doors.length}\n${j.bad.concat(j.dull).join('; ')}\n${draw(c, lv)}\n`; };

if (mode === 'dump') {
    for (const p of args.filter((a) => (PLANS as string[]).indexOf(a) >= 0)) for (const [w, h] of p === 'tower' ? [[17, 25], [20, 27]] : [[22, 17], [31, 24]]) {
        const d: LevelDef = { ...LEVELS[45], plan: p as Plan, w, h, cams: 1, lasers: 2, spots: 0, plates: 0, objective: 'safe', seed: seedArg ? +seedArg[1] : 11 };
        console.log(report(levelContract(d)));
    }
    for (const i of ids(args)) console.log(report(levelContract(seedArg ? { ...LEVELS[i - 1], seed: +seedArg[1] } : LEVELS[i - 1])));
} else if (mode === 'search') {
    const only = ids(args), tries = 110, seeds = LEVELS.map((d) => d.seed), pars = LEVELS.map((d) => d.par), end = Date.now() + 550000;
    for (const d of LEVELS) {
        if (only.length && only.indexOf(d.id) < 0) continue;
        let best = -1e9, line = '';
        for (let k = 0; k < tries && Date.now() < end; k++) {
            const seed = d.key * 10000 + k, c = levelContract({ ...d, seed });
            let lv: Level;
            try { lv = generate(c); } catch (e) { continue; }
            const j = judge(c, lv), v = j.bad.length ? -1000 - j.bad.length : j.score;
            if (v > best) { best = v; seeds[d.key - 1] = seed; pars[d.key - 1] = j.par; line = `${j.score.toFixed(0)} seen ${(j.mean * 100).toFixed(0)}/${(j.most * 100).toFixed(0)} par ${j.par} ${j.bad.concat(j.dull).join('; ')}`; }
        }
        console.log(String(d.id).padStart(3), d.plan.padEnd(8), d.objective.padEnd(10), seeds[d.key - 1], line);
    }
    if (args.indexOf('write') >= 0) {
        const file = 'assets/scripts/levels.ts', rows = (a: number[]) => { let s = ''; for (let i = 0; i < a.length; i += 10) s += '    ' + a.slice(i, i + 10).join(', ') + ',\n'; return s; };
        let s = fs.readFileSync(file, 'utf8');
        s = s.replace(/(const SEEDS: number\[\] = \[\n)[^\]]*\]/, (_, a) => a + rows(seeds) + ']').replace(/(const PARS: number\[\] = \[\n)[^\]]*\]/, (_, a) => a + rows(pars) + ']');
        fs.writeFileSync(file, s);
        console.log('levels.ts updated');
    }
} else {
    const fail: string[] = [], names = new Set<string>();
    let worst = 0, total = 0, low = 0;
    LEVELS.forEach((d, i) => {
        const tag = `level ${d.id}`;
        if (d.id !== i + 1 || d.chapter !== Math.floor(i / 10) + 1) fail.push(tag + ' numbering');
        if (d.name.length > 26 || names.has(d.name) || /[\u2013\u2014]/.test(d.name + (d.tip || ''))) fail.push(tag + ' name ' + d.name);
        names.add(d.name);
        if (d.goals[0] === d.goals[1]) fail.push(tag + ' goals');
        for (const e of d.roster) if (!ENEMIES[e]) fail.push(`${tag} unknown enemy ${e}`);
        if (d.tip && d.tip.length > 75) fail.push(tag + ' tip too long');
        if (i > 1 && [d, LEVELS[i - 1], LEVELS[i - 2]].every((q) => q.objective === 'safe')) fail.push(tag + ' third safe in a row');
        if (i && d.goals.slice().sort().join() === LEVELS[i - 1].goals.slice().sort().join()) fail.push(tag + ' same goals as the level before');
        const alarmed = d.cams + d.lasers + d.spots > 0 || d.mod === 'timer' || d.roster.some((e) => ENEMIES[e].radio);
        if (d.goals.indexOf('quiet') >= 0 && (!alarmed || d.mod === 'timer')) fail.push(tag + ' quiet makes no sense');
        const prev = LEVELS[i - 1];
        if (prev && prev.plan === d.plan) fail.push(tag + ' feels like its neighbour');
        const c = levelContract(d), a = performance.now(), lv = generate(c), ms = performance.now() - a;
        if (i > 4) { worst = Math.max(worst, ms); total += ms; }
        const again = generate(c);
        if (JSON.stringify([again.items, again.loot, again.doors, again.props, Array.from(again.grid)]) !== JSON.stringify([lv.items, lv.loot, lv.doors, lv.props, Array.from(lv.grid)])) fail.push(tag + ' is not deterministic');
        const j = judge(c, lv);
        for (const b of j.bad) fail.push(`${tag} ${b}`);
        if (j.score < 70) { low++; console.log(`${tag} scores ${j.score.toFixed(0)}: ${j.dull.join('; ')}`); }
    });
    if (LEVELS.filter((d) => d.goals.indexOf('nohit') >= 0).length > 25) fail.push('nohit on too many levels');
    console.log(`campaign: avg ${(total / 95).toFixed(1)}ms, worst ${worst.toFixed(1)}ms, ${low} below 70, ${fail.length} failures`);
    let nights = 0, sum = 0;
    for (let s = 0; s < STAGES; s++) for (const th of THEMES.filter((t) => s >= t.from && s <= t.to)) for (const o of th.objectives) for (const mod of Object.keys(MODS) as ModId[]) for (let k = 0; k < 6; k++) {
        const c: Contract = { theme: th.id, objective: o, mod, stage: s, seed: 7000 * s + k * 77 + nights, pay: 1000, risk: 1 }, j = judge(c, generate(c));
        nights++;
        sum += j.score;
        for (const b of j.bad) fail.push(`night ${th.id}/${o}/${mod}/s${s}/${c.seed} ${b}`);
    }
    console.log(`night run: ${nights} levels, average score ${(sum / nights).toFixed(0)}`);
    if (fail.length) { console.log('FAILURES', fail.length); fail.slice(0, 25).forEach((f) => console.log(' -', f)); process.exit(1); }
    console.log('all levels pass');
}
