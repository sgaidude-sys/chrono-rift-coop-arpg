/* =============================================================================
 * Chrono-Rift — ultimate finishers (how a mob dies to a Super Spell)
 *
 *  A normal mob (not a boss) that dies inside a Super Spell gets a death that matches the spell:
 *    Ranger   TEMPEST     UPROOTED: lifted off its feet, spun up the funnel, then flung out
 *    Arcanist SINGULARITY CRUSHED: dragged into the core, stretched, squeezed to nothing, a pop
 *    Vanguard JUDGEMENT   SMASHED: flattened by the hammer, a dust ring, sinks as it fades
 *    Berserker CLEAVE     SLICED: cut in two along the slash, the top half slides off and topples
 *                         (desktop: the mob's pose is frozen into a static copy drawn with the
 *                         scenery slice shader; phones: a cheap cut - flung back, tipped, a slash)
 *  A mob under 10% health caught in the spell is finished off by it (the caster's client only;
 *  the kill then reaches everyone through the usual death sync).
 *
 *  Cosmetic only: every client sees the cast (combat_action) and the death, and plays the same
 *  finisher locally. Nothing new goes over the network. Uproot / crush / smash / cut only move the
 *  mob's root and use the existing spark / ring effects: no new shaders, safe on every tier. The
 *  full slice reuses the Super Spell slice material (already compiled at load) and only runs on
 *  the full tier. Low tier (isSuperLite) runs fewer at once.
 *
 *  ?finishers=off turns it off.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  if (new URLSearchParams(location.search).get('finishers') === 'off') return;

  const EXECUTE_PCT = 0.10;
  const BURST_R = 12;              // the Overdrive burst when R is pressed (11.5 m)
  const CAP_FULL = 12, CAP_LITE = 6;
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = {
    useSkill: GP.useSkill,
    triggerSuperSpell: GP.triggerSuperSpell,
    handleMonsterDeath: GP.handleMonsterDeath,
    updateMobVisualsPost: GP.updateMobVisualsPost,
    updateMMOWorld: GP.updateMMOWorld
  };
  const _v = new THREE.Vector3();
  const nowS = () => performance.now() / 1000;
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

  function F(g) { return g._fin || (g._fin = { zones: [], slices: [] }); }
  // the slash's geometry, matching cleaveAllEnvironmentInCorridor (cut high on the left, top half
  // slides down to the right and topples over its low edge)
  function cutFrame(fwd) {
    const rx = -fwd.z, rz = fwd.x;
    return {
      n: new THREE.Vector3(rx * 0.56, 0.828, rz * 0.56).normalize(),
      slide: new THREE.Vector3(rx * 0.83 + fwd.x * 0.14, -0.54, rz * 0.83 + fwd.z * 0.14).normalize(),
      fall: new THREE.Vector3(-fwd.x, 0, -fwd.z).normalize()
    };
  }
  // finishers playing right now (counted, not tracked: a corpse can leave the world mid-finisher)
  function liveCount(g) { let n = 0; const L = g.monsters || []; for (let i = 0; i < L.length; i++) if (L[i]._finx) n++; return n; }

  Object.assign(GP, {
    // ---- a Super Spell opens a finisher zone that follows the spell ------------------------
    triggerSuperSpell(ent, local, forceCls) {
      const r = orig.triggerSuperSpell.apply(this, arguments);
      try {
        const S = this._super;
        const cls = forceCls || (ent && ent.classId) || 'vanguard';
        if (!S || !ent) return r;
        const t = nowS(), Z = F(this).zones;
        let z = null;
        if (cls === 'ranger' && S.tornadoes && S.tornadoes.length) {
          const rec = S.tornadoes[S.tornadoes.length - 1];
          z = { type: 'uproot', rec, r: 10.5, from: t, until: t + rec.dur + 0.4, execAt: 0.6 };
        } else if (cls === 'arcanist' && S.blackHoles && S.blackHoles.length) {
          const rec = S.blackHoles[S.blackHoles.length - 1];
          z = { type: 'crush', rec, r: 16, from: t, until: t + rec.dur + 0.5, execAt: 1.2 };
        } else if (cls === 'berserker' && S.cleaves && S.cleaves.length) {
          const rec = S.cleaves[S.cleaves.length - 1];
          z = { type: 'slice', rec, r: 24, from: t, until: t + 0.9, execAt: 0.14 };
        } else if (cls === 'vanguard' && S.hammers && S.hammers.length) {
          const rec = S.hammers[S.hammers.length - 1];
          z = { type: 'smash', rec, r: 13.5, from: t, until: t + 1.6, execAt: 0.5 };
        }
        if (z) {
          z.ent = ent;
          z.cx = ent.pos.x; z.cz = ent.pos.z;      // the Overdrive burst around the caster counts too
          Z.push(z);
          if (local) setTimeout(() => this.finExecute(z), z.execAt * 1000);
        }
      } catch (e) { if (!this._finErr) { this._finErr = true; console.warn('[finishers]', e); } }
      return r;
    },

    finCenter(z, out) {
      const rec = z.rec;
      if (z.type === 'crush') return out.set(rec.cx, 0, rec.cz);
      if (z.type === 'slice') return out.set(rec.origin.x, 0, rec.origin.z);
      return out.set(rec.x, 0, rec.z);
    },

    finZoneFor(m) {
      const Z = this._fin && this._fin.zones;
      if (!Z || !Z.length || !m || m.isBoss || !m.meshRoot || !m.pos) return null;
      const t = nowS();
      for (let i = Z.length - 1; i >= 0; i--) {
        const z = Z[i];
        if (t < z.from || t > z.until) continue;
        if (this.finInside(z, m.pos.x, m.pos.z)) return z;
      }
      return null;
    },

    // the slash is a widening corridor in front of the Berserker; the others are circles
    finInside(z, x, zz) {
      if (z.cx !== undefined && (x - z.cx) ** 2 + (zz - z.cz) ** 2 <= BURST_R * BURST_R) return true;
      this.finCenter(z, _v);
      const dx = x - _v.x, dz = zz - _v.z;
      if (z.type === 'slice') {
        const f = z.rec.fwd, along = dx * f.x + dz * f.z, across = Math.abs(dx * -f.z + dz * f.x);
        return along >= -1.5 && along <= 23 && across <= 2.5 + Math.max(0, along) * 0.66;
      }
      return dx * dx + dz * dz <= z.r * z.r;
    },

    // ---- the caster finishes off the nearly-dead inside the spell ----------------------------
    finExecute(z) {
      if (!this.isInWorld || !this.monsters) return;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (!m || m.dead || m.isBoss || m.hp <= 0 || !m.maxHp) continue;
        if (m.hp / m.maxHp > EXECUTE_PCT) continue;
        if (!this.finInside(z, m.pos.x, m.pos.z)) continue;
        this.applyDamageToMonster(m, m.maxHp * 4, true, z.ent || this.player, false, null, { noKnockback: true });
      }
    },

    // ---- a death inside a zone becomes that spell's finisher ---------------------------------
    handleMonsterDeath(mob, fromNetwork, hitDir) {
      const already = !mob || mob.dead;
      const z = already ? null : this.finZoneFor(mob);
      const burst = !already && !z && this._finBurst && !mob.isBoss ? this._finBurst : null;
      const r = orig.handleMonsterDeath.apply(this, arguments);
      if (burst && mob.dead) burst.list.push(mob);          // killed by the cast's opening burst: decide once the spell exists
      if (!z || !mob.dead || !mob.meshRoot) return r;
      this.finAssign(mob, z);
      return r;
    },

    // ---- pressing R: the Overdrive burst kills before the spell (and its zone) exists ----------
    useSkill(slot, isRemoteOrAI, actor) {
      if (slot !== 5) return orig.useSkill.apply(this, arguments);
      const ent = actor || this.player;
      const B = this._finBurst = { list: [], ent, t: nowS() };
      let r;
      try { r = orig.useSkill.apply(this, arguments); } finally { this._finBurst = null; }
      if (B.list.length) {
        try {
          const Z = F(this).zones;
          let z = null;
          for (let i = Z.length - 1; i >= 0; i--) if (Z[i].ent === ent && Z[i].from >= B.t - 0.05) { z = Z[i]; break; }
          if (z) B.list.forEach((m) => { if (m.dead && m.meshRoot && m.meshRoot.visible) this.finAssign(m, z); });
        } catch (e) { if (!this._finErr) { this._finErr = true; console.warn('[finishers]', e); } }
      }
      return r;
    },

    finAssign(mob, z) {
      const cap = this.isSuperLite && this.isSuperLite() ? CAP_LITE : CAP_FULL;
      if (liveCount(this) + ((this._fin && this._fin.slices.length) || 0) >= cap) return;
      if (z.type === 'slice') {
        const lite = this.isSuperLite && this.isSuperLite();
        if (!lite && this.finSlice(mob, z)) return;
        this.finStartCut(mob, z);
        return;
      }
      this.finCenter(z, _v);
      const dx = mob.pos.x - _v.x, dz = mob.pos.z - _v.z;
      const s0 = mob.meshRoot.scale.clone();
      mob._finx = {
        type: z.type, z, t: 0, s0, y0: mob.meshRoot.position.y,
        ang: Math.atan2(dz, dx), rad: Math.max(1.2, Math.hypot(dx, dz)),
        spin: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 4), seed: Math.random(),
        x0: mob.pos.x, z0: mob.pos.z, done: false
      };
      if (mob.kbVel) mob.kbVel.set(0, 0, 0);
      mob.cc = null;
      // keep the body on screen long enough to play the finisher before the dissolve
      const dur = z.type === 'uproot' ? 3.0 : (z.type === 'crush' ? 2.2 : 2.6);
      mob.deathDuration = Math.max(mob.deathDuration || 0, dur);
      mob.deathTimer = mob.deathDuration;
      if (z.type === 'smash') this.finSmashBurst(mob);
      return;
    },

    finSmashBurst(m) {
      const at = new THREE.Vector3(m.pos.x, 0.1, m.pos.z);
      if (this.spawnShockwaveRing) this.spawnShockwaveRing(at, 2.6, 0xd8c49a, 0.32);
      if (this.vfxSparks) this.vfxSparks(at, this.isSuperLite && this.isSuperLite() ? 8 : 16, {
        dir: new THREE.Vector3(0, 1, 0), cone: 1.2, cols: [0xcdb68a, 0x8f7b5a, 0xffe9a8],
        speed: [3, 8], life: [0.3, 0.6], grav: 12, width: 0.07, jitter: 0.6
      });
    },

    finPop(m, at) {
      if (this.vfxSparks) this.vfxSparks(at, this.isSuperLite && this.isSuperLite() ? 8 : 18, {
        cols: [0xc866ff, 0x62eeff, 0xffffff], speed: [4, 10], life: [0.25, 0.5], grav: 0, width: 0.05, jitter: 0.4
      });
    },

    // ---- per-frame: drive the finisher (runs after the core death and crowd-control visuals) --
    updateMobVisualsPost(dt) {
      orig.updateMobVisualsPost.call(this, dt);
      const list = this.monsters;
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const m = list[i], f = m._finx;
        if (!f) continue;
        if (!m.dead || !m.meshRoot) { m._finx = null; continue; }
        f.t += dt;
        const R = m.meshRoot;
        if (!R.visible) { this.finEnd(m); continue; }
        if (f.type === 'uproot') this.finUproot(m, f, R, dt);
        else if (f.type === 'crush') this.finCrush(m, f, R, dt);
        else if (f.type === 'cut') this.finCut(m, f, R, dt);
        else this.finSmash(m, f, R, dt);
      }
    },

    // ---- Berserker, phones: the cheap cut (no new geometry or shaders) ------------------------
    finStartCut(mob, z) {
      const C = cutFrame(z.rec.fwd);
      mob._finx = {
        type: 'cut', z, t: 0, s0: mob.meshRoot.scale.clone(), q0: mob.meshRoot.quaternion.clone(),
        y0: mob.meshRoot.position.y, slide: C.slide, fall: C.fall, tilt: 0
      };
      if (mob.kbVel) mob.kbVel.set(0, 0, 0);
      mob.cc = null;
      mob.deathDuration = Math.max(mob.deathDuration || 0, 2.4);
      mob.deathTimer = mob.deathDuration;
      const at = new THREE.Vector3(mob.pos.x, 1.0, mob.pos.z);
      if (this.vfxSparks) this.vfxSparks(at, 10, { dir: C.slide, cone: 0.5, cols: [0xff2e1a, 0xffe4b8], speed: [5, 12], life: [0.2, 0.45], grav: 8, width: 0.05 });
      if (this.spawnShockwaveRing) this.spawnShockwaveRing(new THREE.Vector3(mob.pos.x, 0.1, mob.pos.z), 1.8, 0xff3b2a, 0.25);
    },

    finCut(m, f, R, dt) {
      const k = Math.max(0, 1 - f.t / 0.5);
      R.position.x += f.slide.x * 7 * k * dt; R.position.z += f.slide.z * 7 * k * dt;
      m.pos.x = R.position.x; m.pos.z = R.position.z;
      const want = Math.min(1.35, ease(f.t / 0.45) * 1.35);
      R.rotateOnWorldAxis(f.fall, want - f.tilt);
      f.tilt = want;
    },

    // ---- Berserker, desktop: freeze the pose, cut it in two with the scenery slice material -------
    finBake(m) {
      const R = m.meshRoot;
      R.updateMatrixWorld(true);
      const base = new THREE.Vector3();
      R.getWorldPosition(base);
      const parts = [];
      let verts = 0;
      R.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.geometry || Array.isArray(o.material) || !o.material) return;
        const pos = o.geometry.attributes.position;
        if (!pos) return;
        if (o.isSkinnedMesh && (!o.skeleton || !o.geometry.attributes.skinIndex)) return;
        verts += pos.count;
        parts.push(o);
      });
      if (!parts.length || verts > 60000) return null;
      const v = new THREE.Vector3(), box = new THREE.Box3();
      const out = parts.map((o) => {
        const g = o.geometry, pos = g.attributes.position, n = pos.count, arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          if (o.isSkinnedMesh) o.boneTransform(i, v); else v.fromBufferAttribute(pos, i);
          v.applyMatrix4(o.matrixWorld).sub(base);
          arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
          box.expandByPoint(v);
        }
        const ng = new THREE.BufferGeometry();
        ng.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        if (g.attributes.uv) ng.setAttribute('uv', g.attributes.uv);
        if (o.material.vertexColors && g.attributes.color) ng.setAttribute('color', g.attributes.color);
        if (g.index) ng.setIndex(g.index);
        ng.computeVertexNormals();
        ng.computeBoundingSphere();
        return { geo: ng, mat: o.material };
      });
      return { base, parts: out, box };
    },

    finSlice(mob, z) {
      if (!this.makeSliceMat) return false;
      let B = null;
      try { B = this.finBake(mob); } catch (e) { B = null; }
      if (!B) return false;
      const C = cutFrame(z.rec.fwd);
      const h = Math.max(0.4, B.box.max.y - B.box.min.y);
      const cutY = B.box.min.y + h * 0.5;
      const cutD = C.n.y * cutY;                     // plane through (0, cutY, 0) in the halves' space
      const bot = new THREE.Group(), topPivot = new THREE.Group(), topHold = new THREE.Group();
      bot.position.copy(B.base);
      topPivot.position.set(B.base.x, B.base.y + cutY, B.base.z);
      topHold.position.set(0, -cutY, 0);
      topPivot.add(topHold);
      const mats = [], geos = [], us = [];
      B.parts.forEach(({ geo, mat }) => {
        const ue = mat.userData || {};
        const src = {
          map: mat.map, color: mat.color, vertexColors: mat.vertexColors, emissiveMap: mat.emissiveMap,
          emissive: ue.origEmissive || mat.emissive, emissiveIntensity: ue.origEmissiveIntensity !== undefined ? ue.origEmissiveIntensity : mat.emissiveIntensity,
          roughness: mat.roughness, metalness: mat.metalness, alphaTest: mat.alphaTest
        };
        const b = this.makeSliceMat(src, -1.0, 0xff4e22, 0x8a1414, null);
        const t = this.makeSliceMat(src, 1.0, 0xff4e22, 0x8a1414, null);
        [b, t].forEach((x) => { x.u.uCutN.value.copy(C.n); x.u.uCutD.value = cutD; us.push(x.u); mats.push(x.mat); });
        const bm = new THREE.Mesh(geo, b.mat), tm = new THREE.Mesh(geo, t.mat);
        bm.castShadow = tm.castShadow = true;
        bot.add(bm); topHold.add(tm);
        geos.push(geo);
      });
      this.scene.add(bot); this.scene.add(topPivot);
      mob.meshRoot.visible = false;
      if (mob.kbVel) mob.kbVel.set(0, 0, 0);
      const at = new THREE.Vector3(B.base.x, B.base.y + cutY, B.base.z);
      if (this.vfxSparks) this.vfxSparks(at, 22, { dir: C.slide, cone: 0.6, cols: [0xff2e1a, 0xffe4b8, 0x8a1414], speed: [5, 14], life: [0.25, 0.6], grav: 10, width: 0.055 });
      F(this).slices.push({ bot, topPivot, mats, geos, us, C, t: 0, vy: 0, tilt: 0, btilt: 0, y0: topPivot.position.y, gy: B.base.y });
      return true;
    },

    finSliceUpdate(dt) {
      const L = this._fin && this._fin.slices;
      if (!L || !L.length) return;
      for (let i = L.length - 1; i >= 0; i--) {
        const s = L[i];
        s.t += dt;
        const C = s.C, P = s.topPivot;
        const seam = Math.max(0, 1 - s.t / 1.2);
        s.us.forEach((u) => { u.uSeamGlow.value = 0.4 + seam * 1.6; });
        // top half: slides down the cut, tips over its low edge, then drops to the ground
        const slideK = Math.max(0, 1 - s.t / 0.55);
        P.position.x += C.slide.x * 3.4 * slideK * dt;
        P.position.z += C.slide.z * 3.4 * slideK * dt;
        if (s.t > 0.12) {
          s.vy -= 22 * dt;
          P.position.y = Math.max(s.gy + 0.15, P.position.y + s.vy * dt);
          if (P.position.y <= s.gy + 0.15) s.vy = 0;
        }
        const want = Math.min(1.5, ease(s.t / 0.7) * 1.5);
        P.rotateOnWorldAxis(C.fall, want - s.tilt);
        s.tilt = want;
        const bw = Math.min(0.28, ease(s.t / 0.6) * 0.28);     // the legs sag the other way
        s.bot.rotateOnWorldAxis(C.fall, -(bw - s.btilt));
        s.btilt = bw;
        // then both halves sink away
        if (s.t > 1.6) {
          const k = Math.min(1, (s.t - 1.6) / 0.7);
          const sc = Math.max(0.001, 1 - k);
          s.bot.scale.setScalar(sc); P.scale.setScalar(sc);
          s.bot.position.y = s.gy - k * 0.4;
        }
        if (s.t > 2.35) {
          this.scene.remove(s.bot); this.scene.remove(P);
          s.geos.forEach((g) => g.dispose());
          s.mats.forEach((m) => m.dispose());
          L.splice(i, 1);
        }
      }
    },

    finEnd(m) {
      const f = m._finx;
      if (!f) return;
      if (m.meshRoot) {
        m.meshRoot.scale.copy(f.s0);
        if (f.q0) m.meshRoot.quaternion.copy(f.q0); else { m.meshRoot.rotation.x = 0; m.meshRoot.rotation.z = 0; }
      }
      m._finx = null;
    },

    // lifted and whirled round the funnel, then thrown clear
    finUproot(m, f, R, dt) {
      const rec = f.z.rec;
      const LIFT = 1.25;
      if (f.t < LIFT) {
        const k = ease(f.t / LIFT);
        f.ang += dt * (2.5 + 6 * k);
        const rad = f.rad + (2.2 - f.rad) * k;
        const x = rec.x + Math.cos(f.ang) * rad, z = rec.z + Math.sin(f.ang) * rad;
        const gy = this.superGroundY ? this.superGroundY(x, z) : 0;
        R.position.set(x, gy + k * (6.5 + f.seed * 3.5), z);
        R.rotation.x += dt * f.spin * 0.6 * k;
        R.rotation.z += dt * f.spin * 0.4 * k;
        R.rotation.y += dt * f.spin * k;
        f.vx = -Math.sin(f.ang) * (12 + 6 * f.seed) + Math.cos(f.ang) * 5;
        f.vz = Math.cos(f.ang) * (12 + 6 * f.seed) + Math.sin(f.ang) * 5;
        f.vy = 5 + f.seed * 3;
        m.pos.x = x; m.pos.z = z;
      } else if (!f.landed) {
        f.vy -= 26 * dt;
        R.position.x += f.vx * dt; R.position.z += f.vz * dt; R.position.y += f.vy * dt;
        R.rotation.x += dt * f.spin * 0.5; R.rotation.y += dt * f.spin * 0.6;
        const gy = this.superGroundY ? this.superGroundY(R.position.x, R.position.z) : 0;
        if (R.position.y <= gy && f.vy < 0) {
          R.position.y = gy; f.landed = true;
          R.rotation.x = Math.PI * 0.5 * (f.seed < 0.5 ? 1 : -1);
          this.finSmashBurst({ pos: R.position });
        }
        m.pos.x = R.position.x; m.pos.z = R.position.z;
      }
    },

    // dragged into the singularity, stretched toward it, crushed to a point
    finCrush(m, f, R, dt) {
      const rec = f.z.rec;
      const PULL = 0.85;
      const gy = this.superGroundY ? this.superGroundY(rec.cx, rec.cz) : 0;
      const k = Math.min(1, f.t / PULL);
      const e = k * k * k;                                          // slow start, violent finish
      const x = f.x0 + (rec.cx - f.x0) * e, z = f.z0 + (rec.cz - f.z0) * e;
      R.position.set(x, f.y0 + (gy + rec.cy - f.y0) * e, z);
      R.rotation.y += dt * f.spin * (0.3 + 2 * k);
      R.rotation.x = -0.9 * k;
      const squeeze = k < 0.75 ? 1 - 0.35 * (k / 0.75) : Math.max(0.001, 0.65 * (1 - (k - 0.75) / 0.25));
      const stretch = k < 0.75 ? 1 + 0.9 * (k / 0.75) : Math.max(0.001, 1.9 * (1 - (k - 0.75) / 0.25));
      R.scale.set(f.s0.x * squeeze, f.s0.y * stretch, f.s0.z * squeeze);
      m.pos.x = x; m.pos.z = z;
      if (k >= 1 && !f.done) {
        f.done = true;
        R.visible = false;
        this.finPop(m, new THREE.Vector3(rec.cx, gy + rec.cy, rec.cz));
        this.finEnd(m);
      }
    },

    // flattened by the hammer, a small bounce, then sinks while it fades
    finSmash(m, f, R) {
      const SQ = 0.12;
      let sy, sxz;
      if (f.t < SQ) { const k = f.t / SQ; sy = 1 - 0.85 * k; sxz = 1 + 0.6 * k; }
      else if (f.t < SQ + 0.18) { const k = (f.t - SQ) / 0.18; sy = 0.15 + 0.12 * Math.sin(k * Math.PI); sxz = 1.6 - 0.1 * Math.sin(k * Math.PI); }
      else { sy = 0.15; sxz = 1.5; }
      R.scale.set(f.s0.x * sxz, f.s0.y * sy, f.s0.z * sxz);
      R.rotation.x = 0; R.rotation.z = 0;
      R.position.y = f.y0 - Math.max(0, f.t - 0.8) * 0.12;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.apply(this, arguments);
      try { this.finSliceUpdate(dt); } catch (e) { if (!this._finErr) { this._finErr = true; console.warn('[finishers]', e); } }
      const fin = this._fin;
      if (fin && fin.zones.length) {
        const t = nowS();
        fin.zones = fin.zones.filter((z) => t <= z.until + 0.5);
      }
    }
  });
})();
