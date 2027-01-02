/* =============================================================================
 * Chrono-Rift — Seamless Live-Gameplay Storytelling & "Ultimate Hookbait" Arc
 *
 *  Phase 2 (Prologue Mockups 1 & 2):
 *   • World-projected serif speech anchored directly above Lyra / Bosses (no pause)
 *   • Right-side gold diamond objective pill (#cr-story-obj)
 *   • Lyra's Golden Barrier Dome shader (pristine -> violet rift cracks) & Light Tether (+50 ATK)
 *   • Ground-level mini-rift portals behind Prologue spawns (using CR_RIFT)
 *   • Ignaroth fire-breath vs. cracking dome climax -> [ R / SPACE ] UNLEASH SUPER SPELL finisher
 *
 *  Phase 3 (Serialized 8-Episode Signal Mystery + Mockup 3 "Fading Lyra"):
 *   • Rewrites zone quest copy in mmo_rpg.js into an interconnected time-loop thriller
 *   • Class-reactive secrets + 2-second non-blocking Episode Cliffhanger cards
 *   • Two fast 2-option mid-journey choices (saved in mmoState.storyChoices)
 *   • Progressive "Fading Lyra" ghost-dissolve + rift-ash + critical half-shattered dome (Zone 6)
 *   • Tangible "Lyra's Relic" Tier-4 golden-flame weapon handoff + persistent weapon flame glow
 *
 *  Phase 4 (Citadel Climax + Dual Ending):
 *   • Live mid-fight Malakor vs. Lyra dialogue (75% / 50% / 25% HP)
 *   • Post-Malakor Finale Choice ("Shatter the Chrono-Throne" vs. "Claim the Anchor")
 *     transforming mmo_sky.js's Sky Dome (mode 1.0 golden dawn / mode 2.0 cosmic crown)
 *   • window.__storyTest debug helper for rapid QA
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const isTouch = () => document.body.classList.contains('touch-ui');

  // ---------------------------------------------------------------------------
  // 1. CSS (matches uploaded gameplay mockups)
  // ---------------------------------------------------------------------------
  const CSS = `
  #cr-story-talk { position: fixed; left: 0; top: 0; transform: translate(-50%, -100%); z-index: 46; pointer-events: none;
    width: max-content; box-sizing: border-box; overflow-wrap: anywhere; max-width: min(86vw, 540px); padding: 8px 34px; text-align: center; opacity: 0; transition: opacity .35s ease;
    background: linear-gradient(90deg, rgba(6,8,14,0) 0%, rgba(6,8,14,.84) 18%, rgba(6,8,14,.84) 82%, rgba(6,8,14,0) 100%); }
  #cr-story-talk.on { opacity: 1; }
  #cr-story-talk::before, #cr-story-talk::after { content: ''; position: absolute; left: 14%; right: 14%; height: 1px;
    background: linear-gradient(90deg, transparent, rgba(217,181,106,.55), transparent); }
  #cr-story-talk::before { top: 0; } #cr-story-talk::after { bottom: 0; }
  #cr-story-talk.boss::before, #cr-story-talk.boss::after { background: linear-gradient(90deg, transparent, rgba(210,120,255,.65), transparent); }
  #cr-story-talk .st-who { font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .24em; text-transform: uppercase;
    color: #e6c67c; margin-bottom: 2px; text-shadow: 0 1px 6px #000; display: none; }
  #cr-story-talk.has-who .st-who { display: block; }
  #cr-story-talk.boss .st-who { color: #d6a8ff; }
  #cr-story-talk .st-txt { font: 600 clamp(14px, 1.55vw, 18px)/1.35 'Cormorant Garamond', 'Cinzel', Georgia, serif;
    color: #f8f2e4; text-shadow: 0 2px 10px rgba(0,0,0,.95), 0 0 14px rgba(0,0,0,.85); letter-spacing: .02em; }

  #cr-story-obj { position: fixed; right: calc(18px + env(safe-area-inset-right)); top: calc(74px + env(safe-area-inset-top));
    z-index: 44; pointer-events: none; display: none; align-items: center; gap: 10px;
    padding: 8px 16px 8px 14px; color: #f6ead0;
    background: linear-gradient(90deg, rgba(8,10,16,.2), rgba(8,10,16,.84) 26%, rgba(8,10,16,.92));
    border-right: 2px solid #d9b56a; box-shadow: 0 8px 24px rgba(0,0,0,.45); }
  #cr-story-obj.on { display: flex; animation: stObjIn .4s ease-out; }
  @keyframes stObjIn { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: translateX(0); } }
  #cr-story-obj i { width: 9px; height: 9px; flex: none; transform: rotate(45deg); border: 1.5px solid #ffd886;
    background: rgba(255,216,134,.25); box-shadow: 0 0 8px rgba(255,216,134,.6); }
  #cr-story-obj span { font: 700 11px 'Cinzel', serif; letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 1px 4px #000; }
  #cr-story-obj.critical { border-right-color: #ff5b76; color: #ffd9df; }
  #cr-story-obj.critical i { border-color: #ff7a8f; background: rgba(255,90,115,.45); box-shadow: 0 0 12px rgba(255,90,115,.9); animation: stCritPulse 1s ease-in-out infinite; }
  @keyframes stCritPulse { 50% { transform: rotate(45deg) scale(1.3); } }

  #cr-story-super { position: fixed; left: 50%; bottom: calc(158px + env(safe-area-inset-bottom)); transform: translateX(-50%);
    z-index: 52; display: none; cursor: pointer; pointer-events: auto;
    padding: 12px 28px; color: #fff6df; font: 700 13.5px 'Cinzel', serif; letter-spacing: .18em; text-transform: uppercase;
    background: linear-gradient(180deg, rgba(46,35,16,.96), rgba(16,12,6,.98));
    border: 1px solid rgba(235,196,108,.88); box-shadow: 0 0 28px rgba(255,210,110,.45), inset 0 0 0 2px rgba(9,11,17,.88);
    text-shadow: 0 1px 4px #000; white-space: nowrap; animation: stSuperPulse 1.1s ease-in-out infinite; }
  #cr-story-super.on { display: block; }
  body.cr-in-cove:not(.touch-ui) #cr-story-super {bottom:clamp(86px,10vh,114px);padding:8px 20px}
  body.cr-in-cove:not(.touch-ui):has(#cr-story-super.on) #cr-op-talk.on {bottom:max(152px,16vh)}
  #cr-story-super b { display: inline-block; margin-right: 10px; padding: 2px 8px; border: 1px solid rgba(255,224,150,.75);
    background: rgba(255,214,120,.15); color: #ffe7a3; font: 700 12px 'JetBrains Mono', monospace; }
  /* Raster both glows once. Scale the plate and fade the halo without
     repainting a different blur radius on every frame of the climax. */
  #cr-story-super.on { box-shadow: 0 0 20px rgba(255,204,102,.38), inset 0 0 0 2px rgba(9,11,17,.88) }
  #cr-story-super.on::after { content:""; position:absolute; inset:0; pointer-events:none;
    box-shadow:0 0 38px rgba(255,218,128,.58); animation:stSuperGlow 1.1s ease-in-out infinite }
  @keyframes stSuperGlow { 0%,100% { opacity:0 } 50% { opacity:1 } }
  @keyframes stSuperPulse { 50% { transform: translateX(-50%) scale(1.03); } }

  #cr-story-relic { position: fixed; left: calc(18px + env(safe-area-inset-left)); bottom: calc(146px + env(safe-area-inset-bottom));
    z-index: 48; display: none; align-items: center; gap: 12px; padding: 10px 14px; pointer-events: none;
    background: linear-gradient(90deg, rgba(16,14,10,.95), rgba(10,12,18,.9));
    border: 1px solid rgba(235,196,108,.75); box-shadow: 0 0 24px rgba(235,196,108,.28), 0 10px 26px rgba(0,0,0,.65); }
  #cr-story-relic.on { display: flex; animation: stRelicIn .45s cubic-bezier(.22,1,.36,1); }
  @keyframes stRelicIn { from { opacity: 0; transform: translateX(-20px); } to { opacity: 1; transform: translateX(0); } }
  #cr-story-relic .ic { width: 42px; height: 42px; border: 1px solid #f0cc74; background: radial-gradient(circle, rgba(255,212,110,.32), rgba(20,16,8,.96));
    display: grid; place-items: center; font-size: 22px; box-shadow: inset 0 0 12px rgba(255,212,110,.35); }
  #cr-story-relic b { display: block; font: 700 12.5px 'Cinzel', serif; letter-spacing: .12em; color: #ffe7a3; text-transform: uppercase; }
  #cr-story-relic small { display: block; font: 600 10.5px 'Plus Jakarta Sans', sans-serif; color: rgba(245,236,214,.74); margin-top: 2px; letter-spacing: .06em; }

  #cr-story-cliff { position: fixed; left: 50%; top: calc(108px + env(safe-area-inset-top)); transform: translateX(-50%);
    z-index: 51; width: min(92vw, 560px); padding: 14px 24px; text-align: center; pointer-events: none; display: none;
    background: linear-gradient(180deg, rgba(14,12,18,.96), rgba(7,8,14,.96)); border: 1px solid rgba(217,181,106,.75);
    box-shadow: 0 20px 50px rgba(0,0,0,.75), 0 0 32px rgba(178,102,255,.22); }
  #cr-story-cliff.on { display: block; animation: stCliffIn .4s ease-out; }
  @keyframes stCliffIn { from { opacity: 0; transform: translate(-50%, -12px); } }
  #cr-story-cliff .k { font: 700 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .28em; color: #d9b56a; text-transform: uppercase; }
  #cr-story-cliff .t { margin: 6px 0 0; font: 600 clamp(14px, 1.5vw, 18px)/1.4 'Cormorant Garamond', 'Cinzel', serif; color: #f6efe0; }

  #cr-story-choice { position: fixed; left: 50%; bottom: calc(112px + env(safe-area-inset-bottom)); transform: translateX(-50%);
    z-index: 62; width: min(92vw, 540px); padding: 16px 20px; display: none; color: #f5f2eb;
    background: linear-gradient(180deg, rgba(14,17,26,.97), rgba(7,9,15,.98)); border: 1px solid rgba(217,181,106,.72);
    box-shadow: 0 24px 60px rgba(0,0,0,.8), 0 0 30px rgba(217,181,106,.18); }
  #cr-story-choice.on { display: block; animation: stCliffIn .3s ease-out; }
  #cr-story-choice .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .24em; color: #d9b56a; text-transform: uppercase; }
  #cr-story-choice .q { margin: 6px 0 12px; font: 600 16px/1.35 'Cormorant Garamond', 'Cinzel', serif; color: #fff6e0; }
  #cr-story-choice .btns { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  #cr-story-choice button { all: unset; box-sizing: border-box; cursor: pointer; padding: 10px 12px; text-align: left;
    border: 1px solid rgba(217,181,106,.45); background: rgba(255,255,255,.04); transition: border-color .2s, background .2s; }
  #cr-story-choice button:hover { border-color: #ffe29a; background: rgba(217,181,106,.14); }
  #cr-story-choice button b { display: block; font: 700 12px 'Cinzel', serif; letter-spacing: .08em; color: #ffe7a3; }
  #cr-story-choice button span { display: block; font: 500 11px 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.72); margin-top: 3px; line-height: 1.35; }

  #cr-story-ending { position: fixed; inset: 0; z-index: 95; display: none; place-items: center; background: rgba(4,6,12,.76);
    -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); padding: 18px; }
  #cr-story-ending.on { display: grid; animation: stEndIn .45s ease-out; }
  @keyframes stEndIn { from { opacity: 0; } }
  #cr-story-ending .box { max-height: 94dvh; overflow-y: auto; box-sizing: border-box; width: min(94vw, 680px); padding: 26px 26px 24px; color: #f6efe0; text-align: center;
    background: linear-gradient(180deg, rgba(16,18,28,.98), rgba(7,9,15,.99)); border: 1px solid rgba(217,181,106,.82);
    box-shadow: 0 30px 80px rgba(0,0,0,.88), 0 0 50px rgba(217,181,106,.22); }
  #cr-story-ending .k { font: 700 10.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #d9b56a; text-transform: uppercase; }
  #cr-story-ending h2 { margin: 8px 0 10px; font: 700 clamp(22px, 3vw, 32px) 'Cinzel', serif; letter-spacing: .1em; color: #fff6df; }
  #cr-story-ending p { margin: 0 auto 20px; max-width: 540px; font: 500 14px/1.6 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.82); }
  #cr-story-ending .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; text-align: left; }
  #cr-story-ending .opt { all: unset; box-sizing: border-box; cursor: pointer; padding: 16px; border: 1px solid var(--c, #d9b56a);
    background: linear-gradient(180deg, rgba(30,26,18,.65), rgba(10,12,18,.95)); transition: transform .2s, box-shadow .2s; }
  #cr-story-ending .opt:hover { transform: translateY(-4px); box-shadow: 0 12px 30px rgba(0,0,0,.6), 0 0 22px color-mix(in srgb, var(--c) 35%, transparent); }
  #cr-story-ending .opt b { display: block; font: 700 14px 'Cinzel', serif; letter-spacing: .1em; color: var(--c); margin-bottom: 6px; }
  #cr-story-ending .opt span { display: block; font: 500 12px/1.5 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.78); }
  #cr-story-ending .opt em { display: block; font-style: normal; margin-top: 8px; font: 700 10.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .12em; color: #ffe7a3; }

  @media (max-width: 760px) {
    #cr-story-obj { top: calc(96px + env(safe-area-inset-top)); transform: none; right: 10px; padding: 6px 10px; }
    #cr-story-obj span { font-size: 9.5px; letter-spacing: .1em; }
    #cr-story-super { bottom: calc(230px + env(safe-area-inset-bottom)); padding: 11px 18px; font-size: 11.5px; }
    #cr-story-relic { bottom: calc(190px + env(safe-area-inset-bottom)); left: 10px; padding: 8px 10px; }
    #cr-story-choice .btns, #cr-story-ending .opts { grid-template-columns: 1fr; }
  }`;

  // ---------------------------------------------------------------------------
  // 2. Phase 3 Serialized 8-Episode "Signal / Time-Loop" Story Data
  // ---------------------------------------------------------------------------
  const STORY_DATA = {
    meadows: {
      ep: 'EPISODE I · THE FIRST SIGNAL',
      line: 'The Rift above Ashenvale is humming — and something underneath the meadows is answering back.',
      cliff: 'As Fungaron dissolves, its spores echo YOUR exact name across the meadow: "We have been waiting for you..."',
      integrity: 1.0,
      explore: [
        'Spore filaments under the ruined windmill pulse in Morse-like bursts toward the Rift.',
        'At the Fungal Ring, a burned compass needle spins wildly toward the northern Chrono Citadel.'
      ],
      taunt: 'Ssssso... the ssssignal found you...',
      bossLine: 'The spores weren\'t attacking—they were an antenna. Something was listening through them.',
      classBoss: {
        vanguard: 'Bastion oath-runes are carved beneath the spore roots. Someone from our order sealed this gate before.',
        ranger: 'Fletching in the grass... ancient Bastion greenfeather. That guild vanished before I was born.',
        arcanist: 'The frequency isn\'t chaos—it\'s a reversed incantation calling someone named Seraph.',
        berserker: 'Those spores shuddered when you struck! They recognize your bloodline.'
      },
      quests: [
        ['Kill 1', "The Salt Line", "Slimes have crossed the salt we laid around the granaries. Keep them away from the winter stores."],
        ['Kill 2', "Hollow Sacks", "The grain sacks look full from the road. Inside, rats have left nothing but husks."],
        ['Explore 1', "A Mill Without Wind", "The blades turned all night in still air. See what lies beneath the mill."],
        ['Collect 1', "Feathers in the Furrow", "A plume catches spores long before we can see them. Bring me enough to line the watchmen’s masks."],
        ['Kill 3', "The Flooded Ford", "The water is low enough for the wagons. Drive the hoppers off the crossing."],
        ['Elite 1', "Old Mossbelly", "The oldest beast in the marsh carries a patch of fungus the colour of the Rift."],
        ['Collect 2', "Lantern Caps", "The sentries need a light that won’t set the dry hay alight."],
        ['Explore 2', "The Fairy Ring", "Every cap in the circle bends towards the same patch of bare earth. Find out why."],
        ['Kill 4', "A Wind of Spores", "Sporecaps are opening against the wind. Thin them before the next gust reaches town."],
        ['Elite 2', "Thumper the Unruly", "Our last patrol saw Thumper tearing up the marker posts on the road to the Watch."],
        ['Collect 3', "Jelly for the Seals", "Ooze jelly sets like glass. We can use it to seal the grain bins."],
        ['Boss', "The Spore Crown", "Hunt Mirecap in the Meadows. If you broke Fungaron’s hold at the Fairy Ring, the wardens will honor that victory."]
      ],
      travel: ["The Fifth Entry", "The trail runs from Meadow Watch into Whisperwood. Ask Ranger Sylwen whose names came before yours."]
    },
    whisperwood: {
      ep: 'WHISPERWOOD · THOSE BEFORE YOU',
      line: 'Sylwen confesses: champions bearing your exact crest have walked into these woods before. None returned.',
      cliff: 'Under Moonwell Glade lies a shattered weapon identical to yours—carved with Lyra\'s handwriting: "IF I FORGET AGAIN, DO NOT LET ME OPEN THE CITADEL."',
      integrity: 0.90,
      explore: [
        'At the Hollow Oak, faded cloaks hang on the branches—four crests, worn again and again by champions who never came back.',
        'At Moonwell Glade you unearth a broken starter blade etched by Lyra: "IF I FORGET AGAIN, DO NOT LET ME OPEN THE CITADEL."'
      ],
      choiceAtExplore: 1,
      quests: [
        ['Kill 1', "An Empty Canopy", "The birds have abandoned their nests to swarm the lower trail. Give our scouts a way through."],
        ['Kill 2', "Paws in the Ash", "Prowlers circle each fire we light. Clear a perimeter before the next patrol beds down."],
        ['Explore 1', "The Hollow Oak", "Someone cut four names into the bark. A fifth cut is still bleeding sap."],
        ['Collect 1', "A Scout’s Mantle", "Shadowpaw fur swallows the light. My scouts need cloaks for the moonlit paths."],
        ['Kill 3', "Silk Across the Trail", "Webs have closed the path to the well. Stop the spinners before they seal it again."],
        ['Elite 1', "Venomfang Matriarch", "The scouts heard a blade scraping stone beneath her nest. Break her hold on the glade."],
        ['Collect 2', "Threads of Evidence", "The silk on our missing scout’s pack is still wet. I need fresh glands to compare it with."],
        ['Explore 2', "Moonwell Glade", "Something glints beneath the water. Look for a message left by the last patrol."],
        ['Kill 4', "The Broken Stockade", "Brutes are pulling the palisade apart one timber at a time. Hold the line."],
        ['Elite 2', "Banana Bandit Kroo", "Kroo stole the pouch with our patrol seals. Take him off the road."],
        ['Collect 3', "A Bitter Antidote", "One bite can stop a ranger’s heart. The apothecary needs fresh fangs for the antidote."],
        ['Boss', "Fangs of the Hollow", "Track Briarjaw through Whisperwood. Sylwen also accepts proof that you defeated Grimtooth at the vault."]
      ],
      travel: ["The Keeper Below", "Gravekeeper Moss still keeps the old burial rolls. Ask him why the forest remembers your crest."]
    },
    catacombs: {
      ep: 'EPISODE III · LADY SERAPH',
      line: 'Beneath the crypt stones lies a royal seal dated 400 years before the Rift... bearing Lyra\'s face.',
      cliff: "Gronk drops his axes. “We kept the tomb sealed for you. Every time she remembers, the world starts over.”",
      integrity: 0.78,
      explore: [
        'The hinges face out. Someone locked the living in here with the dead. Above the bolt, Seraph stands beside the Archon.',
        'Inside the Sunken Crypt rests an empty royal sarcophagus carved with Lyra\'s face: "LADY SERAPH, ANCHOR OF ASHENVALE."'
      ],
      taunt: 'Gronk guards the tomb! Nobody wakes her!',
      bossLine: "That tomb was empty. I know why now. Seraph was my name.",
      quests: [
        ['Kill 1', "The Unquiet Ranks", "I laid these soldiers to rest myself. Put them back before they reach the stairs."],
        ['Kill 2', "Bells in the Dark", "The bats strike the little bronze bells we hang for the dead. I need to hear which bell rings on its own."],
        ['Explore 1', "The Wrong Side of the Gate", "Take a close look at the hinges. Tell me which way the builders expected trouble to come from."],
        ['Collect 1', "The Broken Roll", "Each soldier carried a name carved in bone. Bring me enough fragments to read the old muster."],
        ['Kill 3', "A Flame Without Smoke", "The imps are burning the burial cloths. Save what you can of the vault."],
        ['Elite 1', "The Last Roll Call", "Morvane still calls the garrison to muster. Listen for the last two names."],
        ['Collect 2', "Dust of the First Vault", "Grave dust settles in the hollows of worn inscriptions. I can use it to read the oldest stones."],
        ['Explore 2', "The Empty Tomb", "The royal vault lies under the flood line. Look at the face carved on its lid."],
        ['Kill 4', "A Choir of One", "The spirits are singing the same four notes as the Signal. Quiet them before the stone gives way."],
        ['Elite 2', "The Bonegnawer", "The Puglin has been eating the names off the soldiers’ bones. Stop it before the roll is lost."],
        ['Collect 3', "Borrowed Breath", "A wisp holds the last breath of a spirit. Enough of them might tell us who sealed this place."],
        ['Boss', "Gronk, the Tomb Guard", "Gronk has stood between the vault and the surface for centuries. Why is he facing inwards?"]
      ],
      travel: ["The Burnt Crest", "The seal on the tomb bears a caravan mark. Rhaz has seen its twin in the Scorched Badlands."]
    },
    badlands: {
      ep: 'EPISODE IV · MEMORY OF IGNAROTH',
      line: 'The Scorched Badlands are built over the ashes of earlier Ashenvales—and Ignaroth remembers why Malakor broke the sky.',
      cliff: "Inside the broken totem, a memory burns. Malakor holds a dying Seraph. For one stolen heartbeat, even the flames stand still.",
      integrity: 0.64,
      explore: [
        'Bleached Titan Bones wear forged sunsteel armor—identical to Bastion royal guard.',
        'Two suns burn in the oasis. Ignaroth passes beneath the first. The second is the Bastion, ablaze.'
      ],
      taunt: 'Bastion scrap makes a fine throne! Yours will too!',
      bossLine: "I remember the fire. Malakor held my hand, and the whole world stopped.",
      quests: [
        ['Kill 1', "Thorns Underfoot", "Prickleblobs are splitting the water skins beneath our wagons. Clear the wheel tracks."],
        ['Kill 2', "The Living Fence", "The cacti moved again last night. Cut a path before the caravan runs dry."],
        ['Explore 1', "Bones in the Sand", "The titan’s ribs are scorched on the inside. Find where the fire began."],
        ['Collect 1', "The Sailmaker’s Needles", "Only a Cactoro spine can pierce our canvas. The sandstorm took three sails."],
        ['Kill 3', "A Nest in the Axle", "The swarm has claimed our stranded wagons. Drive it off while we repair the wheels."],
        ['Elite 1', "Queen Zzyra", "The queen nested in the brass housing of our last pump. We need that well."],
        ['Collect 2', "Claws for the Climb", "Raptor claws bite into glassy rock. The scouts need them for the climb to the old camp."],
        ['Explore 2', "The Second Sun", "Two suns shine in the oasis. See what the water remembers of the day Ignaroth came."],
        ['Kill 4', "The Iron Line", "Orcs have cut the supply road behind us. Give the rear guard room to move."],
        ['Elite 2', "The Pitboss", "The Pitboss makes prisoners dig for relics beneath the ash. End his watch."],
        ['Collect 3', "Carved in Ash", "Every Ironjaw carries a piece of the same story. Bring me the totems and I’ll put them in order."],
        ['Boss', "Warchief Skullcrusher", "The last piece is set into the warchief’s standard. Take the field and see what survived the fire."]
      ],
      travel: ["Fire Beneath Ice", "Seer Ylva heard the same voice in the ice. Follow the pass to Frostpeak."]
    },
    frostpeak: {
      ep: 'EPISODE V · THE FROZEN ECHOES',
      line: 'Four statues of crystallized champions stand frozen in Frostpeak. Seer Ylva reveals who is truly sending the Signal.',
      cliff: "The last echo ends with a date four centuries from now. You sent the Signal from a world that had already fallen.",
      integrity: 0.50,
      explore: [
        'Four figures hold weapons worn smooth by a familiar grip. A prayer at their feet is in your handwriting.',
        'The glacier answers a heartbeat before you speak. Your own voice begs you to turn back.'
      ],
      choiceAtExplore: 1,
      classBoss: {
        vanguard: 'One statue raised my exact shield stance... We stood right here before.',
        ranger: 'My arrows curve the exact way the frozen Ranger\'s did in the glacier.',
        arcanist: 'The ice didn\'t freeze them—time stopped inside their staff cast.',
        berserker: 'Those frozen fools hesitated at the final blow. I won\'t!'
      },
      bossLine: "Listen again. That's your voice. How long have you been calling us?",
      quests: [
        ['Kill 1', "Whiteout", "Small shapes follow the lanterns up the pass. Clear them before the next rescue party sets out."],
        ['Kill 2', "Beneath Thin Ice", "The gulpers hear our footsteps through the lake. Drive them back from the crossing."],
        ['Explore 1', "A Shrine for Four", "Count the figures at the shrine. Look closely at what each one carries."],
        ['Collect 1', "Splinters of Winter", "A shard of everfrost holds a sound long after its maker is gone. Bring me a handful."],
        ['Kill 3', "Ink in the Snow", "The glubs leave dark pools over the trail marks. Clear the way to the glacier."],
        ['Elite 1', "Krag the Elder", "An old stone guardian walks where the ice is thinnest. Stop him before he cracks the shelf."],
        ['Collect 2', "A Thread of Warmth", "The scouts have given their cloaks to the wounded. Soft fur will keep them alive tonight."],
        ['Explore 2', "The Voice in the Ice", "Stand where the glacier split. Speak one word and listen for the answer."],
        ['Kill 4', "Footsteps Like Thunder", "Each brute’s footfall widens the fracture. Drive them off the ridge."],
        ['Elite 2', "Old Snowbeard", "Snowbeard has claimed the only shelter above the snowline. Win it back."],
        ['Collect 3', "A Map in Blue", "Glub ink stays liquid in the cold. I need it to trace the cracks before the snow covers them."],
        ['Boss', "Frostmaw", "The voice falls silent whenever Frostmaw stirs. Quiet the mountain and listen one last time."]
      ],
      travel: ["The Listening Post", "Riftwatcher Ozen can trace a signal through the Breach. Bring him what you heard in the ice."]
    },
    breach: {
      ep: 'EPISODE VI · THE FADING SUMMIT',
      line: 'Lyra\'s golden seal is coming apart. With every word she sends from the Bastion, another piece falls away.',
      cliff: "The light in Lyra’s shield goes out. Her relic warms in your hand, pulling you towards the Gate of Cinders.",
      integrity: 0.18,
      explore: [
        'Inside the Crashed Xeno Pod plays a crisp recording: "Timeline Corruption 94%. Target: Subject Seraph."',
        'At the Gravity Well, stones fall upward toward the growing Sky Rift.'
      ],
      taunt: 'PARADOX ANCHOR DETECTED: SUBJECT SERAPH. PURGING CORRUPTED TIMELINE.',
      bossLine: "Take my light. When the relic grows warm, you'll know I'm close.",
      quests: [
        ['Kill 1', "A Leak in the Sky", "Bloblings have found a gap in our perimeter. Clear them from the instruments."],
        ['Kill 2', "Wings of Glass", "The swarm scatters every pulse we send. Give me a clear reading."],
        ['Explore 1', "The Black Box", "A pod came down with its recorder still running. Find out who sent it."],
        ['Collect 1', "Prism Glass", "Watcher prisms bend light around the fractures. I need a lens that can look through one."],
        ['Kill 3', "A Fading Light", "The Squidles follow the pulse of Lyra’s relic. Draw them away."],
        ['Elite 1', "Prime Stalker Vex", "Vex tracks the weakest signal in a group. Make sure it never reaches Lyra."],
        ['Collect 2', "A Tether in Ink", "Void ink clings to both sides of a fracture. We can use it to mark a way home."],
        ['Explore 2', "Where Stones Fall Up", "The plumb line points at the sky. Find the centre of the disturbance."],
        ['Kill 4', "The Search Party", "Stalkers are closing in on the outpost. Break their formation."],
        ['Elite 2', "The Overseer Eye", "The Eye has fixed on Lyra’s light. Blind it before it guides the next strike."],
        ['Collect 3', "A Second Skin", "The stalkers survive their own weapons. Their armour might give us the same chance."],
        ['Boss', "The Astral Juggernaut", "The machine has marked Seraph for erasure. Break its sightline and bring it down."]
      ],
      travel: ["A Light in the Cinders", "Ashka saw a spark cross the wastes against the wind. Follow it to the Infernal Rift."]
    },
    infernal: {
      ep: 'EPISODE VII · ASHES OF THE OATH',
      line: 'Lyra’s signal has gone silent. At the Gate of Cinders her relic begins to play back the last moments of another life.',
      cliff: "Six sets of footsteps climb the Citadel stairs, each in your boots. The recording ends with Lyra counting. “Seven.”",
      integrity: 0.0,
      explore: [
        'Brimstone Caldera still holds the charred fragments of a broken wedding-oath ring bearing two crests.',
        'The gate repeats a sentence in Lyra’s voice. You turn the relic over. The same words are cut into its rim.'
      ],
      bossLine: "Last time you killed him, I forgot you. This time, break the throne's hold on us.",
      quests: [
        ['Kill 1', "The Ember Road", "Imps carry live coals into the tents. Clear the road before the whole camp burns."],
        ['Kill 2', "Children of the Wyrm", "The whelps have tasted the heat of the forge. Keep them away from our smiths."],
        ['Explore 1', "The Broken Oath", "A glint of gold shines at the lip of the caldera. Look for the crest beneath the soot."],
        ['Collect 1', "A Fire That Lasts", "An imp’s core burns even in the ash storms. We need steady light for the crossing."],
        ['Kill 3', "The Narrow Bridge", "The fiends wait until a column reaches the middle. Clear them before we send anyone else across."],
        ['Elite 1', "Baal-Zoth", "The fiendlord can see both ends of the bridge. Take his command away."],
        ['Collect 2', "Scales Against Flame", "Drake scales turn the worst of the heat. Bring enough to line the wardens’ shields."],
        ['Explore 2', "The Gate of Cinders", "The gate speaks with a woman’s voice. Stand close enough to hear the words."],
        ['Kill 4', "A Trail of Sparks", "Every step the herd takes starts another fire. Protect the supply train."],
        ['Elite 2', "Scorchmane", "The herd turns when Scorchmane calls. Silence the call."],
        ['Collect 3', "Horns of the Watch", "The sentries answer a fiend’s horn by instinct. We can use that to draw them away."],
        ['Boss', "Azhazel, the Azure Tyrant", "Azhazel bars the road to the throne. Break through and find the throne in Lyra’s recording."]
      ],
      travel: ["The Last Ascent", "A trace of Lyra waits at the Citadel outpost. Follow her voice to the foot of the Spire."]
    },
    citadel: {
      ep: 'EPISODE VIII · ARCHITECT OF HOURS',
      line: 'Wielding Lyra\'s burning Relic beneath a torn sky, climb the Chrono Citadel to end a 400-year tragedy.',
      cliff: 'Silence falls across Ashenvale. Two crowns burn above the broken Throne. Which future do you choose?',
      integrity: 0.30,
      explore: [
        'In the Hall of Broken Ages hang banners of every Bastion king—and every failed champion.',
        'At the Clocktower Spire, the gears run backward toward the exact minute the first Rift opened.'
      ],
      quests: [
        ['Kill 1', "The First Stair", "Each shade wears the face of someone who climbed these steps before you. Let them rest."],
        ['Kill 2', "The Hour Keepers", "The magi wind the clock back with each toll. Break their circle."],
        ['Explore 1', "Hall of Broken Ages", "Find the last banner in the hall. Someone has stitched your crest onto it."],
        ['Collect 1', "Dust Between Seconds", "The revenants shed sand from a broken hourglass. Bring me enough to measure one true minute."],
        ['Kill 3', "Knives in the Loop", "The assassins remember every move you made last time. Give them a different fight."],
        ['Elite 1', "Blade of the Archon", "Malakor’s blade has ended this climb before. This time you know where it waits."],
        ['Collect 2', "Glass of Yesterday", "The sentinels carry pieces of the first clock. We can read the hour of the fracture in the glass."],
        ['Explore 2', "The Missing Minute", "Climb to the Clocktower Spire. Watch where the hands stop."],
        ['Kill 4', "The Brass Guard", "The sentinels stand between us and the last flight of stairs. Cut a path."],
        ['Elite 2', "The Throne Warden", "The last warden still obeys the oath he swore four centuries ago. Release him."],
        ['Collect 3', "The Inner Court", "The assassins carry the Archon’s own seal. Gather the marks of his broken court."],
        ['Boss', "Malakor, the Chrono-Fused Archon", "Defeat Malakor at the throne. When the clock stops, the choice of what follows will be yours."]
      ]
    }
  };
  window.CR_STORY_DATA = STORY_DATA;

  // ---------------------------------------------------------------------------
  // 3. Lyra Golden Barrier Dome, Volumetric Dragonfire Torrent & Deflection Shaders
  // ---------------------------------------------------------------------------
  const SL_NOISE = `
    float h2(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vn(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x),
        mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float a = 0.5, s = 0.0;
      for (int i = 0; i < FBM_N; i++) {
        s += a * vn(p);
        p = p * 2.04 + vec2(7.1, 3.7);
        a *= 0.5;
      }
      return s;
    }`;

  const DOME_V = `
    varying vec3 vNorm; varying vec3 vView; varying vec2 vUv; varying vec3 vLocal;
    void main() {
      vUv = uv; vLocal = normalize(position);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNorm = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  const DOME_F = `
    ${SL_NOISE}
    uniform float uTime; uniform float uAlpha; uniform float uCrack;
    uniform float uImpact; uniform vec3 uImpactDir;
    varying vec3 vNorm; varying vec3 vView; varying vec2 vUv; varying vec3 vLocal;
    float hexLattice(vec2 p) {
      p *= 8.5;
      vec2 r = vec2(1.0, 1.73205);
      vec2 h = r * 0.5;
      vec2 a = mod(p, r) - h;
      vec2 b = mod(p - h, r) - h;
      vec2 gv = dot(a, a) < dot(b, b) ? a : b;
      float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
      return smoothstep(0.43, 0.495, d);
    }
    void main() {
      vec3 loc = normalize(vLocal);
      float fres = pow(1.0 - clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0), 2.55);
      float swirl = 0.5 + 0.5 * sin(loc.y * 8.0 - uTime * 2.6 + sin(loc.x * 4.2 + loc.z * 4.2));
      float ribbon = pow(swirl, 3.5) * 0.45 + pow(0.5 + 0.5 * cos(loc.x * 6.0 + uTime * 1.9 - loc.y * 3.5), 4.5) * 0.18;

      // Directional clash zone where Ignaroth's dragonfire slams into the barrier
      vec3 impDir = normalize(uImpactDir);
      float hitDot = clamp(dot(loc, impDir), -1.0, 1.0);
      float hitAng = acos(hitDot);
      float hitZone = smoothstep(0.32, 0.96, hitDot) * uImpact;
      float hitRipples = pow(0.5 + 0.5 * sin(hitAng * 19.0 - uTime * 13.5), 4.0)
        * smoothstep(1.38, 0.12, hitAng) * smoothstep(0.0, 0.12, hitAng) * uImpact;

      // Crisp arcane hex barrier lattice along Fresnel rim & impact ripples
      vec2 spUv = vec2(atan(loc.x, loc.z) * 1.25, asin(clamp(loc.y, -1.0, 1.0)) * 1.25);
      float hex = hexLattice(spUv) * (fres * 0.48 + hitZone * 0.55 + hitRipples * 0.85);

      // Razor-sharp crystalline violet rift fractures radiating from the impact stress zone
      float shatter = 0.0;
      float hole = 0.0;
      float effCrack = uCrack * (0.55 + 0.75 * hitZone);
      if (effCrack > 0.05) {
        vec2 cp = vec2(atan(loc.x, loc.z) * 2.5, loc.y * 4.2);
        float c1 = abs(vn(cp * 3.4 + 1.4) - 0.5);
        float c2 = abs(vn(cp * 7.2 - 2.1) - 0.5);
        float bolt = min(c1, c2 * 1.35);
        shatter = smoothstep(0.012 + effCrack * 0.036, 0.002, bolt) * clamp(effCrack * 1.35, 0.0, 1.0);
        if (uCrack > 0.65) {
          float gapN = vn(cp * 1.8 + 4.2);
          hole = smoothstep(1.05 - uCrack, 0.9 - uCrack, gapN) * 0.65;
        }
      }

      vec3 gold = vec3(1.0, 0.76, 0.26);
      vec3 bright = vec3(1.0, 0.92, 0.70);
      vec3 fieryGold = vec3(1.0, 0.54, 0.12);
      vec3 violet = vec3(0.64, 0.22, 0.98);

      vec3 col = gold * (0.06 + fres * 0.92 + ribbon * (0.10 + fres * 0.42))
               + bright * (fres * fres * 0.36 + hex * 0.36)
               + fieryGold * (hitZone * 0.36 + hitRipples * 0.72);
      col = mix(col, violet * 1.45 + vec3(0.14, 0.02, 0.22), clamp(shatter * 0.88, 0.0, 1.0));
      float edgeGlow = fres * 0.44 + ribbon * (0.03 + fres * 0.15) + hex * 0.16
                     + hitZone * 0.16 + hitRipples * 0.32 + shatter * 0.58;
      float a = clamp((0.015 + edgeGlow) * uAlpha * (1.0 - hole), 0.0, 0.76);
      gl_FragColor = vec4(col, a);
    }`;

  // Volumetric dragonfire torrent (z: 0 = Ignaroth's jaws -> z: uLen = Lyra's dome face)
  const BREATH_V = `
    uniform float uTime; uniform float uLen; uniform float uScale; uniform float uFlare;
    varying float vT; varying vec2 vRing; varying vec3 vNorm; varying vec3 vView;
    void main() {
      float t = clamp(position.z, 0.0, 1.0);
      vT = t;
      vec2 xy = position.xy;
      float ang = atan(xy.y, xy.x);
      vRing = xy;
      vec2 radDir = length(xy) > 1e-4 ? normalize(xy) : vec2(1.0, 0.0);

      // Organic pressurized flame plume: tight jet at jaws, turbulent billowing body, wide flare at dome
      float spread = 0.38 + 0.96 * pow(max(t, 0.001), 0.72);
      float impactSpread = uFlare * pow(smoothstep(0.68, 1.0, t), 1.65);
      float w1 = sin(t * 13.0 - uTime * 16.5 + ang * 2.0);
      float w2 = sin(t * 23.0 - uTime * 26.0 - ang * 3.0);
      float w3 = sin(t * 33.0 - uTime * 34.0 + ang * 5.0);
      float billow = (w1 * 0.22 + w2 * 0.12 + w3 * 0.06) * smoothstep(0.0, 0.14, t);
      float rad = max(0.08, (spread + impactSpread + billow) * uScale);

      // Living flame turbulence sway along the torrent
      float midEnv = sin(t * 3.14159);
      float swayX = (sin(t * 7.8 - uTime * 12.2) * 0.26 + sin(t * 15.0 - uTime * 19.0) * 0.09) * midEnv;
      float swayY = (cos(t * 6.8 - uTime * 10.5) * 0.20 + cos(t * 13.5 - uTime * 17.0) * 0.07) * midEnv;
      vec3 pos = vec3(radDir.x * rad + swayX, radDir.y * rad + swayY, t * uLen);

      // Analytical radial normal (undistorted by stream length) for smooth Fresnel edge feathering
      float drdt = (0.68 * pow(max(t, 0.02), -0.28) + uFlare * 2.4 * smoothstep(0.68, 1.0, t)) * uScale;
      vec3 localN = normalize(vec3(radDir.x, radDir.y, -drdt / max(uLen, 1.0)));

      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      vNorm = normalize(normalMatrix * localN);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;

  // Outer rich dragonfire body (NormalBlending: dramatic dark-crimson embers + blazing orange flame tongues)
  const BREATH_BODY_F = `
    ${SL_NOISE}
    uniform float uTime; uniform float uLen; uniform float uAlpha;
    varying float vT; varying vec2 vRing; varying vec3 vNorm; varying vec3 vView;
    void main() {
      float ndotv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
      // Interpolate a direction across the seam, never the wrapped angle.
      vec2 ring = normalize(vRing);
      float ca = ring.x, sa = ring.y;
      // Seamless 360-degree domain-warped FBM rushing rapidly from Ignaroth's jaws -> Lyra's dome
      float swirlAng = atan(sa, ca) + vT * 2.6 - uTime * 2.4;
      float cs = cos(swirlAng), ss = sin(swirlAng);
      vec2 p1 = vec2(vT * uLen * 0.48 - uTime * 9.5, cs * 1.65 + ss * 0.85);
      float n1 = fbm(p1);
      vec2 p2 = vec2(vT * uLen * 1.05 - uTime * 15.8 + n1 * 1.8, -sa * 2.15 + ca * 1.25);
      float n2 = fbm(p2);
      float flame = n1 * 0.46 + n2 * 0.54;

      // Aggressive silhouette carving: outer silhouette breaks into choppy licking flame tongues
      float edge = smoothstep(0.18, 0.72, ndotv * 0.88 + (flame - 0.46) * 0.92);
      float ends = smoothstep(0.0, 0.06, vT) * (1.0-smoothstep(.83,1.0,vT));
      float tongues = smoothstep(0.26, 0.68, flame + ndotv * 0.22);
      float alpha = clamp(edge * ends * tongues * 0.94 * uAlpha, 0.0, 0.94);
      if (alpha < 0.03) discard;

      // High-contrast fire ramp: scorched dark crimson wisps -> deep volcanic red -> molten orange -> hot gold streaks
      float ridge = pow(clamp(flame * 1.22, 0.0, 1.0), 1.45);
      float heat = clamp(ridge * (0.45 + 0.75 * pow(ndotv, 0.65)) + (1.0 - vT) * 0.24, 0.0, 1.0);
      vec3 c = mix(vec3(0.16, 0.02, 0.01), vec3(0.84, 0.12, 0.01), smoothstep(0.04, 0.36, heat));
      c = mix(c, vec3(1.00, 0.42, 0.03), smoothstep(0.32, 0.68, heat));
      c = mix(c, vec3(1.00, 0.86, 0.32), smoothstep(0.68, 0.96, heat));
      gl_FragColor = vec4(c, alpha);
    }`;

  // A single skin reads as a sheet at grazing angles. Instead, sweep
  // overlapping lobes through the jet. Each seed is constant across an
  // entire closed surface. No per-frame geometry updates or extra passes.
  function breathPlume() {
    const ball = new THREE.SphereGeometry(1,7,5);
    const pos = ball.attributes.position, index = ball.index.array, count = 48;
    const xyz = new Float32Array(pos.array.length*count);
    const seed = new Float32Array(pos.count*count*2);
    const faces = new Uint16Array(index.length*count);
    for (let i=0;i<count;i++) {
      xyz.set(pos.array,i*pos.array.length);
      for (let j=0;j<pos.count;j++) {
        const n = 2*(i*pos.count+j);
        seed[n] = i/count;
        seed[n+1] = (i*.618033989)%1;
      }
      for (let j=0;j<index.length;j++) faces[i*index.length+j] = i*pos.count + index[j];
    }
    ball.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(xyz,3));
    geo.setAttribute('uv',new THREE.BufferAttribute(seed,2));
    geo.setIndex(new THREE.BufferAttribute(faces,1));
    return geo;
  }
  const BREATH_LOBE_V = `
    uniform float uTime, uLen;
    varying vec3 vBall;
    varying vec3 vFlow;
    void main(){
      float seed = uv.y;
      float t = fract(uv.x + uTime*(1.22 + seed*.66));
      float theta = seed*6.283185 + (1.8+seed)*t + sin(uv.x*51.0+t*8.0)*.52;
      vec2 outward = vec2(cos(theta),sin(theta));
      float end = smoothstep(.68,1.,t);
      float life = smoothstep(.0,.16,t)*(1.-smoothstep(.86,1.,t));
      float r = (.24 + .61*t + .48*end)*(.65+.6*seed)*life;
      float spread = .18 + .98*t + end*.75;
      vec2 center = outward*spread*(.62 + .52*seed) + vec2(.0,.23*t);
      vec2 xy = center + (position.xy + .55*position.z*outward)*r;
      vec3 local = vec3(xy, t*uLen + position.z*min(.11*uLen,r*1.85));
      vec4 mv = modelViewMatrix*vec4(local,1.);
      vBall = position;
      vFlow = vec3(t,seed, dot(normalMatrix*position,normalize(-mv.xyz)));
      gl_Position = projectionMatrix*mv;
    }`;
  const BREATH_WISP_F = `
    ${SL_NOISE}
    uniform float uTime, uAlpha;
    varying vec3 vBall;
    varying vec3 vFlow;
    void main(){
      if(!gl_FrontFacing) discard;
      float t=vFlow.x;
      vec2 p = vBall.xy*1.8 + vec2(vBall.z*1.25 - uTime*2.,vFlow.y*47.);
      float n=vn(p)*.68+vn(p*2.1)*.32;
      float heat=clamp(n+.32-.32*t-.15*vBall.z,0.,1.);
      float density = smoothstep(.12,.86, vFlow.z + (n-.5)*.89);
      float alpha = density*smoothstep(.14,.62,n)*uAlpha*.8;
      vec3 c = mix(vec3(.36,.026,.006),vec3(1.,.23,.012),smoothstep(.26,.62,heat));
      c = mix(c,vec3(1.,.83,.25),smoothstep(.56,.97,heat));
      gl_FragColor = vec4(c,alpha);
    }`;

  // Inner twisted incandescent plasma core (restrained AdditiveBlending, braided blazing heart)
  const BREATH_CORE_F = `
    ${SL_NOISE}
    uniform float uTime; uniform float uLen; uniform float uAlpha;
    varying float vT; varying vec2 vRing; varying vec3 vNorm; varying vec3 vView;
    void main() {
      float ndotv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
      float twist = atan(vRing.y,vRing.x) * 2.0 + vT * 7.5 - uTime * 10.5;
      float streak = fbm(vec2(vT * uLen * 0.65 - uTime * 17.5, cos(twist) * 1.25 + sin(twist) * 0.90));
      float coreEdge = pow(ndotv, 2.35);
      float ends = smoothstep(0.0, 0.05, vT) * (1.0-smoothstep(.87,1.0,vT));
      float inten = coreEdge * ends * (.42 + .58 * smoothstep(.21,.76,streak)) * uAlpha;
      if (inten < 0.02) discard;
      vec3 c = mix(vec3(1.00, 0.44, 0.04), vec3(1.00, 0.88, 0.44), smoothstep(0.38, 0.88, streak));
      gl_FragColor = vec4(c * .94, inten * .88);
    }`;

  // Curved barrier-deflection splash cap wrapping around Lyra's dome (+Z pole faces Ignaroth)
  // Uses singularity-free planar d.xy flow at the pole so there is ZERO polar pinch artifact!
  const DEFLECT_V = `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const DEFLECT_F = `
    ${SL_NOISE}
    uniform float uTime; uniform float uAlpha;
    varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir);
      float phi = acos(clamp(d.z, -1.0, 1.0)) / 1.48; // 0 = exact impact center, 1 = outer cap rim
      if (phi > 1.02) discard;

      // Dual-phase outward-expanding planar FBM (C-infinity smooth at d.xy=0: ZERO pinch or radial spokes!)
      float phA = fract(uTime * 1.45);
      float phB = fract(uTime * 1.45 + 0.5);
      float wA = sin(phA * 3.14159);
      float wB = sin(phB * 3.14159);
      float scA = mix(9.2, 2.6, phA);
      float scB = mix(9.2, 2.6, phB);
      vec2 rotA = vec2(d.x * 0.87 - d.y * 0.50, d.x * 0.50 + d.y * 0.87);
      float nA = fbm(d.xy * scA + vec2(1.7, -2.3) + fbm(d.xy * scA * 0.55) * 1.1);
      float nB = fbm(rotA * scB + vec2(-4.1, 3.2) + fbm(rotA * scB * 0.55) * 1.1);
      float swirl = (nA * wA + nB * wB) / max(wA + wB, 0.001);

      // Fiery ragged tongues curling back off the curved dome — crisp & translucent!
      float rim = 1.0-smoothstep(.22,.94,phi + (.5-swirl)*.68);
      float centerBurst = 1.0-smoothstep(.0,.44,phi);
      float splash = rim * smoothstep(0.28, 0.70, swirl + centerBurst * 0.42);

      // Crisp concentric golden-violet clash shock-rings radiating outward from impact
      float clashWave = pow(0.5 + 0.5 * sin(phi * 18.0 - uTime * 15.0), 5.0)
        * smoothstep(0.84, 0.16, phi) * smoothstep(0.05, 0.18, phi);

      float alpha = clamp((splash * 0.78 + clashWave * 0.44) * uAlpha, 0.0, 0.82);
      if (alpha < 0.025) discard;

      float heat = clamp(swirl * 1.16 + centerBurst * 0.56, 0.0, 1.0);
      vec3 fireCol = mix(vec3(0.24, 0.02, 0.01), vec3(0.92, 0.20, 0.02), smoothstep(0.10, 0.48, heat));
      fireCol = mix(fireCol, vec3(1.00, 0.52, 0.06), smoothstep(0.46, 0.78, heat));
      fireCol = mix(fireCol, vec3(1.00, 0.88, 0.40), smoothstep(0.76, 1.0, heat));

      vec3 shieldClash = mix(vec3(1.00, 0.84, 0.38), vec3(0.76, 0.38, 1.00), smoothstep(0.28, 0.78, phi));
      vec3 col = mix(fireCol, shieldClash, clamp(clashWave * 0.82, 0.0, 0.82));
      gl_FragColor = vec4(col, alpha);
    }`;

  // Ignaroth jaw muzzle ignition burst (billboarded quad right in the dragon's open mouth)
  const MUZZLE_V = `
    varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const MUZZLE_F = `
    ${SL_NOISE}
    uniform float uTime; uniform float uAlpha;
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float ang = atan(vUv.y, vUv.x);
      float n = fbm(vec2(r * 3.4 - uTime * 9.5, cos(ang) * 1.6 + sin(ang) * 1.1));
      float mask = 1.0-smoothstep(.14,.98,r + (.46-n)*.42);
      float core = 1.0-smoothstep(.0,.46,r);
      float a = clamp((mask * 0.78 + core * 0.35) * uAlpha, 0.0, 0.88);
      if (a < 0.02) discard;
      vec3 c = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.52, 0.06), smoothstep(0.15, 0.65, n + core * 0.4));
      c = mix(c, vec3(1.0, 0.88, 0.44), core * 0.85);
      gl_FragColor = vec4(c, a);
    }`;

  const V3 = () => new THREE.Vector3();

  // ---------------------------------------------------------------------------
  // 4. Prototype Mixin: Live Story Engine
  // ---------------------------------------------------------------------------
  const orig = {
    showTitleScreen: GP.showTitleScreen,
    updateMMOWorld: GP.updateMMOWorld,
    onBossDefeated: GP.onBossDefeated,
    onBossEngaged: GP.onBossEngaged,
    applyDamageToMonster: GP.applyDamageToMonster,
    renderFrame: GP.renderFrame,
    finishPrologue: GP.finishPrologue,
    spawnAICompanions: GP.spawnAICompanions
  };

  Object.assign(GP, {
    storyEnsureUI() {
      if (this._slUi) return this._slUi;
      if (!document.getElementById('cr-story-css')) {
        const st = document.createElement('style'); st.id = 'cr-story-css'; st.textContent = CSS; document.head.appendChild(st);
      }
      const mk = (id, html) => {
        let el = document.getElementById(id);
        if (!el) { el = document.createElement('div'); el.id = id; if (html) el.innerHTML = html; document.body.appendChild(el); }
        return el;
      };
      const talk = mk('cr-story-talk', '<div class="st-who"></div><div class="st-txt"></div>');
      const obj = mk('cr-story-obj', '<i></i><span></span>');
      const sup = mk('cr-story-super', '<b>R / SPACE</b> UNLEASH SUPER SPELL');
      const relic = mk('cr-story-relic', '<div class="ic">⚔️</div><div><b></b><small></small></div>');
      const cliff = mk('cr-story-cliff', '<div class="k"></div><div class="t"></div>');
      const choice = mk('cr-story-choice', '<div class="k"></div><div class="q"></div><div class="btns"></div>');
      const ending = mk('cr-story-ending', '');
      this._slUi = { talk, obj, sup, relic, cliff, choice, ending };
      this._slState = {
        talkTarget: null, talkUntil: 0, talkYOff: 2.5,
        dome: null, domeMat: null, domeAlpha: 0, domeTargetAlpha: 0, domeCrack: 0, domeTargetCrack: 0,
        domeImpact: 0, domeImpactDir: new THREE.Vector3(0, 0.25, 1),
        tether: null, buffShownAt: 0, buffBonus: 0,
        miniRifts: [], breath: null, relicHalo: null,
        superCb: null, fadingApplied: -1, malakorBeats: {}, prevZone: null
      };
      return this._slUi;
    },

    // Project a 3D entity/position directly above its head on screen (non-blocking)
    storySpeak(target, text, opts) {
      const ui = this.storyEnsureUI(), S = this._slState;
      const o = opts || {};
      const dur = o.dur || 4.2;
      S.talkTarget = target && target.pos ? target.pos : (target && target.isVector3 ? target : null);
      S.talkYOff = o.yOff || (target && target.isBoss ? 5.6 : 2.55);
      S.talkUntil = performance.now() + dur * 1000;
      ui.talk.className = 'on' + (o.who ? ' has-who' : '') + (o.boss ? ' boss' : '');
      ui.talk.querySelector('.st-who').textContent = o.who || '';
      ui.talk.querySelector('.st-txt').textContent = text;
      S.talkBounds = null;
      this.storyUpdateTalkPos();
    },

    storyUpdateTalkPos() {
      const ui = this._slUi, S = this._slState;
      if (!ui || !S) return;
      if (performance.now() > S.talkUntil) {
        if (ui.talk.classList.contains('on')) ui.talk.classList.remove('on');
        return;
      }
      const w = window.innerWidth, h = window.innerHeight;
      if (!S.talkBounds || S.talkBounds.w !== w || S.talkBounds.h !== h)
        S.talkBounds = { w, h, half: ui.talk.offsetWidth / 2, height: ui.talk.offsetHeight };
      const { half, height } = S.talkBounds;
      if (!S.talkTarget || !this.camera) {
        ui.talk.style.left = '50%'; ui.talk.style.top = Math.max(height + 8, h * 0.22) + 'px';
        return;
      }
      this._slV = this._slV || new THREE.Vector3();
      const v = this._slV.copy(S.talkTarget);
      v.y += S.talkYOff;
      v.project(this.camera);
      if (v.z > 1) {
        ui.talk.style.left = '50%'; ui.talk.style.top = Math.max(height + 8, h * 0.22) + 'px';
        return;
      }
      // keep the whole line on screen and clear of the right-hand button column (on a phone a bubble anchored near the
      // edge shrank to one word per line over the menu buttons)
      const lo = Math.max(w * 0.22, half + 8), hi = Math.min(w * 0.78, w - half - (w < 720 ? 52 : 8));
      const sx = lo > hi ? w / 2 : Math.max(lo, Math.min(hi, (v.x * 0.5 + 0.5) * w));
      const sy = Math.max(height + 8, h * 0.14, Math.min(h * 0.68, (-v.y * 0.5 + 0.5) * h));
      ui.talk.style.left = Math.round(sx) + 'px';
      ui.talk.style.top = Math.round(sy) + 'px';
    },

    storyObjective(text, mode) {
      const ui = this.storyEnsureUI();
      if (!text) { ui.obj.className = ''; return; }
      ui.obj.querySelector('span').textContent = text;
      ui.obj.className = 'on' + (mode === 'critical' ? ' critical' : '');
    },

    // Golden Barrier Dome & Light Tether around AI Lyra
    storySetDome(active, crack) {
      this.storyEnsureUI();
      const S = this._slState;
      S.domeTargetAlpha = active ? 1.0 : 0.0;
      if (crack !== undefined) S.domeTargetCrack = crack;
    },

    storyEnsureDome() {
      const S = this._slState;
      if (S.dome || !this.scene) return S.dome;
      const lowSeg = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
      const mat = new THREE.ShaderMaterial({
        defines: { FBM_N: lowSeg ? 2 : 3 },
        uniforms: {
          uTime: { value: 0 }, uAlpha: { value: 0 }, uCrack: { value: 0 },
          uImpact: { value: 0 }, uImpactDir: { value: S.domeImpactDir || new THREE.Vector3(0, 0.25, 1) }
        },
        vertexShader: DOME_V, fragmentShader: DOME_F,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      });
      mat.userData.noTerrain = true;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(3.5, lowSeg ? 20 : 32, lowSeg ? 14 : 22), mat);
      mesh.frustumCulled = false; mesh.renderOrder = 14; mesh.visible = false;
      this.scene.add(mesh);
      S.dome = mesh; S.domeMat = mat;
      return mesh;
    },

    // Ground-level mini-rift portals behind prologue waves
    storySpawnMiniRift(pos, scale) {
      this.storyEnsureUI();
      if (!window.CR_RIFT || !this.scene) return null;
      const m = window.CR_RIFT.make(this.scene, 0.95);
      const y = (this.terrainVisualHeight ? this.terrainVisualHeight(pos.x, pos.z) : 0) + (scale || 5.2) * 0.42;
      m.position.set(pos.x, y, pos.z);
      m.scale.set(scale || 5.2, (scale || 5.2) * 1.15, 1);
      m.renderOrder = 12;
      this._slState.miniRifts.push(m);
      return m;
    },

    storyClearArenaProps() {
      const S = this._slState;
      if (!S) return;
      S.domeTargetAlpha = 0; S.domeTargetCrack = 0;
      S.buffBonus = 0;
      if (S.miniRifts && S.miniRifts.length) {
        S.miniRifts.forEach((m) => { this.scene && this.scene.remove(m); m.geometry && m.geometry.dispose(); m.material && m.material.dispose(); });
        S.miniRifts = [];
      }
      this.storyStopWyrmBreath();
      this.storyHideSuperPrompt();
      if (this._slUi) this._slUi.obj.className = '';
    },

    // Ignaroth volumetric dragonfire torrent colliding with & deflecting around Lyra's barrier dome
    storyStartWyrmBreath(wyrm, targetEnt) {
      this.storyEnsureUI();
      const S = this._slState;
      if (!wyrm || !this.scene) return;
      if (!S.breath) {
        const lowFx = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
        const defs = { FBM_N: lowFx ? 2 : 3 };
        const segR = lowFx ? 18 : 28;
        const segL = lowFx ? 16 : 24;

        // Open unit tube along +Z: z=0 at Ignaroth's jaws -> z=1 at Lyra's barrier face
        const tubeGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, segR, segL, true);
        tubeGeo.translate(0, 0.5, 0);
        tubeGeo.rotateX(Math.PI / 2);

        const bodyMat = new THREE.ShaderMaterial({
          defines: defs,
          uniforms: {
            uTime: { value: 0 }, uLen: { value: 10 }, uScale: { value: 1.0 },
            uFlare: { value: 1.05 }, uAlpha: { value: 0 }
          },
          vertexShader: BREATH_V, fragmentShader: BREATH_BODY_F,
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.NormalBlending
        });
        bodyMat.userData.noTerrain = true;

        const coreMat = new THREE.ShaderMaterial({
          defines: defs,
          uniforms: {
            uTime: { value: 0 }, uLen: { value: 10 }, uScale: { value: 0.48 },
            uFlare: { value: 0.65 }, uAlpha: { value: 0 }
          },
          vertexShader: BREATH_V, fragmentShader: BREATH_CORE_F,
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending
        });
        coreMat.userData.noTerrain = true;

        const body = new THREE.Mesh(tubeGeo, bodyMat);
        body.frustumCulled = false; body.renderOrder = 15;
        const core = new THREE.Mesh(tubeGeo.clone(), coreMat);
        core.frustumCulled = false; core.renderOrder = 16;

        // Outer ragged ember-flame wisp sheath (desktop / medium+ FX) to break silhouette into licking flames
        let wispMat = null, wisp = null;
        if (!lowFx) {
          wispMat = new THREE.ShaderMaterial({
            defines: defs,
            uniforms: {
              uTime: { value: 0 }, uLen: { value: 10 }, uScale: { value: 1.30 },
              uFlare: { value: 1.35 }, uAlpha: { value: 0 }
            },
            vertexShader: BREATH_LOBE_V, fragmentShader: BREATH_WISP_F,
            transparent: true, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.NormalBlending
          });
          wispMat.userData.noTerrain = true;
          wisp = new THREE.Mesh(breathPlume(), wispMat);
          wisp.frustumCulled = false; wisp.renderOrder = 15;
        }

        // Jaw ignition flare anchored inside Ignaroth's roaring mouth
        const muzzleMat = new THREE.ShaderMaterial({
          defines: defs,
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
          vertexShader: MUZZLE_V, fragmentShader: MUZZLE_F,
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.NormalBlending
        });
        muzzleMat.userData.noTerrain = true;
        const muzzle = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), muzzleMat);
        muzzle.frustumCulled = false; muzzle.renderOrder = 16;

        const grp = new THREE.Group();
        grp.add(body); grp.add(core);
        if (wisp) grp.add(wisp);
        grp.frustumCulled = false;
        this.scene.add(grp);
        this.scene.add(muzzle);

        // Curved spherical deflection splash cap wrapping around Lyra's 3.5m dome facing Ignaroth
        const capGeo = new THREE.SphereGeometry(3.58, lowFx ? 18 : 26, lowFx ? 12 : 16, 0, Math.PI * 2, 0, Math.PI * 0.48);
        capGeo.rotateX(Math.PI / 2); // pole (+Z) points directly at Ignaroth via lookAt()
        const deflectMat = new THREE.ShaderMaterial({
          defines: defs,
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
          vertexShader: DEFLECT_V, fragmentShader: DEFLECT_F,
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.NormalBlending
        });
        deflectMat.userData.noTerrain = true;
        const deflect = new THREE.Mesh(capGeo, deflectMat);
        deflect.frustumCulled = false; deflect.renderOrder = 17;
        this.scene.add(deflect);

        S.breath = {
          grp, body, core, wisp, muzzle, deflect,
          bodyMat, coreMat, wispMat, muzzleMat, deflectMat,
          wyrm, targetEnt, age: 0, sparkT: 0, lightT: 0,
          jawBone: null, jawScanned: false,
          tmpJaw: new THREE.Vector3(), tmpDir: new THREE.Vector3(),
          tmpHit: new THREE.Vector3(), tmpTan: new THREE.Vector3()
        };
      } else {
        S.breath.wyrm = wyrm;
        S.breath.targetEnt = targetEnt;
        S.breath.age = 0; S.breath.free = false;
        S.breath.jawBone = null;
        S.breath.jawScanned = false;
        S.breath.grp.visible = true;
        S.breath.muzzle.visible = true;
        S.breath.deflect.visible = true;
      }
    },

    storyStopWyrmBreath() {
      const S = this._slState;
      if (!S || !S.breath) return;
      const B = S.breath;
      const disposeObj = (obj) => {
        if (!obj) return;
        if (this.scene) this.scene.remove(obj);
        obj.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
      };
      disposeObj(B.grp);
      disposeObj(B.muzzle);
      disposeObj(B.deflect);
      S.breath = null;
    },

    // Bottom-center [ R / SPACE ] UNLEASH SUPER SPELL finisher prompt (Mockup 2)
    storyShowSuperPrompt(onTrigger) {
      const ui = this.storyEnsureUI(), S = this._slState;
      S.superCb = onTrigger;
      ui.sup.innerHTML = isTouch() ? '<b>TAP</b> UNLEASH SUPER SPELL' : '<b>R / SPACE</b> UNLEASH SUPER SPELL';
      ui.sup.classList.add('on');
      if (!ui.sup._wired) {
        ui.sup._wired = true;
        const fire = (e) => {
          if (!S.superCb) return;
          if (e) { e.preventDefault(); e.stopPropagation(); }
          const cb = S.superCb;
          this.storyHideSuperPrompt();
          cb();
        };
        ui.sup.addEventListener('click', fire);
        ui.sup.addEventListener('pointerdown', (e) => e.stopPropagation());
        window.addEventListener('keydown', (e) => {
          if (!S.superCb) return;
          if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
          const k = (e.key || '').toLowerCase();
          if (k === 'r' || k === ' ' || e.code === 'Space') fire(e);
        }, true);
      }
    },

    storyHideSuperPrompt() {
      if (!this._slState || !this._slUi) return;
      this._slState.superCb = null;
      this._slUi.sup.classList.remove('on');
    },

    // 2.5s Episode Cliffhanger Banner
    storyCliffhanger(badge, line) {
      const ui = this.storyEnsureUI();
      ui.cliff.querySelector('.k').textContent = badge || 'TO BE CONTINUED';
      ui.cliff.querySelector('.t').textContent = line || '';
      ui.cliff.classList.add('on');
      clearTimeout(this._slCliffT);
      this._slCliffT = setTimeout(() => ui.cliff.classList.remove('on'), 5200);
    },

    // Fast 2-Option Micro-Choice Card (non-pausing)
    storyPresentChoice(key, badge, question, opts) {
      const st = this.mmoState;
      if (!st) return;
      const sc = st.storyChoices || (st.storyChoices = {});
      if (sc[key]) return;
      const ui = this.storyEnsureUI();
      ui.choice.querySelector('.k').textContent = badge;
      ui.choice.querySelector('.q').textContent = question;
      const box = ui.choice.querySelector('.btns');
      box.innerHTML = opts.map((o, i) => `<button type="button" data-i="${i}"><b>${o.label}</b><span>${o.sub}</span></button>`).join('');
      ui.choice.classList.add('on');
      box.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          const pick = opts[+b.dataset.i];
          sc[key] = pick.id;
          ui.choice.classList.remove('on');
          this.saveMMOState && this.saveMMOState();
          if (pick.reply) this.storySpeak(this.aiAllies?.[0] || this.player, pick.reply, { who: 'Lyra · Signal', dur: 4.2 });
          if (this.audio && this.audio.playSample) this.audio.playSample('ui_select', 1.05, 0.35);
          if (this.addChatMessage) this.addChatMessage('Story Choice', `✦ ${pick.label}`, 'sys-loot');
        };
      });
    },

    // ---------------------------------------------------------------------------
    // Phase 3: Fading Lyra Visual Decay & "Lyra's Relic" Handoff (Mockup 3)
    // ---------------------------------------------------------------------------
    storyLyraIntegrity(zoneId) {
      const z = zoneId || this._storyZoneOverride || this.currentZone || 'meadows';
      if (this.mmoState && this.mmoState.endingChoice === 'shatter') return 1.0;
      const d = STORY_DATA[z];
      return d ? d.integrity : 1.0;
    },

    storyApplyLyraDecay(ally, integrity) {
      if (!ally || !ally.meshRoot) return;
      this.storyEnsureUI();
      const S = this._slState;
      // Zero is a valid lost signal. Reapplying it used to mark every
      // mesh material dirty on every frame while an echo was present.
      if (S.fadingRootId === ally.meshRoot.id && Math.abs((S.fadingApplied ?? -1) - integrity) < 0.03) return;
      S.fadingRootId = ally.meshRoot.id;
      S.fadingApplied = integrity;
      const critical = integrity <= 0.35;
      const worn = integrity <= 0.65;
      ally.meshRoot.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        const cloned = list.map((mat) => {
          const m = mat.userData && mat.userData._lyraCloned ? mat : mat.clone();
          m.userData._lyraCloned = true;
          if (critical) {
            m.transparent = true;
            m.opacity = 0.56;
            if (m.emissive) { m.emissive.setHex(0xb496ff); m.emissiveIntensity = 0.52; }
            if (m.color) m.color.setRGB(0.86, 0.84, 0.96);
          } else if (worn) {
            m.transparent = true;
            m.opacity = 0.85;
            if (m.emissive) { m.emissive.setHex(0x6e44cc); m.emissiveIntensity = 0.22; }
            if (m.color) m.color.setRGB(0.95, 0.93, 1.0);
          } else {
            m.transparent = false;
            m.opacity = 1.0;
            if (m.emissive) { m.emissive.setHex(0x000000); m.emissiveIntensity = 0.0; }
            if (m.color) m.color.setRGB(1, 1, 1);
          }
          m.needsUpdate = true;
          return m;
        });
        obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
      });
    },

    storyAttachRelicWeaponGlow() {
      const p = this.player;
      if (!p || !p.meshRoot || !this.mmoState || !this.mmoState.storyRelic) return;
      let attached = false;
      p.meshRoot.traverse((c) => {
        if (c.userData && c.userData.isAttachedWeapon && !attached) {
          attached = true;
          if (!c.children.some((k) => k.userData && k.userData._lyraFlame)) {
            const glow = new THREE.Mesh(
              new THREE.SphereGeometry(0.18, 12, 10),
              new THREE.MeshBasicMaterial({ color: 0xffd269, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
            );
            glow.scale.set(0.75, 2.2, 0.75);
            glow.position.set(0, 0.35, 0);
            glow.userData._lyraFlame = true;
            c.add(glow);
          }
        }
      });
    },

    storyGrantLyraRelic(forcePreview) {
      const st = this.mmoState;
      if (!st && !forcePreview) return;
      if (st && st.storyRelic && !forcePreview) return;
      const cls = (this.player && this.player.classId) || 'vanguard';
      const NAMES = {
        vanguard: ["Lyra's Blade", 'Sword_Golden'],
        ranger: ["Lyra's Starbow", 'Bow_Golden'],
        arcanist: ["Lyra's Chronostaff", 'Staff_Arcane'],
        berserker: ["Lyra's Dawnaxes", 'Axe_Double']
      };
      const pick = NAMES[cls] || NAMES.vanguard;
      if (st && !st.storyRelic) {
        st.storyRelic = true;
        try {
          const it = this.generateItem({ ilvl: Math.max(36, (this.player.level || 36) + 2), rarity: 'legendary', slot: 'weapon', cls });
          it.name = pick[0];
          it.model = pick[1];
          it.req = 1;
          it.tierLabel = 'REF-Tier 4';
          if (st && st.bag && st.bag.length < (window.MMO && MMO.BAG_SIZE || 80)) {
            this.pickupItem(it);
            this.equipItem && this.equipItem(it.uid);
          }
        } catch (e) { /* item fallback */ }
        this.saveMMOState && this.saveMMOState();
      }
      const ui = this.storyEnsureUI();
      ui.relic.querySelector('b').textContent = pick[0];
      ui.relic.querySelector('small').textContent = '(REF-Tier 4 · Lyra\'s Last Spark)';
      ui.relic.classList.add('on');
      clearTimeout(this._slRelicT);
      this._slRelicT = setTimeout(() => ui.relic.classList.remove('on'), 9000);
      this.storyAttachRelicWeaponGlow();
      if (this.vfxPillar && this.player) this.vfxPillar(this.player.pos.clone(), 14, 1.3, 0xffd56b, 0xffffff, 0);
      if (!this.audio?.playFeedback?.('p5_relic', .30)) this.audio?.playSpell?.('ult');
    },

    // ---------------------------------------------------------------------------
    // Phase 4: Post-Malakor Dual Ending Choice
    // ---------------------------------------------------------------------------
    storyOpenEndingChoice() {
      if (!this.mmoState?.endingPending || this.mmoState.endingChoice) return;
      const vow = this.mmoState.storyChoices?.vow;
      const promise = vow === 'save' ? 'On the glacier you promised to save Lyra. She takes your hand. “You still get to choose.”'
        : vow === 'loop' ? 'You promised to break the loop. The hands of the clock wait for you to keep your word.'
        : 'For the first time in four centuries, the clock is still. Lyra reaches for your hand.';
      const ui = this.storyEnsureUI();
      const box = ui.ending;
      box.innerHTML = `<div class="box">
        <div class="k">CHRONO CITADEL · THE FINAL CHOICE</div>
        <h2>The Last Second</h2>
        <p>${promise}</p>
        <div class="opts">
          <button type="button" class="opt" data-end="shatter" style="--c:#f3c86b">
            <b>Shatter the Chrono-Throne</b>
            <span>End the cycle. Let the dawn return to Ashenvale and give Malakor his last moment with Lyra.</span>
            <em>Reward: Dawn Sky · Title "Breaker of Cycles" · 250 gold · 15 shards</em>
          </button>
          <button type="button" class="opt" data-end="anchor" style="--c:#b266ff">
            <b>Claim the Chrono-Anchor</b>
            <span>Take Malakor’s place. Keep both timelines alive and bear the weight of every year to come.</span>
            <em>Reward: Sovereign Sky · Title "Sovereign of the Rift" · 250 gold · 15 shards</em>
          </button>
        </div>
      </div>`;
      box.classList.add('on');
      box.querySelectorAll('.opt').forEach((btn) => {
        btn.onclick = () => {
          const pick = btn.dataset.end;
          box.classList.remove('on');
          this.storyApplyEnding(pick);
        };
      });
    },

    storyApplyEnding(pick) {
      const st = this.mmoState;
      if (!st?.endingPending || st.endingChoice || !['shatter', 'anchor'].includes(pick)) return;
      delete st.endingPending;
      st.endingChoice = pick;
      window.CR_PROGRESS?.('ending');
      st.title = pick === 'shatter' ? 'Breaker of Cycles' : 'Sovereign of the Rift';
      if (this.player) {
        this.player.gold = (this.player.gold || 0) + 250;
        this.player.shards = (this.player.shards || 0) + 15;
      }
      this.saveMMOState && this.saveMMOState();
      this.updateHUDAndMinimap && this.updateHUDAndMinimap();
      if (this.setSkyRiftState) {
        this.setSkyRiftState({ mode: pick === 'shatter' ? 1.0 : 2.0, scale: pick === 'shatter' ? 1.15 : 1.55 });
      }
      if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(1.2);
      if (pick === 'shatter') {
        const lyra = this.aiAllies && this.aiAllies[0];
        if (lyra) this.storyApplyLyraDecay(lyra, 1.0);
        this.storySetDome(false, 0);
      }
      this.updateStoryTrackerUI?.();
      const speak=()=>this.journeyVoice(pick, pick === 'shatter' ? "It's over. Look at the sky. Thank you, my friend." : "You took his place. Then let me stay. No one should have to hold time alone.");
      if(!this.cineEnding?.(pick,speak))speak();
      if (this.addChatMessage) {
        this.addChatMessage('Chronicle', `👑 Ending Reached: ${pick === 'shatter' ? 'Breaker of Cycles' : 'Sovereign of the Rift'} (+250 Gold, +15 Shards)`, 'sys-boss');
      }
    },

    // ---------------------------------------------------------------------------
    // Runtime Tick Hooks
    // ---------------------------------------------------------------------------
    spawnAICompanions(count) {
      const r = orig.spawnAICompanions ? orig.spawnAICompanions.apply(this, arguments) : undefined;
      if (this._slState) this._slState.fadingApplied = -1;
      return r;
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork, netData, opts) {
      const bonus = (this._slState && this._slState.buffBonus) || 0;
      if (bonus > 0 && !fromNetwork && (!attacker || attacker === this.player) && typeof baseDmg === 'number') {
        const args = Array.prototype.slice.call(arguments);
        args[1] = baseDmg + bonus;
        return orig.applyDamageToMonster ? orig.applyDamageToMonster.apply(this, args) : undefined;
      }
      return orig.applyDamageToMonster ? orig.applyDamageToMonster.apply(this, arguments) : undefined;
    },

    onBossEngaged(mob) {
      const r = orig.onBossEngaged ? orig.onBossEngaged.apply(this, arguments) : undefined;
      try {
        if (mob && mob.bossDef && !mob.isWorldBoss && !mob._opWyrm && !mob._mqFung) {
          const z = ((window.MMO && MMO.ZONES) || []).find((q) => q.boss && (q.boss === mob.bossDef || q.boss.name === mob.bossDef.name));
          const ep = z && STORY_DATA[z.id];
          const cls = (this.player && this.player.classId) || 'vanguard';
          if(z)this.cineEncounter?.(z.id,mob);
          if (ep && ep.taunt) setTimeout(() => { if (!mob.dead) this.storySpeak(mob, ep.taunt, { who: mob.name, boss: true, dur: 4 }); }, 1600);
          const mine = ep && ep.classBoss && ep.classBoss[cls];
          if (mine) setTimeout(() => { if (!mob.dead && this.player) this.storySpeak(this.player, mine, { who: this.player.name || 'You', dur: 4.5 }); }, ep.taunt ? 6200 : 1600);
        }
      } catch (e) { /* keep combat clean */ }
      return r;
    },

    onBossDefeated(mob, fromNetwork) {
      const r = orig.onBossDefeated ? orig.onBossDefeated.apply(this, arguments) : undefined;
      try {
        if (mob && mob.bossDef && !mob.isWorldBoss) {
          const z = ((window.MMO && MMO.ZONES) || []).find((q) => q.boss && (q.boss === mob.bossDef || q.boss.name === mob.bossDef.name));
          const ep = z && STORY_DATA[z.id];
          if (ep && !mob._wwGrim && !mob._mqFung && !mob.isDepth && !mob.isIncursion) {
            if (z.id === 'whisperwood' || z.id === 'meadows') {
              if (!fromNetwork) this.storyCliffhanger(ep.ep, ep.cliff);
            } else if (mob._chapterCleared && !this.cineVictory?.(z.id,ep)) {
              this.storyCliffhanger(ep.ep, ep.cliff);
              if (ep.bossLine) this.journeyVoice(z.id, ep.bossLine);
            }
          }
        }
        // Special Ignaroth World Boss Rematch memory echo (Ep 4)
        if (mob && mob.bossDef && mob.bossDef.type === 'ember_wyrm' && !mob._opWyrm && !mob.isIncursion) {   // not Nihilwing (an Incursion boss on the same wyrm)
          this.storyCliffhanger('MEMORY ECHO · IGNAROTH', 'In the wyrm\'s fading flame you see Malakor kneeling beside a dying Seraph: "If the sky must burn to keep you alive, let it burn."');
        }
      } catch (e) { console.warn('[storylive]', e); }
      return r;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      try { this.storyUpdateLive(dt); } catch (e) { /* keep loop resilient */ }
      return r;
    },

    storyUpdateLive(dt) {
      const S = this._slState || (this.storyEnsureUI(), this._slState);
      const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      const now = performance.now();
      const bh = document.getElementById('boss-hud');
      document.body.classList.toggle('cr-boss-hud-on', !!(bh && bh.classList.contains('visible')));

      // Update mini-rifts in Prologue
      if (S.miniRifts && S.miniRifts.length && window.CR_RIFT) {
        for (let i = 0; i < S.miniRifts.length; i++) {
          const m = S.miniRifts[i];
          window.CR_RIFT.tick(m, stepDt, true);
          if (this.camera) m.quaternion.copy(this.camera.quaternion);
        }
      }

      // Update Lyra's Golden Dome & upward golden aura sparks (no rigid stick tether)
      const lyra = this.aiAllies && this.aiAllies[0];
      const lyraAlive = !!(lyra && lyra.meshRoot && lyra.meshRoot.visible !== false && !S.lyraGone);
      const breathTargetImpact = (S.breath && S.breath.wyrm) ? 1.0 : 0.0;
      S.domeImpact = (S.domeImpact || 0) + (breathTargetImpact - (S.domeImpact || 0)) * Math.min(1, stepDt * 6.0);
      if ((S.domeTargetAlpha > 0.01 || S.domeAlpha > 0.01) && lyraAlive) {
        this.storyEnsureDome();
        S.domeAlpha += (S.domeTargetAlpha - S.domeAlpha) * Math.min(1, stepDt * 3.5);
        S.domeCrack += (S.domeTargetCrack - S.domeCrack) * Math.min(1, stepDt * 3.0);
        if (S.dome) {
          const lyTh = this.terrainVisualHeight ? this.terrainVisualHeight(lyra.pos.x, lyra.pos.z) : 0;
          S.dome.visible = S.domeAlpha > 0.02;
          S.dome.position.set(lyra.pos.x, lyra.pos.y + lyTh + 1.05, lyra.pos.z);
          S.domeMat.uniforms.uTime.value += stepDt;
          S.domeMat.uniforms.uAlpha.value = S.domeAlpha;
          S.domeMat.uniforms.uCrack.value = S.domeCrack;
          S.domeMat.uniforms.uImpact.value = S.domeImpact;
          if (this.player && S.domeAlpha > 0.25) {
            const p0 = lyra.pos, p1 = this.player.pos;
            const d = Math.hypot(p1.x - p0.x, p1.z - p0.z);
            if (d <= 4.2) {
              S.buffBonus = 50;
              if (now - S.buffShownAt > 3600 && this.spawnFloatingText) {
                S.buffShownAt = now;
                this.spawnFloatingText(this.player.pos.clone().setY(2.2), '+50 ATK', '#ffd878', 15);
              }
              const lowFx = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
              if (now - (S.sparkAt || 0) > (lowFx ? 520 : 280) && this.vfxSparks) {
                S.sparkAt = now;
                this.vfxSparks(V3().set(p1.x, p1.y + 0.9, p1.z), 2, { cols: [0xffd878, 0xfff2c4], speed: [0.8, 2.0], life: [0.35, 0.65], width: 0.05 });
              }
            } else {
              S.buffBonus = 0;
            }
          } else {
            S.buffBonus = 0;
          }
        }
      } else {
        if (S.dome) S.dome.visible = false;
        S.buffBonus = 0;
      }

      // Update Ignaroth volumetric dragonfire torrent + curved dome deflection splash
      if (S.breath && S.breath.wyrm) {
        const B = S.breath, w = B.wyrm;
        const tgt = B.targetEnt ? B.targetEnt.pos : (this.player && this.player.pos);
        if (tgt) {
          B.age += stepDt;
          const ramp = Math.min(1.0, B.age / 0.28);
          const reach = Math.min(1.0, B.age / 0.27);

          // Resolve Ignaroth's live animated jaw/head bone when rigged GLB is ready
          if (!B.jawScanned && w.glbNode) {
            B.jawScanned = true;
            let best = null, fallback = null, skull = null;
            w.glbNode.traverse((o) => {
              if (!o.name) return;
              if (/head_2$/i.test(o.name)) skull = o;
              if (/jaw|mouth|snout/i.test(o.name)) best = o;
              else if (!fallback && /head_2|head/i.test(o.name)) fallback = o;
            });
            B.jawBone = best || skull || fallback;
            // In both Ignaroth GLBs Head_3 weights the right horn. The
            // opening between the teeth is (0,.355,.350) in bind space.
            // Cache its Head_2-local position so it follows the animated roar.
            B.jawSocket = !best && !!skull?.children.some(c => /head_3$/i.test(c.name));
          }

          const domeTh = this.terrainVisualHeight ? this.terrainVisualHeight(tgt.x, tgt.z) : 0;
          const dxCenter = tgt.x, dyCenter = tgt.y + domeTh + 1.05, dzCenter = tgt.z;

          let sx, sy, sz;
          if (B.jawBone && w.meshRoot) {
            // Update just the head's parent chain, never the entire rig.
            if (B.jawSocket) {
              B.jawBone.updateWorldMatrix(true, false);
              B.tmpJaw.set(-.03467, .08140, -.00648).applyMatrix4(B.jawBone.matrixWorld);
            } else B.jawBone.getWorldPosition(B.tmpJaw);
            const jawTh = this.terrainVisualHeight ? this.terrainVisualHeight(B.tmpJaw.x, B.tmpJaw.z) : 0;
            sx = B.tmpJaw.x;
            sy = B.tmpJaw.y + jawTh - (B.jawSocket ? 0 : 0.18);
            sz = B.tmpJaw.z;
          } else {
            const wyTh = this.terrainVisualHeight ? this.terrainVisualHeight(w.pos.x, w.pos.z) : 0;
            const fyX = Math.sin(w.yaw || 0), fyZ = Math.cos(w.yaw || 0);
            sx = w.pos.x + fyX * 3.8;
            sy = w.pos.y + wyTh + 5.2 + (w.hover || 0) * 0.45;
            sz = w.pos.z + fyZ * 3.8;
          }

          if (w._jawWorld && w._jawWorld.y) {                               // posed by mmo_wyrm.js: the real mouth, neck included
            sx = w._jawWorld.x; sz = w._jawWorld.z;
            sy = w._jawWorld.y + (this.terrainVisualHeight ? this.terrainVisualHeight(sx, sz) : 0);
          }

          // Direction from dome center -> Ignaroth's jaws
          B.tmpDir.set(sx - dxCenter, sy - dyCenter, sz - dzCenter);
          const fullDist = Math.max(.001, B.tmpDir.length());
          B.tmpDir.divideScalar(fullDist);
          if (S.domeImpactDir) S.domeImpactDir.copy(B.tmpDir);

          // Impact point sits squarely on the front surface of Lyra's 3.5m dome
          const domeR = B.free ? .5 : 3.45;
          const ix = dxCenter + B.tmpDir.x * domeR;
          const iy = dyCenter + B.tmpDir.y * domeR;
          const iz = dzCenter + B.tmpDir.z * domeR;
          const streamLen = Math.max(.05, (fullDist - domeR + 0.5) * reach);

          B.grp.position.set(sx, sy, sz);
          B.grp.lookAt(ix, iy, iz);
          B.bodyMat.uniforms.uTime.value += stepDt;
          B.bodyMat.uniforms.uLen.value = streamLen;
          B.bodyMat.uniforms.uAlpha.value = ramp;
          B.coreMat.uniforms.uTime.value += stepDt;
          B.coreMat.uniforms.uLen.value = streamLen;
          B.coreMat.uniforms.uAlpha.value = ramp;
          if (B.wispMat) {
            B.wispMat.uniforms.uTime.value += stepDt;
            B.wispMat.uniforms.uLen.value = streamLen;
            B.wispMat.uniforms.uAlpha.value = ramp;
          }

          // Jaw ignition muzzle flare facing camera right at the dragon's snout
          B.muzzle.position.set(sx, sy, sz);
          if (this.camera) B.muzzle.quaternion.copy(this.camera.quaternion);
          const mp = 0.92 + 0.16 * Math.sin(now * 0.028);
          B.muzzle.scale.set(mp, mp, 1);
          B.muzzleMat.uniforms.uTime.value += stepDt;
          B.muzzleMat.uniforms.uAlpha.value = ramp;

          // Curved deflection splash cap hugs Lyra's dome and faces Ignaroth
          const impactAlpha = Math.max(0, Math.min(1, (B.age - 0.23) / 0.18));
          B.deflect.visible = !B.free;                                       // no shield there: it runs along the sand
          B.deflect.position.set(dxCenter, dyCenter, dzCenter);
          B.deflect.lookAt(sx, sy, sz);
          B.deflectMat.uniforms.uTime.value += stepDt;
          B.deflectMat.uniforms.uAlpha.value = impactAlpha;

          // Pulsing warm firelight on ground between Ignaroth and the dome
          B.lightT -= stepDt;
          if (B.lightT <= 0 && this.vfxLight) {
            B.lightT = 0.22;
            this.vfxLight(B.tmpHit.set(ix, tgt.y + 0.5, iz), 11, 0xff6b1a, 2.4 * impactAlpha, 0.30, 1.8);
          }

          // Tangential shield-deflection sparks & flying flame embers along the torrent
          B.sparkT -= stepDt;
          if (B.sparkT <= 0 && impactAlpha > 0.2 && this.vfxSparks) {
            const lowFx = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
            B.sparkT = lowFx ? 0.14 : 0.055;
            // Tangential direction ricocheting radially sideways & upward around Lyra's dome
            const hitLogicalY = Math.max(0.6, iy - domeTh);
            B.tmpHit.set(ix, hitLogicalY, iz);
            const rAng = Math.random() * Math.PI * 2;
            const sideX = -B.tmpDir.z, sideZ = B.tmpDir.x;
            const sLen = Math.hypot(sideX, sideZ) || 1;
            const ux = sideX / sLen, uz = sideZ / sLen;
            B.tmpTan.set(
              ux * Math.cos(rAng) - B.tmpDir.x * 0.28,
              0.42 + Math.abs(Math.sin(rAng)) * 0.65,
              uz * Math.cos(rAng) - B.tmpDir.z * 0.28
            ).normalize();
            this.vfxSparks(B.tmpHit, lowFx ? 2 : 5, {
              dir: B.tmpTan, cone: 0.35,
              cols: [0xff4d0a, 0xff9b2a, 0xffd966, 0xb86bff],
              speed: [5.5, 13.0], life: [0.24, 0.58], width: 0.068, drag: 2.0, grav: 5.5, jitter: 0.85
            });
            // Blazing flame embers racing along the breath stream from Ignaroth's jaws -> dome
            if (!lowFx) {
              const frac = 0.18 + Math.random() * 0.58;
              const mx = sx + (ix - sx) * frac;
              const mz = sz + (iz - sz) * frac;
              const midTh = this.terrainVisualHeight ? this.terrainVisualHeight(mx, mz) : 0;
              B.tmpHit.set(mx, Math.max(0.5, sy + (iy - sy) * frac - midTh), mz);
              B.tmpTan.set(-B.tmpDir.x, -B.tmpDir.y + 0.14, -B.tmpDir.z).normalize();
              this.vfxSparks(B.tmpHit, 2, {
                dir: B.tmpTan, cone: 0.72,
                cols: [0xff5a14, 0xffaa2a, 0xffe07a],
                speed: [9.0, 16.0], life: [0.18, 0.36], width: 0.055, drag: 1.2, grav: 1.8, jitter: 0.9
              });
            }
          }
        }
      }

      // Progressive "Fading Lyra" visual state & Zone 6 Critical Event
      if (this.isInWorld && this.currentZone !== S.prevZone) {
        if (S.prevZone === 'breach' && !this._op) this.storySetDome(false, 0);
        S.prevZone = this.currentZone;
        const z = this._storyZoneOverride || this.currentZone;
        const ep = STORY_DATA[z];
        if (ep && !this._op) {
          this.storyObjective(ep.ep.split('·')[1] ? ep.ep.split('·')[1].trim() : ep.ep);
          if (z === 'breach' && this.mmoState && !this.mmoState.storyRelic && !this.mmoState.endingChoice) {
            // Zone 6: Fading Summit event
            const hero = this.mmoState;
            setTimeout(() => {
              if (this.mmoState !== hero || this.currentZone !== 'breach' || hero.storyRelic) return;
              const l = this.aiAllies && this.aiAllies[0];
              if (l) {
                this.storyApplyLyraDecay(l, 0.18);
                this.storySetDome(true, 0.82);
              }
              this.storySpeak(l || this.player, 'My signal... can you still hear me? Keep going!', { who: 'Lyra · Signal', dur: 4.8 });
              this.storyObjective('REACH THE GATEWAY · LYRA IS FADING', 'critical');
              this.storyGrantLyraRelic(false);
            }, 900);
          }
        }
      }

      // Apply Fading decay & violet ash sparks when integrity is low
      if (lyra && this.isInWorld) {
        const integ = this.storyLyraIntegrity();
        this.storyApplyLyraDecay(lyra, integ);
        const lowFx = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
        if (integ <= 0.35 && this.vfxSparks && (!S.ashT || now > S.ashT)) {
          S.ashT = now + (lowFx ? 420 : 220);
          this.vfxSparks(V3().set(lyra.pos.x, lyra.pos.y + 1.1, lyra.pos.z), 2, {
            dir: V3().set(0, 1, 0), cone: 0.9, speed: [0.8, 2.2], life: [0.6, 1.1],
            cols: [0x9f64ff, 0x2a143d, 0xf3d484], width: 0.055, drag: 0.4
          });
        }
      }

      // Live Malakor mid-fight banter at 75% / 50% / 25% HP
      if (this.isInWorld && this.monsters) {
        for (let i = 0; i < this.monsters.length; i++) {
          const m = this.monsters[i];
          if (!m.dead && m.bossDef && m.bossDef.isFinal && !m.bossDef.storyName && m.maxHp > 0) {
            this.cineApproach?.(m,now);
            const frac = m.hp / m.maxHp;
            if (frac < 0.78 && !S.malakorBeats[75]) {
              S.malakorBeats[75] = true;
              this.storySpeak(m, 'Another champion wearing the same eyes... How many loops must I burn to keep her alive?!', { who: 'Archon Malakor', boss: true, dur: 4.6 });
            } else if (frac < 0.52 && !S.malakorBeats[50]) {
              S.malakorBeats[50] = true;
              this.storySpeak(lyra || this.player, 'Malakor—I remember! Let me go, you\'re tearing the sky apart!', { who: 'Lyra', dur: 4.6 });
            } else if (frac < 0.26 && !S.malakorBeats[25]) {
              S.malakorBeats[25] = true;
              this.storySpeak(m, 'Then strike with her light! Show me you can break what I could not!', { who: 'Archon Malakor', boss: true, dur: 4.6 });
            }
            break;
          }
        }
      }
    },

    renderFrame() {
      const r = orig.renderFrame ? orig.renderFrame.apply(this, arguments) : undefined;
      this.storyUpdateTalkPos && this.storyUpdateTalkPos();
      return r;
    }
  });

  // ---------------------------------------------------------------------------
  // 5. Hook Quest Template Rewrites Into mmo_rpg.js
  // ---------------------------------------------------------------------------
  const rpgProto = { initMMORpg: GP.initMMORpg };
  GP.initMMORpg = function () {
    const r = rpgProto.initMMORpg ? rpgProto.initMMORpg.apply(this, arguments) : undefined;
    try {
      if (this.questDefs) {
        const counters = {};
        this.questDefs.forEach((q) => {
          const ep = STORY_DATA[q.zone];
          if (!ep) return;
          if (q.kind === 'travel') {
            if (ep.travel && ep.travel.length >= 2) { q.title = ep.travel[0]; q.text = ep.travel[1]; }
            return;
          }
          if (!ep.quests) return;
          const idx = counters[q.zone] || 0;
          counters[q.zone] = idx + 1;
          const entry = ep.quests[idx];
          const kind = entry && String(entry[0]).split(' ')[0].toLowerCase();
          if (entry && entry.length >= 3 && kind === q.kind) {
            q.title = entry[1];
            q.text = entry[2];
          } else if (entry) console.warn('[storylive] quest copy skipped (kind mismatch)', q.id, entry[0]);
        });
      }
    } catch (e) { console.warn('[storylive] quest rewrite', e); }
    return r;
  };

  GP.storyDiscovery = function (q) {
    const ep = STORY_DATA[q.zone];
    let clue = ep && ep.explore && ep.explore[q.site];
    if (q.zone === 'catacombs' && q.site === 1) {
      const note = this.mmoState?.storyChoices?.note;
      if (note === 'hide' || note === 'confront') {
        const reply = note === 'hide' ? '“You carried my warning all this way?”' : '“I know why I wrote it now.”';
        clue = 'An empty tomb. Lyra’s face above the name LADY SERAPH. ' + reply;
      }
    }
    if (clue) this.storySpeak(this.aiAllies && this.aiAllies[0] || this.player, clue, { who: 'Discovery', dur: 5.5 });
    if (ep && ep.choiceAtExplore === q.site) {
      if (q.zone === 'whisperwood') {
        this.storyPresentChoice('note', 'WHISPERWOOD SECRET · MEMORY LOOP', 'You found Lyra\'s warning scratched into a fallen hero\'s blade.', [
          { id: 'confront', label: 'Show Lyra the Note Now', sub: 'Ask why her own handwriting warns against opening the Citadel.', reply: 'That... that is my hand. Why would I write a warning to myself?' },
          { id: 'hide', label: 'Hide the Note & Watch Her', sub: 'Keep it secret until the Catacombs prove what happened.', reply: 'Did you find something in the water? ...No matter, stay close.' }
        ]);
      } else if (q.zone === 'frostpeak') {
        this.storyPresentChoice('vow', 'FROSTPEAK · THE VOW', 'Frozen echoes of yourself line the glacier. The Signal came from YOU.', [
          { id: 'loop', label: 'Vow to Break the Loop', sub: 'Promise to end the Citadel cycle once and for all.', reply: 'Then whatever waits at the summit, we face it awake.' },
          { id: 'save', label: 'Vow to Save Lyra First', sub: 'Refuse any future that costs Ashenvale its Gatekeeper.', reply: 'No... if breaking the loop takes me with it, you must still let me go!' }
        ]);
      }
    }
  };

  // ---------------------------------------------------------------------------
  // 6. QA / Visual Preview Helper (window.__storyTest)
  // ---------------------------------------------------------------------------
  window.__storyTest = {
    setZoneRift(zoneId, mode) {
      const g = window.game; if (!g) return;
      g._storyZoneOverride = zoneId || null;
      if (g.setSkyRiftState) g.setSkyRiftState({ mode: mode !== undefined ? mode : null, scale: null });
      if (g.triggerSkyRiftStrike) g.triggerSkyRiftStrike(1.0);
    },
    previewMockup1() {
      const g = window.game; if (!g) return;
      g.storyEnsureUI();
      if ((!g.aiAllies || !g.aiAllies.length) && g.spawnAICompanions) g.spawnAICompanions(1);
      const lyra = g.aiAllies && g.aiAllies[0];
      g.storySetDome(true, 0.0);
      g.storyObjective('DEFEND THE GATEWAY');
      if (lyra) {
        g.storyApplyLyraDecay(lyra, 1.0);
        g.storySpeak(lyra, 'My shield will hold! Push forward!', { dur: 5.5 });
      }
      if (g.player && g.spawnFloatingText) g.spawnFloatingText(g.player.pos.clone().setY(2.2), '+50 ATK', '#ffd878', 16);
    },
    previewMockup2() {
      const g = window.game; if (!g) return;
      g.storyEnsureUI();
      const lyra = g.aiAllies && g.aiAllies[0];
      g.storySetDome(true, 0.58);
      g.storyObjective('SEAL THE EMBER WYRM');
      if (lyra) g.storySpeak(lyra, 'Take my light... Let\'s finish this!', { dur: 5.5 });
      g.storyShowSuperPrompt(() => {
        if (g.triggerSuperSpell && g.player) g.triggerSuperSpell(g.player, true);
      });
    },
    previewMockup3() {
      const g = window.game; if (!g) return;
      g._storyZoneOverride = 'breach';
      if ((!g.aiAllies || !g.aiAllies.length) && g.spawnAICompanions) g.spawnAICompanions(1);
      const lyra = g.aiAllies && g.aiAllies[0];
      if (lyra) {
        g.storyApplyLyraDecay(lyra, 0.18);
        g.storySetDome(true, 0.85);
        g.storySpeak(lyra, 'I can... still... fight... Keep going!', { dur: 6.5 });
      }
      g.storyObjective('REACH THE GATEWAY · LYRA IS FADING', 'critical');
      g.storyGrantLyraRelic(true);
      if (g.triggerSkyRiftStrike) g.triggerSkyRiftStrike(1.0);
    },
    previewEnding() {
      const g = window.game; if (g) g.storyOpenEndingChoice();
    },
    previewChron() {
      const g = window.game; if (!g) return;
      g.chronUnlock && g.chronUnlock(['ch1']);
    }
  };

  // Optional URL query-param preview mode for automated QA screenshots (?storyPreview=mockup2|mockup3|ending|chron)
  const PREV_MODE = new URLSearchParams(location.search).get('storyPreview');
  if (PREV_MODE) {
    const applyPreviewState = (g) => {
      g.storyClearArenaProps && g.storyClearArenaProps();
      if (g._op) {
        g._op.done = true;
        if (g._op.boss) g._op.boss.state = 'done';
        if (g._op.mobs) g._op.mobs.forEach((m) => { if (!m.dead) { const idx = g.monsters.indexOf(m); if (idx >= 0) g.removeMob(m, idx); } });
      }
      const ob = document.getElementById('cr-op-banner'); if (ob) ob.className = '';
      const os = document.getElementById('cr-op-skip'); if (os) os.style.display = 'none';
      const oc = document.getElementById('cr-op-cap'); if (oc) oc.style.opacity = '0';
      document.body.classList.remove('cr-w1', 'cr-op-clean', 'cr-title-on', 'hs-open', 'cr-acct-on', 'cr-create');
      document.body.classList.add('cr-booted', 'cr-ingame');

      if (PREV_MODE === 'mockup2') {
        const p = g.player;
        if ((!g.aiAllies || !g.aiAllies.length) && g.spawnAICompanions) g.spawnAICompanions(1);
        const lyra = g.aiAllies && g.aiAllies[0];
        const fx = Math.sin(p.yaw || 0), fz = Math.cos(p.yaw || 0);
        if (lyra) { lyra.pos.set(p.pos.x + fx * 3.5, 0, p.pos.z + fz * 3.5); lyra.yaw = p.yaw || 0; }
        let m = null;
        if (g.opSpawnWyrm) {
          m = g.opSpawnWyrm(new THREE.Vector3(p.pos.x + fx * 18, 12, p.pos.z + fz * 18));
          if (m) {
            m.pos.set(p.pos.x + fx * 18, 0, p.pos.z + fz * 18);
            m.hover = 0;
            const aimTgt = lyra ? lyra.pos : p.pos;
            m.yaw = m.targetYaw = Math.atan2(aimTgt.x - m.pos.x, aimTgt.z - m.pos.z);
            m.bossState.engaged = true;
            g.onBossEngaged && g.onBossEngaged(m);
            const tryRoar = (n) => {
              if (m.mixer && g.playEntityAnim) g.playEntityAnim(m, 'Roar', true);
              else if (n < 25) setTimeout(() => tryRoar(n + 1), 200);
            };
            tryRoar(0);
          }
        }
        g.storyEnsureUI();
        g.storySetDome(true, 0.62);
        g.storyObjective('SEAL THE EMBER WYRM');
        if (m) g.storyStartWyrmBreath(m, lyra || p);
        if (lyra) g.storySpeak(lyra, 'Take my light... Let\'s finish this!', { who: 'Lyra', dur: 15 });
        g.storyShowSuperPrompt(() => {
          g.storyStopWyrmBreath();
          if (g.triggerSuperSpell && g.player) g.triggerSuperSpell(g.player, true);
        });
      } else if (PREV_MODE === 'mockup3') {
        window.__storyTest.previewMockup3();
      } else if (PREV_MODE === 'ending') {
        g._storyZoneOverride = 'citadel';
        g.storyOpenEndingChoice();
      } else if (PREV_MODE === 'chron') {
        window.__storyTest.previewChron();
      }
    };

    const runPreview = (g) => {
      if (g._slPrevRan || !g._acct || !g.player || !g.scene || !g.acctEnterFreshInPlace) return;
      g._slPrevRan = true;
      document.body.classList.add('cr-booted');
      if (!g.isInWorld) {
        g._acct.mode = 'guest';
        g._acctStarted = true;
        g.acctEnterFreshInPlace({ id: 'prev_' + Date.now().toString(36), name: 'Kaelen', cls: 'vanguard', local: true });
      }
      const waitReady = (tries) => {
        if (g.isInWorld && g.player && g.player.glbNode && g.triggerSuperSpell) {
          setTimeout(() => applyPreviewState(g), 750);
          return;
        }
        if (tries < 40) setTimeout(() => waitReady(tries + 1), 200);
        else applyPreviewState(g);
      };
      setTimeout(() => waitReady(0), 400);
    };

    const origUpdate2 = GP.updateMMOWorld;
    GP.updateMMOWorld = function (dt) {
      if (!this._slPrevRan && this._acct && (document.body.classList.contains('cr-title-on') || document.body.classList.contains('cr-acct-on') || this.isInWorld)) {
        runPreview(this);
      }
      return origUpdate2.apply(this, arguments);
    };
  }
  GP.storyPrewarm = function (collect) {
    const r = this.renderer, sc = this.scene, cam = this.camera;
    if (this._slWarmed || !r || !r.compile || !sc || !cam) return;
    this._slWarmed = true;
    try {
      const lowFx = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
      const defs = { FBM_N: lowFx ? 2 : 3 };
      const geo = new THREE.PlaneGeometry(1, 1);
      const specs = [
        [DOME_V, DOME_F, { uTime: { value: 0 }, uAlpha: { value: 0 }, uCrack: { value: 0 }, uImpact: { value: 0 }, uImpactDir: { value: new THREE.Vector3(0, 0.25, 1) } }, THREE.AdditiveBlending],
        [BREATH_V, BREATH_BODY_F, { uTime: { value: 0 }, uLen: { value: 10 }, uScale: { value: 1.0 }, uFlare: { value: 1.05 }, uAlpha: { value: 0 } }, THREE.NormalBlending],
        [BREATH_V, BREATH_CORE_F, { uTime: { value: 0 }, uLen: { value: 10 }, uScale: { value: 0.48 }, uFlare: { value: 0.65 }, uAlpha: { value: 0 } }, THREE.AdditiveBlending],
        [MUZZLE_V, MUZZLE_F, { uTime: { value: 0 }, uAlpha: { value: 0 } }, THREE.NormalBlending],
        [DEFLECT_V, DEFLECT_F, { uTime: { value: 0 }, uAlpha: { value: 0 } }, THREE.NormalBlending],
      ];
      if (!lowFx) {
        specs.push([BREATH_LOBE_V, BREATH_WISP_F, { uTime: { value: 0 }, uLen: { value: 10 }, uScale: { value: 1.3 }, uFlare: { value: 1.35 }, uAlpha: { value: 0 } }, THREE.NormalBlending]);
      }
      const keepers = this._slKeepers = [geo];
      const tmp = new THREE.Scene();
      tmp.fog = sc.fog; tmp.environment = sc.environment || null;
      sc.traverseVisible((o) => {
        if (!o.isLight || o.parent === tmp) return;
        const L = o.isDirectionalLight ? new THREE.DirectionalLight() : o.isPointLight ? new THREE.PointLight() : o.isSpotLight ? new THREE.SpotLight()
          : o.isHemisphereLight ? new THREE.HemisphereLight() : o.isAmbientLight ? new THREE.AmbientLight() : o.isLightProbe ? new THREE.LightProbe() : null;
        if (L) { L.castShadow = !!o.castShadow; L.layers.mask = o.layers.mask; tmp.add(L); }
      });
      specs.forEach(([vs, fs, uni, blending]) => {
        const m = new THREE.ShaderMaterial({
          defines: defs, uniforms: uni, vertexShader: vs, fragmentShader: fs,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending,
        });
        m.userData.noTerrain = true;
        const mesh = new THREE.Mesh(geo, m);
        mesh.frustumCulled = false;
        tmp.add(mesh);
        keepers.push(m);
      });
      if (collect) { collect(tmp); return; }
      const tm0 = r.toneMapping;
      r.toneMapping = (this.composer && this.fxOn) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      try { r.compile(tmp, cam); } finally { r.toneMapping = tm0; }
    } catch (e) { /* compiles on climax if skipped */ }
  };
})();
