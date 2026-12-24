// Watches the real frame rate during heists and trades sharpness for speed on phones that cannot keep up.
/** Upper limit for pixels per point at each level. The last level also calms the scenery. */
export const SHARP = [2, 1.5, 1.15];
const WINDOW = 90, SLOW = 1 / 47, GAIN = 0.88;

export class Quality {
    level = 0;
    private t = new Float32Array(WINDOW);
    private n = -40; // the first frames of a heist are always bumpy
    private late = 0; // slow windows in a row
    private before = 0; // time per frame at full sharpness, while trying lower levels
    private done = false;

    /** Starts at the level that worked last time on this device. */
    constructor(level = 0) { if (level > 0 && level < SHARP.length) { this.level = level; this.done = level === SHARP.length - 1; } }
    /** A new heist or a pause: do not mix with older frames. */
    rest() { this.n = -40; }

    /** Call once per frame with its real length. Returns true when the level has changed. */
    frame(dt: number): boolean {
        if (this.done || !(dt > 0) || dt > 0.25) return false;
        if (this.n < 0) { this.n++; return false; }
        this.t[this.n++] = dt;
        if (this.n < WINDOW) return false;
        this.n = 0;
        const mid = this.t.slice().sort()[WINDOW >> 1];
        if (this.before) {
            // Did the last step help?
            if (mid < this.before * GAIN) { this.before = 0; this.late = 0; if (this.level === SHARP.length - 1) this.done = true; return false; }
            // Neither step helps: the frame rate is limited by something else, such as a power saving mode. Back to a sharp picture.
            if (this.level === SHARP.length - 1) { this.level = 0; this.done = true; return true; }
            return this.down();
        }
        this.late = mid > SLOW ? this.late + 1 : 0;
        if (this.late < 2) return false;
        this.before = mid;
        return this.down();
    }
    private down() { this.level++; this.late = 0; this.n = -20; return true; }
}
