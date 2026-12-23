// Audio checks: node tests/audio/run.mjs [score] [clips] [menu] [chapters] [hot] [boss] [effects] [stress] [live] [session]   (all when left out; [stems] on request)
// Renders in headless Chrome through tools/shot.mjs, writes WAV files and spectrograms to .cache/wav and prints measurements.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import zlib from 'node:zlib';
import { createRequire } from 'node:module'; import esbuild from 'esbuild';
const root = path.resolve(import.meta.dirname, '../..'), tmp = path.join(root, '.cache/audio'), wav = path.join(root, '.cache/wav'), want = process.argv.slice(2), on = (n) => !want.length || want.includes(n);
fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(wav, { recursive: true });
const build = (f, platform) => esbuild.buildSync({ entryPoints: [path.join(root, 'tests/audio', f + '.ts')], bundle: true, platform, format: platform === 'node' ? 'cjs' : 'iife', outfile: path.join(tmp, f + (platform === 'node' ? '.cjs' : '.js')), logLevel: 'warning' });
let failed = 0;
for (const f of ['score', 'clips']) if (on(f)) { build(f, 'node'); if (spawnSync('node', [path.join(tmp, f + '.cjs')], { stdio: 'inherit' }).status) failed++; }
build('measure', 'node'); const { lufs, centroid, band, fft } = createRequire(import.meta.url)(path.join(tmp, 'measure.cjs'));
const steps = [], job = (s) => steps.push(['eval', `job.${s}`]);
if (on('menu')) job('menu(75)');
if (on('chapters')) for (let n = 0; n <= 10; n++) { job(`chapter(${n}, 'calm', 40)`); job(`chapter(${n}, 'chase', 40)`); }
if (want.includes('stems')) for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) for (const l of n < 11 ? [0, 2] : [0]) job(`stems(${n}, ${l})`);
if (on('hot')) for (let n = 0; n <= 10; n++) job(`chapter(${n}, 'hot', 25)`);
if (on('boss')) for (const n of [1, 2, 10]) job(`chapter(${n}, 'chase', 40, true)`);
if (on('effects')) job('effects()'); if (on('stress')) job('stress()'); if (on('live')) { steps.push(['tap', 50, 50]); job('live()'); } if (on('session')) job('session(10)');
if (!steps.length) process.exit(failed);
build('page', 'browser');
const png = (file, w, h, px) => { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); const crc = (b) => { const o = Buffer.alloc(4); o.writeUInt32BE(zlib.crc32(b)); return o; }, chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, b, crc(b)]); }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])); };
const spectrogram = (file, d, sr) => { const W = 1400, H = 400, N = 4096, px = Buffer.alloc(W * H * 3); for (let x = 0; x < W; x++) { const o = Math.floor(x / W * (d.length - N)), re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = d[o + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); for (let y = 0; y < H; y++) { const f = 40 * Math.pow(400, 1 - y / H), k = Math.max(1, Math.round(f * N / sr)), v = Math.max(0, Math.min(1, (20 * Math.log10(Math.hypot(re[k], im[k]) / N * 4 + 1e-9) + 90) / 80)), i = (y * W + x) * 3; px[i] = 255 * Math.min(1, v * 1.6); px[i + 1] = 255 * v * v; px[i + 2] = 255 * Math.max(0, 0.5 - Math.abs(v - 0.35)) * 1.4; } } png(file, W, H, px); };
const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/save') { const parts = []; q.on('data', (c) => parts.push(c)); q.on('end', () => { r.end('ok'); const b = Buffer.concat(parts); report(u.searchParams, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); }); return; }
    if (u.pathname === '/page.js') { r.end(fs.readFileSync(path.join(tmp, 'page.js'))); return; }
    r.setHeader('content-type', 'text/html'); r.end('<!doctype html><script src="/page.js"></script>');
});
const phone = (d, sr) => { let x = d; for (let k = 0; k < 2; k++) { const o = new Float32Array(x.length), a = 1 / (1 + 2 * Math.PI * 380 / sr); let y = 0, p = 0; for (let i = 0; i < x.length; i++) { y = a * (y + x[i] - p); p = x[i]; o[i] = y; } x = o; } return x; };
function report(q, d) {
    const name = q.get('name'), n = +q.get('ch'), sr = +q.get('sr'), info = JSON.parse(q.get('info')), len = d.length / n, ch = Array.from({ length: n }, (_, c) => { const x = new Float32Array(len); for (let i = 0; i < len; i++) x[i] = d[i * n + c]; return x; });
    const mono = ch[0].map((x, i) => (x + ch[n - 1][i]) / 2); let peak = 0, sat = 0; for (const x of d) { const a = Math.abs(x); if (a > peak) peak = a; if (a > 0.9) sat++; }
    const seg = (a, b) => { const s = ch.map((c) => c.subarray(Math.floor(a * sr), Math.floor(b * sr))), m = mono.subarray(Math.floor(a * sr), Math.floor(b * sr)), l = lufs(s, sr); return `${l.all.toFixed(1)} LUFS (max ${l.max.toFixed(1)}, min ${l.min.toFixed(1)}) centroid ${centroid(m, sr).toFixed(0)} Hz, <150 ${(band(m, sr, 0, 150) * 100).toFixed(0)}% 150-400 ${(band(m, sr, 150, 400) * 100).toFixed(0)}% >5k ${(band(m, sr, 5000, 24000) * 100).toFixed(1)}%`; };
    if (name.startsWith('stem')) { const l = lufs(ch.map((c) => c.subarray(sr)), sr), p = lufs(ch.map((c) => phone(c, sr).subarray(sr)), sr); console.log(`${name.padEnd(16)} ${l.all.toFixed(1)} LUFS, through a phone speaker ${p.all.toFixed(1)}`); return; }
    const sec = len / sr; console.log(`\n== ${name} ${sec.toFixed(1)}s peak ${peak.toFixed(2)} above .9: ${sat} voices ${info.voices}+${info.fx} sounding ${info.sounding} stolen ${info.stolen} tick ${info.perTick.toFixed(3)} ms (worst ${info.slow.toFixed(1)}) bank ${info.mb.toFixed(1)} MB`);
    if (name.includes('chase')) { console.log('   calm      ' + seg(1, 5)); console.log('   suspicious ' + seg(6, 11)); console.log('   chase     ' + seg(13, sec - 8)); const dip = (t) => { const s = ch.map((c) => c.subarray(Math.floor((t - 1) * sr), Math.floor((t + 1.5) * sr))), l = lufs(s, sr); return `${l.min.toFixed(1)}..${l.max.toFixed(1)}`; };
        console.log('   around changes (LUFS) ' + info.levels.slice(1).map((l) => dip(l[2])).join(', ')); console.log('   levels ' + info.levels.map((l) => `${l[1]}@${l[0]} plays ${l[2]}`).join(', ')); }
    else if (name === 'effects') info.marks.forEach(([k, t], i) => { const e = i + 1 < info.marks.length ? info.marks[i + 1][1] : sec, m = mono.subarray(Math.floor(t * sr), Math.floor(Math.min(e, t + 2.5) * sr)); let p = 0; for (const x of m) p = Math.max(p, Math.abs(x)); console.log(`   ${k.padEnd(12)} ${t}s peak ${p.toFixed(2)} momentary ${lufs([m, m], sr).max.toFixed(1)} centroid ${centroid(m, sr).toFixed(0)}`); });
    else for (let a = 0; a + 10 <= sec; a += 15) console.log(`   ${a}s ` + seg(a, Math.min(sec, a + 15)));
    const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(n, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * n * 2, 28); b.writeUInt16LE(n * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40);
    for (let i = 0; i < d.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767))), 44 + i * 2);
    fs.writeFileSync(path.join(wav, name + '.wav'), b); spectrogram(path.join(tmp, name + '.png'), mono, sr);
}
srv.listen(0, '127.0.0.1', () => {
    const f = path.join(tmp, 'steps.json'); fs.writeFileSync(f, JSON.stringify(steps));
    spawn('node', [path.join(root, 'tools/shot.mjs'), `http://127.0.0.1:${srv.address().port}/`, '9413', '400x300', tmp, f], { stdio: 'inherit', env: { LIMIT: '400', ...process.env } }).on('exit', (c) => { srv.close(); process.exit(c || failed); });
});
