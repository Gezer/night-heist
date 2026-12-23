// Story lines. Text is English source; Hebrew lives in i18n.ts.
// The thief's gender stays open in both languages. Pixel's too: no gendered verbs or adjectives in Hebrew.
/** who: a character id used for the portrait. */
export type Who = 'thief' | 'nina' | 'gus' | 'pixel' | 'kane';
export interface Line { who: Who; text: string }
export const CAST: Record<Who, { name: string; color: string }> = {
    thief: { name: 'You', color: '#f2f0ff' },
    nina: { name: 'Nina', color: '#ff9ad0' }, // the planner
    gus: { name: 'Gus', color: '#ffd45e' }, // the driver
    pixel: { name: 'Pixel', color: '#5cf2e0' }, // the hacker
    kane: { name: 'Inspector Kane', color: '#ff4a5a' },
};

const thief = (text: string): Line => ({ who: 'thief', text });
const nina = (text: string): Line => ({ who: 'nina', text });
const gus = (text: string): Line => ({ who: 'gus', text });
const pixel = (text: string): Line => ({ who: 'pixel', text });
const kane = (text: string): Line => ({ who: 'kane', text });

/** Keys: 'c1'..'c10' before a chapter, 'b1'..'b10' before its boss, 'w1'..'w10' after winning it. */
export const SCENES: Record<string, Line[]> = {
    // 1. Pawn shop: the crew meets
    c1: [
        nina('Welcome to the crew. One day we will get our hands on the Midnight Diamond.'),
        thief('And today?'),
        nina('Today, a pawn shop. Everyone starts small.'),
        gus('I am the driver. I know every shortcut, and every pothole knows me.'),
        pixel('I do computers. And snacks. Mostly snacks.'),
    ],
    b1: [
        nina('Bad news. Sergeant Brick took the night shift.'),
        pixel('When he charges, he does not turn. Not even for walls.'),
        thief('Walls. Noted.'),
    ],
    w1: [
        gus('The whole street heard that bang! What did you hit him with?'),
        thief('Nothing. He found the wall all by himself.'),
        nina('And how is the wall?'),
        thief('Shaken, but it will recover.'),
        kane('Somebody clever was here. Finally. I was getting bored.'),
    ],
    // 2. Mansion: the dog called Loot
    c2: [
        nina('Hillside Mansion. Forty rooms, two owners, one very tired butler.'),
        gus('And dogs. Why did nobody mention dogs?'),
        pixel('They follow your smell. So maybe a shower first?'),
        thief('I brought a steak.'),
        gus('For the dogs, right? Right?'),
    ],
    b2: [
        pixel('Mama Wolf is here. One whistle, one more dog.'),
        gus('My mother whistles like that when dinner is ready.'),
        nina('Does it work?'),
        gus('I have never been late for dinner.'),
    ],
    w2: [
        thief('The jewels are in the bag. So is a puppy.'),
        nina('No. We are not keeping him.'),
        gus('Too late. His name is Loot.'),
        pixel('Loot just ate my sandwich.'),
    ],
    // 3. Museum: Kane opens a file
    c3: [
        nina('The City Museum. Cameras, lasers and one very old pharaoh.'),
        thief('How old?'),
        pixel('Older than Gus\'s van. Just barely.'),
        gus('It is not old, it is vintage!'),
    ],
    b3: [
        nina('Detective Fox is inside. He checks every hiding spot.'),
        pixel('He once pulled a cleaner out of a closet in the middle of a nap.'),
        thief('So it is not just luck.'),
    ],
    w3: [
        nina('Pharaoh\'s treasure! Three thousand years old! Just do not drop it.'),
        thief('Define "drop".'),
        kane('I opened a file on you today. A lovely, thick file.'),
        thief('Is there a photo? Only from my good side.'),
    ],
    // 4. Casino: first meeting with Kane, Gus is caught
    c4: [
        nina('Neon Casino. The cash is waiting, and so is a lot of heavy stuff.'),
        pixel('Drones in every corner. I told them a joke. Nothing.'),
        gus('Why not just win at roulette? I have a system.'),
        nina('Your system cost us the last van.'),
    ],
    b4: [
        kane('Good evening. Inspector Kane. We meet at last.'),
        thief('I pictured somebody taller.'),
        kane('Everyone says that. Go on, run. I like it when they run.'),
        pixel('He is too calm. That is never a good sign.'),
    ],
    w4: [
        thief('We did it! Gus, drive! Gus?'),
        pixel('He is at the roulette table. In handcuffs.'),
        kane('You got the money, I got the driver. Do we have a deal?'),
        nina('They are taking him to Stonegate Prison. Right. New plan.'),
    ],
    // 5. Prison: getting Gus back
    c5: [
        gus('Hello? I only get one call. Did anyone feed Loot?'),
        nina('We are coming to get you out. I am driving.'),
        gus('Then maybe I will stay here.'),
        pixel('Half the prison are his cousins. Free anyone you can.'),
    ],
    b5: [
        nina('Last wing. Commander Steel is guarding it, with flashbangs.'),
        thief('What do those do?'),
        pixel('Like a family photo with flash, but nobody says "cheese".'),
    ],
    w5: [
        gus('You came for me!'),
        nina('Of course. Somebody has to fix what I did to the van.'),
        gus('What did you do to the van?'),
        pixel('Technically, it is still a van.'),
        kane('They broke into a prison. Who breaks INTO a prison?'),
    ],
    // 6. Bank: the big leagues
    c6: [
        nina('Union Bank. A real vault, a real drill, real trouble.'),
        gus('I brought a drill!'),
        pixel('That one is for hanging shelves.'),
        gus('And look how straight our shelves are.'),
    ],
    b6: [
        pixel('They have a robot. It is called the Overseer, and it scans everything.'),
        gus('Knock on wood. Knock on wood. Knock on wood.'),
        pixel('An EMP will switch it off for a few seconds.'),
        thief('Finally, a guard with an off button.'),
    ],
    w6: [
        gus('Gold! Do you know how much this weighs? My back!'),
        nina('Do you know how much it is worth?'),
        gus('My back feels wonderful.'),
        kane('You are getting better. It worries me. It is also a little touching.'),
    ],
    // 7. Harbor: the Director and an odd old video
    c7: [
        nina('A crown is being smuggled through the harbor. Royal, shiny, weighs a ton.'),
        pixel('Snipers and searchlights. Stay away from anything that glows.'),
        gus('Can I wait in a boat?'),
        nina('You get seasick in the bath.'),
    ],
    b7: [
        pixel('Every camera here belongs to one man. They call him the Director.'),
        thief('Does he make movies?'),
        pixel('Only one kind. You run, he watches.'),
        nina('Then let us spoil the ending for him.'),
    ],
    w7: [
        gus('So, how do I look in a crown?'),
        nina('Like somebody who is taking it off right now.'),
        pixel('Strange. The Director has a video of you. From ten years ago.'),
        thief('Ten years ago I did not even live in this city.'),
    ],
    // 8. Lab: the video is a fake
    c8: [
        nina('Helix Tech Lab. They have a chip that can tell if a video is fake.'),
        pixel('We need it. For work. And a little bit for games.'),
        nina('Mind the floor. Some of the tiles set off the alarm.'),
        gus('Like Grandma\'s house right after mopping.'),
    ],
    b8: [
        pixel('Good news: only two of them are left inside.'),
        thief('And the bad news?'),
        pixel('Mama Wolf and the Overseer. They made friends.'),
        gus('Dogs and a robot? Who takes who for a walk?'),
    ],
    w8: [
        pixel('The chip works. That old video of you? Fake.'),
        thief('I knew it! That was never my hat.'),
        nina('Somebody wanted the police to chase you. The question is why.'),
        pixel('The answer is in your police file.'),
        gus('Please tell me they keep it in a coffee shop.'),
    ],
    // 9. Evidence vault: the twist
    c9: [
        nina('The Police Evidence Vault. The best guarded basement in town.'),
        gus('Hold on. We are breaking into the police. On purpose.'),
        thief('I just want to read a little about myself.'),
        pixel('While you are there, bring a stapler. The police have great staplers.'),
    ],
    b9: [
        nina('Detective Fox and the Director, together. They are waiting for you.'),
        pixel('One checks every closet, the other watches every camera.'),
        thief('So no closets and no cameras. Piece of cake.'),
        gus('The engine is running. In a minute, so am I.'),
    ],
    w9: [
        nina('Here it is. The Midnight Diamond was stolen ten years ago.'),
        pixel('By the Director. Then he edited the video and put you in it.'),
        thief('And where is the diamond now?'),
        nina('In his private safe, at the Federal Reserve.'),
        kane('Interesting. Nobody ever showed me that page.'),
    ],
    // 10. The Midnight Diamond
    c10: [
        nina('The last job. The Federal Reserve. Everybody will be there.'),
        gus('Everybody? Even the dogs?'),
        pixel('Dogs, drones, robots. All that is missing is a DJ.'),
        thief('For ten years they chased me for stealing it. Time I actually did.'),
    ],
    b10: [
        kane('I read that page. I know you did not steal it back then.'),
        thief('So I can go?'),
        kane('Back then you did not. Tonight you do. And I am still a policeman.'),
        thief('Fair point.'),
        kane('Ready? Three, two, one...'),
    ],
    w10: [
        kane('The Director is in handcuffs. You cleared your name, and the safe.'),
        kane('I am closing my eyes and counting to a hundred. Slowly. Very slowly.'),
        gus('Loot is guarding the diamond. He has licked it twice already.'),
        nina('So that is it? We retire?'),
        thief('Sure. Right after one more job. A small one.'),
    ],
};
