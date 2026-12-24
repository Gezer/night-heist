// Plays the whole campaign with bots of different skill and prints what needs balancing.
// npm run balance -- [--n 20] [--levels 1-30,45] [--workers 6] [--presets novice,decent,expert] [--kit typical|best|none] [--json out.json] [--night]
import * as fs from 'node:fs';
import { GADGET_IDS, LevelDef, makeContracts, newRun, offerPerks, STAGES, StarGoal, UPGRADE_IDS, UpgradeId } from '../assets/scripts/data';
import { setLang } from '../assets/scripts/i18n';
import { LEVELS, levelById } from '../assets/scripts/levels';
import { mulberry } from '../assets/scripts/util';
import { Kit, Play, play, playLevel, Preset } from './bot';
import { arg, flag, runAll, serve } from './pool';

interface Job { id: number; n: number; presets: Preset[]; kit: Kit; night?: boolean }
interface Tally { n: number; win: number; time: number; best: number; median: number; hearts: number; spotted: number; alarms: number; kos: number; gadgets: number; stuck: number }
interface Row { id: number; god: boolean; error: string; by: Partial<Record<Preset, Tally>>; goals: { goal: StarGoal; rate: number; ok: boolean }[]; both: boolean; none: number; causes: Record<string, number>; seenBy: Record<string, number>; par: number; where: string }

const median = (a: number[]) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const tally = (r: Play[]): Tally => {
    const won = r.filter((p) => p.outcome === 'won'), avg = (f: (p: Play) => number, a = r) => (a.length ? a.reduce((s, p) => s + f(p), 0) / a.length : 0);
    return { n: r.length, win: won.length / r.length, time: avg((p) => p.time, won), best: won.length ? Math.min(...won.map((p) => p.time)) : 0, median: median(won.map((p) => p.time)), hearts: avg((p) => p.hearts), spotted: avg((p) => p.spotted), alarms: avg((p) => p.alarms), kos: avg((p) => p.kos), gadgets: avg((p) => p.gadgets), stuck: r.filter((p) => !p.outcome).length };
};

function level(job: Job): Row {
    const def = levelById(job.id), row: Row = { id: job.id, god: true, error: '', by: {}, goals: [], both: false, none: 0, causes: {}, seenBy: {}, par: 0, where: '' };
    for (let k = 0; k < 2; k++) { const r = playLevel(def, 'god', k, [], job.kit, 420); if (r.outcome !== 'won') { row.god = false; row.where = r.where; } row.error = row.error || r.error; }
    const met = def.goals.map(() => 0);
    let runs = 0;
    const look = (r: Play) => { row.error = row.error || r.error; if (r.outcome !== 'won') return; const h = def.goals.map((g) => r.goals.indexOf(g) >= 0); h.forEach((v, i) => { if (v) met[i]++; }); if (h[0] && h[1]) row.both = true; };
    for (const preset of job.presets) {
        const list: Play[] = [];
        for (let k = 0; k < job.n; k++) { const r = playLevel(def, preset, job.id * 1000 + k, [], job.kit); list.push(r); look(r); runs++; if (preset !== 'expert' && r.cause) row.causes[r.cause] = (row.causes[r.cause] || 0) + 1; for (const s in r.seenBy) row.seenBy[s] = (row.seenBy[s] || 0) + r.seenBy[s]; }
        row.by[preset] = tally(list);
    }
    // The same decent player with empty pockets: shows how much of the difficulty the kit takes away.
    for (let k = 0; k < job.n; k++) if (playLevel(def, 'decent', job.id * 1000 + 300 + k, [], 'none').outcome === 'won') row.none += 1 / job.n;
    const rate = met.map((m) => m / Math.max(1, runs));
    // Speed runs give the par; the other attempts try for the stars nobody got by accident.
    const quick: number[] = [];
    for (let k = 0; k < 6; k++) { const r = playLevel(def, 'expert', job.id * 1000 + 500 + k, ['fast'], job.kit); look(r); if (r.outcome === 'won') quick.push(r.time); }
    def.goals.forEach((g, i) => { for (let k = 0; k < 16 && !met[i]; k++) look(playLevel(def, 'expert', job.id * 1000 + 600 + k + i * 50, [g], job.kit)); });
    for (let k = 0; k < 16 && !row.both; k++) look(playLevel(def, 'expert', job.id * 1000 + 700 + k, def.goals, job.kit));
    row.goals = def.goals.map((goal, i) => ({ goal, rate: rate[i], ok: met[i] > 0 }));
    // Collecting everything takes longer, so a level that asks for both gets a par that allows it.
    if (def.goals.indexOf('loot') >= 0 && def.goals.indexOf('fast') >= 0) { quick.length = 0; for (let k = 0; k < 6; k++) { const r = playLevel(def, 'expert', job.id * 1000 + 800 + k, ['loot', 'fast'], job.kit); if (r.outcome === 'won') quick.push(r.time); } }
    row.par = quick.length ? Math.ceil((median(quick) * 1.35) / 5) * 5 : 0;
    return row;
}

/** Night run heists: every stage on its own with the tricks and gadgets a normal run would have by then. */
function night(job: Job): Record<string, number[]> {
    const up = {} as Record<UpgradeId, number>, out: Record<string, number[]> = {};
    UPGRADE_IDS.forEach((u) => (up[u] = 0));
    for (const preset of job.presets) {
        let win = 0, time = 0, hearts = 0, spotted = 0;
        for (let k = 0; k < job.n; k++) {
            const r = mulberry(job.id * 1009 + k * 7), c = makeContracts(r, job.id)[0], run = newRun(k, up, '');
            if (job.kit !== 'none') for (let s = 0; s < job.id; s++) { const p = offerPerks(r, run, 3)[0]; run.perks.push(p); if (p === 'heart') { run.maxHp++; run.hp++; } if (p === 'pockets') for (const g of GADGET_IDS) run.gadgets[g]++; if (s % 2) run.gadgets[GADGET_IDS[Math.floor(r() * GADGET_IDS.length)]]++; }
            const q = play(c, run, { preset, seed: k + 1 });
            if (q.outcome === 'won') { win++; time += q.time; } hearts += q.hearts; spotted += q.spotted;
        }
        out[preset] = [win / job.n, time / Math.max(1, win), hearts / job.n, spotted / job.n];
    }
    return out;
}

// ---------------------------------------------------------------- report
/** First tries of a decent player with a typical kit: 95% in chapter 1 falling to 62% in chapter 10, sawtooth inside a chapter, 4 and 7 are breathers, 9 the exam. */
const TOOTH = [6, 4, 2, 7, 0, -2, 6, -4, -10, -9];
export const target = (def: LevelDef) => Math.max(20, Math.min(99, 95 - ((def.chapter - 1) * 33) / 9 + TOOTH[(def.id - 1) % 10])) / 100;
const pc = (v: number | undefined) => (v === undefined ? '  - ' : (Math.round(v * 100) + '%').padStart(4));
const top = (o: Record<string, number>) => Object.keys(o).sort((a, b) => o[b] - o[a])[0] || '';

async function main() {
    const t0 = Date.now(), n = Number(arg('n', '20')), workers = Number(arg('workers', '6')), presets = arg('presets', 'novice,decent,expert').split(',') as Preset[], kit = arg('kit', 'typical') as Kit, json = arg('json', '');
    if (flag('night')) {
        const jobs: Job[] = [];
        for (let s = 0; s < STAGES; s++) jobs.push({ id: s, n, presets, kit, night: true });
        const rows = await runAll<Job, Record<string, number[]>>(__filename, jobs, workers);
        console.log(`night run, ${n} heists per stage, each entered with full hearts${kit === 'none' ? ', no tricks' : ' and one trick per finished heist'}`);
        console.log('stage  ' + presets.map((p) => `${p}: win time hearts spotted`.padEnd(36)).join(''));
        rows.forEach((r, s) => console.log(String(s).padEnd(7) + presets.map((p) => `${pc(r[p][0])}  ${r[p][1].toFixed(0)}s  ${r[p][2].toFixed(1)}  ${r[p][3].toFixed(1)}`.padEnd(36)).join('')));
        if (json) fs.writeFileSync(json, JSON.stringify(rows, null, 1));
        return;
    }
    const want = new Set<number>();
    for (const part of arg('levels', '1-' + LEVELS.length).split(',')) { const [a, b] = part.split('-').map(Number); for (let i = a; i <= (b || a); i++) if (i >= 1 && i <= LEVELS.length) want.add(i); }
    const jobs = [...want].map((id) => ({ id, n, presets, kit }));
    const rows = await runAll<Job, Row>(__filename, jobs, workers, (d) => { if (process.stderr.isTTY) process.stderr.write(`\r${d}/${jobs.length} `); });
    if (process.stderr.isTTY) process.stderr.write('\r');
    console.log('  #  objective  crew     ' + presets.map((p) => p.padStart(8)).join('') + '  no kit  want  time  par>fit  hearts seen  stars (share of runs, - never)  main trouble');
    const flags: string[] = [];
    let chapter = 0;
    for (const r of rows) {
        const def = levelById(r.id), d = r.by.decent || r.by[presets[0]]!, e = r.by.expert || d, goal = target(def), bad: string[] = [];
        if (def.chapter !== chapter) { chapter = def.chapter; console.log(`-- chapter ${chapter} --`); }
        if (r.error) bad.push('ERROR ' + r.error);
        if (!r.god) bad.push('UNFINISHABLE, god bot stuck ' + r.where);
        // Few runs are noisy: allow two standard errors on top of the tolerance.
        const slack = 0.1 + 2 * Math.sqrt((goal * (1 - goal)) / d.n);
        if (d.win < goal - slack) bad.push(`too hard, ${pc(d.win).trim()} for ${pc(goal).trim()}`);
        if (d.win > goal + slack) bad.push(`too easy, ${pc(d.win).trim()} for ${pc(goal).trim()}`);
        const stuck = presets.reduce((a, p) => a + r.by[p]!.stuck, 0);
        if (stuck > n * presets.length * 0.1) bad.push(`${stuck} runs ran out of time`);
        for (const g of r.goals) if (!g.ok) bad.push(`star "${g.goal}" never reached`);
        if (r.goals.every((g) => g.ok) && !r.both) bad.push('both stars never reached in one run');
        for (const g of r.goals) if (g.ok && g.rate > 0.9) bad.push(`star "${g.goal}" is free (${pc(g.rate).trim()})`);
        if (r.par && def.goals.indexOf('fast') >= 0 && (def.par < r.par * 0.8 || def.par > r.par * 1.35)) bad.push(`par ${def.par} should be about ${r.par}`);
        if (e.time > 110 || (e.win > 0 && e.time < 20)) bad.push(`takes ${e.time.toFixed(0)}s, design says 30 to 100`);
        if (bad.length) flags.push(`${String(r.id).padStart(3)} ${def.name}: ${bad.join('; ')}`);
        const crew = def.roster.length + (def.cams ? '+' + def.cams + 'c' : '') + (def.lasers ? '+' + def.lasers + 'l' : '') + (def.spots ? '+' + def.spots + 's' : '');
        console.log(`${String(r.id).padStart(3)}  ${def.objective.padEnd(10)} ${crew.padEnd(9).slice(0, 9)}` + presets.map((p) => pc(r.by[p]!.win).padStart(7)).join(' ') + `    ${pc(r.none)}  ${pc(goal)}  ${d.time.toFixed(0).padStart(3)}s  ${String(def.par).padStart(3)}>${String(r.par || '?').padEnd(3)}   ${d.hearts.toFixed(1)}   ${d.spotted.toFixed(1)}   ${r.goals.map((g) => `${g.goal} ${g.rate > 0 ? pc(g.rate).trim() : g.ok ? 'hard' : '-'}`).join(', ').padEnd(28)} ${r.both ? '3*' : '  '}  ${top(r.causes)}${top(r.seenBy) ? ', seen by ' + top(r.seenBy) : ''}${bad.length ? '  <<' : ''}`);
    }
    const chapters = [...new Set(rows.map((r) => levelById(r.id).chapter))], main = (r: Row) => (r.by.decent || r.by[presets[0]]!).win;
    console.log('\nchapter averages, ' + (presets.indexOf('decent') >= 0 ? 'decent' : presets[0]) + ' (wanted): ' + chapters.map((c) => { const q = rows.filter((r) => levelById(r.id).chapter === c), avg = (f: (r: Row) => number) => q.reduce((a, r) => a + f(r), 0) / q.length; return `${c}: ${pc(avg(main)).trim()}, no kit ${pc(avg((r) => r.none)).trim()} (${pc(avg((r) => target(levelById(r.id)))).trim()})`; }).join('  '));
    const jump = rows.filter((r, i) => i && rows[i - 1].id === r.id - 1 && r.id % 10 !== 1 && main(r) < main(rows[i - 1]) - 0.45).map((r) => r.id);
    if (jump.length) console.log('sudden jumps in difficulty at: ' + jump.join(', '));
    console.log(flags.length ? `\n${flags.length} levels to look at:\n${flags.join('\n')}` : '\nnothing stands out');
    console.log(`\n${rows.length} levels, ${n} runs per skill, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    if (json) fs.writeFileSync(json, JSON.stringify(rows.map((r) => ({ ...r, name: levelById(r.id).name, target: target(levelById(r.id)), currentPar: levelById(r.id).par })), null, 1));
    if (flag('strict') && rows.some((r) => !r.god || r.error)) process.exit(1);
}

setLang('en');
if (!serve((job: Job) => (job.night ? night(job) : level(job)))) main().catch((e) => { console.error(e); process.exit(1); });
