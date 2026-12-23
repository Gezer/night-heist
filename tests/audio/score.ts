// Checks the written music without playing it: ranges, scales, clashes, variety. Run: node tests/audio/run.mjs score
import { THEMES, bar, chordsOf, needs } from '../../assets/scripts/audio/score';
import { DRUM, INST } from '../../assets/scripts/audio/synth';
import { FX } from '../../assets/scripts/audio/sfx';
let bad = 0; const fail = (s: string) => { bad++; if (bad < 40) console.log('  !', s); };
const verbose = process.argv.includes('-v');
for (const th of THEMES) {
    const total = th.form.length * 8, row: string[] = [];
    for (const [label, level, boss] of [['calm', 0, false], ['warm', 1, false], ['hot', 2, false], ['boss', 0, true], ['boss-hot', 2, true], ['result', 3, false]] as [string, number, boolean][]) {
        if (th.name === 'menu' && label !== 'calm') continue;
        const need = needs(th, boss), sigs: string[] = [];
        let notes = 0, pitched = 0, long = 0, outside = 0, clash = 0, leadLong = 0, leadChord = 0, poly = 0; const seen: Record<string, number> = {};
        for (let n = 0; n < total * 2; n++) {
            const l = bar(th, n, level, boss), cs = chordsOf(th, n);
            if (JSON.stringify(l) !== JSON.stringify(bar(th, n, level, boss))) fail(`${th.name} bar ${n} not repeatable`);
            if (n < total) sigs.push(l.map((x) => `${x.i}${x.t.toFixed(1)}${x.m}`).join());
            notes += l.length;
            for (const x of l) {
                if (!(x.t >= 0 && x.t < th.beats && x.d > 0 && x.v > 0 && x.v <= 1.6)) fail(`${th.name} ${label} bar ${n}: odd note ${JSON.stringify(x)}`);
                if (!need.includes(x.i)) fail(`${th.name} ${label}: ${x.i} is not prepared`);
                if (!x.m) { if (!DRUM[x.i]) fail('no drum ' + x.i); continue; }
                const s = INST[x.i]; if (!s) { fail('no instrument ' + x.i); continue; }
                if (x.m < s.lo - 3 || x.m > s.hi + 5) fail(`${th.name} ${label} bar ${n}: ${x.i} ${x.m} out of range`);
                pitched++;
                const c = cs[cs.length > 1 && x.t >= th.beats / 2 - 0.02 ? 1 : 0], pc = (x.m - th.key - c.root + 48) % 12;
                if (x.d > 0.55 && !(x.k === 'b' && x.t > th.beats / cs.length - 1.05)) { long++; if (!c.scale.includes(pc)) { outside++; if (verbose) console.log('   outside', th.name, label, n % 48, x.i, pc, x.t.toFixed(2), x.d.toFixed(2)); } if (x.k === 'l') { leadLong++; if (c.tones.some((y) => y % 12 === pc)) leadChord++; } }
            }
            const p = l.filter((x) => x.m);
            for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
                const a = p[i], b = p[j], over = Math.min(a.t + a.d, b.t + b.d) - Math.max(a.t, b.t), d = Math.abs(a.m - b.m);
                if (over > 0.3 && (d === 1 || d === 13) && !(a.k === 'c' && b.k === 'c')) { clash++; const k = [a.i, b.i].join('/') + ' ' + a.k + b.k; seen[k] = (seen[k] || 0) + 1; if (over > 0.8 && a.k !== 'c' && b.k !== 'c') fail(`${th.name} ${label} bar ${n}: long clash ${a.i} ${a.m} / ${b.i} ${b.m}`); }
            }
            for (let t = 0; t < th.beats; t += 0.25) poly = Math.max(poly, l.filter((x) => x.t <= t && x.t + Math.max(x.d, 0.3) > t).length);
        }
        const uniq = new Set(sigs).size;
        if (label === 'calm' && uniq < 40) fail(`${th.name}: only ${uniq} different bars`);
        row.push(`${label}: ${(notes / total / 2).toFixed(0)}/bar uniq ${uniq}/${total} poly ${poly} outside ${(outside / Math.max(1, long) * 100).toFixed(1)}% lead-on-chord ${(leadChord / Math.max(1, leadLong) * 100).toFixed(0)}% rubs ${(clash / pitched * 100).toFixed(1)}%` + (verbose ? ' ' + JSON.stringify(seen) : ''));
    }
    console.log(`${th.name} key ${th.key} ${th.bpm} bpm ${th.beats}/4, ${total} bars = ${(total * th.beats * 60 / th.bpm).toFixed(0)} s\n   ` + row.join('\n   '));
}
const names = 'step glass glasssoft dash door coin pickup clink throw huh spotted bark lost alarm radio zap taser charge dial beep saw unlock deny hide vent switch ko dart emp smoke hurt shield jackpot win busted tap buy charge2 slam whistle flash flashthrow scan lock snipe click spot perfect style key lift drop free friend drill jam fix decoy cloak boss steal star unlockbig page swoosh badge start fail typing'.split(' ');
for (const n of names) if (!FX[n]) fail('missing effect ' + n);
console.log(names.length + ' effects,', bad, 'problems'); process.exit(bad ? 1 : 0);
