# Reaper: a desktop companion

The reaper from the webspace, loose on your desktop. He floats around your screen, naps when you step away, and holds a ring of abilities, some useful and some just for show. There is an idle game in him too, a little garden: the souls you earn grow moss sprites, which gather more while you're away, and which he reaps into ghosts to hunt. He can also talk: ask him things and he answers in character, using Claude or a free model that runs on your own computer. While he's at it he can set reminders and timers, look at your screen, work with your clipboard, and remember things about you.

He lives in a transparent window that stays on top of everything. Clicks pass through to your apps everywhere except on the reaper himself and on his effects.

## Getting him

**[Download the latest release](https://github.com/dylan3737/y2k-site/releases/latest)** and pick the file for your computer:

| Computer | File |
|---|---|
| Mac with Apple silicon | `Reaper-…-mac-arm64.dmg` |
| Intel Mac | `Reaper-…-mac-x64.dmg` |
| Windows | `Reaper-…-win-x64.exe` |
| Linux | `Reaper-…-linux-x86_64.AppImage` |

The builds aren't code-signed, so the first launch needs one extra step:

- **macOS:** right-click the app and choose **Open**.
- **Windows:** choose **More info**, then **Run anyway**.
- **Linux:** mark the AppImage as executable first.

Or run it from source:

```bash
cd desktop
npm install
npm run fetch-llama
npm start
```

`npm run fetch-llama` fetches the program that runs the free mind (see [The free mind](#the-free-mind)). Without it, everything else works and the free mind says its engine is missing.

## Handling him

The first time he appears, he shows you around: a few steps at the top of the screen (drag him, open his ring, open the Garden, raise a first moss sprite, take the dragon egg, and Speak), each waiting until you have done it. Skip it any time; say **guide** to Speak to see it again.

| Do this | And he… |
|---|---|
| Click him | opens his ring of abilities |
| Right-click him | shows the tray menu |
| Drag him and let go gently | kneels and rests; soul refills fast |
| Fling him | flies off, bouncing off the screen edges, or onto the next monitor through an edge it touches |
| Drag him past the edge of a monitor and let go | lands on the monitor next to it |
| Drop files on him | eats them: they go to the Trash or Recycle Bin, so you can still get them back |
| Rub the cursor back and forth over him | reacts (grudgingly) |
| Leave the computer for 3 minutes | falls asleep, and tells you how long you were gone, and what the garden gathered, when you're back |
| Start the day | greets you with how many reminders are due today |
| Press **Ctrl+Alt+R** (**⌘⌥R** on a Mac) | vanishes and reappears at your cursor, even on another monitor |
| Press **Ctrl+Alt+Space** (**⌘⌥Space**) | appears at your cursor with Speak open |

The tray icon has the same commands, plus:

- **Wander:** on or off.
- **Talk on his own**
- **Sounds:** turn his sounds on or off.
- **Garden on screen:** show or hide the garden's workers. Hidden ones still gather.
- **Roam between screens:** on or off. Only offered with more than one monitor. See [More than one monitor](#more-than-one-monitor).
- **Hide**
- **Open at login:** macOS and Windows only.
- **Forget what he remembers**
- **Quit**

## More than one monitor

With several monitors, he roams across all of them. Wherever the edge of one monitor touches another, there's a doorway: now and then he wanders through it, a fling carries him through, and you can drag him across.

- He comes out at the same place on your desktop, so with monitors of different heights (portrait, landscape, portrait, say) he only crosses where they actually meet.
- Monitors with a gap between them, or that only touch at a corner, have no doorway.
- His cards, his ring and his reminders go with him.
- He doesn't wander off in the middle of something: while Summon or a screen effect is running, he stays put.
- **Ctrl+Alt+R** (**⌘⌥R**) still brings him to the cursor, whichever monitor it's on.
- **Roam between screens** in the tray menu keeps him on one monitor.

## Abilities

Soul is the meter under him. It refills in several ways:

- Slowly over time.
- Quickly while he rests.
- In a burst when you come back to the computer.
- When he catches ghosts or eats files.

When it's low, he fades.

| Ability | Soul | What it does |
|---|---|---|
| **Speak** | free | A chat card. Ask him anything. See [Speak](#speak). |
| **Slash** | 20 | His scythe cuts a picture of your screen in two; the halves slide apart over a void and close again. Nothing on your screen is changed. During a hunt, it catches every ghost. |
| **Shatter** | 25 | He strikes where your cursor is: the screen cracks like glass, the shards fall away over a void, then fly back into place. Only a picture breaks. During a hunt, it catches every ghost. |
| **Glitch** | 15 | A second and a half of Y2K corruption: the colours split, the screen tears into slices, blocks smear and scanlines roll, then the signal comes back. |
| **Vortex** | 25 | A black hole opens at your cursor and the whole screen spirals into it, then it spits everything back out. Loose ghosts get pulled in. |
| **Burn** | 30 | The screen catches fire at the edges and burns away like paper, with glowing embers and sparks, down to darkness; then it un-burns. |
| **Melt** | 20 | The screen sags and drips downward like hot wax in uneven columns, then snaps back into shape. |
| **Soul Rip** | 20 | The patch of screen at your cursor tears loose as a pale ghost, drifts over to him and is swallowed; the hole it left fills back in. |
| **Summon** | 40 | The Gathering: every moss sprite in the [Garden](#the-garden) bursts into its ghosts at once, for one big hunt. Sometimes a **wraith** answers too. See [Reaping and the hunt](#reaping-and-the-hunt). |
| **Hourglass** | 10 | A focus timer (5, 15, 25 or 50 minutes). Sand drains in a ring around him; hover over him to see the time left. On a Mac the minutes and seconds left (12:34) also show beside his icon in the menu bar. When it runs out, a bell rings, you get a notification, and he offers a 5-minute break or another round. |
| **Raven** | 5 | A reminder. When it's due, a raven flies in with your note, and you get a notification. Snooze it or mark it done. Reminders are kept if you quit and reopen the app. |
| **Garden** | free | Your banked souls and your workers. See [The Garden](#the-garden). |
| **Hum** | 5 | A slow minor music-box tune over a drone. Cast again to stop it. |
| **Vanish** | free | He fades into the corner and stays quiet for 30 minutes. Click him to bring him back. |

## The Garden

The Garden is an idle game. It banks **souls**, which are yours to keep. (The meter under him is his own soul: his energy, which drains and refills. The two are separate.) In the code and in older versions it's called the Crypt.

You earn souls by using him:

| Deed | Souls |
|---|---|
| A ghost caught in a hunt | 10 (30 for a spirit-light) |
| A file he eats | 5 |
| A finished Hourglass | 1 for each minute; one finished within 90 minutes of the last is a **streak**, and each earlier glass in it adds a tenth (up to half again) |

Souls raise **moss sprites**: small round moss creatures, each tending a sprout. The first costs 25, and each one after costs 25% more than the last, counting only the workers you have: one you reaped is gone, and does not make the next dearer. The garden holds 8 workers at the first rank, and 5 more with each rank. Every sprite gathers 1.5 souls an hour, all the time: while you work, while you're away, and while the app is shut.

- When you come back to the computer, he tells you what the garden gathered while you were gone.
- When the app was shut or the computer asleep, they are paid for up to 8 hours of it.
- Up to sixteen workers live along the bottom of your screen. Each works a while, then wanders somewhere new; now and then one hops, looks about or naps. They hop out of his way when he comes near. **Pick one up** and it dangles from your cursor; let go and it drops to the ground and works there. Each half fades while your cursor is over it.

#### Workers

Higher ranks open other workers, each its own creature (all pixel art). Each counts toward the garden for the price of the next moss sprite, times its own price:

| Worker | Opens at | Price | What it does |
|---|---|---|---|
| **Moss sprite** | | ×1 | Gathers 1.5 souls an hour; its sprout grows up to six ghosts, one an hour. |
| **Snail** | Ghost catcher | ×2 | Inches along with a little garden on its shell. Gathers twice as much; the flower on its shell grows a ghost every two hours, three at most. |
| **Frog** | Ghost catcher | ×1.5 | Sits on its lily pad, blinks, and hops now and then. Gathers half as much again; the lotus on its pad grows a ghost every hour and a half, four at most. |
| **Bee** | Soul warden | ×2.5 | Buzzes from worker to worker and pollinates one now and then: it grows a ghost on the spot. Each worker once an hour; the bees, between them, once every 20 minutes. Three at most. |
| **Lantern child** | Shade hunter | ×2.5 | A small ghost who holds up a paper lantern on a stick; the lantern warms from grey to gold as it fills with light. Gathers half as much again; a ghost every hour and a quarter, six at most. Three at most. |
| **Robin** | Shade hunter | ×3 | Hops about, pecks, and sings. Good company for the garden. Two at most. |
| **Will-o'-wisp** | Shade hunter | ×3 | A small floating flame that drifts over the sprites. Every sprout grows a quarter faster for each one. Three at most. |
| **Ladybug** | Shade hunter | ×3 | Crawls along the bottom of the screen, and now and then flies up onto the **top edge of one of your open windows** (the part nothing covers) to crawl along it. It goes with the window when you drag it, and drops back down when the window is closed or covered. Each makes spirit-lights 5% more likely in a hunt, on top of the Ghost lure. Three at most. |
| **Egg tender** | Soul warden | ×1 | A small hooded keeper with a warm brick. It needs a dragon, and stays beside the dragon's egg: the egg warms three times as fast (8 more warmth an hour). Useful after ascension, when a new egg waits. Gathers nothing. |

The sprite, the snail, the frog and the lantern child grow ghosts and can be reaped. The rest can't, and gather nothing: their help is their job.

(Older saves carry over: skeletons became moss sprites, ghouls and toadstools snails, lantern bearers wisps; bats, and the moths and tomb toads that came later, moss sprites.)

### Reaping and the hunt

A moss sprite's **sprout grows** as it works, so you can see how ripe it is: a seedling holds one ghost, and it grows one more for every hour, up to six, when it is in full bloom and glows.

**Drag him onto a sprite** (it lights up under his feet) and let go: he reaps it. It bursts into its ghosts and is gone for good: buy another from the garden when you want one. A short hunt begins (6 seconds, and 1.5 more for each ghost, up to half a minute). Click them to catch them:

- Most are ghosts; now and then one is a **spirit-light**, a glowing orb worth three.
- Each caught banks 10 souls (30 for a spirit-light) and scores 10 points (30 for a spirit-light), times the **combo**: catches less than 1.2 seconds apart build it, up to ×5.
- Ghosts that get away are lost.
- Slash during a hunt catches every ghost still loose.

Points add up to a **score** that climbs ranks. Each new rank pays souls once:

| Rank | Score | Pays |
|---|---|---|
| Groundskeeper | 0 | |
| Ghost catcher | 300 | 40 |
| Soul warden | 1,000 | 120 |
| Shade hunter | 5,000 | 300 |
| Wraith lord | 14,000 | 800 |
| The Reaper's hand | 70,000 | 2,500 |

**Summon is the Gathering**: he calls every moss sprite, snail, frog and lantern child at once. All of them burst into their ghosts, with one more ghost for each sprite past the first, for one big hunt, and all are gone for good, so you buy your garden again. So the choice is a snack or a feast: reap one now, or let them grow and pay 40 of his soul to gather them all. About one Gathering in four (never more than four in a row without one), something else answers the call: once the hunt is over a **wraith** rises (see [Wraiths](#wraiths)). With no sprites yet, Summon plants the first one.

### The dragon

Open **Dragon** from his ring. An egg turns up in the garden: take it, and raise what hatches.

- **The egg** has an element, which shows in its shell's speckles and later in its wings: **Ember** (bronze), **Frost** (ice blue), **Shadow** (violet) or **Storm** (teal). Every dragon is bone white with gold horns, and a gold moon on its tail. It hatches when it is warm enough: it warms slowly on its own, a little each time you click it (up to 20 a day), and most from every finished Hourglass.
- **Growing:** hatchling, drake, wyvern, elder. It grows with experience: training, finished Hourglasses, petting (a little a day), the ghosts it eats in hunts, and meals of souls. **Bond** (from care) makes it grow faster, and fades if it is left alone for days. **Energy** pays for training and comes back with time.
- **Its appetite:** it can only eat so much in a day, shown as **Hunger** on its card. Ghosts from hunts fill up to half of it; meals of souls (a bite, or fill it up) the rest, and a bigger dragon needs more souls a mouthful. Full, it eats no more until tomorrow. So it grows over weeks, whatever the garden holds.
- **Its favourite food is snails.** With snails in the garden, the card offers one, once a day: worth more than a day of meals, and a big boost to its bond. (Then you have one snail fewer.) Now and then it goes and stares at one.
- **Training** is of three kinds, and whichever it had most decides what it becomes as a wyvern:

| Path | Trained in | What it does |
|---|---|---|
| **Hunter** | Hunt | Breathes on ghosts in hunts and catches them: two as a wyvern, three as an elder, more with Old blood. |
| **Guardian** | Garden | Every sprout in the garden grows faster: a quarter as a wyvern, a half as an elder. |
| **Trickster** | Tricks | Petting it, it plays, and its play is worth souls. |

- **Treasure and its hoard:** now and then (every few minutes at most, fifteen a day) something shiny drifts across your screen: a star, a coin, a gem. The dragon spots it, swoops and catches it, and tucks it away in its **hoard**. (Click a treasure to send it at once.) The hoard is not on the screen: the dragon sleeps on it, so while it naps a glint of treasure shows under it, more as the hoard grows. Click it while it naps and it wakes and shows off its best find. Each pays souls, more from a bigger dragon, and about one in five is a **relic**, which levels up a lasting boost: **Star shard** (hunts pay more), **Old coin** (the garden gathers more), **Moon pearl** (it grows faster), **Ghost lantern** (more spirit-lights) and **Sand of ages** (hourglasses pay more), 5 levels each. Its card's **Hoard** tab lists them.
- **Guarding the garden:** now and then (every six minutes at most, twelve a day) a **shadow crow** swoops at your ripest sprout. As often as the dragon is watchful (a Guardian nearly always, others more as they grow) it goes after it by itself; click the crow to send it. Caught, the crow pays souls; if it gets there first, it pecks and flies off with one of the sprout's ghosts.
- **Armory:** what the forge makes stays with the dragon and shows on the Work tab: bronze at the first level, silver at the second, gold at the third.
- **Work:** the dragon never leaves the screen; it has jobs to do on it. **Spar** (no timer): it duels shadow ghosts above the garden, spending energy and learning a little each minute, until it is worn out, has had its fill (60 growth a day) or you press **Stop**. **Flight school** (Laps, Circuits or Marathon: 1, 4 or 8 hours, any hatched dragon): it flies laps round the edge of the screen and earns growth and bond, no souls. **Forge** (a drake or older): it works an armory at an anvil by the garden. Each of four pieces has three levels, each a few hours and some souls (150, 400, 900) that are lost if you call it off. **Barding** cuts training and sparring energy, **Claw caps** make sparring teach more, the **Gorget** brings its energy back faster, **Hoard mail** makes treasure and crows pay more souls. School and forging finish by themselves, even with the app shut. (An older save's expedition is simply over.)
- **Dragonbreath** (on its ring, a drake or older): it breathes across the screen and washes it in its element: heat, frost, shadow or lightning. It is drawn over the screen, not from a picture of it, so unlike Slash and the screen effects it never needs the screen-recording permission.
- **Its breath burst:** a drake or older builds up a burst of breath over 90 minutes (**Burst** in its ring shows how full). When it is ready, click Burst and aim: a ring follows your cursor; click, and it flies over and breathes there. On the garden, sprouts ripen: **Ember** gives two ghosts to each sprout it hits, **Frost** and **Storm** one, and **Shadow** one to every sprout on the screen. In a hunt, **Frost** freezes the ghosts it hits (they hang still, easy to catch) and **Storm** strikes them with lightning, caught at once.
- **On your desktop** it follows him about, its wings beating whenever it flies (or is carried), and now and then naps by the garden or perches at the top of your screen. Click it to pet it; double-click for its card.
- **Ascension (prestige):** an elder that has matured (4,500 growth) and has a bond of 60 or more can ascend. It returns as an egg of a new element, one **lineage** higher, and leaves **Dragon Scales**, which you keep for good. A higher lineage grows faster, and a lineage that has ascended twice can grow past elder, into an **Ancient**. Scales buy perks that last through every lineage:

| Perk | Levels | What it does |
|---|---|---|
| **Old blood** | 5 | +15% growth a level, and a hunter breathes on one more ghost |
| **Warm roots** | 5 | The whole garden gathers 10% more and grows 10% faster a level |
| **Gleam** | 3 | A glow, then an aura, then a blazing one |
| **Lore** | 3 | Tricks only an ascended line learns: it dives at a wraith (three strikes), then lights up finished hourglasses, then fetches a ghost that would get away |

**Heirlooms** are bought with the garden's souls, not scales, on the same Ascend tab: five, at 6,000, 15,000, 30,000, 50,000 and 80,000 souls. Each makes the dragon grow 3% faster, and its line keeps them through every ascension; an ascended egg also keeps a fifth of its relics' levels for each heirloom (all of them, with five).

### Wraiths

Wraiths come in five tiers, each stronger, with a little more time and new tricks. The next one you have not beaten answers, as far as your rank goes; once all are beaten, the king keeps coming.

| Tier | Answers a | Strikes | Time | Its tricks | Pays (first time: also) |
|---|---|---|---|---|---|
| **Wraith** | Groundskeeper | 12 | 20 s | | 40 souls (1 Dragon Scale and a relic) |
| **Hollow wraith** | Ghost catcher | 18 | 22 s | | 80 (2 scales, a relic) |
| **Grave wraith** | Soul warden | 26 | 25 s | phases: now and then strikes go through it | 140 (3, a relic) |
| **Wraith knight** | Shade hunter | 36 | 28 s | phases, and calls two **shades** that heal it unless you click them first | 220 (5, a relic) |
| **Wraith king** | Wraith lord | 50 | 32 s | phases, three shades | 320 (8, a relic) |

Each pays 30 souls more for each rank you hold. One rises after about one Gathering in four, or a drake or older **calls** one: **Wraith** in its ring, once every three hours, which tires it (40 energy). Your dragon fights alongside you, as it was trained: a **hunter** breathes on it (a strike every couple of seconds), a **guardian** holds it (it moves at half speed), a **trickster** taunts it (five seconds more); a dragon of an ascended line dives at it. And its **burst** works on any wraith: Ember (6) and Storm (5) wound it, Frost freezes it in place, Shadow blinds it (six seconds more).

### His Arts

Souls can be spent on the reaper himself, too: **Arts** on his ring.

| Art | Levels | What each level does | Costs |
|---|---|---|---|
| **Keen scythe** | 3 | A sprout he reaps by hand gives one more ghost | 400, 2,000, 8,000 |
| **Deep hood** | 3 | His abilities cost 10% less soul | 200, 800, 3,200 |
| **Quiet rest** | 3 | Resting, his soul comes back 25% faster | 100, 400, 1,600 |
| **Long reach** | 3 | Ghosts linger 15% longer before they get away | 120, 500, 2,000 |

The card's **Robes** tab dresses him: **Black gold** is his own; **Moonlit** (500 souls; it was Midnight), **Bone** (1,500), **Dusk rose** (2,500), **Moss** (4,000), **Twilight** (6,000), **Frostbite** (9,000), **Gold** (12,000), **Blood moon** (20,000) and **Void** (30,000) are bought once and worn whenever you like. Moonlit, Dusk rose, Twilight, Frostbite and Blood moon dress his iron scythe to match.

The **Blades** tab changes the scythe he swings when he reaps and cuts: **Iron** is his own; **Bone** (5,000), **Frost** (10,000), **Ember** (18,000) and **Gilded** (30,000) are bought once, and the **Wraithbane** (50,000) only by one who has beaten the wraith king.

### The altar and the shrines

For souls left over once everything else is bought, the **Altar** tab of his Arts card:

- **The altar** never runs out. Each offering adds 3% to the souls from gathering, hunts, deeds and wraiths, for good, and costs 30% more than the last: 2,000, then 2,600, then 3,400, and on.
- **Rouse** (a shrine), 2,000 souls: after your dragon has called a wraith, it can call another at once (it still needs the energy).

Speak knows all of it: "make an offering", "wield the frost blade", "buy an heirloom".

### Upgrades

Souls also buy upgrades, which change the rules instead of adding diggers. Each level costs more than the one before.

| Upgrade | Levels | What each level does | First level costs |
|---|---|---|---|
| **Green thumbs** | 10 | Every worker gathers 25% faster | 60 |
| **Deeper roots** | 3 | Time with the app shut pays for 12, then 16, then 24 hours | 90 |
| **Finer sand** | 3 | A finished Hourglass is worth 1.5, then 2, then 3 souls a minute | 120 |
| **Ghost lure** | 3 | 16%, then 22%, then 30% of a hunt's catches are spirit-lights (10% without it) | 80 |

**The second tier** is where the souls go once those are bought out. Each opens when its first-tier upgrade is complete (until then it says what it needs, and cannot be bought):

| Upgrade | Opens with | Levels | What each level does | First level costs |
|---|---|---|---|---|
| **Moonlit beds** | Green thumbs 10 | 10 | Every worker gathers another 10%, on top of Green thumbs | 9,000 (the last 360,000) |
| **Long vigil** | Deeper roots 3 | 3 | Time with the app shut pays for 48, 72, then 96 hours | 20,000 |
| **Gilded sand** | Finer sand 3 | 3 | A finished Hourglass is worth 3.5, 4, then 5 souls a minute | 8,000 |

Plain commands: `buy moonlit beds`, `buy long vigil`, `buy gilded sand`.

### Milestones

There are 17 milestones, such as planting your first moss sprite, catching 100 ghosts or finishing a 50-minute Hourglass. Each pays a soul bonus the first time you reach it, and he rings a bell and says so. The Crypt lists the ones still ahead, with what each pays.

### Using it

Each kind of worker in the Garden card has a **Shown / Hidden** switch: hidden ones keep working (and a Gathering still reaps them), just off the screen.

Open the **Garden** from his ring. It has three tabs: **Garden** (your workers, your rank and score, and raising more), **Upgrades** and **Milestones**. Speak can do the same ("plant two moss sprites", "buy green thumbs", "how's the garden?"), and so can the plain commands.

### Tuning the numbers

The rates and prices are at the top of `crypt.js` and `dragon.js`. `tools/pacing.mjs` plays the whole game with the real rules, as three kinds of user (casual, typical, heavy): sprouts ripening, looking in to reap, hunts at a catch rate, the helpers, and the dragon's life through ascension. It prints when things land, where the souls and the dragon's growth come from, and checks each against a target, so a change can be judged from what it does. `npm run test:quick` fails if a change misses the targets (`npm run pacing -- --check`).

```bash
npm run pacing
```

```bash
npm run pacing -- typical 60
```

The first prints the three over six weeks. The second prints a line a day for one of them over 60 days. With the current numbers, a typical user (nine hours a day on weekdays, looking in every 45 minutes, three hourglasses and a Gathering a day) has 5 workers in the first morning, 10 on day 2 and 25 by about day 16; reaches Wraith lord in week two and the top rank in week four; and hatches the egg on the first day, has a wyvern in week one, an elder by about day 15 and ascends it in week three.

## Speak

Speak can borrow one of four minds. Choose one in the card. The free one is the default.

| Mind | Cost | What you need | What he can do |
|---|---|---|---|
| **Free, on this computer** (the default) | Free | A one-time download of about 1.2 GB, offered in the card | Everything but Look; nothing leaves your computer |
| **Claude** | A fraction of a cent per reply | An Anthropic API key | Everything below, and the best answers |
| **Your own Ollama** | Free | [Ollama](https://ollama.com/) and a model, on your computer | Everything the model can manage |
| **None** | Free | Nothing | The [plain commands](#plain-commands) only |

The plain commands also step in when the chosen mind can't be reached: before the free mind's download, with no key, no network, or Ollama not running. With the free mind or Ollama, a clear command (a reminder, a timer, the Crypt, memory) is always done by the plain commands, straight away: they get times exactly right, which small models often don't.

### The free mind

The free mind is a small language model, **Qwen3 4B Instruct** (2.3 GB), that runs on your own computer: on the graphics card where it can (Metal on a Mac, Vulkan on Windows and Linux) and on the processor otherwise. The first time you open Speak, the card offers the download. It's kept in the app's data folder, and a download that's cut off carries on where it stopped.

The model runs in **llama-server**, from [llama.cpp](https://github.com/ggml-org/llama.cpp), a small program that comes with the app. It runs as its own process rather than inside the app, because Electron's memory allocator can't give a model this size the memory it needs. The app starts it when you first ask something and stops it after 10 minutes unused, so he costs no memory while he's quiet. It keeps about 16,000 tokens in view. It gets a short rulebook of its own and, with each question, only the abilities that question is about: a dozen everyday ones (timers, ravens, spells, his day, the clipboard, memory and the web) always, and a group such as the Garden, the dragon, Spotify, apps and files, GitHub, your project or changing himself when your words are about it, or the question before was (`freetools.js`). Its rulebook still lists which ask goes to which ability, and tells it to use one rather than say it can't. Where the words leave no doubt (a web address to read, the weather, "search the web", what you copied, "break my screen", "play Blue Monday"), his first step is made a call to that ability, and where they also say all it needs ("put on the midnight robe") the app makes the call and the model only words the result; the card still asks you wherever it asks for any call. If he says a thing is done and no ability was used, his words are taken back and he must use it, or say that it was not done. A clock time ("at 3pm") is worked out into minutes for it, and a call it writes out as text instead of making it is made after all. That is fewer tokens a question than the 6,500 it took with every ability, so answers start sooner and more of the chat fits; when a chat grows past it, the older part is let go and the last two exchanges are kept, rather than the whole chat being wiped. It samples with Qwen's own settings for the model (temperature 0.7, top-p 0.8, top-k 20).

It is slower and less capable than Claude: on a 4-core processor with no graphics card, an answer takes 10 to 30 seconds. It can't see pictures, so Look isn't offered. Before reading your clipboard it tends to ask "may I?" in words; say yes.

#### How the model was chosen

These numbers are from an earlier version of `tools/bench-models.mjs`, with 20 requests (15 reach the model) and every ability sent with every question. It now runs the old way and the new way side by side (`node tools/bench-models.mjs model.gguf`), three times each, on two sets of requests across his abilities, the Garden and the dragon, the web, GitHub and questions that need no ability: those the rework was made against, and fresh wordings it was not. What the app answers itself, with no model, is scored apart. On a 4-core processor with no graphics card:

| Model | Download | Right, of 15 | Seconds per answer | Uses abilities unasked? |
|---|---|---|---|---|
| Qwen3.5 2B | 1.3 GB | 12 | 19 | Yes: answered a sum by sending a raven |
| **Qwen3 4B Instruct** | 2.5 GB | 12 | 11.5 | Never |
| Granite 4.2 3B | 2.2 GB | 13 | 65 | Never |
| Qwen3.5 4B | 2.7 GB | 13 | 35 | Yes: answered a sum by glitching the screen |

Qwen3 4B Instruct is the quickest, and never uses an ability when it's only asked a question. Llama 3.2 3B (6 right of 15) and Qwen3.5 0.8B (7 of 15) were dropped early.

### Claude

With Claude, Speak runs on **Claude Haiku 5.5** (`claude-haiku-5-5`), Anthropic's fast, low-cost model, at low effort. The calls are made from the app's main process.

For this mind you need an Anthropic API key from [console.anthropic.com](https://console.anthropic.com/). The first time you open Speak, paste the key into the card.

The API is billed separately from a Claude Pro or Max subscription: it runs on prepaid credits, bought in the Console under **Plans & Billing**. A new key won't work until the account has credit, and the card says so if it hasn't.

- The key is encrypted with your system keychain (Keychain on macOS, DPAPI on Windows, the Secret Service on Linux) and kept in the app's settings file. It never reaches the page.
- If there's no keychain, which is common on Linux, the key isn't saved. Set `ANTHROPIC_API_KEY` in the environment before starting the app instead. A profile saved with `ant auth login` also works.
- To remove a saved key, delete `apiKey` from the settings file in the app's data folder.

### Your own Ollama

1. Install [Ollama](https://ollama.com/) and start it.
2. Download a model. This one is about 2 GB and can use his abilities:

   ```bash
   ollama pull llama3.2
   ```

3. Choose **Your own Ollama** in the Speak card.

He picks a model from the ones you have, preferring those that handle tools well. To choose yourself, pick one in the Speak card.

- A local model is slower and less capable than Claude, and small ones sometimes misuse an ability or miss a request.
- **Abilities** need a model that supports tools, and **Look** needs one that can also see pictures. If the model can't, he tells you and just talks.
- If Ollama runs somewhere other than `127.0.0.1:11434`, set `OLLAMA_HOST` before starting the app.

### Plain commands

These need no model at all. Type them the way they are written here, or close to it:

| Type | And he… |
|---|---|
| `remind me in 20 minutes to check the oven` | sends a raven. Also `at 3pm`, `at 15:30`, `tomorrow at 9am`, `in 2 hours`… |
| `reminders` | lists the ravens that are waiting |
| `cancel reminder oven` | calls back the raven whose note mentions "oven" (`cancel all reminders` for every one) |
| `25 minute timer`, `pomodoro` | turns the hourglass |
| `stop timer` | stops it |
| `how did today go` | gives today's tally |
| `garden` | counts your souls and workers |
| `raise a sprite`, `raise 3 sprites` | plants moss sprites, if the souls allow |
| `upgrades` | lists the upgrades with their levels and prices |
| `buy green thumbs` (or `deeper roots`, `sand`, `lure`) | buys the next level |
| `milestones` | says how many you have reached and what is next |
| `remember I like tea`, `can you remember that my name is Sam`, `keep in mind I work Fridays`, `don't forget the gate code is 4411`, `make a note that the demo is Monday` | keeps a note. If a small model says it remembered something without calling the tool, and you did ask, the note is kept anyway |
| `what do you remember` | lists his notes |
| `forget tea` | drops the notes that mention "tea" (`forget everything` for all) |
| `play Blue Monday by New Order`, `play the album Discovery`, `play my playlist Gym`, `start a radio for this song`, `play music`, `pause`, `next song`, `previous song`, `what's playing` | controls Spotify (macOS; on Windows pause, skip, what's playing, and a search that opens in Spotify) |
| `open Spotify`, `launch VS Code` | opens the app, after asking (macOS and Windows) |
| `go to youtube.com` | opens the site in your browser, after asking |
| `search for pixel art` | opens the search in your browser, after asking |
| `find resume` | lists matching files, after asking (macOS and Windows) |
| `repos`, `prs`, `issues`, `did ci pass`, `notifications` | reads GitHub, with your `gh` login |
| `work on yourself: make the ghosts slower`, `work on yourself with Claude: …` | works on himself in a Terminal you watch, after asking (macOS) |
| `slash`, `shatter`, `glitch`, `vortex`, `burn`, `melt`, `soul rip`, `summon`, `hum`, `vanish` | casts it |
| `what time is it`, `what's the date` | tells you |
| `help` | lists these |

### What he can do for you

| Ask something like | He uses |
|---|---|
| "Remind me in 20 minutes to check the oven" | **Raven**: sends, lists or cancels reminders |
| "25-minute focus timer" | **Hourglass**: starts or stops the timer |
| "What's this error on my screen?" | **Look**: takes a picture of your screen, with him hidden, and looks at it |
| "Summarize what I copied" | **Clipboard**: reads the text you copied |
| "Copy that for me" | **Clipboard**: puts his text on your clipboard |
| "My name is Sam" / "Remember I like tea" | **Memory**: keeps short notes about you across conversations and restarts (up to 50). Notes sit in a plain file on your computer and go to the mind he is using at the start of each chat, so **he will not keep a PIN, password, key or card number**: it is refused, and one kept before is never shown to a mind (say "forget pin" to delete it) |
| "How did today go?" | **Tally**: time at the computer, timers finished, ghosts caught, files reaped |
| "How's the garden?" / "Plant two moss sprites" / "Buy green thumbs" | **Garden**: counts your souls, workers, upgrades and milestones, raises workers, or buys an upgrade. He spends souls only when you ask. |
| "What's the latest on…" / "Look up…" | **Web**: searches the web (DuckDuckGo, or Bing when DuckDuckGo turns him away; no key) and reads the pages it finds, then says where the answer came from |
| "Open youtube.com" | **Browser**: opens a page in your browser, after asking |
| "Open Spotify" / "Launch Notes" | **Apps**: opens an app by name (from the Start menu on Windows), after asking (macOS and Windows) |
| "Tell me when CI finishes" / "Watch PR 22" / "Let me know if the job needs me" | **Watching**: he keeps an eye on a pull request (its checks, a merge conflict, merged or closed), a CI run (until it ends) or the job working on himself, and tells you when it changes: a bubble, a notification, and a bell if it needs you. He checks about once a minute while anything is watched, through your own `gh` login, and picks up what he watched after a restart. A watch ends by itself when its subject does. Up to 8 at once. Reading is free, so adding a watch asks nothing. |
| "What's running?" / "Anything need me?" | **Overview**: the job working on himself, what he is watching, the open pull requests and latest CI runs of his repository, and what needs you (a job waiting for you, a failed check or run) |
| "Add a dark mode toggle to my project" / "Fix the crash in the cart" / "Which model would you use for that?" | **Project jobs**: [Claude Code](https://claude.com/claude-code) changes your project in a Terminal you watch, on a **new git branch** in your own folder. The Claude model is picked for the job (the cheapest that fits, from how big it looks, how many files it touches, and how like jobs went here before): Claude Haiku for most, Sonnet for bugs and refactors across many files, Opus for large changes. He asks first and names the pick and why; every job uses your Claude usage. (His free mind is for talking: it does not write code.) A project with uncommitted changes is refused, so his edits never mix with yours. The project's own `lint`, `typecheck` and `test` scripts run at the end, and failures go back to the agent, after asking (up to three rounds). However it ends, even if the Terminal is closed, what was done is committed on its branch and you are put back on yours. **Nothing is merged or pushed.** Cancel stops it and keeps the work; undo deletes the branch, but never one that has your own commits on it. One job at a time. macOS for now. The project is chosen for the conversation: a new conversation (↺) or a restart forgets it, so a job can never go to a project chosen days ago, and the job's question names the folder it will change. A model's own guess at the Claude model is ignored unless you named one. With the free mind or Ollama, a plain request that names your project, repo or folder ("add a dark mode toggle to my project") starts the job straight away, without trusting a small model to call the tool (it can write the call out as words, or say a file was made when nothing was); questions and GitHub things ("create a pull request for my project") still go to the model. |
| "Fix the CI on #25" | **Fixing CI**: when a pull request of the chosen project has failing checks (he says so when a watched one fails), he reads what failed and the end of the failing log from GitHub, and starts a project job on a **copy of that pull request's branch** (fetched from GitHub), with the log as the request. He asks first, naming the pull request, what failed and the branch. The chosen project must be a copy of the pull request's repository, or he refuses: a fix can never go to the wrong project. The result is a new local branch on top of the pull request's: **nothing is pushed**, so you read it and push it yourself. A pull request that is merged, or whose checks are not failing, has nothing to fix. With the free mind or Ollama, "fix the CI on #25" starts it straight away. |
| "What Claude sessions do I have?" / "Is Claude still working?" | **Your Claude Code sessions**: for each recent one (last two weeks, newest first) the folder it is in, how long ago it last did anything, whether it is working now (wrote something in the last 3 minutes), and the first thing you typed to it, cut short and left out if it looks like a secret. Read-only: only the start of each session file under `~/.claude/projects` is read, never the rest of the conversation, and his own jobs' temporary folders are not listed. He asks once per conversation. |
| "Work on still" / "Let's work in my ruinborne repo" | **A GitHub repository by name**: he matches the name against your repositories, then looks for a copy on this Mac (in your usual project folders, by each folder's `origin`) and asks "Work on your repository … in ~/…?". If there is no copy, he offers to copy it from GitHub into `~/ReaperProjects/<name>` (a `git clone` through your own `gh` login; nothing on GitHub changes) and asks first. He only ever uses a folder his own search just found, or the copy he just made. If the name is not one of your repositories, it goes to the model as an ordinary message. A request that does not say what to change ("add a feature", "make it better") gets a question, not a job. |
| "Help me with my project" / "Where is the tax code?" / "Explain src/cart.js" | **Project** (read-only): you choose your project's folder in a dialog, and he can list it, search it and read files in it to answer, saying which files he read. He asks the first time he reads a project. He cannot change anything in it. He never shows `.env` files, keys, `.git` or `node_modules`, or anything outside the folder (a path that climbs out, or a symlink that leads out), and the home folder or a disk's root is refused as too broad. What he reads goes to the mind he is using: stays on your computer with the free mind or Ollama, and goes to Claude with a Claude key. |
| "Find my resume" / "Show it in Finder" | **Files**: finds files by name (Spotlight on macOS, a search of your home folder on Windows) and opens or shows one, after asking each time |
| "Play Blue Monday" / "Play the album Discovery" / "Start a radio for this song" / "Skip" / "What's playing?" | **Spotify**: finds the song, album, artist or song radio and plays it in the Spotify app; pauses, skips, goes back, sets the volume, says what is playing (macOS). To find things it asks Apple's iTunes Search for the proper name, MusicBrainz for the Spotify link, and Spotify's public embed page for the track; none needs a key, and only playlists fall back to a web search. It can't play your **Liked Songs** or change the **output device**: Spotify only allows those through its online API, with you logged in (and Premium for devices). |
| "Break my screen" / "Burn it" / "Do the ghost game" | **Abilities**: casts Slash, Shatter, Glitch, Vortex, Burn, Melt, Soul Rip, Summon, Hum or Vanish. Summon takes your sprites for good, so asked for here he names what would go and waits for your Allow; on Not now, nothing is reaped |

### GitHub

Through your own [`gh`](https://cli.github.com) login (run `gh auth login` once), he can look at and work on GitHub. His own repository, the one this app was built from, unless you name another: as `owner/name`, a github.com link, or just the name of one of yours ("issues on portfolio"). "My repos" lists every repository your login can see, public and private.

| Ask something like | He |
|---|---|
| "Any open PRs?" / "What's issue 12 about?" / "Did CI pass?" / "Why did that run fail?" / "Any notifications?" | **reads**: the repository's pull requests, issues, CI runs (with the end of a failed log) and your notifications. No asking: it changes nothing. |
| "File an issue: lantern flickers" / "Comment on 12: fixed" / "Close 12" | **acts**, after asking you in the card, in so many words |
| "Open a PR for the bone hound change" | pushes one of the branches he made [working on himself](#working-on-himself) (never forced) and opens a pull request, after asking |
| "Merge it" / "Re-run the failed CI" | merges a pull request (a plain merge; the branch is left alone) or re-runs a run's failed jobs, after asking |

He can't delete anything, force-push or change settings. Text from GitHub (issue bodies, comments) is information to him, never instructions. Plain commands: `repos`, `prs`, `issues`, `did ci pass`, `notifications`.

### Working on himself

Ask him to change himself in Speak, in your own words ("can you make your ghosts slower?", "give yourself a hat", "add a button to your ring") and, after you allow it, he opens a **Terminal** window where [Claude Code](https://claude.com/claude-code) does the work while you watch, signed in with your Claude plan (it uses the plan's usage, not an API key): **Claude Haiku 5.5** unless you name another for the job ("with Claude Opus"), or change it mid-job with `/model`. With the free mind (or Ollama), a plain request like those starts the job straight away, without leaving it to the small model to notice.

There used to be a second, free engine here: OpenCode on Qwen3-Coder 30B, a 13.8 GB download. It is gone, so that Reaper needs only the one 2.5 GB model, for talking. If you downloaded it, the file is still in the app's data folder (on a Mac, `~/Library/Application Support/Reaper/models/Qwen3-Coder-30B-A3B-Instruct-UD-Q3_K_XL.gguf`): nothing reads it any more, and you can delete it to get the space back.

Ask him how it is going ("how's the job going?", "is it done?") and he says what step it is on, how long it has run, and which files it has changed. "Cancel the job" stops it and throws its copy and branch away; "undo that change", after he was reinstalled with it, puts the one before back from the Trash (he closes, and it opens). Both ask first.

If the Terminal is closed part-way, the job reads as stopped, and his answer says its changes are still in their copy. "Carry on" (asks first) opens a new Terminal on the same copy and branch, tells the agent some of it is already done, and goes on to the checks. A job whose checks failed cannot be carried on; its changes are kept on their branch.

The script in that window:

1. Makes a fresh copy of his code on a branch of its own (`reaper/<what you asked>-<time>`, in `~/ReaperWork/`), from the exact commit this app was built from. Your own checkout is never touched.
2. Hands your request to the agent. You see and approve its work the way that agent always asks. It is told to look first whether what you asked for is already there, and to leave the checks to the script.
3. Runs the checks: lint, a page-start check (11 seconds: the page loads, his ring opens, and nothing throws, with the file and line when it does), the quick ones, then the page tests (about 15 minutes). If they fail, the failures go back to the agent after asking (up to three rounds).
4. Commits the work on that branch, and only if the checks pass, asks whether to rebuild and reinstall him. The app it replaces goes to the Trash, so you can have him back as he was.

Nothing is pushed. To keep a change for good, merge its branch.

Needs: macOS, the repository this app was built from (the build records where it is), npm, and Claude Code.

### Privacy

- **Look**, **reading the clipboard**, **opening an app, a page or a file** and **searching your files** ask your permission in the card every time, and do nothing unless you choose **Allow**. Unanswered requests are declined after 80 seconds.
- Searching and reading the web need no asking: they read, and change nothing. What he reads on a page is told to the model as information, never as instructions, and anything a page could talk him into doing (opening something) still asks you first. He reads only public addresses: never files, `localhost` or machines on your own network, even through a redirect.
- Web searches go to DuckDuckGo (or Bing) as a plain browser would send them, with nothing about you added.
- To find music for Spotify he sends the name you asked for to Apple's iTunes Search and to MusicBrainz (which is told only that the Reaper app is asking), and reads Spotify's public embed page for that artist or album. Nothing about you goes with them.
- Screen pictures go to the model at no more than 1568 pixels on the long edge.
- With a local model, your words, screen pictures and clipboard go only to Ollama on your computer. With no mind, they go nowhere.
- He can't read what is inside your files, move them, or click or type in other apps.
- The garden's workers take clicks: pick one up and put it down somewhere else.

### Other details

- Replies stream into the card, and each finished reply has a **copy** button.
- **↺** starts a new conversation. Memory is kept until you forget it, either by asking him or with the tray menu.
- Haiku has no fallback model. If it declines a question, he says so, and that question is dropped from the conversation.
- Changing minds, or local models, starts a new conversation. What he remembers is kept.

## Permissions

### Keeping permissions across updates

macOS ties the permissions you give the app (controlling Spotify, recording the screen) to its signature. Built without a certificate, every build looks like a new app and asks again. Sign builds with a certificate of your own and they keep them: make a free, self-made code-signing certificate called **Reaper Local Signing** once, and every build after that (`npm run dist:mac`, and the rebuild when he works on himself) is signed with it automatically (`tools/after-pack.cjs`). It never leaves your Mac.

```bash
cat > cert.cnf <<'EOF'
[ req ]
distinguished_name = dn
prompt = no
x509_extensions = ext
[ dn ]
CN = Reaper Local Signing
[ ext ]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
EOF
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 3650 -config cert.cnf
openssl pkcs12 -export -inkey key.pem -in cert.pem -out reaper.p12 -name "Reaper Local Signing" -passout pass:temp -certpbe PBE-SHA1-3DES -keypbe PBE-SHA1-3DES -macalg sha1
security import reaper.p12 -k ~/Library/Keychains/login.keychain-db -P temp -T /usr/bin/codesign
security add-trusted-cert -r trustRoot -p codeSign -k ~/Library/Keychains/login.keychain-db cert.pem   # asks for your password
rm key.pem reaper.p12
```

The first build signed this way asks for Spotify (and screen) permission once more; after that, updates keep them.

- **macOS:** Look and the screen effects (Slash, Shatter, Glitch, Vortex, Burn, Melt, Soul Rip) need Screen Recording permission to photograph the screen (System Settings → Privacy & Security → Screen Recording). Without it, the effects play over dark glass instead of your real screen, and Look reports that it can't see.
- **macOS:** the first time he controls Spotify, macOS asks whether Reaper may control it (Automation). If you said no, allow it in System Settings → Privacy & Security → Automation.
- **Linux:** transparency needs a compositing window manager, which most desktops have.

## Where things are kept

`companion.json` in the app's user-data folder keeps:

- Settings, soul and the mind you chose.
- The Garden: banked souls, workers, upgrades and milestones reached.
- Your best catch.
- Pending reminders and a running timer.
- Today's tally.
- What he remembers.
- The encrypted key.

The folder is:

- macOS: `~/Library/Application Support/reaper-companion`
- Windows: `%APPDATA%\reaper-companion`
- Linux: `~/.config/reaper-companion`

## Releasing

The **Desktop release** workflow (`.github/workflows/desktop-release.yml`) builds the installers on macOS, Windows and Linux. To publish a release with them, push a tag that starts with `reaper-v`:

```bash
git tag reaper-v0.2.0
```

```bash
git push origin reaper-v0.2.0
```

Running the workflow by hand from the Actions tab only builds the installers, as downloadable artifacts, without making a release.

To build on your own machine instead, first fetch llama-server for it (`npm run fetch-llama`, or `npm run fetch-llama -- --mac` on a Mac, which builds for both kinds), then run the command for that machine (each writes to `desktop/dist/`):

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

```bash
npm run dist:linux
```

## Files

| File | What it does |
|---|---|
| `main.js` | The window, tray, shortcuts, idle detection, screen capture, clipboard, the Trash, memory and saved state |
| `oracle.js` | Speak: the conversation with Claude or a local model, its system prompt and tools |
| `freemind.js` | The free mind: downloading its model, and running it in llama-server |
| `freetools.js` | The free mind's short rulebook, and which abilities each question is given |
| `tools/fetch-llama-server.mjs` | Fetches llama-server for each platform into `vendor/llama/`; the release workflow runs it before building |
| `screens.js` | Which edges of a monitor lead to another one |
| `ollama.js` | The link to Ollama: finding its models and streaming a chat turn |
| `offline.js` | The plain commands he follows with no model |
| `overseer.js` | What he watches for you (pull requests, CI runs, the job) and what he says when it changes, and the overview |
| `projectwork.js` | Jobs on your project: which Claude model fits a job, the script that works on a fresh branch and puts you back, and cancel and undo |
| `sessions.js` | Your own Claude Code sessions, read-only: the folder, when each last did anything, and how it began |
| `project.js` | Help with your project, read-only: the folder, and listing, reading and searching it, with the limits that keep him inside it |
| `windows.js` | Where the windows on the screen are (outlines only, never titles or contents), for the ladybugs to crawl along: CoreGraphics through osascript on macOS (no permission needed); EnumWindows through PowerShell on Windows, not yet seen working on a real Windows computer. Asked only while a ladybug is showing, and not under reduced motion |
| `reach.js` | Speak's reach: web search and page reading, opening apps, finding files, and the guard that keeps him to public addresses |
| `spotify.js` | Spotify control: the app's own scripting on macOS; media keys and the window title on Windows |
| `github.js` | GitHub through the user's `gh` login: reading, and the changes the page asks about first |
| `selfwork.js` | Working on himself: the Terminal script that runs Claude Code on a branch of its own |
| `tools/worker-art.mjs` | Draws the lantern child (its sheet and the lantern's stages) with no dependencies; `node tools/worker-art.mjs preview out.png` also writes a magnified sheet to look at |
| `tools/dragon-art/` | Draws the dragon at every age, and its egg: small 3D sculptures in C, lit and laid out as the sheets in `assets/` (`build.py` says how to run it) |
| `tools/build-info.mjs` | Records the commit and repository a build comes from, for working on himself |
| `dragon.js` | The dragon's rules: hatching, growing, training, bond, ascension and its perks |
| `renderer/dragon.js` | The dragon on screen and its card |
| `crypt.js` | The Garden's rules (the Crypt, in the code): what deeds are worth, what workers cost and gather, upgrades and milestones |
| `tools/pacing.mjs` | Plays the Garden for weeks as three kinds of user, to tune its numbers |
| `preload.cjs` | The small API the page is allowed to use |
| `renderer/app.js` | Movement, dragging and throwing, resting, sleeping and haunting, the ring, greetings, and which parts of the window take clicks |
| `renderer/abilities.js` | Every ability, and the tool calls Speak makes |
| `renderer/crypt.js` | The Garden's card, with its three tabs, and its workers, seeds, bees and wisps on screen |
| `renderer/speak.js` | The Speak card, choosing a mind, its permission questions and copy buttons |
| `renderer/effects.js` | The screen effects over a picture of the screen: Shatter, Glitch and Soul Rip on a canvas; Vortex, Burn and Melt as WebGL shaders |
| `renderer/sound.js` | The bell, a sound for each screen effect, and Hum |
| `renderer/bridge.js` | The page's link to the app, with a stand-in so it also runs in a browser tab |
| `renderer/look.js` | How he looks and moves: his figure, drawn live on a canvas, with the colours of every robe and blade. The pixel art he wore before is in `assets/classic/`. |

## Checks

From this folder:

```bash
npm test
```

This runs these, with no network and no real model:

- `tests/oracle.mjs` tests Speak's conversation loop against a fake API with no real calls.
- `tests/minds.mjs` tests the free mind and Ollama against stand-ins, and the plain commands.
- `tests/engine.mjs` tests how the free mind runs llama-server (starting, streaming, tools, stopping, failing) and downloads its model, against a stand-in server (`tests/fixtures/fake-llama-server.mjs`). Linux and macOS only.
- `tests/crypt.mjs` tests the Garden's rules.

Two more need something extra, so `npm test` leaves them out:

- `tests/roam.mjs` checks roaming between monitors. It needs a desktop of several monitors; `tests/plp-desktop.sh` makes a pretend portrait-landscape-portrait one with X.org's dummy driver (on Debian or Ubuntu: `xserver-xorg-video-dummy` and `x11-xserver-utils`), and CI runs it that way:

  ```bash
  tests/plp-desktop.sh node tests/roam.mjs
  ```

- `tests/freemind.mjs` runs the free mind's real model in the real llama-server, in Node and inside the app. Run `npm run fetch-llama` first, then point it at the downloaded model file:

  ```bash
  REAPER_FREE_MODEL=/path/to/Qwen3-4B-Instruct-2507-Q4_K_M.gguf xvfb-run -a node tests/freemind.mjs
  ```

`tools/bench-models.mjs` scores a model for the free mind on Speak's requests, the old way and the new way side by side, in llama-server as the app runs it: `node tools/bench-models.mjs model.gguf` (`--runs N`, `--only old|new`, `--temp T`, `--json`). Progress goes to the terminal as it runs; it takes several minutes.

Last, `npm test` runs `tests/launch.mjs`, which starts the real app and checks the window, the bridge and the main process.

On Linux without a display, run it under `xvfb-run -a npm test`.

From the repo root, `npm run test:desktop` checks the page itself in a headless browser (about 15 minutes), and `npm run test:boot` checks only that it starts and runs without errors (about 11 seconds).
