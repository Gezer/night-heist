// npm test: all checks at the same time. npm test -- sim i18n runs only those.
import { spawn } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), bin = (n) => path.join(root, 'node_modules/.bin', n), only = process.argv.slice(2).filter((a) => !a.startsWith('--')), flags = process.argv.slice(2).filter((a) => a.startsWith('--')), t0 = Date.now();
const run = (cmd, args) => new Promise((done) => { let out = ''; const p = spawn(cmd, args, { cwd: root }); p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('error', (e) => done([1, String(e)])); p.on('close', (c) => done([c ?? 1, out])); });
const bundled = (name) => async () => { const file = `.cache/${name}.cjs`, b = await run(bin('esbuild'), [`tests/${name}.ts`, '--bundle', '--platform=node', '--external:typescript', '--alias:cc=./tests/cc.ts', '--outfile=' + file, '--log-level=warning']); return b[0] ? b : run(process.execPath, [file, ...flags]); };
const JOBS = { typecheck: () => run(bin('tsc'), ['-p', '.']), 'typecheck tests': () => run(bin('tsc'), ['-p', 'tests']), i18n: bundled('i18n'), levelcheck: bundled('levelcheck'), save: bundled('save'), quality: bundled('quality'), world: bundled('world'), sim: bundled('sim') };
const names = Object.keys(JOBS).filter((n) => !only.length || only.includes(n.split(' ')[0]));
const failed = [];
await Promise.all(names.map(async (n) => { const a = Date.now(), [code, out] = await JOBS[n](); console.log(`\n== ${n}: ${code ? 'FAILED' : 'ok'} in ${((Date.now() - a) / 1000).toFixed(0)}s\n${out.trim()}`); if (code) failed.push(n); }));
console.log(`\n${failed.length ? 'FAILED: ' + failed.join(', ') : 'everything passed'} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
process.exit(failed.length ? 1 : 0);
