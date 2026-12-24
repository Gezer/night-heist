// Campaign progress: unlocking, stars, reputation, statistics and badges. No drawing and no engine here.
import { CHAPTERS, ENEMIES, EnemyId, GADGET_IDS, GADGET_UNLOCK, GadgetId, LEVELS_PER_CHAPTER, LevelDef, Loadout, PERK_IDS, PERK_UNLOCK, PerkId, UPGRADES, UPGRADE_IDS, gadgetSlots, perkSlots } from '../data';
import { LEVELS } from '../levels';
import type { Save } from '../save';
import type { World } from '../world';

export const LAST = LEVELS.length;
export const finished = (s: Save, id: number) => ((s.stars[id] || 0) & 1) > 0;
export const passed = (s: Save, id: number) => finished(s, id) || !!s.skipped[id];
/** The furthest level behind the player. Levels added or moved before it never lock anything again. */
const furthest = (s: Save) => { for (let i = LAST; i > 0; i--) if (passed(s, i)) return i; return 0; };
export const unlocked = (s: Save, id: number) => id <= furthest(s) + 1;
export const bits = (v: number) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1);
export const starsOf = (s: Save, id: number) => bits(s.stars[id] || 0);
export function chapterStars(s: Save, ch: number) { let n = 0; for (let i = 1; i <= LEVELS_PER_CHAPTER; i++) n += starsOf(s, (ch - 1) * LEVELS_PER_CHAPTER + i); return n; }
export function totalStars(s: Save) { let n = 0; for (const k in s.stars) n += bits(s.stars[k]); return n; }
export function doneCount(s: Save) { let n = 0; for (let i = 1; i <= LAST; i++) if (passed(s, i)) n++; return n; }
/** The next level to play. */
export function current(s: Save) { const f = furthest(s); if (f < LAST) return f + 1; for (let i = 1; i <= LAST; i++) if (!passed(s, i)) return i; for (let i = 1; i <= LAST; i++) if (!finished(s, i)) return i; return LAST; }
export const chapterOf = (id: number) => CHAPTERS[Math.min(CHAPTERS.length - 1, Math.floor((id - 1) / LEVELS_PER_CHAPTER))];
export const isBoss = (id: number) => id % LEVELS_PER_CHAPTER === 0;

export const hasPerk = (s: Save, p: PerkId) => !!s.owned['perk:' + p] || PERK_UNLOCK[p] === 0 || passed(s, PERK_UNLOCK[p]);
export const hasGadget = (s: Save, g: GadgetId) => !!s.owned['gadget:' + g] || GADGET_UNLOCK[g] === 0 || passed(s, GADGET_UNLOCK[g]);
export const PERKS_BY_LEVEL = PERK_IDS.slice().sort((a, b) => PERK_UNLOCK[a] - PERK_UNLOCK[b]);
export const GADGETS_BY_LEVEL = GADGET_IDS.slice().sort((a, b) => GADGET_UNLOCK[a] - GADGET_UNLOCK[b]);

/** What the player really carries: only things that are unlocked and fit the slots. */
export function loadoutOf(s: Save): Loadout {
    const n = doneCount(s), uniq = <T>(a: T[]) => a.filter((v, i) => a.indexOf(v) === i);
    const perks = uniq(s.load.perks).filter((p) => hasPerk(s, p)).slice(0, perkSlots(n)), gadgets = uniq(s.load.gadgets).filter((g) => hasGadget(s, g)).slice(0, gadgetSlots(n));
    return { perks, gadgets };
}
/** True when there is anything to decide before a level. */
export function hasChoice(s: Save): boolean { const n = doneCount(s); return PERK_IDS.filter((p) => hasPerk(s, p)).length > perkSlots(n) || GADGET_IDS.filter((g) => hasGadget(s, g)).length > gadgetSlots(n) || (perkSlots(n) > 0 && gadgetSlots(n) > 1); }

export interface Outfit { id: string; name: string; stars: number; color: string }
export const OUTFITS: Outfit[] = [
    { id: 'classic', name: 'Classic Stripes', stars: 0, color: '#f2f0ff' }, { id: 'noir', name: 'Film Noir', stars: 15, color: '#9aa4b8' }, { id: 'ninja', name: 'Shadow Ninja', stars: 40, color: '#ff5a68' }, { id: 'santa', name: 'Sneaky Santa', stars: 75, color: '#ff7a6a' },
    { id: 'neon', name: 'Neon Runner', stars: 110, color: '#5cf2e0' }, { id: 'ghost', name: 'The Ghost', stars: 150, color: '#d8e6ff' }, { id: 'gold', name: 'Pure Gold', stars: 200, color: '#ffd45e' }, { id: 'royal', name: 'Royal Highness', stars: 270, color: '#c8a0ff' },
];
export const hasOutfit = (s: Save, o: Outfit) => !!s.owned['outfit:' + o.id] || totalStars(s) >= o.stars;
/** Writes down everything the player has earned, so that later changes to the rules cannot take it back. */
export function claim(s: Save) {
    for (const p of PERK_IDS) if (hasPerk(s, p)) s.owned['perk:' + p] = true;
    for (const g of GADGET_IDS) if (hasGadget(s, g)) s.owned['gadget:' + g] = true;
    for (const o of OUTFITS) if (hasOutfit(s, o)) s.owned['outfit:' + o.id] = true;
}
export const canBuy = (s: Save) => UPGRADE_IDS.some((u) => s.up[u] < UPGRADES[u].max && s.rep >= UPGRADES[u].cost[s.up[u]]);

export type Unlock = { kind: 'perk'; id: PerkId; worn: boolean } | { kind: 'gadget'; id: GadgetId; worn: boolean } | { kind: 'perkSlot' | 'gadgetSlot'; id: string; worn: boolean } | { kind: 'outfit'; id: string; worn: boolean };

/** Everything the result screens, statistics and badges need to know about one heist. */
export interface Facts {
    id: number; won: boolean; night: boolean; time: number; par: number; loot: number; allLoot: boolean; style: number; moves: number; spotted: number; alarms: number; kos: number; hits: number; gadgets: number; perks: number;
    hidden: number; hp: number; maxHp: number; chased: boolean; alarm: boolean; bagged: boolean; goals: [boolean, boolean]; by: EnemyId | ''; lit: boolean; objective: string;
}
export function factsOf(w: World, extra: { hidden: number; moves: number; by: EnemyId | ''; gadgets: number; hits: number }): Facts {
    const def = w.c.level, won = w.outcome === 'won';
    return {
        id: def ? def.id : 0, won, night: !def, time: w.time, par: def ? def.par : 75 + w.c.stage * 14, loot: w.loot, allLoot: w.lv.loot.length > 0 && w.goalMet('loot'), style: w.style, moves: extra.moves, spotted: w.spotted, alarms: w.alarms, kos: w.kos,
        hits: Math.max(w.hits, extra.hits), gadgets: Math.max(w.gadgetsUsed, extra.gadgets), perks: w.run.perks.length, hidden: extra.hidden, hp: w.p.hp, maxHp: w.run.maxHp, chased: w.guards.some((g) => g.state === 'chase'), alarm: w.alarm > 0, bagged: w.bagged,
        goals: def ? [won && w.goalMet(def.goals[0]), won && w.goalMet(def.goals[1])] : [false, false], by: extra.by, lit: w.p.lit > 0.34, objective: w.c.objective,
    };
}

function count(s: Save, f: Facts) {
    const a = s.stats;
    a.seconds += f.time; a.kos += f.kos; a.spotted += f.spotted; a.alarms += f.alarms; a.gadgets += f.gadgets; a.hidden += f.hidden; a.moves += f.moves;
    if (f.won) { a.heists++; a.loot += f.loot; a.style += f.style; if (!f.spotted && !f.alarms) a.unseen++; if (!f.kos) a.clean++; if (f.allLoot) a.swept++; } else a.busted++;
}
export function countHeist(s: Save, f: Facts) { count(s, f); }

export interface Report { facts: Facts; def: LevelDef; had: number; now: number; fresh: number; first: boolean; best: boolean; old: number; rep: number; unlocks: Unlock[]; badges: Badge[] }

/** About 3 to 4 reputation for each new level: all upgrades together cost 280, so they last for most of the campaign. */
export function repFor(s: Save, id: number, first: boolean, fresh: number): number {
    if (!first && !fresh) return 1;
    const base = (first ? 2 + (isBoss(id) ? 4 : 0) : 0) + Math.max(0, fresh - (first ? 1 : 0));
    return Math.max(1, Math.round(base * (1 + s.up.rep * 0.2)));
}

function newThings(s: Save, before: number, starsBefore: number, id: number): Unlock[] {
    const out: Unlock[] = [], n = doneCount(s), load = loadoutOf(s);
    if (n > before) {
        for (const p of PERKS_BY_LEVEL) if (PERK_UNLOCK[p] === id && !s.owned['perk:' + p]) { const worn = load.perks.length < perkSlots(n); if (worn) load.perks.push(p); out.push({ kind: 'perk', id: p, worn }); }
        for (const g of GADGETS_BY_LEVEL) if (GADGET_UNLOCK[g] === id && !s.owned['gadget:' + g]) { const worn = load.gadgets.length < gadgetSlots(n); if (worn) load.gadgets.push(g); out.push({ kind: 'gadget', id: g, worn }); }
        // A new slot that something new went straight into needs no card of its own.
        if (perkSlots(n) > perkSlots(before) && !out.some((u) => u.kind === 'perk' && u.worn)) out.push({ kind: 'perkSlot', id: '', worn: false });
        if (gadgetSlots(n) > gadgetSlots(before) && !out.some((u) => u.kind === 'gadget' && u.worn)) out.push({ kind: 'gadgetSlot', id: '', worn: false });
        s.load = load;
    }
    const now = totalStars(s);
    for (const o of OUTFITS) if (o.stars > starsBefore && o.stars <= now && !s.owned['outfit:' + o.id]) out.push({ kind: 'outfit', id: o.id, worn: false });
    claim(s);
    return out;
}

export function winLevel(s: Save, def: LevelDef, f: Facts): Report {
    const id = def.id, had = s.stars[id] || 0, got = 1 | (f.goals[0] ? 2 : 0) | (f.goals[1] ? 4 : 0), now = had | got, first = !(had & 1), before = doneCount(s), sb = totalStars(s), old = s.times[id] || 0, best = !old || f.time < old, fails = s.fails[id] || 0;
    const fresh = bits(now) - bits(had), rep = repFor(s, id, first, fresh);
    s.stars[id] = now;
    if (best) s.times[id] = Math.round(f.time * 10) / 10;
    s.rep += rep;
    s.stats.rep += rep;
    s.stats.triple = got === 7 ? s.stats.triple + 1 : 0;
    delete s.fails[id];
    count(s, f);
    const unlocks = newThings(s, before, sb, id);
    return { facts: f, def, had, now: got, fresh, first, best, old, rep, unlocks, badges: award(s, f, fails) };
}
export function loseLevel(s: Save, def: LevelDef, f: Facts): Badge[] { s.fails[def.id] = (s.fails[def.id] || 0) + 1; s.stats.triple = 0; count(s, f); return award(s, f, 0); }
export const canSkip = (s: Save, id: number) => (s.fails[id] || 0) >= 3 && !passed(s, id) && id < LAST;
export function skipLevel(s: Save, id: number): Unlock[] { const before = doneCount(s), sb = totalStars(s); s.skipped[id] = true; delete s.fails[id]; return newThings(s, before, sb, id); }

// ---------------------------------------------------------------- badges
export interface Badge { id: string; name: string; blurb: string; icon: string; color: string; need?: number; have?: (s: Save) => number; hit?: (f: Facts, s: Save, fails: number) => boolean }
const ALL = Object.keys(ENEMIES) as EnemyId[];
export const BADGES: Badge[] = [
    { id: 'first', name: 'First Job', blurb: 'Finish level 1.', icon: 'door', color: '#7ff0b8', need: 1, have: (s) => (finished(s, 1) ? 1 : 0) },
    { id: 'boss1', name: 'Hit a Brick Wall', blurb: 'Escape from Sergeant Brick.', icon: 'skull', color: '#ffb454', need: 1, have: (s) => (finished(s, 10) ? 1 : 0) },
    { id: 'bosses', name: 'Untouchable', blurb: 'Escape from the boss of every chapter.', icon: 'skull', color: '#ff5a68', need: 10, have: (s) => CHAPTERS.filter((c) => finished(s, c.id * LEVELS_PER_CHAPTER)).length },
    { id: 'half', name: 'Halfway There', blurb: 'Finish 50 levels.', icon: 'map', color: '#7fc8ff', need: 50, have: (s) => LEVELS.filter((l) => finished(s, l.id)).length },
    { id: 'all', name: 'Midnight Legend', blurb: 'Finish all 100 levels.', icon: 'gem', color: '#ffd45e', need: 100, have: (s) => LEVELS.filter((l) => finished(s, l.id)).length },
    { id: 'stars30', name: 'Rising Star', blurb: 'Collect 30 stars.', icon: 'star', color: '#ffe08a', need: 30, have: totalStars },
    { id: 'stars150', name: 'Star Collector', blurb: 'Collect 150 stars.', icon: 'star', color: '#ffd45e', need: 150, have: totalStars },
    { id: 'stars300', name: 'Perfect Career', blurb: 'Collect all 300 stars.', icon: 'star', color: '#ffffff', need: 300, have: totalStars },
    { id: 'triple', name: 'Hat Trick', blurb: 'Get three stars in three levels in a row.', icon: 'trophy', color: '#ffc34a', need: 3, have: (s) => s.stats.triple },
    { id: 'unseen', name: 'Never There', blurb: 'Finish 15 heists without being spotted.', icon: 'ghost', color: '#d8e6ff', need: 15, have: (s) => s.stats.unseen },
    { id: 'gentle', name: 'Gentle Hands', blurb: 'Finish 20 heists without takedowns.', icon: 'hand', color: '#8cf0c8', need: 20, have: (s) => s.stats.clean },
    { id: 'sleep', name: 'Sweet Dreams', blurb: 'Knock out 50 guards.', icon: 'zzz', color: '#a08cff', need: 50, have: (s) => s.stats.kos },
    { id: 'sweep', name: 'Clean Sweep', blurb: 'Take all the loot in 20 heists.', icon: 'bag', color: '#c8a878', need: 20, have: (s) => s.stats.swept },
    { id: 'rich', name: 'Rolling in It', blurb: 'Steal $100,000 in total.', icon: 'coin', color: '#ffd45e', need: 100000, have: (s) => s.stats.loot },
    { id: 'blink', name: 'Blink and Miss It', blurb: 'Finish a level in half of its star time.', icon: 'clock', color: '#ff9a4a', hit: (f) => f.won && !f.night && f.time < f.par / 2 },
    { id: 'whisker', name: 'By a Whisker', blurb: 'Escape with one heart left.', icon: 'heart', color: '#ff6a88', hit: (f) => f.won && f.hp === 1 && f.maxHp > 1 },
    { id: 'chase', name: 'Catch Me if You Can', blurb: 'Reach the van in the middle of a chase.', icon: 'run', color: '#ff7a6a', hit: (f) => f.won && f.chased },
    { id: 'loud', name: 'Loud and Proud', blurb: 'Escape while the alarm is ringing.', icon: 'bell', color: '#ff5a68', hit: (f) => f.won && f.alarm },
    { id: 'style', name: 'Show Off', blurb: 'Make five stylish moves in one heist.', icon: 'spark', color: '#ff9ad0', hit: (f) => f.won && f.moves >= 5 },
    { id: 'hide', name: 'Hide and Seek Champion', blurb: 'Hide for 30 seconds in one heist and still escape.', icon: 'locker', color: '#6fe0c8', hit: (f) => f.won && f.hidden >= 30 },
    { id: 'bare', name: 'Bare Hands', blurb: 'Finish a level after level 20 without tricks or gadgets.', icon: 'nogear', color: '#ffa070', hit: (f) => f.won && f.id > 20 && !f.perks && !f.gadgets },
    { id: 'stubborn', name: 'Never Give Up', blurb: 'Finish a level after five failed attempts.', icon: 'retry', color: '#7fc8ff', hit: (f, _s, fails) => f.won && fails >= 5 },
    { id: 'gadgets', name: 'Gadget Lover', blurb: 'Use 100 gadgets.', icon: 'bolt', color: '#6cc8ff', need: 100, have: (s) => s.stats.gadgets },
    { id: 'night', name: 'Early Retirement', blurb: 'Win a night run.', icon: 'moon', color: '#c8a0ff', need: 1, have: (s) => s.wins },
    { id: 'daily', name: 'Regular Customer', blurb: 'Play the daily heist on 5 different days.', icon: 'calendar', color: '#7fc8ff', need: 5, have: (s) => s.stats.days },
    { id: 'law', name: 'Most Wanted', blurb: 'Meet every kind of law enforcement.', icon: 'shield', color: '#6b9bff', need: ALL.length, have: (s) => ALL.filter((e) => s.met[e]).length },
    { id: 'home', name: 'Home Improvement', blurb: 'Buy every upgrade in the hideout.', icon: 'home', color: '#e8c48a', need: UPGRADE_IDS.reduce((a, u) => a + UPGRADES[u].max, 0), have: (s) => UPGRADE_IDS.reduce((a, u) => a + s.up[u], 0) },
    { id: 'dress', name: 'Dressed to Steal', blurb: 'Unlock every outfit.', icon: 'hanger', color: '#ff9ad0', need: OUTFITS.length, have: (s) => OUTFITS.filter((o) => hasOutfit(s, o)).length },
];
/** Hands out badges that have just been earned. */
export function award(s: Save, f: Facts | null, fails: number): Badge[] {
    const out: Badge[] = [];
    for (const b of BADGES) if (!s.badges[b.id] && ((b.have && b.have(s) >= b.need!) || (f && b.hit && b.hit(f, s, fails)))) { s.badges[b.id] = true; out.push(b); }
    return out;
}
