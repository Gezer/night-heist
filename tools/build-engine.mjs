// Compiles the parts of Cocos engine 3.8.8 this game uses into .cache/cc/cc.js
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { buildEngine } = require('@cocos/ccbuild');
const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, '.cache/cc');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const res = await buildEngine({
  engine: path.join(root, '.cache/engine'),
  out,
  mode: 'BUILD',
  platform: 'HTML5',
  moduleFormat: 'esm',
  features: ['base', 'gfx-webgl', 'gfx-webgl2', '2d', 'ui', 'graphics', 'affine-transform', 'legacy-pipeline'],
  flags: { DEBUG: false, WEBGPU: false },
  compress: true,
  nativeCodeBundleMode: 'asmjs',
  targets: 'iOS >= 13, Chrome >= 80, Safari >= 13, Firefox >= 78',
});
console.log(JSON.stringify(res.exports), fs.readdirSync(out));
