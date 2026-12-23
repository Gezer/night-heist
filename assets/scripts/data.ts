import { Rng, irand, pick, shuffle } from './util';

// ---------------------------------------------------------------- enemies
export type EnemyId = 'guard' | 'cop' | 'dog' | 'detective' | 'swat' | 'fbi' | 'drone' | 'kane';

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
    kane: { name: 'Inspector Kane', walk: 2.0, run: 3.7, range: 8, half: 0.55, sense: 1.4, darkMul: 0.9, shoots: true, checksHiding: true, noKo: true, radio: true, from: 99, cost: 5, blurb: 'He has hunted you for years.' },
};

// ---------------------------------------------------------------- heists
export type Objective = 'safe' | 'artifacts' | 'hack';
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
    const list: EnemyId[] = [];
    let budget = 3 + c.stage * 1.35;
    if (c.mod === 'vip') budget *= 1.3;
    if (c.mod === 'skeleton') budget *= 0.62;
    if (c.stage === STAGES - 1) {
        list.push('kane');
        budget -= 3;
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
export type GadgetId = 'coin' | 'smoke' | 'dart' | 'emp' | 'steak';
export const GADGETS: Record<GadgetId, { name: string; blurb: string; price: number; color: string }> = {
    coin: { name: 'Lucky Coin', blurb: 'Throw it. Guards go look.', price: 90, color: '#ffd45e' },
    smoke: { name: 'Smoke Bomb', blurb: 'Blocks sight. Breaks a chase.', price: 180, color: '#b8c4d6' },
    dart: { name: 'Sleep Dart', blurb: 'Drops the closest visible human.', price: 240, color: '#8cf0a0' },
    emp: { name: 'EMP Charge', blurb: 'Kills cameras, lasers, drones nearby.', price: 200, color: '#6cc8ff' },
    steak: { name: 'Juicy Steak', blurb: 'Dogs forget all about you.', price: 110, color: '#ff8a7a' },
};
export const GADGET_IDS = Object.keys(GADGETS) as GadgetId[];

// ---------------------------------------------------------------- perks
export type PerkId = 'soles' | 'hands' | 'cloak' | 'adrenaline' | 'greed' | 'longdash' | 'heart' | 'ghost' | 'magnet' | 'insulated'
    | 'whisperer' | 'hacker' | 'chokehold' | 'pockets' | 'escape' | 'senses' | 'wind' | 'acrobat' | 'sprinter';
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
    wind: { name: 'Second Wind', blurb: 'Heal 1 heart after an unseen heist.', icon: 'wind', color: '#a8ffb8' },
    acrobat: { name: 'Acrobat', blurb: 'Dash straight through lasers.', icon: 'laser', color: '#ff5f7a' },
    sprinter: { name: 'Light Frame', blurb: '+10% movement speed.', icon: 'run', color: '#ffe08a' },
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
        gadgets: { coin: 2 + up.kit, smoke: 1 + up.kit, dart: 0, emp: 0, steak: 0 },
        sel: 'coin', ghosts: 0, speedMul: 1 + up.shoes * 0.04, offers: [], phase: 'contracts', perkOffer: [], healed: false,
    };
}

export function offerPerks(r: Rng, run: Run, n: number): PerkId[] {
    return shuffle(r, PERK_IDS.filter((p) => run.perks.indexOf(p) < 0 || p === 'heart' || p === 'pockets')).slice(0, n);
}

export const lootValue = (r: Rng, stage: number) => irand(r, 3, 8) * 10 + stage * 12;
