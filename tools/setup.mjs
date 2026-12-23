// One-time setup: downloads the official Cocos engine source and compiles the parts the game uses.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
const root = path.resolve(import.meta.dirname, '..'), engine = path.join(root, '.cache/engine');
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
if (!fs.existsSync(path.join(engine, 'package.json'))) {
  fs.mkdirSync(path.dirname(engine), { recursive: true });
  console.log('Downloading Cocos engine 3.8.8 (about 350 MB)...');
  run('git', ['clone', '--quiet', '--depth', '1', '--branch', '3.8.8', 'https://github.com/cocos/cocos-engine.git', engine]);
}
if (!fs.existsSync(path.join(engine, 'node_modules'))) run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--omit=dev'], engine);
// The engine expects its error table as JSON; upstream generates it in a postinstall step.
const infos = {};
const md = fs.readFileSync(path.join(engine, 'EngineErrorMap.md'), 'utf8').replace(/\r/g, '');
for (const part of md.split(/^### (?=\d+)/m).slice(1)) infos[parseInt(part, 10)] = part.replace(/^\d+/, '').trim().split('\n')[0];
fs.writeFileSync(path.join(engine, 'DebugInfos.json'), JSON.stringify(infos));
run('node', ['tools/build-engine.mjs']);
run('node', ['tools/build-web.mjs']);
