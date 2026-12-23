// The score. Everything is written in C and transposed; `bar` turns one bar of a theme into notes for a tension level.
// Leitmotif: 1 b3 (rest) 5 6. Every theme bends it to its own chords, metre and mood.
export interface Note { /** Beats from the start of the bar. */ t: number; d: number; i: string; /** Midi note, 0 for drums. */ m: number; v: number; /** Role, for mixing and tests. */ k: string }
/** instrument, kind, pattern in sixteenths, volume, sections it plays in (all when left out).
 *  Kinds: d drum, b bass (r root, f fifth, o octave, s seventh, t third, a approach), w walking bass, c chords, a arpeggio by chord tone, m the motif in the marked bars. */
type Layer = [string, string, string, number, string?];
export interface Theme {
    name: string; key: number; bpm: number; fast: number; beats: number; sw8: number; sw16: number; form: string;
    /** Loudness trim for calm, suspicious, chase. */ vol: number[];
    lead: string[]; oct: number[]; a: string; b: string; ma: string; mb: string; calm: Layer[]; warm: Layer[]; hot: Layer[];
}

const Q: Record<string, [number[], number[]]> = {
    m6: [[0, 3, 7, 9, 14], [0, 2, 3, 5, 7, 9, 10, 11]], m7: [[0, 3, 7, 10], [0, 2, 3, 5, 7, 9, 10]], m9: [[0, 3, 7, 10, 14], [0, 2, 3, 5, 7, 9, 10]],
    7: [[0, 4, 7, 10, 14], [0, 2, 4, 5, 7, 9, 10]], 9: [[0, 4, 7, 10, 14], [0, 2, 4, 5, 7, 9, 10]], '7b9': [[0, 4, 7, 10, 13], [0, 1, 4, 5, 7, 8, 10]], '7#9': [[0, 4, 7, 10, 15], [0, 1, 3, 4, 5, 7, 8, 10]],
    '7sus': [[0, 5, 7, 10], [0, 2, 5, 7, 9, 10]], maj7: [[0, 4, 7, 11], [0, 2, 4, 6, 7, 9, 11]], 6: [[0, 4, 7, 9, 14], [0, 2, 4, 5, 7, 9, 11]], '': [[0, 4, 7, 14], [0, 2, 4, 7, 9, 10]], m7b5: [[0, 3, 6, 10], [0, 3, 5, 6, 8, 10]],
};
const ROOT: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
export interface Chord { root: number; tones: number[]; scale: number[] }
const HEAD: Record<number, string> = { 4: '1 3 . 5 6 - - 5', 3: '1 - 3 5 6 -' };

// Grooves shared by several themes.
const BRUSH: Layer[] = [['brush', 'd', 'o...x...o...x...', 0.8], ['ride', 'd', 'x...x.o.x...x.o.', 0.75], ['hat', 'd', '....o.......o...', 0.8], ['kick', 'd', 'o.......,.....,.', 0.5]];
const SNEAK: Layer[] = [['hat', 'd', ',.x.,.x.,.x.,.xo', 1], ['rim', 'd', '......o.....o...|......o...o.o...', 0.8], ['kick', 'd', 'x.....,.o.......', 0.7], ['strings', 'c', 'X...............', 0.7]];
const RUN: Layer[] = [['kick', 'd', 'x.....x.x..o..x.', 1], ['snare', 'd', '....x..,.,..x..,|....x..,.,..x.ox', 1], ['hat', 'd', 'x.xox.xox.xox.xo', 1.2], ['crash', 'd', 'x...............|................|................|................', 0.8]];
const FOUR: Layer[] = [['thud', 'd', 'x...x...x...x...', 0.95], ['clap', 'd', '....x.......x...', 1], ['hat', 'd', 'o.,xo.,xo.,xo.xx', 1.2], ['open', 'd', '..x...x...x...x.', 0.7], ['crash', 'd', 'x...............|................|................|................', 0.7]];
const SWING: Layer[] = [['ride', 'd', 'x...x.x.x...x.x.', 1.3], ['kick', 'd', 'x.....o.x.....x.', 0.9], ['snare', 'd', '....x.,.,...x.,.|....x.,.o...x.xo', 0.9], ['hat', 'd', '....x.......x...', 1.3], ['clap', 'd', '....x.......x...', 0.6, 'bBA']];

export const THEMES: Theme[] = [
    { // 0: night run, late jazz over a head-nod beat
        name: 'nightrun', key: 3, bpm: 92, fast: 1.24, beats: 4, sw8: 0.5, sw16: 0.6, form: 'iabAcB', vol: [1, 1.13, 1.12], lead: ['vibes', 'trumpet', 'keys'], oct: [12, 0, 0],
        a: 'Fm9|Cm9|Fm9|Cm9|Abmaj7|G7#9|Cm9|Cm9', b: 'Abmaj7|Bb7|Cm9|Ebmaj7|Abmaj7|Bb7|G7sus|G7b9',
        ma: "1' - b6 - 5 - - -|3 - . 5 2 - - .|1' - b6 - 3' - - -|2' - 7 - 5 - - .|3 5 . 1' 3' - - 1'|7 - - 5 4 - 2 -|1 3 . 5 6 - - 5|3 - . 4 2 - 7, 1",
        mb: "1' - - 3' 5 - - -|2' - - 4' b6 - - -|3' - 2' - 7 - 5 -|5 - 7 - 3 - - -|1' - 1' 7 5 - 3 -|4 - 4 5 7 - 2' -|1' - - - 5 - - -|#7 - - - . . . .",
        calm: [['bass', 'b', 'r..r......s.o...|r..r....f.s.a...', 0.9], ['keys', 'c', 'X.........X.....|X.....X.........', 0.8], ['pad', 'c', 'X...............', 0.35], ['kick', 'd', 'x..,......x.....|x..,....,.x..,..', 0.9], ['tap', 'd', '....x..,....x...', 1.1], ['hat', 'd', 'o.o.o.oxo.o.o.o.', 1], ['snap', 'd', '....x.......x...', 0.6, 'bAB'], ['pizz', 'a', '......1...2.....', 0.6, 'ac']],
        warm: [['bass', 'b', 'r.r...r.r...r.a.', 0.9], ['marimba', 'a', '0..1..2.0..1..3.', 0.8], ['pad', 'm', '..x.', 0.8], ...SNEAK],
        hot: [['ebass', 'b', 'r.rro.r.s.rrf.a.', 1], ['clav', 'c', '..x..x....x..x.x', 0.9], ['brass', 'c', 'x..x............|................|x..x......x.....|................', 0.9], ['trumpet', 'm', '..x.', 0.9], ...RUN],
    },
    { // 1: pawn shop, tiptoe swing
        name: 'pawn', key: -3, bpm: 102, fast: 1.3, beats: 4, sw8: 0.64, sw16: 0.55, form: 'iabAcB', vol: [1, 1.08, 1.07], lead: ['vibes', 'trumpet', 'pizz'], oct: [12, 12, 0],
        a: 'Cm7|F7|Cm7|F7|Abmaj7|G7b9|Cm7|G7b9', b: 'Fm7|Fm7|Cm7|Cm7|Dm7b5|G7b9|Cm7|Cm7',
        ma: "1 3 . 5 6 - - .|3 . 1 . 6, - - .|1 3 . 5 1' - - .|6 . 5 . 3 - - .|5 5 . 3 1 - - 3|2 . 4 . b6 - 5 -|3 . . 1 . 7, 1 -|. . . . . . . .",
        mb: ". 4 b6 1' 3' - 1' -|b6 - . 5 4 - - .|. 3 5 7 2' - 7 -|5 - . 4 3 - - .|4 . b6 . 1' - b6 -|#7 . 2' . 4' - 2' -|3' - - 1' 5 - 3 -|1 - - - . . . .",
        calm: [['bass', 'w', '', 0.95], ['keys', 'c', '......x.........|..x.......x.....', 0.8], ['snap', 'd', '....x.......x...', 0.9], ['pizz', 'a', '..............2.|............0.1.', 0.7, 'ic'], ...BRUSH],
        warm: [['bass', 'b', 'r.....r.r.....a.', 0.95], ['pizz', 'a', '0.0.1.0.2.0.1.3.', 0.8], ['vibes', 'm', '..x.', 0.8], ...SNEAK],
        hot: [['bass', 'w', '8', 1], ['brass', 'c', 'x.....x.........|................|x.....x...x.....|................', 0.9], ['clav', 'c', '....x.......x.x.', 0.8], ['trumpet', 'm', '...x', 0.9], ...SWING],
    },
    { // 2: mansion, a crooked waltz
        name: 'mansion', key: 2, bpm: 138, fast: 1.2, beats: 3, sw8: 0.6, sw16: 0.5, form: 'iabAcB', vol: [1, 1, 0.93], lead: ['whistle', 'vibes', 'harpsi'], oct: [12, 12, 0],
        a: 'Cm6|Cm6|Fm6|Fm6|Dm7b5|G7b9|Cm6|G7b9', b: 'Abmaj7|Bb7|Ebmaj7|Cm7|Abmaj7|Dm7b5|G7b9|G7b9',
        ma: "1 - 3 5 6 -|5 - 3 - . .|4 - b6 1' 2' -|1' - b6 - . .|1' - b6 4 2 -|#7, - 2 4 b6 -|5 - 3 - 1 -|5, - - - . .",
        mb: "1' - - 3' 1' -|2' - - 7 b6 -|5 - - 7 2' -|1' - 5 - 3 -|1 3 5 1' 3' -|2' - 1' - b6 -|5 - b6 - #7 -|2' - - - . .",
        calm: [['bass', 'b', 'r...........|f...........|r.......f...|r.......a...', 1], ['harpsi', 'c', '....x...x...|....x...x.o.', 0.75], ['brush', 'd', 'o...x...x...', 0.8], ['ride', 'd', 'x...x.o.x...', 0.7], ['rim', 'd', '........o...|............', 0.6, 'bB'], ['bell', 'a', '0...2...4...', 0.55, 'ic']],
        warm: [['bass', 'b', 'r...r...a...', 0.9], ['stac', 'a', '0.1.2.1.2.1.', 0.75], ['strings', 'c', 'X...........', 0.7], ['harpsi', 'm', '..x.', 0.8], ['kick', 'd', 'x.....,.....', 0.8], ['hat', 'd', 'o.x.o.x.o.x.', 1], ['rim', 'd', '......o...o.', 0.8]],
        hot: [['bass', 'b', 'r.r.f.r.o.a.', 1], ['harpsi', 'a', '012321234321', 0.9], ['brass', 'c', 'x.....x.....|............', 0.8], ['stac', 'a', '4.4.3.3.2.2.', 0.8, 'bBAc'], ['whistle', 'm', '..x.', 0.8], ['kick', 'd', 'x.....x.....', 1], ['snare', 'd', '....x...x...|....x...x.xo', 0.85], ['hat', 'd', 'x.xox.xox.xo', 1.2], ['crash', 'd', 'x...........|............|............|............', 0.7]],
    },
    { // 3: museum, glass and tiptoes
        name: 'museum', key: 4, bpm: 90, fast: 1.36, beats: 4, sw8: 0.5, sw16: 0.5, form: 'iabAcB', vol: [1.4, 1.05, 1], lead: ['bell', 'vibes', 'marimba'], oct: [12, 12, 0],
        a: 'Cm9|Cm9|Abmaj7|Abmaj7|Fm9|Fm9|G7sus|G7b9', b: 'Ebmaj7|Bb|Cm9|Gm7|Abmaj7|Ebmaj7|Dm7b5|G7b9',
        ma: "1 - 3 - . 5 - -|6 - - - 5 - - -|3' - - - 1' - 5 -|3 - - - . . . .|4 - b6 - . 1' - -|5 - - - b6 - - -|1' - 2' - 5 - - -|#7 - - - . . . .",
        mb: "7 - 5 7 2' - - -|4' - 2' - 7 - - -|3' - 2' 1' 5 - - -|2' - 7 - 5 - - -|1' - 5 1' 3' - - -|2' - 7 - 5 - - -|b6 - 4 b6 1' - - -|#7 - - - - - . .",
        calm: [['pizz', 'b', 'r.....f...o.....|r.....f.....a...', 1.2], ['bass', 'b', 'r...............', 0.7], ['marimba', 'a', '0.2.1.3.2.1.3.2.', 0.6], ['pad', 'c', 'X...............', 0.6], ['tap', 'd', '..........,.....|......,.....,...', 0.8], ['shaker', 'd', '..,...o...,...o.', 0.9], ['kick', 'd', 'o.........,.....', 0.6]],
        warm: [['bass', 'b', 'r.r.r.r.r.r.r.a.', 0.8], ['marimba', 'a', '0121012101210131', 0.75], ['bell', 'm', '..x.', 0.9], ...SNEAK],
        hot: [['sbass', 'b', 'r.r.o.r.r.r.o.a.', 0.95], ['marimba', 'a', '0123212301232123', 0.9], ['stac', 'c', 'x..x..x...x..x..', 0.8], ['bell', 'm', '..x.', 1], ['brass', 'c', '................|............x.x.', 0.8], ...RUN],
    },
    { // 4: casino, big band on a good night
        name: 'casino', key: 5, bpm: 128, fast: 1.2, beats: 4, sw8: 0.65, sw16: 0.5, form: 'iabAcB', vol: [0.95, 1, 1.05], lead: ['trumpet', 'organ', 'vibes'], oct: [0, 0, 12],
        a: 'C6|A7|Dm7|G7|C6|A7|Dm7,G7|C6', b: 'Fm7|Bb7|Ebmaj7|Cm7|D7|D7|G7|G7',
        ma: "1 #3 . 5 6 - - 5|#3 - . 5 b2' - 6 -|1' . 6 . 4 - 2 -|#7, . 2 . 4 - 5 -|1 #3 . 5 6 - - 1'|b2' - . 6 5 - #3 -|4 6 1' . #7 - 5 -|1' - . 5 1' . . .",
        mb: "1' - 1' . b6 - 4 -|2' - 2' . 7 - b6 -|5 5 . 7 3' - 2' -|1' - - . 5 - 3 -|6 6 . 1' 2' - - 1'|6 - #4 - 2 - - .|2 4 . 5 #7 - - 2'|4' - 2' - #7 - 5 -",
        calm: [['bass', 'w', '', 1], ['organ', 'c', '......x.........|..x.......o.....', 0.75], ['clap', 'd', '....x.......x...', 0.45, 'bB'], ['brass', 'c', '................|................|................|..........x.x...', 0.5, 'iAB'], ...BRUSH],
        warm: [['bass', 'b', 'r...f...r...a...', 1], ['pizz', 'a', '0.2.1.2.0.2.1.3.', 0.8], ['organ', 'm', '..x.', 0.7], ...SNEAK],
        hot: [['bass', 'w', '8', 1], ['brass', 'c', 'x.....x.........|......x...x.....|x.....x.........|..x...x...x.x...', 0.9], ['organ', 'c', '....x.......x...', 0.8], ['trumpet', 'm', '..x.', 1], ...SWING],
    },
    { // 5: jail, chain-gang shuffle
        name: 'jail', key: -5, bpm: 80, fast: 1.45, beats: 4, sw8: 0.64, sw16: 0.55, form: 'iabAcB', vol: [1, 1.1, 1.03], lead: ['twang', 'organ', 'twang'], oct: [0, 0, 0],
        a: 'Cm7|Cm7|F7|Cm7|Ab7|G7|Cm7|G7', b: 'Fm7|Fm7|Cm7|Cm7|Abmaj7|Bb7|Cm7|G7',
        ma: "1 . 1 3 4 - b5 4|3 - 1 - . . . .|1 3 . 5 6 - - 5|5 - . 4 3 - 1 -|b5 - - 3 1 - 3 -|4 - - 2 #7, - 2 -|1 - - . 5, 7, 1 .|. . . . 5 b5 4 2",
        mb: "b6 - 1' - 4' - - 3'|1' - - - . . . .|5 - 7 - 3' - - 2'|1' - - - . . . .|3' - 3' 1' 5 - 3 -|4 - 4 b6 2' - 7 -|1' - - - - - . .|. . 5 5 . 5 . .",
        calm: [['bass', 'b', 'r.....r.f...a...|r.....r.s...f.a.', 1], ['keys', 'c', '....X.....X.....|....X.......x...', 0.7], ['kick', 'd', 'x.......x.....o.', 0.9], ['clank', 'd', '....x.......x...', 0.8], ['clap', 'd', '....x.......x...', 0.5, 'bAB'], ['hat', 'd', 'o.,.o.o.o.,.o.o.', 1], ['nylon', 'a', '..0...1...2...1.', 0.5, 'ic']],
        warm: [['bass', 'b', 'r...r...r...a...', 1], ['nylon', 'a', '0...1...0...2.1.', 0.8], ['twang', 'm', '..x.', 0.8], ['clank', 'd', '............o...', 0.8], ...SNEAK],
        hot: [['ebass', 'b', 'r.r.o.r.s.r.f.a.', 1], ['twang', 'a', '0.0.1.0.2.0.1.0.', 0.8], ['organ', 'c', '..x...x...x...x.', 0.7], ['brass', 'c', '................|........x..x....', 0.8], ['clank', 'd', '..o...o...o...o.', 0.7], ['trumpet', 'm', '..x.', 0.8], ...RUN],
    },
    { // 6: bank, spy funk
        name: 'bank', key: -2, bpm: 104, fast: 1.2, beats: 4, sw8: 0.5, sw16: 0.56, form: 'iabAcB', vol: [1.1, 1.3, 1], lead: ['trumpet', 'lead', 'clav'], oct: [12, 0, 0],
        a: 'Cm7|Cm7|F9|F9|Cm7|Cm7|Abmaj7|G7#9', b: 'Fm7|Bb7|Ebmaj7|Abmaj7|Dm7b5|G7|Cm7|Cm7',
        ma: "1 3 . 5 . 6 . 5|. . 3/4 . 3 . 1 .|1 3 . 6 . 5 . 3|. . . . . . . .|1 3 . 5 . 1' . 7|. . 5/7 . 5 . 3 .|5 . 3 . 1 . 3 5|4 - - . 2 . #7, .",
        mb: "1' - - b6 . 4 b6 .|2' - - 7 . b6 4 .|5 . 5/7 . 2' - - .|1' . 1' . 5 - 3 .|b6 - - 4 . 2 4 .|5 - - #7 . 2' #7 .|1' . . 5 . 3 1 .|. . . . . . . .",
        calm: [['ebass', 'b', 'r..r..o...s.r...|r..r..o.s.f.a...', 0.95], ['clav', 'c', '..x..x....x.....|..x..x.....x..x.', 0.6], ['keys', 'c', 'X...............', 0.55, 'bB'], ['kick', 'd', 'x.....,...x.....', 0.8], ['tap', 'd', '....x..,.,..x...', 1.1], ['hat', 'd', 'o.xoo.xoo.xoo.xo', 0.9], ['snap', 'd', '....x.......x...', 0.6, 'iA'], ['conga', 'd', '......o.......oo', 0.5, 'aAc']],
        warm: [['ebass', 'b', 'r..r....r..r..a.', 0.9], ['clav', 'a', '0.0.1.0.0.0.2.1.', 0.7], ['lead', 'm', '..x.', 0.7], ...SNEAK],
        hot: [['ebass', 'b', 'r.ro.rsor.ro.fsa', 1], ['clav', 'c', '..xo.x.o..xo.x.x', 0.85], ['brass', 'c', 'x..x............|......x..x......|x..x............|..x..x..x..x....', 0.95], ['conga', 'd', '..o..oo...o..oo.', 0.7], ['trumpet', 'm', '..x.', 0.9], ...RUN],
    },
    { // 7: harbor, rumba in the fog
        name: 'harbor', key: -1, bpm: 98, fast: 1.3, beats: 4, sw8: 0.5, sw16: 0.52, form: 'iabAcB', vol: [1.05, 1.2, 1], lead: ['twang', 'whistle', 'nylon'], oct: [0, 12, 0],
        a: 'Cm6|Cm6|G7b9|G7b9|G7b9|G7b9|Cm6|Cm6', b: 'Fm7|Bb7|Ebmaj7|Abmaj7|Dm7b5|G7b9|Cm6|G7b9',
        ma: "1 3 . 5 6 - - 5|3 - - . . . . .|4 b6 . #7 2' - - 1'|#7 - b6 - 5 - - .|4 - 5 4 2 - 4 -|b6 - 5 - 4 - 2 -|3 - - 2 1 - #7, -|1 - - - . . . .",
        mb: "4' - - 3' 1' - b6 -|2' - - 1' 7 - 4 -|3' - - 2' 7 - 5 -|1' - - 7 5 - 3 -|1' - b6 - 4 - 2 -|#7 - 5 - 4 - 5 -|3 - - - 1 - - -|. . . . . . . .",
        calm: [['bass', 'b', 'r.....f.....o...|r.....f.....a...', 1], ['nylon', 'c', '..x...x...x..x..|..x...x...x.....', 0.7], ['conga', 'd', '..o...xx..o...xx', 0.75], ['slap', 'd', '....x.......x...', 0.7], ['shaker', 'd', 'x.o.x.o.x.o.x.o.', 1], ['rim', 'd', 'x..x..x...x.x...', 0.45, 'bAB'], ['pad', 'c', 'X...............', 0.55, 'iac'], ['kick', 'd', 'x.....,.o.......', 0.6]],
        warm: [['bass', 'b', 'r.....r.r.....a.', 1], ['nylon', 'a', '0.1.2.1.0.1.3.1.', 0.7], ['whistle', 'm', '..x.', 0.7], ['conga', 'd', '......oo......oo', 0.6], ...SNEAK],
        hot: [['ebass', 'b', 'r..r..f.r..r..a.', 1], ['twang', 'a', '0.1.2.1.3.1.2.1.', 0.8], ['brass', 'c', '................|......x.....x...', 0.9], ['conga', 'd', 'x.oox.oox.oox.oo', 0.8], ['nylon', 'c', '..x...x...x..x..', 0.7], ['whistle', 'm', '..x.', 0.9], ...RUN],
    },
    { // 8: laboratory, cold circuits
        name: 'lab', key: 6, bpm: 112, fast: 1.18, beats: 4, sw8: 0.5, sw16: 0.5, form: 'iabAcB', vol: [1.1, 1.4, 1.1], lead: ['lead', 'bell', 'pluck'], oct: [0, 0, 0],
        a: 'Cm9|Cm9|Abmaj7|Abmaj7|Fm7|Fm7|Gm7|G7sus', b: 'Abmaj7|Bb|Cm9|Cm9|Abmaj7|Bb|G7sus|G7b9',
        ma: "1 . 3 . 5 . 6 .|5 - - . . . . .|1 . 3 . 5 . 1' .|5 - - . . . . .|4 . b6 . 1' . 3' .|1' - - . . . 5 4|5 . 7 . 2' . 4' .|2' - - - 1' - - -",
        mb: "3' - - 1' 5 - - -|4' - - 2' 7 - - -|5' - - 3' 2' - - -|7 - 5 - 3 - - -|1' - 3' - 5' - - -|4' - 2' - 7 - - -|1' - - - 2' - - -|#7 - - - - - . .",
        calm: [['sbass', 'b', 'r..r..r...r..r..|r..r..r...r.o.a.', 0.75], ['pluck', 'a', '0.2.3.1.2.0.3.2.', 0.6], ['pad', 'c', 'X...............', 0.7], ['kick', 'd', 'x.......x.......', 0.9], ['rim', 'd', '....x.......x..,', 0.8], ['hat', 'd', '..x...x...x...xo', 1], ['snap', 'd', '..........o.....', 0.6, 'bB']],
        warm: [['sbass', 'b', 'r.r.r.r.r.r.r.a.', 0.75], ['pluck', 'a', '0101010101010121', 0.65], ['bell', 'm', '..x.', 0.9], ...SNEAK],
        hot: [['sbass', 'b', 'r.rrr.rrr.rro.sa', 0.95], ['pluck', 'a', '0123212341232123', 0.85], ['lead', 'm', '..x.', 0.9], ['stac', 'c', 'x..x..x.........|................', 0.8], ...FOUR],
    },
    { // 9: evidence archive, midnight trip-hop
        name: 'evidence', key: 1, bpm: 84, fast: 1.36, beats: 4, sw8: 0.5, sw16: 0.61, form: 'iabAcB', vol: [0.95, 1.2, 1.1], lead: ['trumpet', 'keys', 'vibes'], oct: [0, 0, 12],
        a: 'Cm9|Abmaj7|Fm9|G7b9|Cm9|Abmaj7|Dm7b5|G7b9', b: 'Ebmaj7|Dm7b5,G7b9|Cm9|Bb|Abmaj7|Ebmaj7|Dm7b5|G7b9',
        ma: "1 3 . 5 6 - - -|5 - - - 3 - . .|4 b6 . 1' 5 - - -|4 - - - #7, - . .|1 3 . 5 2' - - -|1' - - 7 5 - - .|b6 - 4 - 1' - b6 -|#7 - - - . . . .",
        mb: "7 - - 5 7 - 2' -|1' - b6 - #7 - 2' -|3' - - 2' 5 - - -|4 - - 5 7 - - -|1' - 3' - 1' - 5 -|7 - 5 - 3 - - -|4 - b6 - 1' - - -|2' - - - #7 - - -",
        calm: [['bass', 'b', 'r......r..r.....|r......r..f...a.', 1], ['keys', 'c', 'X.........X.....|X...............', 0.75], ['pad', 'c', 'X...............', 0.35], ['kick', 'd', 'x......x..x.....', 0.95], ['snare', 'd', '....x.......x...', 0.45], ['hat', 'd', 'o.o,o.o.o.o,o.oo', 1], ['type', 'd', '................|........o.oo.o..|................|..o.oo..........', 0.8], ['vibes', 'a', '....3.....2.....', 0.5, 'ic']],
        warm: [['bass', 'b', 'r.....r.r.....a.', 1], ['type', 'd', 'o.oo.o..o.oo.o.o', 0.6], ['stac', 'a', '0...1...0...2...', 0.7], ['keys', 'm', '..x.', 0.9], ...SNEAK],
        hot: [['ebass', 'b', 'r.r.r.o.r.r.s.a.', 1], ['stac', 'a', '0.2.1.2.3.2.1.2.', 0.85], ['brass', 'c', 'x...............|............x.x.', 0.8], ['type', 'd', '..oo..oo..oo..oo', 0.7], ['trumpet', 'm', '..x.', 0.9], ...RUN],
    },
    { // 10: the reserve, everything on the line
        name: 'reserve', key: -5, bpm: 118, fast: 1.18, beats: 4, sw8: 0.5, sw16: 0.5, form: 'iabAcB', vol: [0.85, 0.95, 0.98], lead: ['brass', 'trumpet', 'strings'], oct: [0, 12, 0],
        a: 'Cm6|Cm6|Abmaj7|Abmaj7|Fm7|Fm7|G7|G7', b: 'Cm6|Bb|Abmaj7|G7|Cm6|Bb|Fm7|G7b9',
        ma: "1 - - 3 - - 5 -|6 - - - 5 - - -|3' - - 1' - - 5 -|3 - - - . . . .|4 - - b6 - - 1' -|2' - - - 1' - - -|#7 - - 2' - - 4' -|2' - - - #7 - - -",
        mb: "3' - - 2' 1' - 5 -|4' - - 2' 7 - 4 -|5' - - 3' 1' - 5 -|4' - - 2' #7 - - -|1' 3' . 5' 6' - - 5'|4' - - 2' 7 - 2' -|1' - b6 - 4 - b6 -|5 - b6 - #7 - 2' -",
        calm: [['bass', 'b', 'r..r..r.r..r..o.|r..r..r.r..r..a.', 0.95], ['stac', 'a', '0.0.1.0.2.0.1.0.', 0.6], ['pad', 'c', 'X...............', 0.6], ['low', 'd', 'x.........o.....|x.........o.o...', 0.5], ['kick', 'd', 'x.......o.......', 0.8], ['tap', 'd', '....x.......x..o', 1], ['hat', 'd', 'o.xoo.xoo.xoo.xo', 0.9]],
        warm: [['bass', 'b', 'r.r.r.r.r.r.r.a.', 0.9], ['stac', 'a', '0010001000100021', 0.65], ['brass', 'm', '..x.', 0.6], ['low', 'd', 'o.......o.......', 0.6], ...SNEAK],
        hot: [['sbass', 'b', 'r.rrr.rrr.rro.ra', 0.9], ['ebass', 'b', 'r..r..r.r..r..a.', 0.7], ['stac', 'a', '0012001300120321', 0.85], ['brass', 'c', 'x..x..x.........|................|x..x..x...x.x...|................', 0.95], ['trumpet', 'm', '..x.', 0.9], ['low', 'd', '..............oo', 0.8], ...FOUR],
    },
    { // 11: menu, the main theme
        name: 'menu', key: 2, bpm: 112, fast: 1.2, beats: 4, sw8: 0.64, sw16: 0.55, form: 'abAcBi', vol: [1, 1, 1], lead: ['trumpet', 'vibes', 'keys'], oct: [0, 12, 0],
        a: 'Cm6|Cm6|Fm7|G7b9|Cm6|Ab7|Dm7b5,G7b9|Cm6', b: 'Fm7|Bb7|Ebmaj7|Abmaj7|Dm7b5|G7b9|Cm6|G7b9',
        ma: "1 3 . 5 6 - - 5|3 - . 4 2 - 7, 1|4 b6 . 1' 2' - - 1'|b6 - . 5 4 - 2 #7,|1 3 . 5 6 - - 5|b5 - . 4 3 - 1 -|4 b6 . 4 2 - #7, -|1 - - . . . . .",
        mb: "1' - - 7 b6 - 4 -|7 - - b6 4 - 2 -|5 - - 4 5 - 7 -|5 - - - 3 4 5 1'|b6 - . 4 b6 - 1' -|#7 - - . 5 b6 #7 2'|3' - - 2' 1' - 6 -|5 - - . . . . .",
        calm: [['bass', 'w', '', 1], ['keys', 'c', '......x.........|..x.......x.....', 0.8], ['snap', 'd', '....x.......x...', 0.9], ['clap', 'd', '....x.......x...', 0.45, 'bB'], ['brass', 'c', '................|................|................|......x...x.....', 0.5, 'AB'], ...BRUSH],
        warm: [], hot: [],
    },
];
const BOSS: Record<number, Layer[]> = {
    4: [['low', 'd', 'x..o..x...o.....|x..o..x...o.xooo', 0.9], ['brass', 'b', 'r.....r...r.....|................', 0.8], ['strings', 'c', 'X...............', 0.7], ['brass', 'm', '...x', 0.9]],
    3: [['low', 'd', 'x.....o.....|x.....o.o.oo', 0.9], ['brass', 'b', 'r.....r.....|............', 0.8], ['strings', 'c', 'X...........', 0.7], ['brass', 'm', '...x', 0.9]],
};

const chords = (s: string): Chord[][] => s.split('|').map((b) => b.split(',').map((c) => {
    const m = /^([A-G][b#]?)(.*)$/.exec(c)!, q = Q[m[2]], root = ROOT[m[1]];
    return { root, tones: q[0], scale: q[1] };
}));
// Dorian: a plain 3 is minor, 6 major, 7 minor.
const DEG = [0, 0, 2, 3, 5, 7, 9, 10];
/** Reads a melody: degrees of the dorian scale, ' and , shift octaves, - holds, . rests. */
const melody = (s: string) => s.split('|').map((b) => {
    const out: { t: number; d: number; m: number }[] = [], w = b.trim().split(/\s+/);
    w.forEach((x, i) => {
        if (x === '-') { if (out.length) out[out.length - 1].d += 0.5; return; }
        if (x === '.') return;
        const parts = x.split('/');
        parts.forEach((p, j) => { const m = /^([b#]?)(\d)([',]?)$/.exec(p)!; out.push({ t: i / 2 + j / (2 * parts.length), d: 0.5 / parts.length, m: 60 + DEG[+m[2]] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0) + (m[3] === "'" ? 12 : m[3] ? -12 : 0) }); });
    });
    return out;
});
interface Parsed { a: Chord[][]; b: Chord[][]; ma: ReturnType<typeof melody>; mb: ReturnType<typeof melody>; head: ReturnType<typeof melody>[0] }
const cache = new Map<Theme, Parsed>();
const parsed = (t: Theme) => { let p = cache.get(t); if (!p) cache.set(t, (p = { a: chords(t.a), b: chords(t.b), ma: melody(t.ma), mb: melody(t.mb), head: melody(HEAD[t.beats])[0] })); return p; };

export const chordsOf = (t: Theme, n: number) => { const p = parsed(t), s = t.form[Math.floor(n / 8) % t.form.length]; return (s === 'b' || s === 'B' ? p.b : p.a)[n % 8]; };
/** Instruments a theme needs, the ones for calm play first. */
export const needs = (t: Theme, boss: boolean): string[] => {
    const pick = (l: Layer[]) => l.map((x) => x[0]), out = [...pick(t.calm), ...t.lead, ...(boss ? pick(BOSS[t.beats]) : []), ...pick(t.hot), ...pick(t.warm)];
    out.push('tap', 'tom', ...(t.hot.length ? ['snare', 'boom', 'crash'] : []));
    return out.filter((x, i) => out.indexOf(x) === i);
};

const VEL: Record<string, number> = { x: 1, X: 1, o: 0.62, ',': 0.34 };
const RANK: Record<string, number> = { d: 0, l: 1, b: 2, a: 3, c: 4, h: 5 };
const near = (m: number, pcs: number[]) => { for (let d = 0; d < 7; d++) { if (pcs.includes((((m - d) % 12) + 12) % 12)) return m - d; if (pcs.includes((m + d) % 12)) return m + d; } return m; };
const fold = (m: number, lo: number) => lo + ((((m - lo) % 12) + 12) % 12);

/** One bar of music. level: 0 calm, 1 suspicious, 2 chase, 3 result screen. The same arguments always give the same notes. */
export function bar(th: Theme, n: number, level: number, boss = false): Note[] {
    const p = parsed(th), out: Note[] = [], B = th.beats, steps = B * 4, sec = th.form[Math.floor(n / 8) % th.form.length], at = n % 8, pass = Math.floor(n / (8 * th.form.length));
    let sd = (n * 7919 + level * 104729 + th.key * 31 + 12345) | 0;
    const rnd = () => { sd = (Math.imul(sd, 1103515245) + 12345) | 0; return ((sd >>> 8) & 0xffff) / 65536; };
    const now = chordsOf(th, n), next = chordsOf(th, n + 1)[0], k = th.key;
    const chord = (beat: number) => now[now.length > 1 && beat >= B / 2 ? 1 : 0];
    const pcs = (c: Chord, l: number[]) => l.map((x) => (c.root + x + k + 24) % 12);
    /** Swing: the second eighth and the second sixteenth of a pair come late. */
    const pos = (s: number) => { const b = Math.floor(s / 4), r = s - b * 4, f = r < 2 ? r / 2 * th.sw8 : th.sw8 + (r - 2) / 2 * (1 - th.sw8); return b + (s % 1 || r % 2 === 0 ? f : r === 1 ? th.sw8 * th.sw16 : th.sw8 + (1 - th.sw8) * th.sw16); };
    const put = (i: string, s: number, d: number, m: number, v: number, kind: string) => out.push({ t: Math.max(0, pos(s) + (kind === 'd' ? 0 : (rnd() - 0.4) * 0.016)), d, i, m, v: v * (0.92 + rnd() * 0.16), k: kind });

    // ---- melody first, so that the chords can stay out of its way
    const tune: Note[] = [], song = sec === 'b' || sec === 'B' ? p.mb : p.ma, swap = pass % 2;
    const say = (inst: string, oct: number, v: number, l: { t: number; d: number; m: number }[], snap = false) => l.forEach((x) => {
        const c = chord(x.t); let m = x.m + k + oct;
        if (snap) m = near(m, pcs(c, x.d > 0.5 ? c.tones : c.scale));
        tune.push({ t: pos(x.t * 4) + 0.004, d: x.d * (x.d > 0.9 ? 0.94 : 0.8), i: inst, m, v: v * (x.t % 1 ? 0.88 : 1) * (0.94 + rnd() * 0.12), k: 'l' });
    });
    if (level === 0 && sec !== 'i') {
        const two = sec === 'A' || sec === 'c' ? 1 : 0, w = (two + swap) % 2, l = th.lead[w], o = th.oct[w];
        if (sec !== 'c') {
            say(l, o, 0.95, song[at]);
            // Second time round a softer voice joins below, on chord tones.
            if (sec === 'A' || sec === 'B') song[at].forEach((x) => { if (x.d < 0.9) return; const c = chord(x.t), m = near(x.m + k + o - 5, pcs(c, c.tones)); if (Math.abs(x.m + k + o - m) > 2) tune.push({ t: pos(x.t * 4) + 0.01, d: x.d * 0.9, i: th.lead[2], m, v: 0.5, k: 'h' }); });
        } else if (at % 4 !== 3) {
            // Improvised chorus: motif rhythms, chord tones on the beat, steps in between.
            const cells = B === 4 ? ['x.xxx..x', 'xx.xx...', '.xx.x.xx', 'x..xx.x.'] : ['x.xxx.', 'xx.x..', '.xxxx.'], cell = cells[Math.floor(rnd() * cells.length)];
            let m = near(64 + k + o + (at % 4) * 3, pcs(now[0], now[0].tones)), dir = at % 4 === 1 ? -1 : 1;
            for (let i = 0; i < cell.length; i++) if (cell[i] === 'x') {
                const c = chord(i / 2), strong = i % 2 === 0, len = (cell.indexOf('x', i + 1) + 1 || cell.length + 1) - 1 - i;
                m = near(m + dir * (strong ? 3 : 2), pcs(c, strong || len > 1 ? c.tones : c.scale));
                if (rnd() < 0.3 || m > 76 + k + o || m < 58 + k + o) dir = m > 70 + k + o ? -1 : 1;
                tune.push({ t: pos(i * 2) + 0.004, d: len * 0.42, i: l, m, v: 0.68 + rnd() * 0.2, k: 'l' });
            }
        }
    }
    let list = level === 1 ? th.warm : level === 2 ? th.hot : th.calm;
    if (level === 3) list = list.filter((l) => 'bwc'.includes(l[1]) || l[0] === 'brush' || l[0] === 'ride');
    if (boss && level < 3) list = (level === 0 ? list.filter((l) => l[1] !== 'd' || l[0] !== 'low') : list).concat(BOSS[B].map((l) => [l[0], l[1], l[2], l[3] * (level === 2 ? 0.75 : 1)] as Layer));
    const cell = (s: string) => { const l = s.split('|'); return l[n % l.length]; };
    for (const [inst, kind, pat, v] of list) if (kind === 'm' && pat[n % 4] === 'x') say(inst, inst === 'brass' && boss ? -12 : inst === 'trumpet' || inst === 'bell' || inst === 'whistle' ? 12 : 0, v, p.head, true);

    const fill = at === 7 && level < 3;
    for (const [inst, kind, pat, v, only] of list) {
        if (kind === 'm' || (only && level === 0 && !only.includes(sec))) continue;
        const s = cell(pat);
        if (kind === 'd') {
            for (let i = 0; i < steps; i++) {
                if (fill && i >= steps - 4 && (inst === 'snare' || inst === 'clap' || inst === 'tap')) continue;
                if (VEL[s[i]]) put(inst, i, 0.2, 0, VEL[s[i]] * v, 'd');
            }
        } else if (kind === 'w') {
            // Walking bass: root, two chord or scale tones, then a step into the next bar.
            const c0 = now[0], c1 = now[1], goal = near(43 + k, pcs(next, [0])), root = near(43 + k, pcs(c0, [0])), way = goal >= root ? 1 : -1, r = rnd(), notes: number[] = [root];
            const tone = (c: Chord, j: number, from: number) => { const m = fold(c.root + c.tones[j] + k, from - 6); return m < 31 ? m + 12 : m > 54 ? m - 12 : m; };
            if (c1) notes.push(tone(c0, 2, root), near(43 + k, pcs(c1, [0])));
            else if (r < 0.4) notes.push(tone(c0, 1, root + 2 * way), tone(c0, 2, root + 5 * way));
            else if (r < 0.7) notes.push(tone(c0, 2, root + 6), tone(c0, 3, root + 9));
            else notes.push(tone(c0, 2, root - 4), tone(c0, 1, root + 2));
            notes.push(notes[2] > goal ? goal + 1 : notes[2] < goal ? goal - 1 : goal + (r < 0.5 ? 1 : -1));
            notes.forEach((m, i) => {
                put(inst, i * 4, pat ? 0.42 : 0.86, m, v * (i % 2 ? 1 : 0.94), 'b');
                if (pat) put(inst, i * 4 + 2, 0.4, i % 2 ? m : m + (m < 44 ? 12 : -12), v * 0.78, 'b'); else if (rnd() < 0.2) put(inst, i * 4 + 2, 0.25, m, v * 0.5, 'b');
            });
        } else if (kind === 'b') {
            const lo = inst === 'brass' ? 38 : inst === 'pizz' ? 40 : 33;
            for (let i = 0; i < steps; i++) if (s[i] !== '.') {
                let e = i + 1; while (e < steps && s[e] === '.') e++;
                const c = chord(i / 4), root = fold(c.root + k, lo), t = c.tones, five = t[2] || 7;
                const m = s[i] === 'r' ? root : s[i] === 'o' ? root + 12 : s[i] === 'f' ? (root + five > lo + 14 ? root + five - 12 : root + five) : s[i] === 's' ? (t[3] ? root + t[3] : root + 12) : s[i] === 't' ? root + t[1] : (() => { const g = fold(next.root + k, lo); return g > root ? g - 1 : g + 1; })();
                put(inst, i, Math.min(inst === 'bass' ? 1.6 : 0.8, (e - i) / 4 * 0.88), m, v * (i % 4 ? 0.88 : 1), 'b');
            }
        } else for (let i = 0; i < steps; i++) if (s[i] !== '.') {
            const c = chord(i / 4), t0 = pos(i), lo = (inst === 'pad' || inst === 'strings' ? 53 : inst === 'brass' ? 55 : 54) + (kind === 'a' ? 5 : 0);
            // Leave the root to the bass, and drop any voice that would rub against the melody.
            const voice = (c.tones.length > 3 && kind === 'c' ? c.tones.slice(1) : c.tones).map((x) => fold(c.root + x + k, lo)).sort((a, b) => a - b);
            let e = i + 1; while (e < steps && s[e] === '.') e++;
            const d = s[i] === 'X' ? (e - i) / 4 * 0.97 : kind === 'a' ? Math.min(0.5, (e - i) / 4 * 0.9) : inst === 'brass' || inst === 'stac' ? 0.26 : 0.34;
            const rubs = (m: number) => tune.some((l) => l.t < t0 + d && l.t + l.d > t0 + 0.02 && [1, 11, 13].includes(Math.abs(l.m - m)));
            if (kind === 'a') { const j = +s[i]; let m = voice[j % voice.length] + 12 * Math.floor(j / voice.length); if (rubs(m)) m = voice.find((x) => !rubs(x)) || 0; if (m) put(inst, i, d, m, v * (i % 4 ? 0.8 : 1), 'a'); }
            else voice.filter((m) => !rubs(m)).forEach((m, j) => put(inst, i + (d > 1 && inst === 'keys' ? j * 0.08 : 0), d, m, v * (VEL[s[i]] || 1) * 0.72, 'c'));
        }
    }
    if (fill && list.length) {
        const f = level === 2 ? 'snare' : 'tap', w = pass % 2 ? ['x', 'x', 'o', 'x'] : ['x', '.', 'x', 'x'];
        w.forEach((x, i) => { if (VEL[x]) put(level === 2 && i > 1 ? 'tom' : i === 3 && level !== 1 ? 'tom' : f, steps - 4 + i, 0.2, 0, (0.5 + i * 0.13) * (level === 2 ? 1 : 0.8), 'd'); });
    }
    // Whoever matters less gives way when two parts would hold notes a semitone apart.
    const all = out.concat(tune).sort((a, b) => RANK[a.k] - RANK[b.k]), kept: Note[] = [];
    for (const x of all) if (!x.m || !kept.some((y) => y.m && (y.i !== x.i || y.k !== x.k) && [1, 13].includes(Math.abs(x.m - y.m)) && Math.min(x.t + x.d, y.t + y.d) - Math.max(x.t, y.t) > 0.2)) kept.push(x);
    return kept.sort((a, b) => a.t - b.t);
}
