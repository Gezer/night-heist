// Headless checks: every building must be sound, and bots must be able to finish every job.
// Parts run side by side: node .cache/sim.cjs [--workers 5] [--only build|levels|campaign|night]
import { CHAPTERS, Contract, ENEMIES, LEVELS_PER_CHAPTER, LevelDef, levelContract, makeContracts, MODS, ModId, newRun, STAGES, STAR_GOALS, THEMES, UPGRADE_IDS, UpgradeId } from '../assets/scripts/data';
import { setLang } from '../assets/scripts/i18n';
import { generate, Level, T } from '../assets/scripts/level';
import { LEVELS } from '../assets/scripts/levels';
import { angDiff, dist, mulberry } from '../assets/scripts/util';
import { World } from '../assets/scripts/world';
import { play, playLevel, Preset } from './bot';
import { arg, runAll, serve } from './pool';

interface Job { kind: 'build' | 'levels' | 'campaign' | 'night'; at: number; n?: number; preset?: Preset }
interface Done { kind: Job['kind']; at: number; preset?: Preset; fail: string[]; n: number; worst: number; win: number; time: number; spotted: number }

const up = {} as Record<UpgradeId, number>;
UPGRADE_IDS.forEach((u) => (up[u] = 0));

// ---------------------------------------------------------------- one building
/** The parts of a level that decide how it plays: the same seed must give the same building. */
const print = (lv: Level) => JSON.stringify([lv.w, lv.h, Array.from(lv.grid).join(''), lv.doors, lv.items, lv.loot, lv.pickups, lv.lasers, lv.cams, lv.spots, lv.plates, lv.exitX, lv.exitY]);

function building(c: Contract, tag: string, fail: string[]): Level {
    const lv = generate(c), bad = (m: string) => fail.push(`${tag} ${m}`);
    const flood = (pass: (d: { locked: boolean; hard: boolean }) => boolean) => {
        const seen = new Set<number>([lv.idx(Math.floor(lv.exitX), Math.floor(lv.exitY))]), st = [...seen];
        while (st.length) { const i = st.pop()!; for (const d of [1, -1, lv.w, -lv.w]) { const n = i + d, t = lv.grid[n]; if (seen.has(n) || (t !== T.FLOOR && t !== T.DOOR)) continue; if (t === T.DOOR && !pass(lv.doors[lv.doorAt[n]])) continue; seen.add(n); st.push(n); } }
        return seen;
    };
    const all = flood(() => true), noHard = flood((d) => !d.hard), open = flood((d) => !d.locked), cell = (x: number, y: number) => lv.idx(Math.floor(x), Math.floor(y));
    const near = (s: Set<number>, x: number, y: number) => { const i = cell(x, y); return s.has(i) || s.has(i + 1) || s.has(i - 1) || s.has(i + lv.w) || s.has(i - lv.w); };
    if (lv.tile(Math.floor(lv.exitX), Math.floor(lv.exitY)) !== T.FLOOR) bad('van is not on the floor');
    for (let i = 0; i < lv.grid.length; i++) { const x = i % lv.w, y = Math.floor(i / lv.w); if ((x === 0 || y === 0 || x === lv.w - 1 || y === lv.h - 1) && lv.grid[i] !== T.WALL) { bad(`outer wall is open at ${x},${y}`); break; } }
    for (let i = 0; i < lv.grid.length; i++) if ((lv.grid[i] === T.FLOOR || lv.grid[i] === T.DOOR) && !all.has(i)) { bad(`floor cut off at ${i % lv.w},${Math.floor(i / lv.w)}`); break; }
    for (const it of lv.items) if (!near(all, it.x, it.y)) bad('unreachable ' + it.type);
    for (const l of lv.loot) if (!near(all, l.x, l.y)) { bad('loot unreachable'); break; }
    for (const p of lv.pickups) if (!near(all, p.x, p.y)) bad(p.type + ' unreachable');
    for (const p of lv.pickups) if (p.type === 'card' && !near(open, p.x, p.y)) bad('card behind a lock');
    for (const p of lv.plates) if (lv.tile(Math.floor(p.x), Math.floor(p.y)) !== T.FLOOR) bad('plate off the floor');
    const need = ({ safe: 'safe', hack: 'terminal', artifacts: 'artifact', heavy: 'statue', rescue: 'cell', drill: 'safe', pickpocket: 'safe' } as Record<string, string>)[c.objective];
    const n = lv.items.filter((i) => i.type === need).length;
    if (!n) bad(`no ${need} for ${c.objective}`);
    if (c.objective === 'artifacts' && n !== 3) bad(`${n} artifacts`);
    // Doors that only a mission step opens: they must really seal the vault, and the step itself must be outside.
    if (c.objective === 'hack' || c.objective === 'pickpocket') {
        const v = lv.rooms[lv.vaultRoom];
        if (!lv.doors.some((d) => d.hard)) bad('vault is not sealed');
        for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x; x < v.x + v.w; x++) if (noHard.has(lv.idx(x, y))) { bad('way around the sealed door'); y = 999; break; }
        for (const it of lv.items) { if (it.type === 'terminal' && !near(noHard, it.x, it.y)) bad('terminal behind the sealed door'); if (it.type === 'vent' && it.link >= 0 && !near(noHard, it.x, it.y)) bad('vent into the sealed vault'); }
    } else if (lv.doors.some((d) => d.hard)) bad('sealed door without a way to open it');
    return lv;
}

/** Nobody may see the van before the player had a chance to move. */
function safeStart(w: World, tag: string, fail: string[]) {
    const lv = w.lv, x = lv.exitX, y = lv.exitY, bad = (m: string) => fail.push(`${tag} ${m}`);
    for (const g of w.guards) {
        const d = dist(g.x, g.y, x, y);
        if (d < 4 && lv.los(g.x, g.y, x, y)) bad(`${g.id} starts ${d.toFixed(1)} tiles from the van`);
        else if (d < g.def.range && Math.abs(angDiff(g.ang, Math.atan2(y - g.y, x - g.x))) < g.def.half && lv.los(g.x, g.y, x, y)) bad(`${g.id} looks at the van at the start`);
    }
    for (const c of lv.cams) if (dist(c.x, c.y, x, y) < c.range && Math.abs(angDiff(c.base, Math.atan2(y - c.y, x - c.x))) < c.half + c.sweep && lv.los(c.x, c.y, x, y)) bad('camera covers the van');
    for (const s of lv.spots) for (let i = 0; i < s.pts.length; i += 2) if (dist(s.pts[i], s.pts[i + 1], x, y) < s.r + 0.3) { bad('searchlight passes over the van'); break; }
    for (const p of lv.plates) if (dist(p.x, p.y, x, y) < 1) bad('plate under the van');
}

function levelRules(def: LevelDef, lv: Level, tag: string, fail: string[]) {
    const bad = (m: string) => fail.push(`${tag} ${m}`), ch = CHAPTERS[def.chapter - 1], n = ((def.id - 1) % LEVELS_PER_CHAPTER) + 1;
    if (def.chapter !== Math.floor((def.id - 1) / LEVELS_PER_CHAPTER) + 1) bad('wrong chapter');
    if (def.theme !== ch.theme) bad(`theme ${def.theme} in the ${ch.theme} chapter`);
    for (const e of def.roster) if (!ENEMIES[e]) bad('unknown enemy ' + e);
    if (n === LEVELS_PER_CHAPTER) for (const b of ch.boss) if (def.roster.indexOf(b) < 0) bad(`boss ${b} is missing`);
    if (def.goals.length !== 2 || def.goals[0] === def.goals[1]) bad('needs two different star goals');
    for (const g of def.goals) if (!STAR_GOALS[g]) bad('unknown goal ' + g);
    if (!(def.par >= 15 && def.par <= 300)) bad('strange par ' + def.par);
    if (lv.w !== def.w || lv.h !== def.h) bad(`is ${lv.w}x${lv.h}, planned ${def.w}x${def.h}`);
    const count = (what: string, has: number, want: number) => { if (has < want) bad(`${has} ${what}, planned ${want}`); };
    count('cameras', lv.cams.length, def.cams); count('lasers', lv.lasers.length, def.lasers); count('searchlights', lv.spots.length, def.spots); count('plates', lv.plates.length, def.plates);
}

// ---------------------------------------------------------------- jobs
function work(j: Job): Done {
    const fail: string[] = [], out: Done = { kind: j.kind, at: j.at, preset: j.preset, fail, n: 0, worst: 0, win: 0, time: 0, spotted: 0 };
    if (j.kind === 'build') {
        let k0 = 0;
        for (const th of THEMES.filter((t) => j.at >= t.from && j.at <= t.to)) for (const objective of th.objectives) for (const mod of Object.keys(MODS) as ModId[]) for (let k = 0; k < 4; k++) {
            const c: Contract = { theme: th.id, objective, mod, stage: j.at, seed: 1000 * j.at + 77 * k + ++k0, pay: 1000, risk: 1 }, tag = `${c.theme}/${objective}/${mod}/s${j.at}/${c.seed}`, a = Date.now(), lv = building(c, tag, fail);
            out.worst = Math.max(out.worst, Date.now() - a);
            if (k === 0 && print(generate(c)) !== print(lv)) fail.push(tag + ' differs when built again');
            safeStart(new World(c, newRun(k, up, '')), tag, fail);
            out.n++;
        }
    } else if (j.kind === 'levels') {
        for (const def of LEVELS.slice(j.at, j.at + 20)) {
            const c = levelContract(def), tag = `level ${def.id}`, a = Date.now(), lv = building(c, tag, fail);
            out.worst = Math.max(out.worst, Date.now() - a);
            if (print(generate(c)) !== print(lv)) fail.push(tag + ' differs when built again');
            levelRules(def, lv, tag, fail);
            safeStart(new World(c, newRun(def.seed, up, '')), tag, fail);
            out.n++;
        }
    } else if (j.kind === 'campaign') {
        // A bot that cannot be hurt proves that the level can be finished. One with a sensible kit must manage now and then.
        for (const def of LEVELS.slice(j.at, j.at + 5)) {
            const r = playLevel(def, 'god', def.id, [], 'best', 400);
            out.n++; out.time += r.time;
            if (r.outcome === 'won') out.win++; else fail.push(`level ${def.id} cannot be finished: ${r.error || r.where}`);
            let won = false;
            for (let k = 0; k < 16 && !won; k++) { const q = playLevel(def, k < 6 ? 'decent' : 'expert', def.id * 100 + k); if (q.error) fail.push(`level ${def.id}: ${q.error}`); won = q.outcome === 'won'; }
            if (!won) fail.push(`level ${def.id} was lost 16 times in a row`);
        }
    } else {
        for (let k = 0; k < j.n!; k++) {
            const c = makeContracts(mulberry(j.at * 100 + k + 5), j.at)[0], r = play(c, newRun(k, up, ''), { preset: j.preset!, seed: k + 1 }, 400), tag = `${c.theme}/${c.objective}/${c.mod}/s${j.at}/${c.seed}`;
            out.n++; out.time += r.time; out.spotted += r.spotted;
            if (r.outcome === 'won') out.win++; else if (j.preset === 'god') fail.push(`${tag} cannot be finished: ${r.error || r.where}`);
            if (r.error && j.preset !== 'god') fail.push(`${tag}: ${r.error}`);
        }
    }
    return out;
}

// ---------------------------------------------------------------- report
/** Lowest win rate of a decent bot per night run stage, entered with full hearts and no tricks. A safety net, not a target. */
const FLOOR = [0.85, 0.75, 0.65, 0.6, 0.55, 0.55, 0.5, 0.3];

async function main() {
    const t0 = Date.now(), only = arg('only', ''), jobs: Job[] = [], fail: string[] = [];
    if (LEVELS.length !== 100) fail.push(`${LEVELS.length} levels instead of 100`);
    LEVELS.forEach((d, i) => { if (d.id !== i + 1) fail.push(`level at place ${i + 1} has id ${d.id}`); });
    const names = LEVELS.map((d) => d.name), twice = names.filter((n, i) => names.indexOf(n) !== i);
    if (twice.length) fail.push('level names used twice: ' + [...new Set(twice)].join(', '));
    for (let i = 95; i >= 0; i -= 5) jobs.push({ kind: 'campaign', at: i });
    for (let s = STAGES - 1; s >= 0; s--) { for (const preset of ['novice', 'decent', 'expert', 'god'] as Preset[]) jobs.push({ kind: 'night', at: s, n: preset === 'god' ? 80 : 40, preset }); jobs.push({ kind: 'build', at: s }); }
    for (let i = 0; i < LEVELS.length; i += 20) jobs.push({ kind: 'levels', at: i });
    const r = await runAll<Job, Done>(__filename, jobs.filter((j) => !only || j.kind === only), Number(arg('workers', '5')));
    for (const d of r) fail.push(...d.fail);
    const sum = (k: Job['kind'], f: (d: Done) => number) => r.filter((d) => d.kind === k).reduce((a, d) => a + f(d), 0);
    const line = (k: Job['kind'], label: string) => { if (sum(k, (d) => d.n)) console.log(`${label}: ${sum(k, (d) => d.n)} checked, slowest ${Math.max(...r.filter((d) => d.kind === k).map((d) => d.worst))}ms, ${sum(k, (d) => d.fail.length)} failures`); };
    line('build', 'night run buildings'); line('levels', 'campaign buildings');
    if (sum('campaign', (d) => d.n)) console.log(`campaign: ${sum('campaign', (d) => d.win)} of ${sum('campaign', (d) => d.n)} levels can be finished, ${(sum('campaign', (d) => d.time) / sum('campaign', (d) => d.n)).toFixed(0)}s for a perfect thief`);
    const total = {} as Record<Preset, number>;
    for (const preset of ['god', 'novice', 'decent', 'expert'] as Preset[]) {
        const row = r.filter((d) => d.kind === 'night' && d.preset === preset).sort((a, b) => a.at - b.at);
        total[preset] = row.reduce((a, d) => a + d.win / d.n, 0);
        if (row.length) console.log(preset.padEnd(7), row.map((d) => `s${d.at}: ${Math.round((d.win / d.n) * 100)}% ${Math.round(d.time / d.n)}s sp${(d.spotted / d.n).toFixed(1)}`).join(' | '));
        if (preset === 'decent') for (const d of row) if (d.win / d.n < FLOOR[d.at]) fail.push(`night run stage ${d.at} is too hard: a decent bot wins ${Math.round((d.win / d.n) * 100)}%, at least ${Math.round(FLOOR[d.at] * 100)}% wanted`);
    }
    if (total.expert < total.novice) fail.push('skill does not pay: novice bots win more than expert ones');
    console.log(`sim took ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    if (fail.length) { console.log('FAILURES', fail.length); fail.slice(0, 25).forEach((f) => console.log(' -', f)); process.exit(1); }
    console.log('all checks passed');
}

setLang('en');
if (!serve(work)) main().catch((e) => { console.error(e); process.exit(1); });
