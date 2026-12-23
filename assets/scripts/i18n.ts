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

/** Marks a line as right-to-left so numbers and punctuation land on the correct side. */
export const rtl = (s: string) => (/[\u0590-\u05FF]/.test(s) ? s.split('\n').map((l) => '\u202B' + l + '\u202C').join('\n') : s);

export const HE: Record<string, string> = {
    // enemies
    'Night Guard': 'שומר לילה', 'Slow, sleepy, short torch.': 'איטי, מנומנם, עם פנס חלש.',
    'Police Officer': 'שוטר', 'Radios the alarm if he keeps you in sight.': 'מזעיק תגבורת אם הוא ממשיך לראות אתכם.',
    'K-9 Unit': 'כלב משטרה', 'Follows your scent trail. Loves steak.': 'עוקב אחרי הריח שלכם. מת על סטייקים.',
    'Detective': 'בלש', 'Checks hiding spots when searching.': 'בודק מקומות מסתור בזמן חיפוש.',
    'Patrol Drone': 'רחפן סיור', 'Flies over furniture. Fears EMP.': 'עף מעל רהיטים. רגיש לפצצת EMP.',
    'SWAT Officer': 'לוחם ימ"מ', 'Armoured. Fires a taser on sight.': 'ממוגן. יורה בטייזר ברגע שהוא רואה אתכם.',
    'FBI Agent': 'סוכן FBI', 'Thermal shades: darkness will not help.': 'משקפיים תרמיים: החושך לא יעזור לכם.',
    'Inspector Kane': 'המפקח קיין', 'He has hunted you for years.': 'רודף אחריכם כבר שנים.',
    // places and prizes
    'Pawn Shop': 'בית עבוט', 'Stolen Rolexes': 'שעוני רולקס גנובים', 'Hillside Mansion': 'האחוזה על הגבעה', 'Family Jewels': 'תכשיטי המשפחה',
    'City Museum': 'מוזיאון העיר', 'Pharaoh Relics': 'אוצרות פרעה', 'Neon Casino': 'קזינו ניאון', 'Count Room Cash': 'הקופה של הקזינו',
    'Union Bank': 'בנק האיחוד', 'Gold Bars': 'מטילי זהב', 'Helix Tech Lab': 'מעבדת הליקס', 'Prototype Chips': 'שבבים סודיים',
    'Police Evidence Vault': 'כספת הראיות של המשטרה', 'Your Own Case File': 'התיק הפלילי שלכם', 'Federal Reserve': 'הבנק הפדרלי', 'The Midnight Diamond': 'יהלום חצות',
    // job types
    'Standard Job': 'עבודה רגילה', 'No surprises. Probably.': 'בלי הפתעות. כנראה.', 'Blackout': 'הפסקת חשמל', 'All lights out. Guards on edge.': 'כל האורות כבויים. השומרים דרוכים.',
    'K-9 Night': 'ליל הכלבים', 'Extra dogs on patrol.': 'עוד כלבים בסיור.', 'High Security': 'אבטחה מוגברת', 'Twice the cameras and lasers.': 'פי שניים מצלמות ולייזרים.',
    'VIP Delivery': 'משלוח VIP', 'Much more loot, more guards.': 'הרבה יותר שלל, יותר שומרים.', 'Skeleton Crew': 'צוות מצומצם', 'Fewer guards, smaller payout.': 'פחות שומרים, פחות כסף.',
    'Silent Alarm': 'אזעקה שקטה', 'Police arrive after 100 seconds.': 'המשטרה מגיעה אחרי 100 שניות.', 'Inspector Kane is waiting for you.': 'המפקח קיין מחכה לכם.',
    'Crack the safe': 'פיצוח הכספת', 'Hack the vault': 'פריצה לכספת הראשית', 'Steal 3 artifacts': 'גניבת 3 פריטים',
    // gadgets
    'Lucky Coin': 'מטבע מזל', 'Throw it. Guards go look.': 'זורקים, והשומרים הולכים לבדוק.', 'Smoke Bomb': 'פצצת עשן', 'Blocks sight. Breaks a chase.': 'חוסמת ראייה ועוצרת מרדף.',
    'Sleep Dart': 'חץ הרדמה', 'Drops the closest visible human.': 'מרדים את האדם הקרוב ביותר.', 'EMP Charge': 'פצצת EMP', 'Kills cameras, lasers, drones nearby.': 'משביתה מצלמות, לייזרים ורחפנים.',
    'Juicy Steak': 'סטייק עסיסי', 'Dogs forget all about you.': 'הכלבים שוכחים מכם לגמרי.', 'Patch Up': 'חבישה', 'Heal one heart.': 'מרפאת לב אחד.',
    // perks
    'Soft Soles': 'סוליות רכות', 'Your footsteps carry 45% less far.': 'הצעדים שלכם נשמעים 45% פחות רחוק.', 'Quick Hands': 'ידיים זריזות', 'Pick, crack and hack 40% faster.': 'פריצת מנעולים, כספות ומחשבים מהירה ב-40%.',
    'Shadow Cloak': 'גלימת צללים', 'You are noticed 35% slower.': 'מבחינים בכם 35% לאט יותר.', 'Adrenaline': 'אדרנלין', '+18% speed while being chased.': 'מהירות גבוהה ב-18% בזמן מרדף.',
    'Fence Friend': 'חבר בשוק השחור', 'All loot is worth 30% more.': 'כל השלל שווה 30% יותר.', 'Long Dash': 'זינוק ארוך', 'Dash goes 45% further.': 'הזינוק מגיע 45% רחוק יותר.',
    'Tough Skin': 'עור של פיל', '+1 max heart, and heal 1 now.': 'לב נוסף, וריפוי של לב אחד עכשיו.', 'Ghost Step': 'צעד רפאים', 'Invisible for 0.8s after a dash.': 'בלתי נראים ל-0.8 שניות אחרי זינוק.',
    'Sticky Fingers': 'אצבעות דביקות', 'Grab loot from further away.': 'אוספים שלל מרחוק.', 'Rubber Suit': 'חליפת גומי', 'Ignore the first hit of every heist.': 'הפגיעה הראשונה בכל שוד לא נחשבת.',
    'Dog Whisperer': 'הלוחש לכלבים', 'Dogs barely notice you.': 'כלבים כמעט לא שמים לב אליכם.', 'Backdoor': 'דלת אחורית', 'Cameras and lasers start offline for 30s.': 'מצלמות ולייזרים כבויים ב-30 השניות הראשונות.',
    'Chokehold': 'חניקה', 'Takedowns are permanent and work on SWAT.': 'מי שהורדם לא מתעורר. עובד גם על ימ"מ.', 'Deep Pockets': 'כיסים עמוקים', '+1 of every gadget, right now.': 'עוד אחד מכל גאדג\'ט, עכשיו.',
    'Escape Artist': 'אמן הבריחה', 'Drop a smoke cloud whenever you are hit.': 'ענן עשן משתחרר בכל פעם שנפגעים.', 'Sixth Sense': 'חוש שישי', 'Sense guards through walls from afar.': 'מרגישים שומרים מרחוק, דרך קירות.',
    'Second Wind': 'נשימה שנייה', 'Heal 1 heart after an unseen heist.': 'ריפוי לב אחד אחרי שוד בלי להיראות.', 'Acrobat': 'אקרובט', 'Dash straight through lasers.': 'זינוק ישר דרך לייזרים.',
    'Light Frame': 'קלי רגליים', '+10% movement speed.': 'תנועה מהירה ב-10%.',
    // upgrades
    'Padded Vest': 'אפוד מרופד', '+1 starting heart': 'עוד לב בתחילת הדרך', 'Seed Money': 'כסף התחלתי', '+$200 at the start of a run': 'עוד $200 בתחילת כל סבב',
    'Starter Kit': 'ערכה למתחילים', '+1 coin and smoke per level': 'עוד מטבע ופצצת עשן לכל רמה', 'Wide Network': 'קשרים בכל מקום', 'One more perk to choose from': 'עוד טריק לבחירה',
    'Better Sneakers': 'נעליים משופרות', '+4% speed per level': 'מהירות גבוהה ב-4% לכל רמה', 'Street Name': 'שם ברחוב', '+20% reputation per level': 'מוניטין גבוה ב-20% לכל רמה',
    // title and menus
    'NIGHT': 'שוד', 'HEIST': 'לילי', 'Sneak in. Grab it. Vanish.': 'להתגנב. לחטוף. להיעלם.', 'CONTINUE  (heist {0}/{1})': 'המשך (שוד {0}/{1})', 'NEW RUN': 'משחק חדש', 'DROP SAVED RUN?': 'למחוק משחק שמור?',
    'DAILY HEIST': 'השוד היומי', 'DAILY HEIST  {0}': 'השוד היומי  {0}', 'Tap again to drop your saved run': 'לחצו שוב כדי למחוק את המשחק השמור', 'HIDEOUT': 'המחבוא', 'HOW TO': 'איך משחקים',
    'Best haul {0}    Wins {1}': 'שלל שיא {0}    ניצחונות {1}', 'Same daily heist for everyone. Compare hauls!': 'אותו שוד יומי לכולם. מי גנב הכי הרבה?',
    'SOUND ON': 'צליל פועל', 'SOUND OFF': 'צליל כבוי', 'MUSIC ON': 'מוזיקה פועלת', 'MUSIC OFF': 'מוזיקה כבויה', 'LEFT HAND': 'יד שמאל', 'RIGHT HAND': 'יד ימין',
    'THE HIDEOUT': 'המחבוא', 'Reputation: {0}': 'מוניטין: {0}', 'MAXED': 'הושלם', '{0} REP': '{0} מוניטין', 'BACK': 'חזרה',
    'HOW TO BE A THIEF': 'איך להיות גנב', 'THE LAW': 'זרוע החוק', 'KNOW YOUR ENEMY': 'דע את האויב',
    'Move': 'תנועה', 'Drag one thumb anywhere on the left. A gentle push sneaks silently, a full push runs and makes noise.': 'גררו אגודל בצד שמאל של המסך. דחיפה עדינה מתגנבת בשקט, דחיפה מלאה רצה ועושה רעש.',
    'Light cones': 'אלומות אור', 'Stay out of them. You are much harder to see in dark rooms, so flip the light switches.': 'אל תיכנסו אליהן. בחדרים חשוכים קשה הרבה יותר לראות אתכם, אז כבו את האור.',
    'Big button': 'הכפתור הגדול', 'Tap to hide, crawl through vents or knock out a guard from behind. Hold to pick locks, hack and crack safes.': 'לחיצה: להתחבא, לזחול בפתח אוורור או להרדים שומר מאחור. לחיצה ארוכה: לפרוץ מנעולים, מחשבים וכספות.',
    'Dash': 'זינוק', 'A quick burst. You cannot be grabbed or tased while dashing.': 'פרץ מהיר. בזמן זינוק אי אפשר לתפוס או לחשמל אתכם.',
    'Gadget': 'גאדג\'ט', 'Coins distract, smoke breaks a chase, EMP kills cameras. The small button swaps gadgets.': 'מטבע מסיח את הדעת, עשן עוצר מרדף, EMP משבית מצלמות. הכפתור הקטן מחליף גאדג\'ט.',
    'The job': 'המשימה', 'Steal the prize, then get back to the green van. Eight heists to retire. Lose all hearts and you are busted.': 'גנבו את הפרס וחזרו לנקודה הירוקה. שמונה מעשי שוד ואפשר לפרוש. נגמרו הלבבות? נתפסתם.',
    'ONE LAST JOB': 'עבודה אחת אחרונה', 'PICK A JOB': 'בחרו עבודה', 'Heist {0} of {1}': 'שוד {0} מתוך {1}', 'Daily {0}': 'יומי {0}', 'SAVE & QUIT': 'שמירה ויציאה',
    'CLEAN GETAWAY!': 'בריחה מושלמת!', 'Contract': 'תשלום', 'Loot': 'שלל', 'TOTAL': 'סך הכול', 'NEXT': 'הלאה',
    'Ghost: never spotted': 'רוח רפאים: אף אחד לא ראה', 'Clean hands: no takedowns': 'ידיים נקיות: בלי להרדים אף אחד', 'Speedy: under {0}s': 'זריזות: פחות מ-{0} שניות', 'Everything must go: all loot': 'ניקיתם הכול: כל השלל',
    'LEARN A NEW TRICK': 'לומדים טריק חדש', 'Pick one. It lasts for the whole run.': 'בחרו אחד. הוא נשאר עד סוף הסבב.', 'BLACK MARKET': 'השוק השחור', 'Stock up before the next job': 'הצטיידו לפני העבודה הבאה',
    'Owned: {0}': 'יש לכם: {0}', '{0}/{1} hearts': '{0}/{1} לבבות', 'TO THE JOBS': 'לעבודות',
    'LEGEND!': 'אגדה!', 'BUSTED!': 'נתפסתם!', 'ESCAPED!': 'ברחתם!', 'The Midnight Diamond is yours. Time to retire.': 'יהלום חצות שלכם. אפשר לפרוש.', 'Caught on heist {0} of {1}': 'נתפסתם בשוד {0} מתוך {1}',
    'New best haul!': 'שיא חדש!', 'Total haul': 'סך כל השלל', '+{0} reputation    {1} unseen heists': 'מוניטין: {0}    מעשי שוד בלי להיראות: {1}',
    'SHARE SCORE': 'שיתוף תוצאה', 'PLAY AGAIN': 'עוד משחק', 'MENU': 'תפריט', 'Copied! Paste it in the family chat': 'הועתק! הדביקו בקבוצה המשפחתית', 'Could not copy': 'ההעתקה נכשלה', 'Sharing is not available here': 'אי אפשר לשתף מכאן',
    'NIGHT HEIST daily {0}: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!': 'שוד לילי, האתגר היומי {0}: גנבתי {1}, השלמתי {2}/{3} מעשי שוד, {4} בלי להיראות. נראה אתכם!',
    'NIGHT HEIST: {1} stolen, {2}/{3} heists, {4} unseen. Beat that!': 'שוד לילי: גנבתי {1}, השלמתי {2}/{3} מעשי שוד, {4} בלי להיראות. נראה אתכם!',
    'LYING LOW': 'הפסקה', 'Your tricks will show up here': 'הטריקים שלכם יופיעו כאן', 'RESUME': 'המשך', 'GIVE UP RUN': 'ויתור על הסבב',
    // in the heist
    'HIDDEN': 'מוסתר', 'IN LIGHT': 'באור', 'IN SHADOW': 'בצל', 'ALARM  {0}s': 'אזעקה  {0}', 'SECURITY OFF {0}s': 'אבטחה כבויה {0}',
    'EXIT': 'יציאה', 'K.O.': 'הרדמה', 'CRACK': 'פיצוח', 'HACK': 'פריצה', 'STEAL': 'גניבה', 'HIDE': 'מחבוא', 'CRAWL': 'זחילה', 'LIGHTS': 'אור', 'SEALED': 'אטום', 'PICK': 'פריצה',
    'Get back to the van!': 'חזרו לנקודה הירוקה!', 'Hack the terminals  {0}/{1}': 'פרצו למחשבים  {0}/{1}', 'Steal the artifacts  {0}/{1}': 'גנבו את הפריטים  {0}/{1}', 'Crack the safe: {0}': 'פצחו את הכספת: {0}',
    'Got it: {0}. Now get out!': 'השגתם: {0}. עכשיו לברוח!', 'Laser tripped!': 'חציתם לייזר!', 'Silent alarm! Police are here!': 'אזעקה שקטה! המשטרה כאן!', 'Backup called in!': 'הוזעקה תגבורת!', 'Camera caught you!': 'מצלמה קלטה אתכם!',
    'KEYCARD': 'כרטיס כניסה', 'Keycard: every lock is open': 'כרטיס כניסה: כל המנעולים נפתחו', '+1 HEART': 'עוד לב', '+1 GADGET': 'עוד גאדג\'ט', 'ZZZ': 'חררר', 'Sealed. Hack the terminals first.': 'אטום. קודם פרצו למחשבים.', 'UNLOCKED': 'נפתח',
    'Cameras and lasers offline for 32s': 'מצלמות ולייזרים כבויים ל-32 שניות', 'Vault door released!': 'דלת הכספת נפתחה!', 'JACKPOT': 'קופה!', 'No human target in sight': 'אין אף אדם בטווח ראייה',
    'MAN DOWN!': 'יש פצוע!', 'FOUND YOU!': 'מצאתי אותך!', 'GOTCHA!': 'תפסתי אותך!', 'BLOCKED': 'נחסם', '"I know you are here, thief."': '"אני יודע שאתה כאן, גנב."',
    'Left thumb: push gently to sneak, fully to run': 'אגודל שמאל: דחיפה עדינה מתגנבת, מלאה רצה', 'Right thumb: push gently to sneak, fully to run': 'אגודל ימין: דחיפה עדינה מתגנבת, מלאה רצה', 'WASD to run, hold Shift to sneak': 'ריצה עם WASD, התגנבות עם Shift',
    'Follow the gold arrow. Stay out of the light cones': 'עקבו אחרי החץ הזהוב. התרחקו מאלומות האור', 'Hidden! Wait for them to pass': 'התחבאתם! חכו שיעברו', 'Behind him: tap K.O.!': 'אתם מאחוריו: לחצו על הרדמה!',
    'Hold the big button': 'לחיצה ארוכה על הכפתור הגדול', 'Hold Space': 'החזיקו את מקש הרווח', 'Locked. Hold the big button to pick it': 'נעול. לחיצה ארוכה על הכפתור הגדול תפרוץ', 'Locked. Hold Space to pick it': 'נעול. החזיקו את מקש הרווח כדי לפרוץ',
    'Run! Break line of sight, dash or drop smoke': 'לברוח! היעלמו מהעין, זנקו או זרקו עשן', 'Space': 'רווח',
};
