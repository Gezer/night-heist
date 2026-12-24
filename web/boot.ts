// Browser entry point used by `npm run build`. Cocos Creator does not use this file.
import { builtinResMgr, deserialize, director, EffectAsset, game, Game, js, macro, Material, SceneAsset, screen, view } from 'cc';
import { Main } from '../assets/scripts/Main';
import scene from '../assets/scenes/Main.scene';
import shaders from '../tools/shaders.json';

declare const MAIN_CLASS_ID: string;
const boot = document.getElementById('boot')!;
const fail = (e: unknown) => { console.error(e); boot.style.display = 'flex'; boot.textContent = 'המשחק לא הצליח לעלות. נסו לעדכן את הדפדפן.'; };

// The editor normally supplies the engine's built-in 2D materials.
function materials() {
    const S = 'for2d/builtin-sprite', G = 'internal/builtin-graphics', C = 'internal/builtin-clear-stencil';
    for (const name of [S, G, C]) {
        const fx = new EffectAsset();
        Object.assign(fx, (shaders as any)[name]);
        fx.name = name;
        (fx as any)._uuid = name;
        fx.combinations = [];
        fx.onLoaded();
    }
    const add = (name: string, effectName: string, defines: object) => { const m = new Material(); m.initialize({ effectName, defines }); (m as any)._uuid = name; m.name = name; builtinResMgr.addAsset(name, m); };
    add('ui-base-material', S, { USE_TEXTURE: false });
    add('ui-sprite-material', S, { USE_TEXTURE: true });
    add('ui-sprite-gray-material', S, { USE_TEXTURE: true, IS_GRAY: true });
    add('ui-sprite-alpha-sep-material', S, { USE_TEXTURE: true, CC_USE_EMBEDDED_ALPHA: true });
    add('ui-sprite-gray-alpha-sep-material', S, { USE_TEXTURE: true, IS_GRAY: true, CC_USE_EMBEDDED_ALPHA: true });
    add('ui-graphics-material', G, {});
    add('default-clear-stencil', C, {});
}

// Phones may take the graphics away from a page in the background and the engine cannot rebuild them: start again from the saved game.
// Never within the first seconds, so a broken driver cannot make the page flicker.
document.getElementById('GameCanvas')!.addEventListener('webglcontextlost', () => {
    boot.style.display = 'flex';
    const again = () => { if (!document.hidden) location.reload(); };
    document.addEventListener('visibilitychange', again);
    setTimeout(again, Math.max(0, 8000 - performance.now()));
});

// The engine draws at the screen's pixel density, at most 2. Slow phones may ask for less while playing.
let sharp = 2;
const density = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio') || Object.getOwnPropertyDescriptor(Window.prototype, 'devicePixelRatio');
if (density && density.get && density.configurable) {
    const real = density.get;
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => Math.min(sharp, real.call(window)) });
    (window as any).heistSharpness = (v: number) => { 
        if (v === sharp) return;
        sharp = v;
        // The engine only notices when the page changes its size, so it is told directly.
        if (director.root) (view as any)._updateAdaptResult(screen.windowSize.width, screen.windowSize.height);
    };
}

// Every shape already smooths its own edges. Doing it again for the whole screen looks the same and costs slow phones most of their time.
macro.ENABLE_WEBGL_ANTIALIAS = false;
game.once(Game.EVENT_POST_PROJECT_INIT, materials);
game.init({
    debugMode: 0,
    overrideSettings: {
        rendering: { renderMode: 0, customPipeline: false },
        screen: { frameRate: 60, exactFitScreen: true, designResolution: { width: 1280, height: 720, policy: 4 } },
        splashScreen: { totalTime: 0 },
    } as any,
}).then(() => game.run(() => {
    try {
        const asset = deserialize(scene as any, undefined, { classFinder: (id: string) => (id === MAIN_CLASS_ID ? Main : js.getClassById(id) || js.getClassByName(id)) }) as SceneAsset;
        director.runSceneImmediate(asset.scene!, undefined, () => { boot.style.display = 'none'; if (location.hash === '#debug') Object.assign(window, { heist: director.getScene()!.getComponentInChildren(Main), tick: (n: number) => { for (let i = 0; i < n; i++) director.tick(1 / 60); } }); });
    } catch (e) { fail(e); }
})).catch(fail);

// The installed game asks the browser to keep its saves even when space runs out. Browsers decide this without asking the player.
if (matchMedia('(display-mode: standalone)').matches && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => undefined);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => undefined);
