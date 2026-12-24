// Fails when any text the player can see has no good Hebrew: missing, a lost {0}, leftover English, dashes, niqqud, or a sentence glued together from pieces.
// The sources are read with the TypeScript parser, so new files under assets/scripts are covered without touching this test.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import { CHAPTERS, ENEMIES, GADGETS, MODS, PERKS, STAR_GOALS, THEMES, UPGRADES } from '../assets/scripts/data';
import { HE, rtl, setLang, tr } from '../assets/scripts/i18n';
import { LEVELS } from '../assets/scripts/levels';
import { CAST, SCENES } from '../assets/scripts/story';

const ROOT = 'assets/scripts', bad: string[] = [], warn: string[] = [];
/** English that may stay inside Hebrew text. */
const LATIN = new Set(['EMP', 'FBI', 'VIP', 'WASD', 'SHIFT', 'SPACE', 'ESC', 'ENTER', 'F', 'Q', 'P', 'E', 'K', 'O', 'CPU', 'DJ', 'GPS', 'USB']);
/** Texts that are the same in both languages, and strings that only look like text. */
const SAME = new Set(['English', 'AbortError', 'Main', 'F', 'Q', 'WASD', 'Esc']);
/** Functions that show their text to the player, and the place of the text in their arguments. */
const SHOW: Record<string, number> = { tr: 0, text: 0, fit: 0, para: 0, typed: 0, tall: 0, widthOf: 0, say: 0, flair: 0, note: 0, button: 1, header: 1, tabs: 1, round: 6 };

// ---------------------------------------------------------------- what needs a translation
const need = new Map<string, string>(), literals = new Set<string>();
const want = (s: string | undefined, where: string) => { if (s && !need.has(s)) need.set(s, where); };
for (const [k, t] of Object.entries({ ENEMIES, GADGETS, MODS, PERKS, UPGRADES }) as [string, Record<string, { name: string; blurb: string }>][]) for (const id in t) { want(t[id].name, `${k}.${id}`); want(t[id].blurb, `${k}.${id}`); }
for (const t of THEMES) { want(t.name, 'theme ' + t.id); want(t.prize, 'theme ' + t.id); }
for (const c of CHAPTERS) want(c.name, 'chapter ' + c.id);
for (const g in STAR_GOALS) want(STAR_GOALS[g as 'ghost'].name, 'star goal ' + g);
for (const l of LEVELS) { want(l.name, 'level ' + l.id); want(l.tip, 'tip of level ' + l.id); }
for (const w in CAST) want(CAST[w as 'nina'].name, 'cast ' + w);
for (const s in SCENES) SCENES[s].forEach((l, i) => want(l.text, `scene ${s} line ${i + 1}`));

const files: string[] = [];
const list = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) list(p); else if (/\.ts$/.test(f.name) && f.name !== 'i18n.ts') files.push(p); } };
list(ROOT);
/** Data files whose texts were collected above, and files that only make sound or pictures. */
const DATA = /(^|\/)(data|levels|story|level|audio|util|save|draw)\.ts$|\/audio\//;
const words = (s: string) => /[A-Za-z]{2}/.test(s.replace(/\{\d\}/g, ''));
const looksShown = (s: string) => !/^[#/]|^[\w-]+$(?<![A-Z])|sans-serif|^\d+px/.test(s) && (/^["+{(]*[^a-z]*[A-Z][^]*[A-Za-z! ]/.test(s) || /[a-z] [a-z]/i.test(s));

for (const file of files) {
    const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2020, true), short = path.relative(ROOT, file), at = (n: ts.Node) => `${short}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const nameOf = (c: ts.CallExpression) => (ts.isPropertyAccessExpression(c.expression) ? c.expression.name.text : ts.isIdentifier(c.expression) ? c.expression.text : '');
    /** Every way the value of an argument can come out: both sides of ?: and ||. */
    const outcomes = (n: ts.Expression): ts.Expression[] => {
        if (ts.isParenthesizedExpression(n)) return outcomes(n.expression);
        if (ts.isConditionalExpression(n)) return [...outcomes(n.whenTrue), ...outcomes(n.whenFalse)];
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.BarBarToken) return [...outcomes(n.left), ...outcomes(n.right)];
        if (ts.isArrayLiteralExpression(n)) return n.elements.reduce((a, e) => a.concat(outcomes(e)), [] as ts.Expression[]);
        return [n];
    };
    const parts = (n: ts.Expression): ts.Expression[] => (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken ? [...parts(n.left), ...parts(n.right)] : ts.isParenthesizedExpression(n) ? parts(n.expression) : [n]);
    const shown = (e: ts.Expression, how: string) => {
        if (ts.isStringLiteralLike(e)) { if (words(e.text)) want(e.text, at(e)); if (how !== 'tr' && /\{\d\}/.test(e.text)) bad.push(`${at(e)} shows the raw {0} of "${e.text}", needs tr()`); return; }
        if (ts.isTemplateExpression(e)) { const t = [e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(' '); if (words(t)) bad.push(`${at(e)} text glued together: ${e.getText()}`); return; }
        const p = parts(e);
        if (p.length < 2) return;
        const said = p.filter((q) => ts.isStringLiteralLike(q) && words(q.text)), calls = p.filter((q) => ts.isCallExpression(q) && nameOf(q) === 'tr');
        if (said.length) bad.push(`${at(e)} text glued together: ${e.getText()}`);
        else if (calls.length > 1) warn.push(`${at(e)} two translations joined, check the order in Hebrew: ${e.getText().slice(0, 90)}`);
    };
    const walk = (n: ts.Node) => {
        if (ts.isImportDeclaration(n) || ts.isTypeNode(n)) return;
        if (ts.isCallExpression(n)) {
            const f = nameOf(n), i = SHOW[f];
            // Painters have a round() for shapes too; only the one with a caption counts.
            if (i !== undefined && n.arguments.length > i) for (const e of outcomes(n.arguments[i])) shown(e, f);
            if (f === 'tr') for (const e of outcomes(n.arguments[0])) if (ts.isStringLiteralLike(e)) { const max = Math.max(-1, ...(e.text.match(/\{\d\}/g) || []).map((q) => Number(q[1]))); if (n.arguments.length - 1 < max + 1 && !n.arguments.some((q) => ts.isSpreadElement(q))) bad.push(`${at(n)} tr() gets ${n.arguments.length - 1} values for "${e.text}"`); }
        }
        if (ts.isStringLiteralLike(n)) {
            literals.add(n.text);
            const p = n.parent, compared = (ts.isBinaryExpression(p) && /^[=!]==?$/.test(p.operatorToken.getText())) || ts.isCaseClause(p) || (ts.isPropertyAssignment(p) && p.name === n) || ts.isElementAccessExpression(p);
            if (!compared && !DATA.test(file) && looksShown(n.text)) want(n.text, at(n));
        }
        ts.forEachChild(n, walk);
    };
    walk(src);
}

// ---------------------------------------------------------------- the translations
const holes = (s: string) => (s.match(/\{\d\}/g) || []).sort().join();
for (const [s, where] of need) {
    if (SAME.has(s)) continue;
    if (/[\u0590-\u05FF]/.test(s)) { if (s !== 'עברית') bad.push(`${where} Hebrew text in the code: ${s}`); continue; }
    if (!Object.prototype.hasOwnProperty.call(HE, s)) bad.push(`${where} missing: ${s}`);
    if (/[\u2013\u2014]/.test(s)) bad.push(`${where} long dash in the English text: ${s}`);
    if (/ {2}/.test(s.replace(/\{\d\} {2,4}|\s{2,4}\(?\{\d\}/g, ''))) warn.push(`${where} double space in the English text: ${s}`);
}
setLang('he');
let marks = 0;
for (const k in HE) {
    const v = HE[k], no = (m: string) => bad.push(`${m}: ${k} = ${v}`);
    if (holes(k) !== holes(v)) no('values differ');
    if (/[\u2013\u2014]/.test(v)) no('long dash');
    if (/[\u0591-\u05C7]/.test(v.replace(/\u05BE/g, ''))) no('niqqud');
    if (/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(v)) no('direction marks belong to rtl()');
    if (/ {2}/.test(v) && !/ {2}/.test(k)) no('double space');
    if (/^\s|\s$/.test(v) && !/^\s|\s$/.test(k)) no('space at the edge');
    if (/\s[.,!?:;]/.test(v)) no('space before punctuation');
    if (!/[\u05D0-\u05EA]/.test(v) && words(k) && !LATIN.has(k.toUpperCase())) no('no Hebrew in the translation');
    for (const w of v.replace(/\{\d\}/g, ' ').match(/[A-Za-z]+/g) || []) if (!LATIN.has(w.toUpperCase())) no(`English "${w}" left over`);
    if (!need.has(k) && !literals.has(k)) warn.push('unused translation: ' + k);
    // Direction: every line is wrapped, embedded numbers are closed again, and nothing but marks was added.
    const full = tr(k, 12, 34, 5, 6), out = rtl(full);
    if (/[\u0590-\u05FF]/.test(full)) for (const l of out.split('\n')) {
        let depth = 0, low = 1;
        for (const c of l) { if (c === '\u202B' || c === '\u202A') depth++; if (c === '\u202C') { depth--; low = Math.min(low, depth); } }
        if (l[0] !== '\u202B' || l[l.length - 1] !== '\u202C' || depth !== 0 || low < 0) no('direction marks are not balanced');
        marks++;
    }
    if (out.replace(/[\u202A-\u202C]/g, '') !== full) no('rtl() changes the text');
}
const is = (a: string, b: string, m: string) => { if (a !== b) bad.push(`${m}: got "${a}"`); };
is(tr('Heist {0} of {1}', 2, 8), 'שוד 2 מתוך 8', 'tr() broken');
is(rtl('plain'), 'plain', 'rtl() must leave English alone');
is(rtl('עוד +18%'), '\u202Bעוד \u202A+18%\u202C\u202C', 'signed numbers must keep their sign in front');
is(tr('constructor'), 'constructor', 'tr() finds things that are not translations');

console.log(`i18n: ${need.size} texts and ${marks} Hebrew lines checked, ${bad.length} problems, ${warn.length} warnings`);
const show = (a: string[], n: number) => { a.slice(0, n).forEach((b) => console.log(' -', b)); if (a.length > n) console.log(`   and ${a.length - n} more`); };
if (warn.length) { console.log('warnings'); show(warn, process.argv.indexOf('--all') > 0 ? 999 : 12); }
// Missing texts can be many, so everything else comes first.
bad.sort((a, b) => Number(/ missing: /.test(a)) - Number(/ missing: /.test(b)));
if (bad.length) { console.log('problems'); show(bad, process.argv.indexOf('--all') > 0 ? 9999 : 60); process.exit(1); }
