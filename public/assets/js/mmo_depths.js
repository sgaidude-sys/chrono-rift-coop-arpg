/* =============================================================================
 * Chrono-Rift — Rift Depths: an endless dungeon for Level 50 heroes
 *
 *  From the quest tracker (Level 50): the hero is pulled into a rift arena and fights floor after
 *  floor with no timer, until they fall or leave. Every floor is a pack of monsters from the zone
 *  the floor sits in; every 5th floor is led by a ☠ Depth Warden. Clearing a floor opens a portal in
 *  the middle: step in to go down. Every 10 floors the Depths move to the next late-game zone
 *  (Badlands → Frostpeak → Breach → Infernal → Citadel → again).
 *  • SCALING: monsters are Level 50, +12% health and +9% damage per floor (on top of the zone pack).
 *    Depths monsters ignore the World Tier, so every hero climbs the same ladder.
 *  • MODIFIERS: every 3rd floor (not boss floors) rolls one: Swift, Ironclad, Frenzied, Swarm, Elite
 *    Pack or Bounty.
 *  • REWARDS: every floor gold and an item; boss floors a chest (3 items, Epic or better, Legendary
 *    chance), Chrono Shards from Floor 10, and from Floor 20 a growing chance of a Chrono piece.
 *    A cleared floor heals 30%.
 *  • CHECKPOINTS: a new run starts at Floor 1 or at the last checkpoint reached (6, 11, 16 …: the floor
 *    after each boss floor cleared).
 *  • HALL OF FAME: the "Depths" tab (mmo_fame.js / cloud fame.js, field dp): deepest floor cleared.
 *  Co-op: solo or the realm host only (the monsters are built from their ids on every client).
 *
 *  Save: mmoState.depths = { best, runs, last }
 *  Off switch: ?depths=0 (or localStorage cr_depths_off = 1). Test: ?dpfloor=N starts runs at floor N.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('depths') === '0';
  try { if (localStorage.getItem('cr_depths_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  window.CR_DEPTHS = { off };
  if (off) return;

  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const CAP = (M.WORLD && M.WORLD.levelCap) || 50;
  const HP_GROW = 1.12, DMG_GROW = 1.09, ARENA = 11, LEAVE_R = 70;
  const ZONES = ['badlands', 'frostpeak', 'breach', 'infernal', 'citadel'];
  const BANDS = ['The Scorched Depths', 'The Frozen Depths', 'The Shattered Depths', 'The Burning Depths', 'The Fallen Depths'];
  const MODS = [
    { id: 'swift', name: 'Swift', icon: '💨', d: 'Monsters move 35% faster' },
    { id: 'iron', name: 'Ironclad', icon: '🛡️', d: 'Monsters have 60% more health' },
    { id: 'fury', name: 'Frenzied', icon: '🔥', d: 'Monsters deal 30% more damage' },
    { id: 'swarm', name: 'Swarm', icon: '🐜', d: '50% more monsters' },
    { id: 'elite', name: 'Elite Pack', icon: '★', d: 'Every monster is an elite' },
    { id: 'bounty', name: 'Bounty', icon: '💰', d: 'Double gold and an extra item' }
  ];
  const DEP_ID = /^dep~([a-z0-9_]+)~(\d+)~(\d+)~(\d)~(\d+)~(-?\d+)~(-?\d+)~(\d+)$/;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isBossFloor = (F) => F % 5 === 0;
  const modOf = (F) => (F % 3 === 0 && !isBossFloor(F) ? 1 + ((F * 7 + Math.floor(F / 10) * 3) % MODS.length) : 0);   // 0 = none
  const _v = window.THREE ? new THREE.Vector3() : null;

  const CSS = `
  #cr-dp-ban { position: fixed; left: 50%; top: 74px; transform: translateX(-50%); z-index: 46; pointer-events: none; padding: 6px 16px 7px; border-radius: 3px; text-align: center;
    background: linear-gradient(180deg, rgba(10,22,18,.9), rgba(6,10,10,.9)); border: 1px solid rgba(138,255,193,.35); border-top: 2px solid #8affc1; color: #dfffee;
    font: 700 12px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .12em; box-shadow: 0 8px 26px rgba(0,0,0,.55); white-space: nowrap; }
  #cr-dp-ban small { display: block; font: 600 10.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .06em; color: rgba(223,255,238,.72); margin-top: 2px; }
  body.touch-ui #cr-dp-ban { top: 44%; left: auto; right: calc(56px + env(safe-area-inset-right)); transform: none; max-width: 132px; white-space: normal; text-align: right; padding: 4px 9px 5px; font-size: 10px; letter-spacing: .06em; background: linear-gradient(180deg, rgba(10,22,18,.8), rgba(6,10,10,.8)); }
  body.touch-ui #cr-dp-ban .lg { display: none; }
  .cr-dp { display: flex; gap: 4px; margin-top: 6px; }
  .cr-dp .go { all: unset; flex: 1; cursor: pointer; text-align: center; padding: 6px 8px; border-radius: 3px; font: 700 11px 'Plus Jakarta Sans', sans-serif; letter-spacing: .06em;
    color: #dfffee; background: linear-gradient(180deg, rgba(30,70,52,.95), rgba(12,30,24,.95)); border: 1px solid rgba(138,255,193,.45); }
  .cr-dp .go.alt { flex: 0 0 auto; background: rgba(14,18,28,.9); border-color: rgba(138,255,193,.25); color: #a9e8c8; }
  .cr-dp .go.off { opacity: .45; cursor: default; }
  .cr-dp-sub { font-size: 10px; color: rgba(223,255,238,.62); margin-top: 3px; text-align: center; }
  .cr-dp-sub b { color: #8affc1; }
  #cr-dp-card { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 4100; width: min(92vw, 390px); padding: 18px 20px 16px; border-radius: 3px; text-align: center;
    background: radial-gradient(ellipse at 50% 0%, rgba(138,255,193,.16), transparent 60%), linear-gradient(170deg, rgba(10,22,18,.98), rgba(6,9,10,.99));
    border: 1px solid rgba(138,255,193,.35); border-top: 2px solid #8affc1; box-shadow: 0 24px 60px rgba(0,0,0,.78); color: #e2efe8; font: 500 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-dp-card .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #8affc1; }
  #cr-dp-card .h { font: 600 26px/1.15 'Cinzel', serif; color: #effff6; margin: 6px 0 8px; }
  #cr-dp-card b { color: #f3d478; }
  #cr-dp-card .acts { display: flex; gap: 8px; justify-content: center; margin-top: 12px; flex-wrap: wrap; }
  #cr-dp-card button { all: unset; cursor: pointer; padding: 9px 18px; border-radius: 2px; border: 1px solid rgba(138,255,193,.6); background: linear-gradient(180deg,#1e4636,#0c1e18); color: #dfffee; font: 600 11.5px 'Cinzel', serif; letter-spacing: .14em; }
  #cr-dp-card button.alt { border-color: rgba(255,255,255,.2); background: rgba(255,255,255,.04); color: #c9d6cf; }
  `;
  function ensureCss() { if (document.getElementById('cr-dp-css')) return; const s = document.createElement('style'); s.id = 'cr-dp-css'; s.textContent = CSS; document.head.appendChild(s); }

  const orig = {};
  ['getMobById', 'updateStoryTrackerUI', 'updateMMOWorld', 'respawnAtGraveyard', 'updateAutoHunt'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    dpState() {
      const S = this.mmoState; if (!S) return null;
      return S.depths || (S.depths = { best: 0, runs: 0, last: 0 });
    },
    dpUnlocked() { return !!(this.player && (this.player.level || 1) >= CAP); },
    // the checkpoint a new run can start from: the floor after the last boss floor cleared
    dpCheckpoint() { const D = this.dpState(); return D ? Math.floor((D.best || 0) / 5) * 5 + 1 : 1; },
    dpZone(F) {
      const wg = this.worldGen; if (!wg || !wg.zones) return null;
      const pool = ZONES.map((id) => wg.zones.find((z) => z.id === id)).filter(Boolean);
      if (!pool.length) return wg.zones[wg.zones.length - 1];
      return pool[Math.floor((F - 1) / 10) % pool.length];
    },
    dpSite(z) {
      if (this.incSite) { try { const s = this.incSite(z, 3); if (s) return { x: s.x, z: s.z }; } catch (e) { /* fall back */ } }
      const S = (M.WORLD && M.WORLD.scale) || 1;
      return { x: Math.round(z.center[0] + 70 * S), z: Math.round(z.center[1] - 40 * S) };
    },

    // ---- starting and ending a run ----
    dpRequest(from) {
      const p = this.player, D = this.dpState();
      const say = (t) => { if (this.showLootToast) this.showLootToast(t); };
      if (!p || !D || p.dead || !this.isInWorld || this.cutsceneActive) return;
      if (!this.dpUnlocked()) { say(`🕳 The Rift Depths open at Level ${CAP}.`); return; }
      if (this._dp) { say('🕳 You are already in the Depths.'); return; }
      if (this._rift && this._rift.phase === 'wave') { say('🌀 Finish the open rift first.'); return; }
      if (this.remotePeers && this.remotePeers.size && !this.isRoomHost) { say("🕳 Only the realm's host can open the Rift Depths."); return; }
      if (performance.now() - (this._lastCombatTime || -1e9) < 4000) { say('🕳 Leave combat to enter the Depths.'); return; }
      const test = parseInt(QP.get('dpfloor') || '0', 10);
      const F = Math.max(1, test || from || 1);
      D.runs = (D.runs || 0) + 1;
      this._dp = { floor: F, start: F, phase: 'enter', ids: [], t: 0, kills: 0, loot: 0 };
      if (this.closeModals) this.closeModals(true);
      this.dpGoFloor(true);
      if (this.addChatMessage) this.addChatMessage('Rift Depths', `🕳 ${esc(p.name || 'A hero')} descends into the Rift Depths from Floor ${F}.`, 'sys-boss');
      if (this.saveMMOState) this.saveMMOState();
    },

    // move to the floor's arena (a new zone every 10 floors) and spawn it
    dpGoFloor(first) {
      const R = this._dp; if (!R) return;
      const F = R.floor, z = this.dpZone(F);
      const site = z ? this.dpSite(z) : { x: this.player.pos.x, z: this.player.pos.z };
      const moved = first || !R.site || R.zone !== (z && z.id);
      R.zone = z && z.id; R.site = site; R.phase = 'wait'; R.t = 0; R.ids = [];
      this.dpPortal(false);
      if (moved) this.dpTeleport(site.x, site.z + ARENA * 0.4);
      const band = BANDS[Math.floor((F - 1) / 10) % BANDS.length];
      const mi = modOf(F), mod = mi ? MODS[mi - 1] : null;
      if (this.epicCallout) this.epicCallout(isBossFloor(F) ? `FLOOR ${F} · DEPTH WARDEN` : `FLOOR ${F}`, '#8affc1');
      if (moved && this.showLootToast) this.showLootToast(`🕳 ${band}`);
      if (mod && this.addChatMessage) this.addChatMessage('Rift Depths', `${mod.icon} Floor ${F} modifier: ${mod.name}. ${mod.d}.`, 'sys-boss');
      if (this.epicFlash) this.epicFlash(0.35, 380, '#8affc1');
      if (this.audio && this.audio.playSpell) { try { this.audio.playSpell('warp'); } catch (e) { /* audio */ } }
      if (_v && this.vfxShock) this.vfxShock(_v.set(site.x, 0, site.z), ARENA + 3, 4, 0x8affc1, 0xffffff, { r0: 1, dur: 0.9 });
      R.spawnAt = performance.now() + (first ? 1600 : 1100);
    },
    dpTeleport(x, z) {
      const p = this.player; if (!p) return;
      p.pos.set(x, 0, z);
      p.vy = 0; p.grounded = true; p.jumpTimer = 0; p.isJumping = false;
      if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
      (this.aiAllies || []).forEach((al) => { if (al.offset) al.pos.copy(p.pos).add(al.offset); });
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', p.pos, 4.0, 0.5, 0x8affc1);
      if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
      if (this.updatePropStreaming) this.updatePropStreaming(true);
      if (this.broadcastPlayerState) this.broadcastPlayerState(true);
    },
    dpSpawnFloor() {
      const R = this._dp; if (!R) return;
      const F = R.floor, mi = modOf(F), mod = mi ? MODS[mi - 1].id : '';
      const z = this.dpZone(F);
      const pool = (z && z.mobs && z.mobs.length ? z.mobs : [{ type: 'meadow_slime' }]).filter((m) => m && m.type);
      const rnd = () => pool[Math.floor(Math.random() * pool.length)].type;
      let n = Math.min(14, 7 + Math.floor(F / 4));
      if (mod === 'swarm') n = Math.round(n * 1.5);
      let elites = F >= 3 ? Math.min(4, 1 + Math.floor(F / 8)) : 0;
      if (mod === 'elite') elites = n;
      const ids = [];
      const mk = (e) => {
        const a = Math.random() * Math.PI * 2, r = ARENA * (0.45 + Math.random() * 0.55);
        const x = Math.round(R.site.x + Math.cos(a) * r), zz = Math.round(R.site.z + Math.sin(a) * r);
        this._addSerial = (this._addSerial || 0) + 1;
        ids.push(`dep~${rnd()}~${CAP}~${F}~${e}~${this._addSerial}~${x}~${zz}~${mi}`);
      };
      if (isBossFloor(F)) { mk(5); n = Math.max(4, Math.round(n * 0.5)); }
      for (let i = 0; i < n; i++) mk(i < elites ? 4 : 3);
      R.ids = ids; R.phase = 'fight';
      ids.forEach((id) => { const m = this.getMobById(id); if (m) m.aggroTimer = 30; });
      if (this.broadcastGameEvent) { try { this.broadcastGameEvent('dp_floor', { ids }); } catch (e) { /* solo */ } }
    },

    // a Depths monster, built from its id the same way on every client
    getMobById(id) {
      const mm = DEP_ID.exec(id || '');
      if (!mm) return orig.getMobById.apply(this, arguments);
      const ex = this.monsters.find((m) => m.id === id);
      if (ex) return ex;
      const type = mm[1], lv = +mm[2], F = +mm[3], e = +mm[4], serial = +mm[5], x = +mm[6], z = +mm[7], mi = +mm[8];
      const mod = mi ? MODS[mi - 1].id : '';
      if (!this.player || Math.hypot(this.player.pos.x - x, this.player.pos.z - z) > 220) return null;
      const base = this.addDisplayName ? this.addDisplayName(type) : type;
      const Fo = window.CR_FOES;
      let affixes = null, name = 'Depth ' + base;
      if (e >= 4 && Fo) {
        affixes = Fo.pickAffixes(serial, Math.min(F, 12), lv);
        name = (e === 5 ? '☠ ' : '★ ') + affixes.map((a) => Fo.AFFIX[a].tag).join(' ') + (e === 5 ? ' Depth Warden' : ' Depth ' + base);
      } else if (e === 5) name = '☠ Depth Warden';
      const m = this.createWorldMob(id, { type, name, level: lv, elite: e >= 4 }, x, z, null);
      if (!m) return m;
      m.isAdd = true; m.isDepth = true; m.depFloor = F; m.aggroTimer = 30;
      if (e === 5) m.isBoss = true;
      const k = Math.pow(HP_GROW, F) * (e === 5 ? 10 : e === 4 ? 1.6 : 1) * (mod === 'iron' ? 1.6 : 1);
      m.maxHp = Math.round(m.maxHp * k); m.hp = m.maxHp;
      m.dmg = Math.round(m.dmg * Math.pow(DMG_GROW, F) * (e === 5 ? 1.35 : 1) * (mod === 'fury' ? 1.3 : 1));
      if (mod === 'swift' && m.speed) m.speed *= 1.35;
      if (e === 5 && m.meshRoot) { m.meshRoot.scale.multiplyScalar(1.4); if (m.desiredHeight) m.desiredHeight *= 1.4; }
      if (affixes) {
        m.affixes = affixes;
        m.foe = { cd: 2 + Math.random() * 2, st: null, guardDownT: 0, wardT: 0, sparkT: 0, splits: 0, textT: 0 };
        if (affixes.includes('hasted')) m.speed *= 1.3;
        if (this.foeDress) this.foeDress(m);
      }
      if (this.vfxPillar && _v) this.vfxPillar(_v.set(x, 0, z), 6, 0.8, 0x8affc1, 0xffffff, Math.random() * 0.3);
      if (m.nameplateSprite && this.drawMobNameplate) this.drawMobNameplate(m);
      return m;
    },

    // the arena belongs to the Depths: open-world camp monsters inside it fade out (their camps respawn them later)
    dpClearArena() {
      const R = this._dp; if (!R || !R.site) return;
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (!m || m.dead || m.isDepth || m.isBoss || m.worldBoss || m.isAdd || m.campId === undefined) continue;
        if (Math.hypot(m.pos.x - R.site.x, m.pos.z - R.site.z) > ARENA + 24) continue;
        if (this.vfxSparks && _v) this.vfxSparks(_v.set(m.pos.x, 1, m.pos.z), 8, { cols: [0x8affc1, 0xffffff], speed: [2, 5], life: [0.3, 0.6], grav: -2, width: 0.05 });
        try { if (this.onMobDied) this.onMobDied(m); } catch (e) { /* camp bookkeeping */ }
        this.removeMob(m, i);
      }
    },

    dpAlive() {
      const R = this._dp; if (!R) return 0;
      return R.ids.reduce((n, id) => { const m = this.monsters.find((o) => o.id === id); return n + (m && !m.dead ? 1 : 0); }, 0);
    },

    // a floor cleared: loot, a little health back, the portal down
    dpFloorClear() {
      const R = this._dp, p = this.player, D = this.dpState(); if (!R || !p || !D) return;
      const F = R.floor, mi = modOf(F), bounty = mi && MODS[mi - 1].id === 'bounty';
      R.phase = 'portal';
      const newBest = F > (D.best || 0);
      if (newBest) D.best = F;
      D.last = F;
      const L = CAP + Math.min(10, Math.floor(F / 10));
      const gold = Math.round((60 + F * 25) * (bounty ? 2 : 1));
      const drops = [];
      const roll = (min, leg) => {
        try {
          const it = this.generateItem({ ilvl: L, minRarity: min, rarity: leg ? 'legendary' : this.rollRarity(0.8 + Math.min(F, 60) * 0.35), cls: Math.random() < 0.7 ? p.classId : undefined });
          if (it) { this.spawnItemDrop(p.pos.clone(), it, 0, null); drops.push(it); }
        } catch (e) { /* loot tables not ready */ }
      };
      this.spawnItemDrop(p.pos.clone(), null, gold, null);
      roll(F >= 10 ? 'rare' : 'uncommon', false);
      if (bounty) roll('rare', false);
      const extra = [];
      if (isBossFloor(F)) {
        const legChance = Math.min(0.4, 0.08 + 0.01 * F);
        roll('epic', Math.random() < legChance); roll('epic', false); roll('rare', false);
        if (F >= 10 && this.chronoAdd) { const sh = 2 + Math.floor(F / 5); this.chronoAdd(sh); extra.push(`⌛ ${sh} Chrono Shards`); }
        if (F >= 20 && this.chronoItem && Math.random() < Math.min(0.15, 0.03 + (F - 20) * 0.004)) {
          const it = this.chronoItem(L);
          if (it) { this.spawnItemDrop(p.pos.clone(), it, 0, null); extra.push(`⌛ ${it.name}`); }
        }
        if (this.slowMo) this.slowMo(0.35, 0.7);
      }
      R.loot += drops.length; R.kills += R.ids.length;
      // a little health and aether back
      if (p.maxHp) p.hp = Math.min(p.maxHp, (p.hp || 0) + p.maxHp * 0.3);
      if (p.maxMp) p.mp = Math.min(p.maxMp, (p.mp || 0) + p.maxMp * 0.3);
      if (this.epicCallout) this.epicCallout(`FLOOR ${F} CLEARED`, '#8affc1');
      if (this.audio && this.audio.playLootChime) { try { this.audio.playLootChime(); } catch (e) { /* audio */ } }
      if (this.addChatMessage) this.addChatMessage('Rift Depths', `🕳 Floor ${F} cleared: +${gold} gold${drops.length ? `, ${drops.length} item${drops.length > 1 ? 's' : ''}` : ''}${extra.length ? ', ' + extra.join(', ') : ''}.${newBest ? ` New deepest: Floor ${F}!` : ''}${isBossFloor(F) ? ` Checkpoint: next runs can start at Floor ${F + 1}.` : ''} Step into the portal to go deeper.`, 'sys-loot');
      if (this.saveMMOState) this.saveMMOState();
      if (newBest && this.famePost) this.famePost().then(() => { this._fameAt = 0; }).catch(() => {});
      this.dpPortal(true);
      if (this.fortuneAdd) this.fortuneAdd(isBossFloor(F) ? 8 : 3);
    },
    dpDescend() {
      const R = this._dp; if (!R || R.phase !== 'portal') return;
      R.floor++;
      this.dpGoFloor(false);
    },
    // end of the run: fell, walked away, or chose to leave
    dpEnd(why) {
      const R = this._dp; if (!R) return;
      this._dp = null;
      this.dpPortal(false);
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (m.isDepth) { if (!m.dead && this.vfxSparks && _v) this.vfxSparks(_v.set(m.pos.x, 1, m.pos.z), 10, { cols: [0x8affc1, 0xffffff], speed: [2, 6], life: [0.3, 0.7], grav: -2, width: 0.05 }); this.removeMob(m, i); }
      }
      const ban = document.getElementById('cr-dp-ban'); if (ban) ban.remove();
      const D = this.dpState(), cleared = R.phase === 'portal' ? R.floor : R.floor - 1;
      if (this.saveMMOState) this.saveMMOState();
      this.dpSummary(why, R, cleared, D);
      if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
    },
    dpSummary(why, R, cleared, D) {
      ensureCss();
      document.querySelectorAll('#cr-dp-card').forEach((x) => x.remove());
      const c = document.createElement('div'); c.id = 'cr-dp-card';
      const head = why === 'fell' ? 'THE DEPTHS CLAIMED YOU' : 'YOU LEFT THE DEPTHS';
      const cp = this.dpCheckpoint();
      c.innerHTML = `<div class="k">RIFT DEPTHS</div><div class="h">${head}</div>
        <div>${cleared >= R.start ? `Floors cleared this run: <b>${R.start}–${cleared}</b>` : `No floor cleared this run (started at Floor ${R.start}).`}<br>
        Deepest ever: <b>Floor ${D ? D.best || 0 : 0}</b> · next run can start at <b>Floor ${cp}</b></div>
        <div class="acts"><button type="button" data-a="again">Descend again (Floor ${cp})</button><button type="button" class="alt" data-a="close">Close</button></div>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        e.stopPropagation(); c.remove();
        if (b.dataset.a === 'again') setTimeout(() => this.dpRequest(this.dpCheckpoint()), why === 'fell' ? 600 : 50);
      });
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 20000);
    },

    // the portal down: a glowing ring standing in the middle of the arena
    dpPortal(show) {
      const R = this._dp;
      if (this._dpPortal) { this.scene.remove(this._dpPortal); this._dpPortal.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this._dpPortal = null; }
      if (!show || !R || !window.THREE) return;
      const g = new THREE.Group();
      const y = this.worldGen && this.worldGen.terrainHeight ? this.worldGen.terrainHeight(R.site.x, R.site.z) : 0;
      g.position.set(R.site.x, y, R.site.z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.3, 10, 56), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.95 }));
      ring.position.y = 3.0; g.add(ring);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.75, 8, 56), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.y = 3.0; g.add(halo);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.4, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = 20; g.add(beam);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 44), new THREE.MeshBasicMaterial({ color: 0x2ad18a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      disc.position.y = 3.0; g.add(disc);
      const pad = new THREE.Mesh(new THREE.RingGeometry(1.6, 3.4, 44), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.08; g.add(pad);
      g.userData = { ring, disc, pad, halo, beam };
      this.scene.add(g);
      this._dpPortal = g;
      if (this.vfxPillar && _v) this.vfxPillar(_v.set(R.site.x, 0, R.site.z), 16, 1.6, 0x8affc1, 0xffffff, 0);
    },

    dpTick(dt) {
      const R = this._dp, p = this.player; if (!R || !p) return;
      if (p.dead) { this.dpEnd('fell'); return; }
      if (R.site && Math.hypot(p.pos.x - R.site.x, p.pos.z - R.site.z) > LEAVE_R) { this.dpEnd('left'); return; }
      R.clrT = (R.clrT || 0) - dt;
      if (R.clrT <= 0) { R.clrT = 1.5; this.dpClearArena(); }
      if (R.phase === 'wait' && performance.now() >= (R.spawnAt || 0)) this.dpSpawnFloor();
      else if (R.phase === 'fight' && R.ids.length && this.dpAlive() === 0) this.dpFloorClear();
      else if (R.phase === 'portal') {
        const G = this._dpPortal;
        if (G) { const u = G.userData, t = performance.now() / 1000; G.rotation.y = Math.atan2(p.pos.x - R.site.x, p.pos.z - R.site.z); u.ring.rotation.z = t * 0.8; u.disc.material.opacity = 0.35 + 0.15 * Math.sin(t * 3); u.pad.rotation.z = -t * 0.5; u.halo.material.opacity = 0.16 + 0.1 * Math.sin(t * 2.4); u.beam.material.opacity = 0.12 + 0.06 * Math.sin(t * 1.7); }
        if (Math.hypot(p.pos.x - R.site.x, p.pos.z - R.site.z) < 3.2) this.dpDescend();
      }
      this.dpBanner();
    },
    dpBanner() {
      const R = this._dp; if (!R) return;
      ensureCss();
      let b = document.getElementById('cr-dp-ban');
      if (!b) { b = document.createElement('div'); b.id = 'cr-dp-ban'; document.body.appendChild(b); }
      const mi = modOf(R.floor), mod = mi ? MODS[mi - 1] : null;
      const alive = R.phase === 'fight' ? this.dpAlive() : 0;
      const line = R.phase === 'portal' ? 'Step into the portal to go deeper' : R.phase === 'wait' ? 'The floor stirs…' : `${alive} left${isBossFloor(R.floor) ? ' · Depth Warden' : ''}`;
      const key = `${R.floor}|${R.phase}|${alive}`;
      if (b._k === key) return; b._k = key;
      b.innerHTML = `🕳 <span class="lg">RIFT DEPTHS · </span>FLOOR ${R.floor}${mod ? ` · ${mod.icon} ${mod.name.toUpperCase()}` : ''}<small>${line}</small>`;
    },

    // the quest tracker: under the Rift Trial button
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI.apply(this, arguments);
      try {
        const box = document.querySelector('#story-tracker-body .cr-bounty');
        const D = this.dpState();
        if (!box || !D || !this.player || this._op || (this.player.level || 1) < 30) return r;
        ensureCss();
        const wrap = document.createElement('div');
        if (!this.dpUnlocked()) {
          wrap.innerHTML = `<div class="cr-dp"><button class="go off">🕳 Rift Depths open at Level ${CAP}</button></div>`;
        } else if (this._dp) {
          wrap.innerHTML = `<div class="cr-dp"><button class="go" data-dp="leave">🕳 Leave the Depths (Floor ${this._dp.floor})</button></div>`;
        } else {
          const cp = this.dpCheckpoint();
          wrap.innerHTML = `<div class="cr-dp"><button class="go" data-dp="${cp}">🕳 Rift Depths — Floor ${cp}</button>${cp > 1 ? '<button class="go alt" data-dp="1" title="Start from Floor 1">F1</button>' : ''}</div>` +
            `<div class="cr-dp-sub">${D.best ? `Deepest <b>Floor ${D.best}</b> · ` : ''}endless floors · checkpoint every 5</div>`;
        }
        wrap.addEventListener('click', (e) => {
          const b = e.target.closest('[data-dp]'); if (!b) return;
          e.stopPropagation();
          if (b.dataset.dp === 'leave') this.dpEnd('left'); else this.dpRequest(+b.dataset.dp);
        });
        box.appendChild(wrap);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    // Auto-Hunt in the Depths: fights the floor, waits between floors, then steps through the portal itself
    updateAutoHunt(dt) {
      const R = this._dp, H = this._ah, p = this.player;
      if (!R || !H || !H.on || !p || p.dead || H.pause > 0 || this._joyActive) return orig.updateAutoHunt ? orig.updateAutoHunt.apply(this, arguments) : undefined;
      const d = Math.hypot(p.pos.x - R.site.x, p.pos.z - R.site.z);
      // never toward quest objectives from inside the Depths: back to the arena, into the portal, or wait
      if (R.phase === 'fight' && d < ARENA + 6) return orig.updateAutoHunt ? orig.updateAutoHunt.apply(this, arguments) : undefined;
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      if (R.phase === 'wait') { if (d > 4 && this.ahSteer) this.ahSteer(R.site.x, R.site.z, dt); else if (this.ahRelease) this.ahRelease(true); return; }
      if (this.ahSteer) this.ahSteer(R.site.x, R.site.z, dt);
    },

    // falling in the Depths ends the run (the respawn moves the hero away before the next tick sees it)
    respawnAtGraveyard() {
      if (this._dp) { try { this.dpEnd('fell'); } catch (e) { this._dp = null; } }
      return orig.respawnAtGraveyard ? orig.respawnAtGraveyard.apply(this, arguments) : undefined;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.isInWorld || !this._dp) return r;
      try { this.dpTick(dt || 0.016); } catch (e) { if (!this._dpErr) { this._dpErr = true; console.warn('[depths]', e); } }
      return r;
    }
  });
})();
