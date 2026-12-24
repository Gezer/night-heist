// Stands in for the engine when saves are tested in Node.
const box: Record<string, string> = {};
export const sys = { localStorage: { getItem: (k: string) => (k in box ? box[k] : null), setItem: (k: string, v: string) => { box[k] = v; }, box } };
