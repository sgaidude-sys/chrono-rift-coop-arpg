/* =============================================================================
 * Chrono-Rift — Awakened Overdrive (combat upgrade, phase 6)
 *
 *  R (Convergence, 100% synergy, 45 s cooldown) now awakens the hero for 12 s:
 *   • activation: a radial LAUNCH shockwave (8 m) and a minor heal (15% max HP)
 *     on top of the existing Convergence blast
 *   • while awakened: permanent super armor, skills 1–4 recharge 40% faster,
 *     a glowing class-coloured aura, and every basic attack throws an extra
 *     phantom strike (melee: a phantom slash wave; ranged: a phantom bolt) for
 *     50% damage
 *   • synergy does not build while awakened
 *
 *  Co-op DUAL CONVERGENCE: if two heroes awaken within 3 s of each other, both
 *  screens get a short slow-motion burst, a flash and a callout, a big launch
 *  shockwave erupts between them, and both Overdrives gain 4 s.
 *
 *  Sync: the ultimate is already replayed on every client ('combat_action'
 *  slot 5), so partners' auras, phantom strikes (visual) and the dual
 *  detection all run locally from that.
 * ============================================================================= */
(function () {
  'use strict';
  const DUR = 12, CDR = 0.4, HEAL = 0.15, DUAL_WINDOW = 3000, DUAL_BONUS = 4;
  const COL = { vanguard: 0xf3c86b, berserker: 0xff3b5c, ranger: 0x2ee68a, arcanist: 0xb266ff };
  const RANGED = { ranger: 1, arcanist: 1 };

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { useSkill: GP.useSkill, updateMMOWorld: GP.updateMMOWorld };
  const _v = new THREE.Vector3();

  Object.assign(GP, {
    useSkill(slot, isRemoteOrAI, actor) {
      const ent = actor || this.player;
      const p = this.player;
      const local = ent === p && !isRemoteOrAI;
      const before = local && p.cooldowns ? p.cooldowns[slot] || 0 : 0;
      const r = orig.useSkill.apply(this, arguments);
      if (typeof slot !== 'number' || !ent || !ent.pos) return r;
      const fired = !local || ((p.cooldowns ? p.cooldowns[slot] || 0 : 0) > before + 0.01);
      if (!fired || this._skillEmitterWrap) return r;
      if (slot === 5) this.odAwaken(ent, local);
      else if (slot === 1 && (ent._overdriveT || 0) > 0) this.odPhantom(ent, local);
      return r;
    },

    odAwaken(ent, local) {
      const col = COL[ent.classId] || 0xffd56b;
      ent._overdriveT = DUR;
      this.odAura(ent, true);
      if (this.ccArea) this.ccArea(ent.pos, 8, 'launch', {}, ent);
      if (this.vfxShock) this.vfxShock(_v.set(ent.pos.x, 0, ent.pos.z), 9, 3, col, 0xffffff, { r0: 1, dur: 0.6 });
      if (this.triggerSuperSpell) {
        this.triggerSuperSpell(ent, local);
      } else {
        if (this.vfxRune) this.vfxRune(ent.pos, 6.5, col, 0xffffff, 1.15);
        if (this.vfxFlash) this.vfxFlash(_v.set(ent.pos.x, 1.4, ent.pos.z), 5.0, col, 0xffffff, 0.3);
        if (this.vfxSparks) this.vfxSparks(_v.set(ent.pos.x, 0.8, ent.pos.z), 55, { dir: new THREE.Vector3(0, 1, 0), cone: 0.1, cols: [col, 0xffffff], speed: [8, 20], life: [0.32, 0.75], grav: 8, width: 0.06, jitter: 0.7 });
        if (this.vfxLight) this.vfxLight(ent.pos, 14, col, 1.8, 0.6);
        if (this.spawnLightPillar) this.spawnLightPillar(ent.pos, col, 1.8, 1.6, 26);
        else if (this.vfxPillar) this.vfxPillar(_v.set(ent.pos.x, 0, ent.pos.z), 14, 1.8, col, 0xffffff, 0);
      }
      if (local) {
        const p = this.player;
        const heal = Math.round(p.maxHp * HEAL);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.spawnFloatingText(p.pos.clone().add(_v.set(0, 2.2, 0)), `+${heal}`, '#7dffb0', 16);
        this.spawnFloatingText(p.pos.clone().add(_v.set(0, 3.1, 0)), 'AWAKENED OVERDRIVE', '#' + new THREE.Color(col).getHexString(), 22);
        if (this.epicCallout) this.epicCallout('AWAKENED', '#' + new THREE.Color(col).getHexString());
        if (this.styleAdd) this.styleAdd(30);
      }
      // dual convergence: another hero awakened within the window
      const now = performance.now();
      this._odLast = this._odLast || new Map();
      const id = ent === this.player ? 'me' : (ent.id || 'peer');
      let partner = null;
      this._odLast.forEach((t, k) => { if (k !== id && now - t <= DUAL_WINDOW) partner = k; });
      this._odLast.set(id, now);
      if (partner) {
        const other = partner === 'me' ? this.player : (this.remotePeers && this.remotePeers.get(partner));
        if (other) this.odDual(ent, other);
        this._odLast.clear();
      }
    },

    odDual(a, b) {
      const mid = new THREE.Vector3((a.pos.x + b.pos.x) / 2, 0, (a.pos.z + b.pos.z) / 2);
      if (this.slowMo) this.slowMo(0.3, 0.9);
      if (this.epicFlash) this.epicFlash(0.75, 520, '#fff');
      if (this.epicCallout) this.epicCallout('DUAL CONVERGENCE', '#7fe3ff');
      if (this.triggerDualSuper) this.triggerDualSuper(mid);
      if (this.vfxShock) this.vfxShock(_v.set(mid.x, 0, mid.z), 14, 5, 0x7fe3ff, 0xffffff, { r0: 2, dur: 0.9 });
      if (this.vfxRune) this.vfxRune(mid, 12, 0x7fe3ff, 0xffffff, 1.4);
      if (this.vfxFlash) this.vfxFlash(_v.set(mid.x, 1.6, mid.z), 7.0, 0x7fe3ff, 0xffffff, 0.38);
      if (this.vfxSparks) this.vfxSparks(_v.set(mid.x, 1.0, mid.z), 70, { cols: [0x7fe3ff, 0xffd56b, 0xffffff], speed: [9, 24], life: [0.35, 0.85], grav: 6, width: 0.065 });
      if (this.spawnLightningArc) {
        this.spawnLightningArc(a.pos, b.pos, 0x7fe3ff, { width: 0.22, dur: 0.45 });
        this.spawnLightningArc(a.pos, b.pos, 0xffd56b, { width: 0.16, dur: 0.40 });
        this.spawnLightningArc(a.pos, b.pos, 0xffffff, { width: 0.12, dur: 0.35 });
      }
      if (this.spawnLightPillar) {
        this.spawnLightPillar(mid, 0x7fe3ff, 2.2, 2.2, 32);
        this.spawnLightPillar(a.pos, 0xffd56b, 1.8, 1.4, 24);
        this.spawnLightPillar(b.pos, 0x7fe3ff, 1.8, 1.4, 24);
      } else if (this.vfxPillar) {
        this.vfxPillar(_v.set(a.pos.x, 0, a.pos.z), 18, 1.6, 0x7fe3ff, 0xffffff, 0);
        this.vfxPillar(_v.set(b.pos.x, 0, b.pos.z), 18, 1.6, 0x7fe3ff, 0xffffff, 0.08);
      }
      if (this.ccArea) this.ccArea(mid, 12, 'launch', { vy: 11 }, this.player);
      [a, b].forEach((e) => { if ((e._overdriveT || 0) > 0) e._overdriveT += DUAL_BONUS; });
      if (this.triggerImpact) this.triggerImpact(1.0, 0.08);
      if (this.styleAdd) this.styleAdd(60);
      this.addChatMessage && this.addChatMessage('Convergence', '⚡ DUAL CONVERGENCE! Both heroes are empowered.', 'sys-synergy');
    },

    // extra phantom strike on every basic attack while awakened
    odPhantom(ent, local) {
      const col = COL[ent.classId] || 0xffd56b;
      const fwd = new THREE.Vector3(Math.sin(ent.yaw), 0, Math.cos(ent.yaw));
      const dmg = local ? Math.round(this.getWeaponStats().dmg * 0.5) : 0;
      setTimeout(() => {
        if (!this.isInWorld || ent.dead) return;
        if (RANGED[ent.classId]) {
          const muzzle = ent.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
          if (this.vfxFlash) this.vfxFlash(muzzle, 1.8, col, 0xffffff, 0.16);
          if (this.spawnProjectile) this.spawnProjectile(muzzle, fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.2), 30, dmg, col, true, !local,
            { pierce: true, maxPierces: 3, isCrescent: ent.classId === 'arcanist', trailColor: col, actor: ent });
        } else {
          const at = ent.pos.clone().addScaledVector(fwd, 2.2);
          if (this.vfxArc) {
            this.vfxArc(_v.set(at.x, 1.0, at.z), ent.yaw + (Math.random() - 0.5) * 0.6, 3.6, col, 0xffffff, { tilt: 0.42, arc: 2.5, dur: 0.3 });
            this.vfxArc(_v.set(at.x, 1.15, at.z), ent.yaw + (Math.random() - 0.5) * 0.6, 3.2, col, 0xffffff, { tilt: -0.42, arc: 2.3, dir: -1, dur: 0.28 });
          }
          if (this.vfxFlash) this.vfxFlash(_v.set(at.x, 1.05, at.z), 2.4, col, 0xffffff, 0.18);
          if (this.vfxSparks) this.vfxSparks(_v.set(at.x, 1.0, at.z), 12, { dir: fwd, cone: 0.2, cols: [col, 0xffffff], speed: [6, 14], life: [0.18, 0.38], grav: 6, width: 0.045 });
          if (local) this.damageEnemiesInCone(ent.pos, fwd, 4.8, 0.25, dmg, false, ent);
        }
      }, 90);
    },

    // glowing aura: 6-point astral crest + 6 sculpted helical flame-wisp ribbons, parented to hero
    buildAuraWispsGeo() {
      const STRIPS = 6, SEGS = 18;
      const pos = [], aAlong = [], aAcross = [], aPhase = [], idx = [];
      for (let s = 0; s < STRIPS; s++) {
        const ang0 = (s / STRIPS) * Math.PI * 2;
        const phase = s * 1.0472;
        const minH = 0.14 + (s % 3) * 0.08;
        const maxH = 2.15 + (s % 2) * 0.42;
        const rBase = 0.68 + (s % 3) * 0.22;
        const twist = 2.6 + (s % 2) * 0.8;
        const baseVert = s * (SEGS + 1) * 2;
        for (let i = 0; i <= SEGS; i++) {
          const t = i / SEGS;
          const ang = ang0 + t * twist;
          const r = rBase * (0.9 + 0.35 * Math.sin(t * Math.PI));
          const y = minH + (maxH - minH) * t;
          const cx = Math.cos(ang) * r, cz = Math.sin(ang) * r;
          const w = 0.28 * Math.pow(Math.sin(t * Math.PI), 0.68);
          const wx = (Math.cos(ang) * 0.35 - Math.sin(ang) * 0.45) * w;
          const wy = 0.72 * w;
          const wz = (Math.sin(ang) * 0.35 + Math.cos(ang) * 0.45) * w;
          pos.push(cx - wx, y - wy, cz - wz, cx + wx, y + wy, cz + wz);
          aAlong.push(t, t);
          aAcross.push(-1, 1);
          aPhase.push(phase, phase);
          if (i < SEGS) {
            const v0 = baseVert + i * 2;
            idx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aAlong', new THREE.Float32BufferAttribute(aAlong, 1));
      g.setAttribute('aAcross', new THREE.Float32BufferAttribute(aAcross, 1));
      g.setAttribute('aPhase', new THREE.Float32BufferAttribute(aPhase, 1));
      g.setIndex(idx);
      return g;
    },

    odAura(ent, on) {
      if (ent._odAura) {
        const A = ent._odAura;
        if (A.group && A.group.parent) A.group.parent.remove(A.group);
        if (A.geos) A.geos.forEach(g => g.dispose());
        if (A.mats) A.mats.forEach(m => m.dispose());
        ent._odAura = null;
      }
      if (!on || !ent.meshRoot) return;
      const col = new THREE.Color(COL[ent.classId] || 0xffd56b);
      const group = new THREE.Group();

      const sigilGeo = new THREE.PlaneGeometry(3.4, 3.4, 8, 8);
      sigilGeo.rotateX(-Math.PI / 2);
      const sigilMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: col } },
        vertexShader: `
          #include <common>
          varying vec2 vL;
          void main() {
            vL = position.xz / 1.7;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uAlpha; uniform vec3 uColor;
          varying vec2 vL;
          void main() {
            float r = length(vL);
            if (r > 1.0) discard;
            float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
            float outer = smoothstep(0.036, 0.0, abs(r - 0.92));
            float mid = smoothstep(0.025, 0.0, abs(r - 0.68)) * 0.8;
            float inner = smoothstep(0.025, 0.0, abs(r - 0.36)) * 0.7;
            float glyphs = step(0.3, sin((ang + uTime * 1.4) * 12.0)) * smoothstep(0.70, 0.75, r) * smoothstep(0.90, 0.85, r);
            float hex = 0.0;
            for (int k = 0; k < 6; k++) {
              float th = float(k) * 1.0472 - uTime * 0.9;
              hex += smoothstep(0.018, 0.0, abs(dot(vL, vec2(cos(th), sin(th))) - 0.34)) * step(r, 0.68);
            }
            float pulse = smoothstep(0.92, 0.0, r) * (0.14 + 0.06 * sin(uTime * 5.0));
            float a = (outer * 1.25 + mid + inner + glyphs * 0.75 + min(hex, 1.0) * 0.75 + pulse) * uAlpha;
            vec3 c = uColor * (a * 1.55) + vec3(1.0) * (outer + min(hex, 1.0) * 0.45) * uAlpha * 0.6;
            gl_FragColor = vec4(min(c, vec3(3.2)), clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const sigil = new THREE.Mesh(sigilGeo, sigilMat);
      sigil.position.y = 0.06; sigil.renderOrder = 7;

      const wispsGeo = this.buildAuraWispsGeo();
      const wispsMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: col } },
        vertexShader: `
          #include <common>
          uniform float uTime;
          attribute float aAlong;
          attribute float aAcross;
          attribute float aPhase;
          varying float vAlong;
          varying float vAcross;
          varying float vPhase;
          void main() {
            vAlong = aAlong; vAcross = aAcross; vPhase = aPhase;
            vec3 transformed = position;
            vec2 rad = normalize(vec2(position.x, position.z) + vec2(1e-4));
            float wave = sin(aAlong * 6.0 - uTime * 5.5 + aPhase);
            transformed.xz += rad * (0.09 * wave * aAlong);
            transformed.y += sin(uTime * 6.0 + aPhase) * 0.06 * aAlong;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uAlpha; uniform vec3 uColor;
          varying float vAlong; varying float vAcross; varying float vPhase;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main() {
            float across = 1.0 - smoothstep(0.15, 1.0, abs(vAcross));
            float env = smoothstep(0.0, 0.14, vAlong) * pow(max(1e-4, 1.0 - vAlong), 0.85);
            float n = vn(vec2(vAlong * 4.5 - uTime * 3.8 + vPhase, vAcross * 2.2));
            float tongue = smoothstep(0.18 + vAlong * 0.45, 0.85, n);
            float core = exp(-abs(vAcross) * 4.5);
            float a = across * env * (0.45 + 0.78 * tongue) * uAlpha;
            vec3 c = uColor * (a * 1.95) + vec3(1.0, 0.98, 0.92) * (core * env * (0.35 + 0.75 * tongue) * 0.95) * uAlpha;
            gl_FragColor = vec4(min(c, vec3(3.0)), clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const wisps = new THREE.Mesh(wispsGeo, wispsMat);
      wisps.renderOrder = 8;

      group.add(sigil); group.add(wisps);
      ent.meshRoot.add(group);
      ent._odAura = { group, mats: [sigilMat, wispsMat], geos: [sigilGeo, wispsGeo] };
    },

    // Crimson-magma Warlord Frenzy flame aura (reuses sculpted helical wisp geometry — zero cylinders)
    frenzyAura(ent, on) {
      if (ent._frenzyAura) {
        const A = ent._frenzyAura;
        if (A.group && A.group.parent) A.group.parent.remove(A.group);
        if (A.geos) A.geos.forEach(g => g.dispose());
        if (A.mats) A.mats.forEach(m => m.dispose());
        ent._frenzyAura = null;
      }
      if (!on || !ent.meshRoot) return;
      const col = new THREE.Color(0xff3b1c);
      const group = new THREE.Group();
      const sigilGeo = new THREE.PlaneGeometry(2.8, 2.8, 6, 6);
      sigilGeo.rotateX(-Math.PI / 2);
      const sigilMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: col } },
        vertexShader: `
          #include <common>
          varying vec2 vL;
          void main() {
            vL = position.xz / 1.4;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform vec3 uColor;
          varying vec2 vL;
          void main() {
            float r = length(vL);
            if (r > 1.0) discard;
            float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
            float outer = smoothstep(0.05, 0.0, abs(r - 0.90));
            float spikes = step(0.15, sin((ang - uTime * 3.2) * 8.0)) * smoothstep(0.62, 0.72, r) * smoothstep(0.92, 0.78, r);
            float core = smoothstep(0.85, 0.0, r) * (0.14 + 0.06 * sin(uTime * 9.0));
            float a = outer * 0.95 + spikes * 0.65 + core;
            vec3 c = uColor * (a * 1.75) + vec3(1.0, 0.82, 0.38) * (outer * 0.55 + spikes * 0.35);
            gl_FragColor = vec4(min(c, vec3(2.8)), clamp(a, 0.0, 0.92));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const sigil = new THREE.Mesh(sigilGeo, sigilMat);
      sigil.position.y = 0.05; sigil.renderOrder = 7;

      const wispsGeo = this.buildAuraWispsGeo();
      const wispsMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0.9 }, uColor: { value: col } },
        vertexShader: `
          #include <common>
          uniform float uTime;
          attribute float aAlong; attribute float aAcross; attribute float aPhase;
          varying float vAlong; varying float vAcross; varying float vPhase;
          void main() {
            vAlong = aAlong; vAcross = aAcross; vPhase = aPhase;
            vec3 transformed = position * 0.88;
            vec2 rad = normalize(vec2(position.x, position.z) + vec2(1e-4));
            float wave = sin(aAlong * 7.0 - uTime * 8.0 + aPhase);
            transformed.xz += rad * (0.11 * wave * aAlong);
            transformed.y += sin(uTime * 8.5 + aPhase) * 0.07 * aAlong;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uAlpha; uniform vec3 uColor;
          varying float vAlong; varying float vAcross; varying float vPhase;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main() {
            float across = 1.0 - smoothstep(0.15, 1.0, abs(vAcross));
            float env = smoothstep(0.0, 0.14, vAlong) * pow(max(1e-4, 1.0 - vAlong), 0.85);
            float n = vn(vec2(vAlong * 5.0 - uTime * 5.2 + vPhase, vAcross * 2.2));
            float tongue = smoothstep(0.16 + vAlong * 0.44, 0.84, n);
            float core = exp(-abs(vAcross) * 4.5);
            float a = across * env * (0.45 + 0.78 * tongue) * uAlpha;
            vec3 c = uColor * (a * 1.85) + vec3(1.0, 0.84, 0.4) * (core * env * (0.35 + 0.7 * tongue) * 0.9) * uAlpha;
            gl_FragColor = vec4(min(c, vec3(2.8)), clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const wisps = new THREE.Mesh(wispsGeo, wispsMat);
      wisps.renderOrder = 8;
      group.add(sigil); group.add(wisps);
      ent.meshRoot.add(group);
      ent._frenzyAura = { group, mats: [sigilMat, wispsMat], geos: [sigilGeo, wispsGeo] };
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      const ents = [this.player];
      if (this.remotePeers) this.remotePeers.forEach(pe => ents.push(pe));
      const t = performance.now() / 1000;
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        if (!e) continue;
        const frOn = !e.dead && (e.frenzyTimer || 0) > 0;
        if (frOn && !e._frenzyAura) this.frenzyAura(e, true);
        else if (!frOn && e._frenzyAura) this.frenzyAura(e, false);
        if (e._frenzyAura && e._frenzyAura.mats) {
          e._frenzyAura.mats.forEach((m) => { if (m.uniforms.uTime) m.uniforms.uTime.value = t; });
        }
        if (!((e._overdriveT || 0) > 0)) continue;
        e._overdriveT = Math.max(0, e._overdriveT - dt);
        if (e === this.player) e.synergy = 0;                       // no synergy builds while awakened
        if (e === this.player && e.cooldowns) {
          for (let s = 1; s <= 4; s++) if (e.cooldowns[s] > 0) e.cooldowns[s] = Math.max(0, e.cooldowns[s] - dt * CDR);   // 40% faster
        }
        if (e._odAura && e._odAura.mats) {
          const al = e._overdriveT < 2 ? (0.35 + 0.55 * Math.abs(Math.sin(t * 10))) : 0.92;
          e._odAura.mats.forEach((m) => { m.uniforms.uTime.value = t; m.uniforms.uAlpha.value = al; });
        }
        e._odEmb = (e._odEmb || 0) - dt;
        if (e._odEmb <= 0 && this.vfxSparks && e.pos) {
          e._odEmb = 0.14;
          const col = COL[e.classId] || 0xffd56b;
          this.vfxSparks(_v.set(e.pos.x, 0.4 + (e.pos.y || 0), e.pos.z), 4, { cols: [col, 0xffffff], speed: [1, 2.5], life: [0.5, 0.9], grav: -3.5, width: 0.04 });
        }
        if (e._overdriveT <= 0) {
          this.odAura(e, false);
          if (e === this.player) this.spawnFloatingText(e.pos.clone().add(_v.set(0, 2.4, 0)), 'OVERDRIVE FADES', '#9fb3d9', 13);
        }
      }
      if (this.player && this.player.dead && this.player._overdriveT > 0) { this.player._overdriveT = 0; this.odAura(this.player, false); }
    }
  });

  window.CR_OVERDRIVE = { DUR, CDR };
})();
