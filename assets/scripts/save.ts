import { sys } from 'cc';
import { Lang } from './i18n';
import { LEVELS } from './levels';
import { ENEMIES, EnemyId, GADGETS, GADGET_IDS, GadgetId, Loadout, PERKS, PerkId, Run, STAGES, THEMES, MODS, UPGRADES, UPGRADE_IDS, UpgradeId } from './data';

/** Never change this name: it is where every player's progress is. */
export const KEY = 'night-heist-v1';
/** Goes up when stored data changes its meaning. Then add a step to UPGRADE_STEPS, and a sample save to tests/saves. */
export const VERSION = 1;
/** UPGRADE_STEPS[n] turns stored data of version n into version n + 1, for example after renaming a trick. */
export const UPGRADE_STEPS: Record<number, (raw: Record<string, any>) => void> = {};

export interface Stats { seconds: number; heists: number; busted: number; unseen: number; clean: number; swept: number; kos: number; spotted: number; alarms: number; gadgets: number; loot: number; style: number; moves: number; hidden: number; rep: number; triple: number; days: number }

export interface Save {
    rep: number;
    up: Record<UpgradeId, number>;
    best: number;
    wins: number;
    runs: number;
    bestStage: number;
    daily: Record<string, number>;
    sound: boolean;
    music: boolean;
    lefty: boolean;
    lang: Lang;
    hints: Record<string, boolean>;
    run: Run | null;
    // campaign
    stars: Record<number, number>; // level id -> bits: 1 finished, 2 first goal, 4 second goal
    times: Record<number, number>; // level id -> best time in seconds
    load: Loadout;
    outfit: string;
    badges: Record<string, boolean>;
    story: Record<string, boolean>; // story scenes already shown
    skipped: Record<number, boolean>; // levels passed without a star
    fails: Record<number, number>; // failures in a row
    met: Partial<Record<EnemyId, boolean>>;
    stats: Stats;
    lastDaily: string;
    reduced: boolean;
    vibrate: boolean;
    owned: Record<string, boolean>; // 'perk:soles', 'outfit:noir'... once earned, never taken away by new rules
    born: number; // when this progress was started, tells a reset from old data in another tab
    /** Stored data this version does not know, from a newer version or about removed levels. Written back untouched. */
    rest: Record<string, any>;
}

export function freshSave(): Save {
    return {
        rep: 0, up: {} as Record<UpgradeId, number>, best: 0, wins: 0, runs: 0, bestStage: 0, daily: {}, sound: true, music: true, lefty: false, lang: 'he', hints: {}, run: null, stars: {}, times: {}, load: { perks: [], gadgets: ['coin'] }, outfit: 'classic', badges: {}, story: {},
        skipped: {}, fails: {}, met: {}, stats: { seconds: 0, heists: 0, busted: 0, unseen: 0, clean: 0, swept: 0, kos: 0, spotted: 0, alarms: 0, gadgets: 0, loot: 0, style: 0, moves: 0, hidden: 0, rep: 0, triple: 0, days: 0 }, lastDaily: '', reduced: false, vibrate: true, owned: {}, born: 0, rest: {},
    };
}

const num = (v: unknown, lo = 0, hi = 1e12) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (o: object, k: unknown) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

/** A night run in progress, or null when it cannot be continued safely. */
function cleanRun(r: any): Run | null {
    if (!isObj(r) || typeof r.seed !== 'number' || ['contracts', 'perks', 'shop'].indexOf(r.phase) < 0) return null;
    const maxHp = Math.max(1, Math.round(num(r.maxHp, 1, 20))), gadgets = {} as Record<GadgetId, number>, list = isObj(r.gadgets) ? r.gadgets : {};
    for (const g of GADGET_IDS) gadgets[g] = Math.floor(num(list[g], 0, 999));
    const offers = (Array.isArray(r.offers) ? r.offers : []).filter((c: any) => isObj(c) && THEMES.some((t) => t.id === c.theme) && has(MODS, c.mod) && typeof c.seed === 'number' && typeof c.objective === 'string');
    const run: Run = {
        seed: r.seed, daily: typeof r.daily === 'string' ? r.daily : '', stage: Math.floor(num(r.stage, 0, STAGES)), cash: num(r.cash), earned: num(r.earned), hp: Math.round(num(r.hp, 1, maxHp)), maxHp,
        perks: (Array.isArray(r.perks) ? r.perks : []).filter((p: any) => has(PERKS, p)), gadgets, sel: has(GADGETS, r.sel) ? r.sel : 'coin', ghosts: num(r.ghosts), speedMul: num(r.speedMul, 0.5, 3) || 1, offers, phase: r.phase,
        perkOffer: (Array.isArray(r.perkOffer) ? r.perkOffer : []).filter((p: any) => has(PERKS, p)), healed: !!r.healed,
    };
    if (typeof r.speedMul !== 'number') run.speedMul = 1;
    if (run.stage >= STAGES) return null;
    if (run.phase === 'perks' && !run.perkOffer.length) run.phase = 'shop';
    return run;
}

const timeKey = (d: { key: number; rev: number }) => (d.rev > 1 ? d.key + '.' + d.rev : String(d.key));
const BY_LEVEL = ['stars', 'times', 'skipped', 'fails'];

/** Everything in stored data that this version has no place for. */
function strangers(raw: Record<string, any>): Record<string, any> {
    const known = freshSave() as unknown as Record<string, unknown>, out: Record<string, any> = {}, mine: Record<string, boolean> = {};
    for (const d of LEVELS) mine[d.key] = mine[timeKey(d)] = true;
    for (const k in raw) if (!has(known, k)) out[k] = raw[k];
    for (const k of BY_LEVEL.concat('up', 'met')) if (isObj(raw[k])) for (const q in raw[k]) if (!(k === 'up' ? has(UPGRADES, q) : k === 'met' ? has(ENEMIES, q) : mine[q])) (out[k] = out[k] || {})[q] = raw[k][q];
    return out;
}

/** The stored form: levels by their permanent number, plus whatever other versions left there. */
export function writeSave(s: Save): Record<string, any> {
    const { rest, ...own } = s, out: Record<string, any> = { v: VERSION, ...rest, ...own };
    for (const k of BY_LEVEL) {
        const from = (s as any)[k], to = (out[k] = { ...(rest[k] || {}) });
        for (const d of LEVELS) if (from[d.id] !== undefined) to[k === 'times' ? timeKey(d) : d.key] = from[d.id];
    }
    out.up = { ...(rest.up || {}), ...s.up };
    out.met = { ...(rest.met || {}), ...s.met };
    return out;
}

/** Takes over progress made elsewhere, for example in the browser while the home screen game was open too. Nothing earned gets lost. */
export function merge(s: Save, o: Save) {
    if (o.born > s.born) { Object.assign(s, o); return; } // progress was reset there
    if (o.born < s.born) return;
    if (o.runs > s.runs) s.run = o.run;
    for (const k of ['rep', 'best', 'wins', 'runs', 'bestStage'] as const) s[k] = Math.max(s[k], o[k]);
    for (const u of UPGRADE_IDS) s.up[u] = Math.max(s.up[u], o.up[u]);
    for (const k in s.stats) s.stats[k as keyof Stats] = Math.max(s.stats[k as keyof Stats], o.stats[k as keyof Stats]);
    for (const k in o.stars) s.stars[k] = (s.stars[k] || 0) | o.stars[k];
    for (const k in o.times) s.times[k] = Math.min(s.times[k] || 1e9, o.times[k]);
    for (const k in o.daily) s.daily[k] = Math.max(s.daily[k] || 0, o.daily[k]);
    for (const k of ['hints', 'badges', 'story', 'owned', 'skipped', 'met'] as const) Object.assign(s[k], o[k]);
    if (o.lastDaily > s.lastDaily) s.lastDaily = o.lastDaily;
    s.rest = { ...o.rest, ...s.rest };
}

/** Copies everything usable from stored data onto a fresh save. Damaged fields fall back to their defaults, one by one. */
export function readSave(raw: unknown): Save {
    const s = freshSave();
    for (const u of UPGRADE_IDS) s.up[u] = 0;
    if (!isObj(raw)) { s.born = Date.now(); return s; }
    const from = num(raw.v, 1);
    for (let v = from; v < VERSION; v++) if (UPGRADE_STEPS[v]) UPGRADE_STEPS[v](raw);
    s.rest = strangers(raw);
    s.rest.v = Math.max(from, VERSION);
    s.born = num(raw.born, 0, 1e15);
    for (const k of ['rep', 'best', 'wins', 'runs', 'bestStage'] as const) s[k] = num(raw[k]);
    for (const k of ['sound', 'music', 'lefty', 'reduced', 'vibrate'] as const) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (raw.lang === 'en' || raw.lang === 'he') s.lang = raw.lang;
    if (typeof raw.outfit === 'string') s.outfit = raw.outfit;
    if (typeof raw.lastDaily === 'string') s.lastDaily = raw.lastDaily;
    if (isObj(raw.up)) for (const u of UPGRADE_IDS) s.up[u] = Math.floor(num(raw.up[u], 0, UPGRADES[u].max));
    for (const k of ['hints', 'badges', 'story', 'owned'] as const) if (isObj(raw[k])) for (const q in raw[k]) if (raw[k][q]) s[k][q] = true;
    if (isObj(raw.daily)) for (const q in raw.daily) if (typeof raw.daily[q] === 'number') s.daily[q] = num(raw.daily[q]);
    const byLevel = (o: any, f: (id: number, v: any) => void, times = false) => { if (isObj(o)) for (const d of LEVELS) { const v = o[times ? timeKey(d) : d.key]; if (v !== undefined) f(d.id, v); } };
    byLevel(raw.stars, (id, v) => { const b = Math.floor(num(v, 0, 7)); if (b) s.stars[id] = b | 1; });
    byLevel(raw.times, (id, v) => { if (num(v) > 0) s.times[id] = num(v); }, true);
    byLevel(raw.skipped, (id, v) => { if (v) s.skipped[id] = true; });
    byLevel(raw.fails, (id, v) => { if (num(v) > 0) s.fails[id] = Math.floor(num(v)); });
    if (isObj(raw.load)) { if (Array.isArray(raw.load.perks)) s.load.perks = raw.load.perks.filter((p: any): p is PerkId => has(PERKS, p)); if (Array.isArray(raw.load.gadgets)) s.load.gadgets = raw.load.gadgets.filter((g: any): g is GadgetId => has(GADGETS, g)); }
    if (isObj(raw.stats)) for (const k in s.stats) s.stats[k as keyof Stats] = num(raw.stats[k]);
    if (isObj(raw.met)) { for (const k in raw.met) if (has(ENEMIES, k) && raw.met[k]) s.met[k as EnemyId] = true; } else if (s.runs > 0) for (const k of ['guard', 'cop', 'dog', 'detective', 'drone', 'swat', 'fbi', 'kane'] as EnemyId[]) if (ENEMIES[k].from <= s.bestStage || (k === 'kane' && s.bestStage >= STAGES - 1)) s.met[k] = true; // saves from before the guide
    s.run = cleanRun(raw.run);
    return s;
}

const get = (k: string) => { try { return sys.localStorage.getItem(k); } catch (e) { return null; } };
const put = (k: string, v: string) => { try { sys.localStorage.setItem(k, v); } catch (e) { /* private browsing or full */ } };
const parse = (t: string | null): unknown => { try { return JSON.parse(t || 'null'); } catch (e) { return null; } };
let last: string | null = null; // what this page read or wrote last

export function loadSave(): Save {
    last = get(KEY);
    const raw = parse(last);
    if (isObj(raw)) { put(KEY + '-backup', last!); return readSave(raw); }
    if (last) put(KEY + '-damaged', last);
    return readSave(parse(get(KEY + '-backup')));
}

/** Picks up progress another tab has stored meanwhile. */
export function refresh(s: Save) { const now = get(KEY); if (now === last) return; const raw = parse(now); last = now; if (isObj(raw)) merge(s, readSave(raw)); }

export function store(s: Save, over = false) {
    if (over) put(KEY + '-backup', ''); else refresh(s);
    last = JSON.stringify(writeSave(s));
    put(KEY, last);
}
