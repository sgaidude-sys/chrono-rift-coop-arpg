// =============================================================================
// CHRONO-RIFT MMO RPG — leveling curve, gear & loot, inventory, quests, saves.
// =============================================================================
(function () {
  'use strict';
  const M = window.MMO;
  const W = M.WORLD;
  const proto = ChronoRiftCoOpGame.prototype;
  const orig = {
    selectClassCard: proto.selectClassCard,
    saveHeroToSupabase: proto.saveHeroToSupabase,
    loadOrInitHeroFromSupabase: proto.loadOrInitHeroFromSupabase,
    applyDamageToMonster: proto.applyDamageToMonster,
    openModal: proto.openModal,
    closeModals: proto.closeModals,
    updateMMOWorld: proto.updateMMOWorld
  };
  const RAR = {};
  M.RARITIES.forEach((r, i) => { RAR[r.id] = Object.assign({ idx: i }, r); });
  const SLOT = {};
  M.EQUIP_SLOTS.forEach(s => { SLOT[s.id] = s; });
  const SLOT_ORDER = {};
  M.EQUIP_SLOTS.forEach((s, i) => { SLOT_ORDER[s.id] = i; });
  // The compass reads the tracked target every frame. Index named encounters
  // once per layout and keep references so patrol movement stays current.
  const namedCamps = new WeakMap();
  function questCamp(wg, name) {
    let index = namedCamps.get(wg);
    if (!index) {
      index = new Map();
      for (const c of wg.camps) {
        if (c.elite) index.set(c.elite.name, c);
        if (c.kind === 'boss') index.set(c.boss.name, c);
      }
      namedCamps.set(wg, index);
    }
    return index.get(name);
  }

  function hasQuestSpawn(game, camp, distanceSq, now) {
    const slots = game.campState?.get(camp.id)?.slots;
    return !slots || slots.some(s => s.alive || game.campSlotReady(camp, s, distanceSq, now));
  }
  // fair helpers: AI companions hit at ALLY_DMG of the hero's weapon and feel the same level gap as the
  // hero; an ally revive (AI or co-op) has a cooldown instead of making the hero unkillable. Off: ?allyfair=0
  const ALLY_FAIR = !/[?&]allyfair=0\b/.test(location.search);
  const ALLY_DMG = 0.45, REVIVE_CD = 180000, REVIVE_HP = 0.4;
  const ICON_BASE = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/';
  const BASE_ICON_FILE = {
    sword: 'gear_sword', claymore: 'gear_claymore',
    bow: 'gear_bow', darkbow: 'gear_darkbow',
    dagger: 'gear_dagger', staff: 'gear_staff', scythe: 'gear_scythe',
    spear: 'gear_spear', axe: 'gear_axe',
    maul: 'gear_hammer', hammer: 'gear_hammer', offhammer: 'gear_offhammer',
    tome: 'gear_tome', shield: 'gear_shield', heater: 'gear_heater', buckler: 'gear_heater'
  };
  const SLOT_ICON_FILE = {
    weapon: 'gear_sword', offhand: 'gear_shield', head: 'gear_head', chest: 'gear_chest',
    hands: 'gear_hands', legs: 'gear_legs', feet: 'gear_feet', neck: 'gear_neck', ring: 'gear_ring'
  };
  const itemIconFile = (it) => {
    if (!it) return 'gear_sword';
    const W = window.CR_WLOOK;                             // the weapon as she holds it, in the look of its rarity (mmo_weaponlooks.js)
    if (W && W.HAVE[it.model]) return 'looks/' + it.model + '_' + (W.TIER[(RAR[it.rarity] || {}).idx] || 1);
    if (it.base && BASE_ICON_FILE[it.base]) return BASE_ICON_FILE[it.base];
    return SLOT_ICON_FILE[it.slot] || 'gear_chest_loot';
  };
  const iconSrc = (file) => ICON_BASE + file + (file === 'gear_legs' ? '.webp?v=2' : file.startsWith('looks/') ? '.webp?v=1' : '.webp');
  // backpack category tabs
  const INV_CATS = [
    { id: 'all', name: 'All', icon: '🎒', test: () => true },
    { id: 'weapons', name: 'Weapons', icon: '⚔️', test: it => it.slot === 'weapon' || it.slot === 'offhand' },
    { id: 'armor', name: 'Armor', icon: '🥋', test: it => ['head', 'chest', 'hands', 'legs', 'feet'].includes(it.slot) },
    { id: 'jewelry', name: 'Jewelry', icon: '💍', test: it => it.slot === 'neck' || it.slot === 'ring' },
    { id: 'upgrades', name: 'Upgrades', icon: '▲', test: (it, g) => g.isUpgrade(it) },
    { id: 'sack', name: 'Loot sack', icon: '🪙', test: () => false }   // its own list: see mmo_sack.js
  ];
  if (!M.BAG_SIZE) M.BAG_SIZE = 80;
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const uid = () => 'it' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------------------------------------------------------------------------
  // QUEST GENERATION (deterministic per zone)
  // ---------------------------------------------------------------------------
  function buildQuests() {
    const all = [];
    M.ZONES.forEach((z, zi) => {
      const mobs = z.mobs.slice().sort((a, b) => a.lv[0] - b.lv[0]);
      const span = z.lv[1] - z.lv[0];
      const items = M.COLLECT_ITEMS[z.id];
      const sites = M.EXPLORE_SITES[z.id];
      const giver = M.QUEST_GIVERS[z.id].name;
      const lvAt = (tier) => z.lv[0] + Math.round(span * tier / 4);
      const src = (k, i) => { const t = M.COLLECT_FROM && M.COLLECT_FROM[z.id] && M.COLLECT_FROM[z.id][k]; return (t && mobs.find((m) => m.type === t)) || mb(i); };
      const mb = (i) => mobs[Math.min(mobs.length - 1, i)];
      const Q = [];
      const add = (q) => { q.zone = z.id; q.giver = giver; q.id = `${z.id}_${Q.length + 1}`; Q.push(q); };
      // the Meadows are every new hero's first quests after the opening: short (5 / 6 kills, same reward), so the
      // bounty on the zone's first elite opens a few minutes in instead of after 18 slime and rat kills
      const k0 = z.id === 'meadows' ? 5 : 8, k1 = z.id === 'meadows' ? 6 : 10;
      add({ tier: 0, kind: 'kill', target: mb(0).type, targetName: mb(0).name, count: k0, title: `Pest Control: ${mb(0).name}s`, text: `The ${mb(0).name}s have overrun the trails near ${z.id === 'meadows' ? 'the Bastion' : 'our outpost'}. Thin their numbers — ${k0} should do.` });
      add({ tier: 0, kind: 'kill', target: mb(1).type, targetName: mb(1).name, count: k1, title: `${mb(1).name} Cull`, text: `Travellers report ${mb(1).name}s attacking caravans. Slay ${k1} of them.` });
      add({ tier: 0, kind: 'explore', site: 0, title: `Scout: ${sites[0]}`, text: `Scouts went quiet near the ${sites[0]}. Find it and see what remains.` });
      add({ tier: 1, kind: 'collect', target: src(0, 2).type, targetName: src(0, 2).name, item: items[0], count: 8, chance: 0.5, title: `Gather ${items[0]}`, text: `I need ${items[0]} for my work. ${src(0, 2).name}s carry them. Bring me 8.` });
      add({ tier: 1, kind: 'kill', target: mb(3).type, targetName: mb(3).name, count: 12, title: `Into the Wilds`, text: `Push deeper. ${mb(3).name}s guard the way forward — defeat 12.` });
      add({ tier: 1, kind: 'elite', target: z.elites[0].name, count: 1, title: `Bounty: ${z.elites[0].name}`, text: `A named beast, ${z.elites[0].name}, terrorises these lands. Elites hit hard — bring friends or come prepared.` });
      add({ tier: 2, kind: 'collect', target: src(1, 4).type, targetName: src(1, 4).name, item: items[1], count: 8, chance: 0.45, title: `${items[1]} Requisition`, text: `${items[1]} from ${src(1, 4).name}s. Eight will keep the forge running.` });
      add({ tier: 2, kind: 'explore', site: 1, title: `Scout: ${sites[1]}`, text: `Strange lights over the ${sites[1]}. Go and look.` });
      add({ tier: 2, kind: 'kill', target: mb(mobs.length - 1).type, targetName: mb(mobs.length - 1).name, count: 14, title: `Apex Predators`, text: `The ${mb(mobs.length - 1).name}s are the most dangerous creatures here. Slay 14 to prove yourself.` });
      add({ tier: 3, kind: 'elite', target: z.elites[1].name, count: 1, title: `Bounty: ${z.elites[1].name}`, text: `${z.elites[1].name} must fall. This one is worth a fortune.` });
      add({ tier: 3, kind: 'collect', target: src(2, mobs.length - 2).type, targetName: src(2, mobs.length - 2).name, item: items[2], count: 10, chance: 0.4, title: `${items[2]}`, text: `Ten ${items[2]} — the final ingredient for the ward I'm building against ${z.boss.name}.` });
      // Retain the original target key for episode credit and existing saves.
      add({ tier: 4, kind: 'boss', target: z.boss.name, fieldTarget: M.fieldBoss(z).name, count: 1, title: `☠ ${z.boss.name}, ${z.boss.title}`, text: `It's time. The ☠ on your map marks the ground it holds. Go there, learn how it fights, and parry or dodge until its guard breaks: that is your moment to launch it.` });
      const next = M.ZONES[zi + 1];
      if (next) {
        add({ tier: 5, kind: 'travel', target: next.id, count: 1, title: `Onward to ${next.name}`, text: `You've outgrown these lands. Follow the road through the mountain pass to ${next.name} and report to ${M.QUEST_GIVERS[next.id].name}. (Recommended level ${next.lv[0]})` });
      }
      Q.forEach((q) => {
        if (!q.count) q.count = 1;
        q.level = lvAt(Math.min(4, q.tier));
        const mult = { kill: 10, collect: 12, explore: 7, elite: 15, boss: 32, travel: 6 }[q.kind];
        q.xp = Math.round(M.mobXp(q.level) * mult);
        q.gold = Math.round((8 + q.level * 4) * (q.kind === 'boss' ? 5 : (q.kind === 'elite' ? 2.5 : 1.2)));
        q.reward = q.kind === 'boss' ? 'epic' : (q.kind === 'elite' ? 'rare' : (q.kind === 'travel' || q.kind === 'explore' ? null : 'uncommon'));
        q.minLevel = Math.max(1, q.level - 3);
      });
      all.push(...Q);
    });
    return all;
  }

  Object.assign(proto, {
    // =========================================================================
    // INIT
    // =========================================================================
    initMMORpg() {
      this.questDefs = buildQuests();
      this.questById = {};
      this.questDefs.forEach(q => { this.questById[q.id] = q; });
      this.mmoState = this.freshMMOState();
      this.loadMMOState(this.player.classId);
      this.injectRpgHud();
      window.addEventListener('keydown', (e) => {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        if (this.cutsceneActive) return;
        const k = e.key.toLowerCase();
        if (k === 'm') {
          if (document.getElementById('mmo-map-modal').classList.contains('active')) this.closeModals(true);
          else if (!this.isAnyModalOpen) this.openWorldMap(this.isAtWaypoint());
        } else if (k === 'o') {
          if (document.getElementById('mmo-quest-modal').classList.contains('active')) this.closeModals(true);
          else if (!this.isAnyModalOpen) this.openQuestLog();
        }
      });
      setInterval(() => { if (this.isInWorld) this.saveMMOState(); }, 30000);
    },

    freshMMOState() {
      return {
        v: 1, level: 1, xp: 0, gold: 150, shards: 10, potions: 3,
        equip: {}, bag: [], quests: {}, tracked: [],
        waypoints: new Set(['town']), zonesSeen: new Set(['meadows'])
      };
    },

    mmoKey(classId) { return `arpg_mmo_v1_${this.heroSaveToken}_${classId}`; },

    saveMMOState(flush = false) {
      if (!this.mmoState) return;
      const s = this.mmoState;
      s.level = this.player.level; s.xp = this.player.xp; s.gold = this.player.gold; s.shards = this.player.shards; s.potions = this.player.potions;
      // Kill rewards, level-ups and quest hooks can all request a save
      // synchronously. Keep live stats current, serialize once per death.
      if (this._deathSave?.owner === s && !flush) {
        this._deathSave.dirty = true;
        return;
      }
      const out = Object.assign({}, s, { waypoints: [...s.waypoints], zonesSeen: [...s.zonesSeen] });
      try { localStorage.setItem(this.mmoKey(this._mmoClass || this.player.classId), JSON.stringify(out)); } catch (e) {}
    },

    loadMMOState(classId) {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(this.mmoKey(classId)) || 'null'); } catch (e) {}
      const st = this.freshMMOState();
      if (s && s.v === 1) {
        Object.assign(st, s);
        st.waypoints = new Set(s.waypoints || ['town']);
        st.zonesSeen = new Set(s.zonesSeen || ['meadows']);
      }
      // town NPC quests (Kaelen's bounty, Aldous's boss quest) are saved with the hero
      const town = { catacombBounty: { state: 'available', kills: 0, target: 5 }, archonBoss: { state: 'available', kills: 0, target: 1 } };
      Object.keys(town).forEach((k) => { if (st.town && st.town[k]) Object.assign(town[k], st.town[k]); });
      st.town = town;
      this.quests = town;
      this.mmoState = st;
      this.journeyLoad?.();
      this._mmoClass = classId;
      this._trackedQuestId = st.trackedQuestId || null;
      const p = this.player;
      p.level = st.level; p.xp = st.xp; p.gold = st.gold; p.shards = st.shards; p.potions = st.potions;
      const pc = document.getElementById('potion-count');
      if (pc) pc.textContent = p.potions;
      // Ensure Arcanist never keeps legacy Spear/Scythe drops or saves
      if (classId === 'arcanist') {
        const convertToStaff = (it) => {
          if (!it || it.slot !== 'weapon') return;
          if (it.base === 'spear' || it.base === 'scythe' || it.model === 'Spear' || it.model === 'Scythe') {
            it.base = 'staff';
            it.model = 'Staff_Arcane';
            it.baseName = 'Astral Staff';
            it.icon = '🪄';
            it.clsList = ['arcanist'];
            if (it.name) it.name = it.name.replace(/\b(Spear|Glaive|Lance|Scythe|Reaper|Harvester)\b/gi, 'Chronostaff');
          }
        };
        convertToStaff(st.equip.weapon);
        if (Array.isArray(st.bag)) st.bag.forEach(convertToStaff);
        if (Array.isArray(st.inventory)) st.inventory.forEach(convertToStaff);
      }
      if (!st.equip.weapon) {
        const cls = HERO_CLASSES[classId];
        const starter = this.generateItem({ ilvl: 1, rarity: 'common', slot: 'weapon', cls: classId, model: cls && cls.defaultWeapon });
        starter.name = 'Recruit\'s ' + starter.baseName;
        st.equip.weapon = starter;
        if (cls && cls.defaultOffhand) {
          const off = this.generateItem({ ilvl: 1, rarity: 'common', slot: 'offhand', cls: classId, model: cls.defaultOffhand });
          off.name = 'Recruit\'s ' + off.baseName;
          st.equip.offhand = off;
        }
      }
      this.applyEquipmentVisuals();
      this.recalcPlayerStats(true);
      this.updateStoryTrackerUI && this.updateStoryTrackerUI();
    },

    // =========================================================================
    // STATS
    // =========================================================================
    recalcPlayerStats(fullHeal = false) {
      const p = this.player;
      const cls = HERO_CLASSES[p.classId] || HERO_CLASSES.vanguard;
      const eq = this.mmoState ? this.mmoState.equip : {};
      const s = { vit: 0, power: 0, crit: 0, critdmg: 0, haste: 0, leech: 0, speed: 0, armorpct: 0, armor: 0 };
      Object.values(eq).forEach((it) => {
        if (!it) return;
        s.armor += it.armor || 0;
        Object.entries(it.affixes || {}).forEach(([k, v]) => { s[k] = (s[k] || 0) + v; });
      });
      s.armor = Math.round(s.armor * (1 + s.armorpct / 100));
      const prevRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      p.maxHp = M.heroHp(cls.baseHp, p.level) + s.vit;
      p.maxMp = cls.baseMp + (p.level - 1) * 3;
      p.hp = fullHeal ? p.maxHp : Math.max(1, Math.min(p.maxHp, Math.round(prevRatio * p.maxHp)));
      p.mp = Math.min(p.mp || p.maxMp, p.maxMp);
      p.armor = s.armor;
      p.powerPct = s.power;
      p.critBonus = s.crit / 100;
      p.critMult = 1.65 + s.critdmg / 100;
      p.haste = Math.min(0.4, s.haste / 100);
      p.leech = s.leech / 100;
      p.moveBonus = Math.min(0.3, s.speed / 100);
      const w = eq.weapon;
      p.weaponLevel = 1 + ((w && w.temper) || 0);
      this.statSummary = s;
    },

    getWeaponStats() {
      const p = this.player;
      const eq = this.mmoState ? this.mmoState.equip : {};
      const w = eq.weapon, o = eq.offhand;
      let dmg = w ? w.dmg : M.weaponDmg(p.level) * 0.8;
      if (o && o.dmg) dmg += o.dmg * 0.25;
      const temper = 1 + ((w && w.temper) || 0) * 0.06;
      const blessing = (p.solarBlessingTimer > 0 ? 1.2 : 1.0) * (p.frenzyTimer > 0 ? 1.10 : 1.0) * (p.bannerBuffTimer > 0 ? 1.20 : 1.0);
      return {
        dmg: Math.round(dmg * (1 + (p.powerPct || 0) / 100) * temper * blessing),
        crit: Math.min(0.75, (w ? w.crit : 0.12) + (p.critBonus || 0) + (p.frenzyTimer > 0 ? 0.05 : 0)),
        name: w ? w.name : 'Fists'
      };
    },

    mitigation(srcLevel) {
      const L = srcLevel || this.player.level;
      const a = this.player.armor || 0;
      return Math.min(0.75, a / (a + 40 + 22 * L));
    },

    levelDiffDamageMult(mob) {
      const d = (mob.level || this.player.level) - this.player.level;
      return d <= 0 ? 1 : Math.max(0.25, 1 - d * 0.1);      // 3 levels under: -30%, 5 under: -50%
    },

    getMoveSpeedMult() {
      const p = this.player;
      const outOfCombat = performance.now() - (this._lastCombatTime || 0) > 5000;
      const travel = outOfCombat ? (p._mount ? 1.30 : 1.15) : 1;
      return (1 + (p.moveBonus || 0)) * travel;
    },

    applyDamageToMonster(mob, baseDmg, isHeavy, attacker, fromNetwork = false, netData = null, opts = {}) {
      if (!fromNetwork && mob && !mob.dead) {
        if (attacker === this.player || !attacker) {
          this._lastCombatTime = performance.now();
          baseDmg = baseDmg * this.levelDiffDamageMult(mob);
        } else if (ALLY_FAIR && attacker.isAI && attacker.isAlly) {
          baseDmg = baseDmg * ALLY_DMG * this.levelDiffDamageMult(mob);
        }
      }
      const before = mob ? mob.hp : 0;
      orig.applyDamageToMonster.call(this, mob, baseDmg, isHeavy, attacker, fromNetwork, netData, opts);
      if (!fromNetwork && mob && (attacker === this.player || !attacker) && this.player.leech > 0) {
        const dealt = Math.max(0, before - mob.hp);
        if (dealt > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + dealt * this.player.leech);
      }
    },

    damagePlayer(dmg, sourceName, srcLevel) {
      if (this.cutsceneActive) return;
      const p = this.player;
      if (this.isInTownSafeZone && this.isInTownSafeZone(p.pos)) return;
      this._lastCombatTime = performance.now();
      const L = srcLevel || p.level;
      const diff = L - p.level;
      // out-levelled heroes get punished hard: +45% at 3 levels, +85% at 5, ×2.6 at 8
      let d = dmg * (1 - this.mitigation(L)) * (diff > 0 ? 1 + diff * 0.12 + diff * diff * 0.01 : Math.max(0.6, 1 + diff * 0.04));
      if (p.buffTimer > 0) d *= 0.6;
      d = Math.max(1, Math.round(d));
      p.hp = Math.max(0, p.hp - d);
      this.triggerEntityHitFlash(p);
      if (!this.audio.playInjury?.(d, p.maxHp, p.hp)) this.audio.playHit(false, true);
      this.screenShake = Math.max(this.screenShake, d > p.maxHp * 0.2 ? 0.45 : 0.25);
      this.spawnFloatingText(p.pos, `-${d}`, '#ff3b5c', d > p.maxHp * 0.2 ? 22 : 17);
      if (p.hp <= 0) {
        const now = performance.now();
        const ready = !ALLY_FAIR || !this._allyReviveAt || now - this._allyReviveAt >= REVIVE_CD;
        if ((this.aiAllies.length > 0 || this.remotePeers.size > 0) && ready) {
          this._allyReviveAt = now;
          p.hp = Math.round(p.maxHp * (ALLY_FAIR ? REVIVE_HP : 0.65));
          const who = this.remotePeers.size > 0 ? 'An ally' : String((this.aiAllies[0] && this.aiAllies[0].name) || 'An ally').replace(/\s*\[.*$/, '');
          this.spawnVFXFlipbook('eldenring', p.pos, 4.5, 0.6, 0x2ee68a);
          this.spawnFloatingText(p.pos, ALLY_FAIR ? `${who.toUpperCase()} REVIVED YOU!` : 'CO-OP ALLY REVIVED YOU!', '#2ee68a', 20);
          this.audio.playFeedback?.('p5_save', .34);
          this.audio.playVoice(`hero_${p.classId}_revived`, 2);
          this.addChatMessage('Co-Op Revive', ALLY_FAIR
            ? `✨ ${who} channeled Soul Revival to bring ${p.name} back. It needs ${Math.round(REVIVE_CD / 60000)} minutes to recover.`
            : `✨ An ally channeled Soul Revival to bring ${p.name} back into battle!`, 'sys-synergy');
        } else {
          this.respawnAtGraveyard(sourceName);
        }
      }
    },

    respawnAtGraveyard(killer) {
      const p = this.player;
      let best = (this.waypoints || [])[0], bd = Infinity;
      (this.waypoints || []).forEach((wp) => {
        if (!wp.isTown && !this.mmoState.waypoints.has(wp.id)) return;
        const x = wp.isTown ? 0 : wp.x, z = wp.isTown ? 0 : wp.z;
        const d = Math.hypot(x - p.pos.x, z - p.pos.z);
        if (d < bd) { bd = d; best = wp; }
      });
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      this.audio?.playFeedback?.('p5_fall', .39);
      this.warpToZone(best ? best.id : 'town');
      this.showLootToast(`💀 You were slain${killer ? ' by ' + killer : ''}. Revived at ${best ? best.name : 'Ashenvale'}.`);
      this.addChatMessage('Death', `💀 ${p.name} fell${killer ? ' to ' + killer : ''} and revived at ${best ? best.name : 'the Bastion'}.`, 'sys-boss');
    },

    // Out-of-combat regeneration (MMO style)
    updateRegen(dt) {
      const p = this.player;
      if (!this.isInWorld || p.hp <= 0) return;
      const ooc = performance.now() - (this._lastCombatTime || 0) > 5000;
      if (ooc && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.035 * dt);
      if (p.mp < p.maxMp) p.mp = Math.min(p.maxMp, p.mp + p.maxMp * (ooc ? 0.08 : 0.03) * dt);
    },

    // =========================================================================
    // XP & KILL REWARDS
    // =========================================================================
    onMobDied(mob) {
      mob.diedAt = performance.now();
      if (mob.campId !== undefined && !mob.isAdd && this.campState) {
        const st = this.campState.get(mob.campId);
        if (st && st.slots[mob.slot] && st.slots[mob.slot].gen === mob.gen) {
          st.slots[mob.slot].alive = false;
          st.slots[mob.slot].diedAt = Date.now();
        }
      }
    },

    grantKillRewards(mob, fromNetwork) {
      this.onMobDied(mob);
      const p = this.player;
      const d = Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z);
      if (d > (mob.isBoss ? 110 : 75)) return;
      const L = mob.level || 1;
      const diff = L - p.level;
      let f = diff >= 0 ? Math.min(1.25, 1 + diff * 0.05) : (diff >= -2 ? 1 : (diff >= -5 ? 0.55 : 0.1));
      const mult = mob.isWorldBoss ? 60 : (mob.isBoss ? 25 : (mob.isElite ? 4 : 1));
      const xp = Math.max(1, Math.round(M.mobXp(L) * mult * f));
      this.gainXP(xp, true);
      p.shards += mob.isWorldBoss ? 25 : (mob.isBoss ? 10 : (mob.isElite ? 2 : (Math.random() < 0.06 ? 1 : 0)));
      p.synergy = Math.min(100, p.synergy + 14);
      // Only nearby co-op victories pass the reward radius above.
      if (mob.isBoss && mob.bossDef && !mob.isWorldBoss && !mob.isDepth && !mob.isIncursion) this.journeyVictory?.(mob);
      this.questOnKill(mob);
      if (diff <= -6 && !this._grayWarned) {
        this._grayWarned = true;
        this.addChatMessage('Hint', '⚪ Grey-level monsters give almost no XP. Move on to a zone matching your level!', 'sys-synergy');
      }
    },

    gainXP(amount, showText) {
      const p = this.player;
      if (p.level >= W.levelCap) return;
      p.xp += amount;
      if (showText) this.spawnFloatingText(p.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), `+${amount} XP`, '#b48cff', 14);
      let leveled = false;
      while (p.level < W.levelCap && p.xp >= M.xpToNext(p.level)) {
        p.xp -= M.xpToNext(p.level);
        p.level++;
        leveled = true;
      }
      if (p.level >= W.levelCap) p.xp = 0;
      if (leveled) {
        this.recalcPlayerStats(true);
        if (this.audio.playLevelUp) this.audio.playLevelUp();
        else this.audio.playLootChime();
        // Fungaron's killing blow already starts the camera, spores and
        // pillar. Let the gold ring follow the impact and letterbox. Only
        // presentation moves off this tick, never XP or the save.
        const finale = this._deathSave && this._mq?.finale ? this._mq : null;
        const level = p.level;
        const showLevel = () => {
          this.spawnVFXFlipbook('eldenring', p.pos, 4.5, 0.7, 0xf3c86b);
          this.spawnFloatingText(p.pos, `LEVEL UP! Lv.${level}`, '#ffe599', 24);
        };
        if (!finale) showLevel();
        this.audio.playVoice(`hero_${p.classId}_levelup`, 1);
        this.addChatMessage('Level Up', `🎉 ${p.name} reached level ${p.level}! (Max HP ${p.maxHp})`, 'sys-loot');
        this.aiAllies.forEach((a) => { a.maxHp = M.heroHp(480, p.level); a.hp = a.maxHp; });
        this.saveHeroToSupabase();
        if (!finale) {
          if (!this._deathSave?.ringTracker) this.updateStoryTrackerUI();
        } else setTimeout(() => {
          if (this.player !== p || this._mq !== finale) return;
          if (finale.finale && !p.dead && p.level === level) showLevel();
          this.updateStoryTrackerUI();
        }, 160);
      }
    },

    // =========================================================================
    // ITEMS
    // =========================================================================
    rollRarity(bonus = 0) {
      const pool = M.RARITIES.filter(r => r.weight > 0);
      const weights = pool.map((r, i) => r.weight * (i >= 2 ? (1 + bonus) : 1));
      let tot = weights.reduce((a, b) => a + b, 0), roll = Math.random() * tot;
      for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) return pool[i].id; }
      return 'common';
    },

    generateItem({ ilvl, rarity, slot, cls, minRarity, model }) {
      ilvl = Math.max(1, Math.min(W.levelCap + 2, ilvl));
      rarity = rarity || this.rollRarity();
      if (minRarity && RAR[rarity].idx < RAR[minRarity].idx) rarity = minRarity;
      const R = RAR[rarity];
      cls = cls || (Math.random() < 0.75 ? this.player.classId : pick(Object.keys(HERO_CLASSES)));
      if (!slot) {
        const r = Math.random();
        slot = r < 0.22 ? 'weapon' : (r < 0.32 ? 'offhand' : pick(['head', 'chest', 'hands', 'legs', 'feet', 'neck', 'ring']));
        if (slot === 'offhand' && cls === 'arcanist' && Math.random() < 0.5) slot = 'neck';
      }
      const it = { uid: uid(), slot, rarity, ilvl, req: Math.max(1, ilvl - 1), affixes: {}, cls };
      if (slot === 'weapon' || slot === 'offhand') {
        const bases = M.WEAPON_BASES.filter(b => b.slot === slot && b.cls.includes(cls));
        const b = (model && bases.find(x => x.model === model)) || (bases.length ? pick(bases) : M.WEAPON_BASES.find(x => x.slot === slot));
        it.base = b.id; it.model = b.model; it.baseName = pick(b.names); it.clsList = b.cls;
        if (b.dmg) { it.dmg = Math.round(M.weaponDmg(ilvl) * b.dmg * R.mult); it.crit = b.crit || 0.1; }
        if (b.armor) it.armor = Math.round(M.armorBudget(ilvl) * 0.16 * b.armor * R.mult);
        it.icon = slot === 'offhand' ? (b.armor ? '🛡️' : (b.id === 'tome' ? '📕' : (b.id === 'offhammer' ? '🔨' : '🗡️'))) : ({ bow: '🏹', darkbow: '🏹', staff: '🪄', scythe: '🌙', spear: '🔱', axe: '🪓', maul: '🔨' }[b.id] || '⚔️');
      } else {
        const base = M.ARMOR_BASES.find(a => a.slot === slot);
        const type = (slot === 'neck' || slot === 'ring') ? 'any' : (M.CLASS_ARMOR[cls] || 'leather');
        it.armorType = type;
        it.baseName = base.names[type] || base.names.any;
        it.clsList = type === 'any' ? Object.keys(HERO_CLASSES) : Object.keys(M.CLASS_ARMOR).filter(c => M.CLASS_ARMOR[c] === type);
        if (base.armor) it.armor = Math.round(M.armorBudget(ilvl) * (base.armor / 5.7) * M.ARMOR_TYPE_MULT[type] * R.mult);
        it.icon = SLOT[slot].icon;
      }
      let nAff = R.affixes + ((slot === 'neck' || slot === 'ring') ? 1 : 0);
      const pool = M.AFFIXES.slice();
      while (nAff-- > 0 && pool.length) {
        const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
        let v = a.roll(ilvl);
        if (a.id === 'vit') v = Math.round(v * R.mult);
        else v = Math.max(1, Math.round(v * (0.8 + R.idx * 0.12)));
        it.affixes[a.id] = v;
      }
      const pre = pick(M.PREFIXES[rarity]);
      it.name = `${pre} ${it.baseName}${R.idx >= 2 ? ' ' + pick(M.SUFFIXES) : ''}`;
      it.value = Math.round((6 + ilvl * 3) * (1 + R.idx * R.idx * 0.8));
      return it;
    },

    itemScore(it) {
      if (!it) return 0;
      const a = it.affixes || {};
      return (it.dmg || 0) * 1.0 + (it.armor || 0) * 0.7 + (a.vit || 0) * 0.22 + (a.power || 0) * 9 + (a.crit || 0) * 8 + (a.critdmg || 0) * 2.2 +
        (a.haste || 0) * 7 + (a.leech || 0) * 11 + (a.speed || 0) * 4 + (a.armorpct || 0) * 3 + (it.temper || 0) * (it.dmg || 0) * 0.06;
    },

    itemIconFile(it) { return itemIconFile(it); },
    lootIcon(it) { return iconSrc(itemIconFile(it)); },

    canEquip(it) {
      if (!it) return false;
      if (this.player.level < it.req) return false;
      return !it.clsList || it.clsList.includes(this.player.classId);
    },

    isUpgrade(it) {
      if (!this.canEquip(it)) return false;
      return this.itemScore(it) > this.itemScore(this.mmoState.equip[it.slot]) * 1.001;
    },

    itemTooltipHtml(it, compare = true) {
      if (!it) return '';
      const R = RAR[it.rarity];
      const equipped = this.mmoState.equip[it.slot];
      const cur = compare && equipped && equipped.uid !== it.uid ? equipped : null;
      const lines = [];
      const title = item => esc(item.name) + (item.temper ? ' +' + item.temper : '');
      const power = item => this.itemScore(item);
      const damage = item => Math.round((item.dmg || 0) * (1 + (item.temper || 0) * .06));
      const fmt = v => Number(v.toFixed(2));
      const row = (name, value, prior, suffix = '') => {
        const delta = fmt(value - prior);
        const change = cur && delta ? `<em class="${delta > 0 ? 'gain' : 'loss'}">${delta > 0 ? '+' : ''}${delta}${suffix}</em>` : '';
        lines.push(`<div class="gear-stat"><span>${name}</span><b>${fmt(value)}${suffix}</b>${change}</div>`);
      };
      lines.push(`<div class="gear-title" style="color:${R.color}"><img width="38" height="38" src="${iconSrc(itemIconFile(it))}" alt=""><div>${title(it)}<small>${R.name} · ${SLOT[it.slot].name}${it.armorType && it.armorType !== 'any' ? ' · ' + esc(it.armorType) : ''} · iLvl ${it.ilvl}</small></div></div>`);
      if (cur) lines.push(`<div class="gear-vs">Compared with <b>${title(cur)}</b></div>`);
      else if (equipped?.uid === it.uid) lines.push('<div class="gear-vs">Equipped</div>');
      row('Item power', power(it), cur ? power(cur) : 0);
      if (it.dmg || cur?.dmg) {
        row('Weapon damage', damage(it), cur ? damage(cur) : 0);
        row('Base critical chance', (it.crit || 0)*100, (cur?.crit || 0)*100, '%');
      }
      if (it.armor || cur?.armor) row('Armor', it.armor || 0, cur?.armor || 0);
      for (const a of M.AFFIXES) {
        const v = it.affixes?.[a.id] || 0, old = cur?.affixes?.[a.id] || 0;
        if (!v && !old) continue;
        const label = a.label(v || old);
        row(esc(label.replace(/[+]?[-0-9.,]+%?/, '').trim()), v, old, label.includes('%') ? '%' : '');
      }
      if (it.clsList && !it.clsList.includes(this.player.classId))
        lines.push(`<div class="loss">For ${it.clsList.map(c => HERO_CLASSES[c].title).join(', ')}</div>`);
      lines.push(`<div class="gear-foot"><span class="${this.player.level < it.req ? 'loss' : ''}">Requires level ${it.req}</span><b>${it.value} gold</b></div>`);
      return lines.join('');
    },

    equipItem(uidStr) {
      const st = this.mmoState;
      const idx = st.bag.findIndex(i => i.uid === uidStr);
      if (idx < 0) return;
      const it = st.bag[idx];
      if (!this.canEquip(it)) { this.showLootToast('❌ You cannot equip that yet.'); return; }
      const prev = st.equip[it.slot];
      st.bag.splice(idx, 1);
      if (prev) st.bag.push(prev);
      st.equip[it.slot] = it;
      this.applyEquipmentVisuals();
      this.recalcPlayerStats(false);
      if (this.audio.playEquip) this.audio.playEquip(it.slot);
      else this.audio.playLootChime();
      if (document.getElementById('inventory-modal')?.classList.contains('active')) this.renderInventoryModal();
      this.broadcastPlayerState(true);
      this.saveMMOState();
    },

    unequipItem(slot) {
      const st = this.mmoState;
      const it = st.equip[slot];
      if (!it || slot === 'weapon') return;
      if (st.bag.length >= M.BAG_SIZE) { this.showLootToast('🎒 Bag is full!'); return; }
      delete st.equip[slot];
      st.bag.push(it);
      this.applyEquipmentVisuals();
      this.recalcPlayerStats(false);
      this.renderInventoryModal();
      this.saveMMOState();
    },

    applyEquipmentVisuals() {
      const eq = this.mmoState ? this.mmoState.equip : {};
      const p = this.player;
      if (eq.weapon) p.weaponId = eq.weapon.model;
      p.offhandId = eq.offhand ? (eq.offhand.model || '') : '';
      if (p.unlockedWeapons) { if (p.weaponId) p.unlockedWeapons.add(p.weaponId); if (p.offhandId) p.unlockedWeapons.add(p.offhandId); }
      p._trailHolder = null; p._trailHolderAt = 0; p._prevTipPos = null;
      if (p.meshRoot && this.attachWeaponsToEntity) this.attachWeaponsToEntity(p);
    },

    pickupItem(it) {
      const st = this.mmoState;
      if (st.bag.length >= M.BAG_SIZE) {
        const now = performance.now();
        if (now - (this._bagFullToast || 0) > 4000) {
          this._bagFullToast = now;
          this.showLootToast('🎒 Bag full! Move spare gear to your loot sack [I].');
        }
        return false;
      }
      st.bag.push(it);
      const R = RAR[it.rarity];
      const up = this.isUpgrade(it);
      if (!this._cvS && !this.holdEpisodeNotices?.()) this.spawnFloatingText(this.player.pos, `${it.name}${up ? ' ▲' : ''}`, R.color, R.idx >= 3 ? 20 : 16);
      this.showLootToast(`${it.icon || '🎁'} Looted [${it.name}] — ${R.name} ${SLOT[it.slot].name} (iLvl ${it.ilvl})${up ? ' ▲ UPGRADE' : ''}`);
      if (R.idx >= 3) {
        this.addChatMessage(this.player.name, `🌟 Looted ${R.name.toUpperCase()} [${it.name}]!`, 'sys-loot');
        if (this.audio.buffers?.fs_loot_relic) this.audio.playPickup('item', R.idx);
        else this.audio.playSpell('ult');
      }
      if (document.getElementById('inventory-modal')?.classList.contains('active')) this.renderInventoryModal();
      this.saveMMOState();
      return true;
    },

    // Personal loot: each hero rolls their own drops
    rollMobLoot(mob) {
      const p = this.player;
      if (Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) > (mob.isBoss ? 110 : 75)) return;
      const L = mob.level || 1;
      const drops = [];
      if (mob.isWorldBoss) {
        drops.push(this.generateItem({ ilvl: L + 1, minRarity: 'epic', rarity: Math.random() < 0.08 ? 'mythic' : (Math.random() < 0.3 ? 'legendary' : 'epic') }));
        drops.push(this.generateItem({ ilvl: L + 1, minRarity: 'rare' }));
        drops.push(this.generateItem({ ilvl: L + 1, minRarity: 'rare', cls: p.classId }));
      } else if (mob.isBoss) {
        drops.push(this.generateItem({ ilvl: L, cls: p.classId, minRarity: 'rare', rarity: Math.random() < 0.06 ? 'legendary' : (Math.random() < 0.35 ? 'epic' : 'rare') }));
        drops.push(this.generateItem({ ilvl: L, minRarity: 'uncommon' }));
        if (Math.random() < 0.5) drops.push(this.generateItem({ ilvl: L, minRarity: 'uncommon' }));
      } else if (mob.isElite) {
        drops.push(this.generateItem({ ilvl: L, minRarity: 'uncommon', rarity: this.rollRarity(1.2) }));
        if (Math.random() < 0.35) drops.push(this.generateItem({ ilvl: L }));
      } else if (!mob.isAdd && Math.random() < 0.2) {
        drops.push(this.generateItem({ ilvl: L }));
      }
      const gold = Math.round((2 + L * 1.6) * (mob.isWorldBoss ? 30 : (mob.isBoss ? 12 : (mob.isElite ? 4 : 1))) * (0.7 + Math.random() * 0.6));
      const trophy = Math.random() < 0.05 ? TROPHY_CATALOG[0] : null;
      drops.forEach((it, i) => this.spawnItemDrop(mob.pos, it, i === 0 ? gold : 0, null));
      if (!drops.length) this.spawnItemDrop(mob.pos, null, gold, trophy);
      else if (trophy) this.spawnItemDrop(mob.pos, null, 0, trophy);
    },

    spawnItemDrop(pos, item, gold, trophy) {
      const group = new THREE.Group();
      group.position.copy(pos);
      group.position.y = 0;
      group.position.x += (Math.random() - 0.5) * 2.2;
      group.position.z += (Math.random() - 0.5) * 2.2;
      const color = item ? new THREE.Color(RAR[item.rarity].color).getHex() : (trophy ? 0x2ee68a : 0xf3c86b);
      const tall = item ? 1.6 + RAR[item.rarity].idx * 0.7 : 1.2;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.26, tall, 10),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      beam.position.y = tall / 2;
      group.add(beam);
      const orb = new THREE.Mesh(
        item ? new THREE.OctahedronGeometry(0.3, 0) : new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4 })
      );
      orb.position.y = 0.45;
      group.add(orb);
      this.scene.add(group);
      this.lootDrops.push({ group, pos: group.position, isWeapon: false, weapon: null, trophy, item, gold, shards: 0 });
    },

    // Legacy chests/destructibles still call this
    spawnLootDrop(pos, guaranteedWeapon = false, isBossDrop = false) {
      const L = Math.max(1, this.player.level);
      const item = (guaranteedWeapon || Math.random() < 0.4) ? this.generateItem({ ilvl: L, minRarity: guaranteedWeapon ? 'uncommon' : null }) : null;
      this.spawnItemDrop(pos, item, Math.round(5 + L * 2), null);
    },

    // =========================================================================
    // QUESTS
    // =========================================================================
    questState(id) {
      return this.mmoState.quests[id] || null;
    },

    questStatus(q) {
      const s = this.questState(q.id);
      if (s) return s.s; // active | ready | done
      // unlock rules: tier N needs 2 completed quests of tier N-1 in the zone (tier 4: both tier-3 bounties etc.)
      const zoneQ = this.questDefs.filter(x => x.zone === q.zone);
      if (q.tier === 0) return 'available';
      const prev = zoneQ.filter(x => x.tier === q.tier - 1);
      const doneN = prev.filter(x => (this.questState(x.id) || {}).s === 'done').length;
      const need = q.tier >= 4 ? prev.length : Math.min(2, prev.length);
      return doneN >= need ? 'available' : 'locked';
    },

    // Story landmarks and private named kills may happen before a quest unlocks.
    // Store proof with the episode, leaving tier, level and turn-in rules intact.
    episodeCredit(zone, kind, target) {
      const ep = zone === 'meadows' ? this.mmoState.opening?.mq : this.mmoState.ww;
      if (!ep || !this.questDefs) return;
      const q = this.questDefs.find(q => q.zone === zone && q.kind === kind && q.count === 1 &&
        (kind === 'explore' ? q.site === target : q.target === target));
      if (!q) return;
      const s = this.questState(q.id);
      if (s) {
        if (s.s === 'active') this.advanceQuest(q, 1);
        return;
      }
      (ep.credit || (ep.credit = {}))[q.id] = true;
      this.saveMMOState();
    },
    activateQuest(q) {
      this.mmoState.quests[q.id] = { s: 'active', n: 0 };
      const ep = q.zone === 'meadows' ? this.mmoState.opening?.mq :
        q.zone === 'whisperwood' ? this.mmoState.ww : null;
      if (ep?.credit?.[q.id] || (q.kind === 'boss' && this.mmoState.chapterWins?.[q.zone])) this.advanceQuest(q, 1);
    },

    acceptMMOQuest(id) {
      const q = this.questById[id];
      if (!q || this.questStatus(q) !== 'available') return;
      if (this.player.level < q.minLevel) { this.showLootToast(`Requires level ${q.minLevel}`); return; }
      this._trackedQuestId = id;
      this.mmoState.trackedQuestId = id;
      this.audio.playSample('ui_open', 1.1, 0.35);
      this.addChatMessage('Quest', `📜 Accepted: ${q.title}`, 'sys-loot');
      this.activateQuest(q);
      this.saveMMOState();
      this.renderQuestGiver();
      this.updateStoryTrackerUI();
    },

    abandonMMOQuest(id) {
      delete this.mmoState.quests[id];
      if (this._trackedQuestId === id) {
        this._trackedQuestId = null;
        if (this.mmoState) this.mmoState.trackedQuestId = null;
      }
      if (this._autoRun && this._autoRun.target && this._autoRun.target.questId === id && this.stopAutoRun) this.stopAutoRun();
      this.saveMMOState();
      this.renderQuestLog();
      this.updateStoryTrackerUI();
    },

    advanceQuest(q, by = 1, note) {
      const s = this.questState(q.id);
      if (!s || s.s !== 'active') return;
      s.n = Math.min(q.count, (s.n || 0) + by);
      if (note) this.showLootToast(note);
      if (s.n >= q.count) {
        s.s = 'ready';
        if (q.kind === 'explore' && q.zone !== 'meadows' && !(q.zone === 'whisperwood' && this.mmoState.ww?.s !== 'skip')) this.storyDiscovery?.(q);
        if (q.zone === 'catacombs' && q.kind === 'elite' && q.target === 'Skullwraith Morvane') {
          this.storyCliffhanger?.('The last roll call', `Morvane reads the final names. “Archon Malakor. Lady Seraph. ${this.player.name}.” Your name is still wet.`);
        }
        if (this.audio.playQuest) this.audio.playQuest('complete');
        else this.audio.playLootChime();
        this.showLootToast(`✅ Quest complete: ${q.title} — return to ${q.kind === 'travel' ? M.QUEST_GIVERS[q.target].name : q.giver}`);
        this.addChatMessage('Quest', `✅ ${q.title} complete! Turn in to ${q.kind === 'travel' ? M.QUEST_GIVERS[q.target].name : q.giver}.`, 'sys-loot');
      }
      this.saveMMOState();
      this.updateStoryTrackerUI();
    },

    questOnKill(mob) {
      this.questDefs.forEach((q) => {
        const s = this.questState(q.id);
        if (!s || s.s !== 'active') return;
        if (q.kind === 'kill' && mob.typeKey === q.target && !mob.isElite && !mob.isBoss) this.advanceQuest(q, 1);
        else if (q.kind === 'elite' && mob.isElite && mob.name.includes(q.target)) this.advanceQuest(q, 1);
        else if (q.kind === 'boss' && mob.isBoss && (mob.bossDef?.storyName || mob.name) === q.target) this.advanceQuest(q, 1);
        else if (q.kind === 'collect' && mob.typeKey === q.target && Math.random() < q.chance) {
          this.advanceQuest(q, 1, `📦 ${q.item} (${Math.min(q.count, s.n + 1)}/${q.count})`);
        }
      });
    },

    questOnExplore() { /* zone discovery hook (travel quests complete when you talk to the next giver) */ },

    updateQuestExplore() {
      if (!this.questDefs || !this.worldGen) return;
      const p = this.player.pos;
      this.questDefs.forEach((q) => {
        if (q.kind !== 'explore') return;
        const s = this.questState(q.id);
        if (!s || s.s !== 'active') return;
        const z = this.worldGen.zoneById[q.zone];
        // Episode encounters advance their own site quests. Never save a
        // temporary quest state while another discovery autosaves.
        if (this.wwHoldsSite && this.wwHoldsSite(q)) return;
        const site = z.sites[q.site];
        if (site && Math.hypot(p.x - site[0], p.z - site[1]) < 18) this.advanceQuest(q, 1, `🧭 Discovered ${M.EXPLORE_SITES[q.zone][q.site]}`);
      });
      // travel quests: arriving at the next outpost readies them
      this.questDefs.forEach((q) => {
        if (q.kind !== 'travel') return;
        const s = this.questState(q.id);
        if (!s || s.s !== 'active') return;
        const z = this.worldGen.zoneById[q.target];
        if (Math.hypot(p.x - z.outpost[0], p.z - z.outpost[1]) < 30) this.advanceQuest(q, 1);
      });
    },

    turnInMMOQuest(id) {
      const q = this.questById[id];
      const s = this.questState(id);
      if (!q || !s || s.s !== 'ready') return;
      s.s = 'done';
      if (this._trackedQuestId === id) {
        this._trackedQuestId = null;
        if (this.mmoState) this.mmoState.trackedQuestId = null;
      }
      if (this._autoRun && this._autoRun.target && this._autoRun.target.questId === id && this.stopAutoRun) this.stopAutoRun();
      this.player.gold += q.gold;
      this.gainXP(q.xp, false);
      let rewardTxt = `+${q.xp} XP, +${q.gold} 🪙`;
      if (q.reward) {
        const it = this.generateItem({ ilvl: q.level + 1, cls: this.player.classId, minRarity: q.reward, rarity: q.reward });
        if (this.pickupItem(it)) rewardTxt += `, [${it.name}]`;
      }
      if (q.kind === 'boss') this.player.shards += 5;
      if (this.audio.buffers?.fs_loot_relic) this.audio.playLootChime();
      else this.audio.playSpell('ult');
      this.spawnVFXFlipbook('eldenring', this.player.pos, 4.2, 0.7, 0xffd56b);
      this.addChatMessage('Quest', `🏅 Turned in ${q.title}: ${rewardTxt}`, 'sys-loot');
      this.saveMMOState();
      if (document.getElementById('mmo-quest-modal')?.classList.contains('active')) this.renderQuestGiver();
      this.updateStoryTrackerUI();
    },

    openQuestGiver(zoneId) {
      this._qgZone = zoneId;
      document.getElementById('cr-wb-card')?.remove();
      // arriving at a new giver completes travel quests that point here
      this.questDefs.forEach((q) => {
        if (q.kind === 'travel' && q.target === zoneId) {
          const s = this.questState(q.id);
          if (s && s.s === 'active') { s.n = 1; s.s = 'ready'; }
        }
      });
      this.openModal('mmo-quest-modal');
      this._questView = 'giver';
      this.renderQuestGiver();
      if (zoneId === 'citadel') this.audio.playVoice('lyra_greet', 2);
    },

    openQuestLog() {
      document.getElementById('cr-wb-card')?.remove();
      this._questView = 'log';
      this.openModal('mmo-quest-modal');
      this.renderQuestLog();
    },

    questProgressText(q) {
      const s = this.questState(q.id);
      const n = s ? s.n : 0;
      if (this._autoRun?.waiting && this._autoRun.target.questId === q.id)
        return `Waiting for ${q.fieldTarget || q.target} · Move to cancel`;
      if (q.kind === 'kill') return `Hunt · ${q.targetName}  ${n}/${q.count}`;
      if (q.kind === 'collect') return `${q.item}  ${n}/${q.count} · From ${q.targetName}`;
      if (q.kind === 'elite' || q.kind === 'boss') return `Defeat ${q.target === 'MALAKOR' ? 'Malakor' : (q.fieldTarget || q.target)}  ${n}/1`;
      if (q.kind === 'explore') return `Explore · ${M.EXPLORE_SITES[q.zone][q.site]}  ${n}/1`;
      if (q.kind === 'travel') return `Report to ${M.QUEST_GIVERS[q.target].name}`;
      return '';
    },

    questCard(q, mode) {
      const st = this.questStatus(q), board = mode === 'giver';
      const turnIn = q.kind === 'travel' ? M.QUEST_GIVERS[q.target].name : q.giver;
      const label = {kill:'Hunt', collect:'Supply', explore:'Discovery', elite:'Bounty', boss:'Zone boss', travel:'Passage'}[q.kind];
      const button = (fn, text, cls = '') => `<button type="button" class="jq-action ${cls}" onclick="window.game.${fn}('${q.id}')">${text}</button>`;
      let actions;
      if (board && st === 'available') {
        actions = this.player.level >= q.minLevel ? button('acceptMMOQuest','Accept') : `<small>Requires Lv ${q.minLevel}</small>`;
      } else if (board && st === 'ready' && this._qgZone === (q.kind === 'travel' ? q.target : q.zone)) {
        actions = button('turnInMMOQuest','Turn in');
      } else {
        actions = button('onTrackerQuestClick',this._autoRun?.target?.questId === q.id ? 'Stop' : 'Guide me');
        if (!board && st !== 'ready') actions += button('abandonMMOQuest','Abandon','minor');
      }
      const objective = st === 'ready' ? `Report to ${turnIn}` : this.questProgressText(q);
      const reward = `${q.xp} XP · ${q.gold} gold${q.reward ? ' · '+RAR[q.reward].name+' gear' : ''}${q.kind === 'boss' ? ' · 5 shards' : ''}`;
      return `<article class="mmo-quest-card ${st}" data-quest="${q.id}">
        <div class="jq-copy">
          <div class="jq-meta">${st === 'ready' ? 'Ready · ' : ''}${q.tier < 4 ? 'Step '+(q.tier+1)+' · ' : ''}${label} · Lv ${q.level}${board ? '' : ' · '+esc(this.worldGen.zoneById[q.zone].name)}</div>
          <h3>${esc(q.title)}</h3>
          <p>${esc(q.text)}</p>
          <strong>${esc(objective)}</strong>
          <small>${esc(reward)}</small>
        </div><div class="jq-actions">${actions}</div></article>`;
    },

    renderQuestGiver() {
      if (this._questView !== 'giver') { this.renderQuestLog(); return; }
      const zid = this._qgZone;
      const z = this.worldGen.zoneById[zid];
      const head = document.getElementById('mmo-quest-title');
      const sub = document.getElementById('mmo-quest-sub');
      const body = document.getElementById('mmo-quest-body');
      if (!body) return;
      head.textContent = `${M.QUEST_GIVERS[zid].name}`;
      sub.textContent = `${z.name} · Levels ${z.lv[0]}–${z.lv[1]}`;
      const qs = this.questDefs.filter(q => q.zone === zid);
      const incoming = this.questDefs.filter(q => q.kind === 'travel' && q.target === zid && (this.questState(q.id) || {}).s === 'ready');
      const ready = incoming.concat(qs.filter(q => this.questStatus(q) === 'ready' && q.kind !== 'travel'));
      const recommended = this.journeyPlan()?.id;
      const avail = qs.filter(q => this.questStatus(q) === 'available')
        .sort((a,b) => Number(b.id === recommended) - Number(a.id === recommended) || b.tier - a.tier);
      const active = qs.filter(q => this.questStatus(q) === 'active' || (q.kind === 'travel' && this.questStatus(q) === 'ready'));
      const done = qs.filter(q => this.questStatus(q) === 'done').length;
      const locked = qs.filter(q => this.questStatus(q) === 'locked').length;
      const sec = (t, list) => list.length ? `<div class="mmo-quest-sec">${t}</div>${list.map(q => this.questCard(q, 'giver')).join('')}` : '';
      body.innerHTML = `
        <div class="jq-brief">${esc(this.journeyBrief(zid))}</div>
        ${this.journeyBoard(zid)}
        ${sec('Ready to turn in', ready)}
        ${sec('Available', avail)}
        ${sec('In progress', active)}
        <div style="font-size:11px;color:var(--text-muted);margin-top:10px;">Completed ${done}/${qs.length} quests here${locked ? ` • ${locked} more unlock as you finish these` : ''}.</div>`;
    },

    renderQuestLog() {
      const head = document.getElementById('mmo-quest-title');
      const sub = document.getElementById('mmo-quest-sub');
      const body = document.getElementById('mmo-quest-body');
      if (!body) return;
      head.textContent = 'Quest log';
      const active = this.questDefs.filter(q => ['active', 'ready'].includes(this.questStatus(q)));
      const doneN = this.questDefs.filter(q => this.questStatus(q) === 'done').length;
      sub.textContent = `${active.length} active • ${doneN}/${this.questDefs.length} completed across the realm`;
      body.innerHTML = this.journeyLog() + (active.length
        ? active.map(q => this.questCard(q, 'log')).join('')
        : '<div class="jq-brief">No active contracts. Visit an outpost to take a quest.</div>');
    },

    // Town side quests (Blacksmith Kaelen & Lorekeeper Aldous) unified into tracker + map
    getTownSideQuests() {
      const out = [];
      const wg = this.worldGen, qs = this.quests, p = this.player;
      if (!wg || !qs || !p) return out;
      const bq = qs.catacombBounty;
      if (bq && (bq.state === 'active' || bq.state === 'ready')) {
        const ready = bq.state === 'ready';
        const minLv = this.bountyMinLevel ? this.bountyMinLevel() : Math.max(1, (p.level || 1) - 3);
        let x = -7.5, z = 8, campX = -7.5, campZ = 8;
        if (!ready) {
          let bestCamp = null, bc = Infinity;
          const now = Date.now();
          wg.camps.forEach((c) => {
            if (!c.mob || c.level < minLv) return;
            const d = (c.x - p.pos.x) ** 2 + (c.z - p.pos.z) ** 2;
            if (d < bc && hasQuestSpawn(this, c, d, now)) { bc = d; bestCamp = c; }
          });
          if (bestCamp) { campX = bestCamp.x; campZ = bestCamp.z; x = campX; z = campZ; }
          let bestMob = null, bm = Infinity;
          (this.monsters || []).forEach((m) => {
            if (m.dead || m.isBoss || (m.level || 1) < minLv) return;
            const d = (m.pos.x - p.pos.x) ** 2 + (m.pos.z - p.pos.z) ** 2;
            if (d < bm) { bm = d; bestMob = m; }
          });
          if (bestMob) { x = bestMob.pos.x; z = bestMob.pos.z; }
        }
        out.push({
          id: 'town:catacombBounty', key: 'catacombBounty', isTown: true,
          title: `Forge Bounty (Lv ${minLv}+)`, giver: 'Grand Blacksmith Kaelen',
          status: ready ? 'ready' : 'active', kind: 'kill', level: minLv,
          progress: ready ? 'Return to Blacksmith Kaelen' : `Lv ${minLv}+ slain: ${bq.kills}/${bq.target}`,
          x, z, campX, campZ, areaRadius: ready ? 0 : 65,
          zoneId: ready ? 'meadows' : 'meadows', zoneName: 'Ashenvale Realm',
          action: ready ? 'npc' : 'combat', claimable: ready
        });
      }
      const aq = qs.archonBoss;
      if (aq && (aq.state === 'active' || aq.state === 'ready')) {
        const ready = aq.state === 'ready';
        const fz = wg.zones.find(zz => zz.boss && zz.boss.isFinal) || wg.zones[wg.zones.length - 1];
        let x = -4.5, z = 13.5, campX = -4.5, campZ = 13.5;
        if (!ready && fz) {
          const bp = this.bossMapPos ? this.bossMapPos(fz, false) : null;
          x = bp ? bp.x : fz.bossPos[0];
          z = bp ? bp.z : fz.bossPos[1];
          campX = x; campZ = z;
        }
        out.push({
          id: 'town:archonBoss', key: 'archonBoss', isTown: true,
          title: 'Vanquish Archon Malakor', giver: 'Lorekeeper Aldous',
          status: ready ? 'ready' : 'active', kind: 'boss', level: fz ? fz.boss.lv : 50,
          progress: ready ? 'Return to Lorekeeper Aldous' : `Malakor defeated: ${aq.kills}/1`,
          x, z, campX, campZ, areaRadius: ready ? 0 : 40,
          zoneId: ready ? 'meadows' : (fz ? fz.id : 'citadel'), zoneName: ready ? 'Ashenvale Bastion' : (fz ? fz.name : 'Chrono Citadel'),
          action: ready ? 'npc' : 'combat', claimable: false
        });
      }
      return out;
    },

    // A repeatable, local task only while the chapter has no playable
    // contract. Reuse camp availability, pathfinding and the Go/Stop button.
    patrolObjective(zone,gate) {
      const w=this.worldGen, p=this.player;
      if (!w || !p || p.level>=gate || !w.zoneById[zone]) return null;
      const id='story:patrol:'+zone+':'+gate;
      const now=Date.now(), saved=this.mmoState.patrol;
      const count=saved?.id===id ? saved.count : 0;
      const cached=this._patrolTarget;
      if (cached?.id===id && cached.count===count && now>=cached.at && now-cached.at<700 &&
          Math.abs(p.pos.x-cached.px)+Math.abs(p.pos.z-cached.pz)<12) return cached;
      let best=null, score=Infinity;
      for (const c of w.camps) {
        if (!c.mob || c.elite || c.boss || w.zones[c.zone]?.id!==zone) continue;
        const d=(p.pos.x-c.x)**2+(p.pos.z-c.z)**2;
        const cost=d+Math.max(0,c.level-p.level-1)*2500;
        if (cost>=score || !hasQuestSpawn(this,c,d,now)) continue;
        score=cost; best=c;
      }
      if (!best) return null;
      const target=this.monsters.find(m=>!m.dead && m.campId===best.id);
      return this._patrolTarget={id,at:now,count,px:p.pos.x,pz:p.pos.z,
        x:target?.pos.x??best.x,z:target?.pos.z??best.z,zoneId:zone,
        title:best.mob.name+' patrol',action:'combat',kind:'kill',status:'active',
        progress:'Patrol '+w.zoneById[zone].name+' · Defeat camp foes '+count+'/5 · +1 shard · Lv '+gate};
    },

    getQuestObjective(qOrId) {
      if (typeof qOrId==='string' && qOrId.startsWith('story:patrol:')) {
        const [, ,zone,gate]=qOrId.split(':');
        return this.patrolObjective(zone,Number(gate));
      }
      if (qOrId === 'story:forest') return this.journeyForestTarget();
      if (qOrId === 'story:watch') return this.watchObjective();
      if (!qOrId || !this.worldGen || !this.player) return null;
      const wg = this.worldGen, p = this.player;
      if (typeof qOrId === 'string' && qOrId.startsWith('town:')) {
        return this.getTownSideQuests().find(t => t.id === qOrId) || null;
      }
      const q = typeof qOrId === 'string' ? (this.questById && this.questById[qOrId]) : qOrId;
      if (!q) return null;
      const st = this.questStatus(q);
      if (st === 'done' || st === 'locked') return null;
      const onward = q.kind === 'travel' && st !== 'available';
      if (st === 'ready' || st === 'available' || onward) {
        // Once accepted, keep the destination NPC through the arrival/turn-in refresh.
        const targetZid = onward ? q.target : q.zone;
        const z = wg.zoneById[targetZid];
        if (!z) return null;
        const pos = z.id === 'meadows' ? [4.5, 15.5] : [z.outpost[0] - 3, z.outpost[1] + 2];
        const giver = onward
          ? ((M.QUEST_GIVERS[q.target] && M.QUEST_GIVERS[q.target].name) || 'Quest Giver')
          : q.giver;
        return {
          id: q.id, x: pos[0], z: pos[1], campX: pos[0], campZ: pos[1], areaRadius: 0,
          title: st === 'available' ? `Talk: ${giver}` : q.title,
          progress: onward ? `Report to ${giver}` : st === 'ready' ? `Return to ${giver}` : `Accept ${q.title} in ${z.name}`,
          zoneId: z.id, zoneName: z.name, kind: q.kind, status: st, giver,
          level: q.level, action: 'npc',
          claimable: st === 'ready' && q.kind !== 'boss' && q.kind !== 'travel'
        };
      }
      // active quest
      const z = wg.zoneById[q.zone];
      if (!z) return null;
      let x = null, zPos = null, campX = null, campZ = null, areaRadius = 0;
      if (q.kind === 'explore') {
        const site = z.sites && z.sites[q.site];
        if (site) { x = campX = site[0]; zPos = campZ = site[1]; areaRadius = 24; }
      } else if (q.kind === 'boss' || q.kind === 'elite') {
        const boss = q.kind === 'boss', c = questCamp(wg, q.target);
        const bp = boss && this.bossMapPos?.(z, false);
        const sight = bp || c;
        if (!sight) return null;
        x = campX = sight.x; zPos = campZ = sight.z;
        areaRadius = bp?.r || (boss ? 36 : 32);
        if (c) {
          const live = this.monsters?.find(m => !m.dead && m.campId === c.id && (boss ? m.isBoss : m.isElite));
          // A sighting can be older than the time it takes the boss to leave
          // spawn range. Keep the map circle; follow the trail on approach.
          const inSearch = bp?.r && (Math.hypot(p.pos.x - x, p.pos.z - zPos) <= bp.r ||
            Math.hypot(p.pos.x - c.x, p.pos.z - c.z) <= bp.r);
          if (live) { x = live.pos.x; zPos = live.pos.z; }
          else if (inSearch) { x = c.x; zPos = c.z; }
          // A named encounter has no second camp. Stop outside the 30 m
          // exclusion radius if the player already killed it before accepting.
          const slot = this.campState?.get(c.id)?.slots[0];
          if (!live && slot?.spawnedOnce && !slot.alive) {
            const dx = p.pos.x - c.x, dz = p.pos.z - c.z;
            if (!this.campSlotReady(c, slot, dx*dx + dz*dz, Date.now())) {
              const a = Math.atan2(dz, dx);
              for (let i = 0; i < 8; i++) {
                const theta = a + i * Math.PI / 4;
                x = c.x + Math.cos(theta) * 42; zPos = c.z + Math.sin(theta) * 42;
                if (!wg.blockedAt(x, zPos)) break;
              }
              return {id:q.id, x, z:zPos, campX, campZ, areaRadius, title:q.title, action:'respawn',
                zoneId:z.id, zoneName:z.name, status:st, kind:q.kind, giver:q.giver, level:q.level,
                progress:'Waiting for ' + (q.fieldTarget || q.target) + ' · Stay 30 m away'};
            }
          }
        }
      } else if (q.kind === 'kill' || q.kind === 'collect') {
        let bestCamp = null, bc = Infinity;
        const now = Date.now();
        const camps = wg.campsByMob ? wg.campsByMob.get(q.target) || [] : wg.camps;
        camps.forEach((c) => {
          if (!c.mob || c.mob.type !== q.target || c.elite) return;
          const sameZoneBonus = wg.zones[c.zone] && wg.zones[c.zone].id === q.zone ? 0 : 1e8;
          const distanceSq = (c.x - p.pos.x) ** 2 + (c.z - p.pos.z) ** 2;
          const d = sameZoneBonus + distanceSq;
          if (d >= bc) return;
          if (!hasQuestSpawn(this, c, distanceSq, now)) return;
          bc = d; bestCamp = c;
        });
        if (bestCamp) { campX = bestCamp.x; campZ = bestCamp.z; x = campX; zPos = campZ; areaRadius = 56; }
        let bestMob = null, bm = Infinity;
        (this.monsters || []).forEach((m) => {
          if (m.dead || m.typeKey !== q.target || m.isBoss || m.isElite) return;
          const d = (m.pos.x - p.pos.x) ** 2 + (m.pos.z - p.pos.z) ** 2;
          if (d < bm) { bm = d; bestMob = m; }
        });
        if (bestMob && (bm < W.activateRadius ** 2 || bm < bc)) {
          x = bestMob.pos.x; zPos = bestMob.pos.z;
          campX = bestMob.homePos?.x ?? x; campZ = bestMob.homePos?.z ?? zPos;
        }
      }
      if (x == null || zPos == null) return null;
      return {
        id: q.id, x, z: zPos, campX, campZ, areaRadius,
        title: q.title, progress: this.questProgressText(q),
        zoneId: z.id, zoneName: z.name, kind: q.kind, status: 'active', giver: q.giver,
        level: q.level, action: q.kind === 'explore' ? 'explore' : 'combat', claimable: false
      };
    },

    watchObjective() {
      const road = this._mq?.road;
      if (road?.target && this.mqWatchPending?.()) {
        return {id:'story:watch', title:road.book ? 'Field ledger' : 'Meadow Watch', progress:road.label || 'Follow the golden spores',
          status:'active', zoneId:'meadows', x:road.target.x, z:road.target.z,
          action:this.mmoState.opening.mq.watch === 'ambush' ? 'combat' : 'explore'};
      }
      return null;
    },
    getTrackedObjective() {
      if (!this.worldGen || !this.player || !this.questDefs) return null;
      const story=this.watchObjective();
      if (story) return story;
      const pinnedId = this._trackedQuestId || (this.mmoState && this.mmoState.trackedQuestId);
      if (pinnedId) {
        const pinned = this.getQuestObjective(pinnedId);
        if (pinned && (pinned.status === 'active' || pinned.status === 'ready' || (pinned.status === 'available' && this.player.level >= ((this.questById[pinnedId] || {}).minLevel || 1)))) {
          return pinned;
        }
      }
      const townQs = this.getTownSideQuests();
      const readyDef = this.questDefs.find(q => this.questStatus(q) === 'ready');
      if (readyDef) return this.getQuestObjective(readyDef);
      const readyTown = townQs.find(t => t.status === 'ready');
      if (readyTown) return readyTown;
      const activeDef = this.questDefs.find(q => this.questStatus(q) === 'active');
      if (activeDef) return this.getQuestObjective(activeDef);
      const activeTown = townQs.find(t => t.status === 'active');
      if (activeTown) return activeTown;
      // Use the cached HUD recommendation after pinned and accepted quests.
      // Don't scan the campaign from the per-frame compass update.
      if (this._guideQuest && this._guideQuest !== 'story:forest') {
        const guided = this.getQuestObjective(this._guideQuest);
        if (guided) return guided;
      }
      const curZ = this.currentMMOZone ? this.currentMMOZone() : null;
      const avail = (curZ && this.questDefs.find(q => q.zone === curZ.id && this.questStatus(q) === 'available' && this.player.level >= q.minLevel))
        || this.questDefs.find(q => q.zone === 'meadows' && this.questStatus(q) === 'available' && this.player.level >= q.minLevel)
        || this.questDefs.find(q => this.questStatus(q) === 'available' && this.player.level >= q.minLevel);
      return avail ? this.getQuestObjective(avail) : null;
    },

    trackQuest(id, autoNavigate = false) {
      if (!id) return;
      // Story navigation is temporary. Keep the player's pinned side quest.
      if (!id.startsWith('story:')) this._trackedQuestId = id;
      if (this.mmoState && !id.startsWith('story:')) {
        this.mmoState.trackedQuestId = id;
        this.saveMMOState();
      }
      this.updateStoryTrackerUI();
      if (this.updateQuestGuidance) this.updateQuestGuidance(0);
      if (autoNavigate) {
        const obj = this.getQuestObjective(id) || this.getTrackedObjective();
        if (!obj) { this.showLootToast('No active target found for this quest'); return; }
        if (this.closeModals) this.closeModals(true);
        const dist = Math.round(Math.hypot(obj.x - this.player.pos.x, obj.z - this.player.pos.z));
        if (this.startAutoRun) {
          this.startAutoRun({ x: obj.x, z: obj.z, label: obj.title, action: obj.action, questId: obj.id });
        }
        const wpTip = (dist > 280 && this.waypoints && this.mmoState && this.mmoState.waypoints && this.waypoints.some(w => w.zone === obj.zoneId && this.mmoState.waypoints.has(w.id)))
          ? ' • Tip: Unlocked Waystone nearby' : '';
        this.showLootToast(`➤ Tracking ${obj.title} · ${dist}m${wpTip}`);
      }
      const mm = document.getElementById('mmo-map-modal');
      if (mm && mm.classList.contains('active') && this.renderWorldMap) this.renderWorldMap();
    },

    onTrackerQuestClick(id) {
      if (!id) return;
      if (this._autoRun && this._autoRun.target && this._autoRun.target.questId === id) {
        if (this.stopAutoRun) this.stopAutoRun();
        this.updateStoryTrackerUI();
      } else {
        this.trackQuest(id, true);
      }
    },

    claimFieldQuest(id, ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (id === 'town:catacombBounty') {
        if (this.claimQuestReward) this.claimQuestReward('catacombBounty');
        this.updateStoryTrackerUI();
        return;
      }
      const q = this.questById && this.questById[id];
      if (q && this.questStatus(q) === 'ready' && q.kind !== 'boss' && q.kind !== 'travel') {
        this.turnInMMOQuest(id);
      }
    },

    // HUD tracker (clickable, distance-aware quest list)
    updateStoryTrackerUI() {
      const body = document.getElementById('story-tracker-body');
      if (!body || !this.questDefs || !this.mmoState) return;
      const title = document.querySelector('#story-tracker .story-tracker-title');
      if (title && title.textContent !== 'QUESTS [O]') title.textContent = 'QUESTS [O]';
      const p = this.player;
      const need = M.xpToNext(p.level);
      const plan = this.journeyPlan?.();
      this._guideQuest = plan?.id;
      const tracked = this.getTrackedObjective();
      const trackedId = tracked ? tracked.id : null;
      const runningId = (this._autoRun && this._autoRun.target && this._autoRun.target.questId) || null;
      const items = [];
      this.questDefs.filter(q => ['active', 'ready'].includes(this.questStatus(q))).slice(0, 5).forEach((q) => {
        if (plan?.id === q.id && (q.kind === 'boss' || this.questStatus(q) === 'active')) return;
        const o = this.getQuestObjective(q);
        if (o) items.push({
          id: q.id, title: q.title, level: q.level, status: o.status,
          sub: o.status === 'ready' ? `Return to ${q.kind === 'travel' ? M.QUEST_GIVERS[q.target].name : q.giver}` : this.questProgressText(q),
          x: o.x, z: o.z, claimable: o.claimable
        });
      });
      this.getTownSideQuests().forEach((t) => {
        items.push({
          id: t.id, title: t.title, level: t.level, status: t.status,
          sub: t.progress, x: t.x, z: t.z, claimable: t.claimable
        });
      });
      let html = '';
      if (!items.length) {
        if (!plan && tracked && tracked.status === 'available') {
          const dist = Math.round(Math.hypot(tracked.x - p.pos.x, tracked.z - p.pos.z));
          const isRun = runningId === tracked.id;
          html = `<div class="mmo-trk avail tracked" onclick="window.game.onTrackerQuestClick('${esc(tracked.id)}')">
            <div class="mmo-trk-top">
              <div class="mmo-trk-t"><span class="quest-seal" aria-hidden="true">!</span> ${esc(tracked.giver)}</div>
              <div class="mmo-trk-acts"><span class="mmo-trk-dist" data-qid="${esc(tracked.id)}">${dist}m</span><button type="button" class="mmo-trk-go${isRun ? ' run' : ''}">${isRun ? 'Stop' : 'Go'}</button></div>
            </div>
            <div class="mmo-trk-p">${esc(tracked.progress)}</div>
          </div>`;
        } else if (!plan) {
          const z = this.worldGen ? this.currentMMOZone() : null;
          html = `<div class="story-obj-line">No active quests. Talk to a quest giver (❗ on the map)${z ? ` — ${M.QUEST_GIVERS[z.id].name} in ${z.name}` : ''}.</div>`;
        }
      } else {
        html = items.map((it) => {
          const dist = Math.round(Math.hypot(it.x - p.pos.x, it.z - p.pos.z));
          const isTrk = trackedId === it.id;
          const isRun = runningId === it.id;
          const badge = it.status === 'ready' ? '<span class="quest-seal" aria-label="Ready">✓</span>' :
            (isTrk ? '<span class="quest-seal" aria-label="Tracked"></span>' : '');
          const claimBtn = it.claimable ? `<button type="button" class="mmo-trk-claim" onclick="window.game.claimFieldQuest('${esc(it.id)}', event)">Claim</button>` : '';
          return `<div class="mmo-trk ${it.status}${isTrk ? ' tracked' : ''}" onclick="window.game.onTrackerQuestClick('${esc(it.id)}')" title="Click to Track & Auto-Navigate">
            <div class="mmo-trk-top">
              <div class="mmo-trk-t">${badge} ${esc(it.title)} <span style="color:${this.conColor(it.level)}">[${it.level}]</span></div>
              <div class="mmo-trk-acts">${claimBtn}<span class="mmo-trk-dist" data-qid="${esc(it.id)}">${dist}m</span><button type="button" class="mmo-trk-go${isRun ? ' run' : ''}">${isRun ? 'Stop' : 'Go'}</button></div>
            </div>
            <div class="mmo-trk-p">${esc(it.sub)}</div>
          </div>`;
        }).join('');
      }
      if (trackedId === 'story:watch') {
        const running = runningId === trackedId;
        html = `<button type="button" class="mmo-trk tracked mw-track" onclick="window.game.onTrackerQuestClick('story:watch')" aria-pressed="${running}">
          <span class="mmo-trk-top"><span class="mmo-trk-t">Episode II · Meadow Watch</span>
          <span class="mmo-trk-go">${running ? 'Stop' : 'Go'}</span></span>
          <span class="mmo-trk-p" id="mw-direction">${esc(tracked.progress)}</span></button>` +
          (items.length ? '<div class="story-obj-line">Optional quests</div>' + html : '');
      }
      body.innerHTML = (plan ? this.journeyCard(plan) : '') + html;
      const xpEl = document.getElementById('mmo-xp-text');
      if (xpEl) xpEl.textContent = p.level >= W.levelCap ? `Level ${p.level} (MAX)` : `Level ${p.level} • ${Math.floor(p.xp)} / ${need} XP`;
    },

    getWorldMapQuestMarkers(view) {
      const out = [];
      if (!this.questDefs || !this.worldGen) return out;
      const wg = this.worldGen, p = this.player;
      const tracked = view ? view.tracked : this.getTrackedObjective();
      const trackedId = tracked ? tracked.id : null;

      if (trackedId === 'story:watch') {
        out.push({...tracked, kind:'objective', glyph: this._mq.road.book ? '📖' : '✦',
          color:'#ffd56b', areaRadius:0, zoneName:'Ashenvale Meadows', kicker:'EPISODE II',
          sub:tracked.progress, isTracked:true});
      }
      // Zone quest givers (! / ?)
      wg.zones.forEach((z) => {
        const pos = z.id === 'meadows' ? [4.5, 15.5] : [z.outpost[0] - 3, z.outpost[1] + 2];
        // Cull only fixed giver locations. Active quests and travel turn-ins
        // may be close to the player even if their origin is far away.
        if (view && (Math.abs(pos[0]-view.x)>view.reach || Math.abs(pos[1]-view.z)>view.reach)) return;
        const qs = this.questDefs.filter(q => q.zone === z.id);
        const readyQs = qs.filter(q => this.questStatus(q) === 'ready' && q.kind !== 'travel')
          .concat(this.questDefs.filter(q => q.kind === 'travel' && q.target === z.id && this.questStatus(q) === 'ready'));
        const availQs = qs.filter(q => this.questStatus(q) === 'available' && p.level >= q.minLevel);
        const giverName = (M.QUEST_GIVERS[z.id] && M.QUEST_GIVERS[z.id].name) || 'Quest Giver';
        if (readyQs.length) {
          const q = readyQs[0];
          out.push({
            id: q.id, kind: 'giver', status: 'ready', glyph: '?', color: '#ffd56b',
            x: pos[0], z: pos[1], areaRadius: 0, zoneId: z.id, zoneName: z.name,
            title: `${giverName} (${readyQs.length} Ready)`,
            sub: `Ready to turn in: ${readyQs.map(x => x.title).join(', ')}. Click to navigate.`,
            kicker: 'QUEST TURN-IN', isTracked: trackedId === q.id, action: 'npc'
          });
        } else if (availQs.length) {
          const q = availQs[0];
          out.push({
            id: q.id, kind: 'giver', status: 'available', glyph: '!', color: '#ffe599',
            x: pos[0], z: pos[1], areaRadius: 0, zoneId: z.id, zoneName: z.name,
            title: `${giverName} (${availQs.length} Available)`,
            sub: `New quest: ${q.title} [Lv ${q.level}]. Click to track & navigate.`,
            kicker: 'QUEST AVAILABLE', isTracked: trackedId === q.id, action: 'npc'
          });
        }
      });

      // Active zone quest objectives
      this.questDefs.forEach((q) => {
        const s = this.questState(q.id);
        if (!s || s.s !== 'active') return;
        const obj = this.getQuestObjective(q);
        if (!obj) return;
        const isTrk = trackedId === q.id;
        out.push({
          id: q.id, kind: 'objective', status: 'active',
          glyph: q.kind === 'boss' ? '☠' : (q.kind === 'explore' ? '🧭' : '✦'),
          color: isTrk ? '#ffd56b' : '#9ef0ff',
          x: obj.campX != null ? obj.campX : obj.x,
          z: obj.campZ != null ? obj.campZ : obj.z,
          navX: obj.x, navZ: obj.z,
          areaRadius: obj.areaRadius || 0,
          zoneId: obj.zoneId, zoneName: obj.zoneName,
          title: q.title, progress: obj.progress,
          sub: `${obj.progress} · ${obj.zoneName}. Click to track & navigate.`,
          kicker: isTrk ? 'TRACKED QUEST' : 'ACTIVE QUEST',
          isTracked: isTrk, action: obj.action
        });
      });

      // Town side quests (Kaelen & Aldous)
      this.getTownSideQuests().forEach((t) => {
        const isTrk = trackedId === t.id;
        out.push({
          id: t.id, kind: t.status === 'ready' ? 'giver' : 'objective', status: t.status,
          glyph: t.status === 'ready' ? '?' : (t.kind === 'boss' ? '☠' : '✦'),
          color: t.status === 'ready' ? '#ffd56b' : (isTrk ? '#ffd56b' : '#9ef0ff'),
          x: t.campX, z: t.campZ, navX: t.x, navZ: t.z,
          areaRadius: t.areaRadius || 0,
          zoneId: t.zoneId, zoneName: t.zoneName,
          title: t.title, progress: t.progress,
          sub: `${t.progress}. Click to track & navigate.`,
          kicker: t.status === 'ready' ? 'TOWN QUEST READY' : 'SIDE QUEST',
          isTracked: isTrk, action: t.action
        });
      });
      return out;
    },

    drawQuestMarkers(dot, full, view) {
      if (this.inCove?.() && !full) return;
      if (!this.questDefs || !this.worldGen) return;
      const ring = this._mq?.ring;
      const turn = ring && !ring.at && ring.target;
      if (turn) dot(turn.x, turn.z, '#ffcf70', 6, '✦');
      const markers = this.getWorldMapQuestMarkers(view);
      markers.forEach((m) => {
        dot(m.x, m.z, m.color, m.isTracked ? 6 : 5, m.glyph);
      });
    },

    // Shared by hunt, story and open-world objectives. Let the existing
    // terrain shader place the base, even on a hillside.
    makeQuestBeacon(hex) {
      const g = new THREE.Group();
      const geo = new THREE.CylinderGeometry(0.035, 0.34, 24, 12, 6, true);
      const colors = [];
      for (let j = 0; j < geo.attributes.position.count; j++) {
        const h = geo.attributes.position.getY(j) / 24 + 0.5;
        colors.push(1, 1, 1, (1 - h) ** 2);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
      const glow = { color: hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
      const beamMat = new THREE.MeshBasicMaterial({ ...glow, vertexColors: true, opacity: 0.48 });
      const beam = new THREE.Mesh(geo, beamMat);
      beam.position.y = 12; g.add(beam);
      const ringMat = new THREE.MeshBasicMaterial({ ...glow, opacity: 0.6, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.66, 1.74, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.1; g.add(ring);
      this.scene.add(g);
      return { g, beamMat, ringMat };
    },

    updateQuestGuidance(dt) {
      const p = this.player;
      const hideAll = () => {
        if (this._qBeacon) this._qBeacon.g.visible = false;
        if (this._qArrow) this._qArrow.g.visible = false;
      };
      const ring = this._mq?.ring;
      const turn = this._mq?.road?.target || (ring && !ring.at && ring.target);
      if (!this.isInWorld || !p || p.dead || !this.scene || (this._opBeacon && !turn) || this._mqOnTrail) { hideAll(); return; }
      const obj = turn || (this.getTrackedObjective && this.getTrackedObjective());
      if (!obj || !isFinite(obj.x) || !isFinite(obj.z)) { hideAll(); return; }

      const dx = obj.x - p.pos.x, dz = obj.z - p.pos.z;
      const dist = Math.hypot(dx, dz);
      const isNpc = !!turn || obj.action === 'npc';
      const hex = isNpc ? 0xffd56b : 0x5ee7ff;
      const t = performance.now() * 0.001;

      if (!this._qBeacon && typeof THREE !== 'undefined') {
        this._qBeacon = this.makeQuestBeacon(hex);
      }
      if (this._qBeacon) {
        const B = this._qBeacon;
        B.g.visible = !turn && dist >= 4.5 && dist < 420;
        if (B.g.visible) {
          B.g.position.set(obj.x, 0, obj.z);
          B.beamMat.color.setHex(hex);
          B.ringMat.color.setHex(hex);
          const pulse = 0.88 + 0.16 * Math.sin(t * 3.0);
          B.beamMat.opacity = 0.36 + 0.08 * Math.sin(t * 2.4);
          B.ringMat.opacity = 0.45 + 0.22 * Math.sin(t * 3.2);
          B.g.children[1].scale.setScalar(pulse);
        }
      }

      if (!this._qArrow && typeof THREE !== 'undefined') {
        const g = new THREE.Group();
        const shape = new THREE.Shape();
        shape.moveTo(0, 0.44);
        shape.lineTo(0.28, -0.20);
        shape.lineTo(0, -0.05);
        shape.lineTo(-0.28, -0.20);
        shape.closePath();
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
        const mesh = new THREE.Mesh(geo, mat);
        g.add(mesh);
        this.scene.add(g);
        this._qArrow = { g, mat, mesh };
      }
      if (this._qArrow) {
        const A = this._qArrow;
        A.g.visible = dist >= 8.5;
        if (A.g.visible) {
          const ang = Math.atan2(dx, dz);
          const rad = 1.65;
          const ax = p.pos.x + Math.sin(ang) * rad;
          const az = p.pos.z + Math.cos(ang) * rad;
          const hy = this.terrainVisualHeight ? this.terrainVisualHeight(ax, az) : p.pos.y;
          A.g.position.set(ax, hy + (turn ? .56 : .14), az);
          A.g.rotation.y = ang + Math.PI;
          A.mat.color.setHex(hex);
          A.mat.opacity = 0.62 + 0.28 * Math.sin(t * 4.2);
        }
      }
    },

    updateMMOWorld(dt) {
      if (orig.updateMMOWorld) orig.updateMMOWorld.call(this, dt);
      if (this.updateQuestGuidance) this.updateQuestGuidance(dt);
    },

    // =========================================================================
    // INVENTORY UI
    // =========================================================================
    renderInventoryModal() {
      this.hideItemTip();
      const summaryEl = document.getElementById('inv-hero-summary');
      const slotsEl = document.getElementById('inv-equipped-slots');
      const gridEl = document.getElementById('inv-backpack-grid');
      const countEl = document.getElementById('inv-bag-count');
      if (!summaryEl || !slotsEl || !gridEl || !this.mmoState) return;
      const p = this.player;
      const cls = HERO_CLASSES[p.classId] || HERO_CLASSES.vanguard;
      const w = this.getWeaponStats();
      const st = this.mmoState;
      const need = M.xpToNext(p.level), num = (n) => Math.round(n || 0).toLocaleString('en-US'), pc = (v) => Math.round((v || 0) * 100);
      // three numbers a player compares gear by, then the quiet ones, then the purse
      const minor = [['Critical', `${pc(w.crit)}%`, w.crit, `Critical hits deal ×${(p.critMult || 1.65).toFixed(2)} damage`], ['Haste', `${pc(p.haste)}%`, p.haste, 'Shortens skill cooldowns'],
        ['Lifesteal', `${pc(p.leech)}%`, p.leech, 'Share of damage returned as health'], ['Speed', `+${pc(p.moveBonus)}%`, p.moveBonus, 'Movement speed']];
      summaryEl.innerHTML = `
        <div class="iv-id"><img src="${window.CR_ICONS ? CR_ICONS.url('crest_' + p.classId) : ICON_BASE + 'crest_vanguard.webp'}" alt="" decoding="async"/><div><b>${esc(p.name || cls.title)}</b><span>${cls.title} · Level ${p.level}</span>
          <i class="iv-xp" title="${num(p.xp)} of ${num(need)} XP"><u style="width:${Math.max(0, Math.min(100, 100 * p.xp / need)) || 0}%"></u></i></div></div>
        <div class="iv-key"><div><b>${num(w.dmg)}</b><span>Attack</span></div>
          <div title="${num(p.hp)} of ${num(p.maxHp)} left"><b>${num(p.maxHp)}</b><span>Health</span></div>
          <div title="Blocks ${pc(this.mitigation(p.level))}% of damage from level ${p.level} foes"><b>${num(p.armor)}</b><span>Armor</span></div></div>
        <div class="iv-min">${minor.map(([n, v, on, tip]) => `<div class="${on > 0 ? '' : 'nil'}" title="${tip}"><span>${n}</span><b>${v}</b></div>`).join('')}</div>
        <div class="iv-purse"><span title="Gold"><img src="${ICON_BASE}ui_coin.webp" alt="Gold" decoding="async"/>${num(p.gold)}</span><span title="Rift shards"><img src="${ICON_BASE}ui_shard.webp" alt="Shards" decoding="async"/>${num(p.shards)}</span><span>${p.potions} elixir${p.potions === 1 ? '' : 's'}</span></div>`;
      const worn = M.EQUIP_SLOTS.filter((s) => st.equip[s.id]), open = M.EQUIP_SLOTS.filter((s) => !st.equip[s.id]);
      // open slots are one line that says what to do about them, not a row of empty boxes
      const fits = open.length ? st.bag.filter((it) => !st.equip[it.slot] && this.canEquip(it)).length : 0;
      const openHtml = !open.length ? '' : `<div class="iv-open"><div class="ics" aria-hidden="true">${open.map((s) => `<img src="${iconSrc(SLOT_ICON_FILE[s.id] || 'gear_sword')}" alt="" title="${s.name}" decoding="async"/>`).join('')}</div>
        <p><b>Open: ${open.map((s) => s.name.toLowerCase()).join(', ')}.</b> ${fits ? `${fits} piece${fits === 1 ? '' : 's'} in your bag would fit.` : 'Foes, elites and quests drop pieces for these.'}</p>
        ${fits ? `<button class="mini-btn" onclick="window.game.setInvCategory('upgrades')">Show</button>` : ''}</div>`;
      slotsEl.innerHTML = `<div class="mmo-equip-grid">${worn.map((s) => {
        const it = st.equip[s.id], R = RAR[it.rarity];
        const val = it.dmg ? `${num(it.dmg * (1 + (it.temper || 0) * 0.06))} dmg` : (it.armor ? `${num(it.armor)} armor` : Object.keys(it.affixes).length + ' bonuses');
        return `<div class="mmo-eq" style="--rc:${R.color};" onmouseenter="window.game.showItemTip('${it.uid}', event)" onmouseleave="window.game.hideItemTip()" tabindex="0" onfocus="window.game.showItemTip('${it.uid}', event)" onblur="window.game.hideItemTip()" ${s.id !== 'weapon' ? `ondblclick="window.game.unequipItem('${s.id}')"` : ''}>
          <div class="mmo-eq-row">
            <div class="mmo-item-ic"><img src="${iconSrc(itemIconFile(it))}" alt="" decoding="async"/></div>
            <div class="mmo-eq-meta">
              <div class="mmo-eq-slot">${s.name}<span>${val}</span></div>
              <div class="mmo-eq-name">${esc(it.name)}${it.temper ? ` +${it.temper}` : ''}</div>
            </div>
          </div>
        </div>`;
      }).join('')}</div>${openHtml}
      <div class="iv-hint">Hover to inspect. Double-click a worn piece to take it off.</div>`;
      const cat = INV_CATS.find(c => c.id === this.invCategory()) || INV_CATS[0];
      const sortBy = this.invSort();
      const order = new Map(st.bag.concat(this.sackItems()).map((it, i) => [it, i]));
      const sorters = {
        rarity: (a, b) => (RAR[b.rarity].idx - RAR[a.rarity].idx) || (b.ilvl - a.ilvl),
        ilvl: (a, b) => (b.ilvl - a.ilvl) || (RAR[b.rarity].idx - RAR[a.rarity].idx),
        slot: (a, b) => (SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]) || (RAR[b.rarity].idx - RAR[a.rarity].idx) || (b.ilvl - a.ilvl),
        newest: (a, b) => order.get(b) - order.get(a)
      };
      const inSack = cat.id === 'sack', sack = this.sackItems();
      const bag = (inSack ? sack.slice() : st.bag.filter(it => cat.test(it, this))).sort(sorters[sortBy] || sorters.rarity);
      if (countEl) countEl.textContent = `${st.bag.length}/${M.BAG_SIZE}`;
      const tabs = INV_CATS.map((c) => {
        const n = c.id === 'sack' ? sack.length : st.bag.filter(it => c.test(it, this)).length;
        return `<button class="inv-cat${c.id === cat.id ? ' on' : ''}" onclick="window.game.setInvCategory('${c.id}')">${c.name} <b>${n}</b></button>`;
      }).join('');
      const full = st.bag.length / M.BAG_SIZE, spare = inSack ? 0 : this.bagSpare().length;
      const pane = gridEl.closest('.inv-panel'), key = cat.id + sortBy, top = pane && this._invKey === key ? pane.scrollTop : 0; this._invKey = key;
      const back = this.keepFocus ? this.keepFocus(gridEl) : null;
      if (!st.bag.length && !sack.length) {
        gridEl.innerHTML = `<div class="iv-empty"><img src="${ICON_BASE}gear_pack.webp" alt="" decoding="async"/><b>Nothing in your pack yet</b>
          <p>Gear from foes, bosses and quests lands here. A green ▲ marks anything stronger than what you wear.</p><button class="mini-btn" onclick="window.game.openModal('forge-modal')">Relic Forge</button></div>`;
        if (back) back();
        return;
      }
      gridEl.innerHTML = `<div class="iv-bar"><div class="inv-cat-bar">${tabs}</div>
        <div class="inv-tools">
          <div class="inv-fill${full >= 1 ? ' full' : ''}" title="${st.bag.length} of ${M.BAG_SIZE} slots used"><i style="width:${Math.round(full * 100)}%"></i></div>
          <label class="inv-sort">Sort <select onchange="window.game.setInvSort(this.value)">
            ${[['rarity', 'Rarity'], ['ilvl', 'Item level'], ['slot', 'Slot'], ['newest', 'Newest']].map(([v, l]) => `<option value="${v}"${v === sortBy ? ' selected' : ''}>${l}</option>`).join('')}
          </select></label>
          ${spare ? `<button class="mini-btn" onclick="window.game.sackTidy()">Move ${spare} spare to sack</button>` : ''}
          <button class="mini-btn" onclick="window.game.openModal('forge-modal')">Relic Forge</button>
        </div></div>${full >= 1 && !inSack ? `<div class="sk-note">Your bag is full. New finds go to your loot sack until you make room.</div>` : ''}${inSack ? `<div class="sk-note">Spare gear waits here. <b>Kaelen</b> in town and every zone's <b>quest giver</b> will sell or dismantle the lot.</div>` : ''}` + (bag.length ? bag.map((it) => {
        const R = RAR[it.rarity];
        const up = this.isUpgrade(it);
        const usable = this.canEquip(it);
        return `<div class="mmo-bag-item ${usable ? '' : 'unusable'}" style="--rc:${R.color};" onmouseenter="window.game.showItemTip('${it.uid}', event)" onmouseleave="window.game.hideItemTip()" tabindex="0" onfocus="window.game.showItemTip('${it.uid}', event)" onblur="window.game.hideItemTip()">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px;">
            <div class="mmo-item-ic lg"><img src="${iconSrc(itemIconFile(it))}" alt="" decoding="async"/></div>
            ${up ? '<span class="mmo-up" title="Stronger than what you wear">▲</span>' : ''}
          </div>${this.lockBtn(it)}
          <div class="iv-name">${esc(it.name)}</div>
          <div class="iv-sub">${SLOT[it.slot].name} · ${it.ilvl}</div>
          <div class="iv-act">
            ${inSack ? `<button class="mini-btn" onclick="window.game.sackTake('${it.uid}')">Take back</button>`
              : `<button class="mini-btn" ${usable ? '' : 'disabled'} onclick="window.game.equipItem('${it.uid}')">Equip</button>
            <button class="mini-btn" ${it.lock ? 'disabled' : ''} onclick="window.game.sackPut('${it.uid}')">To sack</button>`}
          </div>
        </div>`;
      }).join('') : `<div class="iv-empty"><img src="${ICON_BASE}gear_pack.webp" alt="" decoding="async"/><b>${inSack ? 'Your loot sack is empty' : st.bag.length ? (cat.id === 'upgrades' ? 'Nothing stronger in your bag' : `No ${cat.name.toLowerCase()} in your bag`) : 'Your bag is empty'}</b>
          <p>${inSack ? 'Gear that doesn\'t beat what you wear is kept here, out of the way.' : cat.id === 'upgrades' ? 'You already wear the best of what you carry.' : `${sack.length ? `${sack.length} spare piece${sack.length === 1 ? ' is' : 's are'} in your loot sack.` : 'Foes, bosses and quests drop more.'}`}</p></div>`);
      if (pane) pane.scrollTop = top;
      if (back) back();
    },

    invCategory() {
      if (!this._invCat) { try { this._invCat = localStorage.getItem('cr_inv_cat') || 'all'; } catch (e) { this._invCat = 'all'; } }
      return this._invCat;
    },
    setInvCategory(id) {
      this._invCat = id;
      try { localStorage.setItem('cr_inv_cat', id); } catch (e) { /* storage blocked */ }
      this.hideItemTip();
      this.renderInventoryModal();
    },
    invSort() {
      if (!this._invSort) { try { this._invSort = localStorage.getItem('cr_inv_sort') || 'rarity'; } catch (e) { this._invSort = 'rarity'; } }
      return this._invSort;
    },
    setInvSort(v) {
      this._invSort = v;
      try { localStorage.setItem('cr_inv_sort', v); } catch (e) { /* storage blocked */ }
      this.renderInventoryModal();
    },

    showItemTip(uidStr, ev) {
      const st = this.mmoState;
      const it = this.lootFind(uidStr) || Object.values(st.equip).find(i => i && i.uid === uidStr);
      const tip = document.getElementById('mmo-item-tip');
      if (!it || !tip) return;
      tip.innerHTML = this.itemTooltipHtml(it, true);
      tip.style.display = 'block';
      if (document.body.classList.contains('touch-ui')) return;
      // Measure once per hover, including affixes and any set or relic extensions.
      const rect = ev.currentTarget?.getBoundingClientRect?.();
      const px = ev.clientX ?? rect?.right ?? 0, py = ev.clientY ?? rect?.top ?? 0;
      const {width, height} = tip.getBoundingClientRect();
      const right = (rect?.right ?? px) + 10;
      const left = (rect?.left ?? px) - width - 10;
      tip.style.left = Math.max(8, right + width < innerWidth - 8 ? right : left) + 'px';
      tip.style.top = Math.max(8, Math.min(innerHeight - height - 8, py - 16)) + 'px';
    },

    hideItemTip() {
      const tip = document.getElementById('mmo-item-tip');
      if (tip) tip.style.display = 'none';
    },

    // =========================================================================
    // FORGE (Kaelen): temper the weapon, forge new gear
    // =========================================================================
    renderForgeModal() {
      const grid = document.getElementById('forge-weapons-grid');
      if (!grid || !this.mmoState) return;
      const p = this.player;
      const L = p.level;
      const w = this.mmoState.equip.weapon;
      const t = (w && w.temper) || 0;
      const tg = Math.round((25 + L * 8) * (t + 1)), ts = 2 + t;
      const milestones = [
        { lv: 3, lbl: '+3 Azure', col: '#3be8ff' },
        { lv: 6, lbl: '+6 Arcane', col: '#c872ff' },
        { lv: 9, lbl: '+9 Solar', col: '#ff9d2e' },
        { lv: 12, lbl: '+12 Sovereign', col: '#ffe16b' }
      ];
      const mHtml = milestones.map(m => {
        const on = t >= m.lv;
        return `<span style="display:inline-block;padding:2px 6px;border-radius:3px;font-size:10px;font-weight:700;letter-spacing:.04em;border:1px solid ${on ? m.col : 'rgba(255,255,255,.16)'};color:${on ? m.col : 'rgba(220,214,200,.48)'};background:${on ? 'rgba(255,255,255,.07)' : 'transparent'};">${on ? '✦ ' : ''}${m.lbl}</span>`;
      }).join(' ');
      const opts = [
        { id: 'weapon', label: 'Forge a Weapon', img: 'gear_sword' },
        { id: 'armor', label: 'Forge Armor', img: 'gear_chest' },
        { id: 'jewel', label: 'Forge Jewelry', img: 'gear_ring' }
      ];
      const costR = { g: 30 + L * 12, s: 3 + Math.floor(L / 5) };
      const costE = { g: (30 + L * 12) * 3, s: (3 + Math.floor(L / 5)) * 3 };
      grid.innerHTML = `
        <div class="weapon-card" style="grid-column:1/-1;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="mmo-item-ic" style="border-color:rgba(212,175,55,.6);"><img src="${ICON_BASE}ui_forge.webp" alt="" decoding="async"/></div>
            <div>
              <div style="font-family:'Cinzel',serif;font-weight:700;color:var(--gold-bright);">Temper ${w ? esc(w.name) : 'weapon'} (+${t}${t < 12 ? ` → +${t + 1}` : ' MAX'})</div>
              <div style="font-size:12px;color:var(--text-muted);">Each temper adds +6% weapon damage (max +12) and awakens escalating weapon auras.</div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;">${mHtml}</div>
            </div>
          </div>
          <button class="cta-btn" style="margin-top:8px;padding:8px 14px;font-size:12px;" ${t >= 12 ? 'disabled' : ''} onclick="window.game.temperWeapon()">${t >= 12 ? 'MAX TEMPER (+12)' : `Temper — ${tg} 🪙, ${ts} 💠`}</button>
        </div>
        ${opts.map(o => `<div class="weapon-card">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="mmo-item-ic"><img src="${ICON_BASE}${o.img}.webp" alt="" decoding="async"/></div>
            <div style="font-family:'Cinzel',serif;font-weight:700;color:var(--gold-bright);">${o.label}</div>
          </div>
          <div style="font-size:12px;color:var(--text-muted);">Item level ${L + 1}, made for your class.</div>
          <div style="display:flex;flex-direction:column;gap:5px;margin-top:auto;padding-top:6px;">
            <button class="mini-btn" onclick="window.game.forgeGear('${o.id}','rare')">Rare — ${costR.g} 🪙, ${costR.s} 💠</button>
            <button class="mini-btn" style="border-color:#b266ff;" onclick="window.game.forgeGear('${o.id}','epic')">Epic — ${costE.g} 🪙, ${costE.s} 💠</button>
          </div>
        </div>`).join('')}`;
    },

    temperWeapon() {
      const w = this.mmoState.equip.weapon;
      if (!w) return;
      const t = w.temper || 0;
      if (t >= 12) return;
      const L = this.player.level;
      const tg = Math.round((25 + L * 8) * (t + 1)), ts = 2 + t;
      if (this.player.gold < tg || this.player.shards < ts) { this.showLootToast(`Need ${tg} 🪙 and ${ts} 💠`); this.audio.playVoice('kaelen_broke', 2); return; }
      this.player.gold -= tg; this.player.shards -= ts;
      w.temper = t + 1;
      this.recalcPlayerStats(false);
      if (this.player._flair) this.player._flair.key = '';
      if (this.audio.playForge) this.audio.playForge('temper');
      else this.audio.playLootChime();
      this.audio.playVoice('kaelen_temper', 2);
      const tierCfg = window.CR_TEMPER_TIER_FOR ? window.CR_TEMPER_TIER_FOR(w.temper) : null;
      const fxCol = (tierCfg && tierCfg.tier >= 1) ? tierCfg.colA : 0xf3c86b;
      this.spawnVFXFlipbook('bighit', this.player.pos, 3.8, 0.5, fxCol);
      if (tierCfg && (w.temper === 3 || w.temper === 6 || w.temper === 9 || w.temper === 12)) {
        if (this.vfxShock) this.vfxShock(this.player.pos.clone(), 4.2, 2.0, tierCfg.colA, tierCfg.colB, { r0: 0.4, dur: 0.55 });
        this.spawnFloatingText(this.player.pos.clone().add(new THREE.Vector3(0, 2.7, 0)), `✦ +${w.temper} ${tierCfg.name.toUpperCase()} AWAKENED!`, tierCfg.hex, 17);
      }
      this.renderForgeModal();
      this.saveMMOState();
    },

    upgradeEquippedWeapon() { this.temperWeapon(); },

    forgeGear(kind, rarity) {
      const L = this.player.level;
      const g = (30 + L * 12) * (rarity === 'epic' ? 3 : 1), s = (3 + Math.floor(L / 5)) * (rarity === 'epic' ? 3 : 1);
      if (this.player.gold < g || this.player.shards < s) { this.showLootToast(`Need ${g} 🪙 and ${s} 💠`); this.audio.playVoice('kaelen_broke', 2); return; }
      if (this.mmoState.bag.length >= M.BAG_SIZE) { this.showLootToast('🎒 Bag is full!'); return; }
      this.player.gold -= g; this.player.shards -= s;
      const slot = kind === 'weapon' ? (Math.random() < 0.8 ? 'weapon' : 'offhand') : (kind === 'jewel' ? pick(['neck', 'ring']) : pick(['head', 'chest', 'hands', 'legs', 'feet']));
      const it = this.generateItem({ ilvl: L + 1, rarity, slot, cls: this.player.classId });
      it.crafted = true;
      this.pickupItem(it);
      this.audio.playVoice('kaelen_forge', 2);
      this.renderForgeModal();
    },

    // =========================================================================
    // CLASS SWITCH = separate character progress per class
    // =========================================================================
    selectClassCard(classId, silent = false) {
      if (this.mmoState && this._mmoClass && this._mmoClass !== classId) this.saveMMOState();
      orig.selectClassCard.call(this, classId, silent);
      if (this.mmoState && this._mmoClass !== classId) this.loadMMOState(classId);
      else if (this.mmoState) { this.applyEquipmentVisuals(); this.recalcPlayerStats(!this.isInWorld); }
    },

    async saveHeroToSupabase() {
      this.saveMMOState();
      try { await orig.saveHeroToSupabase.call(this); } catch (e) {}
    },

    async loadOrInitHeroFromSupabase() {
      try { await orig.loadOrInitHeroFromSupabase.call(this); } catch (e) {}
      // Local MMO character data is authoritative for progression
      if (this.questDefs) this.loadMMOState(this.player.classId);
    },

    openModal(id) {
      orig.openModal.call(this, id);
      this.hideItemTip && this.hideItemTip();
    },

    closeModals(fromOpenModal = false) {
      this.hideItemTip && this.hideItemTip();
      return orig.closeModals.call(this, fromOpenModal);
    },

    isAtWaypoint() {
      const p = this.player.pos;
      if (Math.hypot(p.x, p.z) < 14) return true;
      return (this.waypoints || []).some(wp => !wp.isTown && Math.hypot(p.x - wp.x, p.z - wp.z) < 6);
    },

    // =========================================================================
    // HUD
    // =========================================================================
    updateHUDAndMinimap() {
      const p = this.player;
      const ui = this.ui;
      const w = this.mmoState && this.mmoState.equip.weapon;
      this.setUI('heroName', ui.heroName, p.name);
      this.setUI('heroLvl', ui.heroLvl, `Lv. ${p.level}`);
      this.setUI('weaponLabel', ui.weaponLabel, w ? `${w.name}${w.temper ? ' +' + w.temper : ''}` : 'Unarmed');
      this.setUI('gold', ui.gold, String(p.gold));
      this.setUI('shards', ui.shards, String(p.shards));
      this.setUI('hpFill', ui.hpFill, `${Math.round((p.hp / p.maxHp) * 100)}%`, true);
      this.setUI('hpText', ui.hpText, `${Math.round(p.hp)} / ${p.maxHp}`);
      this.setUI('mpFill', ui.mpFill, `${Math.round((p.mp / p.maxMp) * 100)}%`, true);
      this.setUI('mpText', ui.mpText, `${Math.round(p.mp)} / ${p.maxMp}`);
      const synPct = Math.floor(p.synergy);
      this.setUI('xpFill', ui.xpFill, `${synPct}%`, true);
      this.setUI('synergyText', ui.synergyText, synPct >= 100 ? 'CONVERGENCE READY [R]!' : `SYNERGY ${synPct}%`);
      const ultReady = synPct >= 100;
      if (this.uiState.ultReady !== ultReady) {
        this.uiState.ultReady = ultReady;
        if (ui.slot5) ui.slot5.classList.toggle('ult-ready', ultReady);
      }
      [1, 2, 3, 4, 5, 'potion'].forEach((s) => {
        const cd = p.cooldowns[s];
        const el = ui.cd[s];
        if (!el) return;
        const label = cd > 0.05 ? cd.toFixed(1) : '';
        if (this.uiState['cd_' + s] !== label) {
          this.uiState['cd_' + s] = label;
          el.style.height = label ? '100%' : '0%';
          el.textContent = label;
        }
      });
      if (this.remotePeers.size > 0) this.updatePartyRosterUI();
      // XP bar
      const need = M.xpToNext(p.level);
      const pct = p.level >= W.levelCap ? 100 : Math.min(100, (p.xp / need) * 100);
      const xf = document.getElementById('mmo-xp-fill');
      if (xf && this.uiState.mmoXp !== Math.round(pct * 10)) {
        this.uiState.mmoXp = Math.round(pct * 10);
        xf.style.width = pct + '%';
        const xt = document.getElementById('mmo-xp-text');
        if (xt) xt.textContent = p.level >= W.levelCap ? `Level ${p.level} (MAX)` : `Level ${p.level} • ${Math.floor(p.xp)} / ${need} XP (${pct.toFixed(1)}%)`;
      }
      // The desktop episode camera fully covers the map and tracker. Keep
      // regen and exploration ticks running, including the frame the shot ends.
      const covered = (this._epShot || (this.inCove?.() && document.body.dataset.coveShot))
        && !document.body.classList.contains('touch-ui');
      if (!covered && this.minimapCtx && this.worldMapCanvas) this.drawMinimap(this.minimapCtx);
      const z = this.worldGen ? this.currentMMOZone() : null;
      this.setUI('minimapCoords', ui.minimapCoords, `${this.timeLabel ? this.timeLabel + ' • ' : ''}${z ? (this._mmoZoneKey === 'town' ? 'BASTION' : z.name.toUpperCase()) : ''} • (${Math.round(p.pos.x)}, ${Math.round(p.pos.z)})`);
      this.updateRegen(0.1);
      this.updateQuestExplore();
      if (covered) return;
      // Live refresh distance counters inside #story-tracker-body
      const distEls = document.querySelectorAll('#story-tracker-body .mmo-trk-dist[data-qid]');
      if (distEls.length) {
        distEls.forEach((el) => {
          const obj = this.getQuestObjective && this.getQuestObjective(el.dataset.qid);
          if (!obj) return;
          const distance = Math.round(Math.hypot(obj.x - p.pos.x, obj.z - p.pos.z)) + 'm';
          if (el.textContent !== distance) el.textContent = distance;
        });
      }
    },

    injectRpgHud() {
      const css = document.createElement('style');
      css.textContent = `
        #mmo-xpbar { position: fixed; left: 50%; bottom: 4px; transform: translateX(-50%); width: min(720px, 92vw); height: 12px; background: rgba(6,8,16,0.8); border: 1px solid rgba(180,140,255,0.55); border-radius: 6px; z-index: 18; overflow: hidden; pointer-events: none; }
        #mmo-xp-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #7a4bd8, #b48cff); box-shadow: 0 0 10px rgba(180,140,255,0.6); transition: width 0.3s; }
        #mmo-xp-text { position: absolute; inset: 0; font-size: 9.5px; font-weight: 700; color: #fff; text-align: center; line-height: 12px; text-shadow: 0 1px 2px #000; letter-spacing: 0.5px; }
        #hud-bottom { bottom: 22px !important; }
        .mmo-trk { margin: 3px 0 6px; padding: 5px 7px; border-radius: 4px; border-left: 2px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.025); cursor: pointer; pointer-events: auto; transition: background .15s, border-color .15s; }
        .mmo-trk:hover { background: rgba(255,213,107,0.08); border-left-color: rgba(255,213,107,0.65); }
        .mmo-trk.tracked { background: rgba(201,164,82,0.11); border-left-color: #ffd56b; }
        .mmo-trk.ready.tracked, .mmo-trk.ready { border-left-color: #2ee68a; }
        .mmo-trk.avail { border-left-color: #ffe599; }
        .quest-seal {display:inline-grid;place-items:center;width:13px;height:13px;color:#f1cd86;vertical-align:middle}
        .quest-seal:empty::before {content:'';width:7px;height:7px;border:1px solid #f1cd86;transform:rotate(45deg);background:#aa8039;box-shadow:inset 0 0 0 1px #141522}
        .ready .quest-seal {color:#84e7b6}
        body:not(.touch-ui) #story-tracker .mmo-trk-t {white-space:normal;text-wrap:balance;line-height:1.3}
        body:not(.touch-ui) #story-tracker .mmo-trk-p {padding-left:0;line-height:1.4;color:#c4cddd!important;font:500 11.5px/1.45 Inter,sans-serif}
        body:not(.touch-ui) #story-tracker .mmo-trk-go {padding:4px 8px;color:#ffe6ae;background:#d8b66a1a;font:700 11px Inter,sans-serif}
        body:not(.touch-ui) #story-tracker .mmo-trk-go.run {color:#a5f4ff;border-color:#82babc}
        .mmo-trk-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
        .mmo-trk-t { font-size: 11.5px; font-weight: 700; color: var(--gold-bright); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .mmo-trk.ready .mmo-trk-t { color: #2ee68a; }
        .mmo-trk-acts { display: inline-flex; align-items: center; gap: 4px; flex: none; }
        .mmo-trk-dist { font-size: 10px; font-weight: 700; color: rgba(245,242,235,0.72); font-variant-numeric: tabular-nums; }
        .mmo-trk-go { background: rgba(201,164,82,0.18); border: 1px solid rgba(201,164,82,0.55); color: #f8e6a0; border-radius: 3px; font-size: 9.5px; font-weight: 800; padding: 1px 6px; cursor: pointer; line-height: 1.35; }
        .mmo-trk-go.run { background: rgba(94,231,255,0.22); border-color: #5ee7ff; color: #9ef0ff; }
        .mmo-trk-claim { background: linear-gradient(90deg, #2ee68a, #1fa866); border: none; color: #06130d; border-radius: 3px; font-size: 9.5px; font-weight: 800; padding: 2px 6px; cursor: pointer; }
        .mmo-trk-p { font-size: 10.5px; color: #9ef0ff; padding-left: 10px; margin-top: 1px; }
        #story-tracker button.mw-track {display:block;width:100%;text-align:left;font:inherit;color:#fff2ce;
          background:linear-gradient(105deg,#4d3825aa,#111521);border:1px solid #b89354aa;border-left:2px solid #edc17e;padding:8px;cursor:pointer}
        #story-tracker .mw-track:is(:hover,:focus-visible) {border-color:#ffdc97}
        #story-tracker .mw-track #mw-direction {display:block;white-space:normal;line-height:1.45;color:#f8e1b8;padding:3px 0 0}
        #story-tracker .mw-clue {margin:0 0 7px;padding:4px 6px 7px;border-bottom:1px solid #dbb7754d;color:#dfdace;font:500 11px/1.45 Inter,sans-serif}
        #story-tracker .mw-clue b {display:block;color:#f5d69a;font:600 12px Cinzel,serif;margin-bottom:3px}
        .mmo-quest-card { border: 1px solid rgba(255,255,255,0.09); border-left: 2px solid #c9a452; border-radius: 3px; padding: 11px 13px; margin-bottom: 9px; background: rgba(8,11,18,0.78); box-shadow: inset 0 1px 0 rgba(255,255,255,0.04); }
        .mmo-quest-card.ready { border-color: rgba(46,230,138,0.65); box-shadow: 0 0 14px rgba(46,230,138,0.14); }
        .mmo-quest-sec { font-family: 'Cinzel', serif; font-weight: 900; font-size: 12px; color: var(--cyan); margin: 12px 0 6px; letter-spacing: 1px; text-transform: uppercase; }
        /* character & inventory: ink and antique gold, as on the map. Rarity colours the art and the name only. */
        #inventory-modal { --au: #c9a968; --au-hi: #f0dcae; --dim: #969cab; --ln: rgba(201,169,104,.24); }
        #inventory-modal .modal-hero-banner { padding: 2px 4px 12px !important; margin-bottom: 12px; }
        #inventory-modal .modal-hero-banner > div:first-child > div:nth-child(2), #inventory-modal .inv-panel:last-child > div:first-child > div:last-child { display: none; }
        #inventory-modal .inv-panel:first-child > div:first-child { display: none; }
        #inventory-modal .inv-panel > div:nth-child(3), #inventory-modal .inv-panel:last-child > div:first-child > div:first-child { color: var(--au) !important; font-size: 13px !important; margin: 0 !important; }
        #inventory-modal .modal-hero-banner > .cr-j-btn { border-color: var(--ln) !important; color: var(--au-hi) !important; }
        #inv-hero-summary { display: flex; flex-direction: column; gap: 11px; }
        .iv-id { display: flex; align-items: center; gap: 12px; min-width: 0; }
        .iv-id > img { width: 46px; height: 46px; flex: none; border-radius: 50%; border: 1px solid var(--au); background: #0a0e17; }
        .iv-id > div { flex: 1; min-width: 0; }
        .iv-id b { display: block; font: 600 17px/1.25 Cinzel, serif; color: #f3ecdc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .iv-id span { font-size: 12px; color: var(--dim); }
        .iv-xp { display: block; height: 3px; margin-top: 6px; background: rgba(201,169,104,.18); }
        .iv-xp u { display: block; height: 100%; background: var(--au); }
        .iv-key { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 11px 0 10px; border: solid var(--ln); border-width: 1px 0; }
        .iv-key > div { text-align: center; min-width: 0; }
        .iv-key > div + div { border-left: 1px solid var(--ln); }
        .iv-key b { display: block; font: 700 23px/1.1 'Plus Jakarta Sans', Inter, sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -.01em; color: #f6efde; }
        .iv-key span { display: block; margin-top: 3px; font-size: 11.5px; color: var(--au); }
        .iv-min { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .iv-min > div { text-align: center; }
        .iv-min span { display: block; font-size: 11px; color: var(--dim); }
        .iv-min b { font-weight: 600; font-size: 12.5px; color: #cfd2da; font-variant-numeric: tabular-nums; }
        .iv-min .nil b { font-weight: 500; color: #747a88; }
        .iv-purse { display: flex; flex-wrap: wrap; gap: 4px 16px; justify-content: center; font-size: 12px; color: #cfd2da; font-variant-numeric: tabular-nums; }
        .iv-purse span { display: inline-flex; align-items: center; gap: 5px; }
        .iv-purse img { width: 17px; height: 17px; border-radius: 50%; }
        #inv-hero-summary .inv-stat-row { border: 0; border-top: 1px solid rgba(255,255,255,.06); padding: 8px 0 0; color: var(--dim); }
        .iv-pw { display: flex; flex-wrap: wrap; gap: 5px; border: 0 !important; padding: 0 !important; justify-content: center !important; }
        .iv-pw div { padding: 3px 9px; font-size: 11.5px; font-weight: 600; color: #e9b676; border: 1px solid rgba(233,182,118,.32); border-radius: 2px; }
        .mmo-equip-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; width: 100%; min-width: 0; }
        .mmo-eq { min-width: 0; overflow: hidden; border: 1px solid rgba(255,255,255,.08); border-radius: 2px; padding: 7px 8px; background: #0c1018; cursor: default; }
        .mmo-eq:hover { border-color: rgba(201,164,82,0.62); }
        .mmo-eq-row { display: flex; align-items: center; gap: 8px; min-width: 0; width: 100%; }
        .mmo-eq-meta { flex: 1 1 0; min-width: 0; }
        .mmo-item-ic { width: 38px; height: 38px; border-radius: 2px; overflow: hidden; border: 1px solid var(--rc, rgba(255,255,255,0.16)); background: #090c14; flex: none; display: grid; place-items: center; }
        .mmo-item-ic.lg { width: 46px; height: 46px; }
        .mmo-item-ic.empty { opacity: 0.38; filter: grayscale(0.85); }
        .mmo-item-ic img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .mmo-eq-slot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 6px; font-size: 10.5px; color: #969cab; }
        .mmo-eq-slot span { color: #cfd2da; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .mmo-eq-name { font-size: 11.5px; font-weight: 700; line-height: 1.25; margin-top: 2px; color: var(--rc); overflow-wrap: anywhere; }
        .iv-open { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px 10px; align-items: center; padding: 9px 11px; border: 1px dashed rgba(201,169,104,.34); border-radius: 2px; }
        .iv-open .ics { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
        .iv-open .ics img { width: 26px; height: 26px; opacity: .5; filter: grayscale(1); }
        .iv-open p { margin: 0; font-size: 12px; line-height: 1.45; color: #a9aebb; }
        .iv-open p b { font-weight: 600; color: #ddd6c6; }
        .iv-hint { font-size: 11px; color: #7f8593; }
        .iv-empty { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; padding: 34px 20px 30px; }
        .iv-empty img { width: 76px; height: 76px; margin-bottom: 6px; border-radius: 50%; border: 1px solid rgba(201,169,104,.4); }
        .iv-empty b { font: 600 16px/1.3 Cinzel, serif; color: #f0dcae; }
        .iv-empty p { margin: 0 0 8px; max-width: 40ch; font-size: 12.5px; line-height: 1.55; color: #a9aebb; }
        #inv-backpack-grid { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)) !important; min-width: 0; align-content: start; }
        .mmo-bag-item { min-width: 0; overflow: hidden; border: 1px solid rgba(255,255,255,.08); border-radius: 2px; padding: 8px; background: #0c1018; display: flex; flex-direction: column; gap: 4px; }
        #inventory-modal .mmo-bag-item { content-visibility: auto; contain-intrinsic-size: auto 134px; }      /* eighty cards, a dozen in view: only those are laid out */
        .mmo-bag-item.unusable .mmo-item-ic, .mmo-bag-item.unusable .iv-name { opacity: 0.62; }
        .iv-name { font-size: 11.5px; font-weight: 700; line-height: 1.25; min-height: 29px; color: var(--rc); overflow-wrap: anywhere; }
        .iv-sub { font-size: 11px; color: #969cab; margin-top: auto; }
        .iv-act { display: flex; gap: 4px; margin-top: 3px; }
        .iv-act .mini-btn { flex: 1 1 auto; padding: 4px 4px !important; font-size: 11px; box-shadow: none !important; }
        /* the flair on worn gear in the world stays; in a list of eighty it only hides the names */
        #inventory-modal :is(.fl-epic,.fl-legendary,.fl-mythic,.fl-chrono) { animation: none; box-shadow: none !important; }
        #inventory-modal :is(.fl-legendary,.fl-mythic,.fl-chrono) { background: linear-gradient(color-mix(in srgb, var(--rc) 9%, #0c1018), #0c1018); border-color: color-mix(in srgb, var(--rc) 32%, #1b202c); }
        #inventory-modal :is(.fl-legendary,.fl-mythic,.fl-chrono)::after { display: none; }
        .iv-bar { grid-column: 1/-1; display: flex; flex-direction: column; gap: 6px; }
        .inv-cat-bar { display: flex; gap: 5px; flex-wrap: wrap; }
        .inv-cat { font: 600 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,0.75); background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.1); border-radius: 3px; padding: 5px 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
        .inv-cat b { margin-left: 2px; color: var(--text-muted); font-weight: 600; }
        .inv-cat:hover { border-color: rgba(201,164,82,0.55); color: #F5F2EB; }
        .inv-cat.on { background: rgba(201,164,82,0.14); border-color: rgba(201,164,82,0.7); color: #f6dc8f; }
        .inv-cat.on b { color: #f6dc8f; }
        .inv-tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 2px 0; }
        .inv-fill { flex: 1 1 90px; min-width: 70px; height: 3px; background: rgba(201,169,104,.18); overflow: hidden; }
        .inv-fill i { display: block; height: 100%; background: #c9a968; }
        .inv-fill.full i { background: #d9694f; }
        .inv-sort { font-size: 11px; color: var(--text-muted); display: flex; align-items: center; gap: 4px; }
        .inv-sort select { background: rgba(0,0,0,0.45); color: #e8eefc; border: 1px solid rgba(255,255,255,0.14); border-radius: 3px; font-size: 11px; padding: 3px 4px; }
        .mmo-bag-item button:disabled { opacity: 0.4; cursor: not-allowed; }
        .mmo-up { color: #7fd6a4; font-weight: 900; font-size: 14px; }
        #mmo-item-tip .gear-title {display:flex;gap:10px;align-items:center;font:700 15px/1.2 Cinzel,serif;margin-bottom:9px}
        #mmo-item-tip .gear-title img {background:#111a29;outline:1px solid currentColor;flex-shrink:0}
        #mmo-item-tip .gear-title small {display:block;font:500 11px/1.4 Inter,sans-serif;margin-top:3px;color:#c1c9d7}
        #mmo-item-tip .gear-vs {color:#b9c5d7;font-size:11px;border-top:1px solid #eac98945;padding:6px 0}
        #mmo-item-tip .gear-vs b {color:#f3ddb8}
        #mmo-item-tip .gear-stat {display:grid;grid-template-columns:1fr auto 64px;font-variant-numeric:tabular-nums;gap:4px}
        #mmo-item-tip .gear-stat em {font-style:normal;text-align:right;font-weight:700}
        #mmo-item-tip .gain {color:#7ae5bb}
        #mmo-item-tip .loss {color:#ff9384}
        #mmo-item-tip .gear-foot {display:flex;justify-content:space-between;border-top:1px solid #eac98945;margin-top:7px;padding-top:6px;color:#c1c9d7;font-size:11px}
        #mmo-item-tip .gear-foot b {color:#f2cc83}
        body:not(.touch-ui) #mmo-item-tip {width:306px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);
          overflow:auto;box-sizing:border-box;font:500 12px/1.6 Inter,sans-serif;padding:14px 16px;z-index:10001}
        body:not(.touch-ui) #inventory-modal .inv-panel {border:1px solid #dabb8236;background:#0a0e16;border-radius:2px;box-shadow:none}
        body:not(.touch-ui) #inventory-modal .inv-cat {font:600 11px Inter,sans-serif;padding:6px 8px;border:0;border-radius:0;border-bottom:1px solid #ceb98030}
        body:not(.touch-ui) #inventory-modal .inv-cat.on {color:#ffe2a3;background:#ce9d4524;border-bottom-color:#ebbf79}
        body:not(.touch-ui) #inventory-modal :is(.mmo-bag-item,.mmo-eq) {transition:background-color .16s,box-shadow .16s}
        body:not(.touch-ui) #inventory-modal :is(.mmo-bag-item,.mmo-eq):is(:hover,:focus-visible) {
          background:#182030;border-color:#e5c489;opacity:1}
        #inventory-modal :is(.mmo-bag-item,.mmo-eq):focus-visible {outline:2px solid #f3d478;outline-offset:-2px}
        /* wide enough for two columns: the window stands still and each side scrolls by itself */
        @media (min-width: 881px) {
          body:not(.touch-ui) #inventory-modal .modal-box {display:flex;flex-direction:column;overflow:hidden;padding:18px 22px 20px}
          body:not(.touch-ui) #inventory-modal .modal-hero-banner {flex:none}
          body:not(.touch-ui) #inventory-modal .inv-layout {flex:0 1 auto;min-height:0;margin:0;align-items:stretch;grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(320px,390px) minmax(0,1fr)}
          body:not(.touch-ui) #inventory-modal .inv-panel {overflow-y:auto;min-height:0}
          body:not(.touch-ui) #inventory-modal .inv-panel > * {flex:none}
          body:not(.touch-ui) #inventory-modal .iv-bar {position:sticky;top:-13px;z-index:3;background:#0a0e16;margin:0 -13px;padding:6px 13px 8px;border-bottom:1px solid var(--ln)}
        }
        #mmo-item-tip { position: fixed; z-index: 220; display: none; max-width: 290px; background: rgba(10,13,20,0.98); border: 1px solid rgba(154,164,184,0.28); border-top: 2px solid #c9a452; border-radius: 3px; padding: 10px 12px; font-size: 12px; color: var(--text-main); line-height: 1.5; pointer-events: none; box-shadow: 0 0 0 1px rgba(4,5,9,0.9), 0 14px 36px rgba(0,0,0,0.78); }
        @media (max-width: 640px) { .mmo-equip-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      `;
      document.head.appendChild(css);
      const xp = document.createElement('div');
      xp.id = 'mmo-xpbar';
      xp.innerHTML = '<div id="mmo-xp-fill"></div><div id="mmo-xp-text"></div>';
      document.body.appendChild(xp);
      const tip = document.createElement('div');
      tip.id = 'mmo-item-tip';
      document.body.appendChild(tip);
      const row = document.getElementById('story-chapters-row');
      if (row) row.style.display = 'none';
      const modal = document.createElement('div');
      modal.id = 'mmo-quest-modal';
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-box" style="max-width: 780px;">
          <div class="modal-hero-banner" style="background: radial-gradient(circle at 80% 30%, rgba(243, 200, 107, 0.15), transparent 55%), linear-gradient(90deg, rgba(16, 18, 34, 0.96), rgba(16, 20, 34, 0.94));">
            <div>
              <div class="modal-title" id="mmo-quest-title">Quest log</div>
              <div id="mmo-quest-sub" style="font-size: 12px; color: var(--cyan);"></div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="mini-btn" onclick="window.game.openQuestLog()">Log [O]</button>
              <button class="mini-btn" onclick="window.game.closeModals(true)">Close [Esc]</button>
            </div>
          </div>
          <div id="mmo-quest-body"></div>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) this.closeModals(true); });
      // Forge modal copy
      const forgeBtns = document.querySelector('#forge-modal .modal-box > div:nth-child(2)');
      if (forgeBtns) forgeBtns.style.display = 'none';
      const ft = document.querySelector('#forge-modal .modal-title');
      if (ft) ft.textContent = 'KAELEN\'S RELIC FORGE';
      const fs = document.querySelector('#forge-modal .modal-hero-banner div div:nth-child(2)');
      if (fs) fs.textContent = 'Temper your weapon or forge new gear scaled to your level with Gold & Chrono-Shards';
    }
  });
})();
