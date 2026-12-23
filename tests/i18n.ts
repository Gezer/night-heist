// Fails when any text the player can see has no Hebrew translation, or loses a {0} value.
import fs from 'node:fs';
import { HE, tr } from '../assets/scripts/i18n';
import { ENEMIES, GADGETS, MODS, PERKS, THEMES, UPGRADES } from '../assets/scripts/data';
const need = new Set<string>();
for (const t of [ENEMIES, GADGETS, MODS, PERKS, UPGRADES] as Record<string, { name: string; blurb: string }>[]) for (const v of Object.values(t)) need.add(v.name).add(v.blurb);
for (const t of THEMES) need.add(t.name).add(t.prize);
const src = ['Main', 'world', 'render'].map((f) => fs.readFileSync(`assets/scripts/${f}.ts`, 'utf8')).join('\n').replace(/^import.*$/gm, '').replace(/\/\/ .*$/gm, '');
for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
    const s = m[1].replace(/\\'/g, "'");
    // Sentences, or labels in capitals. Lower-case single words are internal ids.
    if (/[A-Za-z]/.test(s) && !/^#/.test(s) && (/^["+{]*[A-Z][^]*[A-Za-z! ]/.test(s) || /[a-z] [a-z]/i.test(s))) need.add(s);
}
const skip = new Set(['English', 'AbortError', 'Main']);
const bad = [...need].filter((s) => !skip.has(s) && !(s in HE)).map((s) => 'missing: ' + s);
for (const k in HE) {
    const a = (k.match(/\{\d\}/g) || []).sort().join(), b = (HE[k].match(/\{\d\}/g) || []).sort().join();
    if (a !== b) bad.push('values differ: ' + k);
    if (/[\u2013\u2014]/.test(HE[k])) bad.push('dash: ' + k);
}
if (tr('Heist {0} of {1}', 2, 8) !== 'שוד 2 מתוך 8') bad.push('tr() broken');
console.log(`i18n: ${need.size} texts checked, ${bad.length} problems`);
if (bad.length) { bad.forEach((b) => console.log(' -', b)); process.exit(1); }
