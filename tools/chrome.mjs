// A private headless Chrome that runs a build: used by uicheck.mjs and perf.mjs. (shot.mjs plays a list of steps.)
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (m) => new Promise((r) => setTimeout(r, m));
export const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i < 0 ? d : process.argv[i + 1] || d; };

export async function open({ port = 9415, limit = 300 } = {}) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'heist-')), errors = [];
    const c = spawn(CHROME, ['--headless=new', '--mute-audio', '--allow-file-access-from-files', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', '--js-flags=--expose-gc', ...(process.env.FLAGS || '').split(' ').filter(Boolean), 'about:blank'], { stdio: 'ignore' });
    let gone = false;
    const close = async () => { if (gone) return; gone = true; c.kill(); await sleep(400); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); };
    setTimeout(async () => { console.log(`gave up after ${limit}s`); await close(); process.exit(2); }, limit * 1000).unref();
    for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await close(); process.exit(130); });
    let t;
    for (let i = 0; i < 80 && !t; i++) { await sleep(150); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch { /* still starting */ } }
    if (!t) { await close(); throw new Error('Chrome did not start: ' + CHROME); }
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const wait = {};
    ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.id) { wait[d.id]?.(d); delete wait[d.id]; }
        if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
        if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.description || a.value).join(' '));
    };
    const send = async (method, params = {}) => { const d = await new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }); if (d.error) throw new Error(`${method}: ${d.error.message}`); return d.result; };
    const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('in the page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result?.value; };
    const size = (w, h, scale = 1) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: true });
    await send('Runtime.enable'); await send('Page.enable');
    /** Loads the build and stops its own frame loop, so only tick() moves the game. */
    const load = async (dist) => {
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        await send('Page.navigate', { url: (/^https?:/.test(dist) ? dist : 'file://' + path.resolve(dist, 'index.html')) + '#debug' });
        for (let i = 0; ; i++) { await sleep(150); if (await ev('typeof heist === "object" && !!heist.ui').catch(() => false)) break; if (i > 100) throw new Error('the game did not start. ' + errors.join(' ')); }
        await ev('window.requestAnimationFrame = () => 0; undefined');
        await sleep(60);
    };
    const shot = async (file, clip) => fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', clip ? { clip: { x: 0, y: 0, scale: 1, ...clip }, captureBeyondViewport: true } : {})).data, 'base64'));
    return { send, ev, size, load, shot, close, sleep, errors };
}
