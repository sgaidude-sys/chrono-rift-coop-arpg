/* =============================================================================
 * Chrono-Rift — wandering heroes (NPCs that make the world feel lived in)
 *
 *  A few computer-controlled heroes live in town (the flat, safe area around the Rift Gate): they
 *  stroll its streets, rest with folded arms, chat, dance, and wave when the player walks past.
 *  They only exist while the player is in or near town, so the hub looks busy without heroes
 *  wandering over hills and cliffs in the wilds.
 *
 *  Honesty rules (they are NPCs and must look like NPCs):
 *   • a nameplate in their own slate colour with "Wandering <Class> · NPC" under the name
 *   • never in aiAllies, the party frames, the co-op lobby, friends, chat or any player count
 *   • they never damage monsters, so they never take the player's kills, quest credit or loot;
 *     their "fights" only happen away from the player and break off when the player comes close
 *
 *  Cost: 3 on phones, 6 on desktop, fewer when real players are near or the frame rate drops
 *  (none below 18 fps). Animation only updates within 70 m; far ones are hidden and moved ahead
 *  of the player again.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const isTouch = () => document.body.classList.contains('touch-ui') || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const CLASSES = { vanguard: 'Vanguard', ranger: 'Ranger', arcanist: 'Arcanist', berserker: 'Berserker' };
  const MELEE = { vanguard: true, berserker: true };
  const NAMES = ['Aldric', 'Brina', 'Corwin', 'Delia', 'Eamon', 'Freya', 'Garrick', 'Hesper', 'Ivo', 'Jessa', 'Kestrel', 'Lorne', 'Maeve', 'Niall',
    'Odette', 'Perrin', 'Rowena', 'Soren', 'Talia', 'Ulric', 'Veda', 'Wystan', 'Yara', 'Zara'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const TOWN_R = () => ((window.MMO && MMO.WORLD && MMO.WORLD.townRadius) || 60);

  // nameplate: name + "Wandering Ranger · NPC" in slate tones (players' plates are white/gold)
  function plate(name, cls) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 72;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 26px Inter, sans-serif'; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.85)';
    x.strokeText(name, 128, 22); x.fillStyle = '#b9c7d6'; x.fillText(name, 128, 22);
    x.font = '700 17px Inter, sans-serif'; x.lineWidth = 4;
    const sub = `Wandering ${CLASSES[cls]} · NPC`;
    x.strokeText(sub, 128, 52); x.fillStyle = '#8fa3b5'; x.fillText(sub, 128, 52);
    const tex = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(2.6, 0.73, 1); s.position.y = 2.75; s.renderOrder = 5;
    return s;
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld };

  const STROLL = 1.7;                                                       // m/s, a brisk town walk

  Object.assign(GP, {
    // how many wanderers this device and this moment can afford
    wanderBudget() {
      const fps = window.CR_FPS ? CR_FPS.now : 60;
      if (fps && fps < 18) return 0;
      let n = isTouch() ? 3 : 6;
      if (fps && fps < 24) n = Math.min(n, 2);
      n -= (this.remotePeers ? this.remotePeers.size : 0) * 2;            // real players nearby fill the world instead
      const st = this.mmoState && this.mmoState.opening;
      if (this._op || this.cutsceneActive || (st && st.stage < 3 && (this.player.level || 1) <= 1)) n = 0;   // not in the first fight
      if (Math.hypot(this.player.pos.x, this.player.pos.z) > TOWN_R() + 60) n = 0;                       // only in and around town
      return Math.max(0, n);
    },

    spawnWanderer() {
      const ready = Object.keys(CLASSES).filter((c) => this.modelCache && this.modelCache['hero_' + c]);
      if (!ready.length) return null;
      const cls = pick(ready), hc = typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES[cls] : null;
      const used = new Set((this._wander || []).map((w) => w.name));
      const name = pick(NAMES.filter((n) => !used.has(n)).concat(['Rowan']));
      const root = new THREE.Group(); this.scene.add(root);
      const w = {
        id: 'npc_wander_' + Math.random().toString(36).slice(2, 8), name, classId: cls, isNPCHero: true,
        weaponId: hc ? hc.defaultWeapon : '', offhandId: hc ? hc.defaultOffhand : '',
        pos: root.position, yaw: 0, meshRoot: root, hp: 1, maxHp: 1,
        st: 'walk', t: 0, dur: 0, goal: new THREE.Vector3(), foe: null, swing: 0, waved: 0, anim: ''
      };
      this.placeWanderer(w, true);
      try { this.upgradeEntityToGLB(w, 'hero_' + cls, 1.02); } catch (e) { /* model failed: plain group */ }
      try { if (this.attachWeaponsToEntity) this.attachWeaponsToEntity(w); } catch (e) { /* weapon not loaded yet */ }
      root.add(plate(name, cls));
      this.wanderNext(w);
      return w;
    },

    // a random spot in town, not right on top of the player
    placeWanderer(w) {
      const p = this.player, R = TOWN_R();
      let x = 0, z = 0;
      for (let k = 0; k < 8; k++) {
        const a = rnd(0, Math.PI * 2), r = rnd(0.25, 0.85) * R;
        x = Math.sin(a) * r; z = Math.cos(a) * r;
        if (Math.hypot(x - p.pos.x, z - p.pos.z) > 12) break;
      }
      w.pos.set(x, 0, z);                                   // logical y = 0: the shader lifts every mesh onto the terrain
      w.yaw = rnd(0, Math.PI * 2);
    },

    // choose what to do next: spar with a monster far from the player, walk, or rest / emote
    wanderNext(w) {
      const p = this.player;
      w.t = 0; w.foe = null;
      const roll = Math.random();
      if (false) {                                                         // town heroes don't fight
        let best = null, bd = 900;
        for (let i = 0; i < this.monsters.length; i++) {
          const m = this.monsters[i];
          if (m.dead || m.isBoss || m._prologue || m._alpha) continue;
          const dm = Math.hypot(m.pos.x - w.pos.x, m.pos.z - w.pos.z);
          if (dm > 30 || Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 35) continue;   // only fights the player isn't in
          if (dm < bd) { bd = dm; best = m; }
        }
        if (best) { w.st = 'fight'; w.foe = best; w.dur = rnd(5, 9); return; }
      }
      if (roll < 0.6) {
        const R = TOWN_R() * 0.85;
        let gx = 0, gz = 0;
        for (let k = 0; k < 6; k++) {
          const a = rnd(0, Math.PI * 2), r = rnd(10, 26);
          gx = w.pos.x + Math.sin(a) * r; gz = w.pos.z + Math.cos(a) * r;
          if (Math.hypot(gx, gz) < R) break;
        }
        const d = Math.hypot(gx, gz); if (d > R) { gx *= R / d; gz *= R / d; }   // never leave town
        w.goal.set(gx, 0, gz);
        w.st = 'walk'; w.dur = 25; return;
      }
      w.st = 'rest'; w.dur = rnd(5, 10); w.restAnim = pick(['Idle_FoldArms_Loop', 'Idle_Talking_Loop', 'Idle_Loop', 'Dance_Loop']);
    },

    wanderAnim(w, name) {
      if (w.anim === name) return;
      w.anim = name;
      try { this.playEntityAnim(w, name, true); } catch (e) { return; /* no mixer yet */ }
      const a = w.activeAction;
      if (!a || !/_Loop$/.test(name)) return;
      a.time = Math.random() * a.getClip().duration;                        // nobody breathes or steps in time with a neighbour
      if (name === 'Walk_Loop') a.timeScale = STROLL / 1.05;                // the walk covers 1.05 m/s at its own pace: no sliding
    },

    updateWanderers(dt) {
      const list = this._wander || (this._wander = []);
      const want = this.isInWorld ? this.wanderBudget() : 0;
      // grow one at a time (spreads the model clone cost), shrink at once
      this._wanderSpawnT = (this._wanderSpawnT || 0) - dt;
      if (list.length < want && this._wanderSpawnT <= 0) { this._wanderSpawnT = 2.5; const w = this.spawnWanderer(); if (w) list.push(w); }
      while (list.length > want) { const w = list.pop(); this.scene.remove(w.meshRoot); }
      if (!list.length) return;
      const p = this.player;
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        const dp = Math.hypot(w.pos.x - p.pos.x, w.pos.z - p.pos.z);
        const near = dp < 70;
        w.meshRoot.visible = dp < 100;
        w.t += dt;
        if (w.st === 'walk') {
          const dx = w.goal.x - w.pos.x, dz = w.goal.z - w.pos.z, d = Math.hypot(dx, dz);
          if (d < 1.2 || w.t > w.dur) this.wanderNext(w);
          else {
            const sp = STROLL * dt;
            w.pos.x += dx / d * sp; w.pos.z += dz / d * sp;
            w.yaw = Math.atan2(dx, dz);
            if (near) this.wanderAnim(w, 'Walk_Loop');
          }
        } else if (w.st === 'fight') {
          const m = w.foe;
          // the player came over (or the monster is gone): break off and move on
          if (!m || m.dead || this.monsters.indexOf(m) < 0 || w.t > w.dur || Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 22 || dp < 18) { this.wanderNext(w); }
          else {
            const dx = m.pos.x - w.pos.x, dz = m.pos.z - w.pos.z, d = Math.hypot(dx, dz);
            const reach = MELEE[w.classId] ? 2.2 : 8;
            w.yaw = Math.atan2(dx, dz);
            if (d > reach) { const sp = 4.6 * dt; w.pos.x += dx / d * sp; w.pos.z += dz / d * sp; if (near) this.wanderAnim(w, 'Jog_Fwd_Loop'); }
            else {
              w.swing -= dt;
              if (w.swing <= 0) {
                w.swing = rnd(0.9, 1.4); w.anim = '';
                if (near) {
                  this.wanderAnim(w, MELEE[w.classId] ? pick(['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Attack']) : 'Spell_Simple_Shoot');
                  const cheap = window.CR_FPS && CR_FPS.now < 30;
                  if (!cheap && dp < 55 && this.spawnVFXFlipbook) { try { this.spawnVFXFlipbook('smallhit', m.pos, 1.6, 0.3, 0xcfe3ff); } catch (e) { /* effect not loaded */ } }
                }
              }
            }
          }
        } else {
          // resting: wave once when the player walks past
          if (dp < 9 && !w.waved) { w.waved = 1; w.yaw = Math.atan2(p.pos.x - w.pos.x, p.pos.z - w.pos.z); w.anim = ''; this.wanderAnim(w, 'Interact'); w.t = Math.min(w.t, w.dur - 2.5); }
          else if (w.anim !== 'Interact' || w.t > 2.2) this.wanderAnim(w, w.restAnim || 'Idle_Loop');
          if (w.t > w.dur) { w.waved = 0; this.wanderNext(w); }
        }
        w.pos.y = 0;                                                  // never add the hill height again (it would float or sink)
        w.meshRoot.rotation.y = w.yaw;
        if (near && w.mixer) w.mixer.update(dt);
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.updateWanderers(dt); } catch (e) { if (!this._wanderErr) { this._wanderErr = true; console.warn('[Wander]', e); } }
    }
  });
})();
