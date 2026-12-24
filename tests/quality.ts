// The automatic sharpness must help slow phones and leave all others alone.
import { Quality, SHARP } from '../assets/scripts/ui/quality';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const bad: string[] = [];
/** Plays seconds of frames; cost gives the frame time at a sharpness level. */
function play(name: string, want: number, cost: (level: number) => number, start = 0, seconds = 60) {
    const q = new Quality(start); let changes = 0;
    for (let t = 0; t < seconds;) { const dt = cost(q.level) * (0.95 + rnd() * 0.1) + (rnd() < 0.02 ? 0.05 : 0); t += dt; if (q.frame(dt)) changes++; }
    if (q.level !== want || changes > 3) bad.push(`${name}: ended at level ${q.level} after ${changes} changes, expected ${want}`);
}
const px = (l: number) => (SHARP[l] / 2) ** 2;
play('fast phone', 0, () => 1 / 60); play('120 Hz screen', 0, () => 1 / 120); play('occasional hiccups', 0, () => 1 / 58);
play('phone with a weak graphics chip', 1, (l) => Math.max(1 / 60, 0.03 * px(l))); play('very weak graphics chip', 2, (l) => Math.max(1 / 60, 0.055 * px(l)));
play('power saving at 30 frames', 0, () => 1 / 30); play('slow processor', 0, () => 0.026);
play('remembered level', 1, () => 1 / 60, 1);
console.log(`quality: 8 devices, ${bad.length} problems`);
if (bad.length) { bad.forEach((b) => console.log(' -', b)); process.exit(1); }
