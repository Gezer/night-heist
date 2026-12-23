import { sys } from 'cc';
import { Lang } from './i18n';
import { Run, UPGRADE_IDS, UpgradeId } from './data';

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
}

export function loadSave(): Save {
    const s: Save = { rep: 0, up: {} as Record<UpgradeId, number>, best: 0, wins: 0, runs: 0, bestStage: 0, daily: {}, sound: true, music: true, lefty: false, lang: 'he', hints: {}, run: null };
    try {
        const raw = sys.localStorage.getItem(KEY);
        if (raw) Object.assign(s, JSON.parse(raw));
    } catch (e) { /* private browsing or damaged data: start fresh */ }
    for (const u of UPGRADE_IDS) s.up[u] = s.up[u] || 0;
    return s;
}

export function store(s: Save) {
    try { sys.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ }
}
