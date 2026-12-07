/* =============================================================================
 * Chrono-Rift — Rift Incursions: event-only world bosses on a clock
 *
 *  • SCHEDULE: an Incursion opens every 3 hours on the hour (UTC 00, 03, 06 … 21) and stays open
 *    20 minutes. Saturday 18:00 UTC is the GRAND INCURSION (boss 3 levels higher, double chest).
 *    Everyone in the world gets the same one at the same time: the zone and the arena spot are a
 *    pure function of the time slot and the world seed.
 *  • WARNING: 5 minutes before, a card and a chat line for every hero in the world, with one-tap
 *    TRAVEL (lands you at the edge of the arena). The quest tracker shows the next/current one and
 *    the world map and minimap get a pin.
 *  • THE BOSS: Nihilwing, the Void Wyrm (Ignaroth's model, reshaded: dark body, violet rim light,
 *    star specks, a violet aura, 1.3× bigger). Its VOID DIVE leaves pools that pull heroes in and
 *    hurt while you stand in them. Group scaling, part breaks and topple come from mmo_giants.js.
 *  • SYNC: the boss id is inc~slot~zone~level~x~z, so every client builds the same monster from it
 *    (like Rift Surge mobs) and the host's snapshots/casts drive it as usual.
 *  • REWARD: every hero who fought it (hit it, or was within 60 m when it fell) opens an Incursion
 *    Chest once per Incursion: a legendary (or mythic) piece, gold and Rift Sigils. The first kill
 *    ever gives the title "Voidbreaker" for good.
 *
 *  Save: mmoState.incursion = { kills, claimed: [slots] }
 *  Off switch: ?incursion=0 (or localStorage cr_incursion_off = 1). Testing: ?incursion=now (an
 *  Incursion that opened 5 s ago), ?incursion=soon (opens in 4m50s), ?inczone=<zone id>.
 *  window.CR_INCURSION.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('incursion') === '0';
  try { if (localStorage.getItem('cr_incursion_off') === '1') off = true; } catch (e) { /* storage blocked */ }

  const EVERY = 3 * 3600 * 1000, OPEN = 20 * 60 * 1000, WARN = 5 * 60 * 1000;
  const ZONES = ['badlands', 'frostpeak', 'breach', 'infernal', 'citadel'];   // the Void Wyrm hunts the late game
  const CAP = (M.WORLD && M.WORLD.levelCap) || 50;
  const SPAWN_R = 170, CHEST_R = 60;
  const VOID = { main: 0x9b4dff, accent: 0x38e8ff, core: 0xf3e8ff };
  const VOID_RAGE = { main: 0xff2a8a, accent: 0x9b4dff, core: 0xffe6f4 };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isHost = (g) => !!(g.isRoomHost || !g.remotePeers || g.remotePeers.size === 0);

  // testing: shift the clock so an Incursion is open (or about to open) right now
  let shift = 0;
  {
    const q = QP.get('incursion'), now = Date.now(), nextStart = Math.ceil(now / EVERY) * EVERY, curStart = Math.floor(now / EVERY) * EVERY;
    if (q === 'now') shift = (curStart + 5000) - now;                     // now + shift = slot start + 5 s
    else if (q === 'soon') shift = (nextStart - 290000) - now;
  }
  const clock = () => Date.now() + shift;

  const slotOf = (t) => Math.floor(t / EVERY);
  const isGrand = (slot) => { const d = new Date(slot * EVERY); return d.getUTCDay() === 6 && d.getUTCHours() === 18; };

  // the Void Wyrm: Ignaroth reshaded, with the Void Dive (charge + pools) in its rotation
  function bossDef(lv, grand) {
    return {
      type: 'ember_wyrm', model: 'giant/ignaroth', name: 'Nihilwing', title: grand ? 'The Void Wyrm — Grand Incursion' : 'The Void Wyrm — Rift Incursion',
      lv, height: 16 * 1.3, hover: 0, incursion: true,
      phases: [
        { hp: 1.0, gap: 2.5, rotation: ['barrage', 'charge', 'meteors', 'quake'] },
        { hp: 0.6, gap: 2.2, rotation: ['nova', 'charge', 'barrage', 'meteors', 'charge'], say: 'The void hungers!' },
        { hp: 0.25, gap: 1.7, rotation: ['charge', 'meteors', 'nova', 'charge', 'quake'], enrage: true, say: 'Fall into nothing!' }
      ],
      names: { barrage: 'Null Breath', meteors: 'Starfall', nova: 'Event Horizon', quake: 'Wing of Night', charge: 'Void Dive' }
    };
  }

  // the first-kill title (star 0: earned only here, never in the Rift Cache)
  const COS = window.CR_GACHA && CR_GACHA.COS;
  if (COS && !COS.tt_voidbreaker) COS.tt_voidbreaker = { kind: 'title', star: 0, name: 'Voidbreaker', icon: '🌌', earned: true, how: 'Defeat Nihilwing in a Rift Incursion' };

  const info = { off, active: null, next: null, kills: 0 };
  window.CR_INCURSION = info;

  const CSS = `
  .cr-inc { margin-top: 6px; padding: 5px 7px; border-radius: 2px; background: rgba(155,77,255,.1); border-left: 2px solid #9b4dff;
    font: 600 11px/1.35 'Plus Jakarta Sans', Inter, sans-serif; color: #e9e4d8; }
  .cr-inc .h { display: flex; justify-content: space-between; gap: 6px; font: 800 9.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1.6px; color: #c79bff; }
  .cr-inc .h span:last-child { color: rgba(233,228,216,.6); letter-spacing: .5px; font-weight: 700; }
  .cr-inc.live .h span:first-child { color: #ff8ad8; animation: crIncPulse .8s ease-in-out infinite alternate; }
  .cr-inc b { color: #f3e8ff; }
  .cr-inc button { margin-top: 4px; padding: 3px 10px; border-radius: 999px; border: 1px solid #9b4dff; background: rgba(155,77,255,.22); color: #f3e8ff;
    font: 800 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: 1px; cursor: pointer; pointer-events: auto; }
  @keyframes crIncPulse { to { text-shadow: 0 0 10px rgba(255,138,216,.9); } }
  .cr-eng-card.cr-incc .k { color: #c79bff; }
  .cr-eng-card.cr-incc .big { filter: drop-shadow(0 0 14px rgba(155,77,255,.8)); }
  .cr-eng-card.cr-incc .rw { margin: 6px 0 2px; font: 700 12px/1.5 'Plus Jakarta Sans', Inter, sans-serif; color: #f3e8ff; }
  .cr-eng-card.cr-incc .bt { display: flex; gap: 8px; justify-content: center; }
  .cr-eng-card.cr-incc button.go { background: linear-gradient(180deg, #a865ff, #6a2fd0); color: #fff; border-color: #c79bff; }`;
  function ensureCss() {
    if (document.getElementById('cr-inc-css')) return;
    const st = document.createElement('style'); st.id = 'cr-inc-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  const fmt = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60;
    return h ? `${h}h ${mi}m` : mi ? `${mi}m ${String(se).padStart(2, '0')}s` : `${se}s`;
  };

  // ---- void look: dark body, violet rim, drifting star specks (object space, so they ride the body) ----
  const U = { uVT: { value: 0 } };
  function voidify(m) {
    if (!m.glbNode || m._voidDone === m.glbNode) return;
    m._voidDone = m.glbNode;
    const body = new THREE.Color(0x3a3448), em = new THREE.Color(0x2a0c66);
    (m.materials || []).forEach((mt) => {
      if (!mt || mt.userData.crVoid) return;
      mt.userData.crVoid = true;
      if (mt.color) mt.color.copy(body);
      if (mt.emissive) {
        mt.emissive.copy(em); mt.emissiveIntensity = 0.3;
        mt.userData.origEmissive = mt.emissive.clone(); mt.userData.origEmissiveIntensity = 0.3;
      }
      if (mt.metalness !== undefined) { mt.metalness = Math.min(mt.metalness, 0.2); mt.roughness = Math.max(mt.roughness || 0, 0.55); }
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : null;
      mt.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uVT = U.uVT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrVP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrVP; uniform float uVT;\nfloat crH(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }')
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            #ifndef FLAT_SHADED
            float crRim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 3.2);
            #else
            float crRim = 0.0;
            #endif
            vec3 crCell = floor(vCrVP * 60.0 + vec3(0.0, uVT * 0.35, 0.0));
            float crS = step(0.986, crH(crCell)) * (0.55 + 0.45 * sin(uVT * 3.0 + crH(crCell + 7.0) * 40.0));
            gl_FragColor.rgb = gl_FragColor.rgb * 0.8 + vec3(0.55, 0.22, 1.0) * crRim * 0.85 + vec3(0.85, 0.8, 1.0) * crS * 1.1;`);
      };
      mt.customProgramCacheKey = () => 'crvoid' + (prevKey ? prevKey() : '');
      mt.needsUpdate = true;
    });
  }

  const orig = {
    getMobById: GP.getMobById, upgradeEntityToGLB: GP.upgradeEntityToGLB, bossTheme: GP.bossTheme, onBossPhase: GP.onBossPhase,
    runBossAbility: GP.runBossAbility, applyDamageToMonster: GP.applyDamageToMonster, handleMonsterDeath: GP.handleMonsterDeath,
    updateMMOWorld: GP.updateMMOWorld, updateStoryTrackerUI: GP.updateStoryTrackerUI, getWorldMapQuestMarkers: GP.getWorldMapQuestMarkers,
    trackQuest: GP.trackQuest
  };
  if (off) return;

  Object.assign(GP, {
    incState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.incursion) S.incursion = { kills: 0, claimed: [] };
      if (!Array.isArray(S.incursion.claimed)) S.incursion.claimed = [];
      return S.incursion;
    },

    // an open spot for the arena, the same on every client. Only world-seed data counts (never what has been
    // built or streamed in so far): ridges, the zone's outpost/waypoint/boss lairs/sites, and its props. Of the ring
    // points that pass, the one with the least clutter around it wins.
    incSite(z, slot) {
      this._incSites = this._incSites || {};
      const key = z.id + ':' + (slot % 4);
      if (this._incSites[key]) return this._incSites[key];
      const wg = this.worldGen, S = (M.WORLD && M.WORLD.scale) || 1;
      const avoid = [z.outpost, z.worldBossPos, z.bossPos, z.waypoint].concat(z.sites || []).filter(Boolean);
      // strict = 2: dry ring and no camp near; 1: no camp check; 0: dry middle only
      const clutter = (x, zz, strict) => {
        if (wg.blockedAt && wg.blockedAt(x, zz)) return -1;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) { if (wg.blockedAt && wg.blockedAt(x + a * 30, zz + b * 30)) return -1; }
        if (wg.zoneAt && wg.zones[wg.zoneAt(x, zz).i] !== z) return -1;
        for (const a of avoid) if (Math.hypot(a[0] - x, a[1] - zz) < 80) return -1;
        // dry ground under the arena (lakes are wadeable, but not a place for this fight)
        if (wg.terrainHeight) {
          const wl = ((M.WORLD && M.WORLD.waterLevel) || 0) + 0.6;
          if (wg.terrainHeight(x, zz) < wl) return -1;
          if (strict >= 1) for (let k = 0; k < 8; k++) for (const rr of [14, 28]) { const a = k * Math.PI / 4; if (wg.terrainHeight(x + Math.cos(a) * rr, zz + Math.sin(a) * rr) < wl) return -1; }
        }
        if (strict >= 2) for (const c of (wg.camps || [])) if (!c.kind && Math.abs(c.x - x) < 50 && Math.abs(c.z - zz) < 50 && Math.hypot(c.x - x, c.z - zz) < 50) return -1;   // monster camps (boss camps roam: their lairs are in avoid)
        let n = 0;
        for (let cx = Math.floor((x - 30) / 64); cx <= Math.floor((x + 30) / 64); cx++) {
          for (let cz = Math.floor((zz - 30) / 64); cz <= Math.floor((zz + 30) / 64); cz++) {
            const ch = wg.chunk(cx, cz); if (!ch || !ch.obstacles) continue;
            for (const o of ch.obstacles) {
              const d = Math.hypot(o.x - x, o.z - zz) - (o.r || 1);
              if (d < 10) n += 6; else if (d < 26) n += 1;            // the middle must be clear, the ring mostly
            }
          }
        }
        return n;
      };
      let best = null, bestN = 1e9;
      const a0 = (slot % 4) * 1.7;
      for (let strict = 2; strict >= 0 && !best; strict--) {
        for (let ring = 0; ring < 12; ring++) {
          const r = (50 + ring * 26) * S;
          for (let k = 0; k < 16; k++) {
            const a = a0 + k * (Math.PI * 2 / 16) + ring * 0.37;
            const x = Math.round(z.center[0] + Math.cos(a) * r), zz = Math.round(z.center[1] + Math.sin(a) * r);
            const n = clutter(x, zz, strict);
            if (n >= 0 && n < bestN) { bestN = n; best = { x, z: zz }; }
          }
        }
      }
      const site = best || { x: Math.round(z.center[0] + 60 * S), z: Math.round(z.center[1]) };
      this._incSites[key] = site;
      return site;
    },

    // the Incursion at a moment: { slot, zone, site, lv, grand, start, end, phase: 'warn' | 'open' | null }
    incAt(t) {
      if (!this.worldGen || !this.worldGen.zones) return null;
      const zs = this.worldGen.zones;
      const at = (slot) => {
        const forced = QP.get('inczone');
        let z = forced && zs.find((q) => q.id === forced);
        if (!z) { const pool = ZONES.map((id) => zs.find((q) => q.id === id)).filter(Boolean); if (!pool.length) return null; z = pool[((slot * 7) % pool.length + pool.length) % pool.length]; }
        const grand = isGrand(slot);
        const lv = Math.min(CAP + 3, ((z.lv && z.lv[1]) || 25) + 3 + (grand ? 3 : 0));
        const site = this.incSite(z, slot);
        return { slot, zone: z, zi: zs.indexOf(z), site, lv, grand, start: slot * EVERY, end: slot * EVERY + OPEN };
      };
      const cur = slotOf(t);
      if (t - cur * EVERY < OPEN) { const e = at(cur); if (e) e.phase = 'open'; return e; }
      const e = at(cur + 1); if (!e) return null;
      e.phase = e.start - t <= WARN ? 'warn' : null;
      return e;
    },

    incId(e) { return `inc~${e.slot}~${e.zi}~${e.lv}~${e.site.x}~${e.site.z}`; },

    // this Incursion's Nihilwing has fallen (seen here, or this hero already opened its chest before a reload)
    incCleared(slot) {
      if ((this._incDead || {})[slot]) return true;
      const S = this.incState();
      return !!(S && S.claimed.includes(slot));
    },

    // the boss is built from its id, so every client agrees
    getMobById(id) {
      const mm = /^inc~(\d+)~(\d+)~(\d+)~(-?\d+)~(-?\d+)$/.exec(id || '');
      if (!mm) return orig.getMobById.apply(this, arguments);
      const ex = this.monsters.find((m) => m.id === id);
      if (ex) return ex;
      const slot = +mm[1], lv = +mm[3], x = +mm[4], z = +mm[5];
      if (this.incCleared(slot)) return null;
      if (Math.hypot(this.player.pos.x - x, this.player.pos.z - z) > SPAWN_R + 60) return null;
      const grand = isGrand(slot);
      const def = bossDef(lv, grand);
      const m = this.createWorldMob(id, { type: 'ember_wyrm', name: def.name, level: lv, bossDef: def, worldBoss: true }, x, z, null);
      if (!m) return m;
      m.isIncursion = true; m.incSlot = slot; m.incGrand = grand;
      m.arenaR = 40;
      if (grand) { m.maxHp = Math.round(m.maxHp * 1.25); m.hp = m.maxHp; }
      if (m.nameplateSprite && this.drawMobNameplate) this.drawMobNameplate(m);
      if (this.vfxPillar) this.vfxPillar(new THREE.Vector3(x, 0, z), 14, 2.2, VOID.main, VOID.core, 0);
      if (this.addChatMessage) this.addChatMessage('Rift Incursion', `🌌 Nihilwing, the Void Wyrm, tears out of the rift${grand ? ' — a GRAND Incursion!' : '!'}`, 'sys-boss');
      return m;
    },

    upgradeEntityToGLB(entity, modelKey, scale) {
      const r = orig.upgradeEntityToGLB.apply(this, arguments);
      if (entity && entity.isIncursion) { try { voidify(entity); } catch (e) { console.warn('[incursion] void look', e); } }
      return r;
    },

    bossTheme(m) {
      if (m && m.isIncursion) return m.enraged ? VOID_RAGE : VOID;
      return orig.bossTheme.apply(this, arguments);
    },

    onBossPhase(m, phaseIdx) {
      const r = orig.onBossPhase.apply(this, arguments);
      if (m && m.isIncursion && m.enraged && m.materials) m.materials.forEach((mt) => { if (mt.emissive) { mt.emissive.setHex(0xa0106a); mt.emissiveIntensity = 0.75; } });
      return r;
    },

    // VOID DIVE: the dive itself is the plain charge; where it passes it leaves three pools that pull
    runBossAbility(m, key, params) {
      const r = orig.runBossAbility.apply(this, arguments);
      if (!m || !m.isIncursion || key !== 'charge' || !params || params.tx == null) return r;
      const ab = M.ABILITIES.charge; if (!ab) return r;
      const ox = m.pos.x, oz = m.pos.z, dir = Math.atan2(params.tx - ox, params.tz - oz);
      const wind = (ab.windup || 1) * (m.enraged ? 0.82 : 1), L = ab.length || 20;
      setTimeout(() => {
        [0.35, 0.65, 0.95].forEach((u, i) => setTimeout(() => this.incPool(m, ox + Math.sin(dir) * L * u, oz + Math.cos(dir) * L * u), i * 120));
      }, wind * 1000 + 250);
      return r;
    },

    incPool(m, x, z) {
      if (!this.scene) return;
      const g = new THREE.Group(); g.position.set(x, 0.07, z);
      const mk = (geo, col, op, add) => {
        const mt = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
        const me = new THREE.Mesh(geo, mt); me.rotation.x = -Math.PI / 2; me.renderOrder = 3; g.add(me); return me;
      };
      const core = mk(new THREE.CircleGeometry(3.2, 40), 0x07030f, 0.88, false);
      const rim = mk(new THREE.RingGeometry(2.9, 3.5, 48), VOID.main, 0.9, true);
      const pull = mk(new THREE.RingGeometry(8.5, 9.0, 64), VOID.main, 0.3, true);
      const pull2 = mk(new THREE.RingGeometry(8.5, 9.0, 64), VOID.accent, 0.22, true);
      this.scene.add(g);
      this._incPools = this._incPools || [];
      this._incPools.push({ g, core, rim, pull, pull2, m, x, z, t: 0, life: 9, tick: 0.3 });
      if (this.vfxFlash) this.vfxFlash(new THREE.Vector3(x, 1, z), 4, VOID.main, VOID.core, 0.25);
    },

    updateIncPools(dt) {
      const P = this._incPools; if (!P || !P.length) return;
      const p = this.player;
      for (let i = P.length - 1; i >= 0; i--) {
        const o = P[i];
        o.t += dt;
        const fadeIn = Math.min(1, o.t / 0.4), fadeOut = Math.min(1, (o.life - o.t) / 0.8), f = Math.max(0, Math.min(fadeIn, fadeOut));
        o.core.material.opacity = 0.88 * f; o.rim.material.opacity = 0.9 * f;
        const k = 1 - ((o.t * 0.55) % 1), k2 = 1 - ((o.t * 0.55 + 0.5) % 1);
        o.pull.scale.setScalar(0.35 + 0.65 * k); o.pull.material.opacity = 0.32 * f * k;
        o.pull2.scale.setScalar(0.35 + 0.65 * k2); o.pull2.material.opacity = 0.24 * f * k2;
        o.rim.rotation.z += dt * 1.4;
        if (o.t >= o.life) {
          this.scene.remove(o.g);
          o.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
          P.splice(i, 1); continue;
        }
        if (!p || p.dead || !o.m || o.m.dead || o.t < 0.4) continue;
        const dx = o.x - p.pos.x, dz = o.z - p.pos.z, d = Math.hypot(dx, dz);
        // the pull: strongest near the centre, never stronger than a hero can walk out of
        if (d < 9 && d > 0.3 && !(p.dodgeTimer > 0)) {
          const s = (1.4 + 2.2 * (1 - d / 9)) * dt;
          p.pos.x += dx / d * Math.min(s, d); p.pos.z += dz / d * Math.min(s, d);
          if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
        }
        if (d < 3.2) {
          o.tick -= dt;
          if (o.tick <= 0) { o.tick = 0.6; if (this.bossHit) this.bossHit(o.m, 0.16, 'Void Pool'); }
        } else o.tick = Math.min(o.tick, 0.15);
      }
    },

    // who fought it: anyone who hit it (or whose companions did)
    applyDamageToMonster(mob, baseDmg, isHeavy, attacker) {
      if (mob && mob.isIncursion && !mob.dead && (!attacker || attacker === this.player || attacker === this.playerToken || (attacker.isAlly && attacker.isAI))) mob._incMine = true;
      return orig.applyDamageToMonster.apply(this, arguments);
    },

    handleMonsterDeath(mob, fromNetwork) {
      const was = mob && mob.isIncursion && !mob._incDone;
      const r = orig.handleMonsterDeath.apply(this, arguments);
      if (was) {
        mob._incDone = true;
        this._incDead = this._incDead || {}; this._incDead[mob.incSlot] = true;
        const p = this.player;
        const near = p && !p.dead && Math.hypot(p.pos.x - mob.pos.x, p.pos.z - mob.pos.z) < CHEST_R;
        if (mob._incMine || near) setTimeout(() => { try { this.incChest(mob); } catch (e) { console.warn('[incursion] chest', e); } }, 2600);
      }
      return r;
    },

    // the Incursion Chest: once per Incursion per hero
    incChest(mob) {
      const S = this.incState(); if (!S || S.claimed.includes(mob.incSlot)) return;
      S.claimed.push(mob.incSlot); if (S.claimed.length > 40) S.claimed.splice(0, S.claimed.length - 40);
      S.kills = (S.kills || 0) + 1; info.kills = S.kills;
      const p = this.player, L = mob.level || 30, grand = !!mob.incGrand;
      const lines = [];
      const n = grand ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const rar = Math.random() < (grand ? 0.5 : 0.25) ? 'mythic' : 'legendary';
        const it = this.generateItem ? this.generateItem({ ilvl: L + 3, minRarity: 'legendary', rarity: rar, cls: p.classId }) : null;
        if (it) { this.spawnItemDrop(p.pos, it, 0, null); lines.push(`${rar === 'mythic' ? '🔶' : '🟧'} ${esc(it.name || (rar + ' gear'))}`); }
      }
      const gold = Math.round(L * 60 * (grand ? 2 : 1));
      if (this.spawnItemDrop) this.spawnItemDrop(p.pos, null, gold, null);
      lines.push(`🪙 ${gold.toLocaleString()} gold`);
      const sig = grand ? 4 : 2;
      if (this.sigilAdd) { this.sigilAdd(sig, 'Rift Incursion'); lines.push(`🌀 ${sig} Rift Sigils`); }
      // first kill ever: a title kept for good
      const G = this.gc ? this.gc() : null;
      if (COS && G && G.own && !G.own.includes('tt_voidbreaker')) {
        G.own.push('tt_voidbreaker');
        if (!G.title || /^(pt_|tt_)/.test(G.title)) G.title = 'tt_voidbreaker';
        lines.push('🌌 Title: <b>Voidbreaker</b>');
        if (this.broadcastPlayerState) this.broadcastPlayerState(false);
      }
      if (this.saveMMOState) this.saveMMOState();
      if (this.addChatMessage) this.addChatMessage('Rift Incursion', `🎁 Incursion Chest: ${lines.map((l) => l.replace(/<[^>]+>/g, '')).join(', ')}.`, 'sys-loot');
      ensureCss();
      document.querySelectorAll('.cr-eng-card.cr-incc').forEach((c) => c.remove());
      const c = document.createElement('div'); c.className = 'cr-eng-card cr-incc';
      c.innerHTML = `<div class="k">${grand ? 'GRAND INCURSION' : 'RIFT INCURSION'} · CLEARED</div><div class="big">🎁</div><div class="h">Incursion Chest</div>
        <div class="rw">${lines.join('<br>')}</div><div class="nx">Nihilwing slain ${S.kills}× · next Incursion in ${fmt((slotOf(clock()) + 1) * EVERY - clock())}</div><div class="bt"><button type="button">CONTINUE</button></div>`;
      this.incCard(c, 12000);
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (e) { /* audio not ready */ } }
    },

    incCard(c, ms) {
      ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.classList.contains('go')) this.incTravel();
        c.remove();
      });
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, ms);
    },

    // one tap: land at the edge of the arena
    incTravel() {
      const e = this.incAt(clock()), p = this.player;
      if (!e || !e.phase || !p || p.dead || this.cutsceneActive || this._op) return;
      if (this.closeModals) this.closeModals(true);
      const a = Math.atan2(e.zone.center[0] - e.site.x, e.zone.center[1] - e.site.z);   // come in from the zone's side
      const x = e.site.x + Math.sin(a) * 38, z = e.site.z + Math.cos(a) * 38;
      p.pos.set(x, 0, z);
      p.vy = 0; p.grounded = true; p.jumpTimer = 0; p.isJumping = false;
      if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
      (this.aiAllies || []).forEach((al) => al.pos.copy(p.pos).add(al.offset));
      if (this.audio) this.audio.playSpell('warp');
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', p.pos, 4.0, 0.5, VOID.main);
      if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
      if (this.updatePropStreaming) this.updatePropStreaming(true);
      if (this.broadcastPlayerState) this.broadcastPlayerState(true);
      if (this.showLootToast) this.showLootToast(e.phase === 'open' ? '🌌 The Incursion rift is just ahead!' : '🌌 The rift opens here soon…');
    },

    // the rift itself: a violet portal and a beam you can see from far away
    incRift(e, show) {
      let R = this._incRift;
      if (!show) { if (R) { this.scene.remove(R.g); R.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); this._incRift = null; } return; }
      if (R && R.slot === e.slot) return R;
      if (R) this.incRift(null, false);
      const g = new THREE.Group(); g.position.set(e.site.x, 0, e.site.z);
      const add = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.45, 8, 48), add(VOID.main, 0.85)); ring.position.y = 9; g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 40), new THREE.MeshBasicMaterial({ color: 0x0a0418, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      disc.position.y = 9; g.add(disc);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 140, 16, 1, true), add(VOID.main, 0.18)); beam.position.y = 70; g.add(beam);
      const rune = new THREE.Mesh(new THREE.RingGeometry(26, 27.5, 72), add(VOID.main, 0.45)); rune.rotation.x = -Math.PI / 2; rune.position.y = 0.08; g.add(rune);
      g.traverse((c) => { c.frustumCulled = false; });
      this.scene.add(g);
      this._incRift = R = { g, ring, disc, beam, rune, slot: e.slot };
      return R;
    },

    updateIncursion(dt) {
      U.uVT.value += dt;
      this.updateIncPools(dt);
      const R = this._incRift;
      if (R) {
        R.ring.rotation.z += dt * 0.6; R.ring.rotation.y = Math.sin(U.uVT.value * 0.3) * 0.3; R.disc.rotation.y = R.ring.rotation.y;
        R.rune.rotation.z -= dt * 0.15;
        R.beam.material.opacity = 0.14 + Math.sin(U.uVT.value * 2) * 0.05;
      }
      // the boss's aura: violet motes rising off it (not on the lightest devices)
      const live = this.monsters.find((m) => m.isIncursion && !m.dead);
      // (giant models are swapped in by mmo_bossmodels.js, not always through upgradeEntityToGLB)
      if (live && live.glbNode && live._voidDone !== live.glbNode) { try { voidify(live); } catch (e) { live._voidDone = live.glbNode; console.warn('[incursion] void look', e); } }
      if (live && !this._ultraLow && this.vfxSparks) {
        live._incAuraT = (live._incAuraT || 0) - dt;
        if (live._incAuraT <= 0) {
          live._incAuraT = 0.2;
          this.vfxSparks(new THREE.Vector3(live.pos.x, 2.5, live.pos.z), 5, { cols: [VOID.main, VOID.core, VOID.accent], speed: [1.5, 4], life: [0.7, 1.4], grav: -3.2, width: 0.08, jitter: 4.5 });
        }
      }
      const wall = performance.now();                                      // once a second of real time (slow frames clamp dt)
      if (wall - (this._incT || 0) < 1000) return;
      this._incT = wall;
      const t = clock(), e = this.incAt(t);
      info.active = e && e.phase === 'open' ? e : null; info.next = e;
      const p = this.player;
      const inWorld = this.isInWorld && p && !this._op;
      // the rift stands while the Incursion is warned or open and the hero is within sight
      const near = e && e.phase && p && Math.hypot(p.pos.x - e.site.x, p.pos.z - e.site.z) < 600;
      this.incRift(e, !!(near && inWorld));
      // announce: 5 minutes before, and when it opens
      if (e && e.phase && inWorld) {
        this._incSaid = this._incSaid || {};
        const tag = e.slot + ':' + e.phase;
        if (!this._incSaid[tag]) {
          const op = this.mmoState && this.mmoState.opening;
          const opening = op && op.stage > 0 && op.stage < 7;
          if (!opening && !this.cutsceneActive && !this.isAnyModalOpen && !document.querySelector('.cr-eng-card, #cr-daily.on, #cr-lvl-card, #cr-wb-card, #cr-asc')) {
            this._incSaid[tag] = true;
            this.incAnnounce(e);
          }
        }
      }
      // spawn the boss when someone is near and it hasn't fallen
      if (e && e.phase === 'open' && inWorld && !this.incCleared(e.slot) && Math.hypot(p.pos.x - e.site.x, p.pos.z - e.site.z) < SPAWN_R) {
        const id = this.incId(e);
        if (!this.monsters.some((m) => m.id === id)) this.getMobById(id);
      }
      // the window closed: an unbeaten Nihilwing withdraws into the rift
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (!m.isIncursion || m.dead || (e && e.phase === 'open' && e.slot === m.incSlot)) continue;
        if (this.vfxPillar) this.vfxPillar(new THREE.Vector3(m.pos.x, 0, m.pos.z), 14, 2.2, VOID.main, VOID.core, 0);
        if (this.addChatMessage) this.addChatMessage('Rift Incursion', '🌌 Nihilwing withdraws into the rift. The next Incursion opens in a few hours.', 'sys-boss');
        this.removeMob(m, i);
      }
      // keep the tracker's countdown fresh (every 5 s while one is warned or open, every 30 s otherwise)
      this._incTrkT = (this._incTrkT || 0) - 1;
      if (this._incTrkT <= 0) { this._incTrkT = e && e.phase ? 5 : 30; this._rwTrk = 0.05; }
    },

    incAnnounce(e) {
      const zn = e.zone.name, open = e.phase === 'open';
      const lead = e.grand ? 'GRAND INCURSION' : 'RIFT INCURSION';
      const when = open ? `open now · ${fmt(e.end - clock())} left` : `opens in ${fmt(e.start - clock())}`;
      if (this.addChatMessage) this.addChatMessage('Rift Incursion', `🌌 ${lead}: Nihilwing, the Void Wyrm (Lv ${e.lv}), ${open ? 'has torn into' : 'is tearing into'} ${zn} — ${when}. Open the quest tracker to travel.`, 'sys-boss');
      ensureCss();
      const c = document.createElement('div'); c.className = 'cr-eng-card cr-incc';
      c.innerHTML = `<div class="k">${lead}</div><div class="big">🌌</div><div class="h">Nihilwing, the Void Wyrm</div>
        <div class="s">Lv ${e.lv} · ${esc(zn)}. An event-only world boss: every hero who fights it opens an Incursion Chest${e.grand ? ' (double this time)' : ''}.</div>
        <div class="nx">${open ? `Open now · ${fmt(e.end - clock())} left` : `Opens in ${fmt(e.start - clock())}`}</div><div class="bt"><button type="button" class="go">TRAVEL</button><button type="button">LATER</button></div>`;
      this.incCard(c, 14000);
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (err) { /* audio not ready */ } }
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      try { this.updateIncursion(dt || 0.016); } catch (e) { if (!this._incErr) { this._incErr = true; console.warn('[incursion]', e); } }
      return r;
    },

    // the tracker: what's next (or open), with TRAVEL while it's warned or open
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI ? orig.updateStoryTrackerUI.apply(this, arguments) : undefined;
      try {
        const body = document.getElementById('story-tracker-body');
        if (!body || !this.isInWorld || this._op) return r;
        const t = clock(), e = this.incAt(t); if (!e) return r;
        ensureCss();
        const open = e.phase === 'open', dead = open && this.incCleared(e.slot);
        const div = document.createElement('div');
        div.className = 'cr-inc' + (open && !dead ? ' live' : '');
        const right = open ? (dead ? `next in ${fmt((e.slot + 1) * EVERY - t)}` : `${fmt(e.end - t)} left`) : `in ${fmt(e.start - t)}`;
        div.innerHTML = `<div class="h"><span>${dead ? 'INCURSION CLEARED' : open ? 'INCURSION OPEN' : (e.grand ? 'GRAND INCURSION' : 'NEXT INCURSION')}</span><span>${right}</span></div>
          <b>🌌 Nihilwing</b> · Lv ${e.lv} · ${esc(e.zone.name)}${e.phase && !dead ? '<br><button type="button">TRAVEL</button>' : ''}`;
        const b = div.querySelector('button');
        if (b) {
          ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, (x) => x.stopPropagation()));
          b.addEventListener('click', (x) => { x.stopPropagation(); this.incTravel(); });
        }
        body.appendChild(div);
      } catch (err) { /* cosmetic */ }
      return r;
    },

    // a pin on the world map and the minimap while it's warned or open
    getWorldMapQuestMarkers() {
      const out = orig.getWorldMapQuestMarkers ? orig.getWorldMapQuestMarkers.apply(this, arguments) : [];
      try {
        const e = this.incAt(clock());
        if (e && e.phase && !(e.phase === 'open' && this.incCleared(e.slot))) {
          out.push({
            id: 'cr_incursion', kind: 'objective', status: 'active', glyph: '✺', color: '#c79bff',
            x: e.site.x, z: e.site.z, areaRadius: 0, zoneId: e.zone.id, zoneName: e.zone.name,
            title: 'Rift Incursion: Nihilwing', progress: e.phase === 'open' ? 'Open now' : 'Opening soon',
            sub: `Lv ${e.lv} event boss in ${e.zone.name}. Click to travel there.`,
            kicker: e.grand ? 'GRAND INCURSION' : 'RIFT INCURSION', isTracked: false
          });
        }
      } catch (err) { /* map */ }
      return out;
    },

    trackQuest(id) {
      if (id === 'cr_incursion') { this.incTravel(); return; }
      return orig.trackQuest ? orig.trackQuest.apply(this, arguments) : undefined;
    }
  });

  info.at = (t) => { const g = window.game || window.g; return g && g.incAt ? g.incAt(t || clock()) : null; };
  info.clock = clock;
})();
