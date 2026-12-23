// The 100 campaign levels. PLACEHOLDER: replaced by the real, hand-tuned list.
import { CHAPTERS, LevelDef } from './data';
export const LEVELS: LevelDef[] = [];
for (let i = 0; i < 100; i++) {
    const ch = CHAPTERS[Math.floor(i / 10)], n = (i % 10) + 1;
    LEVELS.push({
        id: i + 1, chapter: ch.id, name: 'Night Guard', theme: ch.theme, objective: (['safe', 'artifacts', 'hack'] as const)[i % 3], mod: 'none', seed: 1000 + i, plan: 'rooms', w: 24 + Math.floor(i / 12), h: 19 + Math.floor(i / 16),
        roster: n === 10 ? ['guard', ...ch.boss] : i < 10 ? ['guard', 'guard'] : ['guard', 'cop', 'cop'], cams: i > 20 ? 1 : 0, lasers: i > 22 ? 1 : 0, spots: 0, plates: 0, lit: 0.68, par: 70, goals: ['ghost', 'fast'],
    });
}
export const levelById = (id: number): LevelDef => LEVELS[id - 1];
