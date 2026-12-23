// Compiles the three built-in 2D effects the engine needs into tools/shaders.json.
// Output is committed, so this only needs running when the engine version changes.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import esbuild from 'esbuild';
const require = createRequire(import.meta.url);
const Module = require('node:module');
const root = path.resolve(import.meta.dirname, '..');
const engine = path.join(root, '.cache/engine');
const compilerDir = path.join(root, '.cache/cli/src/core/assets/effect-compiler');

const constants = {
  name: 'internal-constants',
  setup(b) {
    // Only enums and a hash are needed; skip the rest of engine core.
    b.onResolve({ filter: /\/core$/ }, () => ({ path: 'core-lite', namespace: 'lite' }));
    b.onResolve({ filter: /scene-graph\/layers$/ }, () => ({ path: 'layers-lite', namespace: 'lite' }));
    b.onResolve({ filter: /cocos\/gfx$|\.\/gfx$/ }, () => ({ path: 'gfx-lite', namespace: 'lite' }));
    const lite = {
      'core-lite': `export { murmurhash2_32_gc } from './cocos/core/algorithm/murmurhash2_gc'; export const cclegacy: any = {}; export class RecyclePool {}`,
      'layers-lite': `export const Layers: any = { makeMaskExclude: () => 0, BitMask: {}, Enum: {} };`,
      'gfx-lite': `export * from './cocos/gfx/base/define'; export { Sampler } from './cocos/gfx/base/states/sampler';`,
    };
    b.onLoad({ filter: /.*/, namespace: 'lite' }, (a) => ({
      contents: lite[a.path],
      resolveDir: engine, loader: 'ts',
    }));
    b.onResolve({ filter: /^internal:|^pal\// }, (a) => ({ path: a.path, namespace: 'virt' }));
    b.onLoad({ filter: /.*/, namespace: 'virt' }, () => ({
      contents: 'module.exports = new Proxy({}, { get: (t, k) => k === "__esModule" ? false : k === "EDITOR" || k === "HTML5" })', loader: 'js',
    }));
  },
};
const mapFile = path.join(root, '.cache/offline-mappings.cjs');
await esbuild.build({
  entryPoints: [path.join(engine, 'editor/exports/offline-mappings.ts')],
  bundle: true, platform: 'node', format: 'cjs', outfile: mapFile, plugins: [constants], logLevel: 'error',
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  banner: { js: 'globalThis.window ??= globalThis;' },
});
// headless-gl is only used for driver validation, which skipParserTest turns off.
const glStub = path.join(root, '.cache/gl-stub.cjs');
fs.writeFileSync(glStub, 'module.exports = () => new Proxy({}, { get: (t, k) => () => (k === "getSupportedExtensions" ? [] : {}) });');
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, parent, ...rest) {
  if (req === 'cc/editor/offline-mappings') return mapFile;
  if (req === 'gl') return glStub;
  // compiler lives in .cache/cli without its own node_modules
  if (parent?.filename?.startsWith(compilerDir) && !req.startsWith('.')) return require.resolve(req);
  return orig.call(this, req, parent, ...rest);
};
const shdc = require(path.join(compilerDir, 'index.js'));
Object.assign(shdc.options, { throwOnWarning: true, skipParserTest: true });
const chunks = path.join(engine, 'editor/assets/chunks');
shdc.options.getAlternativeChunkPaths = () => [];
shdc.options.chunkSearchFn = (names) => {
  for (const name of names) {
    const f = path.join(chunks, name + '.chunk');
    if (fs.existsSync(f)) return { name, content: fs.readFileSync(f, 'utf8') };
  }
  return { name: undefined, content: undefined };
};
for (const f of fs.readdirSync(chunks)) if (f.endsWith('.chunk')) shdc.addChunk(f.slice(0, -6), fs.readFileSync(path.join(chunks, f), 'utf8'));
const out = {};
for (const e of ['for2d/builtin-sprite', 'internal/builtin-graphics', 'internal/builtin-clear-stencil']) {
  const fx = shdc.buildEffect(e, fs.readFileSync(path.join(engine, 'editor/assets/effects', e + '.effect'), 'utf8'));
  out[e] = shdc.stripEditorSupport(fx, { glsl1: true, glsl3: true, glsl4: false });
}
fs.writeFileSync(path.join(root, 'tools/shaders.json'), JSON.stringify(out));
console.log('shaders:', Object.keys(out).join(', '), fs.statSync(path.join(root, 'tools/shaders.json')).size, 'bytes');
