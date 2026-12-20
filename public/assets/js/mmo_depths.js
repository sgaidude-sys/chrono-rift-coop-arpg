/* =============================================================================
 * Chrono-Rift — Rift Depths: an endless dungeon for Level 50 heroes
 *
 *  A sealed dungeon chamber of its own (a walled stone hall hidden in the far north of the Chrono
 *  Citadel, no camps or props inside, dark sky, darkness beyond the walls while inside). The way in is
 *  the Depths Gate east of the Bastion's walls (walk into it at Level 50), the quest-tracker button or
 *  the Level 50 invitation; the way out is the Exit arch on the chamber's north wall (back to the gate),
 *  the tracker's Leave button, or falling. Floor after floor with no timer: every floor is a pack of
 *  monsters from a late-game zone (a new one every 10 floors: Badlands → Frostpeak → Breach → Infernal →
 *  Citadel → again, the braziers take its colour); every 5th floor is led by a ☠ Depth Warden.
 *  Clearing a floor opens a portal in the middle: step in to go down.
 *  Level 50s are told: an invitation card on reaching 50 (and once a day until their first run), a
 *  light beam over the gate, a minimap marker, and a NEW tag on the tracker button.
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
  const HP_GROW = 1.12, DMG_GROW = 1.09, ARENA = 15, WALL_R = 24;
  // the chamber (props cleared in world_core LANDMARK_CLEARS, camps switched off around it) and the gate
  const CH = { x: -980, z: 2180 }, ENTRY = { x: -980, z: 2189 }, EXIT = { x: -980, z: 2159 };
  const GATE = { x: 35, z: 10 }, GATE_OUT = { x: 31, z: 10 };
  const BAND_COL = [0xff9a3d, 0x8fe3ff, 0xb48cff, 0xff5a3a, 0x4ff3e6];
  const DSKY = { horizon: 0x151022, zenith: 0x05040b, nebula: 0x2a1f40, fog: 0x0b0912, density: 0.0105 };
  const inCh = (x, z, pad) => Math.hypot(x - CH.x, z - CH.z) < WALL_R + (pad || 0);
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
  #cr-dp-card { position:fixed; inset:0; z-index:4100; display:grid; place-items:center;
    background:radial-gradient(ellipse at center,#10202cee,#050910f2); }
  #cr-dp-card .dp-report { box-sizing:border-box; width:min(92vw,470px); max-height:92dvh; overflow:auto; padding: 18px 20px 16px; border-radius: 3px; text-align: center;
    background: radial-gradient(ellipse at 50% 0%, rgba(138,255,193,.16), transparent 60%), linear-gradient(170deg, rgba(10,22,18,.98), rgba(6,9,10,.99));
    border: 1px solid rgba(138,255,193,.35); border-top: 2px solid #8affc1; box-shadow: 0 24px 60px rgba(0,0,0,.78); color: #e2efe8; font: 500 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-dp-card .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #8affc1; }
  #cr-dp-card .h { font: 600 26px/1.15 'Cinzel', serif; color: #effff6; margin: 6px 0 8px; }
  #cr-dp-card b { color: #f3d478; }
  #cr-dp-card .dp-tally {display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:16px 0;padding:14px 0;border-block:1px solid #8affc13b;color:#b4cec8;font-size:11px}
  #cr-dp-card .dp-tally b {display:block;font:600 23px/1.45 Cinzel,serif;color:#fff3d6}
  #cr-dp-card button:is(:hover,:focus-visible), .cr-dp-inv button:is(:hover,:focus-visible) {filter:brightness(1.22);outline:1px solid #8affc1}
  #cr-dp-card .acts { display: flex; gap: 8px; justify-content: center; margin-top: 12px; flex-wrap: wrap; }
  #cr-dp-card button { all: unset; cursor: pointer; padding: 9px 18px; border-radius: 2px; border: 1px solid rgba(138,255,193,.6); background: linear-gradient(180deg,#1e4636,#0c1e18); color: #dfffee; font: 600 11.5px 'Cinzel', serif; letter-spacing: .14em; }
  #cr-dp-card button.alt { border-color: rgba(255,255,255,.2); background: rgba(255,255,255,.04); color: #c9d6cf; }
  .cr-dp-inv { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-46%) scale(.96); opacity: 0; transition: opacity .3s, transform .3s; z-index: 4100; width: min(92vw, 400px); padding: 18px 20px 16px; border-radius: 3px; text-align: center;
    background: radial-gradient(ellipse at 50% 0%, rgba(138,255,193,.2), transparent 62%), linear-gradient(170deg, rgba(10,22,18,.98), rgba(6,9,10,.99));
    border: 1px solid rgba(138,255,193,.4); border-top: 2px solid #8affc1; box-shadow: 0 24px 60px rgba(0,0,0,.8), 0 0 40px rgba(138,255,193,.12); color: #e2efe8; font: 500 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; }
  .cr-dp-inv {box-sizing:border-box;max-height:92dvh;overflow:auto;box-shadow:0 22px 60px #000c,0 0 0 110vmax #060a10ba}
  body:has(> #cr-story-ending.on, > #cr-cine) #cr-dp-inv[data-automatic] { visibility: hidden; }
  .cr-dp-inv.on { opacity: 1; transform: translate(-50%,-50%) scale(1); }
  .cr-dp-inv .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #8affc1; }
  .cr-dp-inv .big { font-size: 38px; line-height: 1; margin: 8px 0 2px; filter: drop-shadow(0 0 12px rgba(138,255,193,.6)); }
  .cr-dp-inv .h { font: 600 26px/1.15 'Cinzel', serif; color: #effff6; margin: 4px 0 8px; }
  .cr-dp-inv .s { color: rgba(226,239,232,.85); }
  .cr-dp-inv b { color: #f3d478; }
  .cr-dp-inv ul { list-style: none; margin: 10px auto 6px; padding: 0; text-align: left; display: inline-block; font-size: 12px; color: #cfe6da; }
  .cr-dp-inv li { margin: 3px 0; }
  .cr-dp-inv .acts { display: flex; gap: 8px; justify-content: center; margin-top: 12px; flex-wrap: wrap; }
  .cr-dp-inv button { all: unset; cursor: pointer; padding: 9px 16px; border-radius: 2px; border: 1px solid rgba(138,255,193,.6); background: linear-gradient(180deg,#1e4636,#0c1e18); color: #dfffee; font: 600 11.5px 'Cinzel', serif; letter-spacing: .12em; }
  .cr-dp-inv button.alt { border-color: rgba(255,255,255,.2); background: rgba(255,255,255,.04); color: #c9d6cf; }
  body.touch-ui .cr-dp-inv { padding: 14px 14px 12px; font-size: 11.5px; }
  body.touch-ui .cr-dp-inv .h { font-size: 21px; }
  body.touch-ui .cr-dp-inv ul { font-size: 11px; }
  .cr-dp .go.new { box-shadow: 0 0 0 1px rgba(138,255,193,.6), 0 0 14px rgba(138,255,193,.45); animation: crDpPulse 1.6s ease-in-out infinite; }
  .cr-dp .go .nw { margin-left: 6px; padding: 1px 5px; border-radius: 2px; background: #8affc1; color: #06140e; font-size: 9px; letter-spacing: .1em; }
  body.cr-in-depths #cr-climate { display: none !important; }
  @keyframes crDpPulse { 50% { box-shadow: 0 0 0 1px rgba(138,255,193,.9), 0 0 22px rgba(138,255,193,.7); } }
  `;
  function ensureCss() { if (document.getElementById('cr-dp-css')) return; const s = document.createElement('style'); s.id = 'cr-dp-css'; s.textContent = CSS; document.head.appendChild(s); }

  // camps never wake around the chamber (its props are cleared in world_core's LANDMARK_CLEARS)
  if (window.ChronoWorld && ChronoWorld.WorldGen && !ChronoWorld.WorldGen.prototype._dpCamps) {
    const cn = ChronoWorld.WorldGen.prototype.campsNear;
    ChronoWorld.WorldGen.prototype.campsNear = function (x, z, r) {
      const out = cn.apply(this, arguments);
      if (r < 20 || Math.hypot(x - CH.x, z - CH.z) > r + 70) return out;
      if (Math.hypot(x - CH.x, z - CH.z) < WALL_R + 8) return [];             // from inside the chamber: no camps wake at all
      return out.filter((c) => Math.hypot(c.x - CH.x, c.z - CH.z) > 64);
    };
    ChronoWorld.WorldGen.prototype._dpCamps = true;
  }

  const orig = {};
  ['getMobById', 'updateStoryTrackerUI', 'updateMMOWorld', 'respawnAtGraveyard', 'updateAutoHunt', 'currentMMOZone', 'resolveObstacleCollisions', 'updateFoliage', 'drawMinimap', 'onZoneEntered', 'climateTick'].forEach((k) => { orig[k] = GP[k]; });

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
    dpSite() { return { x: CH.x, z: CH.z }; },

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
      document.querySelectorAll('#cr-dp-card, #cr-dp-inv').forEach((x) => x.remove());
      if (this.closeModals) this.closeModals(true);
      if (this._ah && this._ah.on && this.ahRelease) this.ahRelease(true);
      this.dpChamber(true);
      this.dpGoFloor(true);
      if (this.addChatMessage) this.addChatMessage('Rift Depths', `🕳 ${esc(p.name || 'A hero')} descends into the Rift Depths from Floor ${F}.`, 'sys-boss');
      if (this.saveMMOState) this.saveMMOState();
    },

    // the next floor of the chamber: monsters from a new late-game zone every 10 floors
    dpGoFloor(first) {
      const R = this._dp; if (!R) return;
      const F = R.floor, z = this.dpZone(F);
      const site = this.dpSite();
      const bi = Math.floor((F - 1) / 10) % BANDS.length;
      const moved = first || R.band !== bi;
      R.zone = z && z.id; R.band = bi; R.site = site; R.phase = 'wait'; R.t = 0; R.ids = [];
      this.dpPortal(false);
      if (first) this.dpTeleport(ENTRY.x, ENTRY.z);
      this.dpTint(BAND_COL[bi]);
      const band = BANDS[bi];
      const mi = modOf(F), mod = mi ? MODS[mi - 1] : null;
      if (this.epicCallout) this.epicCallout(isBossFloor(F) ? `FLOOR ${F} · DEPTH WARDEN` : `FLOOR ${F}`, '#8affc1');
      if (moved && this.showLootToast) this.showLootToast(`🕳 ${band}`);
      if (mod && this.addChatMessage) this.addChatMessage('Rift Depths', `${mod.icon} Floor ${F} modifier: ${mod.name}. ${mod.d}.`, 'sys-boss');
      if (this.epicFlash) this.epicFlash(0.35, 380, '#8affc1');
      if (this.audio && this.audio.playSpell) { try { this.audio.playSpell('warp'); } catch (e) { /* audio */ } }
      if (_v && this.vfxShock) this.vfxShock(_v.set(site.x, 0, site.z), ARENA + 3, 4, 0x8affc1, 0xffffff, { r0: 1, dur: 0.9 });
      R.spawnAt = performance.now() + (first ? 1600 : 1100);
      this.updateStoryTrackerUI?.();
    },
    dpTeleport(x, z) {
      const p = this.player; if (!p) return;
      // Translate the camera spring with the player. Otherwise the first frames
      // after a long jump look across the unloaded space between the two maps.
      const origin = p.pos.clone();
      p.pos.set(x, 0, z);
      p.vy = 0; p.grounded = true; p.jumpTimer = 0; p.isJumping = false;
      if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
      if (this.camera && this._camBase) {
        const height = this.terrainVisualHeight?.(p.pos.x,p.pos.z) || 0;
        const delta = origin.sub(p.pos);
        delta.y += (this._camTerrY || 0) - height;
        this._camTerrY = height;
        this._camBase.sub(delta);
        this.camera.position.sub(delta);
        this._camVel?.set(0,0,0);
      }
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
        const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * (ARENA - 6);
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
      if (why === 'exit' && this.player && !this.player.dead) { this.dpTeleport(GATE_OUT.x, GATE_OUT.z); this.dpSkirt(false); }
      if (this.saveMMOState) this.saveMMOState();
      this.dpSummary(why, R, cleared, D);
      if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
    },
    dpSummary(why, R, cleared, D) {
      ensureCss();
      document.querySelectorAll('#cr-dp-card').forEach((x) => x.remove());
      const c = document.createElement('div'); c.id = 'cr-dp-card';
      const count = Math.max(0, cleared - R.start + 1);
      const head = why === 'fell' ? 'The Depths Claim You' : count ? 'Beyond the Veil' : 'Return to the Bastion';
      const cp = this.dpCheckpoint();
      c.innerHTML = `<section class="dp-report" role="dialog" aria-label="Rift Depths results">
        <div class="k">RIFT DEPTHS · RUN COMPLETE</div><div class="h">${head}</div>
        <div class="dp-tally">
          <span><b>${count}</b>Floors cleared</span>
          <span><b>+${(R.paragonXP || 0).toLocaleString()}</b>Paragon XP</span>
          <span><b>${this.paragonState().lv}</b>Paragon level</span>
        </div>
        <div>Deepest floor <b>${D?.best || 0}</b> · Next run starts at <b>floor ${cp}</b></div>
        <div class="acts">${this.paragonUnspent() > 0 ? '<button type="button" data-a="points">Spend points</button>' : ''}<button type="button" data-a="again">Descend again</button><button type="button" class="alt" data-a="close">Close</button></div>
      </section>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        e.stopPropagation(); c.remove();
        if (b.dataset.a === 'points') this.openJourney?.('paragon');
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
      if (!inCh(p.pos.x, p.pos.z, 8)) { this.dpEnd('left'); return; }
      if (R.phase !== 'enter' && Math.hypot(p.pos.x - EXIT.x, p.pos.z - EXIT.z) < 2.2) { this.dpEnd('exit'); return; }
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

    // ---- the place: the sealed chamber and the gate in the Bastion -------------------------------------
    // a small canvas texture (cached)
    dpTex(key, w, h, draw, rep) {
      const C = this._dpTexC || (this._dpTexC = {});
      if (C[key]) return C[key];
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(cv);
      if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
      t.anisotropy = 4;
      return (C[key] = t);
    },
    dpGlowTex() {
      return this.dpTex('glow', 128, 128, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.75)'); r.addColorStop(0.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, w, w);
      });
    },
    dpSwirlTex(key, c1, c2) {
      return this.dpTex(key, 256, 256, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
        r.addColorStop(0, '#ffffff'); r.addColorStop(0.18, c1); r.addColorStop(0.7, c2); r.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = r; g.fillRect(0, 0, w, w);
        g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        for (let k = 0; k < 7; k++) {
          g.strokeStyle = k % 2 ? 'rgba(255,255,255,.35)' : c1; g.lineWidth = 3 + (k % 3) * 2;
          g.beginPath();
          for (let t = 0; t <= 1.001; t += 0.02) {
            const a = k / 7 * Math.PI * 2 + t * 4.2, rr = 8 + t * (w / 2 - 14);
            const x = w / 2 + Math.cos(a) * rr, y = w / 2 + Math.sin(a) * rr;
            if (t === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
      });
    },
    dpLabelTex(key, big, small, col) {
      return this.dpTex(key, 512, 128, (g, w) => {
        g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 10;
        g.font = '700 54px Cinzel, Georgia, serif'; g.fillStyle = col; g.fillText(big, w / 2, 62);
        g.font = '600 26px "Plus Jakarta Sans", Arial, sans-serif'; g.fillStyle = '#e8f3ee'; g.fillText(small, w / 2, 104);
      });
    },
    dpStoneMat(key, base, rep) {
      const tex = this.dpTex('st_' + key, 256, 256, (g, w, h) => {
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        const rows = 6, bh = h / rows;
        for (let r = 0; r < rows; r++) {
          const off = (r % 2) * 32;
          for (let x = -64; x < w; x += 64) {
            const v = 18 + ((x * 7 + r * 13 + 640) % 17);
            g.fillStyle = `rgba(255,255,255,${v / 900})`; g.fillRect(x + off + 2, r * bh + 2, 60, bh - 4);
            g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + off + 2, r * bh + bh - 6, 60, 4);
          }
          g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, r * bh, w, 2);
          for (let x = -64; x < w; x += 64) g.fillRect(x + off, r * bh, 2, bh);
        }
      }, rep);
      return new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.92, metalness: 0.02 });
    },

    // the chamber: built when a hero comes near it (or enters), dropped when far away
    dpChamber(show) {
      if (!window.THREE || !this.scene) return null;
      if (!show) {
        if (this._dpCh) { this.scene.remove(this._dpCh); this._dpCh.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this._dpCh = null; }
        return null;
      }
      if (this._dpCh) return this._dpCh;
      const G = new THREE.Group(); G.position.set(CH.x, 0, CH.z); G.name = 'rift-depths';
      const CW = window.ChronoWorld;
      const rnd = CW && CW.mulberry32 ? CW.mulberry32(9071) : Math.random;
      const flats = [];
      // floor: concentric flagstones, cracked, the old seal around the dais
      const floorTex = this.dpTex('floor', 1024, 1024, (g, w) => {
        const c = w / 2, R = w / 2;
        g.fillStyle = '#17141f'; g.fillRect(0, 0, w, w);
        const rr = CW && CW.mulberry32 ? CW.mulberry32(4411) : Math.random;
        const rings = [0, 0.17, 0.3, 0.43, 0.56, 0.7, 0.84, 1.0];
        for (let k = 0; k < rings.length - 1; k++) {
          const r0 = rings[k] * R, r1 = rings[k + 1] * R, n = Math.max(6, Math.round(6 + k * 7));
          for (let i = 0; i < n; i++) {
            const a0 = i / n * Math.PI * 2 + k * 0.21, a1 = (i + 1) / n * Math.PI * 2 + k * 0.21;
            const l = 30 + Math.floor(rr() * 20);
            g.fillStyle = `rgb(${l + 6},${l},${l + 14})`;
            g.beginPath(); g.arc(c, c, r1 - 3, a0 + 0.012, a1 - 0.012); g.arc(c, c, r0 + 3, a1 - 0.012, a0 + 0.012, true); g.closePath(); g.fill();
            g.fillStyle = 'rgba(255,255,255,.04)';
            g.beginPath(); g.arc(c, c, r1 - 3, a0 + 0.012, a1 - 0.012); g.arc(c, c, r1 - 9, a1 - 0.012, a0 + 0.012, true); g.closePath(); g.fill();
          }
        }
        g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5;
        for (let i = 0; i < 26; i++) {
          let x = c + (rr() - 0.5) * w * 0.9, y = c + (rr() - 0.5) * w * 0.9;
          g.beginPath(); g.moveTo(x, y);
          for (let j = 0; j < 5; j++) { x += (rr() - 0.5) * 50; y += (rr() - 0.5) * 50; g.lineTo(x, y); }
          g.stroke();
        }
        g.strokeStyle = 'rgba(138,255,193,.16)'; g.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2;
          g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.2, c + Math.sin(a) * R * 0.2); g.lineTo(c + Math.cos(a) * R * 0.66, c + Math.sin(a) * R * 0.66); g.stroke();
        }
      });
      const floor = new THREE.Mesh(new THREE.RingGeometry(0.4, WALL_R + 0.8, 72, 22), new THREE.MeshStandardMaterial({ map: floorTex, color: 0x5e5870, roughness: 0.95, metalness: 0.02 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.14; floor.receiveShadow = true; G.add(floor);
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.7, 0.22, 48, 1), this.dpStoneMat('dais', '#2c2737', [6, 1]));
      dais.position.y = 0.12; dais.receiveShadow = true; G.add(dais);
      // glowing rune rings (they take the band's colour)
      const runeMat = new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      [5.2, 12.4, 19.6].forEach((r, i) => {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r - (i ? 0.1 : 0.16), r + (i ? 0.1 : 0.16), 120, 1), runeMat);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.26 + i * 0.01; G.add(ring); flats.push(ring);
      });
      // walls: dark masonry with a coping, buttresses with crystals and braziers
      const wallMat = this.dpStoneMat('wall', '#2e2a39', [2, 2]);
      const copeMat = new THREE.MeshStandardMaterial({ color: 0x1d1a25, roughness: 0.9 });
      // stones between the camera and the hero fade out (the camera sits outside the walls)
      const wallFade = wallMat.clone(); wallFade.transparent = true; wallFade.opacity = 0.14; wallFade.depthWrite = false;
      const copeFade = copeMat.clone(); copeFade.transparent = true; copeFade.opacity = 0.14; copeFade.depthWrite = false;
      const cut = [];
      const N = 36, seg = (2 * Math.PI * (WALL_R + 0.8)) / N;
      for (let i = 0; i < N; i++) {
        const a = (i + 0.5) / N * Math.PI * 2, H = 7 + rnd() * 1.4;
        const w = new THREE.Mesh(new THREE.BoxGeometry(seg * 1.05, H, 1.6), wallMat);
        w.position.set(Math.cos(a) * (WALL_R + 0.8), H / 2, Math.sin(a) * (WALL_R + 0.8)); w.rotation.y = -a - Math.PI / 2;
        w.receiveShadow = true; G.add(w);
        const cp = new THREE.Mesh(new THREE.BoxGeometry(seg * 1.08, 0.45, 2.1), copeMat);
        cp.position.set(w.position.x, H + 0.2, w.position.z); cp.rotation.y = w.rotation.y; G.add(cp);
        cut.push({ dx: Math.cos(a), dz: Math.sin(a), solid: [[w, wallMat, wallFade], [cp, copeMat, copeFade]], hide: [] });
      }
      const glow = this.dpGlowTex();
      const crystMat = new THREE.MeshStandardMaterial({ color: 0x8affc1, emissive: 0x2ad18a, emissiveIntensity: 1.4, roughness: 0.3 });
      const flameMat = new THREE.SpriteMaterial({ map: glow, color: 0x8affc1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const flames = [], crystals = [];
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + Math.PI / 2 + Math.PI / 9;   // none in front of the exit arch
        const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 10.5, 2.6), wallMat);
        b.position.set(Math.cos(a) * (WALL_R + 1.1), 5.25, Math.sin(a) * (WALL_R + 1.1)); b.rotation.y = -a; G.add(b);
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), crystMat);
        c.position.set(b.position.x, 11.6, b.position.z); G.add(c); crystals.push(c);
        const bx = Math.cos(a) * (WALL_R - 0.9), bz = Math.sin(a) * (WALL_R - 0.9);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.28, 0.5, 12), copeMat); bowl.position.set(bx, 2.3, bz); G.add(bowl);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.1, 8), copeMat); post.position.set(bx, 1.05, bz); G.add(post);
        const fl = new THREE.Sprite(flameMat); fl.position.set(bx, 3.0, bz); fl.scale.set(2.2, 2.8, 1); G.add(fl); flames.push(fl);
        cut.push({ dx: Math.cos(a), dz: Math.sin(a), solid: [[b, wallMat, wallFade]], hide: [c] });
      }
      // the exit arch on the north wall
      const ex = EXIT.x - CH.x, ez = EXIT.z - CH.z;
      [-2.5, 2.5].forEach((dx) => { const pl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6.4, 1.2), wallMat); pl.position.set(ex + dx, 3.2, ez - 1.2); G.add(pl); });
      const lin = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.1, 1.5), copeMat); lin.position.set(ex, 6.9, ez - 1.2); G.add(lin);
      const exitPortal = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 5.6), new THREE.MeshBasicMaterial({ map: this.dpSwirlTex('swirlGold', '#ffd27a', 'rgba(120,70,200,.75)'), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      exitPortal.position.set(ex, 3.0, ez - 1.0); G.add(exitPortal);
      const exitPad = new THREE.Mesh(new THREE.RingGeometry(1.1, 2.1, 40, 1), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      exitPad.rotation.x = -Math.PI / 2; exitPad.position.set(ex, 0.28, ez); G.add(exitPad);
      const exitLbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dpLabelTex('lblExit', 'EXIT', 'back to the Bastion', '#ffd27a'), transparent: true, depthWrite: false, depthTest: false }));
      exitLbl.position.set(ex, 8.6, ez - 1.0); exitLbl.scale.set(6, 1.5, 1); exitLbl.renderOrder = 5; G.add(exitLbl);
      // darkness on the ground beyond the walls (only while the local hero is inside); at ground level so
      // it never comes between the camera and the hero, even when the camera swings outside the walls
      const skirt = new THREE.Mesh(new THREE.RingGeometry(WALL_R + 1.2, WALL_R + 150, 96, 30), new THREE.MeshBasicMaterial({ color: 0x06050b, side: THREE.DoubleSide }));
      skirt.rotation.x = -Math.PI / 2; skirt.position.y = 0.7; skirt.visible = false; G.add(skirt);
      G.userData = { flats, runeMat, flameMat, flames, crystals, exitPortal, exitPad, skirt, cut };
      this.scene.add(G);
      this._dpCh = G;
      if (this._dp) this.dpTint(BAND_COL[this._dp.band || 0]);
      return G;
    },
    dpCutaway(on) {
      const G = this._dpCh, cam = this.camera; if (!G) return;
      let cx = 0, cz = 0;
      if (on && cam) { cx = cam.position.x - CH.x; cz = cam.position.z - CH.z; const d = Math.hypot(cx, cz); if (d < WALL_R - 2) on = false; else { cx /= d; cz /= d; } }
      G.userData.cut.forEach((c) => {
        const fade = on && c.dx * cx + c.dz * cz > 0.42;
        if (c.fade === fade) return; c.fade = fade;
        c.solid.forEach(([m, a, b]) => { m.material = fade ? b : a; });
        c.hide.forEach((m) => { m.visible = !fade; });
      });
    },
    dpTint(col) {
      const G = this._dpCh; if (!G) return;
      G.userData.runeMat.color.setHex(col); G.userData.flameMat.color.setHex(col);
    },
    dpSkirt(on) { const G = this._dpCh; if (G && G.userData.skirt.visible !== on) G.userData.skirt.visible = on; },

    // the Depths Gate east of the Bastion's walls
    dpGateBuild() {
      if (this._dpGate || !window.THREE || !this.scene) return;
      const G = new THREE.Group(); G.position.set(GATE.x, 0, GATE.z); G.name = 'rift-depths-gate';
      const stone = this.dpStoneMat('gate', '#3a3546', [1, 2]);
      const dark = new THREE.MeshStandardMaterial({ color: 0x1d1a25, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.1, 0.3, 40), stone); base.position.y = 0.15; base.receiveShadow = true; G.add(base);
      const steps = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.0, 0.14, 40), dark); steps.position.y = 0.07; G.add(steps);
      [-2.5, 2.5].forEach((dz) => {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 6.6, 1.15), stone); pl.position.set(0, 3.4, dz); pl.castShadow = true; G.add(pl);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 1.5), dark); cap.position.set(0, 6.85, dz); G.add(cap);
      });
      const lin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 6.6), dark); lin.position.set(0, 7.4, 0); lin.castShadow = true; G.add(lin);
      const key = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshStandardMaterial({ color: 0x8affc1, emissive: 0x2ad18a, emissiveIntensity: 1.5, roughness: 0.3 }));
      key.position.set(0, 8.6, 0); G.add(key);
      const swirl = this.dpSwirlTex('swirlTeal', '#8affc1', 'rgba(20,90,80,.8)');
      swirl.center.set(0.5, 0.5);
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 6.0), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      portal.position.set(0, 3.35, 0); portal.rotation.y = Math.PI / 2; G.add(portal);
      const pad = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.6, 44, 1), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.33; G.add(pad);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 70, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.13, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = 35; G.add(beam);
      const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dpLabelTex('lblGate', 'RIFT DEPTHS', 'Endless dungeon · Level 50', '#8affc1'), transparent: true, depthWrite: false, depthTest: false }));
      lbl.position.set(0, 10.6, 0); lbl.scale.set(7.6, 1.9, 1); lbl.renderOrder = 5; G.add(lbl);
      G.userData = { portal, pad, beam, key, lbl };
      this.scene.add(G);
      this._dpGate = G;
    },

    // walking into the gate: the entry card (Level 50) or a word about the seal
    dpGateTick() {
      const p = this.player, G = this._dpGate; if (!p || !G) return;
      const u = G.userData, t = performance.now() / 1000, L50 = this.dpUnlocked();
      u.portal.material.map.rotation = -t * 0.9;
      u.portal.material.opacity = L50 ? 0.78 + 0.12 * Math.sin(t * 2.2) : 0.32;
      u.pad.rotation.z = t * 0.6; u.key.rotation.y = t * 1.2; u.key.position.y = 8.6 + Math.sin(t * 1.6) * 0.2;
      u.beam.visible = L50; u.beam.material.opacity = 0.1 + 0.05 * Math.sin(t * 1.3);
      const d = Math.hypot(p.pos.x - GATE.x, p.pos.z - GATE.z);
      if (d > 4.2) { this._dpGateArm = true; return; }
      if (d > 2.0 || !this._dpGateArm || this._dp || p.dead) return;
      this._dpGateArm = false;
      if (!L50) { if (this.showLootToast) this.showLootToast(`🕳 The Rift Depths are sealed until Level ${CAP} (you are ${p.level || 1}).`); return; }
      if (this._ah && this._ah.on) return;                                    // Auto-Hunt walking past
      this.dpEntryCard('gate');
    },
    // where to start; also the Level 50 invitation
    dpEntryCard(why) {
      ensureCss();
      document.querySelectorAll('#cr-dp-card, #cr-dp-inv').forEach((x) => x.remove());
      const D = this.dpState() || {}, cp = this.dpCheckpoint();
      const inv = why === 'invite' || why === 'unlock';
      const c = document.createElement('div'); c.id = 'cr-dp-inv'; c.className = 'cr-dp-inv';
      if(inv)c.dataset.automatic='1';
      c.innerHTML = `<div class="k">${inv ? 'LEVEL 50 · UNLOCKED' : 'ENDLESS DUNGEON'}</div>
        <div class="h">Rift Depths</div>
        <div class="s">Every kill earns Paragon XP. Each new Paragon level gives you a point to spend in Journey. There’s no level limit.</div>
        <ul><li>Every floor · Gold and gear</li><li>Every fifth floor · Defeat the Warden to save a checkpoint</li><li>Wardens drop Chrono Shards from floor 10 and can drop Chrono gear from floor 20.</li></ul>
        <div class="s">No timer. Use the exit arch to leave with your spoils.</div>
        ${D.best ? `<div class="s">Deepest so far: <b>Floor ${D.best}</b></div>` : ''}
        <div class="acts"><button type="button" data-a="go">${cp > 1 ? `Descend · Floor ${cp}` : 'Enter the Depths'}</button>${cp > 1 ? '<button type="button" class="alt" data-a="f1">Floor 1</button>' : ''}${inv && !this.dpNearGate() ? '<button type="button" class="alt" data-a="gate">Show me the gate</button>' : ''}<button type="button" class="alt" data-a="close">${inv ? 'Later' : 'Not now'}</button></div>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        e.stopPropagation(); c.remove();
        const a = b.dataset.a;
        if (a === 'go') this.dpRequest(cp); else if (a === 'f1') this.dpRequest(1);
        else if (a === 'gate') this.dpToGate();
      });
      document.body.appendChild(c);
      requestAnimationFrame(() => c.classList.add('on'));
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (e) { /* audio */ } }
    },
    dpNearGate() { const p = this.player; return !!p && Math.hypot(p.pos.x - GATE.x, p.pos.z - GATE.z) < 30; },
    dpToGate() {
      const p = this.player; if (!p || p.dead || this._dp) return;
      if (performance.now() - (this._lastCombatTime || -1e9) < 4000) { if (this.showLootToast) this.showLootToast('🕳 Leave combat first.'); return; }
      this.dpTeleport(GATE_OUT.x - 3, GATE_OUT.z);
      if (this.showLootToast) this.showLootToast('🕳 The Depths Gate: walk into it to descend.');
    },
    // the Level 50 invitation: on reaching 50, and once a day until the first run
    dpInvite(why) {
      if (!this.dpUnlocked() || this._dp) return false;
      try { localStorage.setItem('cr_dp_inv', new Date().toDateString()); } catch (e) { /* storage blocked */ }
      this._dpInvDone = true;
      this.dpEntryCard(why === 'unlock' ? 'unlock' : 'invite');
      if (this.addChatMessage) this.addChatMessage('Lyra', '🕳 Something stirs beneath Ashenvale: the Rift Depths are open to you. Their gate stands just east of the Bastion walls.', 'sys-boss');
      if (this.spawnVFXFlipbook && this.player) this.spawnVFXFlipbook('eldenring', this.player.pos, 4.5, 0.7, 0x8affc1);
      return true;
    },
    dpInviteTick(dt) {
      if (this.mmoState?.endingPending || performance.now()<this._cineHandoffUntil) return false;
      const D = this.dpState(), p = this.player; if (!D || !p || this._dpInvDone || !this.dpUnlocked() || (D.runs || 0) > 0) return;
      this._dpInvT = (this._dpInvT || 0) + dt;
      if (this._dpInvT < 25) return;
      let day = null; try { day = localStorage.getItem('cr_dp_inv'); } catch (e) { day = 'x'; }
      if (day === new Date().toDateString()) { this._dpInvDone = true; return; }
      if (this.cutsceneActive || this.isAnyModalOpen || this._op || p.dead) return;
      if (document.querySelector('.cr-eng-card, #cr-daily.on, #cr-lvl-card, #cr-wb-card, #cr-asc, #cr-wtp.on, #cr-unlock.on, #cr-away.on, #cr-ahoffer.on, #cr-bye, #cr-dp-card, #cr-dp-inv')) return;
      if (performance.now() - (this._lastCombatTime || -1e9) < 6000) return;
      this.dpInvite('invite');
    },

    // every frame: build what's near, animate it, keep the chamber sealed
    dpWorldTick(dt) {
      const p = this.player; if (!p) return;
      if (Math.hypot(p.pos.x, p.pos.z) < 160) { this.dpGateBuild(); this.dpGateTick(); }
      const dCh = Math.hypot(p.pos.x - CH.x, p.pos.z - CH.z);
      if (dCh < 170 || this._dp) this.dpChamber(true); else if (dCh > 240 && this._dpCh) this.dpChamber(false);
      const G = this._dpCh;
      if (G) {
        const u = G.userData, t = performance.now() / 1000;
        u.runeMat.opacity = 0.4 + 0.18 * Math.sin(t * 1.4);
        u.flames.forEach((f, i) => { const k = 1 + 0.14 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i); f.scale.set(2.2 * k, 2.8 * k, 1); });
        u.crystals.forEach((c, i) => { c.rotation.y = t * 0.8 + i; });
        u.exitPortal.material.opacity = 0.7 + 0.15 * Math.sin(t * 2.0); u.exitPad.rotation.z = -t * 0.5;
        this.dpSkirt(dCh < WALL_R + 1.5);
        this.dpCutaway(dCh < WALL_R + 6);
      }
      // nobody stays in the chamber without a run (a saved position, a stray teleport): out to the gate
      if (!this._dp && dCh < WALL_R + 0.5 && !p.dead && !this.cutsceneActive) {
        this._dpOutT = (this._dpOutT || 0) + dt;
        if (this._dpOutT > 0.8) { this._dpOutT = 0; this.dpTeleport(GATE_OUT.x, GATE_OUT.z); if (this.showLootToast) this.showLootToast('🕳 The Depths seal behind you.'); }
      } else this._dpOutT = 0;
    },

    // inside the chamber: its own name and a dark sky
    currentMMOZone() {
      const z = orig.currentMMOZone.apply(this, arguments);
      const p = this.player;
      if (!z || !p || !inCh(p.pos.x, p.pos.z, 4)) return z;
      if (!this._dpZone || this._dpZone._base !== z) this._dpZone = Object.assign(Object.create(z), { name: 'The Rift Depths', icon: '🕳', sky: DSKY, _base: z });
      return this._dpZone;
    },
    // entering the chamber is not entering the Citadel: no region banner, story beats or climate
    onZoneEntered(zone, inTown) {
      const p = this.player;
      if (!inTown && p && inCh(p.pos.x, p.pos.z, 4)) {
        const t = document.getElementById('hud-zone-title'); if (t) t.textContent = '🕳 THE RIFT DEPTHS';
        const l = document.getElementById('hud-zone-level'); if (l) l.textContent = 'Endless dungeon';
        return undefined;
      }
      return orig.onZoneEntered ? orig.onZoneEntered.apply(this, arguments) : undefined;
    },
    climateTick(dt) {
      const p = this.player, inside = !!(p && inCh(p.pos.x, p.pos.z, 4));
      document.body.classList.toggle('cr-in-depths', inside);
      if (inside) { ensureCss(); this._climateSlow = 0; this._climateWeak = 0; this._climateVuln = 0; if (this._climate) this._climate.zone = null; return undefined; }
      return orig.climateTick ? orig.climateTick.apply(this, arguments) : undefined;
    },
    // the chamber's walls and the gate's pillars are solid
    resolveObstacleCollisions(pos, entityRadius) {
      const r = orig.resolveObstacleCollisions.apply(this, arguments);
      const er = entityRadius == null ? 0.55 : entityRadius;
      const dx = pos.x - CH.x, dz = pos.z - CH.z, d = Math.hypot(dx, dz);
      if (d > WALL_R - 3 && d < WALL_R + 5) {
        const inner = WALL_R - 0.5 - er, outer = WALL_R + 2.4 + er, mid = WALL_R + 0.9;
        let to = 0;
        if (d > inner && d <= mid) to = inner; else if (d > mid && d < outer) to = outer;
        if (to) { const k = to / (d || 1); pos.x = CH.x + dx * k; pos.z = CH.z + dz * k; }
      }
      if (Math.abs(pos.x - GATE.x) < 4 && Math.abs(pos.z - GATE.z) < 5) {
        [-2.5, 2.5].forEach((oz) => {
          const oz2 = GATE.z + oz, ddx = pos.x - GATE.x, ddz = pos.z - oz2, dd = Math.hypot(ddx, ddz), m = 0.85 + er;
          if (dd < m) { const k = m / (dd || 0.001); pos.x = GATE.x + ddx * k; pos.z = oz2 + ddz * k; }
        });
      }
      return r;
    },
    // no grass through the chamber's floor
    updateFoliage(dt) {
      const r = orig.updateFoliage ? orig.updateFoliage.apply(this, arguments) : undefined;
      const p = this.player, U = this.grassU;
      if (p && U && U.uClearSite && Math.hypot(p.pos.x - CH.x, p.pos.z - CH.z) < 140) U.uClearSite.value.set(CH.x, CH.z, WALL_R + 2.5, WALL_R + 5);
      return r;
    },
    // the gate on the minimap (pinned to the edge for Level 50s near the Bastion while it's out of view)
    drawMinimap(ctx) {
      const r = orig.drawMinimap.apply(this, arguments);
      try {
        const p = this.player; if (!p || !ctx) return r;
        const sc = 70 / 110;
        const mark = (wx, wz, pin, col) => {
          let dx = (wx - p.pos.x) * sc, dz = (wz - p.pos.z) * sc;
          const d = Math.hypot(dx, dz);
          if (d > 60) { if (!pin) return; dx *= 60 / d; dz *= 60 / d; }
          const x = 70 + dx, y = 70 + dz;
          ctx.save();
          ctx.beginPath(); ctx.arc(x, y, 6.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(6,20,16,.92)'; ctx.fill();
          ctx.lineWidth = 1.8; ctx.strokeStyle = col; ctx.stroke();
          ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
          ctx.restore();
        };
        mark(GATE.x, GATE.z, this.dpUnlocked() && !this._dp && Math.hypot(p.pos.x, p.pos.z) < 700, '#8affc1');
        if (this._dp) mark(EXIT.x, EXIT.z, false, '#ffd27a');
      } catch (e) { /* cosmetic */ }
      return r;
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
        if (this.mmoState.endingPending || (!this._dp && this.mmoState.endingChoice && this.dpUnlocked())) return r;
        if (!this.dpUnlocked()) {
          wrap.innerHTML = `<div class="cr-dp"><button class="go off">Rift Depths open at Level ${CAP}</button></div>`;
        } else if (this._dp) {
          wrap.innerHTML = `<div class="cr-dp"><button class="go" data-dp="leave">Leave the Depths (Floor ${this._dp.floor})</button></div>`;
        } else {
          const cp = this.dpCheckpoint();
          const nw = !(D.runs > 0);
          wrap.innerHTML = `<div class="cr-dp"><button class="go${nw ? ' new' : ''}" data-dp="${cp}">${nw ? 'Enter the Rift Depths' : `Rift Depths — Floor ${cp}`}${nw ? '<span class="nw">NEW</span>' : ''}</button>${cp > 1 ? '<button class="go alt" data-dp="1" title="Start from Floor 1">F1</button>' : ''}</div>` +
            `<div class="cr-dp-sub">${D.best ? `Deepest <b>Floor ${D.best}</b> · ` : ''}${nw ? 'endless dungeon · gate east of the Bastion' : 'Paragon XP · checkpoint every 5'}</div>`;
        }
        wrap.addEventListener('click', (e) => {
          const b = e.target.closest('[data-dp]'); if (!b) return;
          e.stopPropagation();
          if (b.dataset.dp === 'leave') this.dpEnd('exit'); else this.dpRequest(+b.dataset.dp);
        });
        if (this._dp) box.prepend(wrap); else box.appendChild(wrap);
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
      if (!this.isInWorld) return r;
      try {
        this.dpWorldTick(dt || 0.016);
        if (this._dp) this.dpTick(dt || 0.016); else this.dpInviteTick(dt || 0.016);
      } catch (e) { if (!this._dpErr) { this._dpErr = true; console.warn('[depths]', e); } }
      return r;
    }
  });
})();
