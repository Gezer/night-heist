// Bundles the game and the compiled Cocos engine into dist/, a plain static website.
import path from 'node:path';
import fs from 'node:fs';
import esbuild from 'esbuild';
const root = path.resolve(import.meta.dirname, '..'), dist = path.resolve(root, process.env.OUT || 'dist'), cc = path.join(root, '.cache/cc/cc.js');
if (!fs.existsSync(cc)) { console.error('Engine not built yet. Run: npm run setup'); process.exit(1); }
const scene = JSON.parse(fs.readFileSync(path.join(root, 'assets/scenes/Main.scene'), 'utf8'));
const classId = scene.map((o) => o.__type__).find((t) => t && !t.startsWith('cc.'));
fs.mkdirSync(dist, { recursive: true });
await esbuild.build({
  entryPoints: [path.join(root, 'web/boot.ts')], outfile: path.join(dist, 'game.js'), bundle: true, minify: true, format: 'iife', target: ['es2018'],
  alias: { cc }, loader: { '.scene': 'json' }, define: { MAIN_CLASS_ID: JSON.stringify(classId), 'import.meta.url': 'location.href' }, logLevel: 'warning', legalComments: 'none',
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
});
// The page names the exact script it belongs to, so a cached copy of one version never meets the page of another.
const version = String(Date.now()), fill = (f, a, b) => fs.writeFileSync(path.join(dist, f), fs.readFileSync(path.join(root, 'web', f), 'utf8').replace(a, b));
fill('index.html', 'src="game.js"', `src="game.js?v=${version}"`);
fill('sw.js', '__VERSION__', version);
for (const f of ['manifest.webmanifest', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(root, 'web', f), path.join(dist, f));
console.log('dist/ ready:', (fs.statSync(path.join(dist, 'game.js')).size / 1e6).toFixed(2), 'MB game.js');
