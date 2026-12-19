/* =============================================================================
 * Chrono-Rift — Talent Constellations
 *
 *  Data:   per class, two constellations of its own plus the shared Agility & Stamina
 *          (Vanguard: Parry Mastery + Warden, Arcanist: Elemental Arts + Chronomancy,
 *          Berserker: Bloodlust + Earthshaker, Ranger: Marksman + Shadowcraft). Each holds
 *          passive stat nodes and 2 KEYSTONES that change how combat plays, of which a hero
 *          takes one. 1 talent point per hero level (cap 50) against 66 ranks: builds differ.
 *  State:  unlocked node ranks live per class in `player.talents` ({ nodeId: rank }),
 *          persisted to localStorage, mirrored into mmoState, best-effort synced to
 *          Supabase (`arpg_heroes.talents` jsonb, see README) and announced to co-op
 *          peers in the player-state payload.
 *  Hooks:  stat mods feed `this._talentMods` (read by mmo_combat.js via `tv(key)`):
 *          parry window, block cost/damage, posture, riposte, i-frames, roll cost,
 *          stamina regen; this file adds crit rate/damage, skill/basic damage,
 *          cooldowns, move speed and the keystone behaviours.
 *  UI:     T (or the ✦ Talents button) opens a full-screen glass constellation.
 * ============================================================================= */
(function () {
  'use strict';
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  // painted medallions for the nodes
  const TAL_ASSET = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const sig = (file) => `<img class="tal-img" src="${TAL_ASSET}${file}" alt=""/>`;

  // ---------------------------------------------------------------------------
  // Trees: every class has two constellations of its own plus the shared Agility & Stamina.
  // Each constellation: a root, two paths of two nodes, and two keystones at the top of which a hero
  // takes ONE. A constellation holds 22 ranks, a class 66, and a hero earns 50 points (1 per level),
  // so a level 50 hero masters two constellations and dips into the third: builds differ.
  // Layout (% inside the branch field, y = 100 bottom): root 50/88, paths 24/66 + 18/42 and 76/66 + 82/42,
  // keystones 32/14 and 68/14.
  // ---------------------------------------------------------------------------
  const KS_NEED = 10;   // points in a constellation before its keystone opens
  const ms = (v, r) => `${Math.round(1000 * v * r)} ms`;
  // one branch from a compact spec: [root, left1, right1, left2, right2, ksLeft, ksRight]
  function branch(id, name, blurb, color, glow, crest, specs) {
    const P = [[50, 88], [24, 66], [76, 66], [18, 42], [82, 42], [32, 14], [68, 14]];
    const REQ = [null, 0, 0, 1, 2, 3, 4];
    const nodes = specs.map((s, i) => {
      const n = Object.assign({}, s, { x: P[i][0], y: P[i][1], icon: sig(s.icon) });
      if (REQ[i] !== null) n.req = [specs[REQ[i]].id];
      if (i >= 5) { n.ks = true; n.max = 1; n.need = KS_NEED; }
      return n;
    });
    return { id, name, blurb, color, glow, icon: sig(crest), nodes };
  }
  const BRANCHES = [
    // ---- shared by every class --------------------------------------------------------------
    branch('agile', 'Agility & Stamina', 'Never be where the blade lands.', '#6dffb0', 'rgba(109,255,176,0.5)', 'crest_ranger.webp', [
      { id: 'a_wind', name: 'Second Wind', icon: 'gear_feet.webp', max: 5, mods: { stamRegen: 0.08 }, desc: (r) => `Stamina regeneration <b>+${pct(0.08 * r)}</b>.` },
      { id: 'a_light', name: 'Light Feet', icon: 'gear_dagger.webp', max: 4, mods: { rollCost: 0.08 }, desc: (r) => `Dodge rolls cost <b>${pct(0.08 * r)}</b> less stamina.` },
      { id: 'a_fleet', name: 'Fleet', icon: 'skill_ranger_2.webp', max: 4, mods: { moveSpeed: 0.02 }, desc: (r) => `Movement speed <b>+${pct(0.02 * r)}</b>.` },
      { id: 'a_ghost', name: 'Ghost Step', icon: 'skill_dodge.webp', max: 4, mods: { iframes: 0.02 }, desc: (r) => `Dodge invulnerability <b>+${ms(0.02, r)}</b> (base 250 ms).` },
      { id: 'a_moment', name: 'Momentum', icon: 'skill_ranger_3.webp', max: 4, mods: { momentum: 0.06 }, desc: (r) => `For 1.5 s after a dodge, your attacks deal <b>+${pct(0.06 * r)}</b> damage.` },
      { id: 'ak_mirage', name: 'Mirage Step', icon: 'skill_ranger_4.webp', desc: () => `Dodging leaves a <b>mirage clone</b> that detonates after 0.6 s (3.5 m, 120% weapon damage).` },
      { id: 'ak_evade', name: 'Perfect Evasion', icon: 'ui_portal.webp', desc: () => `Dodging <i>through</i> an attack refunds <b>20 stamina</b>; your next hit within 3 s is a guaranteed crit with +30% damage.` }
    ]),
    // ---- Vanguard ---------------------------------------------------------------------------
    branch('guard', 'Parry Mastery', 'Hold the line. Turn every blow back on its owner.', '#ffd56b', 'rgba(255,213,107,0.55)', 'crest_vanguard.webp', [
      { id: 'g_steady', name: 'Steady Guard', icon: 'gear_shield.webp', max: 5, mods: { blockCost: 0.06 }, desc: (r) => `Blocking costs <b>${pct(0.06 * r)}</b> less stamina.` },
      { id: 'g_timing', name: 'Keen Timing', icon: 'skill_parry.webp', max: 4, mods: { parryWindow: 0.015 }, desc: (r) => `Perfect Parry window <b>+${ms(0.015, r)}</b> (base 180 ms).` },
      { id: 'g_posture', name: 'Iron Posture', icon: 'gear_hammer.webp', max: 4, mods: { postureDmg: 0.1 }, desc: (r) => `Hits, blocks and parries deal <b>${pct(0.1 * r)}</b> more posture damage.` },
      { id: 'g_bulwark', name: 'Bulwark', icon: 'skill_vanguard_2.webp', max: 4, mods: { blockDmg: 0.1 }, desc: (r) => `Damage taken while blocking <b>−${pct(0.1 * r)}</b>.` },
      { id: 'g_exec', name: 'Executioner', icon: 'gear_sword.webp', max: 4, mods: { riposte: 0.12 }, desc: (r) => `Critical Riposte damage <b>+${pct(0.12 * r)}</b>.` },
      { id: 'gk_wave', name: 'Retribution Wave', icon: 'skill_vanguard_4.webp', desc: () => `A Perfect Parry unleashes an <b>elemental shockwave</b> (5.5 m, 150% weapon damage, heavy).` },
      { id: 'gk_counter', name: 'Counter Stance', icon: 'skill_vanguard_1.webp', desc: () => `A Perfect Parry <b>resets Seismic Slam</b> and empowers it: +30% damage for 3 s.` }
    ]),
    branch('warden', 'Warden', 'A wall for the party. The last one standing.', '#ffb35c', 'rgba(255,179,92,0.5)', 'skill_vanguard_3.webp', [
      { id: 'w_hold', name: 'Stalwart', icon: 'gear_chest.webp', max: 5, mods: { dmgTaken: 0.02 }, desc: (r) => `All damage taken <b>−${pct(0.02 * r)}</b>.` },
      { id: 'w_quake', name: 'Faultline', icon: 'skill_vanguard_2.webp', max: 4, mods: { slot2Dmg: 0.08 }, desc: (r) => `Seismic Slam damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 'w_rush', name: 'Juggernaut', icon: 'skill_vanguard_3.webp', max: 4, mods: { slot3Dmg: 0.08 }, desc: (r) => `Aegis Rush damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 'w_banner', name: 'Rallying Standard', icon: 'skill_vanguard_4.webp', max: 4, mods: { ultCdr: 0.06 }, desc: (r) => `Phalanx Banner cooldown <b>−${pct(0.06 * r)}</b>.` },
      { id: 'w_giant', name: 'Giantsbane', icon: 'gear_spear.webp', max: 4, mods: { bossDmg: 0.05 }, desc: (r) => `Damage to elites and bosses <b>+${pct(0.05 * r)}</b>.` },
      { id: 'wk_unbreak', name: 'Unbreakable', icon: 'crest_vanguard.webp', desc: () => `A killing blow leaves you at <b>1 HP</b> and <b>invulnerable for 2 s</b> instead. Once every 60 s.` },
      { id: 'wk_slam', name: 'Iron Resolve', icon: 'gear_shield.webp', desc: () => `Seismic Slam <b>heals you 6% max HP</b> for each enemy it hits (up to 5).` }
    ]),
    // ---- Arcanist ---------------------------------------------------------------------------
    branch('arts', 'Elemental Arts', 'Bend the elements. Every skill a storm.', '#7fe3ff', 'rgba(127,227,255,0.55)', 'crest_arcanist.webp?v=2', [
      { id: 'e_focus', name: 'Sharpened Focus', icon: 'gear_tome.webp', max: 5, mods: { critRate: 0.02 }, desc: (r) => `Crit rate <b>+${pct(0.02 * r)}</b>.` },
      { id: 'e_edge', name: 'Ruinous Edge', icon: 'skill_berserker_1.webp', max: 4, mods: { critDmg: 0.1 }, desc: (r) => `Crit damage <b>+${pct(0.1 * r)}</b> (base 165%).` },
      { id: 'e_attune', name: 'Attunement', icon: 'ui_sigil.webp', max: 4, mods: { skillDmg: 0.06 }, desc: (r) => `Skill damage <b>+${pct(0.06 * r)}</b>.` },
      { id: 'e_mastery', name: 'Weapon Mastery', icon: 'skill_arcanist_1.webp?v=2', max: 4, mods: { basicDmg: 0.04 }, desc: (r) => `Basic attack damage <b>+${pct(0.04 * r)}</b>.` },
      { id: 'e_swift', name: 'Swift Incantation', icon: 'skill_arcanist_2.webp', max: 4, mods: { cdr: 0.04 }, desc: (r) => `Skill cooldowns <b>−${pct(0.04 * r)}</b>.` },
      { id: 'ek_chain', name: 'Chain Arcana', icon: 'skill_arcanist_3.webp', desc: () => `Critical skill hits <b>arc lightning</b> to 2 nearby enemies for 35% of the damage.` },
      { id: 'ek_reso', name: 'Elemental Resonance', icon: 'skill_ult.webp', desc: () => `Every <b>3rd skill</b> cast releases an elemental nova (6 m, 120% weapon damage).` }
    ]),
    branch('chrono', 'Chronomancy', 'Mend the hours. Stop the clock.', '#b8a4ff', 'rgba(184,164,255,0.5)', 'skill_arcanist_4.webp', [
      { id: 'c_vortex', name: 'Event Horizon', icon: 'skill_arcanist_2.webp', max: 5, mods: { slot2Dmg: 0.08 }, desc: (r) => `Anima Vortex damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 'c_mend', name: 'Mending Hours', icon: 'ui_shard.webp', max: 4, mods: { healPower: 0.1 }, desc: (r) => `Your Time Sanctuary and Lifebloom heal <b>${pct(0.1 * r)}</b> more.` },
      { id: 'c_blink', name: 'Riftstep', icon: 'skill_arcanist_3.webp', max: 4, mods: { slot3Dmg: 0.08 }, desc: (r) => `Chrono Blink damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 'c_freeze', name: 'Stopped Clock', icon: 'skill_arcanist_4.webp', max: 4, mods: { ultCdr: 0.06 }, desc: (r) => `Time Freeze cooldown <b>−${pct(0.06 * r)}</b>.` },
      { id: 'c_shatter', name: 'Shatterpoint', icon: 'gear_staff.webp', max: 4, mods: { vsCC: 0.06 }, desc: (r) => `Damage to stunned, slowed or frozen enemies <b>+${pct(0.06 * r)}</b>.` },
      { id: 'ck_rewind', name: 'Rewind', icon: 'ui_portal.webp', desc: () => `When a hit drops you below 25% HP, time rewinds: <b>heal 35% max HP</b>. Once every 60 s.` },
      { id: 'ck_haste', name: 'Haste Field', icon: 'skill_ult.webp', desc: () => `Casting Time Freeze <b>resets Anima Vortex and Chrono Blink</b>.` }
    ]),
    // ---- Berserker --------------------------------------------------------------------------
    branch('blood', 'Bloodlust', 'Bleed them dry. Fight harder the closer you are to death.', '#ff5a5a', 'rgba(255,90,90,0.5)', 'crest_berserker.webp', [
      { id: 'b_thirst', name: 'Bloodthirst', icon: 'skill_berserker_4.webp', max: 5, mods: { lifesteal: 0.006 }, desc: (r) => `Heal for <b>${(0.6 * r).toFixed(1)}%</b> of the damage you deal.` },
      { id: 'b_rage', name: 'Berserk', icon: 'skill_berserker_1.webp', max: 4, mods: { lowHpDmg: 0.05 }, desc: (r) => `Below 50% HP, you deal <b>+${pct(0.05 * r)}</b> damage.` },
      { id: 'b_cleave', name: 'Cleaver', icon: 'gear_axe.webp', max: 4, mods: { basicDmg: 0.05 }, desc: (r) => `Basic attack damage <b>+${pct(0.05 * r)}</b>.` },
      { id: 'b_edge', name: 'Savage Edge', icon: 'gear_sword.webp', max: 4, mods: { critDmg: 0.1 }, desc: (r) => `Crit damage <b>+${pct(0.1 * r)}</b> (base 165%).` },
      { id: 'b_frenzy', name: 'Endless Frenzy', icon: 'skill_berserker_4.webp', max: 4, mods: { ultCdr: 0.06 }, desc: (r) => `Warlord Frenzy cooldown <b>−${pct(0.06 * r)}</b>.` },
      { id: 'bk_undying', name: 'Undying Rage', icon: 'ui_skull.webp', desc: () => `A killing blow instead <b>heals you to 30% HP</b> and you deal +30% damage for 3 s. Once every 60 s.` },
      { id: 'bk_bath', name: 'Bloodbath', icon: 'skill_berserker_2.webp', desc: () => `Killing an enemy <b>heals 4% max HP</b> and <b>resets Blood Whirlwind</b> (at most every 3 s).` }
    ]),
    branch('quake', 'Earthshaker', 'Every landing a crater. Every swing an earthquake.', '#ffa04a', 'rgba(255,160,74,0.5)', 'skill_berserker_3.webp', [
      { id: 'q_whirl', name: 'Firestorm', icon: 'skill_berserker_2.webp', max: 5, mods: { slot2Dmg: 0.08 }, desc: (r) => `Blood Whirlwind damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 'q_leap', name: 'Meteor Fist', icon: 'skill_berserker_3.webp', max: 4, mods: { slot3Dmg: 0.08 }, desc: (r) => `Crusher Leap damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 'q_break', name: 'Bonebreaker', icon: 'gear_hammer.webp', max: 4, mods: { postureDmg: 0.1 }, desc: (r) => `Hits deal <b>${pct(0.1 * r)}</b> more posture damage.` },
      { id: 'q_pound', name: 'Ground and Pound', icon: 'gear_axe.webp', max: 4, mods: { vsCC: 0.06 }, desc: (r) => `Damage to stunned, slowed or frozen enemies <b>+${pct(0.06 * r)}</b>.` },
      { id: 'q_titan', name: 'Titan Slayer', icon: 'ui_skull.webp', max: 4, mods: { bossDmg: 0.05 }, desc: (r) => `Damage to elites and bosses <b>+${pct(0.05 * r)}</b>.` },
      { id: 'qk_after', name: 'Aftershock', icon: 'skill_berserker_3.webp', desc: () => `Crusher Leap's landing <b>erupts again</b> a moment later (6 m, 100% weapon damage).` },
      { id: 'qk_tremor', name: 'Tremor', icon: 'gear_hammer.webp', desc: () => `Every <b>5th basic swing</b> quakes the ground around you (4.5 m, 90% weapon damage).` }
    ]),
    // ---- Ranger -----------------------------------------------------------------------------
    branch('marks', 'Marksman', 'One arrow, one ending. From as far as you can see.', '#8dff7a', 'rgba(141,255,122,0.5)', 'crest_ranger.webp', [
      { id: 'm_eye', name: 'Hawk Eye', icon: 'gear_bow.webp', max: 5, mods: { critRate: 0.02 }, desc: (r) => `Crit rate <b>+${pct(0.02 * r)}</b>.` },
      { id: 'm_aim', name: 'Lethal Aim', icon: 'skill_ranger_1.webp', max: 4, mods: { critDmg: 0.1 }, desc: (r) => `Crit damage <b>+${pct(0.1 * r)}</b> (base 165%).` },
      { id: 'm_long', name: 'Long Shot', icon: 'gear_bow.webp', max: 4, mods: { longShot: 0.05 }, desc: (r) => `Damage to enemies 9 m or more away <b>+${pct(0.05 * r)}</b>.` },
      { id: 'm_quarry', name: "Hunter's Quarry", icon: 'skill_ranger_2.webp', max: 4, mods: { markDmg: 0.07 }, desc: (r) => `Damage to enemies under Hunter's Mark <b>+${pct(0.07 * r)}</b>.` },
      { id: 'm_star', name: 'Falling Stars', icon: 'skill_ranger_4.webp', max: 4, mods: { ultCdr: 0.06 }, desc: (r) => `Starfall Rain cooldown <b>−${pct(0.06 * r)}</b>.` },
      { id: 'mk_dead', name: 'Deadeye', icon: 'ui_crown.webp', desc: () => `Hits on enemies above 90% HP are <b>always critical</b> and deal +30% damage.` },
      { id: 'mk_focus', name: "Hunter's Focus", icon: 'skill_ranger_2.webp', desc: () => `Every hit on a marked enemy cuts <b>Fan of Blades' cooldown by 0.5 s</b>.` }
    ]),
    branch('shadow', 'Shadowcraft', 'Strike from the dark. Gone before they turn.', '#5fe0d0', 'rgba(95,224,208,0.5)', 'skill_ranger_3.webp', [
      { id: 's_fan', name: 'Whirling Steel', icon: 'skill_ranger_2.webp', max: 5, mods: { slot2Dmg: 0.08 }, desc: (r) => `Fan of Blades damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 's_vault', name: 'Shadow Bloom', icon: 'skill_ranger_3.webp', max: 4, mods: { slot3Dmg: 0.08 }, desc: (r) => `Shadow Vault damage <b>+${pct(0.08 * r)}</b>.` },
      { id: 's_veil', name: 'Veil', icon: 'gear_head.webp', max: 4, mods: { dmgTaken: 0.02 }, desc: (r) => `All damage taken <b>−${pct(0.02 * r)}</b>.` },
      { id: 's_cripple', name: 'Cripple', icon: 'gear_dagger.webp', max: 4, mods: { vsCC: 0.06 }, desc: (r) => `Damage to stunned, slowed or frozen enemies <b>+${pct(0.06 * r)}</b>.` },
      { id: 's_quick', name: 'Quickdraw', icon: 'skill_ranger_1.webp', max: 4, mods: { cdr: 0.04 }, desc: (r) => `Skill cooldowns <b>−${pct(0.04 * r)}</b>.` },
      { id: 'sk_vanish', name: 'Vanishing Act', icon: 'skill_dodge.webp', desc: () => `After Shadow Vault, your next hit within 3 s is a <b>guaranteed crit</b> with +30% damage.` },
      { id: 'sk_trick', name: 'Smoke and Mirrors', icon: 'ui_portal.webp', desc: () => `A kill within 3 s of Shadow Vault <b>resets its cooldown</b>.` }
    ])
  ];
  // which constellations each class sees, left to right
  const TREES = { vanguard: ['guard', 'warden', 'agile'], arcanist: ['arts', 'chrono', 'agile'], berserker: ['blood', 'quake', 'agile'], ranger: ['marks', 'shadow', 'agile'] };
  const BRANCH = {};
  BRANCHES.forEach(b => { BRANCH[b.id] = b; });
  const treeOf = (cls) => (TREES[cls] || TREES.vanguard).map(id => BRANCH[id]);
  const NODE = {};
  BRANCHES.forEach(b => b.nodes.forEach(n => { n.branch = b.id; NODE[n.id] = n; }));
  const ksPartner = (n) => n.ks ? BRANCH[n.branch].nodes.find(x => x.ks && x.id !== n.id) : null;
  function pct(v) { return Math.round(v * 100) + '%'; }

  // ---------------------------------------------------------------------------
  const CSS = `
  #talent-modal.modal-backdrop { background: rgba(5, 7, 13, 0.72); backdrop-filter: blur(5px); padding: 0; }
  #talent-modal .tal-wrap { position: relative; width: 100vw; height: 100vh; overflow: hidden; display: flex; flex-direction: column;
    background: radial-gradient(ellipse at 50% 24%, rgba(28, 33, 52, 0.78), rgba(7, 9, 16, 0.96) 72%);
    color: #F5F2EB; font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif; animation: talIn .28s ease-out; }
  @keyframes talIn { from { opacity: 0; transform: scale(1.015); } to { opacity: 1; transform: none; } }
  #talent-modal .tal-stars { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: .9; }
  #talent-modal .tal-head { position: relative; z-index: 2; display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
    padding: 14px 26px; border-bottom: 1px solid rgba(212, 175, 55, 0.34);
    background: linear-gradient(180deg, rgba(16, 20, 31, 0.94), rgba(11, 14, 23, 0.78)); backdrop-filter: blur(10px);
    box-shadow: 0 6px 24px rgba(0,0,0,0.45); }
  #talent-modal .tal-title { display: flex; align-items: center; gap: 11px; font-family: 'Cinzel', Georgia, serif; font-size: 23px; font-weight: 800; letter-spacing: 3px; color: #f7e4a8; text-shadow: 0 2px 14px rgba(212, 175, 55, .35); }
  #talent-modal .tal-title img { width: 32px; height: 32px; border-radius: 7px; border: 1px solid rgba(212,175,55,.6); box-shadow: 0 0 12px rgba(212,175,55,.25); }
  #talent-modal .tal-title small { font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-size: 11.5px; letter-spacing: 2px; color: #b5bfd4; margin-left: 8px; text-transform: uppercase; }
  #talent-modal .tal-points { margin-left: auto; display: flex; align-items: baseline; gap: 8px; padding: 7px 16px; border-radius: 3px;
    background: rgba(8, 11, 18, 0.8); border: 1px solid rgba(255, 255, 255, 0.12); border-left: 2px solid #c9a452; box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 14px rgba(0,0,0,0.4); }
  #talent-modal .tal-points b { font-family: 'Cinzel', Georgia, serif; font-size: 21px; color: #f8df90; text-shadow: 0 0 10px rgba(212, 175, 55, .55); }
  #talent-modal .tal-points span { font-size: 12px; color: #c4ccdc; }
  #talent-modal .tal-points.pulse b { animation: talPulse .6s ease-out; }
  @keyframes talPulse { 0% { transform: scale(1.55); } 100% { transform: scale(1); } }
  #talent-modal .tal-actions { display: flex; gap: 8px; }
  #talent-modal .tal-actions .mini-btn { white-space: nowrap; }
  #talent-modal .tal-branches { position: relative; z-index: 1; flex: 1; display: flex; gap: 18px; padding: 18px 22px 22px; min-height: 0; }
  #talent-modal .tal-branch { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; border-radius: 3px;
    background: radial-gradient(circle at 50% 18%, color-mix(in srgb, var(--bc) 7%, rgba(19, 23, 34, 0.9)), rgba(9, 12, 20, 0.94) 78%);
    border: 1px solid rgba(154, 164, 184, 0.22);
    box-shadow: 0 0 0 1px rgba(4,5,9,.9), inset 0 1px 0 rgba(255,255,255,.06), inset 0 0 40px rgba(0,0,0,.48), 0 18px 40px rgba(0,0,0,.45); }
  #talent-modal .tal-branch::before, #talent-modal .tal-branch::after { content: ''; position: absolute; width: 16px; height: 16px; pointer-events: none; z-index: 2; border: 1.5px solid rgba(212,175,55,0.52); }
  #talent-modal .tal-branch::before { top: 6px; left: 6px; border-right: 0; border-bottom: 0; }
  #talent-modal .tal-branch::after { bottom: 6px; right: 6px; border-left: 0; border-top: 0; }
  #talent-modal .tal-bhead { display: flex; align-items: center; gap: 12px; padding: 14px 18px 10px; border-bottom: 1px solid rgba(212, 175, 55, 0.16); background: linear-gradient(180deg, rgba(255,255,255,.025), transparent); }
  #talent-modal .tal-bicon { position: relative; width: 48px; height: 48px; border-radius: 50%; overflow: hidden; flex: none; padding: 2px;
    background: radial-gradient(circle at 38% 30%, color-mix(in srgb, var(--bc) 30%, #1a2138), #090c14 78%);
    border: 1.5px solid color-mix(in srgb, var(--bc) 80%, #fff); box-shadow: 0 0 18px var(--bg), inset 0 0 10px rgba(0,0,0,.7); }
  #talent-modal .tal-bicon .tal-img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
  #talent-modal .tal-bhead h3 { margin: 0; font-family: 'Cinzel', Georgia, serif; font-size: 16px; letter-spacing: 1.5px; color: var(--bc); }
  #talent-modal .tal-bhead p { margin: 2px 0 0; font-size: 11.5px; color: #9ea9be; }
  #talent-modal .tal-bspent { margin-left: auto; font-family: 'Cinzel', Georgia, serif; font-size: 13px; color: var(--bc);
    background: linear-gradient(180deg, rgba(24,29,42,.95), rgba(10,13,22,.98)); border-radius: 5px; padding: 3px 10px; border: 1px solid rgba(212,175,55,.32); }
  #talent-modal .tal-field { position: relative; flex: 1; margin: 8px 14px 14px; min-height: 280px; }
  #talent-modal .tal-lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  #talent-modal .tal-edge { stroke: rgba(155, 170, 200, 0.16); stroke-width: 2; vector-effect: non-scaling-stroke; fill: none; transition: stroke .3s; }
  #talent-modal .tal-edge.avail { stroke: rgba(120, 230, 255, 0.58); stroke-dasharray: 5 6; animation: talDash 1.2s linear infinite; }
  #talent-modal .tal-edge.lit { stroke: var(--bc); stroke-width: 2.6; filter: drop-shadow(0 0 4px var(--bc)) drop-shadow(0 0 10px var(--bc)); }
  #talent-modal .tal-edge.draw { stroke-dasharray: 400; stroke-dashoffset: 400; animation: talDraw .7s ease-out forwards; }
  @keyframes talDash { to { stroke-dashoffset: -22; } }
  @keyframes talDraw { to { stroke-dashoffset: 0; } }
  /* Painted brass & obsidian medallion sockets */
  #talent-modal .tal-node { position: absolute; transform: translate(-50%, -50%); width: 62px; height: 62px; border-radius: 50%; padding: 0; cursor: pointer;
    display: grid; place-items: center; opacity: 0.88;
    border: 2px solid rgba(212, 175, 55, 0.36);
    background: radial-gradient(circle at 38% 28%, rgba(44, 52, 74, 0.98), rgba(11, 14, 24, 0.98) 74%);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.16), inset 0 -3px 8px rgba(0, 0, 0, 0.82);
    transition: transform .15s, box-shadow .3s, border-color .3s, opacity .25s, background .3s; outline: none; }
  #talent-modal .tal-node:not(.ks)::after { content: ''; position: absolute; inset: 3px; border-radius: 50%; border: 1px solid rgba(245, 242, 235, 0.22); pointer-events: none; transition: border-color .3s; }
  #talent-modal .tal-node .tal-ico { position: relative; z-index: 2; width: 52px; height: 52px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; pointer-events: none; background: #090c14; }
  #talent-modal .tal-node .tal-img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%; filter: grayscale(0.68) brightness(0.62); transition: filter .25s, transform .25s; }
  #talent-modal .tal-node .tal-rank { position: absolute; bottom: -10px; left: 50%; transform: translateX(-50%); z-index: 4; font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-size: 10px; font-weight: 800; letter-spacing: .4px;
    padding: 1px 7px; border-radius: 4px; background: linear-gradient(180deg, #161b2a, #080b13); border: 1px solid rgba(212, 175, 55, 0.38); color: #b8c4dc; white-space: nowrap; pointer-events: none; box-shadow: 0 3px 8px rgba(0,0,0,0.65); }
  #talent-modal .tal-node.avail { opacity: 1; border-color: rgba(245, 230, 184, 0.9);
    box-shadow: 0 0 0 4px rgba(120, 230, 255, 0.1), 0 0 20px rgba(120, 230, 255, 0.45), inset 0 1px 2px rgba(255, 255, 255, 0.22);
    animation: talBreath 1.8s ease-in-out infinite; }
  #talent-modal .tal-node.avail .tal-img { filter: grayscale(0.12) brightness(0.96); }
  #talent-modal .tal-node.avail:not(.ks)::after { border-color: rgba(160, 238, 255, 0.48); }
  @keyframes talBreath { 50% { box-shadow: 0 0 0 7px rgba(120, 230, 255, 0.05), 0 0 26px rgba(120, 230, 255, 0.72), inset 0 1px 2px rgba(255, 255, 255, 0.25); } }
  #talent-modal .tal-node.owned { opacity: 1; border-color: var(--bc);
    background: radial-gradient(circle at 40% 30%, color-mix(in srgb, var(--bc) 38%, #1a1e2e), rgba(11, 14, 24, 0.97) 78%);
    box-shadow: 0 0 16px var(--bg), 0 0 30px var(--bg), inset 0 1px 2px rgba(255, 240, 195, 0.35); }
  #talent-modal .tal-node.owned .tal-img { filter: saturate(1.12) brightness(1.06); }
  #talent-modal .tal-node.owned:not(.ks)::after { border-color: color-mix(in srgb, var(--bc) 65%, transparent); }
  #talent-modal .tal-node.owned .tal-rank { color: #f8e6a0; border-color: var(--bc); }
  #talent-modal .tal-node.owned.avail { animation: none; }
  #talent-modal .tal-node.maxed:not(.ks) { box-shadow: 0 0 18px var(--bg), 0 0 38px var(--bg), inset 0 0 16px color-mix(in srgb, var(--bc) 42%, transparent); }
  #talent-modal .tal-node.maxed .tal-rank { background: linear-gradient(180deg, #f3d98a, var(--bc)); color: #161107; border-color: #fff2c4; }
  /* Keystones: octagonal relic medallions with rotating astrolabe halo */
  #talent-modal .tal-node.ks { width: 84px; height: 84px; border-radius: 0; border: 0; background: none; box-shadow: none; animation: none; }
  #talent-modal .tal-node.ks .tal-ico { width: 54px; height: 54px; border-radius: 50%; border: 1.5px solid rgba(212,175,55,0.45); box-shadow: 0 4px 12px rgba(0,0,0,.75); }
  #talent-modal .tal-node.ks.owned .tal-ico { border-color: var(--bc); box-shadow: 0 0 14px var(--bg); }
  #talent-modal .tal-ks-halo { position: absolute; inset: -6px; border-radius: 50%; pointer-events: none; z-index: 0; opacity: .22;
    border: 1px dashed rgba(212, 175, 55, 0.65); animation: talSpin 22s linear infinite; }
  #talent-modal .tal-node.ks.avail .tal-ks-halo { opacity: .65; border-color: rgba(120, 230, 255, 0.85); }
  #talent-modal .tal-node.ks.owned .tal-ks-halo { opacity: .9; border-color: var(--bc); filter: drop-shadow(0 0 8px var(--bc)); }
  @keyframes talSpin { to { transform: rotate(360deg); } }
  #talent-modal .tal-ks-plate { position: absolute; inset: 8px; z-index: 0; pointer-events: none; overflow: hidden;
    clip-path: polygon(29% 0%, 71% 0%, 100% 29%, 100% 71%, 71% 100%, 29% 100%, 0% 71%, 0% 29%);
    background: linear-gradient(155deg, rgba(46, 54, 80, 0.96), rgba(10, 13, 24, 0.98) 72%);
    box-shadow: inset 0 0 14px rgba(0, 0, 0, 0.85); transition: background .3s; }
  #talent-modal .tal-ks-plate::after { content: ''; position: absolute; inset: -30% -60%; opacity: 0; pointer-events: none;
    background: linear-gradient(115deg, transparent 42%, rgba(255, 250, 232, 0.28) 50%, transparent 58%);
    transform: translateX(-80%); }
  #talent-modal .tal-node.ks.avail .tal-ks-plate {
    background: linear-gradient(155deg, color-mix(in srgb, var(--bc) 24%, #242b44), rgba(10, 13, 24, 0.97) 75%); }
  #talent-modal .tal-node.ks.avail .tal-ks-plate::after,
  #talent-modal .tal-node.ks.owned .tal-ks-plate::after { opacity: 1; animation: talShimmer 4.2s ease-in-out infinite; }
  @keyframes talShimmer { 0%, 55% { transform: translateX(-85%); } 100% { transform: translateX(85%); } }
  #talent-modal .tal-node.ks.owned .tal-ks-plate {
    background: radial-gradient(circle at 38% 30%, color-mix(in srgb, var(--bc) 45%, #23273b), rgba(14, 12, 22, 0.98) 78%); }
  #talent-modal .tal-ks-rim { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; overflow: visible; transition: filter .3s; }
  #talent-modal .tal-ks-rim .ks-star { fill: none; stroke: rgba(212, 175, 55, 0.28); stroke-width: 1; }
  #talent-modal .tal-ks-rim .ks-oct { fill: none; stroke: rgba(212, 175, 55, 0.48); stroke-width: 1.6; stroke-linejoin: round; }
  #talent-modal .tal-ks-rim .ks-in { fill: none; stroke: rgba(245, 242, 235, 0.16); stroke-width: 0.9; }
  #talent-modal .tal-ks-rim .ks-stud { fill: rgba(212, 175, 55, 0.52); }
  #talent-modal .tal-node.ks.avail .tal-ks-rim { filter: drop-shadow(0 0 8px rgba(120, 230, 255, 0.55)); }
  #talent-modal .tal-node.ks.avail .tal-ks-rim .ks-oct { stroke: rgba(170, 242, 255, 0.9); }
  #talent-modal .tal-node.ks.avail .tal-ks-rim .ks-star { stroke: rgba(170, 242, 255, 0.45); }
  #talent-modal .tal-node.ks.avail .tal-ks-rim .ks-stud { fill: #bdf3ff; }
  #talent-modal .tal-node.ks.owned .tal-ks-rim { filter: drop-shadow(0 0 8px var(--bc)) drop-shadow(0 0 18px var(--bg)); }
  #talent-modal .tal-node.ks.owned .tal-ks-rim .ks-oct { stroke: var(--bc); stroke-width: 1.9; }
  #talent-modal .tal-node.ks.owned .tal-ks-rim .ks-star { stroke: color-mix(in srgb, var(--bc) 72%, #fff); }
  #talent-modal .tal-node.ks.owned .tal-ks-rim .ks-in { stroke: color-mix(in srgb, var(--bc) 60%, transparent); }
  #talent-modal .tal-node.ks.owned .tal-ks-rim .ks-stud { fill: #fff6d6; }
  #talent-modal .tal-node:hover, #talent-modal .tal-node.sel { transform: translate(-50%, -50%) scale(1.1); }
  #talent-modal .tal-node.deny { animation: talShake .3s; }
  @keyframes talShake { 25% { margin-left: -4px; } 75% { margin-left: 4px; } }
  #talent-modal .tal-burst { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; z-index: 4; }
  #talent-modal .tal-burst i { position: absolute; left: 0; top: 0; border-radius: 50%; transform: translate(-50%, -50%); }
  #talent-modal .tal-burst .ring { width: 54px; height: 54px; border: 3px solid var(--bc); box-shadow: 0 0 22px var(--bc); animation: talRing .8s ease-out forwards; }
  #talent-modal .tal-burst .ring.r2 { animation-delay: .1s; border-width: 2px; opacity: 0; }
  #talent-modal .tal-burst .flash { width: 90px; height: 90px; background: radial-gradient(circle, #fff 0%, var(--bc) 30%, transparent 70%); animation: talFlash .55s ease-out forwards; }
  #talent-modal .tal-burst .ray { width: 4px; height: 4px; background: #fff; box-shadow: 0 0 8px var(--bc), 0 0 14px var(--bc); animation: talRay .75s cubic-bezier(.15,.7,.3,1) forwards; }
  @keyframes talRing { 0% { width: 40px; height: 40px; opacity: 1; } 100% { width: 190px; height: 190px; opacity: 0; } }
  @keyframes talFlash { 0% { opacity: 1; transform: translate(-50%,-50%) scale(.4); } 100% { opacity: 0; transform: translate(-50%,-50%) scale(1.6); } }
  @keyframes talRay { 0% { opacity: 1; transform: translate(-50%,-50%) rotate(var(--a)) translateY(0); } 100% { opacity: 0; transform: translate(-50%,-50%) rotate(var(--a)) translateY(-86px) scale(.4); } }
  #talent-modal .tal-tip { position: absolute; z-index: 5; width: 286px; padding: 14px 15px; border-radius: 3px; pointer-events: none; opacity: 0; transition: opacity .12s;
    background: linear-gradient(165deg, rgba(16, 20, 30, 0.98), rgba(9, 12, 20, 0.99)); border: 1px solid rgba(154, 164, 184, 0.24); border-top: 2px solid #c9a452; box-shadow: 0 0 0 1px rgba(4,5,9,.92), 0 14px 34px rgba(0,0,0,.72); font-size: 12.5px; line-height: 1.45; }
  #talent-modal .tal-tip.show { opacity: 1; }
  #talent-modal .tal-tip h4 { display: flex; align-items: center; gap: 10px; margin: 0 0 5px; font-family: 'Cinzel', Georgia, serif; font-size: 15px; color: #f8df90; }
  #talent-modal .tal-tip h4 .tal-img { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; flex: none; border: 1.5px solid var(--tip-bc, #D4AF37); box-shadow: 0 0 12px rgba(0,0,0,0.6); }
  #talent-modal .tal-tip .tt-sub { font-size: 10.5px; color: #96a4be; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 1px; }
  #talent-modal .tal-tip .tt-next { margin-top: 6px; color: #9ff0ff; }
  #talent-modal .tal-tip .tt-req { margin-top: 6px; color: #ff9a8a; font-size: 11.5px; }
  #talent-modal .tal-tip .tt-cta { margin-top: 8px; font-size: 11px; color: #ffd56b; letter-spacing: 1px; text-transform: uppercase; }
  #talent-modal .tal-tip b { color: #fff; }
  #btn-talents .tal-badge { display: inline-block; min-width: 16px; padding: 0 5px; margin-left: 4px; border-radius: 4px; background: #ffd56b; color: #1a1406; font-weight: 800; font-size: 11px; line-height: 16px; }
  #btn-talents.has-pts { box-shadow: 0 0 12px rgba(255, 213, 107, 0.55); border-color: #ffd56b; }
  @media (max-width: 900px) {
    #talent-modal .tal-head { padding: 10px 12px; gap: 8px; }
    #talent-modal .tal-title { font-size: 18px; }
    #talent-modal .tal-points { margin-left: 0; }
    #talent-modal .tal-branches { overflow-x: auto; scroll-snap-type: x mandatory; padding: 10px; gap: 10px; }
    #talent-modal .tal-branch { flex: 0 0 86vw; scroll-snap-align: center; }
    #talent-modal .tal-node { width: 50px; height: 50px; }
    #talent-modal .tal-node .tal-ico { width: 42px; height: 42px; }
    #talent-modal .tal-node.ks { width: 68px; height: 68px; }
    #talent-modal .tal-node.ks .tal-ico { width: 44px; height: 44px; }
    #talent-modal .tal-tip { width: 240px; }
  }`;

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, loadMMOState: GP.loadMMOState,
    applyDamageToMonster: GP.applyDamageToMonster, getWeaponStats: GP.getWeaponStats, useSkill: GP.useSkill,
    getMoveSpeedMult: GP.getMoveSpeedMult, perfectParry: GP.perfectParry, bossHit: GP.bossHit,
    buildPlayerStatePayload: GP.buildPlayerStatePayload, saveHeroToSupabase: GP.saveHeroToSupabase,
    loadOrInitHeroFromSupabase: GP.loadOrInitHeroFromSupabase, damagePlayer: GP.damagePlayer
  };

  Object.assign(GP, {
    // =========================================================================
    // State
    // =========================================================================
    talentKey() { return `arpg_talents_v1_${this.heroSaveToken}`; },

    loadTalentStore() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(this.talentKey()) || 'null'); } catch (e) { s = null; }
      this._talentStore = (s && typeof s === 'object') ? s : {};
    },

    saveTalentStore(remote) {
      try { localStorage.setItem(this.talentKey(), JSON.stringify(this._talentStore)); } catch (e) { /* storage blocked */ }
      if (this.mmoState) this.mmoState.talents = Object.assign({}, this.player.talents);
      if (remote) {
        clearTimeout(this._talentSyncT);
        this._talentSyncT = setTimeout(() => this.syncTalentsRemote(), 1500);
      }
    },

    bindClassTalents() {
      if (!this._talentStore) this.loadTalentStore();
      const cls = this.player.classId || 'vanguard';
      if (!this._talentStore[cls] || typeof this._talentStore[cls] !== 'object') this._talentStore[cls] = {};
      // keep only this class's constellations (saves from the old shared tree, renamed nodes), clamp ranks
      // to the node's max and keep one keystone per constellation; the points come back to spend
      const T = this._talentStore[cls], own = {};
      treeOf(cls).forEach(b => b.nodes.forEach(n => { own[n.id] = n; }));
      let refunded = 0;
      Object.keys(T).forEach((k) => {
        const n = own[k], r = +T[k] || 0;
        if (!n || r <= 0) { refunded += Math.max(0, r); delete T[k]; return; }
        if (r > n.max) { refunded += r - n.max; T[k] = n.max; }
        const mate = ksPartner(n);
        if (mate && T[mate.id]) { refunded += r; delete T[k]; }
      });
      this.player.talents = T;
      if (refunded > 0) {
        this.saveTalentStore(false);
        if (this.addChatMessage) this.addChatMessage('System', `✦ Talents are now class constellations: ${refunded} point${refunded === 1 ? '' : 's'} refunded. Press K to spend them.`, 'sys-synergy');
      }
      this.recomputeTalents();
    },

    talentRank(id) { return (this.player.talents && this.player.talents[id]) || 0; },
    talentPointsTotal() { return Math.max(1, this.player.level || 1); },
    talentPointsSpent() { return Object.values(this.player.talents || {}).reduce((a, b) => a + b, 0); },
    branchSpent(bid) { return Object.keys(this.player.talents || {}).reduce((a, k) => a + (NODE[k] && NODE[k].branch === bid ? this.player.talents[k] : 0), 0); },

    recomputeTalents() {
      const mods = {}, set = new Set();
      Object.entries(this.player.talents || {}).forEach(([id, r]) => {
        const n = NODE[id];
        if (!n || !r) return;
        if (n.ks) set.add(id);
        Object.entries(n.mods || {}).forEach(([k, v]) => { mods[k] = (mods[k] || 0) + v * r; });
      });
      this._talentMods = mods;
      this._talentSet = set;
    },

    // why a node can't be bought right now (null = it can)
    talentBlocker(n) {
      const r = this.talentRank(n.id);
      if ((TREES[this.player.classId] || TREES.vanguard).indexOf(n.branch) < 0) return 'Another class\'s constellation';
      if (r >= n.max) return 'Fully unlocked';
      if (this.talentPointsSpent() >= this.talentPointsTotal()) return 'No talent points left (earn 1 per level)';
      if (n.req && !n.req.some(id => this.talentRank(id) > 0)) return 'Requires ' + n.req.map(id => NODE[id].name).join(' or ');
      const mate = ksPartner(n);
      if (mate && this.talentRank(mate.id) > 0) return `One keystone per constellation: ${mate.name} is chosen (Reset Tree to swap)`;
      if (n.need && this.branchSpent(n.branch) < n.need) return `Requires ${n.need} points in this constellation (${this.branchSpent(n.branch)}/${n.need})`;
      return null;
    },

    unlockTalent(id) {
      const n = NODE[id];
      if (!n || this.talentBlocker(n)) return false;
      this.player.talents[id] = this.talentRank(id) + 1;
      this.recomputeTalents();
      this.saveTalentStore(true);
      if (this.audio) {
        this.audio.playSample && this.audio.playSample('chime', n.ks ? 0.85 : 1.2, n.ks ? 0.7 : 0.5);
        if (n.ks && this.audio.playLootChime) this.audio.playLootChime();
      }
      return true;
    },

    resetTalents() {
      Object.keys(this.player.talents).forEach(k => delete this.player.talents[k]);
      this.recomputeTalents();
      this.saveTalentStore(true);
    },

    // ---- backend (best effort: needs an `arpg_heroes.talents jsonb` column) ----
    // Characters from the account system already carry their talents in their own
    // cloud save (arpg_characters.save_data), so the legacy column is only used for
    // old saves; once it is known to be missing we stop asking (no 400s every load).
    talentsRemoteOff() {
      if (this._talentsNoColumn) return true;
      try { if (localStorage.getItem('cr_talents_nocol') === '1') { this._talentsNoColumn = true; return true; } } catch (e) { /* storage blocked */ }
      // Before the picker resolves, a fresh guest has only a newly minted
      // placeholder. It cannot have legacy talents. Preserve old device saves.
      return !!(window.CR_ACCOUNT && (window.CR_ACCOUNT.playing || this._newHeroToken ||
        /^(?:g_|char_)/.test(this.heroSaveToken || '')));
    },

    talentsMarkNoColumn() {
      this._talentsNoColumn = true;
      try { localStorage.setItem('cr_talents_nocol', '1'); } catch (e) { /* storage blocked */ }
    },

    async syncTalentsRemote() {
      if (!this.supabase || this.talentsRemoteOff() || !this.heroSaveToken) return;
      try {
        const { error } = await this.supabase.from('arpg_heroes').update({ talents: this._talentStore }).eq('player_token', this.heroSaveToken);
        if (error) {
          if (/column|talents/i.test(error.message || '')) {
            this.talentsMarkNoColumn();
            console.info('[Talents] Supabase column arpg_heroes.talents missing; talents are saved locally. See README for the one-line migration.');
          }
        }
      } catch (e) { /* offline */ }
    },

    async saveHeroToSupabase() {
      const r = await orig.saveHeroToSupabase.apply(this, arguments);
      this.syncTalentsRemote();
      return r;
    },

    async loadOrInitHeroFromSupabase() {
      const r = await orig.loadOrInitHeroFromSupabase.apply(this, arguments);
      if (!this.supabase || this.talentsRemoteOff()) return r;
      try {
        const { data, error } = await this.supabase.from('arpg_heroes').select('talents').eq('player_token', this.heroSaveToken).maybeSingle();
        if (error) { if (/column|talents/i.test(error.message || '') || error.code === '42703' || error.code === 'PGRST204') this.talentsMarkNoColumn(); return r; }
        const remote = data && data.talents;
        if (remote && typeof remote === 'object') {
          if (!this._talentStore) this.loadTalentStore();
          const sum = (o) => Object.values(o || {}).reduce((a, b) => a + (+b || 0), 0);
          Object.keys(remote).forEach((cls) => {           // per class: keep whichever save has more invested
            if (sum(remote[cls]) > sum(this._talentStore[cls])) this._talentStore[cls] = Object.assign({}, remote[cls]);
          });
          this.bindClassTalents();
          this.saveTalentStore(false);
          this.refreshTalentUI();
        }
      } catch (e) { /* offline */ }
      return r;
    },

    loadMMOState(classId) {
      const r = orig.loadMMOState.apply(this, arguments);
      if (this.player) { this.bindClassTalents(); this.refreshTalentUI(); }
      return r;
    },

    buildPlayerStatePayload() {
      const p = orig.buildPlayerStatePayload.apply(this, arguments);
      if (p && this._talentSet) p.talents = Array.from(this._talentSet);     // keystones (peers can show them)
      return p;
    },

    // =========================================================================
    // Combat hooks
    // =========================================================================
    getWeaponStats() {
      const r = orig.getWeaponStats.apply(this, arguments);
      if (r && this._talentMods) {
        r.crit = Math.min(0.9, (r.crit || 0) + (this._talentMods.critRate || 0));
        if (this._forceCrit !== undefined) r.crit = this._forceCrit;
      }
      return r;
    },

    getMoveSpeedMult() {
      const b = orig.getMoveSpeedMult ? orig.getMoveSpeedMult.apply(this, arguments) : 1;
      return b * (1 + this.tv('moveSpeed'));
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork) {
      const local = mob && !mob.dead && !fromNetwork && (!attacker || attacker === this.player) && this._talentMods;
      if (!local) return orig.applyDamageToMonster.apply(this, arguments);
      const now = this.cNow();
      let mult = 1;
      const skill = now < (this._skillWindowUntil || 0);
      mult *= 1 + (skill ? this.tv('skillDmg') : this.tv('basicDmg'));
      if (skill && this._skillSlot) mult *= 1 + this.tv('slot' + this._skillSlot + 'Dmg');
      if (now < (this._momentumUntil || 0)) mult *= 1 + this.tv('momentum');
      // class constellations: who and where the target is, and how hurt you are
      const p = this.player;
      if (mob.isBoss || mob.isElite) mult *= 1 + this.tv('bossDmg');
      if (mob.stunTimer > 0 || mob.slowTimer > 0 || mob.freezeTimer > 0) mult *= 1 + this.tv('vsCC');
      const marked = mob.huntersMarkTimer > 0;
      if (marked) mult *= 1 + this.tv('markDmg');
      if (this.tv('longShot') && mob.pos.distanceToSquared(p.pos) >= 81) mult *= 1 + this.tv('longShot');
      if (p.maxHp && p.hp / p.maxHp < 0.5) mult *= 1 + this.tv('lowHpDmg');
      if (now < (this._rageUntil || 0)) mult *= 1.3;
      if (this.hasTalent('mk_dead') && mob.maxHp && mob.hp / mob.maxHp > 0.9 && !marked) { this._deadeye = true; mult *= 1.3; }
      if (now < (this._counterUntil || 0) && skill) mult *= 1.3;
      let forced = false;
      if (now < (this._evadeCritUntil || 0)) {
        forced = true; mult *= 1.3;
        if (!this._evadeConsumeAt) this._evadeConsumeAt = now + 0.15;   // whole swing / cone benefits
      }
      // pre-roll the crit so bonus crit damage can be applied exactly
      let crit;
      if (mob.huntersMarkTimer > 0) crit = undefined;                    // the mark forces its own crit
      else crit = !!isHeavy || forced || this._deadeye || Math.random() < this.getWeaponStats().crit;
      this._deadeye = false;
      if (crit) mult *= (1.65 + this.tv('critDmg')) / 1.65;
      const args = Array.prototype.slice.call(arguments);
      args[1] = baseDmg * mult;
      const hp0 = mob.hp;
      if (crit !== undefined) this._forceCrit = crit ? 1 : 0;
      try { orig.applyDamageToMonster.apply(this, args); } finally { this._forceCrit = undefined; }
      this.talentAfterHit(mob, Math.max(0, hp0 - Math.max(0, mob.hp)), skill, marked);
      // Chain Arcana: critical skill hits arc to 2 more foes
      if (crit && skill && this.hasTalent('ek_chain') && !this._chainGuard) {
        const dealt = Math.max(1, hp0 - mob.hp);
        const near = this.monsters.filter(m => m !== mob && !m.dead && m.pos.distanceToSquared(mob.pos) < 49)
          .sort((a, b) => a.pos.distanceToSquared(mob.pos) - b.pos.distanceToSquared(mob.pos)).slice(0, 2);
        if (near.length) {
          this._chainGuard = true;
          try {
            let from = mob.pos;
            near.forEach((m) => {
              if (this.spawnLightningArc) this.spawnLightningArc(from, m.pos, 0x9ff0ff);
              orig.applyDamageToMonster.call(this, m, Math.round(dealt * 0.35), false, this.player);
              from = m.pos;
            });
          } finally { this._chainGuard = false; }
        }
      }
      return undefined;
    },

    // what the class keystones and lifesteal do once a hit of yours has landed
    talentAfterHit(mob, dealt, skill, marked) {
      const p = this.player, now = this.cNow();
      if (dealt > 0 && this.tv('lifesteal') && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + dealt * this.tv('lifesteal'));
      // Iron Resolve: Seismic Slam heals per enemy hit
      if (skill && this._skillSlot === 2 && this._slamHits && this.hasTalent('wk_slam') && !this._slamHits.has(mob) && this._slamHits.size < 5) {
        this._slamHits.add(mob);
        this.talentHeal(p.maxHp * 0.06, this._slamHits.size === 1 ? 'IRON RESOLVE' : null);
      }
      // Hunter's Focus: hits on marked prey shorten Fan of Blades
      if (marked && this.hasTalent('mk_focus') && p.cooldowns && now >= (this._focusCd || 0)) {
        this._focusCd = now + 0.2;
        p.cooldowns[2] = Math.max(0, (p.cooldowns[2] || 0) - 0.5);
      }
      // Tremor: every 5th basic swing (hits of one swing count once)
      if (!skill && this.hasTalent('qk_tremor') && !this._talAoe && now - (this._swingAt || -9) > 0.22) {
        this._swingAt = now;
        this._swings = (this._swings || 0) + 1;
        if (this._swings % 5 === 0) this.talentQuake(p.pos.clone(), 4.5, 0.9, 'TREMOR!');
      }
      if (mob.dead) this.onTalentKill(mob);
    },

    onTalentKill(mob) {
      const p = this.player, now = this.cNow();
      if (this.hasTalent('bk_bath') && now >= (this._bathCd || 0)) {
        this._bathCd = now + 3;
        this.talentHeal(p.maxHp * 0.04, 'BLOODBATH!');
        if (p.cooldowns) p.cooldowns[2] = 0;
      }
      if (this.hasTalent('sk_trick') && now < (this._vaultUntil || 0) && p.cooldowns) {
        this._vaultUntil = 0;
        p.cooldowns[3] = 0;
        this.spawnFloatingText(p.pos, 'VAULT READY!', '#5fe0d0', 16);
      }
    },

    talentHeal(amount, label) {
      const p = this.player;
      if (!p || p.hp <= 0) return;
      const add = Math.min(p.maxHp - p.hp, Math.round(amount));
      p.hp += Math.max(0, add);
      if (label) this.spawnFloatingText(p.pos, label, '#7dffb0', 17);
      else if (add > 0) this.spawnFloatingText(p.pos, `+${add}`, '#7dffb0', 14);
    },

    // a ground slam around a point, from a keystone (Aftershock, Tremor)
    talentQuake(at, radius, weaponMult, label) {
      const p = this.player;
      if (!p || p.dead) return;
      const C = this.skillColors ? this.skillColors(p, 3) : null;
      if (C && this.fxGroundSlam) this.fxGroundSlam(at, C, radius / 4.5, true, { pillars: 5, camera: false });
      else if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, radius, 0xffa04a, 0.4);
      if (label) this.spawnFloatingText(at, label, '#ffa04a', 17);
      const dmg = Math.round(this.getWeaponStats().dmg * weaponMult);
      this._talAoe = true;
      try {
        this.monsters.forEach((m) => { if (!m.dead && m.pos.distanceTo(at) <= radius + (m.isBoss ? 1.2 : 0)) this.applyDamageToMonster(m, dmg, true, p); });
      } finally { this._talAoe = false; }
    },

    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      const local = ent === this.player && !isRemoteOrAI && this._talentMods;
      if (!local) return orig.useSkill.apply(this, arguments);
      const cd = this.player.cooldowns || {};
      const before = cd[slot] || 0;
      const prevWin = this._skillWindowUntil;
      // damage dealt inside the cast (and its delayed ticks) counts as skill damage
      const prevSlot = this._skillSlot;
      this._skillWindowUntil = slot >= 2 ? this.cNow() + 1.1 : 0;
      this._skillSlot = slot >= 2 ? slot : 0;
      if (slot === 2) this._slamHits = new Set();
      const r = orig.useSkill.apply(this, arguments);
      const cast = before <= 0 && (cd[slot] || 0) > 0;
      if (!cast) { this._skillWindowUntil = prevWin; this._skillSlot = prevSlot; return r; }
      if (slot >= 2 && slot <= 4 && this.tv('cdr') > 0) cd[slot] *= 1 - this.tv('cdr');
      if (slot === 4 && this.tv('ultCdr') > 0) cd[4] *= 1 - this.tv('ultCdr');
      const now = this.cNow(), p = this.player;
      if (slot === 4 && this.hasTalent('ck_haste')) { cd[2] = 0; cd[3] = 0; this.spawnFloatingText(p.pos, 'HASTE FIELD!', '#b8a4ff', 17); }
      if (slot === 3 && this.hasTalent('qk_after')) {
        const go = () => this.talentQuake(p.pos.clone(), 6, 1.0, 'AFTERSHOCK!');
        if (this.vfxLater) this.vfxLater(1.15, go); else setTimeout(go, 1150);
      }
      if (slot === 3 && this.hasTalent('sk_vanish')) { this._evadeCritUntil = now + 3; this._evadeConsumeAt = 0; }
      if (slot === 3) this._vaultUntil = now + 3;
      if (slot === 2 && this.cNow() < (this._counterUntil || 0)) this.spawnFloatingText(this.player.pos, 'COUNTER!', '#ffd56b', 18);
      if (slot >= 2 && this.hasTalent('ek_reso')) {
        this._resoCount = (this._resoCount || 0) + 1;
        if (this._resoCount % 3 === 0) this.vfxLater ? this.vfxLater(0.18, () => this.resonanceNova()) : this.resonanceNova();
      }
      return r;
    },

    resonanceNova() {
      const p = this.player;
      if (!p || p.dead) return;
      const C = this.skillColors ? this.skillColors(p, 4) : null;
      if (C && this.fxGroundSlam) this.fxGroundSlam(p.pos, C, 1.4, true, { pillars: 8, camera: false });
      this.spawnFloatingText(p.pos, 'RESONANCE!', '#7fe3ff', 19);
      const dmg = Math.round(this.getWeaponStats().dmg * 1.2);
      this._skillWindowUntil = this.cNow() + 0.2;
      this._skillSlot = 0;
      this.monsters.forEach((m) => { if (!m.dead && m.pos.distanceTo(p.pos) <= 6 + (m.isBoss ? 1.2 : 0)) this.applyDamageToMonster(m, dmg, true, p); });
    },

    // damage you take: class damage reduction, and the keystones that cheat death or rewind it
    damagePlayer(dmg) {
      const p = this.player;
      if (!this._talentMods || !p || p.hp <= 0 || typeof dmg !== 'number') return orig.damagePlayer.apply(this, arguments);
      const now = this.cNow();
      if (now < (this._invulnUntil || 0)) return undefined;
      const args = Array.prototype.slice.call(arguments);
      let d = dmg * (1 - Math.min(0.5, this.tv('dmgTaken')));
      let undying = false;
      if (p.hp - d <= 0 && now >= (this._cheatCd || 0)) {
        if (this.hasTalent('wk_unbreak')) {
          this._cheatCd = now + 60; this._invulnUntil = now + 2; d = Math.max(0, p.hp - 1);
          this.spawnFloatingText(p.pos, 'UNBREAKABLE!', '#ffd56b', 21);
          if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(p.pos.x, 1.1, p.pos.z), 3, 0xffd56b, 0xffffff, 0.3);
        } else if (this.hasTalent('bk_undying')) {
          this._cheatCd = now + 60; d = Math.max(0, p.hp - 1); undying = true;
        }
      }
      args[0] = Math.round(d);
      const r = orig.damagePlayer.apply(this, args);
      if (undying && p.hp > 0) {
        p.hp = Math.max(p.hp, Math.round(p.maxHp * 0.3));
        this._rageUntil = now + 3;
        this.spawnFloatingText(p.pos, 'UNDYING RAGE!', '#ff5a5a', 21);
        if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(p.pos.x, 1.1, p.pos.z), 3, 0xff3b3b, 0xffd0a0, 0.3);
      }
      if (this.hasTalent('ck_rewind') && p.hp > 0 && p.hp < p.maxHp * 0.25 && now >= (this._rewindCd || 0)) {
        this._rewindCd = now + 60;
        this.talentHeal(p.maxHp * 0.35, 'REWIND!');
        if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(p.pos.x, 1.1, p.pos.z), 3, 0xb8a4ff, 0xffffff, 0.3);
      }
      return r;
    },

    perfectParry(attacker) {
      const r = orig.perfectParry.apply(this, arguments);
      const p = this.player;
      if (this.hasTalent('gk_wave')) {
        const C = this.skillColors ? this.skillColors(p, 2) : null;
        if (C && this.fxGroundSlam) this.fxGroundSlam(p.pos, C, 0.95, true, { pillars: 5, camera: false });
        this.spawnFloatingText(p.pos, 'RETRIBUTION!', '#ffd56b', 18);
        const dmg = Math.round(this.getWeaponStats().dmg * 1.5);
        const at = p.pos.clone();
        // after the parry freeze, so the hits get their own impact frames
        const go = () => this.monsters.forEach((m) => { if (!m.dead && m.pos.distanceTo(at) <= 5.5 + (m.isBoss ? 1.2 : 0)) this.applyDamageToMonster(m, dmg, true, p); });
        if (this.vfxLater) this.vfxLater(0.06, go); else go();
      }
      if (this.hasTalent('gk_counter') && p.cooldowns) {
        p.cooldowns[2] = 0;
        this._counterUntil = this.cNow() + 3;
        const el = document.getElementById('slot-2');
        if (el) { el.classList.add('triggered'); setTimeout(() => el.classList.remove('triggered'), 220); }
        this.spawnFloatingText(p.pos, 'COUNTER READY!', '#fff2c4', 15);
      }
      return r;
    },

    // called by mmo_combat.js when a dodge roll starts
    onRollStart(origin) {
      const p = this.player;
      const t = this.cNow();
      if (this.tv('momentum') > 0) this._momentumUntil = t + 0.55 + 1.5;
      if (this.hasTalent('ak_mirage')) {
        const C = this.skillColors ? this.skillColors(p, 3) : { main: 0x6dffb0, elem: 0x6dffb0, core: 0xffffff };
        const yaw = p.yaw;
        if (this.spawnHeroAfterimage) this.spawnHeroAfterimage(p, origin.clone(), yaw, C.main, 0.75);
        const boom = () => {
          if (this.vfxFlash) {
            this.vfxFlash(new THREE.Vector3(origin.x, 1.0, origin.z), 3.2, C.elem, C.core, 0.26);
            this.vfxRune(origin, 3.4, C.main, C.core, 0.7);
            this.vfxSparks(new THREE.Vector3(origin.x, 0.9, origin.z), 40, { cols: [C.core, C.main, C.elem], speed: [6, 14], life: [0.25, 0.5], grav: 8 });
            this.vfxShock(new THREE.Vector3(origin.x, 0, origin.z), 3.6, 1.0, C.elem, C.core, { dur: 0.35 });
            this.vfxLight(origin, 8, C.elem, 1.3, 0.4);
          } else this.spawnShockwaveRing(origin, 3.6, C.main, 0.35);
          const dmg = Math.round(this.getWeaponStats().dmg * 1.2);
          this.monsters.forEach((m) => { if (!m.dead && m.pos.distanceTo(origin) <= 3.5 + (m.isBoss ? 1 : 0)) this.applyDamageToMonster(m, dmg, true, p); });
        };
        if (this.vfxLater) this.vfxLater(0.6, boom); else setTimeout(boom, 600);
      }
    },

    // called when an enemy attack connects with you inside your i-frames
    onPerfectEvade(src) {
      if (!this.hasTalent('ak_evade')) return;
      const t = this.cNow();
      if (t < (this._evadeCd || 0)) return;
      this._evadeCd = t + 0.5;
      const p = this.player;
      if (this.stamina !== undefined) this.stamina = Math.min(100, this.stamina + 20);
      this._evadeCritUntil = t + 3;
      this._evadeConsumeAt = 0;
      this.spawnFloatingText(p.pos, 'PERFECT DODGE!', '#9ff0ff', 19);
      if (this.vfxFlash) {
        this.vfxFlash(new THREE.Vector3(p.pos.x, 1.1, p.pos.z), 2.6, 0x9ff0ff, 0xffffff, 0.22);
        this.vfxSparks(new THREE.Vector3(p.pos.x, 1.0, p.pos.z), 22, { cols: [0x9ff0ff, 0xffffff], speed: [3, 8], life: [0.3, 0.6], grav: -1 });
      }
      if (this.audio && this.audio.playSample) this.audio.playSample('chime', 1.6, 0.45);
    },

    bossHit(m, mult, label) {
      if (this.player.dodgeTimer > 0) this.onPerfectEvade(m);
      return orig.bossHit.apply(this, arguments);
    },

    // =========================================================================
    // UI
    // =========================================================================
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initTalents(); } catch (e) { console.warn('[Talents] init failed', e); }
    },

    initTalents() {
      this.bindClassTalents();
      if (!document.getElementById('talent-css')) {
        const st = document.createElement('style'); st.id = 'talent-css'; st.textContent = CSS; document.head.appendChild(st);
      }
      this.buildTalentModal();
      // HUD button next to Inventory
      if (!document.getElementById('btn-talents')) {
        const b = document.createElement('button');
        b.id = 'btn-talents'; b.className = 'mini-btn';
        b.innerHTML = '✦ Talents [K]<span class="tal-badge" style="display:none"></span>';
        b.onclick = () => this.toggleTalents();
        const inv = Array.from(document.querySelectorAll('.net-actions .mini-btn')).find(x => /Inventory/.test(x.textContent));
        if (inv && inv.parentNode) inv.parentNode.insertBefore(b, inv.nextSibling); else document.body.appendChild(b);
      }
      window.addEventListener('keydown', (e) => {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        if (this.cutsceneActive || e.repeat) return;
        if (e.key.toLowerCase() === 't' && !window.CR_SOCIAL) {
          const open = document.getElementById('talent-modal').classList.contains('active');
          if (open) this.closeModals(true);
          else if (!this.isAnyModalOpen && this.isInWorld) this.toggleTalents();
        }
      });
      this._lastTalentLevel = this.player.level;
      this.refreshTalentUI();
    },

    toggleTalents() {
      const el = document.getElementById('talent-modal');
      if (el.classList.contains('active')) { this.closeModals(true); return; }
      this.refreshTalentUI();                       // rebuilds the screen first if the hero's class changed
      this.openModal('talent-modal');
      this.renderTalentStars();
      this.refreshTalentUI();
    },

    buildTalentModal() {
      if (document.getElementById('talent-modal')) return;
      const m = document.createElement('div');
      m.id = 'talent-modal'; m.className = 'modal-backdrop';
      m.dataset.cls = this.player.classId || 'vanguard';
      const branchHtml = treeOf(m.dataset.cls).map((b) => {
        const lines = [];
        b.nodes.forEach((n) => (n.req || []).forEach((rid) => {
          const a = NODE[rid];
          lines.push(`<line class="tal-edge" data-from="${rid}" data-to="${n.id}" x1="${a.x}" y1="${a.y}" x2="${n.x}" y2="${n.y}"/>`);
        }));
        const ksRim = `<span class="tal-ks-halo" aria-hidden="true"></span><span class="tal-ks-plate" aria-hidden="true"></span><svg class="tal-ks-rim" viewBox="0 0 72 72" aria-hidden="true">`
          + `<polygon class="ks-star" points="36,1.5 70.5,36 36,70.5 1.5,36"/>`
          + `<path class="ks-star" d="M36 0v7M36 65v7M0 36h7M65 36h7M10 10l5.5 5.5M62 10l-5.5 5.5M62 62l-5.5-5.5M10 62l5.5-5.5"/>`
          + `<polygon class="ks-oct" points="23.8,7 48.2,7 65,23.8 65,48.2 48.2,65 23.8,65 7,48.2 7,23.8"/>`
          + `<polygon class="ks-in" points="25.5,11 46.5,11 61,25.5 61,46.5 46.5,61 25.5,61 11,46.5 11,25.5"/>`
          + `<polygon class="ks-stud" points="36,4.5 38.5,7 36,9.5 33.5,7"/><polygon class="ks-stud" points="65,33.5 67.5,36 65,38.5 62.5,36"/>`
          + `<polygon class="ks-stud" points="36,62.5 38.5,65 36,67.5 33.5,65"/><polygon class="ks-stud" points="7,33.5 9.5,36 7,38.5 4.5,36"/>`
          + `</svg>`;
        const nodes = b.nodes.map(n => `<button class="tal-node${n.ks ? ' ks' : ''}" data-id="${n.id}" style="left:${n.x}%;top:${n.y}%" aria-label="${n.name}">
            ${n.ks ? ksRim : ''}<span class="tal-ico">${n.icon}</span><span class="tal-rank">0/${n.max}</span></button>`).join('');
        return `<section class="tal-branch" data-b="${b.id}" style="--bc:${b.color};--bg:${b.glow}">
          <div class="tal-bhead"><span class="tal-bicon">${b.icon}</span><div><h3>${b.name}</h3><p>${b.blurb}</p></div><b class="tal-bspent">0</b></div>
          <div class="tal-field"><svg class="tal-lines" viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join('')}</svg>${nodes}</div>
        </section>`;
      }).join('');
      m.innerHTML = `<div class="tal-wrap">
          <canvas class="tal-stars"></canvas>
          <header class="tal-head">
            <div class="tal-title"><img src="${TAL_ASSET}ui_sigil.webp" alt=""/>Constellations <small id="tal-class"></small></div>
            <div class="tal-points" id="tal-points"><b id="tal-avail">0</b><span>talent points · <span id="tal-spent"></span></span></div>
            <div class="tal-actions"><button class="mini-btn" id="tal-reset" title="Refund every point (free)">Reset Tree</button>
              <button class="mini-btn" id="tal-close">Close [K / ESC]</button></div>
          </header>
          <div class="tal-branches">${branchHtml}</div>
          <div class="tal-tip" id="tal-tip"></div>
        </div>`;
      document.body.appendChild(m);
      m.querySelector('#tal-close').onclick = () => this.closeModals(true);
      m.querySelector('#tal-reset').onclick = () => {
        if (this.talentPointsSpent() === 0) return;
        if (!confirm('Refund all talent points for this class?')) return;
        this.resetTalents(); this.refreshTalentUI();
      };
      const tip = m.querySelector('#tal-tip');
      m.querySelectorAll('.tal-node').forEach((el) => {
        const id = el.dataset.id;
        el.addEventListener('mouseenter', () => this.showTalentTip(el, id));
        el.addEventListener('mouseleave', () => { if (!isTouch) tip.classList.remove('show'); });
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          // touch: first tap inspects, second tap buys
          if (isTouch && this._talSel !== id) {
            this._talSel = id;
            m.querySelectorAll('.tal-node.sel').forEach(x => x.classList.remove('sel'));
            el.classList.add('sel');
            this.showTalentTip(el, id);
            return;
          }
          if (this.unlockTalent(id)) {
            this.talentBurst(el, id);
            this.refreshTalentUI(id);
            this.showTalentTip(el, id);
          } else {
            el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny');
            this.showTalentTip(el, id);
          }
        });
      });
      m.querySelector('.tal-wrap').addEventListener('click', () => { this._talSel = null; tip.classList.remove('show'); m.querySelectorAll('.tal-node.sel').forEach(x => x.classList.remove('sel')); });
    },

    showTalentTip(el, id) {
      const n = NODE[id], tip = document.getElementById('tal-tip'), wrap = tip.parentNode;
      const r = this.talentRank(id);
      const block = this.talentBlocker(n);
      const b = BRANCH[n.branch];
      tip.style.setProperty('--tip-bc', b.color);
      let html = `<h4>${n.icon}<span>${n.name}</span></h4><div class="tt-sub">${n.ks ? 'Keystone · pick one of two' : 'Passive'} · ${b.name} · Rank ${r}/${n.max}</div>`;
      html += r > 0 ? `<div>${n.desc(r)}</div>` : `<div>${n.desc(1)}</div>`;
      if (r > 0 && r < n.max) html += `<div class="tt-next">Next rank: ${n.desc(r + 1)}</div>`;
      if (block && r < n.max) html += `<div class="tt-req">${block}</div>`;
      else if (!block) html += `<div class="tt-cta">${isTouch ? 'Tap again' : 'Click'} to unlock · 1 point</div>`;
      tip.innerHTML = html;
      const er = el.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
      let x = er.right - wr.left + 12, y = er.top - wr.top - 8;
      if (x + 280 > wr.width) x = er.left - wr.left - 282;
      if (x < 8) x = Math.max(8, er.left - wr.left - 120);
      y = Math.max(70, Math.min(wr.height - 180, y));
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
      tip.classList.add('show');
    },

    talentBurst(el, id) {
      const b = document.createElement('div');
      b.className = 'tal-burst';
      let html = '<i class="flash"></i><i class="ring"></i><i class="ring r2"></i>';
      for (let i = 0; i < 14; i++) html += `<i class="ray" style="--a:${Math.round(i * 360 / 14 + Math.random() * 10)}deg;animation-delay:${(Math.random() * 0.06).toFixed(2)}s"></i>`;
      b.innerHTML = html;
      el.appendChild(b);
      setTimeout(() => b.remove(), 950);
      // draw the newly lit constellation lines in
      document.querySelectorAll(`#talent-modal .tal-edge[data-to="${id}"]`).forEach((ln) => {
        if (this.talentRank(ln.dataset.from) > 0) { ln.classList.remove('draw'); void ln.getBoundingClientRect(); ln.classList.add('draw'); setTimeout(() => ln.classList.remove('draw'), 800); }
      });
      const pts = document.getElementById('tal-points');
      if (pts) { if (!pts.classList.contains('pulse')) {
          pts.classList.add('pulse');
          setTimeout(() => pts.classList.remove('pulse'), 625);
        } }
    },

    refreshTalentUI() {
      const total = this.talentPointsTotal(), spent = this.talentPointsSpent(), avail = Math.max(0, total - spent);
      const btn = document.getElementById('btn-talents');
      if (btn) {
        const badge = btn.querySelector('.tal-badge');
        badge.style.display = avail > 0 ? 'inline-block' : 'none';
        badge.textContent = avail;
        btn.classList.toggle('has-pts', avail > 0);
      }
      let m = document.getElementById('talent-modal');
      if (!m) return;
      // the screen is built for one class: switching hero rebuilds it with that class's constellations
      if (m.dataset.cls !== (this.player.classId || 'vanguard')) {
        const open = m.classList.contains('active');
        m.remove(); this.buildTalentModal();
        m = document.getElementById('talent-modal');
        if (open) { m.classList.add('active'); this.renderTalentStars(); }
      }
      const HC = typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES : null;
      const cls = HC && HC[this.player.classId] ? (HC[this.player.classId].title || HC[this.player.classId].name) : this.player.classId;
      m.querySelector('#tal-class').textContent = `${cls || ''} · Lv.${this.player.level}`;
      m.querySelector('#tal-avail').textContent = avail;
      m.querySelector('#tal-spent').textContent = `${spent} / ${total} spent`;
      treeOf(m.dataset.cls).forEach((b) => {
        const sec = m.querySelector(`.tal-branch[data-b="${b.id}"]`);
        sec.querySelector('.tal-bspent').textContent = this.branchSpent(b.id);
        b.nodes.forEach((n) => {
          const el = sec.querySelector(`.tal-node[data-id="${n.id}"]`);
          const r = this.talentRank(n.id);
          el.querySelector('.tal-rank').textContent = `${r}/${n.max}`;
          el.classList.toggle('owned', r > 0);
          el.classList.toggle('maxed', r >= n.max);
          el.classList.toggle('avail', !this.talentBlocker(n));
        });
        sec.querySelectorAll('.tal-edge').forEach((ln) => {
          const a = this.talentRank(ln.dataset.from) > 0, z = this.talentRank(ln.dataset.to) > 0;
          ln.classList.toggle('lit', a && z);
          ln.classList.toggle('avail', a && !z && !this.talentBlocker(NODE[ln.dataset.to]));
        });
      });
    },

    renderTalentStars() {
      const c = document.querySelector('#talent-modal .tal-stars');
      if (!c) return;
      const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
      if (c.width === w && c.height === h) return;
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.clearRect(0, 0, w, h);
      let seed = 1337;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < Math.round(w * h / 2600); i++) {
        const x = rnd() * w, y = rnd() * h, r = rnd() < 0.92 ? rnd() * 1.1 + 0.2 : rnd() * 1.8 + 1;
        g.globalAlpha = 0.25 + rnd() * 0.6;
        g.fillStyle = rnd() < 0.2 ? '#ffe7b0' : (rnd() < 0.3 ? '#bfe9ff' : '#ffffff');
        g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
      // faint nebula wash
      g.globalAlpha = 1;
      const grd = g.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, w * 0.6);
      grd.addColorStop(0, 'rgba(90, 120, 255, 0.08)'); grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    },

    // =========================================================================
    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      if (!this._talentMods) return;
      const now = this.cNow ? this.cNow() : 0;
      if (this._evadeConsumeAt && now > this._evadeConsumeAt) { this._evadeCritUntil = 0; this._evadeConsumeAt = 0; }
      // level up -> new talent point
      if (this.player.level > (this._lastTalentLevel || 0)) {
        if (this._lastTalentLevel) {
          // not over the hero in a fight or the opening (it covered the action); the chat line and the
          // badge on the talents button still say it
          let fighting = !!this._op || !this.isInWorld || performance.now() - (this._lastCombatAt || -1e9) < 6000 || performance.now() - (this._lastCombatTime || -1e9) < 6000;
          try { if (!fighting && this.inCombatForMount) fighting = this.inCombatForMount(); } catch (e) { /* travel not ready */ }
          if (!fighting) this.spawnFloatingText(this.player.pos, '+1 TALENT POINT  [K]', '#7fe3ff', 17);
          if (this.addChatMessage) this.addChatMessage('System', '✦ You earned a talent point. Press K to open your Constellations.', 'sys-synergy');
        }
        this._lastTalentLevel = this.player.level;
        this.refreshTalentUI();
      } else if (this.player.level < this._lastTalentLevel) {
        this._lastTalentLevel = this.player.level;
        this.refreshTalentUI();
      }
    }
  });

  window.CR_TALENTS = { BRANCHES, NODE, TREES };
})();
