import { sys } from 'cc';
import { Lang } from './i18n';
import { Loadout, GADGET_IDS, Run, UPGRADE_IDS, UpgradeId } from './data';

const KEY = 'night-heist-v1';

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
}

export function loadSave(): Save {
    const s: Save = { rep: 0, up: {} as Record<UpgradeId, number>, best: 0, wins: 0, runs: 0, bestStage: 0, daily: {}, sound: true, music: true, lefty: false, lang: 'he', hints: {}, run: null, stars: {}, times: {}, load: { perks: [], gadgets: ['coin'] }, outfit: 'classic', badges: {}, story: {} };
    try {
        const raw = sys.localStorage.getItem(KEY);
        if (raw) Object.assign(s, JSON.parse(raw));
    } catch (e) { /* private browsing or damaged data: start fresh */ }
    // Night runs saved before new gadgets existed.
    if (s.run) for (const g of GADGET_IDS) s.run.gadgets[g] = s.run.gadgets[g] || 0;
    for (const u of UPGRADE_IDS) s.up[u] = s.up[u] || 0;
    return s;
}

export function store(s: Save) {
    try { sys.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ }
}
