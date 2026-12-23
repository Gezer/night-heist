// The 100 campaign levels. Each row has one idea; the seed and the target time of a row live in SEEDS and PARS,
// which tests/levelcheck.ts fills in ("search write").
import { CHAPTERS, EnemyId, LevelDef, ModId, Objective, Plan, StarGoal } from './data';

// name, objective, modifier, plan, size, roster (closest to the vault first), [cameras, lasers, searchlights, plates], share of lit rooms, two goals, tip
type Row = [string, Objective, ModId, Plan, string, string, [number, number, number, number], number, StarGoal, StarGoal, string?];

const ROWS: Row[] = [
    // 1. Small Time: pawn shops. Basics, one at a time.
    ['First Night Out', 'safe', 'none', 'rooms', '18x14', 'guard', [0, 0, 0, 0], 0.3, 'nohit', 'loot', 'Hold the button at the safe until it opens, then get back to the van.'],
    ['Quiet Feet', 'safe', 'none', 'corridor', '20x15', 'guard', [0, 0, 0, 0], 0.5, 'clean', 'ghost', 'Running is loud, so move the stick gently to sneak.'],
    ['Skeletons in the Closet', 'safe', 'none', 'ring', '20x16', 'guard*2', [0, 0, 0, 0], 0.6, 'ghost', 'loot', 'Step into a locker and wait until the guard has passed.'],
    ['Sweet Dreams', 'safe', 'none', 'rooms', '20x16', 'guard*3', [0, 0, 0, 0], 0.4, 'nohit', 'loot', 'Sneak up behind a guard and press the button to put him to sleep.'],
    ['Under Lock and Key', 'safe', 'none', 'wings', '22x15', 'guard*2', [0, 0, 0, 0], 0.5, 'clean', 'fast', 'Hold the button to pick a lock, or find the keycard that opens them all.'],
    ['New Cop in Town', 'safe', 'none', 'hall', '21x16', 'cop guard', [0, 0, 0, 0], 0.5, 'quiet', 'nohit', 'A police officer calls for backup if he keeps you in sight for too long.'],
    ['Payday', 'safe', 'vip', 'rooms', '21x16', 'guard*2', [0, 0, 0, 0], 0.5, 'loot', 'fast', 'Throw a coin and the guards will go and look.'],
    ['Lights Out', 'safe', 'none', 'maze', '22x17', 'guard*2 cop', [0, 0, 0, 0], 1, 'ghost', 'clean', 'It is hard to see you in the dark, so switch off the lights.'],
    ['The Back Room', 'safe', 'none', 'tower', '17x22', 'cop guard*3', [0, 0, 0, 0], 0.65, 'quiet', 'loot'],
    ['Brick Wall', 'safe', 'none', 'court', '22x17', 'sarge guard*2', [0, 0, 0, 0], 0.6, 'nohit', 'fast', 'When the sergeant charges, step aside and let him hit the wall.'],

    // 2. Old Money: mansions. Dogs, vents, glass, three things to steal, perfect cracking.
    ['Beware of the Dog', 'safe', 'none', 'rooms', '22x16', 'dog', [0, 0, 0, 0], 0.5, 'nohit', 'loot', 'Dogs follow your trail, so keep moving or hide.'],
    ['Dinner Is Served', 'safe', 'k9', 'court', '23x17', 'dog*2 guard', [0, 0, 0, 0], 0.5, 'ghost', 'clean', 'Throw a steak and the dogs forget all about you.'],
    ['Something in the Walls', 'safe', 'none', 'maze', '22x17', 'cop guard*2', [0, 0, 0, 0], 0.7, 'ghost', 'fast', 'Vents connect two distant rooms, and only you fit inside.'],
    ['Walking on Glass', 'artifacts', 'skeleton', 'wings', '24x16', 'guard*2', [0, 0, 0, 0], 0.4, 'quiet', 'loot', 'Take all three treasures, and never run over broken glass.'],
    ['Safe Cracker', 'safe', 'none', 'ring', '23x18', 'cop dog guard', [0, 0, 0, 0], 0.7, 'fast', 'nohit', 'Release the button while the needle is in the gold zone to work faster.'],
    ['The Long Gallery', 'artifacts', 'none', 'corridor', '25x16', 'cop guard*2', [0, 0, 0, 0], 0.75, 'clean', 'nogadget'],
    ['House Party', 'safe', 'vip', 'hall', '23x18', 'cop*2 guard', [0, 0, 0, 0], 0.8, 'loot', 'quiet', 'Some side rooms are locked, and that is where the best loot is.'],
    ['Heirlooms', 'artifacts', 'none', 'tower', '18x24', 'dog guard*2 cop', [0, 0, 0, 0], 0.5, 'ghost', 'fast'],
    ['The Whole Family Is Home', 'safe', 'none', 'rooms', '26x19', 'cop dog cop guard*2', [0, 0, 0, 0], 0.7, 'nohit', 'loot'],
    ['Mother of Wolves', 'safe', 'none', 'court', '25x19', 'handler dog guard*2', [0, 0, 0, 0], 0.5, 'nohit', 'fast', 'She whistles for a new dog again and again, so do not stay long.'],

    // 3. Night at the Museum. Cameras, lasers, detectives, picking pockets.
    ['Smile for the Camera', 'artifacts', 'none', 'hall', '23x17', 'guard', [2, 0, 0, 0], 0.6, 'quiet', 'fast', 'Cameras sweep from side to side, so cross when they look away.'],
    ['Red Lines', 'safe', 'none', 'corridor', '24x17', 'guard*2', [0, 3, 0, 0], 0.5, 'quiet', 'nohit', 'Wait for the laser to blink off and walk through.'],
    ['Power Cut', 'artifacts', 'lockdown', 'rooms', '24x18', 'guard cop', [3, 2, 0, 0], 0.6, 'clean', 'quiet', 'An EMP charge blinds every camera and laser around you.'],
    ['Nowhere to Hide', 'safe', 'none', 'maze', '24x18', 'detective guard', [0, 0, 0, 0], 0.5, 'nohit', 'fast', 'A detective looks inside lockers, so do not stay in one for long.'],
    ['Sticky Fingers', 'pickpocket', 'none', 'ring', '23x18', 'guard*2', [0, 0, 0, 0], 0.6, 'clean', 'quiet', 'One guard carries the vault key, so take it from behind.'],
    ['Gallery Opening', 'artifacts', 'vip', 'court', '26x19', 'cop*2 guard', [2, 0, 0, 0], 0.9, 'loot', 'nohit'],
    ['Night of the Mummy', 'safe', 'blackout', 'tower', '19x24', 'guard*3', [0, 2, 0, 0], 0, 'ghost', 'fast', 'In a blackout your ears see further than your eyes.'],
    ['The Curator\'s Key', 'pickpocket', 'none', 'wings', '27x18', 'cop detective guard*2', [1, 1, 0, 0], 0.6, 'nohit', 'loot'],
    ['Pharaoh\'s Curse', 'artifacts', 'none', 'rooms', '27x20', 'detective cop dog guard', [2, 2, 0, 0], 0.7, 'nohit', 'nogadget'],
    ['Crazy Like a Fox', 'artifacts', 'none', 'court', '26x19', 'fox cop guard*2', [1, 2, 0, 0], 0.7, 'nohit', 'fast', 'The Fox checks every hiding spot and turns the lights back on.'],

    // 4. High Stakes: casinos. Drones and heavy loot.
    ['Eye in the Sky', 'safe', 'none', 'hall', '25x18', 'drone guard', [0, 0, 0, 0], 0.5, 'ghost', 'loot', 'Drones fly over furniture, but a wall still blocks their view.'],
    ['Lady Luck', 'heavy', 'skeleton', 'corridor', '24x17', 'guard*3', [0, 0, 0, 0], 0.5, 'quiet', 'nohit', 'The statue slows you down, and you can put it down at any time.'],
    ['All Bets Are Off', 'safe', 'blackout', 'maze', '25x18', 'cop*2 guard*2 detective', [0, 0, 0, 0], 0, 'ghost', 'fast'],
    ['Happy Hour', 'artifacts', 'vip', 'court', '26x18', 'guard*3', [0, 0, 0, 0], 1, 'loot', 'clean'],
    ['Skeleton Key', 'safe', 'lockdown', 'wings', '27x18', 'cop guard*2', [3, 3, 0, 0], 0.6, 'fast', 'quiet', 'A skeleton key opens any lock or finishes a job at once.'],
    ['The Dealer\'s Pocket', 'pickpocket', 'none', 'rooms', '26x19', 'cop*2 guard*2', [1, 0, 0, 0], 0.7, 'clean', 'ghost'],
    ['Against the Clock', 'safe', 'timer', 'tower', '19x25', 'cop guard*2 dog', [0, 1, 0, 0], 0.5, 'fast', 'nohit', 'The police are on their way, so be gone before they arrive.'],
    ['Golden Elephant', 'heavy', 'none', 'ring', '27x20', 'cop drone guard*2', [0, 2, 0, 0], 0.6, 'nohit', 'nogadget'],
    ['House Always Wins', 'artifacts', 'none', 'hall', '28x20', 'cop detective drone guard*2', [2, 2, 0, 0], 0.8, 'quiet', 'loot'],
    ['An Old Friend', 'safe', 'none', 'court', '27x20', 'kane cop guard*2', [1, 0, 0, 0], 0.5, 'nohit', 'fast', 'Inspector Kane always has a feeling where you are, so keep moving.'],

    // 5. Jailbreak. Friends to rescue, riot shields.
    ['Phone a Friend', 'rescue', 'none', 'corridor', '25x18', 'cop guard*2', [0, 0, 0, 0], 0.5, 'nohit', 'quiet', 'Open the cell and lead your friend to the van, because guards see him too.'],
    ['The Warden\'s Bust', 'heavy', 'none', 'court', '26x19', 'cop*2 guard*2', [0, 0, 0, 0], 0.6, 'fast', 'loot'],
    ['Shield Wall', 'safe', 'none', 'ring', '25x19', 'riot guard*2', [0, 0, 0, 0], 0.6, 'clean', 'nohit', 'A riot shield stops everything from the front, so go round it.'],
    ['Visiting Hours', 'rescue', 'skeleton', 'hall', '25x18', 'riot guard*2', [1, 0, 0, 0], 0.4, 'loot', 'fast'],
    ['Smoke and Mirrors', 'artifacts', 'none', 'wings', '27x19', 'cop riot cop guard', [0, 0, 0, 0], 0.7, 'nohit', 'clean', 'A hologram sends guards running after a thief who is not there.'],
    ['Big Brother', 'safe', 'lockdown', 'maze', '27x20', 'cop guard*2', [4, 3, 0, 0], 0.7, 'nohit', 'loot'],
    ['Movie Night', 'rescue', 'blackout', 'rooms', '26x20', 'cop guard*3', [0, 0, 0, 0], 0, 'ghost', 'fast'],
    ['Keys to the Kingdom', 'pickpocket', 'k9', 'tower', '20x25', 'cop dog*2 riot', [0, 1, 0, 0], 0.6, 'nohit', 'clean'],
    ['Maximum Security', 'rescue', 'none', 'maze', '29x21', 'riot cop detective dog guard', [2, 2, 0, 0], 0.7, 'clean', 'nogadget'],
    ['Man of Steel', 'rescue', 'none', 'court', '28x20', 'commander riot cop guard', [0, 1, 0, 0], 0.6, 'nohit', 'fast', 'When the commander throws a flashbang, get away from it.'],

    // 6. The Big Vault: banks. Hacking, SWAT, the drill.
    ['Password Is Password', 'hack', 'none', 'corridor', '26x18', 'cop guard*2', [0, 0, 0, 0], 0.6, 'quiet', 'loot', 'The vault stays sealed until you hack every terminal.'],
    ['Heavy Armour', 'safe', 'none', 'rooms', '26x19', 'swat cop guard*2', [0, 0, 0, 0], 0.5, 'nohit', 'ghost', 'SWAT officers shoot on sight, so dash aside when they take aim.'],
    ['This Might Get Loud', 'drill', 'none', 'ring', '26x20', 'cop guard*2', [0, 0, 0, 0], 0.5, 'nohit', 'loot', 'The drill works by itself, but it is noisy and sometimes jams.'],
    ['Lunch Break', 'hack', 'skeleton', 'maze', '27x20', 'swat guard cop', [1, 0, 0, 0], 0.4, 'fast', 'clean'],
    ['Bankers\' Hours', 'artifacts', 'timer', 'wings', '28x19', 'cop*2 guard drone', [0, 2, 0, 0], 0.6, 'fast', 'nohit'],
    ['Safe Deposit', 'drill', 'vip', 'hall', '28x20', 'riot cop*2', [1, 0, 0, 0], 0.7, 'loot', 'nogadget'],
    ['Now You See Me', 'pickpocket', 'none', 'court', '28x20', 'cop swat detective guard', [2, 0, 0, 0], 0.9, 'nohit', 'fast', 'Vanish Spray makes you invisible for a few seconds, even while running.'],
    ['Firewall', 'hack', 'lockdown', 'tower', '20x26', 'cop drone guard*2', [3, 4, 0, 0], 0.6, 'quiet', 'nohit'],
    ['The Perfect Plan', 'drill', 'none', 'rooms', '30x21', 'swat riot guard', [2, 2, 0, 0], 0.7, 'loot', 'clean'],
    ['The Machine', 'hack', 'none', 'ring', '29x21', 'overseer swat cop guard', [1, 1, 0, 0], 0.6, 'nohit', 'fast', 'The Overseer scans all around itself, but an EMP charge stops it.'],

    // 7. Dark Water: the harbor. Snipers and searchlights.
    ['Lighthouse', 'safe', 'none', 'hall', '27x19', 'cop*2 guard*2', [0, 0, 2, 0], 0.3, 'quiet', 'ghost', 'Searchlights shine over walls, so slip in behind them.'],
    ['Message in a Bottle', 'artifacts', 'none', 'corridor', '28x19', 'sniper cop*2 guard', [0, 0, 0, 0], 0.5, 'nohit', 'fast', 'A sniper never moves, so watch his beam and cross behind it.'],
    ['Dead Weight', 'heavy', 'none', 'court', '28x20', 'cop*2 riot guard', [0, 0, 1, 0], 0.4, 'nohit', 'loot'],
    ['Shore Leave', 'safe', 'vip', 'wings', '28x19', 'swat*2 cop guard', [0, 0, 0, 0], 0.5, 'loot', 'fast'],
    ['Smugglers\' Run', 'rescue', 'blackout', 'maze', '28x21', 'cop*2 guard*3 dog', [0, 0, 2, 0], 0, 'quiet', 'nohit'],
    ['Crossfire', 'drill', 'none', 'hall', '29x21', 'sniper*2 cop*2 guard', [0, 0, 0, 0], 0.5, 'nohit', 'loot'],
    ['Low Tide', 'pickpocket', 'skeleton', 'ring', '28x20', 'cop*2 sniper guard', [0, 2, 1, 0], 0.3, 'clean', 'fast'],
    ['Container City', 'heavy', 'k9', 'maze', '30x21', 'swat dog*2 cop', [1, 0, 0, 0], 0.5, 'quiet', 'nogadget'],
    ['The Last Boat', 'drill', 'timer', 'tower', '21x26', 'riot sniper cop', [1, 1, 1, 0], 0.5, 'fast', 'nohit'],
    ['All Eyes on You', 'heavy', 'none', 'court', '30x21', 'director swat guard', [4, 0, 1, 0], 0.5, 'nohit', 'fast', 'The Director sees through every camera, so avoid them or knock them out.'],

    // 8. Bright Future: labs. Robots and pressure plates.
    ['Out of Office', 'hack', 'none', 'rooms', '27x20', 'robot cop guard', [0, 0, 0, 0], 0.4, 'quiet', 'loot', 'Robots see in the dark, but an EMP charge switches them off.'],
    ['Watch Your Step', 'safe', 'none', 'corridor', '29x19', 'cop*2 guard detective', [0, 0, 0, 6], 0.5, 'clean', 'quiet', 'Pressure plates click loudly unless you sneak over them.'],
    ['Test Subject', 'rescue', 'none', 'wings', '29x20', 'robot cop*2 guard', [2, 0, 0, 3], 0.6, 'nohit', 'fast'],
    ['Science Fair', 'artifacts', 'vip', 'hall', '28x20', 'cop*2 detective guard', [0, 3, 0, 0], 0.9, 'loot', 'ghost'],
    ['System Failure', 'hack', 'blackout', 'maze', '30x21', 'robot*2 cop guard*2', [0, 0, 0, 4], 0, 'nohit', 'fast'],
    ['Fragile Cargo', 'heavy', 'none', 'ring', '30x22', 'swat robot cop', [0, 3, 0, 4], 0.6, 'quiet', 'clean'],
    ['Coffee Machine', 'pickpocket', 'skeleton', 'court', '28x20', 'detective drone cop', [2, 0, 0, 3], 0.5, 'nogadget', 'loot'],
    ['Zero Gravity', 'artifacts', 'none', 'tower', '21x27', 'swat drone*2 cop guard', [1, 2, 1, 2], 0.6, 'ghost', 'nohit'],
    ['Prototype', 'drill', 'lockdown', 'rooms', '32x23', 'robot swat cop', [4, 4, 0, 3], 0.7, 'nohit', 'quiet'],
    ['Wolf and Machine', 'hack', 'none', 'court', '31x22', 'handler overseer cop guard', [1, 1, 0, 2], 0.5, 'nohit', 'fast', 'Steak for her dogs, an EMP charge for the machine.'],

    // 9. Into the Lion's Den: police headquarters. Everything combined.
    ['Men in Black', 'artifacts', 'none', 'corridor', '28x20', 'fbi*2 guard', [0, 0, 0, 0], 0.4, 'ghost', 'loot', 'FBI agents see just as well in the dark, so use walls and not shadows.'],
    ['Chain of Command', 'safe', 'none', 'hall', '29x20', 'captain cop*2 guard*2', [0, 0, 0, 0], 0.6, 'nohit', 'fast', 'Everyone near the captain is sharper, so put him to sleep first.'],
    ['Inside Job', 'pickpocket', 'none', 'maze', '30x21', 'captain fbi cop guard', [2, 0, 0, 0], 0.6, 'quiet', 'clean'],
    ['Donut Day', 'drill', 'vip', 'rooms', '29x21', 'cop*3', [0, 0, 0, 0], 0.7, 'loot', 'nohit'],
    ['Nobody Was Here', 'hack', 'none', 'wings', '31x21', 'swat detective cop guard', [2, 2, 0, 3], 0.6, 'quiet', 'nogadget'],
    ['Witness Protection', 'rescue', 'none', 'tower', '21x27', 'fbi riot sniper cop', [0, 2, 0, 2], 0.5, 'nohit', 'fast'],
    ['Bad Dog', 'heavy', 'k9', 'court', '30x21', 'cop dog*4', [0, 0, 0, 0], 0.5, 'quiet', 'loot'],
    ['Cold Case', 'artifacts', 'blackout', 'maze', '32x23', 'captain robot cop detective guard', [0, 0, 2, 3], 0, 'fast', 'nohit'],
    ['Lion\'s Den', 'hack', 'lockdown', 'ring', '33x24', 'fbi captain swat robot dog cop', [4, 4, 0, 3], 0.7, 'nohit', 'nogadget'],
    ['Good Cop, Bad Cop', 'safe', 'none', 'hall', '32x23', 'fox director cop*2', [4, 1, 0, 0], 0.7, 'nohit', 'fast', 'He checks the lockers and he watches the cameras, so trust neither.'],

    // 10. The Midnight Diamond: the Federal Reserve. The hardest of everything.
    ['Knock Knock', 'drill', 'none', 'court', '30x21', 'fbi cop guard', [1, 0, 1, 0], 0.6, 'nohit', 'loot'],
    ['Paper Trail', 'hack', 'none', 'corridor', '32x22', 'captain robot swat cop', [2, 3, 0, 3], 0.6, 'nohit', 'fast'],
    ['Worth Its Weight', 'heavy', 'lockdown', 'wings', '32x22', 'swat fbi sniper cop', [4, 4, 0, 0], 0.6, 'nohit', 'nogadget'],
    ['Midnight Snack', 'artifacts', 'skeleton', 'rooms', '30x22', 'fbi*2 robot cop', [2, 2, 0, 4], 0.4, 'nohit', 'loot'],
    ['Ghost in the System', 'hack', 'blackout', 'tower', '22x27', 'robot fbi cop', [0, 2, 1, 2], 0, 'quiet', 'nohit'],
    ['No One Left Behind', 'rescue', 'none', 'ring', '33x24', 'captain swat riot dog*2 cop', [3, 2, 0, 3], 0.6, 'clean', 'fast'],
    ['Loose Change', 'pickpocket', 'vip', 'hall', '31x22', 'captain cop*2 detective fbi', [2, 0, 1, 0], 0.8, 'loot', 'quiet'],
    ['Minute to Midnight', 'safe', 'timer', 'maze', '32x23', 'fbi swat robot cop*2 captain', [2, 3, 0, 3], 0.6, 'fast', 'nohit'],
    ['One Last Rehearsal', 'drill', 'none', 'rooms', '34x25', 'captain fbi swat robot', [3, 3, 1, 4], 0.7, 'loot', 'nohit'],
    ['The Midnight Diamond', 'hack', 'none', 'court', '34x26', 'kane fbi swat robot', [3, 4, 1, 3], 0.6, 'nohit', 'fast', 'Kane has waited years for this night, so make it count.'],
];

const SEEDS: number[] = [
    10023, 20107, 30036, 40020, 50081, 60037, 70083, 80050, 90087, 100011,
    110064, 120008, 130049, 140024, 150092, 160060, 170101, 180010, 190059, 200071,
    210110, 220055, 230092, 240052, 250108, 260050, 270086, 280096, 290083, 300102,
    310054, 320057, 330085, 340071, 350012, 360088, 370013, 380081, 390003, 400040,
    410067, 420033, 430028, 440070, 450104, 460070, 470098, 480066, 490140, 500054,
    510040, 520039, 530107, 540089, 550087, 560020, 570040, 580019, 590027, 600085,
    610128, 620058, 630033, 640104, 650055, 660063, 670080, 680057, 690127, 700120,
    710031, 720034, 730012, 740058, 750101, 760018, 770061, 780026, 790141, 800019,
    810039, 820007, 830022, 840045, 850050, 860085, 870088, 880094, 890068, 900008,
    910025, 920114, 930061, 940079, 950127, 960093, 970071, 980141, 990060, 1000104,
];
const PARS: number[] = [
    30, 35, 35, 40, 40, 40, 40, 45, 50, 40,
    40, 45, 45, 45, 40, 45, 45, 55, 50, 50,
    40, 45, 50, 45, 45, 55, 50, 60, 65, 60,
    45, 40, 50, 50, 55, 55, 50, 50, 65, 50,
    50, 50, 40, 50, 60, 60, 55, 60, 65, 55,
    55, 50, 85, 60, 65, 90, 60, 70, 95, 65,
    55, 60, 55, 55, 65, 95, 60, 60, 90, 60,
    60, 50, 55, 60, 65, 50, 60, 65, 110, 75,
    55, 55, 65, 95, 75, 65, 60, 65, 80, 65,
    100, 80, 65, 65, 85, 60, 70, 70, 110, 100,
];

const crew = (s: string) => { const out: EnemyId[] = []; for (const p of s.split(' ')) { const [id, n] = p.split('*'); for (let i = 0; i < (n ? +n : 1); i++) out.push(id as EnemyId); } return out; };

export const LEVELS: LevelDef[] = ROWS.map((q, i) => {
    const ch = CHAPTERS[Math.floor(i / 10)], [w, h] = q[4].split('x'), k = q[6];
    const d: LevelDef = {
        id: i + 1, chapter: ch.id, name: q[0], theme: ch.theme, objective: q[1], mod: q[2], seed: SEEDS[i] || (i + 1) * 10000, plan: q[3], w: +w, h: +h, roster: crew(q[5]),
        cams: k[0], lasers: k[1], spots: k[2], plates: k[3], lit: q[7], par: PARS[i] || 70, goals: [q[8], q[9]],
    };
    if (q[10]) d.tip = q[10];
    return d;
});
export const levelById = (id: number): LevelDef => LEVELS[id - 1];
