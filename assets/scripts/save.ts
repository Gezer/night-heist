import { sys } from 'cc';
import { Lang } from './i18n';
import { CHAPTERS, ENEMIES, EnemyId, GADGETS, GADGET_IDS, GadgetId, Loadout, PERKS, PerkId, Run, STAGES, THEMES, MODS, UPGRADES, UPGRADE_IDS, UpgradeId } from './data';

const KEY = 'night-heist-v1';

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
}

export function freshSave(): Save {
    return {
        rep: 0, up: {} as Record<UpgradeId, number>, best: 0, wins: 0, runs: 0, bestStage: 0, daily: {}, sound: true, music: true, lefty: false, lang: 'he', hints: {}, run: null, stars: {}, times: {}, load: { perks: [], gadgets: ['coin'] }, outfit: 'classic', badges: {}, story: {},
        skipped: {}, fails: {}, met: {}, stats: { seconds: 0, heists: 0, busted: 0, unseen: 0, clean: 0, swept: 0, kos: 0, spotted: 0, alarms: 0, gadgets: 0, loot: 0, style: 0, moves: 0, hidden: 0, rep: 0, triple: 0, days: 0 }, lastDaily: '', reduced: false, vibrate: true,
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

/** Copies everything usable from stored data onto a fresh save. Damaged fields fall back to their defaults, one by one. */
export function readSave(raw: unknown): Save {
    const s = freshSave();
    for (const u of UPGRADE_IDS) s.up[u] = 0;
    if (!isObj(raw)) return s;
    for (const k of ['rep', 'best', 'wins', 'runs', 'bestStage'] as const) s[k] = num(raw[k]);
    for (const k of ['sound', 'music', 'lefty', 'reduced', 'vibrate'] as const) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (raw.lang === 'en' || raw.lang === 'he') s.lang = raw.lang;
    if (typeof raw.outfit === 'string') s.outfit = raw.outfit;
    if (typeof raw.lastDaily === 'string') s.lastDaily = raw.lastDaily;
    if (isObj(raw.up)) for (const u of UPGRADE_IDS) s.up[u] = Math.floor(num(raw.up[u], 0, UPGRADES[u].max));
    for (const k of ['hints', 'badges', 'story'] as const) if (isObj(raw[k])) for (const q in raw[k]) if (raw[k][q]) s[k][q] = true;
    if (isObj(raw.daily)) for (const q in raw.daily) if (typeof raw.daily[q] === 'number') s.daily[q] = num(raw.daily[q]);
    const last = CHAPTERS.length * 10;
    const byLevel = (o: any, f: (id: number, v: any) => void) => { if (isObj(o)) for (const q in o) { const id = Number(q); if (id >= 1 && id <= last && Math.floor(id) === id) f(id, o[q]); } };
    byLevel(raw.stars, (id, v) => { const b = Math.floor(num(v, 0, 7)); if (b) s.stars[id] = b | 1; });
    byLevel(raw.times, (id, v) => { if (num(v) > 0) s.times[id] = num(v); });
    byLevel(raw.skipped, (id, v) => { if (v) s.skipped[id] = true; });
    byLevel(raw.fails, (id, v) => { if (num(v) > 0) s.fails[id] = Math.floor(num(v)); });
    if (isObj(raw.load)) { if (Array.isArray(raw.load.perks)) s.load.perks = raw.load.perks.filter((p: any): p is PerkId => has(PERKS, p)); if (Array.isArray(raw.load.gadgets)) s.load.gadgets = raw.load.gadgets.filter((g: any): g is GadgetId => has(GADGETS, g)); }
    if (isObj(raw.stats)) for (const k in s.stats) s.stats[k as keyof Stats] = num(raw.stats[k]);
    if (isObj(raw.met)) { for (const k in raw.met) if (has(ENEMIES, k) && raw.met[k]) s.met[k as EnemyId] = true; } else if (s.runs > 0) for (const k of ['guard', 'cop', 'dog', 'detective', 'drone', 'swat', 'fbi', 'kane'] as EnemyId[]) if (ENEMIES[k].from <= s.bestStage || (k === 'kane' && s.bestStage >= STAGES - 1)) s.met[k] = true; // saves from before the guide
    s.run = cleanRun(raw.run);
    return s;
}

export function loadSave(): Save {
    let raw: unknown = null, text: string | null = null;
    try { text = sys.localStorage.getItem(KEY); raw = JSON.parse(text || 'null'); } catch (e) { if (text) try { sys.localStorage.setItem(KEY + '-damaged', text); } catch (e2) { /* storage unavailable */ } }
    return readSave(raw);
}

export function store(s: Save) {
    try { sys.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ }
}
