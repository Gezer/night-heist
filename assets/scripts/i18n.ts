// English is the source language: the English text is the key. Painter.text translates automatically,
// so only sentences with values in them need an explicit tr('... {0}', value).
export type Lang = 'he' | 'en';
let lang: Lang = 'he';
export const setLang = (l: Lang) => { lang = l; };
export const isHebrew = () => lang === 'he';

export function tr(s: string, ...args: (string | number)[]): string {
    const base = lang === 'he' && Object.prototype.hasOwnProperty.call(HE, s) ? HE[s] : s;
    return args.length ? base.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)])) : base;
}

const RLE = '\u202B', LRE = '\u202A', PDF = '\u202C';
// A leading sign (+18%, +$200) or a spaced fraction (2 / 3) would be flipped by the right-to-left line around it.
// The sign must follow a space or a bracket, so the hyphen of a Hebrew prefix before a number stays with its word.
const KEEP_LTR = /(^|[\s(:])([+-]\$?\d+(?:[.,]\d+)*%?|\d+(?: *\/ +| +\/ *)\d+)/g;

/** Marks each line as right-to-left so numbers and punctuation land on the correct side. Call it last, after wrapping. */
export const rtl = (s: string) => (/[\u0590-\u05FF]/.test(s) ? s.split('\n').map((l) => RLE + l.replace(KEEP_LTR, `$1${LRE}$2${PDF}`) + PDF).join('\n') : s);

// House style: address the player in the plural (לחצו, ברחתם), everyday spoken Hebrew, no niqqud, no long dashes.
// One word per thing: heist שוד, job עבודה, campaign level שלב, upgrade level דרגה, perk טריק, gadget גאדג'ט, loot שלל,
// takedown הרדמה, dash זינוק, light cone אור הפנסים, van רכב המילוט, safe and vault כספת, run משחק.
export const HE: Record<string, string> = {
    // ---- enemies
    'Night Guard': 'שומר לילה', 'Slow, sleepy, short torch.': 'איטי, מנומנם, עם פנס חלש.',
    'Police Officer': 'שוטר', 'Radios the alarm if he keeps you in sight.': 'רואה אתכם יותר מדי זמן? מזעיק תגבורת.',
    'K-9 Unit': 'כלב משטרה', 'Follows your scent trail. Loves steak.': 'הולך אחרי הריח שלכם. מת על סטייק.',
    'Detective': 'בלש', 'Checks hiding spots when searching.': 'כשהוא מחפש, הוא בודק גם במחבואים.',
    'Patrol Drone': 'רחפן סיור', 'Flies over furniture. Fears EMP.': 'עף מעל הרהיטים. פצצת EMP מפילה אותו.',
    'SWAT Officer': 'לוחם ימ"מ', 'Armoured. Fires a taser on sight.': 'ממוגן. רואה אתכם, יורה טייזר.',
    'FBI Agent': 'סוכן FBI', 'Thermal shades: darkness will not help.': 'משקפיים תרמיים. החושך לא יעזור לכם.',
    'Riot Officer': 'שוטר יס"מ', 'Big shield. Only vulnerable from behind.': 'מגן ענק. אפשר להרדים רק מאחור.',
    'Sniper': 'צלף', 'Never moves. Watch the red beam.': 'לא זז מהמקום. היזהרו מהקרן האדומה.',
    'Security Robot': 'רובוט אבטחה', 'Sees in the dark. EMP switches it off.': 'רואה בחושך. פצצת EMP מכבה אותו.',
    'Police Captain': 'קצין משטרה', 'Everyone near him is sharper. Take him out first.': 'כולם ערניים יותר לידו. הרדימו אותו ראשון.',
    // ---- bosses
    'Sergeant Brick': 'רס"ר בטון', 'Charges like a bull. Let him meet a wall.': 'מסתער כמו שור. תנו לו להכיר את הקיר.',
    'Mama Wolf': 'אימא זאבה', 'One whistle and another dog arrives.': 'שריקה אחת, ועוד כלב מגיע.',
    'Detective Fox': 'הבלש פוקס', 'Knows every hiding spot and hates the dark.': 'מכיר כל מחבוא ושונא חושך.',
    'Commander Steel': 'המפקד פלדה', 'Throws flashbangs. Do not look at the light.': 'זורק רימוני הלם. לא להסתכל על האור!',
    'The Overseer': 'עין הרע', 'A walking fortress that scans all around it.': 'רובוט ענק שסורק הכול מסביב.',
    'The Director': 'הבמאי', 'Every camera is one of his eyes.': 'רואה אתכם דרך כל המצלמות.',
    'Inspector Kane': 'המפקח קיין', 'He has hunted you for years.': 'רודף אחריכם כבר שנים.',

    // ---- places and prizes
    'Pawn Shop': 'בית עבוט', 'Stolen Rolexes': 'שעוני רולקס גנובים', 'Hillside Mansion': 'האחוזה על הגבעה', 'Family Jewels': 'תכשיטי המשפחה',
    'City Museum': 'המוזיאון העירוני', 'Pharaoh Relics': 'אוצרות פרעה', 'Neon Casino': 'קזינו ניאון', 'Count Room Cash': 'הקופה של הקזינו',
    'Stonegate Prison': 'כלא האבן', 'The Master Key': 'מפתח המאסטר', 'Union Bank': 'בנק האיחוד', 'Gold Bars': 'מטילי זהב',
    'Midnight Harbor': 'נמל חצות', 'The Smuggled Crown': 'הכתר המוברח', 'Helix Tech Lab': 'מעבדות הליקס', 'Prototype Chips': 'שבבים סודיים',
    'Police Evidence Vault': 'מחסן הראיות', 'Your Own Case File': 'התיק שלכם במשטרה', 'Federal Reserve': 'הבנק הפדרלי', 'The Midnight Diamond': 'יהלום חצות',
    // ---- chapters
    'Small Time': 'בקטנה', 'Old Money': 'החיים הטובים', 'Night at the Museum': 'לילה במוזיאון', 'High Stakes': 'הכול או כלום', 'Jailbreak': 'בריחה מהכלא',
    'The Big Vault': 'הכספת הגדולה', 'Dark Water': 'מים שקטים', 'Bright Future': 'עתיד מזהיר', 'Into the Lion\'s Den': 'גוב האריות',
    // ---- star goals
    'Never spotted': 'בלי שיראו אתכם', 'No alarms': 'בלי אזעקות', 'Under {0} seconds': 'פחות מ-{0} שניות', 'Take all the loot': 'לקחת את כל השלל',
    'No takedowns': 'בלי להרדים אף אחד', 'No gadgets used': 'בלי גאדג\'טים', 'Not a scratch': 'בלי שריטה',
    // ---- job types
    'Standard Job': 'עבודה רגילה', 'No surprises. Probably.': 'בלי הפתעות. כנראה.', 'Blackout': 'הפסקת חשמל', 'All lights out. Guards on edge.': 'הכול חשוך. השומרים על קוצים.',
    'K-9 Night': 'ליל הכלבים', 'Extra dogs on patrol.': 'עוד כלבים בשטח.', 'High Security': 'אבטחה מוגברת', 'Twice the cameras and lasers.': 'פי שניים מצלמות ולייזרים.',
    'VIP Delivery': 'משלוח VIP', 'Much more loot, more guards.': 'המון שלל, וגם יותר שומרים.', 'Skeleton Crew': 'מחסור בכוח אדם', 'Fewer guards, smaller payout.': 'פחות שומרים, פחות כסף.',
    'Silent Alarm': 'אזעקה שקטה', 'Police arrive after 100 seconds.': 'המשטרה מגיעה אחרי 100 שניות.', 'Inspector Kane is waiting for you.': 'המפקח קיין מחכה לכם.',
    'Crack the safe': 'פיצוח הכספת', 'Hack the vault': 'פריצה לכספת', 'Steal 3 artifacts': 'גניבת 3 פריטים',

    // ---- gadgets
    'Lucky Coin': 'מטבע מזל', 'Throw it. Guards go look.': 'זורקים, והשומרים הולכים לבדוק.', 'Smoke Bomb': 'פצצת עשן', 'Blocks sight. Breaks a chase.': 'מסתירה אתכם ועוצרת מרדף.',
    'Sleep Dart': 'חץ הרדמה', 'Puts the closest human to sleep.': 'מרדים את האדם הכי קרוב אליכם.', 'EMP Charge': 'פצצת EMP', 'Kills cameras, lasers, drones nearby.': 'מכבה מצלמות, לייזרים ורחפנים.',
    'Juicy Steak': 'סטייק עסיסי', 'Dogs forget all about you.': 'הכלבים שוכחים שאתם קיימים.', 'Hologram': 'הולוגרמה', 'A fake thief that guards chase for 6 seconds.': 'כפיל שהשומרים ירדפו אחריו 6 שניות.',
    'Vanish Spray': 'ספריי היעלמות', 'Invisible for 4 seconds. Works while running.': 'בלתי נראים ל-4 שניות, גם בריצה.', 'Skeleton Key': 'מפתח קסם', 'Opens a lock or finishes a job in an instant.': 'פותח מנעול או מסיים פריצה ברגע.',
    'Patch Up': 'פלסטר', 'Heal one heart.': 'מחזיר לב אחד.',
    // ---- perks ("tricks")
    'Soft Soles': 'סוליות רכות', 'Your footsteps carry 45% less far.': 'הצעדים נשמעים למרחק קטן ב-45%.', 'Quick Hands': 'ידיים זריזות', 'Pick, crack and hack 40% faster.': 'פורצים מנעולים, כספות ומחשבים 40% יותר מהר.',
    'Shadow Cloak': 'גלימת צללים', 'You are noticed 35% slower.': 'שמים לב אליכם 35% יותר לאט.', 'Adrenaline': 'אדרנלין', '+18% speed while being chased.': 'רצים 18% יותר מהר כשרודפים אחריכם.',
    'Fence Friend': 'חבר בשוק השחור', 'All loot is worth 30% more.': 'כל השלל שווה 30% יותר.', 'Long Dash': 'זינוק ארוך', 'Dash goes 45% further.': 'הזינוק מגיע 45% רחוק יותר.',
    'Tough Skin': 'עור של פיל', '+1 max heart, and heal 1 now.': 'מקום לעוד לב, ולב אחד מתמלא מיד.', 'Ghost Step': 'צעד רפאים', 'Invisible for 0.8s after a dash.': 'אחרי זינוק נעלמים ל-0.8 שניות.',
    'Sticky Fingers': 'ידיים ארוכות', 'Grab loot from further away.': 'אוספים שלל מרחוק.', 'Rubber Suit': 'חליפת גומי', 'Ignore the first hit of every heist.': 'הפגיעה הראשונה בכל שוד לא נחשבת.',
    'Dog Whisperer': 'חברים על ארבע', 'Dogs barely notice you.': 'הכלבים כמעט לא שמים לב אליכם.', 'Backdoor': 'דלת אחורית', 'Cameras and lasers start offline for 30s.': 'המצלמות והלייזרים כבויים ב-30 השניות הראשונות.',
    'Chokehold': 'לילה טוב', 'Takedowns are permanent and work on SWAT.': 'מי שהרדמתם ישן עד הבוקר. עובד גם על ימ"מ.', 'Deep Pockets': 'כיסים עמוקים', '+1 of every gadget, right now.': 'עוד אחד מכל גאדג\'ט, מיד.',
    'Escape Artist': 'אומנות הבריחה', 'Drop a smoke cloud whenever you are hit.': 'כל פגיעה בכם משחררת ענן עשן.', 'Sixth Sense': 'חוש שישי', 'Sense guards through walls from afar.': 'מרגישים שומרים מרחוק, גם דרך קירות.',
    'Second Wind': 'אוויר לנשימה', 'Heal 1 heart after an unseen heist.': 'לא ראו אתכם בשוד? קיבלתם לב אחד בחזרה.', 'Acrobat': 'אקרובטיקה', 'Dash straight through lasers.': 'מזנקים ישר דרך לייזרים.',
    'Light Frame': 'רגליים קלות', '+10% movement speed.': 'זזים 10% יותר מהר.', 'Golden Ear': 'אוזן זהב', 'The gold zone is twice as wide when cracking.': 'האזור הזהוב בפיצוח רחב פי שניים.',
    'Strong Back': 'גב ברזל', 'Heavy loot does not slow you down, and you can dash with it.': 'שלל כבד לא מאט אתכם, ואפשר לזנק איתו.', 'Light Fingers': 'אצבעות קלילות', 'Pickpocket from further away and from the side.': 'מכייסים ממרחק גדול יותר, וגם מהצד.',
    'Night Owl': 'ינשופי לילה', '+15% speed in the dark.': 'בחושך זזים 15% יותר מהר.', 'Double Pocket': 'כיס כפול', 'Every third gadget is free.': 'כל גאדג\'ט שלישי חינם.',
    // ---- permanent upgrades
    'Padded Vest': 'אפוד מרופד', '+1 starting heart': 'מתחילים עם עוד לב', 'Seed Money': 'דמי כיס', '+$200 at the start of a run': 'עוד $200 בתחילת כל משחק',
    'Starter Kit': 'ערכת פתיחה', '+1 coin and smoke per level': 'בכל דרגה: עוד מטבע ועוד פצצת עשן', 'Wide Network': 'קשרים בכל מקום', 'One more perk to choose from': 'עוד טריק לבחירה בכל פעם',
    'Better Sneakers': 'נעלי ריצה', '+4% speed per level': 'בכל דרגה: 4% יותר מהירות', 'Street Name': 'יצא לכם שם', '+20% reputation per level': 'בכל דרגה: 20% יותר מוניטין',

    // ---- title
    'NIGHT': 'שוד', 'HEIST': 'לילי', 'Sneak in. Grab it. Vanish.': 'להתגנב. לגנוב. להיעלם.', 'CONTINUE  (heist {0}/{1})': 'המשך (שוד {0}/{1})', 'NEW RUN': 'משחק חדש', 'DROP SAVED RUN?': 'למחוק משחק שמור?',
    'DAILY HEIST': 'השוד היומי', 'DAILY HEIST  {0}': 'השוד היומי  {0}', 'Tap again to drop your saved run': 'לחיצה נוספת תמחק את המשחק השמור', 'HIDEOUT': 'המאורה', 'HOW TO': 'איך משחקים',
    'Best haul {0}    Wins {1}': 'שיא: {0}    ניצחונות: {1}', 'Same daily heist for everyone. Compare hauls!': 'שוד יומי אחד לכולם. מי יגנוב הכי הרבה?',
    'SOUND ON': 'צליל פועל', 'SOUND OFF': 'צליל כבוי', 'MUSIC ON': 'מוזיקה פועלת', 'MUSIC OFF': 'מוזיקה כבויה', 'LEFT HAND': 'יד שמאל', 'RIGHT HAND': 'יד ימין',
    // ---- hideout
    'THE HIDEOUT': 'המאורה', 'Reputation: {0}': 'מוניטין: {0}', 'MAXED': 'מקסימום', '{0} REP': '{0} מוניטין', 'BACK': 'חזרה',
    // ---- how to play
    'HOW TO BE A THIEF': 'בית ספר לגנבים', 'THE LAW': 'היריבים', 'KNOW YOUR ENEMY': 'הכירו את היריבים',
    'Move': 'תנועה', 'Drag one thumb anywhere on the left. A gentle push sneaks silently, a full push runs and makes noise.': 'גררו את האגודל בצד שמאל של המסך. בעדינות: מתגנבים בשקט. עד הסוף: רצים ועושים רעש.',
    'Light cones': 'אור הפנסים', 'Stay out of them. You are much harder to see in dark rooms, so flip the light switches.': 'לא להיכנס אליו! בחושך הרבה יותר קשה לראות אתכם, אז כבו את האור בחדרים.',
    'Big button': 'הכפתור הגדול', 'Tap to hide, crawl through vents or knock out a guard from behind. Hold to pick locks, hack and crack safes.': 'לחיצה: להתחבא, לזחול בפתח אוורור או להרדים שומר מאחור. לחיצה ארוכה: לפרוץ מנעולים, מחשבים וכספות.',
    'Dash': 'זינוק', 'A quick burst. You cannot be grabbed or tased while dashing.': 'תנועה מהירה קדימה. באמצע זינוק אי אפשר לתפוס או לחשמל אתכם.',
    'Gadget': 'גאדג\'ט', 'Coins distract, smoke breaks a chase, EMP kills cameras. The small button swaps gadgets.': 'מטבע מושך תשומת לב, עשן עוצר מרדף, פצצת EMP מכבה מצלמות. הכפתור הקטן מחליף גאדג\'ט.',
    'The job': 'המשימה', 'Steal the prize, then get back to the green van. Eight heists to retire. Lose all hearts and you are busted.': 'גנבו את הפרס וחזרו לרכב המילוט הירוק. אחרי שמונה מעשי שוד אפשר לפרוש. נגמרו הלבבות? נתפסתם.',
    // ---- choosing a job
    'ONE LAST JOB': 'עוד עבודה אחת וזהו', 'PICK A JOB': 'בחרו עבודה', 'Heist {0} of {1}': 'שוד {0} מתוך {1}', 'Daily {0}': 'השוד היומי {0}', 'SAVE & QUIT': 'שמירה ויציאה',
    // ---- after a heist
    'CLEAN GETAWAY!': 'יצאתם נקיים!', 'Contract': 'תשלום', 'Loot': 'שלל', 'TOTAL': 'סה"כ', 'NEXT': 'הלאה',
    'Ghost: never spotted': 'רוחות רפאים: לא ראו אתכם', 'Clean hands: no takedowns': 'ידיים נקיות: בלי הרדמות', 'Speedy: under {0}s': 'בזק: פחות מ-{0} שניות', 'Everything must go: all loot': 'ניקיתם את המקום: כל השלל',
    'LEARN A NEW TRICK': 'לומדים טריק חדש', 'Pick one. It lasts for the whole run.': 'בחרו אחד. הוא איתכם עד סוף המשחק.', 'BLACK MARKET': 'השוק השחור', 'Stock up before the next job': 'הצטיידו לפני העבודה הבאה',
    'Owned: {0}': 'יש לכם: {0}', '{0}/{1} hearts': 'לבבות: {0}/{1}', 'TO THE JOBS': 'לעבודה הבאה',
    // ---- end of a run
    'LEGEND!': 'אגדה!', 'BUSTED!': 'נתפסתם!', 'ESCAPED!': 'ברחתם!', 'The Midnight Diamond is yours. Time to retire.': 'יהלום חצות שלכם. אפשר לפרוש בשיא.', 'Caught on heist {0} of {1}': 'הגעתם עד שוד {0} מתוך {1}',
    'New best haul!': 'שיא חדש!', 'Total haul': 'כל מה שגנבתם', '+{0} reputation    {1} unseen heists': 'מוניטין: +{0}    בלי שראו אתכם: {1}',
    'SHARE SCORE': 'שיתוף תוצאה', 'PLAY AGAIN': 'עוד משחק', 'MENU': 'תפריט', 'Copied! Paste it in the family chat': 'הועתק! עכשיו לקבוצה המשפחתית', 'Could not copy': 'ההעתקה לא הצליחה', 'Sharing is not available here': 'אי אפשר לשתף מכאן',
    'NIGHT HEIST daily {0}: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!': 'שוד לילי, השוד היומי {0}: גנבתי {1}. השלמתי {2}/{3} מעשי שוד, {4} מהם בלי שראו אותי. נראה אתכם!',
    'NIGHT HEIST: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!': 'שוד לילי: גנבתי {1}. השלמתי {2}/{3} מעשי שוד, {4} מהם בלי שראו אותי. נראה אתכם!',
    // ---- pause
    'LYING LOW': 'פרופיל נמוך', 'Your tricks will show up here': 'הטריקים שלכם יופיעו כאן', 'RESUME': 'המשך', 'GIVE UP RUN': 'לוותר ולצאת',

    // ---- action button: nouns, up to 6 letters
    'EXIT': 'יציאה', 'K.O.': 'הרדמה', 'CRACK': 'פיצוח', 'HACK': 'פריצה', 'STEAL': 'גניבה', 'HIDE': 'מחבוא', 'CRAWL': 'זחילה', 'LIGHTS': 'אור', 'SEALED': 'נעול', 'PICK': 'פריצה', 'LIFT': 'הרמה', 'FREE': 'שחרור',
    'DROP': 'הורדה', 'ROB': 'כיוס', 'DRILL': 'קידוח', 'FIX': 'תיקון',
    // ---- heist status
    'HIDDEN': 'במחבוא', 'IN LIGHT': 'באור', 'IN SHADOW': 'בצל', 'ALARM  {0}s': 'אזעקה  {0}', 'SECURITY OFF {0}s': 'האבטחה כבויה  {0}',
    'Get back to the van!': 'חזרו לרכב המילוט!', 'Hack the terminals  {0}/{1}': 'פרצו למחשבים  {0}/{1}', 'Steal the artifacts  {0}/{1}': 'גנבו את הפריטים  {0}/{1}', 'Crack the safe: {0}': 'פצחו את הכספת: {0}',
    'Your friend is down. Go and help!': 'החבר שלכם נתפס. רוצו לעזור לו!', 'Bring your friend to the van!': 'הביאו את החבר לרכב המילוט!', 'Free your friend from the cell': 'שחררו את החבר מהתא',
    'Find and lift: {0}': 'מצאו והרימו: {0}', 'Carry it to the van!': 'סחבו את השלל לרכב המילוט!', 'Pick it up again': 'הרימו שוב את השלל', 'Pick the key holder\'s pocket from behind': 'כייסו מאחור את השומר עם המפתח',
    'Put the drill on the safe': 'הניחו את המקדחה על הכספת', 'The drill is jammed. Go fix it!': 'המקדחה נתקעה. רוצו לתקן!', 'Drilling: {0}%. Grab loot meanwhile': 'קודחים: {0}%. בינתיים אספו שלל', 'The safe is open. Take: {0}': 'הכספת פתוחה. קחו: {0}',
    // ---- style callouts: short and cheeky
    'Perfect!': 'בול!', 'Close call': 'יצאתם בזול!', 'Slipped away': 'התאדיתם!', 'Right under their nose': 'מתחת לאף!', 'Clean vault': 'לא נשאר פירור!', 'Double takedown': 'שניים במכה!', 'Takedown spree': 'כולם לישון!',
    'Outsmarted the boss': 'עבדתם על הבוס!', 'Smooth hands': 'ידיים של קוסמים!', 'Ole!': 'הקיר ניצח!', 'Dodged!': 'ליד!', 'Friendly fire': 'גול עצמי!',
    // ---- robbing a boss
    'You tied his laces together. No more charging!': 'קשרתם לו את השרוכים. נגמרו ההסתערויות!', 'You stole the whistle. No more dogs!': 'לקחתם לה את המשרוקית. אין יותר כלבים!',
    'You stole his magnifying glass. Hiding spots are safe!': 'לקחתם לו את הזכוכית המגדלת. המחבואים בטוחים!', 'You stole his flashbangs!': 'לקחתם לו את רימוני ההלם!', 'You pulled out its battery!': 'הוצאתם לו את הבטרייה!',
    'You stole his tablet. He lost the cameras!': 'לקחתם לו את הטאבלט. נגמר השידור!', 'You stole his taser!': 'לקחתם לו את הטייזר!', 'Mama Wolf called another dog!': 'אימא זאבה שרקה. עוד כלב בדרך!',
    'The Director sees you on camera!': 'הבמאי רואה אתכם במצלמה!', '"Lights on! Nobody leaves this building!"': '"להדליק אורות! אף אחד לא יוצא מהבניין!"', 'LET THERE BE LIGHT': 'יהי אור!', 'NO SIGNAL': 'אין קליטה!',
    // ---- friend, key, heavy loot, drill
    'FREE AT LAST': 'חופש!', 'Your friend is free. Get to the van together!': 'החבר חופשי. ביחד לרכב המילוט!', 'HELP!': 'הצילו!', 'They caught your friend. Get close to help them up!': 'תפסו את החבר! גשו אליו כדי להקים אותו.', 'ON YOUR FEET!': 'קמים, בורחים!',
    'You cannot leave without your friend!': 'לא עוזבים בלי החבר!', 'Wait for your friend!': 'חכו לחבר!',
    'GOT THE KEY': 'יש מפתח!', 'You have the key. The vault door is open!': 'המפתח אצלכם. הדלת לכספת פתוחה!', 'MY KEY!': 'המפתח שלי!', 'Sealed. Steal the key from the guard first.': 'נעול. קודם כייסו את השומר עם המפתח.',
    'Too heavy to dash. Drop it first.': 'כבד מדי לזינוק. קודם הורידו את השלל.', 'DROPPED IT': 'נפל!',
    'The drill is running. Loot the place meanwhile!': 'המקדחה עובדת. בינתיים אספו שלל!', 'JAMMED': 'נתקע!', 'FIXED': 'עובד!', 'OPEN': 'פתוח!', 'The drill is through. Get the prize!': 'הכספת נפתחה. קחו את הפרס!',
    // ---- heist messages
    'The captain is out. His team is confused!': 'הקצין ישן, והצוות שלו מבולבל!', 'The searchlight found you!': 'הזרקור תפס אתכם!', 'CLICK': 'קליק!',
    'Stand next to something locked first': 'קודם התקרבו למשהו שאפשר לפרוץ', 'The shield stops darts. Aim from behind!': 'המגן עוצר חיצים. ירו מאחור!', 'FREE GADGET!': 'חינם!',
    'Got it: {0}. Now get out!': 'יש! {0} אצלכם. עכשיו לברוח!', 'Laser tripped!': 'נגעתם בלייזר!', 'Silent alarm! Police are here!': 'אזעקה שקטה! המשטרה כאן!', 'Backup called in!': 'תגבורת בדרך!', 'Camera caught you!': 'המצלמה קלטה אתכם!',
    'KEYCARD': 'כרטיס מגנטי', 'Keycard: every lock is open': 'כרטיס מגנטי: כל המנעולים נפתחו', '+1 HEART': 'עוד לב!', '+1 GADGET': 'עוד גאדג\'ט!', 'ZZZ': 'חררר', 'Sealed. Hack the terminals first.': 'נעול. קודם פרצו למחשבים.', 'UNLOCKED': 'נפתח!',
    'Cameras and lasers offline for 32s': 'המצלמות והלייזרים כבויים ל-32 שניות', 'Vault door released!': 'דלת הכספת נפתחה!', 'JACKPOT': 'קופה!', 'No human target in sight': 'אין כאן את מי להרדים',
    'MAN DOWN!': 'מישהו הרדים אותו!', 'FOUND YOU!': 'מצאתי אתכם!', 'GOTCHA!': 'תפסתי!', 'BLOCKED': 'נחסם!', '"I know you are here, thief."': '"אני יודע שאתם כאן."',
    // ---- hints
    'Left thumb: push gently to sneak, fully to run': 'אגודל שמאל: בעדינות מתגנבים, עד הסוף רצים', 'Right thumb: push gently to sneak, fully to run': 'אגודל ימין: בעדינות מתגנבים, עד הסוף רצים', 'WASD to run, hold Shift to sneak': 'רצים עם WASD, מתגנבים עם Shift',
    'Follow the gold arrow. Stay out of the light cones': 'לכו אחרי החץ הזהוב ואל תיכנסו לאור הפנסים', 'Hidden! Wait for them to pass': 'התחבאתם! חכו שיעברו', 'Behind him: tap K.O.!': 'אתם מאחוריו: לחצו על הרדמה!',
    'Hold the big button': 'החזיקו את הכפתור הגדול', 'Hold Space': 'החזיקו את מקש הרווח', 'Locked. Hold the big button to pick it': 'נעול. החזיקו את הכפתור הגדול כדי לפרוץ', 'Locked. Hold Space to pick it': 'נעול. החזיקו את מקש הרווח כדי לפרוץ',
    'Run! Break line of sight, dash or drop smoke': 'ברחו! זנקו, זרקו עשן או היעלמו מאחורי קיר', 'Space': 'רווח',

    // ---- story: the cast
    'You': 'אתם', 'Nina': 'נינה', 'Gus': 'גאס', 'Pixel': 'פיקסל',
    // ---- story 1: pawn shop
    'Welcome to the crew. One day we will get our hands on the Midnight Diamond.': 'ברוכים הבאים לצוות. יום אחד נשים יד על יהלום חצות.',
    'And today?': 'והיום?',
    'Today, a pawn shop. Everyone starts small.': 'היום, בית עבוט. כולם מתחילים בקטנה.',
    'I am the driver. I know every shortcut, and every pothole knows me.': 'אני הנהג. אני מכיר כל קיצור דרך, וכל בור בכביש מכיר אותי.',
    'I do computers. And snacks. Mostly snacks.': 'אני על המחשבים. ועל החטיפים. בעיקר על החטיפים.',
    'Bad news. Sergeant Brick took the night shift.': 'חדשות רעות. רס"ר בטון לקח את משמרת הלילה.',
    'When he charges, he does not turn. Not even for walls.': 'כשהוא מסתער, הוא לא פונה. גם לא כשיש קיר.',
    'Walls. Noted.': 'קיר. רשמתי לפניי.',
    'The whole street heard that bang! What did you hit him with?': 'כל הרחוב שמע את הבום! עם מה הפלתם אותו?',
    'Nothing. He found the wall all by himself.': 'עם כלום. הוא מצא את הקיר לבד.',
    'And how is the wall?': 'ומה שלום הקיר?',
    'Shaken, but it will recover.': 'קצת בהלם, אבל יתאושש.',
    'Somebody clever was here. Finally. I was getting bored.': 'מישהו חכם היה כאן. סוף סוף. כבר התחיל להיות לי משעמם.',
    // ---- story 2: mansion
    'Hillside Mansion. Forty rooms, two owners, one very tired butler.': 'האחוזה על הגבעה. ארבעים חדרים, זוג אחד ומשרת עייף מאוד.',
    'And dogs. Why did nobody mention dogs?': 'וכלבים. למה אף אחד לא אמר שיש כלבים?',
    'They follow your smell. So maybe a shower first?': 'הם הולכים לפי הריח. אז אולי קודם מקלחת?',
    'I brought a steak.': 'הבאתי סטייק.',
    'For the dogs, right? Right?': 'בשביל הכלבים, נכון? נכון?',
    'Mama Wolf is here. One whistle, one more dog.': 'אימא זאבה פה. כל שריקה, עוד כלב.',
    'My mother whistles like that when dinner is ready.': 'גם אימא שלי שורקת ככה כשהאוכל מוכן.',
    'Does it work?': 'וזה עובד?',
    'I have never been late for dinner.': 'בחיים לא איחרתי לארוחת ערב.',
    'The jewels are in the bag. So is a puppy.': 'התכשיטים בתיק. וגם גור אחד.',
    'No. We are not keeping him.': 'לא. אנחנו לא מאמצים אותו.',
    'Too late. His name is Loot.': 'מאוחר מדי. כבר קוראים לו שלל.',
    'Loot just ate my sandwich.': 'שלל אכל לי הרגע את הכריך.',
    // ---- story 3: museum
    'The City Museum. Cameras, lasers and one very old pharaoh.': 'המוזיאון העירוני. מצלמות, לייזרים ופרעה אחד זקן מאוד.',
    'How old?': 'כמה זקן?',
    'Older than Gus\'s van. Just barely.': 'יותר מהרכב של גאס. בקושי.',
    'It is not old, it is vintage!': 'סליחה, זה רכב אספנות!',
    'Detective Fox is inside. He checks every hiding spot.': 'הבלש פוקס בפנים. הוא בודק כל מחבוא.',
    'He once pulled a cleaner out of a closet in the middle of a nap.': 'פעם הוא הוציא מארון איש ניקיון באמצע שנ"צ.',
    'So it is not just luck.': 'אז זה לא סתם פוקס.',
    'Pharaoh\'s treasure! Three thousand years old! Just do not drop it.': 'האוצר של פרעה! בן שלושת אלפים שנה! רק לא להפיל.',
    'Define "drop".': 'תגדירי "להפיל".',
    'I opened a file on you today. A lovely, thick file.': 'היום פתחתי לכם תיק. תיק יפה, עבה.',
    'Is there a photo? Only from my good side.': 'יש בו תמונה? רק מהצד הטוב שלי.',
    // ---- story 4: casino
    'Neon Casino. The cash is waiting, and so is a lot of heavy stuff.': 'קזינו ניאון. הכסף מחכה, וגם הרבה דברים כבדים.',
    'Drones in every corner. I told them a joke. Nothing.': 'יש רחפנים בכל פינה. סיפרתי להם בדיחה. כלום.',
    'Why not just win at roulette? I have a system.': 'אולי פשוט ננצח ברולטה? יש לי שיטה.',
    'Your system cost us the last van.': 'השיטה שלך עלתה לנו ברכב הקודם.',
    'Good evening. Inspector Kane. We meet at last.': 'ערב טוב. המפקח קיין. סוף סוף נפגשים.',
    'I pictured somebody taller.': 'דמיינתי מישהו יותר גבוה.',
    'Everyone says that. Go on, run. I like it when they run.': 'כולם אומרים. קדימה, תברחו. אני אוהב כשבורחים.',
    'He is too calm. That is never a good sign.': 'הוא רגוע מדי. זה אף פעם לא סימן טוב.',
    'We did it! Gus, drive! Gus?': 'הצלחנו! גאס, סע! גאס?',
    'He is at the roulette table. In handcuffs.': 'הוא ליד הרולטה. עם אזיקים.',
    'You got the money, I got the driver. Do we have a deal?': 'לכם הכסף, לי הנהג. עשינו עסק?',
    'They are taking him to Stonegate Prison. Right. New plan.': 'לוקחים אותו לכלא האבן. טוב. תוכנית חדשה.',
    // ---- story 5: prison
    'Hello? I only get one call. Did anyone feed Loot?': 'הלו? יש לי רק שיחה אחת. מישהו האכיל את שלל?',
    'We are coming to get you out. I am driving.': 'אנחנו באים להוציא אותך. אני נוהגת.',
    'Then maybe I will stay here.': 'אז אולי אני אשאר פה.',
    'Half the prison are his cousins. Free anyone you can.': 'חצי מהכלא בני דודים שלו. שחררו את מי שאפשר.',
    'Last wing. Commander Steel is guarding it, with flashbangs.': 'האגף האחרון. המפקד פלדה שומר עליו, עם רימוני הלם.',
    'What do those do?': 'ומה הם עושים?',
    'Like a family photo with flash, but nobody says "cheese".': 'כמו תמונה משפחתית עם פלאש, רק שאף אחד לא אומר "צ\'יז".',
    'You came for me!': 'באתם בשבילי!',
    'Of course. Somebody has to fix what I did to the van.': 'ברור. מישהו צריך לתקן את מה שעשיתי לרכב.',
    'What did you do to the van?': 'מה עשית לרכב?',
    'Technically, it is still a van.': 'טכנית, זה עדיין רכב.',
    'They broke into a prison. Who breaks INTO a prison?': 'הם פרצו לתוך כלא. מי פורץ לתוך כלא?!',
    // ---- story 6: bank
    'Union Bank. A real vault, a real drill, real trouble.': 'בנק האיחוד. כספת אמיתית, מקדחה אמיתית, צרות אמיתיות.',
    'I brought a drill!': 'הבאתי מקדחה!',
    'That one is for hanging shelves.': 'זאת מקדחה לתליית מדפים.',
    'And look how straight our shelves are.': 'ותראו איזה מדפים ישרים יש לנו.',
    'They have a robot. It is called the Overseer, and it scans everything.': 'יש להם רובוט שסורק הכול. קוראים לו עין הרע.',
    'Knock on wood. Knock on wood. Knock on wood.': 'טפו, טפו, טפו.',
    'An EMP will switch it off for a few seconds.': 'פצצת EMP תכבה אותו לכמה שניות.',
    'Finally, a guard with an off button.': 'סוף סוף שומר עם כפתור כיבוי.',
    'Gold! Do you know how much this weighs? My back!': 'זהב! אתם יודעים כמה זה שוקל? איי, הגב!',
    'Do you know how much it is worth?': 'אתה יודע כמה זה שווה?',
    'My back feels wonderful.': 'הגב שלי מרגיש מצוין.',
    'You are getting better. It worries me. It is also a little touching.': 'אתם משתפרים. זה מדאיג אותי. וגם קצת מרגש.',
    // ---- story 7: harbor
    'A crown is being smuggled through the harbor. Royal, shiny, weighs a ton.': 'מבריחים כתר דרך הנמל. מלכותי, נוצץ ושוקל טון.',
    'Snipers and searchlights. Stay away from anything that glows.': 'יש צלפים וזרקורים. תתרחקו מכל מה שמאיר.',
    'Can I wait in a boat?': 'אפשר לחכות בסירה?',
    'You get seasick in the bath.': 'אתה מקבל בחילה באמבטיה.',
    'Every camera here belongs to one man. They call him the Director.': 'כל המצלמות פה של איש אחד. קוראים לו הבמאי.',
    'Does he make movies?': 'הוא עושה סרטים?',
    'Only one kind. You run, he watches.': 'רק סוג אחד. אתם רצים, הוא צופה.',
    'Then let us spoil the ending for him.': 'אז בואו נעשה לו ספוילר לסוף.',
    'So, how do I look in a crown?': 'נו, איך אני עם כתר?',
    'Like somebody who is taking it off right now.': 'כמו מישהו שמוריד אותו עכשיו.',
    'Strange. The Director has a video of you. From ten years ago.': 'מוזר. יש לבמאי סרטון שלכם. מלפני עשר שנים.',
    'Ten years ago I did not even live in this city.': 'לפני עשר שנים בכלל לא גרתי בעיר הזאת.',
    // ---- story 8: lab
    'Helix Tech Lab. They have a chip that can tell if a video is fake.': 'מעבדות הליקס. יש להם שבב שמזהה סרטונים מזויפים.',
    'We need it. For work. And a little bit for games.': 'חייבים אותו. לעבודה. וקצת למשחקים.',
    'Mind the floor. Some of the tiles set off the alarm.': 'שימו לב לרצפה. יש אריחים שמפעילים אזעקה.',
    'Like Grandma\'s house right after mopping.': 'כמו אצל סבתא אחרי ספונג\'ה.',
    'Good news: only two of them are left inside.': 'חדשות טובות: נשארו בפנים רק שניים.',
    'And the bad news?': 'והרעות?',
    'Mama Wolf and the Overseer. They made friends.': 'אימא זאבה ועין הרע. הם התחברו.',
    'Dogs and a robot? Who takes who for a walk?': 'כלבים ורובוט? מי מוציא את מי לטיול?',
    'The chip works. That old video of you? Fake.': 'השבב עובד. הסרטון הישן שלכם? מזויף.',
    'I knew it! That was never my hat.': 'ידעתי! הכובע הזה בחיים לא היה שלי.',
    'Somebody wanted the police to chase you. The question is why.': 'מישהו רצה שהמשטרה תרדוף אחריכם. השאלה למה.',
    'The answer is in your police file.': 'התשובה בתיק שלכם במשטרה.',
    'Please tell me they keep it in a coffee shop.': 'רק תגידו לי ששומרים אותו בבית קפה.',
    // ---- story 9: evidence vault
    'The Police Evidence Vault. The best guarded basement in town.': 'מחסן הראיות של המשטרה. המרתף הכי שמור בעיר.',
    'Hold on. We are breaking into the police. On purpose.': 'רגע. אנחנו פורצים למשטרה. בכוונה.',
    'I just want to read a little about myself.': 'בסך הכול בא לי לקרוא קצת על עצמי.',
    'While you are there, bring a stapler. The police have great staplers.': 'אם כבר, תביאו שדכן. למשטרה יש שדכנים מעולים.',
    'Detective Fox and the Director, together. They are waiting for you.': 'הבלש פוקס והבמאי, ביחד. הם מחכים לכם.',
    'One checks every closet, the other watches every camera.': 'אחד בודק כל ארון, השני רואה מכל מצלמה.',
    'So no closets and no cameras. Piece of cake.': 'אז בלי ארונות ובלי מצלמות. קטן עליי.',
    'The engine is running. In a minute, so am I.': 'המנוע כבר רץ. עוד רגע גם אני.',
    'Here it is. The Midnight Diamond was stolen ten years ago.': 'הנה זה. יהלום חצות נגנב לפני עשר שנים.',
    'By the Director. Then he edited the video and put you in it.': 'הבמאי גנב אותו. ואז ערך את הסרטון ושתל אתכם בפנים.',
    'And where is the diamond now?': 'ואיפה היהלום עכשיו?',
    'In his private safe, at the Federal Reserve.': 'בכספת הפרטית שלו, בבנק הפדרלי.',
    'Interesting. Nobody ever showed me that page.': 'מעניין. את הדף הזה אף אחד לא הראה לי.',
    // ---- story 10: the Midnight Diamond
    'The last job. The Federal Reserve. Everybody will be there.': 'העבודה האחרונה. הבנק הפדרלי. כולם יהיו שם.',
    'Everybody? Even the dogs?': 'כולם? גם הכלבים?',
    'Dogs, drones, robots. All that is missing is a DJ.': 'כלבים, רחפנים, רובוטים. חסר רק די-ג\'יי.',
    'For ten years they chased me for stealing it. Time I actually did.': 'עשר שנים רודפים אחריי בגלל היהלום הזה. הגיע הזמן באמת לגנוב אותו.',
    'I read that page. I know you did not steal it back then.': 'קראתי את הדף. אני יודע שלא אתם גנבתם את היהלום.',
    'So I can go?': 'אז אפשר ללכת?',
    'Back then you did not. Tonight you do. And I am still a policeman.': 'לפני עשר שנים לא גנבתם. הלילה כן. ואני עדיין שוטר.',
    'Fair point.': 'יש בזה משהו.',
    'Ready? Three, two, one...': 'מוכנים? שלוש, ארבע, ו...',
    'The Director is in handcuffs. You cleared your name, and the safe.': 'הבמאי באזיקים. ניקיתם את השם שלכם, וגם את הכספת.',
    'I am closing my eyes and counting to a hundred. Slowly. Very slowly.': 'אני עוצם עיניים וסופר עד מאה. לאט. ממש לאט.',
    'Loot is guarding the diamond. He has licked it twice already.': 'שלל שומר על היהלום. הוא כבר ליקק אותו פעמיים.',
    'So that is it? We retire?': 'אז זהו? פורשים?',
    'Sure. Right after one more job. A small one.': 'בטח. רק עוד עבודה אחת. בקטנה.',
};
