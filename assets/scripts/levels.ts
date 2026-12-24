// The 100 campaign levels. Each row has one idea; the seed and the target time of a row live in SEEDS and PARS,
// which tests/levelcheck.ts can fill in ("search write"). Those here were then picked by bots for a fair difficulty curve.
import { CHAPTERS, EnemyId, LevelDef, ModId, Objective, Plan, StarGoal } from './data';

// name, objective, modifier, plan, size, roster (closest to the vault first), [cameras, lasers, searchlights, plates], share of lit rooms, two goals, tip
type Row = [string, Objective, ModId, Plan, string, string, [number, number, number, number], number, StarGoal, StarGoal, string?];

const ROWS: Row[] = [
    // 1. Small Time: pawn shops. Basics one at a time, and three kinds of jobs.
    ['First Night Out', 'safe', 'none', 'rooms', '18x14', 'guard', [0, 0, 0, 0], 0.3, 'nohit', 'loot', 'Hold the button at the safe until it opens, then run back to the van.'],
    ['Quiet Feet', 'safe', 'none', 'corridor', '20x15', 'guard', [0, 0, 0, 0], 0.5, 'ghost', 'fast', 'Running is loud. Move the stick gently, or hold Shift, to sneak.'],
    ['Three Little Things', 'artifacts', 'none', 'ring', '20x16', 'guard', [0, 0, 0, 0], 0.4, 'loot', 'clean', 'Take all three treasures, in any order, then get back to the van.'],
    ['Skeletons in the Closet', 'safe', 'none', 'rooms', '20x16', 'guard*2', [0, 0, 0, 0], 0.6, 'ghost', 'loot', 'Press the button at a locker to hide until the danger has passed.'],
    ['Sweet Dreams', 'safe', 'none', 'corridor', '21x16', 'guard*3', [0, 0, 0, 0], 0.4, 'fast', 'loot', 'Sneak up behind a guard and press the button to put them to sleep.'],
    ['Under Lock and Key', 'artifacts', 'none', 'wings', '22x16', 'guard*2', [0, 0, 0, 0], 0.5, 'clean', 'ghost', 'Hold the button to pick a lock, or find the keycard that opens them all.'],
    ['Lights Out', 'safe', 'none', 'maze', '21x16', 'guard*3', [0, 0, 0, 0], 1, 'ghost', 'nogadget', 'Switch off the lights. Guards cannot see as far in the dark.'],
    ['New Cop in Town', 'safe', 'none', 'tower', '17x22', 'cop guard*2', [0, 0, 0, 0], 0.5, 'quiet', 'loot', 'Stay in sight of a cop too long and they will radio for backup.'],
    ['Sticky Fingers', 'pickpocket', 'none', 'ring', '21x17', 'guard*2', [0, 0, 0, 0], 0.4, 'clean', 'fast', 'Press the button behind the key holder to steal the vault key.'],
    ['Brick Wall', 'safe', 'none', 'court', '22x17', 'sarge guard*2', [0, 0, 0, 0], 0.6, 'nohit', 'nogadget', 'Step aside when the sergeant charges and let the wall do the work.'],

    // 2. Old Money: mansions. Coins, dogs, vents, heavy things, glass, perfect cracking, darts.
    ['House Party', 'artifacts', 'vip', 'hall', '22x17', 'guard*3', [0, 0, 0, 0], 0.8, 'loot', 'clean', 'Throw a coin and nearby guards will go and look.'],
    ['Dinner Is Served', 'safe', 'k9', 'court', '22x17', 'dog guard', [0, 0, 0, 0], 0.5, 'ghost', 'fast', 'Dogs follow your scent. Throw a steak and they forget all about you.'],
    ['Something in the Walls', 'safe', 'none', 'maze', '22x17', 'cop guard dog', [0, 0, 0, 0], 0.7, 'clean', 'fast', 'Vents connect two distant rooms, and only you fit inside.'],
    ['Grandma\'s Statue', 'heavy', 'skeleton', 'corridor', '23x16', 'guard*2', [0, 0, 0, 0], 0.4, 'fast', 'nogadget', 'The statue slows you down. Press the button to put it down or lift it.'],
    ['Walking on Glass', 'artifacts', 'none', 'wings', '24x16', 'cop guard*2', [0, 0, 0, 0], 0.5, 'ghost', 'loot', 'Broken glass is very loud under running feet, so sneak across it.'],
    ['Safe Cracker', 'safe', 'none', 'ring', '23x18', 'cop dog guard', [0, 0, 0, 0], 0.7, 'fast', 'clean', 'Let go of the button in the gold zone to crack the safe faster.'],
    ['The Butler Did It', 'pickpocket', 'none', 'rooms', '24x17', 'cop*2 guard', [0, 0, 0, 0], 0.6, 'loot', 'quiet', 'Drop the key holder with a sleep dart from afar and the key is yours.'],
    ['Heirlooms', 'artifacts', 'none', 'tower', '18x24', 'dog cop guard*2', [0, 0, 0, 0], 0.5, 'loot', 'nogadget', 'Locked side rooms hide the best loot.'],
    ['The Whole Family Is Home', 'safe', 'none', 'rooms', '26x19', 'cop dog cop guard*2', [0, 0, 0, 0], 0.7, 'nohit', 'quiet'],
    ['Mother of Wolves', 'safe', 'none', 'court', '25x19', 'handler dog guard*2', [0, 0, 0, 0], 0.5, 'clean', 'fast', 'Steal her whistle from behind, or she will keep calling new dogs.'],

    // 3. Night at the Museum. Cameras, lasers, detectives.
    ['Smile for the Camera', 'artifacts', 'none', 'hall', '23x17', 'guard', [2, 0, 0, 0], 0.6, 'quiet', 'fast', 'Cameras sweep from side to side, so cross when they look away.'],
    ['Red Lines', 'safe', 'none', 'corridor', '24x17', 'guard*2', [0, 3, 0, 0], 0.5, 'quiet', 'nogadget', 'Wait until the laser goes out, then walk through.'],
    ['Power Cut', 'artifacts', 'lockdown', 'rooms', '24x18', 'guard cop', [3, 2, 0, 0], 0.6, 'loot', 'quiet', 'An EMP charge switches off lasers and nearby cameras for a while.'],
    ['Nowhere to Hide', 'safe', 'none', 'maze', '24x18', 'detective guard', [0, 0, 0, 0], 0.5, 'ghost', 'fast', 'Detectives look inside lockers, so do not stay in one for long.'],
    ['Heavy Is the Crown', 'heavy', 'none', 'ring', '24x18', 'cop guard*2', [0, 2, 0, 0], 0.6, 'quiet', 'clean', 'You cannot dash with a heavy load, so time the lasers well.'],
    ['Gallery Opening', 'artifacts', 'vip', 'court', '26x19', 'cop*2 guard', [2, 0, 0, 0], 0.9, 'loot', 'nohit'],
    ['Night of the Mummy', 'safe', 'blackout', 'tower', '19x24', 'guard*3', [0, 2, 0, 0], 0, 'ghost', 'nogadget', 'In a blackout everything is dark, so you are harder to see too.'],
    ['The Curator\'s Key', 'pickpocket', 'none', 'wings', '27x18', 'cop detective guard*2', [1, 1, 0, 0], 0.6, 'clean', 'quiet'],
    ['Pharaoh\'s Curse', 'safe', 'none', 'rooms', '27x20', 'detective cop dog guard', [2, 2, 0, 0], 0.7, 'quiet', 'nogadget'],
    ['Crazy Like a Fox', 'artifacts', 'none', 'court', '26x19', 'fox cop guard*2', [1, 2, 0, 0], 0.7, 'nohit', 'clean', 'The Fox searches lockers. Steal the magnifying glass from behind.'],

    // 4. High Stakes: casinos. Drones and Inspector Kane.
    ['Eye in the Sky', 'safe', 'none', 'hall', '25x18', 'drone guard', [0, 0, 0, 0], 0.5, 'ghost', 'loot', 'Drones fly over furniture, but they cannot see through walls.'],
    ['Lady Luck', 'heavy', 'skeleton', 'corridor', '24x17', 'guard*3', [0, 0, 0, 0], 0.5, 'nogadget', 'fast'],
    ['All Bets Are Off', 'safe', 'blackout', 'maze', '25x18', 'cop*2 guard*2 detective', [0, 0, 0, 0], 0, 'ghost', 'clean'],
    ['Happy Hour', 'artifacts', 'vip', 'court', '26x18', 'guard*3', [0, 0, 0, 0], 1, 'loot', 'fast'],
    ['Skeleton Key', 'safe', 'lockdown', 'wings', '27x18', 'cop guard*2', [3, 3, 0, 0], 0.6, 'quiet', 'fast', 'A skeleton key opens a lock or finishes a job at once.'],
    ['The Dealer\'s Pocket', 'pickpocket', 'none', 'rooms', '26x19', 'cop*2 guard*2', [1, 0, 0, 0], 0.7, 'clean', 'ghost'],
    ['Against the Clock', 'safe', 'timer', 'tower', '19x25', 'cop guard*2 dog', [0, 1, 0, 0], 0.5, 'fast', 'nohit', 'The police arrive after 100 seconds, so be gone by then.'],
    ['Golden Elephant', 'heavy', 'none', 'ring', '27x20', 'cop drone guard*2', [0, 2, 0, 0], 0.6, 'quiet', 'nogadget'],
    ['House Always Wins', 'artifacts', 'none', 'hall', '28x20', 'cop detective drone guard*2', [2, 2, 0, 0], 0.8, 'loot', 'quiet'],
    ['An Old Friend', 'safe', 'none', 'court', '27x20', 'kane cop guard*2', [1, 0, 0, 0], 0.5, 'fast', 'clean', 'Kane senses roughly where you are, so never stay in one place long.'],

    // 5. Jailbreak. Friends to rescue, riot shields.
    ['Phone a Friend', 'rescue', 'none', 'corridor', '25x18', 'cop guard*2', [0, 0, 0, 0], 0.5, 'quiet', 'clean', 'Hold the button at the cell, then lead your friend back to the van.'],
    ['The Warden\'s Bust', 'heavy', 'none', 'court', '26x19', 'cop*2 guard*2', [0, 0, 0, 0], 0.6, 'loot', 'fast'],
    ['Shield Wall', 'safe', 'none', 'ring', '25x19', 'riot guard*2', [0, 0, 0, 0], 0.6, 'clean', 'nogadget', 'Riot shields block darts and takedowns, so go round to the back.'],
    ['Visiting Hours', 'rescue', 'skeleton', 'hall', '25x18', 'riot guard*2', [1, 0, 0, 0], 0.4, 'loot', 'quiet'],
    ['Smoke and Mirrors', 'artifacts', 'none', 'wings', '27x19', 'cop riot cop guard', [0, 0, 0, 0], 0.7, 'quiet', 'clean', 'Guards chase a hologram for 6 seconds. Use the time well.'],
    ['Big Brother', 'safe', 'lockdown', 'maze', '27x20', 'cop guard*2', [4, 3, 0, 0], 0.7, 'loot', 'nohit'],
    ['Movie Night', 'rescue', 'blackout', 'rooms', '26x20', 'cop guard*3', [0, 0, 0, 0], 0, 'ghost', 'fast'],
    ['Keys to the Kingdom', 'pickpocket', 'k9', 'tower', '20x25', 'cop dog*2 riot', [0, 1, 0, 0], 0.6, 'clean', 'nohit'],
    ['Maximum Security', 'rescue', 'none', 'maze', '29x21', 'riot cop detective dog guard', [2, 2, 0, 0], 0.7, 'clean', 'nogadget'],
    ['Man of Steel', 'rescue', 'none', 'court', '28x20', 'commander riot cop guard', [0, 1, 0, 0], 0.6, 'fast', 'nohit', 'Turn away from a flashbang, or it will blind you for longer.'],

    // 6. The Big Vault: banks. Hacking, SWAT, the drill.
    ['Password Is Password', 'hack', 'none', 'corridor', '26x18', 'cop guard*2', [0, 0, 0, 0], 0.6, 'quiet', 'loot', 'The vault stays sealed until you hack every terminal.'],
    ['Heavy Armour', 'safe', 'none', 'rooms', '26x19', 'swat cop guard*2', [0, 0, 0, 0], 0.5, 'clean', 'nohit', 'SWAT officers fire on sight. Dash when they take aim.'],
    ['This Might Get Loud', 'drill', 'none', 'ring', '26x20', 'cop guard*2', [0, 0, 0, 0], 0.5, 'loot', 'nogadget', 'The drill runs by itself, but it is noisy and can jam. Hold to fix it.'],
    ['Lunch Break', 'hack', 'skeleton', 'maze', '27x20', 'swat guard cop', [1, 0, 0, 0], 0.4, 'fast', 'clean'],
    ['Bankers\' Hours', 'artifacts', 'timer', 'wings', '28x19', 'cop*2 guard drone', [0, 2, 0, 0], 0.6, 'fast', 'loot'],
    ['Safe Deposit', 'drill', 'vip', 'hall', '28x20', 'riot cop*2', [1, 0, 0, 0], 0.7, 'loot', 'nogadget'],
    ['Now You See Me', 'pickpocket', 'none', 'court', '28x20', 'cop swat detective guard', [2, 0, 0, 0], 0.9, 'quiet', 'fast', 'Vanish Spray hides you for 4 seconds, even while you run.'],
    ['Firewall', 'hack', 'lockdown', 'tower', '20x26', 'cop drone guard*2', [3, 4, 0, 0], 0.6, 'quiet', 'nogadget'],
    ['The Perfect Plan', 'drill', 'none', 'rooms', '30x21', 'swat riot guard', [2, 2, 0, 0], 0.7, 'loot', 'clean'],
    ['The Machine', 'hack', 'none', 'ring', '29x21', 'overseer swat cop guard', [1, 1, 0, 0], 0.6, 'fast', 'nohit', 'The Overseer scans all around itself, but an EMP charge stops it.'],

    // 7. Dark Water: the harbor. Snipers and searchlights.
    ['Lighthouse', 'safe', 'none', 'hall', '27x19', 'cop*2 guard*2', [0, 0, 2, 0], 0.3, 'quiet', 'ghost', 'Searchlights shine over walls, so slip through behind them.'],
    ['Message in a Bottle', 'artifacts', 'none', 'corridor', '28x19', 'sniper cop*2 guard', [0, 0, 0, 0], 0.5, 'nohit', 'clean', 'Snipers never move. Cross behind the beam, or sneak up from the back.'],
    ['Dead Weight', 'heavy', 'none', 'court', '28x20', 'cop*2 riot guard', [0, 0, 1, 0], 0.4, 'loot', 'nogadget'],
    ['Shore Leave', 'safe', 'vip', 'wings', '28x19', 'swat*2 cop guard', [0, 0, 0, 0], 0.5, 'fast', 'loot'],
    ['Smugglers\' Run', 'rescue', 'blackout', 'maze', '28x21', 'cop*2 guard*3 dog', [0, 0, 2, 0], 0, 'quiet', 'nogadget'],
    ['Crossfire', 'drill', 'none', 'hall', '29x21', 'sniper*2 cop*2 guard', [0, 0, 0, 0], 0.5, 'clean', 'loot'],
    ['Low Tide', 'pickpocket', 'skeleton', 'ring', '28x20', 'cop*2 sniper guard', [0, 2, 1, 0], 0.3, 'fast', 'quiet'],
    ['Container City', 'heavy', 'k9', 'maze', '30x21', 'swat dog*2 cop', [1, 0, 0, 0], 0.5, 'quiet', 'nogadget'],
    ['The Last Boat', 'drill', 'timer', 'tower', '21x26', 'riot sniper cop', [1, 1, 1, 0], 0.5, 'fast', 'clean'],
    ['All Eyes on You', 'heavy', 'none', 'court', '30x21', 'director swat guard', [4, 0, 1, 0], 0.5, 'quiet', 'fast', 'The Director sees through every camera. Switch them off if you can.'],

    // 8. Bright Future: labs. Robots and pressure plates.
    ['Out of Office', 'hack', 'none', 'rooms', '27x20', 'robot cop guard', [0, 0, 0, 0], 0.4, 'quiet', 'loot', 'Robots see in the dark, but an EMP charge switches them off.'],
    ['Watch Your Step', 'safe', 'none', 'corridor', '29x19', 'cop*2 guard detective', [0, 0, 0, 6], 0.5, 'clean', 'quiet', 'Pressure plates click loudly unless you sneak over them.'],
    ['Test Subject', 'rescue', 'none', 'wings', '29x20', 'robot cop*2 guard', [2, 0, 0, 3], 0.6, 'fast', 'nogadget'],
    ['Science Fair', 'artifacts', 'vip', 'hall', '28x20', 'cop*2 detective guard', [0, 3, 0, 0], 0.9, 'loot', 'ghost'],
    ['System Failure', 'hack', 'blackout', 'maze', '30x21', 'robot*2 cop guard*2', [0, 0, 0, 4], 0, 'quiet', 'fast'],
    ['Fragile Cargo', 'heavy', 'none', 'ring', '30x22', 'swat robot cop', [0, 3, 0, 4], 0.6, 'clean', 'nogadget'],
    ['Coffee Machine', 'pickpocket', 'skeleton', 'court', '28x20', 'detective drone cop', [2, 0, 0, 3], 0.5, 'loot', 'quiet'],
    ['Zero Gravity', 'artifacts', 'none', 'tower', '21x27', 'swat drone*2 cop', [1, 2, 1, 2], 0.6, 'nohit', 'fast'],
    ['Prototype', 'drill', 'lockdown', 'rooms', '32x23', 'robot swat cop', [4, 4, 0, 3], 0.7, 'quiet', 'clean'],
    ['Wolf and Machine', 'hack', 'none', 'court', '31x22', 'handler overseer cop guard', [1, 1, 0, 2], 0.5, 'nohit', 'fast', 'Steak for the dogs, an EMP charge for the machine.'],

    // 9. Into the Lion's Den: police headquarters. Everything combined.
    ['Men in Black', 'artifacts', 'none', 'corridor', '28x20', 'fbi*2 guard', [0, 0, 0, 0], 0.4, 'ghost', 'loot', 'FBI agents see in the dark, so hide behind walls, not in shadows.'],
    ['Chain of Command', 'safe', 'none', 'hall', '29x20', 'captain cop*2 guard*2', [0, 0, 0, 0], 0.6, 'quiet', 'fast', 'Everyone near the captain is sharper, so put the captain to sleep first.'],
    ['Inside Job', 'pickpocket', 'none', 'maze', '30x21', 'captain fbi cop guard', [2, 0, 0, 0], 0.6, 'clean', 'nogadget'],
    ['Donut Day', 'drill', 'vip', 'rooms', '29x21', 'cop*3', [0, 0, 0, 0], 0.7, 'loot', 'nohit'],
    ['Nobody Was Here', 'hack', 'none', 'wings', '31x21', 'swat detective cop guard', [2, 2, 0, 3], 0.6, 'quiet', 'nogadget'],
    ['Witness Protection', 'rescue', 'none', 'tower', '21x27', 'fbi riot sniper cop', [0, 2, 0, 2], 0.5, 'fast', 'clean'],
    ['Bad Dog', 'heavy', 'k9', 'court', '30x21', 'cop dog*4', [0, 0, 0, 0], 0.5, 'loot', 'quiet'],
    ['Cold Case', 'artifacts', 'blackout', 'maze', '32x23', 'captain robot cop detective guard', [0, 0, 2, 3], 0, 'nohit', 'fast'],
    ['Lion\'s Den', 'hack', 'lockdown', 'ring', '33x24', 'fbi captain swat robot dog cop', [4, 4, 0, 3], 0.7, 'nogadget', 'clean'],
    ['Good Cop, Bad Cop', 'safe', 'none', 'hall', '32x23', 'fox director cop*2', [4, 1, 0, 0], 0.7, 'fast', 'quiet', 'One checks the lockers, the other watches the cameras. Trust neither.'],

    // 10. The Midnight Diamond: the Federal Reserve. The hardest of everything.
    ['Knock Knock', 'drill', 'none', 'court', '30x21', 'fbi riot cop guard', [1, 0, 1, 0], 0.6, 'loot', 'clean'],
    ['Paper Trail', 'hack', 'none', 'corridor', '32x22', 'captain robot swat cop*2', [2, 3, 0, 3], 0.6, 'nogadget', 'fast'],
    ['Worth Its Weight', 'heavy', 'lockdown', 'wings', '32x22', 'swat fbi sniper cop*2', [4, 4, 0, 0], 0.6, 'quiet', 'clean'],
    ['Midnight Snack', 'artifacts', 'skeleton', 'rooms', '30x22', 'fbi*2 robot cop guard', [2, 2, 0, 4], 0.4, 'loot', 'nogadget'],
    ['Ghost in the System', 'hack', 'blackout', 'tower', '22x27', 'robot fbi drone cop', [0, 2, 1, 2], 0, 'quiet', 'fast'],
    ['No One Left Behind', 'rescue', 'none', 'ring', '33x24', 'captain swat riot fbi dog*2 cop', [3, 2, 0, 3], 0.6, 'nohit', 'clean'],
    ['Loose Change', 'pickpocket', 'vip', 'hall', '31x22', 'captain fbi cop*2 detective', [2, 0, 1, 0], 0.8, 'loot', 'quiet'],
    ['Minute to Midnight', 'safe', 'timer', 'maze', '32x23', 'fbi swat robot cop*2 captain detective', [3, 4, 0, 3], 0.6, 'fast', 'clean'],
    ['One Last Rehearsal', 'drill', 'none', 'rooms', '34x25', 'captain fbi swat robot', [3, 3, 1, 4], 0.7, 'loot', 'nogadget'],
    ['The Midnight Diamond', 'hack', 'none', 'court', '34x26', 'kane captain fbi swat robot', [4, 4, 2, 4], 0.8, 'nohit', 'fast', 'Kane has waited years for this night. Make it count.'],
];

const SEEDS: number[] = [
    10023, 20107, 30039, 40020, 50000, 60036, 70009, 80085, 90047, 100011,
    110079, 120057, 130050, 140078, 150148, 160083, 170079, 180043, 190059, 200071,
    210069, 220055, 230092, 240139, 250079, 260069, 270086, 280125, 290021, 300102,
    310054, 320057, 330085, 340071, 350012, 360088, 370013, 380081, 390003, 400040,
    410067, 420033, 430028, 440027, 450104, 460070, 470098, 480066, 490049, 500054,
    510040, 520014, 530107, 540089, 550087, 560020, 570035, 580019, 590027, 600085,
    610142, 620058, 630033, 640104, 650055, 660023, 670080, 680090, 690127, 700059,
    710031, 720034, 730012, 740058, 750101, 760018, 770050, 780053, 790141, 800019,
    810039, 820007, 830039, 840045, 850028, 860137, 870088, 880094, 890068, 900037,
    910021, 920041, 930069, 940094, 950011, 960102, 970071, 980021, 990086, 1000064,
];
const PARS: number[] = [
    25, 25, 35, 30, 35, 45, 40, 50, 30, 40,
    50, 30, 50, 35, 40, 40, 30, 55, 40, 40,
    40, 35, 55, 30, 55, 55, 35, 40, 50, 70,
    40, 40, 45, 45, 45, 45, 45, 55, 70, 50,
    45, 65, 40, 50, 50, 45, 60, 50, 60, 45,
    65, 40, 90, 75, 60, 100, 60, 55, 115, 70,
    45, 55, 50, 35, 70, 105, 45, 45, 100, 45,
    50, 50, 50, 60, 65, 40, 40, 75, 130, 70,
    65, 40, 50, 100, 65, 55, 50, 65, 80, 55,
    120, 70, 65, 70, 90, 50, 45, 55, 135, 100,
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
