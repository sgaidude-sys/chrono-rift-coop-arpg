// =============================================================================
// CHRONO-RIFT EPIC VFX — bloom + cinematic grade, zone atmosphere particles,
// elite/boss auras, level-up light pillars, loot glows, starfield sky.
// Adaptive: bloom is skipped on phones / slow GPUs (or ?fx=low).
// =============================================================================
(function () {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;
  const origInit = GP.initMMOWorld;
  const origUpdate = GP.updateMMOWorld;
  const origUpgrade = GP.upgradeEntityToGLB;
  const origGainXP = GP.gainXP;
  const origSpawnItemDrop = GP.spawnItemDrop;

  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const params = new URLSearchParams(location.search);
  const FX_LOW = params.get('fx') === 'low';

  // Cinematic grade: contrast, saturation, warm highlights / cool shadows, vignette
  const GradeShader = {
    uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.32 }, uSat: { value: 1.1 }, uContrast: { value: 1.03 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uVignette; uniform float uSat; uniform float uContrast; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        vec3 col = c.rgb;
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, uSat);
        col = (col - 0.5) * uContrast + 0.5;
        col += vec3(0.035, 0.018, -0.02) * smoothstep(0.45, 1.0, l);
        col += vec3(-0.012, 0.0, 0.03) * (1.0 - smoothstep(0.0, 0.35, l));
        vec2 d = vUv - 0.5;
        col *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
      }`
  };

  const ZONE_PARTICLES = {
    town:        { color: 0xffd06b, color2: 0xfff0c2, size: 1.05, count: 160, vy: 0.25, drift: 0.35, twinkle: 1, mode: 0 },
    meadows:     { color: 0xd8ff7a, color2: 0xffd86b, size: 1.00, count: 220, vy: 0.14, drift: 0.55, twinkle: 1, mode: 0 },
    whisperwood: { color: 0x9dff6b, color2: 0x4ef0c8, size: 1.12, count: 260, vy: 0.10, drift: 0.65, twinkle: 1, mode: 0 },
    catacombs:   { color: 0x5effc2, color2: 0x8ad8ff, size: 1.22, count: 220, vy: 0.45, drift: 0.25, twinkle: 1, mode: 0 },
    badlands:    { color: 0xe8b47a, color2: 0xffd088, size: 0.78, count: 320, vy: -0.05, drift: 2.6, twinkle: 0, mode: 2 },
    frostpeak:   { color: 0xffffff, color2: 0xbfeaff, size: 1.05, count: 520, vy: -2.2, drift: 0.75, twinkle: 0, mode: 1 },
    breach:      { color: 0x6ff0ff, color2: 0xb266ff, size: 1.10, count: 260, vy: 0.6, drift: 0.35, twinkle: 1, mode: 0 },
    infernal:    { color: 0xff7a2a, color2: 0xffd56b, size: 1.15, count: 360, vy: 1.6, drift: 0.65, twinkle: 1, mode: 3 },
    citadel:     { color: 0xd28bff, color2: 0xffd56b, size: 1.12, count: 280, vy: 0.5, drift: 0.45, twinkle: 1, mode: 0 }
  };

  const ZP_VERT = `
    #include <common>
    uniform float uTime;
    uniform float uSize;
    uniform float uVy;
    uniform float uDrift;
    uniform float uTwinkle;
    uniform vec3 uPlayerPos;
    attribute vec4 aSeed;
    varying float vAlpha;
    varying float vMix;
    varying float vPhase;
    void main() {
      vMix = aSeed.x;
      vPhase = aSeed.y * 6.2831853;
      float spd = 0.6 + aSeed.z * 0.8;
      vec3 local = position;
      local.x += sin(uTime * 0.6 + aSeed.y * 40.0) * uDrift * 2.5 + (uDrift > 2.0 ? uTime * uDrift : 0.0);
      local.z += cos(uTime * 0.5 + aSeed.z * 30.0) * uDrift * 1.8;
      local.y += uTime * uVy * spd;
      vec2 relXZ = mod((local.xz - uPlayerPos.xz) + 35.0, 70.0) - 35.0;
      float relY = mod(local.y, 17.5) + 0.35;
      vec3 transformed = vec3(uPlayerPos.x + relXZ.x, relY, uPlayerPos.z + relXZ.y);
      #include <project_vertex>
      float edgeFade = smoothstep(35.0, 26.0, max(abs(relXZ.x), abs(relXZ.y)));
      float tw = uTwinkle > 0.5 ? (0.48 + 0.52 * sin(uTime * (1.8 + aSeed.w * 2.6) + vPhase)) : 0.85;
      vAlpha = edgeFade * tw;
      gl_PointSize = clamp(uSize * (160.0 / max(2.0, -mvPosition.z)) * (0.7 + aSeed.w * 0.5), 2.0, 24.0);
    }`;
  const ZP_FRAG = `
    uniform vec3 uColor;
    uniform vec3 uColor2;
    uniform float uMode;
    varying float vAlpha;
    varying float vMix;
    varying float vPhase;
    void main() {
      vec2 uv = gl_PointCoord * 2.0 - 1.0;
      float d = length(uv);
      if (d > 1.0) discard;
      float core = exp(-d * d * 4.8);
      float shape = core;
      if (uMode < 0.5 || uMode > 2.5) {
        float star = (exp(-abs(uv.x) * 10.0) * exp(-abs(uv.y) * 2.4) + exp(-abs(uv.y) * 10.0) * exp(-abs(uv.x) * 2.4)) * 0.55;
        shape = core * 0.85 + star;
      }
      vec3 col = mix(uColor, uColor2, vMix) * (shape * 1.45) + vec3(1.0) * (exp(-d * d * 12.0) * 0.45);
      float a = clamp(shape * vAlpha, 0.0, 0.92);
      gl_FragColor = vec4(min(col, vec3(2.2)), a);
    }`;

  function softDotTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d', { willReadFrequently: true });
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  Object.assign(GP, {
    initMMOWorld() {
      origInit.call(this);
      this.initEpicVFX();
    },

    initEpicVFX() {
      this.fxLow = FX_LOW;
      this._dotTex = softDotTexture();
      this.buildZoneParticles();
      this.addStarfield();
      if (!FX_LOW && THREE.EffectComposer && THREE.UnrealBloomPass) {
        try {
          const w = window.innerWidth, h = window.innerHeight;
          this.composer = new THREE.EffectComposer(this.renderer);
          this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
          this.bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w * 0.5, h * 0.5), 0.48, 0.35, 0.93);
          this.composer.addPass(this.bloomPass);
          this.gradePass = new THREE.ShaderPass(GradeShader);
          this.composer.addPass(this.gradePass);
          this.fxOn = true;
          window.addEventListener('resize', () => {
            if (!this.composer) return;
            this.composer.setSize(window.innerWidth, window.innerHeight);
            this.bloomPass.setSize(window.innerWidth * 0.5, window.innerHeight * 0.5);
          });
        } catch (e) {
          console.warn('[VFX] bloom unavailable', e);
          this.composer = null;
        }
      }
      if (isTouch) this.renderer.setPixelRatio(Math.min(2.0, window.devicePixelRatio || 1));
      this._fpsWindow = [];
    },

    renderFrame() {
      if (this.composer && this.fxOn) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    },

    // Auto-disable heavy passes if the device can't keep up (after warmup so startup stalls don't trigger)
    adaptiveFX(dt) {
      if (!this.isInWorld || !this.composer || !this.fxOn) return;
      this._fxWarmup = (this._fxWarmup || 0) + Math.min(dt, 0.1);
      if (this._fxWarmup < 4.5) return;
      this._fpsWindow.push(dt);
      if (this._fpsWindow.length < 180) return;
      const avg = this._fpsWindow.reduce((a, b) => a + b, 0) / this._fpsWindow.length;
      this._fpsWindow.length = 0;
      if (avg > 1 / 22) {
        if (this.bloomPass && this.bloomPass.enabled) {
          this.bloomPass.enabled = false;
          if (this.shaftPass) this.shaftPass.enabled = false;
          const r = this.renderer;
          if (r && r.getPixelRatio && r.getPixelRatio() > 1.4) {
            r.setPixelRatio(1.4);
            r.setSize(window.innerWidth, window.innerHeight);
            if (this.composer.setPixelRatio) this.composer.setPixelRatio(1.4);
            this.composer.setSize(window.innerWidth, window.innerHeight);
          }
          console.info('[VFX] low frame rate — bloom & shafts stepped down (keeping color grade)');
        } else if (avg > 1 / 18) {
          if (this.thinPost) { if (this._thinPost) return; this.thinPost(); }   // keeps the shaders that are already built (mmo_polish.js)
          else this.fxOn = false;
          console.info('[VFX] very low frame rate — post-processing reduced');
        }
      }
    },

    // ---- starfield on the existing sky dome -----------------------------------
    addStarfield() {
      const mat = this.skyDome && this.skyDome.material;
      if (!mat || !mat.fragmentShader || mat.fragmentShader.includes('starHash')) return;
      mat.fragmentShader = mat.fragmentShader
        .replace('void main() {', `float starHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
            void main() {`)
        .replace('gl_FragColor = vec4(sky, 1.0);', `
              vec3 sp = floor(dir * 220.0);
              float st = starHash(sp);
              float star = smoothstep(0.9965, 1.0, st) * smoothstep(0.12, 0.45, elev);
              star *= 0.6 + 0.4 * sin(uTime * (1.5 + st * 4.0) + st * 40.0);
              sky += vec3(0.9, 0.95, 1.0) * star * 1.6;
              gl_FragColor = vec4(sky, 1.0);`);
      mat.needsUpdate = true;
    },

    // ---- zone atmosphere particles (GPU-wrapped around hero, terrain-aware) ----
    buildZoneParticles() {
      const N = 520;
      const pos = new Float32Array(N * 3);
      const aSeed = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 70;
        pos[i * 3 + 1] = Math.random() * 17.5;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
        aSeed[i * 4] = Math.random();
        aSeed[i * 4 + 1] = Math.random();
        aSeed[i * 4 + 2] = Math.random();
        aSeed[i * 4 + 3] = Math.random();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 4));
      const cfg = ZONE_PARTICLES.town;
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: cfg.size },
          uVy: { value: cfg.vy },
          uDrift: { value: cfg.drift },
          uTwinkle: { value: cfg.twinkle },
          uMode: { value: cfg.mode },
          uColor: { value: new THREE.Color(cfg.color) },
          uColor2: { value: new THREE.Color(cfg.color2) },
          uPlayerPos: { value: new THREE.Vector3() }
        },
        vertexShader: ZP_VERT,
        fragmentShader: ZP_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      this.scene.add(pts);
      this.zoneParticles = { pts, geo, mat, N, cfg, key: 'town' };
    },

    updateZoneParticles(dt) {
      const zp = this.zoneParticles;
      if (!zp) return;
      const key = this._mmoZoneKey || 'town';
      if (key !== zp.key) {
        zp.key = key;
        const c = zp.cfg = ZONE_PARTICLES[key] || ZONE_PARTICLES.meadows;
        const u = zp.mat.uniforms;
        u.uColor.value.setHex(c.color);
        u.uColor2.value.setHex(c.color2 || c.color);
        u.uSize.value = c.size;
        u.uVy.value = c.vy;
        u.uDrift.value = c.drift;
        u.uTwinkle.value = c.twinkle;
        u.uMode.value = c.mode || 0;
      }
      const c = zp.cfg;
      const n = Math.min(zp.N, (this.fxLow || this._ultraLow) ? Math.round(c.count * 0.48) : c.count);
      zp.geo.setDrawRange(0, n);
      const u = zp.mat.uniforms;
      u.uTime.value = this.clock ? this.clock.getElapsedTime() : performance.now() * 0.001;
      if (this.player && this.player.pos) u.uPlayerPos.value.copy(this.player.pos);
    },

    // ---- elite / boss auras ---------------------------------------------------
    upgradeEntityToGLB(entity, modelKey, scale) {
      origUpgrade.call(this, entity, modelKey, scale);
      if (!entity.typeKey || !(entity.isElite || entity.isBoss) || !entity.meshRoot) return;
      const R = entity.isWorldBoss ? 7.8 : (entity.isBoss ? 5.2 : 1.9);
      const theme = (entity.isBoss && this.bossTheme) ? this.bossTheme(entity) : null;
      const col = theme ? theme.main : (entity.isWorldBoss ? 0xc84bff : (entity.isBoss ? 0xff3b3b : 0xffc34a));
      const tier = entity.isWorldBoss ? 2.0 : (entity.isBoss ? 1.0 : 0.0);
      if (!this._bossAuraGeo) {
        const g = new THREE.PlaneGeometry(2, 2, 10, 10);
        g.rotateX(-Math.PI / 2);
        g.userData.shared = true;
        this._bossAuraGeo = g;
      }
      const mat = this.makeBossAuraMaterial(col, tier, entity.enraged);
      const mesh = new THREE.Mesh(this._bossAuraGeo, mat);
      mesh.position.y = 0.06;
      mesh.scale.setScalar(R);
      mesh.renderOrder = 6;
      entity.meshRoot.add(mesh);
      entity._aura = { mesh, mat };
    },

    makeBossAuraMaterial(col, tier, enraged) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uEnrage: { value: enraged ? 1.0 : 0.0 },
          uTier: { value: tier },
          uColor: { value: new THREE.Color(col) }
        },
        vertexShader: `
          #include <common>
          varying vec2 vL;
          void main() {
            vL = position.xz;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uEnrage; uniform float uTier; uniform vec3 uColor;
          varying vec2 vL;
          void main() {
            float r = length(vL);
            if (r > 1.0) discard;
            float ang = atan(vL.y, max(abs(vL.x), 1e-4) * (vL.x >= 0.0 ? 1.0 : -1.0));
            float rot = uTime * (0.55 + uTier * 0.25 + uEnrage * 0.9);
            float outer = smoothstep(0.042, 0.0, abs(r - 0.93));
            float inner = smoothstep(0.032, 0.0, abs(r - 0.66)) * 0.78;
            float ticks = step(0.42, sin((ang + rot) * (uTier > 0.5 ? 16.0 : 12.0))) * smoothstep(0.70, 0.75, r) * smoothstep(0.90, 0.85, r);
            float poly = 0.0;
            if (uTier > 0.5) {
              for (int k = 0; k < 8; k++) {
                float th = float(k) * 0.785398 - rot * 0.8;
                poly += smoothstep(0.022, 0.0, abs(dot(vL, vec2(cos(th), sin(th))) - 0.36)) * step(r, 0.68);
              }
            } else {
              for (int k = 0; k < 6; k++) {
                float th = float(k) * 1.047197 - rot * 0.8;
                poly += smoothstep(0.026, 0.0, abs(dot(vL, vec2(cos(th), sin(th))) - 0.35)) * step(r, 0.66);
              }
            }
            float pulse = 0.82 + 0.18 * sin(uTime * (2.6 + uEnrage * 4.5));
            float glow = smoothstep(0.95, 0.25, r) * (0.10 + uTier * 0.06);
            float intensity = (outer * 1.15 + inner + ticks * 0.68 + min(poly, 1.0) * 0.7 + glow) * pulse;
            vec3 baseCol = mix(uColor, vec3(1.0, 0.14, 0.22), uEnrage * 0.82);
            vec3 c = baseCol * intensity * (1.25 + uTier * 0.22) + vec3(1.0) * (outer * 0.35 + min(poly, 1.0) * 0.2) * pulse;
            gl_FragColor = vec4(min(c, vec3(2.6)), clamp(intensity, 0.0, 0.92));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
    },

    updateAuras(dt) {
      const t = this.clock ? this.clock.getElapsedTime() : 0;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        const a = m._aura;
        if (!a || !a.mesh) continue;
        a.mesh.visible = !m.dead;
        if (a.mesh.visible && a.mat) {
          a.mat.uniforms.uTime.value = t + i * 0.37;
          a.mat.uniforms.uEnrage.value = m.enraged ? 1.0 : 0.0;
        }
      }
    },

    // ---- level-up light pillar ----------------------------------------------------
    gainXP(amount, showText) {
      const before = this.player.level;
      origGainXP.call(this, amount, showText);
      if (this.player.level > before) this.spawnLightPillar(this.player.pos, 0xffe08a, 3.2);
    },

    makeLightPillar(pos, color, dur = 2.5, radius = 1.6, height = 26) {
      if (!this._pillarBeamGeo) {
        this._pillarBeamGeo = new THREE.CylinderGeometry(1, 1, 1, 28, 10, true);
        this._pillarBeamGeo.translate(0, 0.5, 0);
        this._pillarRingGeo = new THREE.PlaneGeometry(2, 2, 12, 12);
        this._pillarRingGeo.rotateX(-Math.PI / 2);
      }
      const col = new THREE.Color(color);
      const coreCol = new THREE.Color(0xffffff).lerp(col, 0.25);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: col }, uCore: { value: coreCol } },
        vertexShader: `
          #include <common>
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vUv = uv;
            float rad = mix(1.45, 0.58, pow(max(1e-4, uv.y), 0.55));
            vec3 transformed = vec3(position.x * rad, position.y, position.z * rad);
            #include <project_vertex>
            vec3 nn = normalMatrix * normal;
            float nl = length(nn);
            vN = nl > 1e-4 ? nn / nl : vec3(0.0, 1.0, 0.0);
            vV = -mvPosition.xyz;
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uAlpha; uniform vec3 uColor; uniform vec3 uCore;
          varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main() {
            vec3 nN = vN / max(length(vN), 1e-4);
            vec3 nV = vV / max(length(vV), 1e-4);
            float ndotv = min(1.0, abs(dot(nN, nV)));
            float softEdge = pow(max(1e-4, ndotv), 1.55);
            float innerCore = pow(max(1e-4, ndotv), 3.8);
            float s1 = 0.5 + 0.5 * sin(vUv.x * 25.1327 + vUv.y * 8.0 - uTime * 5.0);
            float s2 = 0.5 + 0.5 * sin(vUv.x * 50.2655 - vUv.y * 12.0 - uTime * 8.5);
            float streaks = 0.35 + 0.65 * pow(max(1e-4, s1 * 0.6 + s2 * 0.4), 1.3);
            float env = smoothstep(0.0, 0.08, vUv.y) * pow(max(1e-4, 1.0 - vUv.y), 1.45);
            float a = softEdge * env * streaks * uAlpha;
            vec3 c = (uColor * 1.45 * streaks + uCore * innerCore * 1.55) * softEdge * env * uAlpha;
            gl_FragColor = vec4(min(c, vec3(3.2)), clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const m = new THREE.Mesh(this._pillarBeamGeo, mat);
      m.position.set(pos.x, 0, pos.z);
      m.scale.set(radius, height, radius);
      m.renderOrder = 12;

      const ringMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: col }, uCore: { value: coreCol } },
        vertexShader: `
          #include <common>
          varying vec2 vL;
          void main() {
            vL = position.xz;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uAlpha; uniform vec3 uColor; uniform vec3 uCore;
          varying vec2 vL;
          void main() {
            float r = length(vL);
            if (r > 1.0) discard;
            float outer = smoothstep(0.06, 0.0, abs(r - 0.92));
            float inner = smoothstep(0.05, 0.0, abs(r - 0.58)) * 0.7;
            float glow = smoothstep(0.95, 0.0, r) * 0.22;
            float shimmer = 0.8 + 0.2 * sin(atan(vL.y, max(abs(vL.x), 1e-4)) * 8.0 - uTime * 6.0);
            float a = (outer * shimmer + inner + glow) * uAlpha;
            vec3 c = uColor * (outer * 1.6 + inner + glow) + uCore * outer * 0.9;
            gl_FragColor = vec4(c * uAlpha, clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(this._pillarRingGeo, ringMat);
      ring.position.set(pos.x, 0.08, pos.z);
      ring.renderOrder = 11;
      return { m, ring, t: 0, dur, radius, height };
    },

    spawnLightPillar(...args) {
      const pillar = this.makeLightPillar(...args);
      this.scene.add(pillar.m, pillar.ring);
      (this._pillars || (this._pillars = [])).push(pillar);
    },

    updatePillars(dt) {
      if (!this._pillars) return;
      for (let i = this._pillars.length - 1; i >= 0; i--) {
        const p = this._pillars[i];
        p.t += dt;
        const k = p.t / p.dur;
        const alpha = k < 0.14 ? k / 0.14 : Math.max(0, 1 - (k - 0.14) / 0.86);
        const wScale = p.radius * (1 + k * 0.38);
        p.m.scale.set(Math.max(0.05, wScale), Math.max(0.1, p.height), Math.max(0.05, wScale));
        p.m.material.uniforms.uTime.value = p.t;
        p.m.material.uniforms.uAlpha.value = alpha * 0.92;
        p.ring.scale.setScalar(Math.max(0.6, p.radius * (0.8 + k * 4.2)));
        p.ring.material.uniforms.uTime.value = p.t;
        p.ring.material.uniforms.uAlpha.value = Math.max(0, 1 - k * 1.25);
        if (k >= 1) {
          this.scene.remove(p.m); this.scene.remove(p.ring);
          p.m.material.dispose(); p.ring.material.dispose();
          this._pillars.splice(i, 1);
        }
      }
    },

    // ---- loot: epic+ items get a ground halo and a pillar flash ------------------------
    spawnItemDrop(pos, item, gold, trophy) {
      origSpawnItemDrop.call(this, pos, item, gold, trophy);
      if (!item) return;
      const idx = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'chrono'].indexOf(item.rarity);
      if (idx < 2) return;
      const ld = this.lootDrops[this.lootDrops.length - 1];
      const col = new THREE.Color(window.MMO.RARITIES[idx].color);
      if (!this._lootHaloGeo) {
        this._lootHaloGeo = new THREE.PlaneGeometry(2, 2, 6, 6);
        this._lootHaloGeo.rotateX(-Math.PI / 2);
      }
      const haloMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: col }, uBoost: { value: 0.75 + idx * 0.18 } },
        vertexShader: `
          #include <common>
          varying vec2 vL;
          void main() {
            vL = position.xz;
            vec3 transformed = position;
            #include <project_vertex>
          }`,
        fragmentShader: `
          uniform vec3 uColor; uniform float uBoost;
          varying vec2 vL;
          void main() {
            float r = length(vL);
            if (r > 1.0) discard;
            float ring1 = smoothstep(0.075, 0.0, abs(r - 0.88));
            float ring2 = smoothstep(0.055, 0.0, abs(r - 0.62)) * 0.75;
            float core = smoothstep(0.88, 0.0, r) * 0.25;
            float a = (ring1 + ring2 + core) * 0.92;
            vec3 c = uColor * (ring1 * 1.6 + ring2 * 1.2 + core) * uBoost + vec3(1.0) * ring1 * 0.45;
            gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const halo = new THREE.Mesh(this._lootHaloGeo, haloMat);
      halo.scale.setScalar(0.95 + idx * 0.16);
      halo.position.y = 0.06;
      ld.group.add(halo);
      if (idx >= 3) this.spawnLightPillar(ld.pos, col.getHex(), 1.6, 0.5, 14);
    },

    // ---- see-through cutout: props between the camera and the hero become transparent
    patchOccluderMaterial(mat) {
      if (Array.isArray(mat)) { mat.forEach(m => this.patchOccluderMaterial(m)); return; }
      if (!mat || !mat.userData || mat.userData.occPatched || mat.isShaderMaterial) return;
      mat.userData.occPatched = true;
      const U = this._occU || (this._occU = { uOccA: { value: new THREE.Vector3() }, uOccB: { value: new THREE.Vector3() } });
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, r) => {
        if (prev) prev(shader, r);
        shader.uniforms.uOccA = U.uOccA;
        shader.uniforms.uOccB = U.uOccB;
        shader.uniforms.uOccTall = { value: mat.userData.occTall ? 1 : 0 };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec4 vOccW;\nuniform vec3 uOccA;')
          .replace('#include <project_vertex>', `#include <project_vertex>
            vec4 occW = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              occW = instanceMatrix * occW;
            #endif
            occW = modelMatrix * occW;
            // where it is really drawn, on its own ground: on a slope the flat position cut the opening metres away from
            // the view line, and a tree taller than the camera hid the hero. w = height above the ground it stands on.
            #ifdef TERRAIN_DISPLACE
              vOccW = vec4(terrW.xyz, occW.y);
            #else
              vOccW = vec4(occW.xyz, occW.y - uOccA.y + 1.2);
            #endif`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec4 vOccW; uniform vec3 uOccA; uniform vec3 uOccB; uniform float uOccTall;')
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            {
              vec3 ab = uOccB - uOccA;
              float t = clamp(dot(vOccW.xyz - uOccA, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
              float d = length(vOccW.xyz - (uOccA + ab * t));
              // a cone from the hero to the lens, not a tube: the opening stays the same size on screen, so a tree
              // beside the camera keeps its crown. Its edge thins out through a fine fixed grain instead of a checker.
              // It also fades in over the first metre before the hero and the first half metre above the knee: ending on a
              // flat plane sliced walls and posts that crossed it into triangles and blades.
              float ahead = t * length(ab);
              if ((ahead > 0.05 || uOccTall > 0.5) && vOccW.w > 0.8) {
                float open = smoothstep(0.05, 1.0, ahead) * smoothstep(0.8, 1.4, vOccW.w);
                float r = mix(2.5, 0.55, t);
                float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                float keep = smoothstep(r * 0.72, r * 1.3, d) * smoothstep(0.9, 2.4, length(vOccW.xyz - uOccB));
                // Whisperwood's trees reach above the lens: a crown the camera stands in gives way, so foes show too
                // (only under the usual high view: a low, close camera keeps the roof of leaves over the hero)
                keep = min(keep, mix(1.0, smoothstep(6.5, 13.0, length(vOccW.xyz - uOccB)), uOccTall * smoothstep(4.0, 6.5, vOccW.w) * smoothstep(5.0, 8.5, ab.y)));
                keep = 1.0 - (1.0 - keep) * open;
                if (keep < 0.996 && grain >= keep) discard;
              }
            }`);
      };
      mat.needsUpdate = true;
    },

    // The world builders append complete prop roots. Apply the camera cutout
    // before their first draw, not on a timer after materials were compiled.
    patchNewWorldProps() {
      const props = this.worldProps;
      if (!props) return;
      if (this._occProps !== props || this._occNext > props.length) {
        this._occProps = props;
        this._occNext = 0;
      }
      if (this._occNext === props.length) return;
      const patch = n => { if (n.isMesh) this.patchOccluderMaterial(n.material); };
      while (this._occNext < props.length) props[this._occNext++].traverse(patch);
    },

    updateOccluders() {
      if (!this._occU) this._occU = { uOccA: { value: new THREE.Vector3() }, uOccB: { value: new THREE.Vector3() } };
      this._occU.uOccA.value.set(this.player.pos.x, this.player.pos.y + 1.2 + (this._camTerrY || 0), this.player.pos.z);
      this._occU.uOccB.value.copy(this.camera.position);
      if (!this._occInit && this.propInst) {
        this._occInit = true;
        Object.entries(this.propInst).forEach(([k, inst]) => { if (/oak|pine/.test(k) && inst.material?.userData) inst.material.userData.occTall = true; this.patchOccluderMaterial(inst.material); });
      }
      this.patchNewWorldProps();
    },

    updateMMOWorld(dt) {
      origUpdate.call(this, dt);
      this.updateOccluders();
      this.updateZoneParticles(dt);
      this.updateAuras(dt);
      this.updatePillars(dt);
      this.adaptiveFX(dt);
    }
  });
})();
