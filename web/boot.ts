// Browser entry point used by `npm run build`. Cocos Creator does not use this file.
import { builtinResMgr, deserialize, director, EffectAsset, game, Game, js, Material, SceneAsset } from 'cc';
import { Main } from '../assets/scripts/Main';
import scene from '../assets/scenes/Main.scene';
import shaders from '../tools/shaders.json';

declare const MAIN_CLASS_ID: string;
const boot = document.getElementById('boot')!;
const fail = (e: unknown) => { console.error(e); boot.style.display = 'flex'; boot.textContent = 'This device could not start the game. Try updating your browser.'; };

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

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => undefined);
