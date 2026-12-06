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
    max-width: min(86vw, 540px); padding: 8px 34px; text-align: center; opacity: 0; transition: opacity .35s ease;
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
  #cr-story-super b { display: inline-block; margin-right: 10px; padding: 2px 8px; border: 1px solid rgba(255,224,150,.75);
    background: rgba(255,214,120,.15); color: #ffe7a3; font: 700 12px 'JetBrains Mono', monospace; }
  @keyframes stSuperPulse { 0%,100% { box-shadow: 0 0 20px rgba(255,204,102,.38), inset 0 0 0 2px rgba(9,11,17,.88); }
    50% { box-shadow: 0 0 38px rgba(255,218,128,.78), inset 0 0 0 2px rgba(9,11,17,.88); transform: translateX(-50%) scale(1.03); } }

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
  #cr-story-ending .box { width: min(94vw, 680px); padding: 26px 26px 24px; color: #f6efe0; text-align: center;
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
        ['Kill 1', 'Silence the Outskirts', 'Rift-soaked Meadow Slimes are oozing out of the breach toward the Bastion gates. Thin them out.'],
        ['Kill 2', 'Follow the Tremors', 'Field Rats scattered the caravans south of the road when the sky first cracked. Clear them off the trail.'],
        ['Explore 1', 'Listen at the Windmill', 'The Windmill Ruins hum with static whenever lightning hits the sky rift. Scout the stones.'],
        ['Collect 1', 'Residue of the First Tear', 'Collect Rift-singed plumes from Feral Cluckbeasts so Elric can trace the Signal frequency.'],
        ['Kill 3', 'Cut the Swarm', 'Bog Hoppers are swarming toward the meadow center like moths to a flame. Push them back.'],
        ['Elite 1', 'Bounty: Old Mossbelly', 'A swollen spore-beast is broadcasting low tremors from the ridge. Put it down.'],
        ['Collect 2', 'Sever the Conduits', 'Bring back luminescent Sporecap stalks before the Rift signal takes root in Ashenvale soil.'],
        ['Explore 2', 'The Fungal Compass Ring', 'Purple lights flickered over the Fairy Ring at dusk. Inspect what buried relic is waking up.'],
        ['Kill 4', 'Break the Choir', 'Thornwing Wasps buzz in time with the deep signal beneath the turf. Break their choir.'],
        ['Elite 2', 'Bounty: Thumper the Unruly', 'Thumper crushed three Bastion scouts trying to map the fissure. End its rampage.'],
        ['Collect 3', 'Signal Dampeners', 'Gather dense Rift Jelly from Bubblegum Oozes to dampen the Signal before confronting Fungaron.'],
        ['Boss', '☠ Mycelord Fungaron, The Signal Host', 'Every trembling root leads to Fungaron. Cut it down—watch its casts and move when the ground glows!']
      ],
      travel: ['Follow the Signal to Whisperwood', 'Fungaron\'s dying spores repeated your name toward Whisperwood. Meet Ranger Sylwen at the forest outpost.']
    },
    whisperwood: {
      ep: 'EPISODE II · THOSE BEFORE YOU',
      line: 'Sylwen confesses: champions bearing your exact crest have walked into these woods before. None returned.',
      cliff: 'Under Moonwell Glade lies a shattered weapon identical to yours—carved with Lyra\'s handwriting: "IF I FORGET AGAIN, DO NOT LET ME OPEN THE CITADEL."',
      integrity: 0.92,
      explore: [
        'At the Hollow Oak, faded cloaks hang on the branches—four crests, worn again and again by champions who never came back.',
        'At Moonwell Glade you unearth a broken starter blade etched by Lyra: "IF I FORGET AGAIN, DO NOT LET ME OPEN THE CITADEL."'
      ],
      choiceAtExplore: 1,
      quests: [
        ['Kill 1', 'Feathers of the Storm', 'Sylwen\'s lookout Glade Birblings turned hostile the night the Rift opened. Clear the canopy approaches.'],
        ['Kill 2', 'Shadows in the Pines', 'Thicket Hounds stalk anyone carrying a rift-touched pendant. Thin the packs along the road.'],
        ['Explore 1', 'The Hollow Oak Graves', 'Other champions answered the Signal before you. Follow Sylwen\'s marks to the Hollow Oak.'],
        ['Collect 1', 'Ashen Pelts', 'Retrieve shadow-soaked pelts from Shadowpaw Prowlers; they still hum with faint portal static.'],
        ['Kill 3', 'Clear the Silk Trail', 'Webspinners have strung the canopy shut. Cut through them toward the ancient glade.'],
        ['Elite 1', 'Bounty: Venomfang Matriarch', 'The Matriarch nested directly over a buried Waystone. Reclaim the crossing.'],
        ['Collect 2', 'Glands of Veil-Silk', 'Gather silk glands from Webspinners; their glade-mist silk coats our blades against illusion.'],
        ['Explore 2', 'The Moonwell Confession', 'A faint golden spark pulses in the Moonwell Glade. Find what the water hid.'],
        ['Kill 4', 'Hush the Stampede', 'Thumper Brutes are pounding the forest floor. Put them down before the noise draws the Monkroose King.'],
        ['Elite 2', 'Bounty: Banana Bandit Kroo', 'Kroo stole locked supply chests torn straight from Ashenvale\'s first garrison.'],
        ['Collect 3', 'Antidote of Ash', 'Collect fangs from Moss Vipers steeped in Rift venom for the final push.'],
        ['Boss', '☠ Grimtooth, The Monkroose King', 'Grimtooth hoards the armor of fallen Loop champions. Break his frenzy and claim his vault!']
      ],
      travel: ['Descend to the Catacombs', 'Lyra\'s own handwriting warned against the Citadel. Seek Gravekeeper Moss at the Catacomb entrance to uncover who she really is.']
    },
    catacombs: {
      ep: 'EPISODE III · LADY SERAPH',
      line: 'Beneath the crypt stones lies a royal seal dated 400 years before the Rift... bearing Lyra\'s face.',
      cliff: 'Gronk\'s dying growl shakes the crypt: "Fools... my axes didn\'t break the seal. We were guarding the tomb so YOUR timeline wouldn\'t reset!"',
      integrity: 0.72,
      explore: [
        'The Ossuary Gate bears four-century-old reliefs of Lady Seraph—and the Archon standing beside her.',
        'Inside the Sunken Crypt rests an empty royal sarcophagus carved with Lyra\'s face: "LADY SERAPH, ANCHOR OF ASHENVALE."'
      ],
      taunt: 'Gronk guards the tomb! Nobody wakes her!',
      bossLine: 'A tomb... with MY face on it? Moss never told me. What else has everyone kept from me?',
      quests: [
        ['Kill 1', 'Restless Sentinels', 'The Bastion dead rose as Restless Bones the night the sky cracked. Clear the upper hall.'],
        ['Kill 2', 'Wings in the Vault', 'Blind crypt bats shriek in unison whenever the sky rift flashes. Thin them out.'],
        ['Explore 1', 'The Sealed Ossuary Gate', 'Ancient Bastion hinges sit backwards on this gate—built to lock something IN, or keep someone OUT.'],
        ['Collect 1', 'Dated Bone Etchings', 'Bring Moss engraved bone fragments from the Restless Bones; the dates predate the kingdom by centuries.'],
        ['Kill 3', 'Fire in the Tombs', 'Catacomb Flame Imps have set the deeper tombs alight. Snuff them out before the fire reaches Gronk\'s garrison.'],
        ['Elite 1', 'Bounty: Skullwraith Morvane', 'Morvane still recites an ancient Bastion roll-call—ending with Malakor\'s name.'],
        ['Collect 2', 'Grave Dust of Ages', 'Grave Oozes have soaked up the dust of the sealed alcoves. Bring it back so Moss can date when the crypt was closed.'],
        ['Explore 2', 'Tomb of Lady Seraph', 'Find the Sunken Crypt beneath the catacombs. Read the name carved on the effigy.'],
        ['Kill 4', 'Echoes of the Chained', 'Put down the wailing spirits trapped between two conflicting timelines.'],
        ['Elite 2', 'Bounty: Puglin Bonegnawer', 'Break through Gronk\'s vanguard champion blocking the throne steps.'],
        ['Collect 3', 'Ectoplasmic Keys', 'Draw ectoplasm wisps from Wailing Spirits to unlock the inner crypt chamber.'],
        ['Boss', '☠ Gronk, Puglin Warlord', 'Gronk refuses to let the Anchor cross deeper toward the Badlands. Shatter his warcry!']
      ],
      travel: ['Cross Into the Scorched Badlands', 'Gronk guarded a tomb bearing Lyra\'s face. Report to Caravan Master Rhaz in the Badlands where Ignaroth\'s fire scarred the dunes.']
    },
    badlands: {
      ep: 'EPISODE IV · MEMORY OF IGNAROTH',
      line: 'The Scorched Badlands are built over the ashes of earlier Ashenvales—and Ignaroth remembers why Malakor broke the sky.',
      cliff: 'Skullcrusher\'s war-totem splits open. Burned inside: Archon Malakor, once Ashenvale\'s hero, shattering time to keep Lyra from dying.',
      integrity: 0.58,
      explore: [
        'Bleached Titan Bones wear forged sunsteel armor—identical to Bastion royal guard.',
        'At Mirage Oasis, reflections in the water show Ashenvale Bastion intact... and on fire.'
      ],
      taunt: 'Bastion scrap makes a fine throne! Yours will too!',
      bossLine: 'That crest on his totem... it was Malakor\'s, before he wore a crown. Why do I know that?',
      quests: [
        ['Kill 1', 'Glassed Wasteland', 'Rift-heated Prickleblobs blister the caravan trail. Clear a safe corridor for Rhaz.'],
        ['Kill 2', 'Thorn & Cinder', 'Wherever burning sky-shards struck, the cacti woke up as Spined Cactoros. Cut them down.'],
        ['Explore 1', 'The Titan Bone Graveyard', 'Inspect the colossal skeletons half-buried in dune glass.'],
        ['Collect 1', 'Crystalline Needles', 'Collect needles from Spined Cactoros, fused with purple rift glass.'],
        ['Kill 3', 'Ash-Runners', 'Dustclaw Raptors hunt beside the volcanic fissures the rift tore open.'],
        ['Elite 1', 'Bounty: Armabee Queen Zzyra', 'The Armabee Queen has nested in the canyon among salvaged Bastion banners. Clear her out.'],
        ['Collect 2', 'Raptor Claws', 'Bring Dustclaw Raptor talons, charred hot enough to melt iron.'],
        ['Explore 2', 'The Time Mirage', 'A wavering illusion shimmers over Mirage Oasis. Step inside before it fades.'],
        ['Kill 4', 'Ironjaw Renegades', 'Ironjaw Orcs worship the Rift\'s gold fire; break their hold on the ridge.'],
        ['Elite 2', 'Bounty: Ironjaw Pitboss', 'Topple the Ironjaw Pitboss guarding the Obsidian Quarry.'],
        ['Collect 3', 'Totems of Ash', 'Take war-totems from Ironjaw Orcs; they are etched with Malakor\'s old human crest.'],
        ['Boss', '☠ Warchief Skullcrusher, Lord of the Dunes', 'Skullcrusher rules the dunes from a throne of Bastion scrap. Break him—and when Ignaroth descends (Lv 28), settle your score from the Meadows!']
      ],
      travel: ['Ascend to Frostpeak Summit', 'Skullcrusher\'s totem showed Malakor shattering time to save Seraph. Climb to Seer Ylva on Frostpeak to trace the Signal\'s true sender.']
    },
    frostpeak: {
      ep: 'EPISODE V · THE FROZEN ECHOES',
      line: 'Four statues of crystalized champions stand frozen in Frostpeak. Seer Ylva reveals who is truly sending the Signal.',
      cliff: 'Ylva\'s vision shatters: the Signal isn\'t Malakor calling Lyra. It\'s a dying future version of YOU broadcasting backward through the Rift!',
      integrity: 0.42,
      explore: [
        'The Frozen Shrine preserves ancient prayers carved in YOUR own handwriting.',
        'At Shattered Glacier stand four frozen champions locked mid-Super-Spell—Vanguard, Ranger, Arcanist, Berserker. Previous loops of YOU.'
      ],
      choiceAtExplore: 1,
      classBoss: {
        vanguard: 'One statue raised my exact shield stance... We stood right here before.',
        ranger: 'My arrows curve the exact way the frozen Ranger\'s did in the glacier.',
        arcanist: 'The ice didn\'t freeze them—time stopped inside their scythe swing.',
        berserker: 'Those frozen fools hesitated at the final blow. I won\'t!'
      },
      quests: [
        ['Kill 1', 'Whiteout Scouts', 'Snowball Yetis circle Ylva\'s shrine ridge in the blizzard. Clear them.'],
        ['Kill 2', 'Glacier Gulpers', 'Frozen Gulpers lie in ambush along the frozen ascent. Break it.'],
        ['Explore 1', 'The Frozen Shrine', 'Reach the high shrine where fires burn cold blue beside the Rift.'],
        ['Collect 1', 'Everfrost Shards', 'Cryo-Rift Imps carry ice that traps whispers from earlier days—bring their shards to Ylva to decode.'],
        ['Kill 3', 'Rift-Touched Cold', 'Frost Glubs pour from a frost fracture weeping purple light. Push them back.'],
        ['Elite 1', 'Bounty: Elder Goleling Krag', 'Krag guards the pass below the Shattered Glacier.'],
        ['Collect 2', 'Pelts Against the Void', 'Gather fur from Snowball Yetis, dense enough to resist spatial chill.'],
        ['Explore 2', 'Hall of Frozen Loops', 'See what lies preserved inside the blue wall of the Shattered Glacier.'],
        ['Kill 4', 'Avalanche Guard', 'Yeti brutes tear down ice bridges toward the mountain crest.'],
        ['Elite 2', 'Bounty: Old Snowbeard', 'Put down the alpha brute haunting the eastern peak.'],
        ['Collect 3', 'Prism-Ink Tears', 'Harvest ink from Frost Glubs to scribe Ylva\'s anti-loop ward.'],
        ['Boss', '☠ Frostmaw, The Time-Locked Peak', 'Shatter Frostmaw\'s ice armor—and witness the truth inside the Rift!']
      ],
      travel: ['Enter the Astral Breach', 'The Signal came from a dying future version of YOU. Hurry to Riftwatcher Ozen at the Breach—Lyra\'s light is fading fast!']
    },
    breach: {
      ep: 'EPISODE VI · THE FADING SUMMIT',
      line: 'Lyra\'s golden seal is tearing apart from the inside. She keeps walking anyway—even as her form fades into violet ash.',
      cliff: 'She pours her final golden spark into your weapon as her shield cracks in half: "Take my light. Reach the Archon\'s Gateway—don\'t stop for me!"',
      integrity: 0.18,
      explore: [
        'Inside the Crashed Xeno Pod plays a crisp recording: "Timeline Corruption 94%. Target: Subject Seraph."',
        'At the Gravity Well, stones fall upward toward the growing Sky Rift.'
      ],
      taunt: 'PARADOX ANCHOR DETECTED: SUBJECT SERAPH. PURGING CORRUPTED TIMELINE.',
      bossLine: 'It wasn\'t hunting you. It was hunting ME. Why does the rift want me erased?',
      quests: [
        ['Kill 1', 'Cleanse the Rift-Edge', 'Xeno Bloblings ooze out of purple space; clear them while Lyra\'s light flickers!'],
        ['Kill 2', 'Swarm Protocols', 'Cut through the Xeno-Scolitex tide tearing at Lyra\'s cracking dome.'],
        ['Explore 1', 'Black Box of Worlds', 'A crashed pod pulses at the ridge—check why the Xeno came here.'],
        ['Collect 1', 'Xeno-Prism Keys', 'Gather prisms from Oculichrysalis Watchers; they bend light around paradox zones.'],
        ['Kill 3', 'Squids at the Brink', 'Void Squidles are drifting in to feed on Lyra\'s fading heartbeat. Drive them off.'],
        ['Elite 1', 'Bounty: Prime Stalker Vex', 'Vex hunts weakened Anchors through fractured space.'],
        ['Collect 2', 'Void Ink Cells', 'Harvest Void Squidle cores to stabilize Lyra\'s tether one last time.'],
        ['Explore 2', 'The Gravity Well', 'Reach the crater where sky and stone pull toward the Citadel spires.'],
        ['Kill 4', 'Audit Terminated', 'Destroy the Xeno Stalkers closing the perimeter.'],
        ['Elite 2', 'Bounty: Overseer Eye', 'Shatter the scanner targeting Lyra\'s last spark.'],
        ['Collect 3', 'Carapace Plating', 'Strip carapace plates from Xeno Stalkers to survive the Juggernaut\'s beam.'],
        ['Boss', '☠ Astral Cyclops Juggernaut, Purger of Timelines', 'Protect Critical Lyra and break the Purger before it erases Ashenvale!']
      ],
      travel: ['March to the Infernal Wastes', 'Carrying Lyra\'s burning Relic, follow her trail to Flamewarden Ashka before she reaches the Gate of Cinders alone.']
    },
    infernal: {
      ep: 'EPISODE VII · ASHES OF THE OATH',
      line: 'At the Gate of Cinders, every wiped memory returns to Lyra—and you learn the terrible cost of defeating Malakor.',
      cliff: 'Lyra runs ahead into the obsidian storm: "Every time a champion kills him, the Citadel wipes my memory and resets the world! I have to end this at the Throne!"',
      integrity: 0.25,
      explore: [
        'Brimstone Caldera still holds the charred fragments of a broken wedding-oath ring bearing two crests.',
        'At the Gate of Cinders, the sky tears overhead like a wound spilling molten gold.'
      ],
      quests: [
        ['Kill 1', 'Walk Through Fire', 'Cut through Inferno Imps pouring down the Citadel causeway.'],
        ['Kill 2', 'Brood of Ignaroth', 'Lava Whelps guard the molten approaches; keep pushing forward.'],
        ['Explore 1', 'Caldera of Broken Oaths', 'Something gold glints beside the lava shore.'],
        ['Collect 1', 'Brimstone Cores', 'Pull brimstone hearts from Inferno Imps; they pulse in sync with the Citadel bells.'],
        ['Kill 3', 'Fiends of the Bridge', 'Pit Fiends hold the Rift Bridge. Break through them.'],
        ['Elite 1', 'Bounty: Fiendlord Baal-Zoth', 'Clear the demon captain holding the lower gate.'],
        ['Collect 2', 'Molten Drake Scales', 'Collect heat-forged scales from Ember Drakes for Ashka\'s ward.'],
        ['Explore 2', 'The Gate of Cinders', 'Stand at the Gate of Cinders where the first Chrono-Rift opened 400 years ago.'],
        ['Kill 4', 'Heralds of the Throne', 'Hellfire Alpakings lead Malakor\'s blazing vanguard. Scatter them.'],
        ['Elite 2', 'Bounty: Scorchmane', 'Defeat the hellfire beast stalking the Obsidian Bridge.'],
        ['Collect 3', 'Horns of the Pit', 'Claim Pit Fiend horns as proof to break the Citadel barrier.'],
        ['Boss', '☠ Azhazel, The Azure Tyrant', 'Break Azhazel\'s torment and tear open the final road to the Chrono Citadel!']
      ],
      travel: ['Storm the Chrono Citadel', 'Every wiped memory has returned to Lyra. Climb the obsidian causeway into the Chrono Citadel and find her before Malakor does.']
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
        ['Kill 1', 'Shades of Yesterday', 'Cut through Shade Initiates guarding the Citadel stairs.'],
        ['Kill 2', 'Magus of Hours', 'Silence the Timeworn Magi sustaining the loop barrier.'],
        ['Explore 1', 'Hall of Broken Ages', 'Walk the grand hall where countless timelines converge.'],
        ['Collect 1', 'Chrono Dust', 'Chrono Revenants shed shimmering sand from their cracked hourglass hearts. Gather it.'],
        ['Kill 3', 'Knives in the Loop', 'Chrono Assassins blink through the halls, striking from moments that haven\'t happened yet. Cut them down.'],
        ['Elite 1', 'Bounty: Blade of the Archon', 'Duel Malakor\'s shadowed assassin before reaching the upper steps.'],
        ['Collect 2', 'Shattered Hourglasses', 'Archon Sentinels are powered by halted hourglasses. Break them and collect the glass.'],
        ['Explore 2', 'The Reverse Clocktower', 'Climb to the Clocktower Spire where the Signal originated.'],
        ['Kill 4', 'Archon Sentinels', 'Break the final golden sentinels before the throne steps.'],
        ['Elite 2', 'Bounty: Throne Warden', 'Vanquish the last guardian before the Chrono-Fused Archon.'],
        ['Collect 3', 'Archon Sigils', 'Claim royal sigils from the Chrono Assassins of Malakor\'s inner court.'],
        ['Boss', '☠ MALAKOR, The Chrono-Fused Archon', 'Raise Lyra\'s Light and face Archon Malakor beneath the endless sky!']
      ]
    }
  };
  window.CR_STORY_DATA = STORY_DATA;

  // ---------------------------------------------------------------------------
  // 3. Lyra Golden Barrier Dome Shader & Ember/Breath VFX Helpers
  // ---------------------------------------------------------------------------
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
    uniform float uTime; uniform float uAlpha; uniform float uCrack;
    varying vec3 vNorm; varying vec3 vView; varying vec2 vUv; varying vec3 vLocal;
    float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x),
                 mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float fres = pow(1.0 - clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0), 2.2);
      float swirl = 0.5 + 0.5 * sin(vLocal.y * 8.0 - uTime * 2.6 + sin(vLocal.x * 4.2 + vLocal.z * 4.2));
      float ribbon = pow(swirl, 3.0) * 0.65 + pow(0.5 + 0.5 * cos(vLocal.x * 6.0 + uTime * 1.9 - vLocal.y * 3.5), 4.0) * 0.28;

      // Procedural jagged purple rift fractures when uCrack > 0.05
      float shatter = 0.0;
      float hole = 0.0;
      if (uCrack > 0.05) {
        vec2 cp = vec2(atan(vLocal.x, vLocal.z) * 2.2, vLocal.y * 3.8);
        float c1 = abs(vn(cp * 3.0 + 1.4) - 0.5);
        float c2 = abs(vn(cp * 6.5 - 2.1) - 0.5);
        float bolt = min(c1, c2 * 1.25);
        shatter = smoothstep(0.025 + uCrack * 0.095, 0.005, bolt) * clamp(uCrack * 1.6, 0.0, 1.0);
        if (uCrack > 0.65) {
          float gapN = vn(cp * 1.8 + 4.2);
          hole = smoothstep(1.05 - uCrack, 0.9 - uCrack, gapN) * 0.72;
        }
      }

      vec3 gold = vec3(1.0, 0.80, 0.34);
      vec3 bright = vec3(1.0, 0.96, 0.82);
      vec3 violet = vec3(0.68, 0.24, 1.0);
      vec3 col = gold * (0.14 + fres * 1.15 + ribbon * (0.18 + fres * 0.65)) + bright * (fres * fres * 0.55);
      col = mix(col, violet * 1.8 + vec3(0.18, 0.04, 0.28), shatter * 0.92);
      float edgeGlow = fres * 0.56 + ribbon * (0.06 + fres * 0.24) + shatter * 0.85;
      float a = clamp((0.04 + edgeGlow) * uAlpha * (1.0 - hole), 0.0, 0.90);
      gl_FragColor = vec4(col, a);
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
      this.storyUpdateTalkPos();
    },

    storyUpdateTalkPos() {
      const ui = this._slUi, S = this._slState;
      if (!ui || !S) return;
      if (performance.now() > S.talkUntil) {
        if (ui.talk.classList.contains('on')) ui.talk.classList.remove('on');
        return;
      }
      if (!S.talkTarget || !this.camera) {
        ui.talk.style.left = '50%'; ui.talk.style.top = '22%';
        return;
      }
      this._slV = this._slV || new THREE.Vector3();
      const v = this._slV.copy(S.talkTarget);
      v.y += S.talkYOff;
      v.project(this.camera);
      if (v.z > 1) {
        ui.talk.style.left = '50%'; ui.talk.style.top = '22%';
        return;
      }
      const w = window.innerWidth, h = window.innerHeight;
      const sx = Math.max(w * 0.22, Math.min(w * 0.78, (v.x * 0.5 + 0.5) * w));
      const sy = Math.max(h * 0.14, Math.min(h * 0.68, (-v.y * 0.5 + 0.5) * h));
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
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uCrack: { value: 0 } },
        vertexShader: DOME_V, fragmentShader: DOME_F,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      });
      const lowSeg = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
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

    // Ignaroth fiery breath stream colliding with Lyra's barrier dome (Mockup 2)
    storyStartWyrmBreath(wyrm, targetEnt) {
      this.storyEnsureUI();
      const S = this._slState;
      if (!wyrm || !this.scene) return;
      if (!S.breath) {
        const g = new THREE.ConeGeometry(1.85, 1.0, 16, 1, true);
        g.translate(0, -0.5, 0);
        g.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: 0xff7b29, transparent: true, opacity: 0.72,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        const coreMat = new THREE.MeshBasicMaterial({
          color: 0xffe49c, transparent: true, opacity: 0.85,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        const outer = new THREE.Mesh(g, mat);
        const inner = new THREE.Mesh(g.clone(), coreMat);
        inner.scale.set(0.55, 0.55, 0.96);
        const grp = new THREE.Group();
        grp.add(outer); grp.add(inner);
        grp.frustumCulled = false; grp.renderOrder = 16;
        this.scene.add(grp);
        S.breath = { grp, outer, wyrm, targetEnt, sparkT: 0 };
      } else {
        S.breath.wyrm = wyrm;
        S.breath.targetEnt = targetEnt;
        S.breath.grp.visible = true;
      }
    },

    storyStopWyrmBreath() {
      const S = this._slState;
      if (!S || !S.breath) return;
      const B = S.breath;
      if (this.scene) this.scene.remove(B.grp);
      B.grp.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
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
          if (pick.reply) this.storySpeak(this.aiAllies && this.aiAllies[0], pick.reply, { who: 'Lyra', dur: 4.2 });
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
      if (Math.abs((S.fadingApplied || -1) - integrity) < 0.03) return;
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
        arcanist: ["Lyra's Chronoscythe", 'Scythe'],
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
      if (this.audio && this.audio.playSpell) this.audio.playSpell('ult');
    },

    // ---------------------------------------------------------------------------
    // Phase 4: Post-Malakor Dual Ending Choice
    // ---------------------------------------------------------------------------
    storyOpenEndingChoice() {
      const ui = this.storyEnsureUI();
      const box = ui.ending;
      box.innerHTML = `<div class="box">
        <div class="k">CHRONO CITADEL · THE FINAL CHOICE</div>
        <h2>The Archon Falls — What Becomes of Time?</h2>
        <p>Malakor releases his hold on the Chrono-Throne. Above the Spire, the great Rift trembles. Lyra reaches for your hand—every loop has led to this single breath.</p>
        <div class="opts">
          <button type="button" class="opt" data-end="shatter" style="--c:#f3c86b">
            <b>Shatter the Chrono-Throne</b>
            <span>Destroy the 400-year anchor forever. Malakor bids Lyra a quiet farewell, and golden dawn heals the torn sky across Ashenvale.</span>
            <em>Reward: Dawn Sky · Title "Breaker of Cycles" · +250 🪙 · +15 💠</em>
          </button>
          <button type="button" class="opt" data-end="anchor" style="--c:#b266ff">
            <b>Claim the Chrono-Anchor</b>
            <span>Take Malakor's burden yourself—commanding both timelines beneath a sovereign violet-gold crown so no age is lost.</span>
            <em>Reward: Sovereign Sky · Title "Sovereign of the Rift" · +250 🪙 · +15 💠</em>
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
      if (st) {
        st.endingChoice = pick;
        st.title = pick === 'shatter' ? 'Breaker of Cycles' : 'Sovereign of the Rift';
      }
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
        this.storySpeak(lyra || this.player, "It's over... Look at the sky. Thank you, my friend.", { who: 'Lyra', dur: 5.5 });
      } else {
        this.storySpeak(this.player, "The timeline holds. Ashenvale endures under our watch.", { dur: 5.5 });
      }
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
        if (mob && mob.bossDef && !mob.isWorldBoss && !mob._opWyrm) {
          const z = ((window.MMO && MMO.ZONES) || []).find((q) => q.boss && (q.boss === mob.bossDef || q.boss.name === mob.bossDef.name));
          const ep = z && STORY_DATA[z.id];
          const cls = (this.player && this.player.classId) || 'vanguard';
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
          if (ep) {
            const ly = this.aiAllies && this.aiAllies[0];
            if (ep.bossLine) this.storySpeak(ly || this.player, ep.bossLine, { who: ly ? 'Lyra' : 'Lyra · over the rift', dur: 4.5 });
            this.storyCliffhanger(ep.ep, ep.cliff);
          }
          if (z && z.id === 'citadel' && !fromNetwork && !(this.mmoState && this.mmoState.endingChoice)) {
            setTimeout(() => this.storyOpenEndingChoice(), 2200);
          }
        }
        // Special Ignaroth World Boss Rematch memory echo (Ep 4)
        if (mob && mob.bossDef && mob.bossDef.type === 'ember_wyrm' && !mob._opWyrm) {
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
      if ((S.domeTargetAlpha > 0.01 || S.domeAlpha > 0.01) && lyraAlive) {
        this.storyEnsureDome();
        S.domeAlpha += (S.domeTargetAlpha - S.domeAlpha) * Math.min(1, stepDt * 3.5);
        S.domeCrack += (S.domeTargetCrack - S.domeCrack) * Math.min(1, stepDt * 3.0);
        if (S.dome) {
          S.dome.visible = S.domeAlpha > 0.02;
          S.dome.position.set(lyra.pos.x, lyra.pos.y + 1.0, lyra.pos.z);
          S.domeMat.uniforms.uTime.value += stepDt;
          S.domeMat.uniforms.uAlpha.value = S.domeAlpha;
          S.domeMat.uniforms.uCrack.value = S.domeCrack;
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

      // Update Ignaroth Flame Breath cone onto Lyra's dome
      if (S.breath && S.breath.wyrm) {
        const B = S.breath, w = B.wyrm;
        const tgt = B.targetEnt ? B.targetEnt.pos : (this.player && this.player.pos);
        if (tgt) {
          const sx = w.pos.x, sy = w.pos.y + 3.8 + (w.hover || 0) * 0.45, sz = w.pos.z;
          const tx = tgt.x, ty = tgt.y + 1.2, tz = tgt.z;
          B.grp.position.set(sx, sy, sz);
          B.grp.lookAt(tx, ty, tz);
          const dist = Math.max(3, Math.hypot(tx - sx, ty - sy, tz - sz) - 2.6);
          const pulse = 1.0 + 0.14 * Math.sin(now * 0.025);
          B.outer.scale.set(pulse, pulse, dist);
          B.sparkT -= stepDt;
          if (B.sparkT <= 0 && this.vfxSparks) {
            const lowFx = document.body.classList.contains('touch-ui') || this.gfxQuality === 'low';
            B.sparkT = lowFx ? 0.16 : 0.08;
            this.vfxSparks(V3().set(tx, ty + 0.4, tz), lowFx ? 2 : 4, { cols: [0xff9a3c, 0xffd86b, 0xa855f7], speed: [3, 8], life: [0.25, 0.55], width: 0.07 });
          }
        }
      }

      // Progressive "Fading Lyra" visual state & Zone 6 Critical Event
      if (this.isInWorld && this.currentZone !== S.prevZone) {
        S.prevZone = this.currentZone;
        const z = this._storyZoneOverride || this.currentZone;
        const ep = STORY_DATA[z];
        if (ep && !this._op) {
          this.storyObjective(ep.ep.split('·')[1] ? ep.ep.split('·')[1].trim() : ep.ep);
          if (z === 'breach' && this.mmoState && !this.mmoState.storyRelic) {
            // Zone 6: Fading Summit event
            if ((!this.aiAllies || !this.aiAllies.length) && this.spawnAICompanions) {
              try { this.spawnAICompanions(1); } catch (e) { /* ignore */ }
            }
            setTimeout(() => {
              const l = this.aiAllies && this.aiAllies[0];
              if (l) {
                this.storyApplyLyraDecay(l, 0.18);
                this.storySetDome(true, 0.82);
                this.storySpeak(l, 'I can... still... fight... Keep going!', { who: 'Lyra', dur: 4.8 });
              }
              this.storyObjective('REACH THE ARCHON\'S GATEWAY (AI LYRA CRITICAL)', 'critical');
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
          if (!m.dead && m.bossDef && m.bossDef.isFinal && m.maxHp > 0) {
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
  const rpgProto = { initMMORpg: GP.initMMORpg, updateQuestExplore: GP.updateQuestExplore };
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

  GP.updateQuestExplore = function () {
    const before = {};
    if (this.questDefs) {
      this.questDefs.forEach((q) => {
        if (q.kind === 'explore') {
          const s = this.questState && this.questState(q.id);
          before[q.id] = s ? s.s : '';
        }
      });
    }
    const r = rpgProto.updateQuestExplore ? rpgProto.updateQuestExplore.apply(this, arguments) : undefined;
    if (this.questDefs) {
      this.questDefs.forEach((q) => {
        if (q.kind === 'explore') {
          const s = this.questState && this.questState(q.id);
          if (s && s.s === 'ready' && before[q.id] === 'active') {
            const ep = STORY_DATA[q.zone];
            const clue = ep && ep.explore && ep.explore[q.site];
            if (clue) this.storySpeak(this.aiAllies && this.aiAllies[0] || this.player, clue, { who: 'Discovery', dur: 5.5 });
            if (ep && ep.choiceAtExplore === q.site) {
              if (q.zone === 'whisperwood') {
                this.storyPresentChoice('note', 'WHISPERWOOD SECRET · MEMORY LOOP', 'You found Lyra\'s warning scratched into a fallen hero\'s blade.', [
                  { id: 'confront', label: 'Show Lyra the Note Now', sub: 'Ask why her own handwriting warns against opening the Citadel.', reply: 'That... that is my hand. Why would I write a warning to myself?' },
                  { id: 'hide', label: 'Hide the Note & Watch Her', sub: 'Keep it secret until the Catacombs prove what happened.', reply: 'Did you find something in the water? ...No matter, stay close.' }
                ]);
              } else if (q.zone === 'frostpeak') {
                this.storyPresentChoice('vow', 'FROSTPEAK REVELATION · ANCHOR-SEVEN', 'Frozen echoes of yourself line the glacier. The Signal came from YOU.', [
                  { id: 'loop', label: 'Vow to Break the Loop', sub: 'Promise to end the Citadel cycle once and for all.', reply: 'Then whatever waits at the summit, we face it awake.' },
                  { id: 'save', label: 'Vow to Save Lyra First', sub: 'Refuse any future that costs Ashenvale its Gatekeeper.', reply: 'No... if breaking the loop takes me with it, you must still let me go!' }
                ]);
              }
            }
          }
        }
      });
    }
    return r;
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
      g.storyObjective('REACH THE ARCHON\'S GATEWAY (AI LYRA CRITICAL)', 'critical');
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
          if (m) { m.pos.set(p.pos.x + fx * 18, 0, p.pos.z + fz * 18); m.hover = 0; m.bossState.engaged = true; g.onBossEngaged && g.onBossEngaged(m); }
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
})();
