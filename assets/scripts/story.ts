// Story lines. Text is English source; Hebrew lives in i18n.ts. PLACEHOLDER content.
/** who: a character id used for the portrait. */
export type Who = 'thief' | 'nina' | 'gus' | 'pixel' | 'kane';
export interface Line { who: Who; text: string }
export const CAST: Record<Who, { name: string; color: string }> = {
    thief: { name: 'You', color: '#f2f0ff' },
    nina: { name: 'Nina', color: '#ff9ad0' }, // the planner
    gus: { name: 'Gus', color: '#ffd45e' }, // the driver
    pixel: { name: 'Pixel', color: '#5cf2e0' }, // the hacker
    kane: { name: 'Inspector Kane', color: '#ff4a5a' },
};
/** Keys: 'c1'..'c10' before a chapter, 'b1'..'b10' before its boss, 'w1'..'w10' after winning it. */
export const SCENES: Record<string, Line[]> = {};
