import { Rng, irand, pick, shuffle } from './util';

// ---------------------------------------------------------------- enemies
export type EnemyId = 'guard' | 'cop' | 'dog' | 'detective' | 'swat' | 'fbi' | 'drone' | 'kane'
    | 'riot' | 'sniper' | 'robot' | 'captain' | 'sarge' | 'handler' | 'fox' | 'commander' | 'overseer' | 'director';

export interface EnemyDef {
    name: string;
    walk: number;
    run: number;
    range: number;
    half: number; // half angle of the vision cone
    sense: number; // 360 degree close detection radius
    darkMul: number; // how much of the range survives in darkness
    radio?: boolean; // raises the alarm after a sustained chase
    shoots?: boolean;
    armored?: boolean; // cannot be taken down without a perk
    noKo?: boolean; // can never be taken down
    checksHiding?: boolean;
    scent?: boolean;
    fly?: boolean;
    mech?: boolean; // affected by EMP
    shield?: boolean; // darts and takedowns only work from behind
    still?: boolean; // stands still and sweeps a long thin beam
    leads?: boolean; // colleagues nearby notice faster and join his chase
    boss?: boolean;
    from: number; // first stage it appears
    cost: number;
    blurb: string;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
    guard: { name: 'Night Guard', walk: 1.35, run: 2.9, range: 5.2, half: 0.5, sense: 0.9, darkMul: 0.55, from: 0, cost: 1, blurb: 'Slow, sleepy, short torch.' },
    cop: { name: 'Police Officer', walk: 1.6, run: 3.4, range: 6.2, half: 0.52, sense: 1, darkMul: 0.6, radio: true, from: 1, cost: 1.6, blurb: 'Radios the alarm if he keeps you in sight.' },
    dog: { name: 'K-9 Unit', walk: 1.9, run: 4.35, range: 3.6, half: 1.1, sense: 1.9, darkMul: 1, scent: true, noKo: true, from: 2, cost: 1.8, blurb: 'Follows your scent trail. Loves steak.' },
    detective: { name: 'Detective', walk: 1.7, run: 3.5, range: 6.8, half: 0.42, sense: 1.2, darkMul: 0.7, checksHiding: true, from: 3, cost: 2, blurb: 'Checks hiding spots when searching.' },
    drone: { name: 'Patrol Drone', walk: 1.9, run: 3.0, range: 3.4, half: 3.2, sense: 0, darkMul: 1, fly: true, noKo: true, mech: true, radio: true, from: 3, cost: 1.8, blurb: 'Flies over furniture. Fears EMP.' },
    swat: { name: 'SWAT Officer', walk: 1.4, run: 3.2, range: 7.4, half: 0.46, sense: 1, darkMul: 0.7, shoots: true, armored: true, from: 4, cost: 2.6, blurb: 'Armoured. Fires a taser on sight.' },
    fbi: { name: 'FBI Agent', walk: 1.85, run: 3.65, range: 7.2, half: 0.5, sense: 1.2, darkMul: 1, radio: true, from: 5, cost: 2.6, blurb: 'Thermal shades: darkness will not help.' },
    riot: { name: 'Riot Officer', walk: 1.3, run: 2.7, range: 5.6, half: 0.6, sense: 1, darkMul: 0.65, shield: true, from: 5, cost: 2.2, blurb: 'Big shield. Only vulnerable from behind.' },
    sniper: { name: 'Sniper', walk: 0, run: 0, range: 12, half: 0.07, sense: 0.8, darkMul: 1, still: true, shoots: true, from: 5, cost: 2.2, blurb: 'Never moves. Watch the red beam.' },
    robot: { name: 'Security Robot', walk: 1.5, run: 3.1, range: 5, half: 0.7, sense: 0.6, darkMul: 1, mech: true, noKo: true, radio: true, from: 6, cost: 2.4, blurb: 'Sees in the dark. EMP switches it off.' },
    captain: { name: 'Police Captain', walk: 1.5, run: 3.3, range: 6.6, half: 0.5, sense: 1.1, darkMul: 0.7, radio: true, leads: true, from: 6, cost: 2.6, blurb: 'Everyone near him is sharper. Take him out first.' },
    sarge: { name: 'Sergeant Brick', walk: 1.5, run: 3.0, range: 6.4, half: 0.55, sense: 1.2, darkMul: 0.6, noKo: true, boss: true, from: 99, cost: 5, blurb: 'Charges like a bull. Let him meet a wall.' },
    handler: { name: 'Mama Wolf', walk: 1.6, run: 3.2, range: 6.4, half: 0.5, sense: 1.2, darkMul: 0.7, noKo: true, boss: true, from: 99, cost: 5, blurb: 'One whistle and another dog arrives.' },
    fox: { name: 'Detective Fox', walk: 1.8, run: 3.5, range: 7, half: 0.45, sense: 1.3, darkMul: 0.8, checksHiding: true, noKo: true, boss: true, from: 99, cost: 5, blurb: 'Knows every hiding spot and hates the dark.' },
    commander: { name: 'Commander Steel', walk: 1.6, run: 3.3, range: 7.4, half: 0.5, sense: 1.2, darkMul: 0.75, noKo: true, boss: true, from: 99, cost: 5, blurb: 'Throws flashbangs. Do not look at the light.' },
    overseer: { name: 'The Overseer', walk: 1.2, run: 2.8, range: 6, half: 0.7, sense: 0.8, darkMul: 1, mech: true, noKo: true, radio: true, boss: true, from: 99, cost: 5, blurb: 'A walking fortress that scans all around it.' },
    director: { name: 'The Director', walk: 1.7, run: 3.5, range: 7.4, half: 0.5, sense: 1.2, darkMul: 1, radio: true, noKo: true, boss: true, from: 99, cost: 5, blurb: 'Every camera is one of his eyes.' },
    kane: { name: 'Inspector Kane', boss: true, walk: 2.0, run: 3.7, range: 8, half: 0.55, sense: 1.4, darkMul: 0.9, shoots: true, checksHiding: true, noKo: true, radio: true, from: 99, cost: 5, blurb: 'He has hunted you for years.' },
};

// ---------------------------------------------------------------- heists
export type Objective = 'safe' | 'artifacts' | 'hack' | 'pickpocket' | 'heavy' | 'rescue' | 'drill';
export type ModId = 'none' | 'blackout' | 'k9' | 'lockdown' | 'vip' | 'skeleton' | 'timer';

export interface Theme {
    id: string;
    name: string;
    from: number;
    to: number;
    floorA: string;
    floorB: string;
    wall: string;
    wallFace: string;
    trim: string;
    accent: string;
    furniture: string;
    prize: string;
    objectives: Objective[];
}

export const THEMES: Theme[] = [
    { id: 'pawn', name: 'Pawn Shop', from: 0, to: 2, floorA: '#6b5a48', floorB: '#64533f', wall: '#2b2430', wallFace: '#4a3d4a', trim: '#8a6a4a', accent: '#ffb454', furniture: '#7a5638', prize: 'Stolen Rolexes', objectives: ['safe'] },
    { id: 'mansion', name: 'Hillside Mansion', from: 0, to: 4, floorA: '#7a4f3a', floorB: '#704632', wall: '#2c1f2b', wallFace: '#5a3442', trim: '#c9a15a', accent: '#ffcf70', furniture: '#5d3424', prize: 'Family Jewels', objectives: ['safe', 'artifacts'] },
    { id: 'museum', name: 'City Museum', from: 1, to: 6, floorA: '#8b8a86', floorB: '#7f7e7b', wall: '#26303a', wallFace: '#465664', trim: '#c8bfa6', accent: '#6fe0c8', furniture: '#5f6a70', prize: 'Pharaoh Relics', objectives: ['artifacts'] },
    { id: 'casino', name: 'Neon Casino', from: 2, to: 6, floorA: '#6a2740', floorB: '#5e2038', wall: '#1d1533', wallFace: '#43256b', trim: '#f0b83c', accent: '#ff5fa8', furniture: '#1f6b4a', prize: 'Count Room Cash', objectives: ['safe', 'hack'] },
    { id: 'bank', name: 'Union Bank', from: 2, to: 6, floorA: '#7d8790', floorB: '#747e87', wall: '#1d2733', wallFace: '#3b4e60', trim: '#b99b55', accent: '#7fc8ff', furniture: '#6b4a30', prize: 'Gold Bars', objectives: ['hack', 'safe'] },
    { id: 'lab', name: 'Helix Tech Lab', from: 3, to: 6, floorA: '#8ea0a8', floorB: '#84969e', wall: '#152630', wallFace: '#2f5564', trim: '#7ff0e4', accent: '#5cf2e0', furniture: '#45606c', prize: 'Prototype Chips', objectives: ['hack', 'artifacts'] },
    { id: 'evidence', name: 'Police Evidence Vault', from: 4, to: 6, floorA: '#5e6a7c', floorB: '#566274', wall: '#141b2b', wallFace: '#2b3c60', trim: '#9fb4d8', accent: '#6b9bff', furniture: '#4b5568', prize: 'Your Own Case File', objectives: ['safe', 'artifacts'] },
    { id: 'reserve', name: 'Federal Reserve', from: 7, to: 7, floorA: '#6f6a5c', floorB: '#666153', wall: '#17161c', wallFace: '#3c3a44', trim: '#ffd76a', accent: '#ffd76a', furniture: '#544a35', prize: 'The Midnight Diamond', objectives: ['hack'] },
];

// Campaign only. The night run picks from THEMES by stage, so these never show up there.
THEMES.push(
    { id: 'jail', name: 'Stonegate Prison', from: 99, to: 99, floorA: '#6d7470', floorB: '#646b67', wall: '#1b2122', wallFace: '#3d4a4a', trim: '#c9b27a', accent: '#ffa24d', furniture: '#4f5a5c', prize: 'The Master Key', objectives: ['rescue', 'safe'] },
    { id: 'harbor', name: 'Midnight Harbor', from: 99, to: 99, floorA: '#4f6670', floorB: '#485e68', wall: '#0f1c28', wallFace: '#25485c', trim: '#e0823c', accent: '#ff9a4a', furniture: '#8a4a34', prize: 'The Smuggled Crown', objectives: ['heavy', 'drill'] },
);

export const MODS: Record<ModId, { name: string; blurb: string; pay: number; risk: number }> = {
    none: { name: 'Standard Job', blurb: 'No surprises. Probably.', pay: 1, risk: 0 },
    blackout: { name: 'Blackout', blurb: 'All lights out. Guards on edge.', pay: 1.15, risk: 0 },
    k9: { name: 'K-9 Night', blurb: 'Extra dogs on patrol.', pay: 1.35, risk: 1 },
    lockdown: { name: 'High Security', blurb: 'Twice the cameras and lasers.', pay: 1.35, risk: 1 },
    vip: { name: 'VIP Delivery', blurb: 'Much more loot, more guards.', pay: 1.6, risk: 1 },
    skeleton: { name: 'Skeleton Crew', blurb: 'Fewer guards, smaller payout.', pay: 0.75, risk: -1 },
    timer: { name: 'Silent Alarm', blurb: 'Police arrive after 100 seconds.', pay: 1.4, risk: 1 },
};

export const STAGES = 8;

export interface Contract {
    theme: string;
    objective: Objective;
    mod: ModId;
    stage: number;
    seed: number;
    pay: number;
    risk: number;
    level?: LevelDef; // set for campaign levels
}

export const themeOf = (id: string): Theme => THEMES.filter((t) => t.id === id)[0];

export function makeContracts(r: Rng, stage: number): Contract[] {
    const pool = shuffle(r, THEMES.filter((t) => stage >= t.from && stage <= t.to));
    const mods: ModId[] = stage === 0 ? ['none', 'skeleton'] : stage === STAGES - 1 ? ['none'] : shuffle(r, ['none', 'blackout', 'k9', 'lockdown', 'vip', 'skeleton', 'timer'] as ModId[]);
    if (stage === 1) mods.splice(mods.indexOf('k9'), 1);
    const n = Math.min(stage === 0 ? 2 : 3, pool.length);
    const out: Contract[] = [];
    for (let i = 0; i < n; i++) {
        const mod = mods[i % mods.length];
        out.push({
            theme: pool[i].id,
            objective: pick(r, pool[i].objectives),
            mod,
            stage,
            seed: Math.floor(r() * 0x7fffffff),
            pay: Math.round(((500 + stage * 380) * MODS[mod].pay * (0.92 + r() * 0.16)) / 10) * 10,
            risk: Math.max(1, Math.min(5, 1 + Math.floor(stage * 0.6) + MODS[mod].risk)),
        });
    }
    return out;
}

export function enemyRoster(r: Rng, c: Contract): EnemyId[] {
    if (c.level) return c.level.roster.slice();
    const list: EnemyId[] = [];
    let budget = 3 + c.stage * 1.35;
    if (c.mod === 'vip') budget *= 1.3;
    if (c.mod === 'skeleton') budget *= 0.62;
    if (c.stage === STAGES - 1) {
        list.push('kane');
        budget -= ENEMIES.kane.cost;
    }
    if (c.mod === 'k9') list.push('dog', 'dog');
    const pool = (Object.keys(ENEMIES) as EnemyId[]).filter((k) => ENEMIES[k].from <= c.stage);
    // Always meet the newest enemy type for this stage.
    for (const k of pool) if (ENEMIES[k].from === c.stage && c.stage > 0 && ENEMIES[k].cost <= budget) { list.push(k); budget -= ENEMIES[k].cost; }
    while (budget >= 1 && list.length < 13) {
        const k = pick(r, pool);
        if (ENEMIES[k].cost > budget + 0.3) continue;
        list.push(k);
        budget -= ENEMIES[k].cost;
    }
    return list;
}

// ---------------------------------------------------------------- gadgets
export type GadgetId = 'coin' | 'smoke' | 'dart' | 'emp' | 'steak' | 'decoy' | 'cloak' | 'key';
export const GADGETS: Record<GadgetId, { name: string; blurb: string; price: number; color: string }> = {
    coin: { name: 'Lucky Coin', blurb: 'Throw it. Guards go look.', price: 90, color: '#ffd45e' },
    smoke: { name: 'Smoke Bomb', blurb: 'Blocks sight. Breaks a chase.', price: 180, color: '#b8c4d6' },
    dart: { name: 'Sleep Dart', blurb: 'Puts the closest human to sleep.', price: 240, color: '#8cf0a0' },
    emp: { name: 'EMP Charge', blurb: 'Kills cameras, lasers, drones nearby.', price: 200, color: '#6cc8ff' },
    steak: { name: 'Juicy Steak', blurb: 'Dogs forget all about you.', price: 110, color: '#ff8a7a' },
    decoy: { name: 'Hologram', blurb: 'A fake thief that guards chase for 6 seconds.', price: 220, color: '#c8a0ff' },
    cloak: { name: 'Vanish Spray', blurb: 'Invisible for 4 seconds. Works while running.', price: 260, color: '#a8f0ff' },
    key: { name: 'Skeleton Key', blurb: 'Opens a lock or finishes a job in an instant.', price: 210, color: '#ffc08a' },
};
export const GADGET_IDS = Object.keys(GADGETS) as GadgetId[];

// ---------------------------------------------------------------- perks
export type PerkId = 'soles' | 'hands' | 'cloak' | 'adrenaline' | 'greed' | 'longdash' | 'heart' | 'ghost' | 'magnet' | 'insulated'
    | 'whisperer' | 'hacker' | 'chokehold' | 'pockets' | 'escape' | 'senses' | 'wind' | 'acrobat' | 'sprinter' | 'perfect' | 'muscle' | 'sleight' | 'nightowl' | 'spare';
export const PERKS: Record<PerkId, { name: string; blurb: string; icon: string; color: string }> = {
    soles: { name: 'Soft Soles', blurb: 'Your footsteps carry 45% less far.', icon: 'shoe', color: '#9ad0ff' },
    hands: { name: 'Quick Hands', blurb: 'Pick, crack and hack 40% faster.', icon: 'hand', color: '#ffd45e' },
    cloak: { name: 'Shadow Cloak', blurb: 'You are noticed 35% slower.', icon: 'cloak', color: '#a08cff' },
    adrenaline: { name: 'Adrenaline', blurb: '+18% speed while being chased.', icon: 'bolt', color: '#ff7a6a' },
    greed: { name: 'Fence Friend', blurb: 'All loot is worth 30% more.', icon: 'coin', color: '#ffc34a' },
    longdash: { name: 'Long Dash', blurb: 'Dash goes 45% further.', icon: 'dash', color: '#6fe0c8' },
    heart: { name: 'Tough Skin', blurb: '+1 max heart, and heal 1 now.', icon: 'heart', color: '#ff6a88' },
    ghost: { name: 'Ghost Step', blurb: 'Invisible for 0.8s after a dash.', icon: 'ghost', color: '#d8e6ff' },
    magnet: { name: 'Sticky Fingers', blurb: 'Grab loot from further away.', icon: 'magnet', color: '#ff9ad0' },
    insulated: { name: 'Rubber Suit', blurb: 'Ignore the first hit of every heist.', icon: 'shield', color: '#8cf0a0' },
    whisperer: { name: 'Dog Whisperer', blurb: 'Dogs barely notice you.', icon: 'paw', color: '#e0b080' },
    hacker: { name: 'Backdoor', blurb: 'Cameras and lasers start offline for 30s.', icon: 'chip', color: '#5cf2e0' },
    chokehold: { name: 'Chokehold', blurb: 'Takedowns are permanent and work on SWAT.', icon: 'fist', color: '#ff8a5a' },
    pockets: { name: 'Deep Pockets', blurb: '+1 of every gadget, right now.', icon: 'bag', color: '#c8a878' },
    escape: { name: 'Escape Artist', blurb: 'Drop a smoke cloud whenever you are hit.', icon: 'smoke', color: '#b8c4d6' },
    senses: { name: 'Sixth Sense', blurb: 'Sense guards through walls from afar.', icon: 'eye', color: '#8ce0ff' },
    wind: { name: 'Second Wind', blurb: 'The first time you shake off a chase, heal one heart.', icon: 'wind', color: '#a8ffb8' },
    acrobat: { name: 'Acrobat', blurb: 'Dash straight through lasers.', icon: 'laser', color: '#ff5f7a' },
    sprinter: { name: 'Light Frame', blurb: '+10% movement speed.', icon: 'run', color: '#ffe08a' },
    perfect: { name: 'Golden Ear', blurb: 'The gold zone is twice as wide when cracking.', icon: 'dial', color: '#ffd76a' },
    muscle: { name: 'Strong Back', blurb: 'Heavy loot does not slow you down, and you can dash with it.', icon: 'fist', color: '#ffa070' },
    sleight: { name: 'Light Fingers', blurb: 'Pickpocket from further away and from the side.', icon: 'key', color: '#8cf0c8' },
    nightowl: { name: 'Night Owl', blurb: '+15% speed in the dark.', icon: 'owl', color: '#9a8cff' },
    spare: { name: 'Double Pocket', blurb: 'Every third gadget is free.', icon: 'bag', color: '#ffb8e0' },
};
export const PERK_IDS = Object.keys(PERKS) as PerkId[];

// ---------------------------------------------------------------- permanent upgrades
export type UpgradeId = 'vest' | 'wallet' | 'kit' | 'choice' | 'shoes' | 'rep';
export const UPGRADES: Record<UpgradeId, { name: string; blurb: string; max: number; cost: number[] }> = {
    vest: { name: 'Padded Vest', blurb: '+1 starting heart', max: 2, cost: [12, 40] },
    wallet: { name: 'Seed Money', blurb: '+$200 at the start of a run', max: 3, cost: [5, 12, 25] },
    kit: { name: 'Starter Kit', blurb: '+1 coin and smoke per level', max: 3, cost: [6, 14, 28] },
    choice: { name: 'Wide Network', blurb: 'One more perk to choose from', max: 1, cost: [30] },
    shoes: { name: 'Better Sneakers', blurb: '+4% speed per level', max: 3, cost: [8, 18, 32] },
    rep: { name: 'Street Name', blurb: '+20% reputation per level', max: 2, cost: [15, 35] },
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export interface Run {
    seed: number;
    daily: string; // date for the daily run, empty for a normal one
    stage: number;
    cash: number;
    earned: number;
    hp: number;
    maxHp: number;
    perks: PerkId[];
    gadgets: Record<GadgetId, number>;
    sel: GadgetId;
    ghosts: number;
    speedMul: number;
    offers: Contract[];
    phase: 'contracts' | 'perks' | 'shop';
    perkOffer: PerkId[];
    healed: boolean;
}

export function newRun(seed: number, up: Record<UpgradeId, number>, daily: string): Run {
    const hp = 3 + up.vest;
    const cash = 100 + up.wallet * 200;
    return {
        seed, daily, stage: 0, cash, earned: 0, hp, maxHp: hp, perks: [],
        gadgets: { coin: 2 + up.kit, smoke: 1 + up.kit, dart: 0, emp: 0, steak: 0, decoy: 0, cloak: 0, key: 0 },
        sel: 'coin', ghosts: 0, speedMul: 1 + up.shoes * 0.04, offers: [], phase: 'contracts', perkOffer: [], healed: false,
    };
}

export function offerPerks(r: Rng, run: Run, n: number): PerkId[] {
    return shuffle(r, PERK_IDS.filter((p) => run.perks.indexOf(p) < 0 || p === 'heart' || p === 'pockets')).slice(0, n);
}

export const lootValue = (r: Rng, stage: number) => irand(r, 3, 8) * 10 + stage * 12;

// ---------------------------------------------------------------- campaign
export const LEVELS_PER_CHAPTER = 10;
export type StarGoal = 'ghost' | 'quiet' | 'fast' | 'loot' | 'clean' | 'nogadget' | 'nohit';
export const STAR_GOALS: Record<StarGoal, { name: string }> = {
    ghost: { name: 'Never spotted' },
    quiet: { name: 'No alarms' },
    fast: { name: 'Under {0} seconds' }, // {0} is LevelDef.par
    loot: { name: 'Take all the loot' },
    clean: { name: 'No takedowns' },
    nogadget: { name: 'No gadgets used' },
    nohit: { name: 'Not a scratch' },
};

/** Floor plan families, so levels feel different to walk through. */
export type Plan = 'rooms' | 'ring' | 'hall' | 'wings' | 'maze' | 'court' | 'tower' | 'corridor';

export interface LevelDef {
    id: number; // place in the campaign, 1..100: may change when levels move
    key: number; // permanent number, used in saves
    rev: number; // grows when the level became a different job
    chapter: number; // 1..10
    name: string; // English source text
    theme: string;
    objective: Objective;
    mod: ModId;
    seed: number;
    plan: Plan;
    w: number;
    h: number;
    roster: EnemyId[];
    cams: number;
    lasers: number;
    spots: number; // roving searchlights
    plates: number; // pressure plates
    lit: number; // share of rooms with lights on, 0..1
    par: number; // seconds
    goals: [StarGoal, StarGoal];
    tip?: string; // one short sentence that teaches the idea of this level
}

export interface Chapter { id: number; theme: string; name: string; boss: EnemyId[] }
export const CHAPTERS: Chapter[] = [
    { id: 1, theme: 'pawn', name: 'Small Time', boss: ['sarge'] },
    { id: 2, theme: 'mansion', name: 'Old Money', boss: ['handler'] },
    { id: 3, theme: 'museum', name: 'Night at the Museum', boss: ['fox'] },
    { id: 4, theme: 'casino', name: 'High Stakes', boss: ['kane'] },
    { id: 5, theme: 'jail', name: 'Jailbreak', boss: ['commander'] },
    { id: 6, theme: 'bank', name: 'The Big Vault', boss: ['overseer'] },
    { id: 7, theme: 'harbor', name: 'Dark Water', boss: ['director'] },
    { id: 8, theme: 'lab', name: 'Bright Future', boss: ['handler', 'overseer'] },
    { id: 9, theme: 'evidence', name: 'Into the Lion\'s Den', boss: ['fox', 'director'] },
    { id: 10, theme: 'reserve', name: 'The Midnight Diamond', boss: ['kane'] },
];

/** The campaign level that must be finished to unlock each trick and gadget. 0 = from the start. */
export const PERK_UNLOCK: Record<PerkId, number> = {
    soles: 2, hands: 4, sprinter: 6, cloak: 8, magnet: 10, whisperer: 12, longdash: 15, perfect: 18, heart: 20, greed: 23, insulated: 26, acrobat: 29,
    nightowl: 32, sleight: 35, adrenaline: 38, muscle: 41, hacker: 45, escape: 49, senses: 53, ghost: 58, chokehold: 63, spare: 69, pockets: 76, wind: 84,
};
export const GADGET_UNLOCK: Record<GadgetId, number> = { coin: 0, smoke: 3, steak: 11, dart: 16, emp: 22, key: 34, decoy: 44, cloak: 56 };
/** How many of a gadget one campaign slot holds. */
export const GADGET_CHARGES: Record<GadgetId, number> = { coin: 3, smoke: 2, steak: 2, dart: 1, emp: 2, key: 1, decoy: 2, cloak: 1 };
/** Slots grow with the number of finished levels. */
export const perkSlots = (done: number) => (done < 2 ? 0 : done < 10 ? 1 : done < 30 ? 2 : 3);
export const gadgetSlots = (done: number) => (done < 3 ? 1 : done < 25 ? 2 : 3);

export interface Loadout { perks: PerkId[]; gadgets: GadgetId[] }

/** A fresh Run for one campaign level. */
export function campaignRun(def: LevelDef, up: Record<UpgradeId, number>, load: Loadout): Run {
    const run = newRun(def.seed, up, '');
    run.perks = load.perks.slice();
    for (const g of GADGET_IDS) run.gadgets[g] = load.gadgets.indexOf(g) >= 0 ? GADGET_CHARGES[g] + (g === 'coin' || g === 'smoke' ? up.kit : 0) : 0;
    if (run.perks.indexOf('pockets') >= 0) for (const g of load.gadgets) run.gadgets[g]++;
    if (run.perks.indexOf('heart') >= 0) { run.maxHp++; run.hp++; }
    run.sel = load.gadgets[0] || 'coin';
    return run;
}

/** Wraps a level definition so World and generate can use it. stage maps 1..100 onto the 0..7 scale of the night run. */
export function levelContract(def: LevelDef): Contract {
    const stage = Math.min(7, Math.floor((def.id - 1) / 13));
    return { theme: def.theme, objective: def.objective, mod: def.mod, stage, seed: def.seed, pay: 300 + def.id * 40, risk: Math.min(5, 1 + Math.floor((def.id - 1) / 20)), level: def };
}
