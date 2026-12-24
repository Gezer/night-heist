// Opens every screen in Hebrew and English at four sizes and looks for text that does not fit, overlaps, is too small or is not translated.
//   npm run build && npm run uicheck -- [--dist dist] [--out .cache/ui] [--sizes 375x812,844x390] [--langs he,en] [--only map,card] [--all]
// Pictures: one contact sheet per size, <out>/sheet-WxH.png. Exits with 1 when something is wrong.
import fs from 'node:fs'; import path from 'node:path';
import { arg, open } from './chrome.mjs';

const dist = arg('dist', 'dist'), out = path.resolve(arg('out', '.cache/ui')), sizes = arg('sizes', '375x667,375x812,844x390,1024x768').split(',').map((s) => s.split('x').map(Number)), langs = arg('langs', 'he,en').split(','), only = arg('only', ''), all = process.argv.includes('--all'), MIN_FONT = Number(arg('font', '11'));

// Name, script that brings the screen up, frames to run before looking. New screens of Main.ts that are missing here are opened with go(name).
const PLAY = 'heist.world.p.inv = 99;';
const SCREENS = [
    ['title', 'fresh(); heist.go("title")', 60],
    ['title played', 'rich(); heist.go("title")', 60],
    ['map', 'rich(); heist.toMap()', 60],
    ['map start', 'fresh(); heist.toMap()', 60],
    ['card', 'rich(); heist.sel = 12; heist.go("card")', 60],
    ['card boss', 'rich(); heist.sel = 50; heist.go("card")', 60],
    ['loadout', 'rich(); heist.sel = 46; heist.go("loadout")', 60],
    ['story', 'rich(); heist.scene.play("c1", heist.scenes.c1, () => {}); heist.go("story"); tick(2); heist.scene.lt = 99', 40],
    ['game', `rich(); heist.save.hints = {}; heist.startLevel(1); ${PLAY}`, 200],
    ['game late', `rich(); heist.startLevel(46); ${PLAY}`, 90],
    ['paused', `rich(); heist.startLevel(46); ${PLAY} tick(30); heist.pause(true)`, 40],
    ['result', 'rich(); win(47)', 420],
    ['result first', 'fresh(); win(3)', 420],
    ['fail', 'rich(); lose(46)', 90],
    ['night', 'rich(); heist.go("night")', 60],
    ['night saved', 'rich(); heist.startRun(false); heist.go("night")', 60],
    ['contracts', 'rich(); heist.startRun(false)', 60],
    ['contracts late', 'rich(); heist.startRun(false); heist.run.stage = 6; heist.openContracts()', 60],
    ['game night', `rich(); heist.startRun(false); heist.startHeist(0); ${PLAY}`, 90],
    ['result night', 'rich(); nightWin()', 150],
    ['perks', 'rich(); nightWin(); tick(5); heist.go("perks")', 60],
    ['shop', 'rich(); nightWin(); tick(5); heist.run.cash = 900; heist.go("shop")', 60],
    ['over', 'rich(); heist.startRun(false); heist.run.earned = 123456; heist.endRun(false)', 60],
    ['over won', 'rich(); heist.startRun(false); heist.run.stage = 8; heist.run.earned = 1234567; heist.endRun(true)', 60],
    ['hideout', 'rich(); heist.go("hideout")', 60],
    ['outfits', 'rich(); heist.go("outfits")', 60],
    ['badges', 'rich(); heist.go("badges")', 60],
    ['stats', 'rich(); heist.go("stats")', 60],
    ['help', 'rich(); heist.go("help")', 60],
    ['cops', 'rich(); heist.go("cops")', 60],
    ['settings', 'rich(); heist.go("settings")', 60],
    ['settings reset', 'rich(); heist.go("settings"); heist.confirm = "reset"', 60],
    ['settings sure', 'rich(); heist.go("settings"); heist.confirm = "sure"', 60],
];
// Many texts on one screen: looked at without a picture.
const SWEEPS = [
    ['card', 'for (let i = 1; i <= 100; i++) { rich(); heist.sel = i; heist.go("card"); tick(45); look("card " + i); }'],
    ['story', 'for (const k in heist.scenes) for (let i = 0; i < heist.scenes[k].length; i++) { heist.scene.play(k, heist.scenes[k], () => {}); heist.go("story"); tick(45); heist.scene.i = i; heist.scene.lt = 99; tick(3); look("story " + k + "." + (i + 1)); }'],
    ['cops', 'rich(); scroll("cops")'], ['help', 'rich(); scroll("help")'], ['badges', 'rich(); scroll("badges")'], ['stats', 'rich(); scroll("stats")'], ['outfits', 'rich(); scroll("outfits")'],
    ['map', 'rich(); for (let i = 5; i <= 100; i += 10) { heist.toMap(); heist.map.focus(heist.ui, i); heist.map.pick = i; tick(45); look("map at " + i); }'],
];
/** Screens whose content slides under the edge on purpose. */
const SLIDES = ['map', 'badges', 'stats', 'help', 'cops', 'outfits', 'hideout'];

// ---------------------------------------------------------------- runs in the page
function install(opt) {
    const m = heist, rec = { texts: [], shapes: [] }, found = [], world = new Set();
    let order = 0;
    const pens = [m.hud, m.pop, m.top], pen = Object.getPrototypeOf(m.hud), base = Object.getPrototypeOf(pen);
    if (typeof pen.put !== 'function' || typeof base.round !== 'function') throw new Error('ui/pen.ts or draw.ts changed: put() or round() is gone');
    const put = pen.put;
    pen.put = function (s, x, y, size, hex, align, a, bold, mode) {
        put.apply(this, arguments);
        if (!s || a <= 0.01) return;
        const L = (this.byText.get(s) || []).filter((q) => q.stamp === this.stamp && q.size === size)[0];
        rec.texts.push({ pen: this, s, x: this.mirror ? -x : x, y, size, align: this.mirror ? 2 - align : align, a, bold, top: mode === 1, zoom: this.zoom, face: L ? L.label.fontFamily : 'sans-serif', n: order++ });
    };
    const text = base.text;
    base.text = function (s) { if (!(this instanceof pen.constructor)) world.add(s); return text.apply(this, arguments); };
    const shape = (name, box) => { const f = base[name]; base[name] = function (...q) { if (pens.indexOf(this) >= 0 && this.sn === 0) { const b = box(q), w = b[2] * this.sc; rec.shapes.push({ pen: this, name, x: this.X(b[0], b[1], b[2]), y: this.Y(b[0], b[1]), w, h: b[3] * this.sc, hex: b[4], a: b[5] === undefined ? 1 : b[5], n: order++ }); } return f.apply(this, q); }; };
    shape('round', (q) => [q[0], q[1], q[2], q[3], q[5], q[6]]);
    shape('rect', (q) => [q[0], q[1], q[2], q[3], q[4], q[5]]);
    shape('circle', (q) => [q[0] - q[2], q[1] - q[2], q[2] * 2, q[2] * 2, q[3], q[4]]);
    const ruler = document.createElement('canvas').getContext('2d'), known = new Map();
    const width = (s, t) => { const k = t.face + t.bold + s; let w = known.get(k); if (w === undefined) { ruler.font = `${t.bold ? 'bold ' : ''}100px ${t.face}`; w = ruler.measureText(s).width; known.set(k, w); } return (w * t.size) / 100; };
    const plain = (s) => s.replace(/[\u202A-\u202E]/g, '');
    const LATIN = /^(EMP|FBI|VIP|WASD|Shift|Space|Esc|English|F|Q|P|DJ|K|O|x|s)$/i;

    window.look = (where) => {
        // The last frame that drew anything: menus skip every other one.
        for (let i = 0; i < 4; i++) { rec.texts.length = rec.shapes.length = order = 0; tick(1); if (rec.texts.length) break; }
        const ui = m.ui, he = m.save.lang === 'he', slides = opt.slides.indexOf(m.scr) >= 0, css = Math.min(innerWidth, innerHeight) / 720;
        const L = ui.mir ? -ui.R : ui.L, R = ui.mir ? -ui.L : ui.R, layer = (p) => pens.indexOf(p), add = (kind, t, why) => found.push({ kind, where, s: t ? plain(t.s).replace(/\n/g, ' / ') : '', why });
        const boxes = rec.texts.filter((t) => t.a > 0.3).map((t) => {
            const lines = plain(t.s).split('\n'), w = Math.max(...lines.map((l) => width(l, t))) * t.zoom, size = t.size * t.zoom, h = ((lines.length - 1) * 1.25 + 0.72) * size, off = t.pen.node.position;
            const x = t.x + off.x - (w * t.align) / 2, top = t.y + off.y + (t.top ? -size * 0.26 : h / 2);
            return { ...t, x, y: top - h, w, h, lines, px: size * css, cx: x + w / 2, cy: top - h / 2 };
        });
        const over = (a, b) => [Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)];
        for (const t of boxes) {
            const s = plain(t.s);
            if (!(m.scr === 'map' && !ui.portrait) && (t.x < L - 1 || t.x + t.w > R + 1)) add('off screen', t, `${Math.round(Math.max(L - t.x, t.x + t.w - R) * css)}px past the side`);
            if (!slides && (t.y < ui.B - 1 || t.y + t.h > ui.T + 1)) add('off screen', t, `${Math.round(Math.max(ui.B - t.y, t.y + t.h - ui.T) * css)}px past the ${t.y < ui.B ? 'bottom' : 'top'}`);
            if (t.px < opt.font - 0.1 && t.zoom >= 1) add('small', t, `${t.px.toFixed(1)}px`);
            if (/[\u0590-\u05FF]/.test(s) && t.s.split('\n').some((l) => l && l[0] !== '\u202B')) add('direction', t, 'Hebrew without direction marks');
            if (he) { const left = (s.match(/[A-Za-z]+/g) || []).filter((w) => !LATIN.test(w)); if (left.length) add('english', t, left.slice(0, 4).join(' ')); }
            // The last panel drawn below the middle of the text, unless it is only an ornament. Counters like ×2 sit on a corner on purpose.
            const under = rec.shapes.filter((q) => (layer(q.pen) < layer(t.pen) || (q.pen === t.pen && q.n < t.n)) && q.a > 0.25 && !(q.hex === '#ffffff' && q.a < 0.35)).map((q) => ({ ...q, x: q.x + q.pen.node.position.x, y: q.y + q.pen.node.position.y })).filter((q) => q.w > 36 && q.h > t.size * 0.9 && t.cx > q.x && t.cx < q.x + q.w && t.cy > q.y && t.cy < q.y + q.h && !(q.name === 'circle' && Math.hypot(t.cx - q.x - q.w / 2, t.cy - q.y - q.h / 2) > q.w * 0.18)).sort((a, b) => layer(b.pen) - layer(a.pen) || b.n - a.n)[0];
            if (under && s.length > 3) { const dx = Math.max(under.x - t.x, t.x + t.w - under.x - under.w), dy = Math.max(under.y - t.y, t.y + t.h - under.y - under.h); if (dx > 2 || dy > 3) add('overflow', t, `${Math.round(Math.max(dx, dy) * css)}px out of its ${under.name} (${Math.round(under.w * css)}x${Math.round(under.h * css)}px)`); }
        }
        // Half hidden by a message or a card on a higher layer. Behind a dimmed screen that is fine.
        const dim = (t) => rec.shapes.some((q) => layer(q.pen) >= layer(t.pen) && q.n > t.n && q.name === 'rect' && q.a > 0.4 && q.w >= ui.W - 2 && q.h >= ui.H - 2);
        for (const t of slides ? [] : boxes.filter((b) => !dim(b))) for (const q of rec.shapes) if (layer(q.pen) > layer(t.pen) && q.name === 'round' && q.a > 0.85) {
            const c = { x: q.x + q.pen.node.position.x, y: q.y + q.pen.node.position.y, w: q.w, h: q.h }, [w, h] = over(t, c);
            if (w > 6 && h > 6 && (w < t.w * 0.95 || h < t.h * 0.9)) { add('covered', t, `${Math.round((100 * w * h) / t.w / t.h)}% behind a ${Math.round(c.w * css)}x${Math.round(c.h * css)}px panel`); break; }
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i], b = boxes[j], [w, h] = over(a, b), lo = layer(a.pen) < layer(b.pen) ? a : b, hi = lo === a ? b : a;
            if (w < 5 || h < Math.min(a.size, b.size) * 0.16 || (a.s === b.s && Math.abs(a.x - b.x) < 8 && Math.abs(a.y - b.y) < 8)) continue;
            // Covered by a panel of a higher layer: not visible together.
            if (lo.pen !== hi.pen && rec.shapes.some((q) => layer(q.pen) > layer(lo.pen) && q.a > 0.75 && q.w > 60 && q.x < lo.x + 4 && q.x + q.w > lo.x + lo.w - 4 && q.y < lo.y + 4 && q.y + q.h > lo.y + lo.h - 4)) continue;
            add('overlap', a, `with "${plain(b.s).replace(/\n/g, ' / ')}", ${Math.round(w * css)}x${Math.round(h * css)}px`);
        }
        return boxes.length;
    };
    window.report = () => { const r = found.splice(0); if (m.save.lang === 'he') for (const s of world) { const p = plain(s); if (/[A-Za-z]{2}/.test(p) && !/^(\+?\$?\d+|EMP|K\.O\.!?)$/.test(p)) r.push({ kind: 'world', where: 'floating text', s: p, why: '' }); } world.clear(); return r; };
    window.fresh = () => { const lang = m.save.lang; m.paused = false; m.closeWorld(); m.world = null; m.run = null; m.toasts = []; m.wipe(); m.toasts = []; m.save.lang = lang; m.save.sound = m.save.music = false; for (const k in m.scenes) m.save.story[k] = true; };
    window.rich = () => { fresh(); const s = m.save; for (let i = 1; i <= 45; i++) { s.stars[i] = [7, 3, 5, 1][i % 4]; s.times[i] = 31 + i; } for (let i = 46; i < 100; i++) s.skipped[i] = true; s.rep = 1234; s.best = 123456; s.wins = 12; s.runs = 40; s.fails[46] = 6; s.load = { perks: ['cloak', 'soles', 'heart'], gadgets: ['smoke', 'emp', 'coin'] }; for (const k in s.stats) s.stats[k] = 98765; for (const id of ['guard', 'cop', 'dog', 'detective', 'swat', 'sarge', 'handler']) s.met[id] = true; };
    const ended = (id, how) => { m.startLevel(id); tick(3); const w = m.world; w.loot = 4321; w.time = 63; w.style = 850; if (how === 'lost') w.p.hp = 0; w.outcome = how; };
    window.win = (id) => ended(id, 'won');
    window.lose = (id) => ended(id, 'busted');
    window.nightWin = () => { m.startRun(false); m.startHeist(0); tick(3); m.world.loot = 1200; m.world.outcome = 'won'; tick(90); };
    // A finger that drags the whole list past the screen, one page at a time.
    window.scroll = (s) => { m.go(s); tick(45); for (let i = 0; i < 14; i++) { look(`${s} page ${i + 1}`); const ui = m.ui, step = (ui.portrait ? ui.H : ui.H) * 0.5; ui.start(1, 0, -step / 2, 'ui'); for (let k = 1; k <= 10; k++) { ui.move(1, 0, -step / 2 + (step * k) / 10); tick(1); } tick(12); ui.fingers.clear(); tick(40); } };
    window.lang = (l) => { m.setLanguage(l); tick(2); };
}

// ---------------------------------------------------------------- runs here
const main = fs.readFileSync(new URL('../assets/scripts/Main.ts', import.meta.url), 'utf8'), names = ((main.match(/type Screen = ([^;]+);/) || [])[1] || '').match(/'(\w+)'/g)?.map((s) => s.slice(1, -1)) || [];
for (const n of names) if (!SCREENS.some((s) => s[0].split(' ')[0] === n)) { console.log(`note: screen "${n}" has no entry in tools/uicheck.mjs, opened with go()`); SCREENS.push([n, `rich(); heist.go("${n}")`, 60]); }
const pick = (n) => !only || only.split(',').includes(n.split(' ')[0]);
fs.mkdirSync(out, { recursive: true });
const b = await open({ limit: Number(process.env.LIMIT || 420) });
let problems = [], code = 0;
try {
    for (const [W, H] of sizes) {
        const tiles = [], t0 = Date.now();
        await b.size(W, H);
        await b.load(dist);
        await b.ev(`(${install})(${JSON.stringify({ font: MIN_FONT, slides: SLIDES })})`);
        for (const l of langs) {
            const take = async () => { problems.push(...(await b.ev('report()')).map((p) => ({ ...p, size: `${W}x${H}`, lang: l }))); };
            const guard = async (name, js) => { const n = b.errors.length; try { await b.ev(js); } catch (e) { problems.push({ kind: 'error', where: name, s: '', why: String(e.message).split('\n').slice(0, 2).join(' '), size: `${W}x${H}`, lang: l }); return false; } for (const e of b.errors.slice(n)) problems.push({ kind: 'error', where: name, s: '', why: e.split('\n')[0], size: `${W}x${H}`, lang: l }); return true; };
            await b.ev(`lang(${JSON.stringify(l)})`);
            for (const [name, js, frames] of SCREENS.filter((s) => pick(s[0]))) {
                if (!(await guard(name, `(() => { ${js}; tick(${frames}); const n = look(${JSON.stringify(name)}); if (heist.scr !== ${JSON.stringify(name.split(' ')[0] === 'paused' ? 'game' : name.split(' ')[0])}) throw new Error('ended on screen ' + heist.scr); if (!n) throw new Error('nothing was written on the screen'); })()`))) { await take(); continue; }
                await b.sleep(40);
                const file = `${W}x${H}-${l}-${name.replace(/ /g, '-')}.png`;
                await b.shot(path.join(out, file));
                tiles.push([`${l} ${name}`, file]);
                await take();
            }
            for (const [name, js] of SWEEPS.filter((s) => pick(s[0]))) { await guard(name + ' sweep', `(() => { ${js} })()`); await take(); }
        }
        // Contact sheet
        const tw = W > H ? 420 : 210, th = Math.round((tw * H) / W), cols = W > H ? 5 : 10, rows = Math.ceil(tiles.length / cols), sheet = path.join(out, `sheet-${W}x${H}`);
        fs.writeFileSync(sheet + '.html', `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#222;color:#fff;font:13px sans-serif;width:${cols * (tw + 10)}px}div{float:left;width:${tw}px;margin:5px;height:${th + 18}px}img{width:${tw}px;display:block}</style>${tiles.map(([n, f]) => `<div>${n}<img src="${f}"></div>`).join('')}`);
        await b.send('Emulation.setDeviceMetricsOverride', { width: cols * (tw + 10), height: rows * (th + 28), deviceScaleFactor: 1, mobile: false });
        await b.send('Page.navigate', { url: 'file://' + sheet + '.html' });
        await b.sleep(900);
        await b.shot(sheet + '.png');
        fs.rmSync(sheet + '.html');
        console.log(`${W}x${H}: ${tiles.length} pictures in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${sheet}.png`);
    }
} catch (e) { console.log(String(e.stack || e)); code = 1; }
await b.close();

// The same trouble at several sizes is one line.
const group = new Map();
for (const p of problems) { const k = [p.kind, p.lang, p.where.replace(/(card|map at|page|story) ?[\w.]*\d+$/, '$1 *'), p.s].join('|'), g = group.get(k); if (g) { if (!g.sizes.includes(p.size)) g.sizes.push(p.size); g.n++; } else group.set(k, { ...p, sizes: [p.size], n: 1 }); }
const TITLE = { error: 'errors', 'off screen': 'text outside the screen', overflow: 'text wider or taller than its panel', overlap: 'texts on top of each other', covered: 'text half hidden by a message or card', small: `text smaller than ${MIN_FONT}px`, english: 'English in the Hebrew version', direction: 'Hebrew without direction marks', world: 'English floating text in the Hebrew version' };
for (const kind of Object.keys(TITLE)) {
    const list = [...group.values()].filter((p) => p.kind === kind);
    if (!list.length) continue;
    console.log(`\n${TITLE[kind]}: ${list.length}`);
    for (const p of list.slice(0, all ? 9999 : 25)) console.log(` - ${p.lang} ${p.where}${p.s ? `: "${p.s.slice(0, 70)}"` : ''} ${p.why} [${p.sizes.join(' ')}]`);
    if (!all && list.length > 25) console.log(`   and ${list.length - 25} more, see them with --all`);
}
console.log(group.size ? `\n${group.size} problems` : '\nno problems');
process.exit(code || (group.size ? 1 : 0));
