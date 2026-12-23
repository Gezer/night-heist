// Drives a build in a private headless Chrome: node tools/shot.mjs <distDir> <port> <WxH> <outDir> <steps.json>
// steps: [["eval","js"],["tick",frames],["wait",ms],["tap",x,y],["down",id,x,y],["up",id],["shot","name"]]; coordinates are CSS pixels.
// The page exposes `heist` (the Main component) and `tick(frames)`. Eval results and page errors are printed.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [,, dist, port, size, out, stepsFile] = process.argv, [W, H] = size.split('x').map(Number);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'heist-')), sleep = (m) => new Promise((r) => setTimeout(r, m));
fs.mkdirSync(out, { recursive: true });
const c = spawn(CHROME, ['--headless=new', '--mute-audio', '--allow-file-access-from-files', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const quit = async (code) => { c.kill(); await sleep(300); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); };
setTimeout(() => { console.log('TIMEOUT'); quit(1); }, Number(process.env.LIMIT || 90) * 1000).unref();
let t; for (let i = 0; i < 60 && !t; i++) { await sleep(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = {}, fingers = {}; let errors = 0;
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) wait[d.id]?.(d.result); if (d.method === 'Runtime.exceptionThrown') { errors++; console.log('PAGE ERROR', d.params.exceptionDetails.exception?.description); } if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') { errors++; console.log('CONSOLE ERROR', d.params.args.map((a) => a.description || a.value).join(' ')); } };
const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.exceptionDetails ? 'EVAL ERROR ' + r.exceptionDetails.exception?.description : r.result?.value; };
const touch = (type) => send('Input.dispatchTouchEvent', { type, touchPoints: Object.entries(fingers).map(([k, p]) => ({ id: Number(k), x: p[0], y: p[1] })) });
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: Number(process.env.DPR || 1), mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Page.navigate', { url: (/^https?:/.test(dist) ? dist : 'file://' + path.resolve(dist, 'index.html')) + '#debug' });
for (let i = 0; i < 60; i++) { await sleep(150); if ((await ev('typeof heist')) === 'object') break; }
for (const s of JSON.parse(fs.readFileSync(stepsFile, 'utf8'))) {
    if (s[0] === 'eval') { const r = await ev(s[1]); if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r)); }
    else if (s[0] === 'tick') await ev(`tick(${s[1]})`);
    else if (s[0] === 'wait') await sleep(s[1]);
    else if (s[0] === 'tap') { fingers[0] = [s[1], s[2]]; await touch('touchStart'); await sleep(80); delete fingers[0]; await touch('touchEnd'); await sleep(120); }
    else if (s[0] === 'down') { const had = fingers[s[1]]; fingers[s[1]] = [s[2], s[3]]; await touch(had ? 'touchMove' : 'touchStart'); }
    else if (s[0] === 'up') { delete fingers[s[1]]; await touch('touchEnd'); }
    else if (s[0] === 'shot') fs.writeFileSync(path.join(out, s[1] + '.png'), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
}
console.log('page errors:', errors);
await quit(errors ? 1 : 0);
