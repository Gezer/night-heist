// Players keep their progress through every update. This test guards that promise:
//   - permanent names in tests/ids.json may be added to, but never vanish or come to mean another level
//   - every sample in tests/saves still loads completely
// After adding content: npm test -- save --write. It only ever adds names.
import * as fs from 'node:fs';
import { sys } from 'cc';
import { ENEMIES, GADGETS, LevelDef, MODS, PERKS, THEMES, UPGRADES } from '../assets/scripts/data';
import { LEVELS } from '../assets/scripts/levels';
import { SCENES } from '../assets/scripts/story';
import { KEY, UPGRADE_STEPS, VERSION, loadSave, merge, readSave, refresh, store, writeSave } from '../assets/scripts/save';
import { BADGES, OUTFITS, claim, current, hasOutfit, hasPerk, unlocked } from '../assets/scripts/ui/progress';

let checks = 0;
const bad: string[] = [], ok = (v: boolean, what: string) => { checks++; if (!v) bad.push(what); };
const same = (a: unknown, b: unknown, what: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const box = (sys.localStorage as any).box as Record<string, string>, clean = () => { for (const k in box) delete box[k]; };

// ---- names in saves are for ever
const file = 'tests/ids.json', list = (a: string[]) => a.reduce((o, k) => { o[k] = ''; return o; }, {} as Record<string, string>);
const now: Record<string, Record<string, string>> = {
    levels: LEVELS.reduce((o, d) => { o[d.key] = d.name; return o; }, {} as Record<string, string>), tricks: list(Object.keys(PERKS)), gadgets: list(Object.keys(GADGETS)), upgrades: list(Object.keys(UPGRADES)), enemies: list(Object.keys(ENEMIES)),
    outfits: list(OUTFITS.map((o) => o.id)), badges: list(BADGES.map((b) => b.id)), scenes: list(Object.keys(SCENES)), places: list(THEMES.map((t) => t.id)), modifiers: list(Object.keys(MODS)),
};
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
if (process.argv.includes('--write')) { for (const g in now) old[g] = { ...now[g], ...(old[g] || {}) }; fs.writeFileSync(file, JSON.stringify(old, null, 1) + '\n'); }
for (const g in now) for (const k in now[g]) if (!old[g] || !(k in old[g])) bad.push(`new name ${g}/${k}: run "npm test -- save --write"`);
for (const g in old) for (const k in old[g]) {
    if (!(k in now[g])) ok(g === 'levels', `${g}/${k} is gone. Players may own it: bring it back, or rename it in stored data with an UPGRADE_STEPS entry and change tests/ids.json`);
    else ok(now[g][k] === old[g][k], `level number ${k} was "${old[g][k]}" and is now "${now[g][k]}". A different level needs a new number; for a new title only, change tests/ids.json`);
}
ok(new Set(LEVELS.map((d) => d.key)).size === LEVELS.length, 'two levels share a permanent number');
same(KEY, 'night-heist-v1', 'the place where progress is stored');
for (let v = 1; v < VERSION; v++) ok(!!UPGRADE_STEPS[v], `UPGRADE_STEPS[${v}] is missing`);

// ---- samples written by published versions
for (const f of fs.readdirSync('tests/saves')) {
    const raw = JSON.parse(fs.readFileSync('tests/saves/' + f, 'utf8')), want = JSON.parse(JSON.stringify(raw)), back = JSON.parse(JSON.stringify(writeSave(readSave(raw))));
    if (want.v !== VERSION) continue; // older formats change shape; their own checks belong to the step that converts them
    for (const k in want) if (k !== 'run') same(back[k], want[k], `${f}, ${k}`);
    ok(!want.run || !!back.run, `${f}: the night run in progress was lost`);
    if (want.run) for (const k in want.run) same(back.run[k], want.run[k], `${f}, run.${k}`);
}

// ---- levels move, arrive, leave and change
const keep = LEVELS.slice(), arrange = (a: LevelDef[]) => { LEVELS.length = 0; a.forEach((d, i) => LEVELS.push({ ...d, id: i + 1 })); };
const sample = () => ({ v: 1, born: 5, stars: { 7: 7, 8: 3, 9: 1 }, times: { 7: 21.5, 8: 33 }, skipped: { 10: true }, fails: { 11: 2 } } as any), at = (key: number) => LEVELS.filter((d) => d.key === key)[0].id;
{
    const a = keep.slice(); [a[6], a[41]] = [a[41], a[6]]; arrange(a);
    const s = readSave(sample());
    same([at(7), s.stars[42], s.times[42], s.stars[7]], [42, 7, 21.5, undefined], 'stars follow a level that moved');
    same(writeSave(s).stars, sample().stars, 'moved levels are stored under their own number');
}
{
    arrange([...keep.slice(0, 3), { ...keep[0], key: 101 }, ...keep.slice(3)]);
    const s = readSave(sample());
    same([s.stars[at(7)], s.stars[at(8)], s.stars[4]], [7, 3, undefined], 'stars stay in place when a level is added before them');
    ok(unlocked(s, at(10)) && unlocked(s, at(11)) && !unlocked(s, at(12)), 'a level added in the middle locks nothing'); same(current(s), at(11), 'the next level after one was added');
}
{
    arrange(keep.filter((d) => d.key !== 8));
    const s = readSave(sample());
    same([s.stars[at(7)], s.stars[at(9)]], [7, 1], 'the others keep their stars when a level is removed');
    same(writeSave(s).stars, sample().stars, 'stars of a removed level stay in storage'); same(writeSave(s).times, sample().times, 'times of a removed level stay in storage');
}
{
    arrange(keep.map((d) => (d.key === 7 ? { ...d, rev: 2 } : d)));
    const s = readSave(sample());
    same([s.stars[7], s.times[7], s.times[8]], [7, undefined, 33], 'a level that became a different job keeps stars and starts a new best time');
    s.times[7] = 40; same(readSave(writeSave(s)).times[7], 40, 'its new best time is stored');
}
arrange(keep);

// ---- rules change, versions meet
{
    const s = readSave({ v: 1, owned: { 'perk:wind': true, 'outfit:royal': true } });
    ok(hasPerk(s, 'wind') && hasOutfit(s, OUTFITS.filter((o) => o.id === 'royal')[0]), 'earned things stay when unlock rules change');
    const n = readSave({ v: 9, stars: { 1: 1, 500: 7 }, pets: { cat: 3 }, up: { vest: 1, wings: 2 }, met: { guard: true, alien: true }, badges: { future: true } }), w = writeSave(n);
    same([w.v, w.stars[500], w.pets, w.up.wings, w.up.vest, w.met.alien, w.badges.future], [9, 7, { cat: 3 }, 2, 1, true, true], 'data of a newer version survives an older one');
}

// ---- storage: two tabs, a reset, damage
{
    clean();
    const a = loadSave(); a.stars[1] = 1; a.rep = 4; store(a);
    const b = loadSave(); same(b.stars[1], 1, 'stored and loaded'); b.stars[2] = 7; b.times[2] = 20; b.up.vest = 1; b.badges.job1 = true; store(b);
    const tab = readSave(JSON.parse(box[KEY])); tab.stars = { 1: 3 }; tab.badges = {}; tab.up.vest = 0; tab.rep = 9;
    merge(tab, b); same([tab.stars[1], tab.stars[2], tab.times[2], tab.up.vest, tab.rep, tab.badges.job1], [3, 7, 20, 1, 9, true], 'progress from two places is joined');
    // Another tab writes behind our back, then we store.
    const other = readSave(JSON.parse(box[KEY])); other.stars[3] = 1; box[KEY] = JSON.stringify(writeSave(other)); b.rep = 50; store(b);
    const all = JSON.parse(box[KEY]); same([all.stars[3], all.stars[2], all.rep], [1, 7, 50], 'an open tab does not overwrite newer progress');
    const fresh = readSave(null); fresh.born = b.born + 1000; box[KEY] = JSON.stringify(writeSave(fresh)); refresh(b); same(b.stars, {}, 'a reset in one tab is not undone by the other');
}
{
    clean();
    const a = loadSave(); a.stars[5] = 7; store(a); loadSave(); box[KEY] = box[KEY].slice(0, 40);
    same(loadSave().stars[5], 7, 'a damaged save is restored from the backup'); ok(!!box[KEY + '-damaged'], 'the damaged text is kept');
    const get = sys.localStorage.getItem, set = sys.localStorage.setItem, no = () => { throw new Error('denied'); };
    Object.assign(sys.localStorage, { getItem: no, setItem: no }); const p = loadSave(); store(p); ok(p.rep === 0, 'works without storage'); Object.assign(sys.localStorage, { getItem: get, setItem: set });
}
{ const s = readSave({ v: 1, stars: { 1: 1, 2: 1 } }); claim(s); ok(!!s.owned['perk:soles'], 'earned tricks are written down'); }

console.log(`saves: ${checks} checks, ${bad.length} problems`);
if (bad.length) { bad.slice(0, 20).forEach((b) => console.log(' -', b)); process.exit(1); }
