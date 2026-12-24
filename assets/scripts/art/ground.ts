// The unmoving part of a heist: ground, walls, furniture and the light on them.
// Painting it takes tens of thousands of shapes, several on top of each other. So it is painted into a picture a little larger than the
// screen, and only that picture is shown until the view leaves it or the light changes.
import { Camera, Color, Director, Node, RenderTexture, Sprite, SpriteFrame, UITransform, director, gfx, screen } from 'cc';
import { Painter, blend, child } from '../draw';
import { Level } from '../level';
import { LightMap } from './light';
import { Scenery, drawScenery } from './scenery';

const LAYER = 1 << 17; // seen only by the camera that paints the picture
const MARGIN = 190; // how much is painted beyond each edge of the screen
const FINER = 1.2, MOST = 7e6; // sharper than the screen, so that camera zoom stays crisp; most pixels in the picture
const NIGHT = new Color(7, 8, 15, 255);

export class Ground {
    readonly light: LightMap;
    readonly scene: Scenery;
    private group: Node;
    private eye: Node;
    private camera: Camera;
    private view: Node;
    private size: UITransform;
    private tex: RenderTexture | null = null;
    private frame = new SpriteFrame();
    private x = NaN; private y = 0; private w = 0; private h = 0; // painted part in map units, from its lower-left corner
    private key = '';
    private off = () => { if (this.group.isValid) this.group.active = this.eye.active = false; };

    /** parent holds the world, cam is the node the picture is shown in. */
    constructor(parent: Node, cam: Node, lv: Level) {
        this.view = child(cam, 'ground');
        this.size = this.view.getComponent(UITransform)!;
        this.size.setAnchorPoint(0, 0);
        this.group = child(parent, 'scenery');
        this.group.layer = LAYER;
        const back = new Painter(this.group, 'back');
        back.begin();
        this.scene = drawScenery(back, lv);
        back.end();
        this.light = new LightMap(this.group, lv);
        this.eye = child(parent, 'eye');
        const c = (this.camera = this.eye.addComponent(Camera));
        c.projection = Camera.ProjectionType.ORTHO;
        c.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        c.clearColor = NIGHT;
        c.visibility = LAYER;
        c.priority = -10; // before the screen itself
        c.near = 1; c.far = 2000;
        this.frame.packable = false;
    }

    private fit(vw: number, vh: number) {
        const s = screen.windowSize, key = `${Math.round(vw)}x${Math.round(vh)}x${Math.round(s.width)}`;
        if (key === this.key) return;
        this.key = key;
        this.w = vw + MARGIN * 2; this.h = vh + MARGIN * 2;
        const k = Math.min((s.width / vw) * FINER, Math.sqrt(MOST / (this.w * this.h)), 4096 / Math.max(this.w, this.h)), old = this.tex;
        const tex = (this.tex = new RenderTexture());
        tex.reset({ width: Math.round(this.w * k), height: Math.round(this.h * k) });
        this.frame.texture = tex as any;
        let sp = this.view.getComponent(Sprite);
        if (!sp) { sp = this.view.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM; blend(sp, gfx.BlendFactor.ONE, gfx.BlendFactor.ZERO); }
        sp.spriteFrame = null; sp.spriteFrame = this.frame;
        this.size.setContentSize(this.w, this.h);
        this.camera.targetTexture = tex;
        this.camera.orthoHeight = this.h / 2;
        if (old) old.destroy();
        this.x = NaN;
    }

    /** Shows the part from (x0, y0) to (x1, y1) in map units; dx, dy tell where the view is heading. */
    draw(dt: number, calm: boolean, vw: number, vh: number, x0: number, y0: number, x1: number, y1: number, dx: number, dy: number) {
        const lit = this.light.update(dt, calm);
        this.fit(vw, vh);
        const near = 20; // room for a shaking camera
        if (!lit && x0 > this.x + near && y0 > this.y + near && x1 < this.x + this.w - near && y1 < this.y + this.h - near) return;
        // Leaves more room in the walking direction.
        this.x = (x0 + x1 - this.w) / 2 + dx * MARGIN * 0.6;
        this.y = (y0 + y1 - this.h) / 2 + dy * MARGIN * 0.6;
        this.view.setPosition(this.x, this.y, 0);
        this.eye.setPosition(this.x + this.w / 2, this.y + this.h / 2, 1000);
        this.group.active = this.eye.active = true;
        director.once(Director.EVENT_AFTER_DRAW, this.off);
    }

    destroy() {
        director.off(Director.EVENT_AFTER_DRAW, this.off);
        this.camera.targetTexture = null;
        this.light.destroy();
        this.view.destroy(); this.eye.destroy(); this.group.destroy();
        this.frame.destroy();
        if (this.tex) this.tex.destroy();
    }
}
