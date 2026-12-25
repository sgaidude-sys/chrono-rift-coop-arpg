/* =============================================================================
 * mmo_vfxskills.js: hero skills and ultimates in the physically based look
 *  mmo_skillvfx.js and mmo_superspells.js call these instead of their older pictures while CR_PBR.on.
 *  Timing, damage, camera and sound stay where they were; this file only draws.
 *  Every class answers with its own matter:
 *    vanguard  steel, stone dust, gold sparks      berserker  fire that turns to smoke
 *    ranger    torn air and thrown grit            arcanist   glowing vapour, clear ice
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_VFXKIT;
  if (!K || !K.on) return;
  const GP = ChronoRiftCoOpGame.prototype, V3 = THREE.Vector3, UP = new V3(0, 1, 0), _a = new V3(), _b = new V3(), _c = new THREE.Color();
  const at = (p, y) => _a.set(p.x, y, p.z);
  const GOLD = 0xffa526, FIRE = 0xff5a16, WIND = 0x2fe08e, VOID = 0x8a45ff, ICE = 0x8fdcff;
  K.live3 = (g) => CR_PBR.tier(g) > 0;
  // which matter a palette stands for (PAL in mmo_skillvfx.js)
  const matterOf = (C) => C.main === 0xffa818 ? 'steel' : C.main === 0xff2a3c ? 'fire' : C.main === 0x1fd67a ? 'wind' : C.elem === 0x9cf2ff ? 'frost' : 'arcane';

  Object.assign(GP, {
    // the ground is struck: a spark-white instant, then what was thrown up settles
    realSlam(pos, C, scale, opts = {}) {
      const s = Math.sqrt(scale), m = opts.matter || matterOf(C), p = new V3(pos.x, 0, pos.z), hue = m === 'steel' ? GOLD : m === 'fire' ? FIRE : m === 'wind' ? WIND : m === 'frost' ? ICE : VOID;
      this.vfxFlash(at(p, .35), 1.7 * s, hue, hue, .13);
      this.vfxShock(p, 4.4 * scale, .75 * s, hue, hue, { dur: .38 });
      this.vfxLight(p, 10 * s, hue, 1.5, .5);
      this.vfxSparks(at(p, .3), 26 * Math.min(1.5, scale), { dir: UP, cone: .3, cols: m === 'steel' ? [0xffb45c, 0xff8c30, GOLD] : [hue, hue, C.main], speed: [6, 17], life: [.35, .95], grav: 15, drag: 1.4, width: .042, jitter: .8 * scale });
      this.vfxSparks(at(p, .2), 16 * Math.min(1.5, scale), { dir: UP, cone: 0, cols: m === 'steel' ? [0xff9a3c] : [hue], speed: [9, 19], life: [.2, .45], grav: 9, drag: 4, width: .03 });
      this.vfxDust(p, 1.35 * scale, { force: m === 'arcane' || m === 'frost' ? .5 : 1.1, chips: m === 'arcane' || m === 'frost' ? 6 : Math.round(10 + 8 * scale) });
      if (m === 'fire') this.vfxBlast(at(p, .5), .95 * scale, { hue, smoke: .8 });
      else if (m === 'frost') { this.vfxShards(at(p, .3), 1.5 * scale, { hue, n: Math.round(20 * s) }); this.vfxRune(p, 3.6 * scale, hue, hue, .9); }
      else if (m === 'arcane') { this.vfxMatter(at(p, .4), 12, { kind: 'arcane', hue, ring: .5 * scale, speed: [2.5 * scale, 5 * scale], rise: .35, size: [.25, .8 * s] }); this.vfxRune(p, 3.4 * scale, hue, hue, .9); }
      else if (m === 'wind') { this.vfxMatter(at(p, .25), 9, { kind: 'mist', col: 0xb9d8c4, ring: .4 * scale, speed: [4 * scale, 7 * scale], drag: 4.5, size: [.25, .95 * s], life: [.35, .7], alpha: .26, rise: .1 }); if (!opts.bare) this.vfxRune(p, 3 * scale, hue, hue, .7); }
      if (this.worldReact) this.worldReact(p, { r: 3 * scale, force: Math.min(1, .55 * scale), kind: m === 'fire' ? 'fire' : m === 'frost' ? 'frost' : m === 'arcane' ? 'arcane' : 'slam' });
    },

    // a shot leaves the hand: a cone of torn air, a spray along the line, almost nothing behind it
    realMuzzle(ent, dir, C, opts = {}) {
      const m = matterOf(C), hue = m === 'wind' ? WIND : m === 'frost' ? ICE : m === 'arcane' ? VOID : m === 'fire' ? FIRE : GOLD, d = dir.clone().normalize();
      const p = new V3(ent.pos.x + d.x * .9, (ent.pos.y || 0) + 1.2 + d.y * .4, ent.pos.z + d.z * .9);
      this.vfxFlash(p, 1.25, C.elem, C.core, .13);
      this.vfxShock(p, 1.5, .45, C.elem, C.core, { axis: d, dur: .26, r0: .15 });
      this.vfxSparks(p, 26, { dir: d, cone: opts.cone == null ? .9 : opts.cone, cols: [hue, C.elem], speed: [14, 30], life: [.14, .34], grav: 2, drag: 4.5, width: .03 });
      this.vfxMatter(p, 8, m === 'wind' ? { kind: 'mist', col: 0xc5dccb, dir: d, cone: .8, speed: [5, 12], drag: 6, size: [.1, .6], life: [.22, .5], alpha: .3 } : { kind: 'arcane', hue: C.elem, dir: d, cone: .75, speed: [4, 10], drag: 6, size: [.12, .5], life: [.2, .45] });
      this.vfxLight(p, 7, C.elem, 1.1, .28);
      if (opts.target) { this.vfxRune(opts.target, opts.targetR || 4.2, C.main, C.core, 1.1); this.vfxLight(opts.target, 9, C.main, .8, .7, .6); }
    },

    // the ranged skills: what the cast does to the air and the ground around it (slots as in the hotbar)
    realSpell(p, slot, from, aim) {
      if (!K.live3(this) || !this.vfxFlash) return;
      const s = Math.sin(p.yaw || 0), c = Math.cos(p.yaw || 0), y = (p.pos.y || 0) + 1.15, hand = { x: p.pos.x + s * .8, y, z: p.pos.z + c * .8 }, fwd = _b.set(s, 0, c);
      if (p.classId === 'ranger') {
        if (slot === 2) {
          this.vfxFlash(_a.set(hand.x, y, hand.z), .9, WIND, WIND, .1);
          this.vfxMatter(hand, 10, { kind: 'mist', col: 0xc5dccb, dir: fwd, cone: .7, speed: [6, 14], drag: 5, size: [.12, .75], life: [.25, .55], alpha: .34 });
          this.vfxSparks(_a.set(hand.x, y, hand.z), 16, { dir: fwd, cone: .82, cols: [WIND], speed: [12, 26], life: [.15, .32], grav: 3, drag: 3, width: .03 });
          this.vfxDust(p.pos, .8, { dir: { x: -s, z: -c }, force: .3, chips: 3 });
        } else if (slot === 3) {
          this.vfxDust(from, 1.3, { force: .9, chips: 8 });
          this.vfxMatter({ x: from.x, y: .6, z: from.z }, 9, { kind: 'mist', col: 0xc5dccb, dir: UP, cone: .2, speed: [2, 7], drag: 3, size: [.2, .9], life: [.35, .75], alpha: .3 });
          const land = () => { if (p.dead) return; this.vfxDust(p.pos, 1.2, { force: .7, chips: 5 }); if (this.worldReact) this.worldReact(p.pos, { r: 2, force: .35, kind: 'slam' }); };
          if (this.vfxLater) this.vfxLater(Math.max(.2, p.leapTimer || .35), land); else land();
        } else if (slot === 4) {
          this.vfxFlash(_a.set(hand.x, y + .6, hand.z), 1, WIND, WIND, .12);
          this.vfxMatter({ x: hand.x, y: y + .5, z: hand.z }, 8, { kind: 'mist', col: 0xc5dccb, dir: UP, cone: .85, speed: [6, 15], drag: 4, size: [.12, .7], life: [.3, .6], alpha: .34 });
          this.vfxSparks(_a.set(hand.x, y + .5, hand.z), 14, { dir: UP, cone: .9, cols: [WIND], speed: [12, 26], life: [.2, .4], grav: 4, drag: 2.5, width: .03 });
        }
        return;
      }
      if (p.classId !== 'arcanist') return;
      const at0 = aim || from;
      if (slot === 2) {
        // everything loose is pulled in, then let go
        this.vfxMatter({ x: at0.x, y: .5, z: at0.z }, 16, { kind: 'arcane', hue: VOID, ring: 3.4, speed: [-9, -5], drag: 1.6, rise: -.05, size: [.55, .2], life: [.4, .6], alpha: .7 });
        this.vfxMatter({ x: at0.x, y: .1, z: at0.z }, 12, { kind: 'dust', col: K.earth(this, at0.x, at0.z), ring: 3.8, speed: [-8, -4], drag: 1.8, rise: -.03, size: [.5, .3], life: [.4, .65], alpha: .36 });
        this.vfxLight(at0, 8, VOID, 1.3, .6);
        if (this.worldReact) this.worldReact(at0, { r: 4, force: .6, kind: 'arcane' });
      } else if (slot === 3) {
        for (const q of [from, p.pos]) {
          this.vfxMatter({ x: q.x, y: 1, z: q.z }, 10, { kind: 'arcane', hue: VOID, dir: UP, cone: -.5, speed: [1.5, 5], drag: 4, size: [.2, .8], life: [.25, .55] });
          this.vfxSparks(_a.set(q.x, 1, q.z), 14, { dir: UP, cone: -.6, cols: [VOID, 0x5fb0ff], speed: [4, 12], life: [.2, .5], grav: 2, drag: 3, width: .028 });
        }
        this.vfxLight(p.pos, 6, VOID, 1.1, .35);
      } else if (slot === 4) {
        // cold runs out along the ground, and the ground answers with splinters
        this.vfxMatter({ x: at0.x, y: .15, z: at0.z }, 18, { kind: 'mist', ring: .8, speed: [9, 16], drag: 2.6, rise: .04, size: [.4, 1.7], life: [.7, 1.4], alpha: .36 });
        this.vfxShards(_a.set(at0.x, .3, at0.z), 2.4, { hue: ICE, n: 26 });
        this.vfxMatter({ x: at0.x, y: .1, z: at0.z }, 20, { kind: 'ice', ring: 2.2, speed: [3, 8], rise: .9, size: [.07, .19], jitter: 1.2, delay: .08 });
        this.vfxGroundRing(_a.set(at0.x, 0, at0.z), .5, 6.8, ICE, ICE, .5);
        this.vfxLight(at0, 11, ICE, 1.4, .6);
        if (this.worldReact) this.worldReact(at0, { r: 7, force: .7, kind: 'frost' });
      }
    },

    // a body crosses the ground faster than the air can close behind it
    realDash(from, to, C) {
      const m = matterOf(C), d = _b.set(to.x - from.x, 0, to.z - from.z), l = d.length(); if (l < .5) return; d.divideScalar(l);
      const n = Math.min(6, Math.ceil(l / 1.5)), dir = { x: d.x, z: d.z };
      for (let i = 0; i < n; i++) { const q = i / n, p = { x: from.x + d.x * l * q, y: 0, z: from.z + d.z * l * q }; this.vfxDust(p, .7, { dir, force: .15, chips: 2 }); if (m === 'arcane' || m === 'frost') this.vfxMatter({ x: p.x, y: 1, z: p.z }, 3, { kind: 'arcane', hue: C.elem, dir: d, cone: .3, speed: [.5, 2.5], size: [.2, .55], life: [.25, .5], delay: q * .06 }); }
    },

    // the big fireball: burning gas inside, earth outside, smoke that takes the daylight as it cools
    realExplosion(pos, o = {}) {
      const r = o.radius || 8, hole = o.hollowCenter || 0, hue = o.midCol === 0xff5a10 ? 0xff8420 : o.midCol === 0xff2e14 ? 0xff4a14 : o.midCol || FIRE, k = o.alphaScale || 1, p = new V3(pos.x, 0, pos.z), low = this.isSuperLite && this.isSuperLite() ? .5 : 1;
      this.vfxMatter(at(p, .7), 20 * low, { kind: 'flame', hue, ring: hole + r * .10, rise: .55, speed: [r * .55, r * 1.5], drag: 3.4, size: [r * .07, r * .20], life: [.32, .75], heat: 1.25, alpha: .85 * k, jitter: r * .12 });
      this.vfxFlash?.(at(p, 1.2), Math.min(5, r * .62), hue, hue, .22);
      this.vfxMatter(at(p, .8), hole ? 7 : 0, { kind: 'flame', hue, dir: UP, cone: .3, speed: [r * .3, r * .9], drag: 3, size: [r * .10, r * .26], life: [.3, .6], heat: 1.5, alpha: k });
      if (!hole) this.vfxMatter(at(p, 1), 9 * low, { kind: 'flame', hue, dir: UP, cone: .82, speed: [r * .8, r * 2.1], drag: 2.6, size: [r * .10, r * .22], life: [.4, .9], heat: 1.2, alpha: .85 * k, jitter: r * .15 });
      this.vfxMatter(at(p, .8), 13 * low, { kind: 'smoke', hue, heat: 1, col: 0x7d6f62, ring: hole + r * .16, rise: .5, speed: [r * .45, r * 1.05], drag: 2.2, size: [r * .11, r * .32], life: [1.1, 2.3], alpha: .58 * k, delay: .05, jitter: r * .15 });
      this.vfxMatter(at(p, .2), 16 * low, { kind: 'dust', col: K.earth(this, p.x, p.z), ring: hole + r * .3, rise: .12, speed: [r * 1.1, r * 1.9], drag: 2.8, size: [r * .06, r * .24], life: [.8, 1.7], alpha: .5 * k });
      this.vfxMatter(at(p, .3), 34 * low, { kind: 'chip', col: K.earth(this, p.x, p.z), dir: UP, cone: .25, speed: [r * .7, r * 2.1], size: [.05, .16], life: [1, 1.9], jitter: r * .5 });
      this.vfxSparks?.(at(p, .9), o.sparkCount || 80, { dir: UP, cone: .05, cols: [hue, 0xff8a2c, 0xffa850], speed: [9, 27], life: [.5, 1.4], grav: 13, drag: 1.1, width: .05, jitter: r * .3 });
      this.vfxShock?.(p, r * 2.1, 2.2, hue, hue, { r0: 1.2, dur: .7 });
      this.vfxLight?.(pos, 30, o.lightCol || hue, 3.0, 1.1);
    }
  });

  // the banner's ground: a burnt-in circle, a low curtain of warm air at its edge. No honeycomb glass, no white cross.
  const phalanx = GP.makePhalanxEffects;
  if (phalanx) GP.makePhalanxEffects = function () {
    const r = phalanx.apply(this, arguments), H = K.GLSL.hot + K.GLSL.noise;
    try {
      const swap = (m, fs) => { Object.assign(m, K.blend); m.fragmentShader = 'uniform float uTime; uniform float uFade; uniform vec3 uColor;' + H + fs; };
      swap(r.ringMat, `
        varying vec2 vL;
        void main() {
          float r = length(vL); if (r > 1.0) discard;
          vec2 u = vL / max(r, 1e-3); float n = vn(vL * 15.0) * 0.6 + vn(vL * 37.0) * 0.4, run = vn(u * 3.0 + vec2(uTime * 0.5, -uTime * 0.35));
          float a = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0)), cell = fract(a * 3.8197), id = floor(a * 3.8197);
          float I = smoothstep(0.010, 0.002, abs(r - 0.955)) + smoothstep(0.006, 0.001, abs(r - 0.86)) * 0.6;
          float sign = step(0.2, cell) * step(cell, 0.8) * (smoothstep(0.012, 0.004, abs(r - 0.885 - 0.03 * h21(vec2(id, 3.0)))) + smoothstep(0.06, 0.02, abs(cell - 0.3 - 0.4 * h21(vec2(id, 7.0)))) * step(0.875, r) * step(r, 0.94));
          I = (I + sign * 0.6) * smoothstep(0.20, 0.55, n);
          float ember = smoothstep(0.62, 0.95, run), wash = smoothstep(0.55, 0.96, r) * (0.05 + 0.07 * run);
          gl_FragColor = vec4(crHot(crLin(uColor), 0.42 + 0.40 * ember) * I * 0.9 + crLin(uColor) * wash, clamp(I * 0.45 + wash * 0.6, 0.0, 0.7)) * uFade;
        }`);
      swap(r.domeMat, `
        varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
        void main() {
          float y = vLocal.y, a = atan(vLocal.z, max(abs(vLocal.x), 1e-4) * (vLocal.x >= 0.0 ? 1.0 : -1.0)); vec2 c = vec2(cos(a), sin(a));
          float n = vn(c * 7.0 + vec2(0.0, y * 7.0 - uTime * 0.9)) * 0.6 + vn(c * 17.0 + vec2(y * 13.0 - uTime * 1.6, 2.0)) * 0.4;
          float low = pow(max(0.0, 1.0 - y / 0.30), 2.2) * smoothstep(0.25, 0.85, n + 0.15), high = smoothstep(0.7, 0.05, y) * smoothstep(0.60, 0.90, n) * 0.10;
          float ndv = min(1.0, abs(dot(vN / max(length(vN), 1e-4), vV / max(length(vV), 1e-4)))), rim = pow(max(1e-4, 1.0 - ndv), 3.0) * smoothstep(0.75, 0.1, y) * 0.16;
          gl_FragColor = vec4(crHot(crLin(uColor), 0.32 + 0.3 * low) * (low * 0.34 + high + rim * n), clamp(low * 0.16 + high * 0.3, 0.0, 0.4)) * uFade;
        }`);
      swap(r.orbitMat, `
        varying vec2 vUv;
        void main() {
          float ends = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265), n = vn(vec2(vUv.x * 9.0 - uTime * 1.4, vUv.y * 3.0)) * 0.6 + vn(vec2(vUv.x * 23.0 - uTime * 2.0, vUv.y * 7.0)) * 0.4;
          float I = ends * smoothstep(0.45, 0.85, n + 0.2 * (1.0 - abs(vUv.y - 0.5) * 4.0)) * smoothstep(0.5, 0.1, abs(vUv.y - 0.5));
          gl_FragColor = vec4(crHot(crLin(uColor), 0.35 + 0.3 * n) * I * 0.5, I * 0.25) * uFade;
        }`);
    } catch (e) { console.warn('[vfxskills]', e); }
    return r;
  };

  // overdrive: heat that clings to the body and a burnt circle, instead of a white clock face
  for (const [name, slot] of [['odAura', '_odAura'], ['frenzyAura', '_frenzyAura']]) {
    const old = GP[name]; if (!old) continue;
    GP[name] = function (ent) {
      const r = old.apply(this, arguments), A = ent[slot];
      if (A && A.mats && A.mats.length > 1 && !A.real) {
        A.real = true; const H = K.GLSL.hot + K.GLSL.noise, al = m => m.uniforms.uAlpha ? 'uniform float uAlpha;' : 'const float uAlpha = 1.0;';
        const s = A.mats[0], w = A.mats[1]; Object.assign(s, K.blend); Object.assign(w, K.blend);
        s.fragmentShader = 'uniform float uTime; uniform vec3 uColor; varying vec2 vL;' + al(s) + H + `
          void main() {
            float r = length(vL); if (r > 1.0) discard; vec2 u = vL / max(r, 1e-3); float t = mod(uTime, 60.0);
            float n = vn(vL * 7.0 + vec2(t * 0.6, -t * 0.4)) * 0.6 + vn(vL * 19.0 - vec2(t, 0.0)) * 0.4, run = vn(u * 2.5 + vec2(t * 0.9, -t * 0.7));
            float line = smoothstep(0.022, 0.004, abs(r - 0.86 - 0.05 * (n - 0.5))) * smoothstep(0.30, 0.65, run), glow = smoothstep(0.9, 0.2, r) * smoothstep(0.35, 0.8, n) * 0.16;
            gl_FragColor = vec4(crHot(crLin(uColor), 0.45 + 0.35 * run) * line * 0.8 + crLin(uColor) * glow, clamp(line * 0.4 + glow * 0.5, 0.0, 0.5)) * uAlpha;
          }`;
        w.fragmentShader = 'uniform float uTime; uniform vec3 uColor; varying float vAlong; varying float vAcross; varying float vPhase;' + al(w) + H + `
          void main() {
            float t = mod(uTime, 60.0), n = vn(vec2(vAlong * 5.0 - t * 3.8 + vPhase, vAcross * 1.7)) * 0.6 + vn(vec2(vAlong * 13.0 - t * 6.5 + vPhase, vAcross * 4.3)) * 0.4;
            float env = smoothstep(0.0, 0.2, vAlong) * pow(max(1e-4, 1.0 - vAlong), 1.2), I = smoothstep(0.42 + 0.35 * abs(vAcross) + 0.2 * vAlong, 0.88, n + 0.12) * env;
            gl_FragColor = vec4(crHot(crLin(uColor), clamp(0.28 + 0.65 * n * (1.0 - vAlong), 0.0, 1.0)) * I * 0.9, clamp(I * 0.35, 0.0, 0.5)) * uAlpha;
          }`;
      }
      return r;
    };
  }

  // every ultimate tells the ground when it lands
  const cue = GP.superImpactCue;
  if (cue) GP.superImpactCue = function (cls, pos) {
    const r = cue.apply(this, arguments), x = pos.x, z = pos.z;
    if (this.worldReact) this.worldReact(new V3(x, 0, z), { r: cls === 'vanguard' ? 13 : 9, force: 1, kind: cls === 'vanguard' ? 'slam' : cls === 'arcanist' ? 'arcane' : cls === 'ranger' ? 'storm' : 'cut' });
    if (this.vfxDust) this.vfxDust({ x, z }, cls === 'vanguard' ? 4.2 : 2.8, { force: 1.6, chips: 26 });
    return r;
  };

  // full-height beams used to stand in front of the hero. Now slim columns of light rise around the spot.
  const beam = GP.spawnLightPillar;
  if (beam) GP.spawnLightPillar = function (pos, color, dur = 1, radius = 1, height = 20) {
    if (!K.live3(this) || !this.vfxPillar) return beam.apply(this, arguments);
    const r = Math.max(1.1, radius * 1.1), a0 = Math.random() * 6.28;
    for (let i = 0; i < 5; i++) { const a = a0 + i * 1.2566; this.vfxPillar(_a.set(pos.x + Math.cos(a) * r, 0, pos.z + Math.sin(a) * r), Math.min(7, height * .3) * (.6 + .5 * Math.random()), .16 + .07 * radius, color, color, i * .045); }
    this.vfxMatter(at(pos, .2), 10, { kind: 'arcane', hue: color, ring: r * .8, rise: 1.6, speed: [1.2, 3], grav: -3, size: [.12, .42], life: [.5, 1.05], alpha: .6 });
    this.vfxSparks(at(pos, .3), 16, { dir: UP, cone: .8, cols: [color], speed: [3, 8], life: [.6, 1.3], grav: -1.5, drag: 1.6, width: .026, jitter: 2 * r });
  };

  // painted sprite sheets give way to the same matter
  const book = GP.spawnVFXFlipbook;
  if (book) GP.spawnVFXFlipbook = function (key, pos, scale = 2.8, duration = .42, color = 0xffffff, flat = false) {
    if (!K.live3(this) || !this.vfxFlash || !this._svx || pos.y < -100) return book.apply(this, arguments);
    const y = (pos.y || 0) + 1.15, hue = color === 0xffffff ? 0xffa850 : color;
    if (flat) {
      if (key !== 'eldenring' && key !== 'vortex' && key !== 'smallhit') return book.apply(this, arguments);
      this.vfxGroundRing(at(pos, 0), .3, scale * .5, hue, hue, Math.min(.7, duration)); return;
    }
    if (key === 'impact' || key === 'smallhit') { this.vfxFlash(at(pos, y), Math.min(1.8, scale * .45), hue, hue, .13); return; }
    if (key === 'bighit') { this.vfxFlash(at(pos, y), Math.min(2.4, scale * .5), hue, hue, .15); this.vfxMatter(at(pos, y), 6, { kind: 'smoke', hue, heat: .7, dir: UP, cone: -.4, speed: [1.5, 4], size: [.2, .28 * scale], life: [.4, .9], alpha: .4 }); return; }
    if (key === 'explosion') { this.vfxFlash(at(pos, y), Math.min(2.6, scale * .5), hue, hue, .15); const c = _c.setHex(hue), fire = c.r > .75 && c.b < .5; this.vfxBlast(at(pos, y * .6), Math.min(2.4, scale * .34), { hue, arcane: !fire, smoke: fire ? 1 : 0 }); if (!fire) this.vfxMatter(at(pos, .4), 6, { kind: 'mist', col: 0xc9d8d4, ring: .5, speed: [2, 4], size: [.3, .3 * scale], life: [.4, .9], alpha: .26 }); return; }
    if (key === 'charged' || key === 'anima') { this.vfxMatter(at(pos, y), 9, { kind: 'arcane', hue, dir: UP, cone: -.6, speed: [1, 3.4], size: [.15, .2 * scale], life: [.3, .7] }); return; }
    return book.apply(this, arguments);
  };
})();
