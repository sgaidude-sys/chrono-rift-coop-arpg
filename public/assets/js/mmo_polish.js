/* =============================================================================
 * Chrono-Rift — polish pass
 *  1) Crystal-shatter monster deaths (replaces the wavy "anima" flame sprite):
 *     the body bursts into glowing elongated shards that fly out, spin, bounce
 *     and shrink away; elites/bosses also send up a short soul beam. One pooled
 *     InstancedMesh for every shard in the world (1 draw call).
 *  2) Weapon colours: the weapon GLBs ship with plain white materials whose
 *     NAMES describe their colour (Steel, Gold, DarkWood, Red, LightBlue...).
 *     Each part is coloured from its name with an anime palette; gems and gold
 *     get a soft emissive glow so they catch the bloom.
 *  3) Anime colour grade pass after bloom: midtone saturation, cool teal
 *     shadows, warm golden highlights, gentle S-curve.
 *  4) Bloom retune: soft-knee threshold just above 1.0 so only HDR emissives
 *     (spells, flowers, sun-side horizon, bright rims) halo; wider dreamy radius.
 *  5) Aerial perspective: the global fog chunk blends distance toward a
 *     luminous sky-blue haze (derived from the live fog colour).
 *  6) Graphics quality toggle Low / Medium / High (pixel ratio, shadow map,
 *     grass density, ambient particles, bloom). Remembered per browser.
 *  7) Frame-rate watch: measures real frames per second in the world (window.CR_FPS) and, unless
 *     the player picked a quality themselves, steps the graphics down when the device can't keep
 *     ~22 fps (High -> Medium -> Low -> lower resolution). Below 10 fps the whole game runs in slow
 *     motion (the frame step is capped), so weak phones must never stay there.
 * ============================================================================= */
(function () {
  'use strict';
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const PHONE = isTouch || new URLSearchParams(location.search).get('fx') === 'low';
  const HITCH_OLD = /[?&]hitchdrop=1/.test(location.search);

  // ---------------------------------------------------------------------------
  // 5) Aerial perspective — patched before any program compiles
  // ---------------------------------------------------------------------------
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * fogDepth * fogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, fogDepth );
	#endif
	// luminous sky-blue haze that takes over with distance (aerial perspective)
	vec3 aerialCol = fogColor * vec3( 0.9, 1.0, 1.15 ) * 1.12 + vec3( 0.0, 0.015, 0.04 );
	vec3 hazeCol = mix( fogColor, aerialCol, smoothstep( 40.0, 220.0, fogDepth ) );
	// before the fog fully swallows it, distant terrain loses contrast + saturation
	float pre = smoothstep( 30.0, 190.0, fogDepth ) * 0.32 * ( 1.0 - fogFactor );
	vec3 fogBase = gl_FragColor.rgb;
	float fogLum = dot( fogBase, vec3( 0.299, 0.587, 0.114 ) );
	fogBase = mix( fogBase, mix( vec3( fogLum ), fogBase, 0.7 ) * 0.85 + hazeCol * 0.3, pre );
	gl_FragColor.rgb = mix( fogBase, hazeCol, fogFactor );
#endif`;

  // ---------------------------------------------------------------------------
  // 3) Anime grade (display-referred, runs after ACES)
  // ---------------------------------------------------------------------------
  const AnimeGradeShader = {
    uniforms: {
      tDiffuse: { value: null },
      uMidSat: { value: 0.28 },
      uSat: { value: 1.06 },
      uShadowTint: { value: new THREE.Vector3(0.86, 0.98, 1.08) },
      uHighTint: { value: new THREE.Vector3(1.0, 0.78, 0.42) },
      uSplit: { value: PHONE ? 1.0 : .77 },
      uContrast: { value: 0.18 }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uMidSat, uSat, uSplit, uContrast;
      uniform vec3 uShadowTint, uHighTint;
      varying vec2 vUv;
      void main() {
        vec4 src = texture2D(tDiffuse, vUv);
        vec3 c = src.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // saturation peaks in the midtones (skin, foliage, sky), not in near-black / near-white
        float mid = smoothstep(0.05, 0.4, l) * (1.0 - smoothstep(0.65, 0.98, l));
        c = mix(vec3(l), c, uSat + uMidSat * mid);
        // split toning: cool teal shadows, warm golden highlights
        float sh = 1.0 - smoothstep(0.0, 0.45, l);
        float hi = smoothstep(0.55, 1.0, l);
        c = mix(c, c * uShadowTint, sh * uSplit);
        // Ease the ACES toe on desktop. Leave black intact and taper warm
        // highlights before white so sunlit hair and spray retain detail.
        ${PHONE ? 'c += uHighTint * hi * .055 * uSplit;' : `
        float toe = (1.0 - smoothstep(.06, .48, l)) * smoothstep(.0, .105, l);
        c += vec3(.040, .048, .058) * toe;
        c += (1.0 - clamp(c, 0.0, 1.0)) * uHighTint * hi * .123 * uSplit;
        `}
        // gentle filmic S-curve
        vec3 cc = clamp(c, 0.0, 1.0);
        c = mix(c, cc * cc * (3.0 - 2.0 * cc), uContrast);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), src.a);
      }`
  };

  // ---------------------------------------------------------------------------
  // 2) Weapon palette (keyed by GLB material names)
  // ---------------------------------------------------------------------------
  const WEAPON_PAL = {
    steel:      { c: 0x6f84a2, e: 0x000000, ei: 0 },      // cool blue steel
    lightsteel: { c: 0x8e9fb6, e: 0x000000, ei: 0 },      // polished edge (no glow, avoids bloom glare)
    darksteel:  { c: 0x4a5670, e: 0x000000, ei: 0 },
    gold:       { c: 0xf2b53c, e: 0x7a4a08, ei: 0.55 },
    lightgold:  { c: 0xffd978, e: 0x9a6a10, ei: 0.6 },
    lightwood:  { c: 0xc28d55, e: 0x000000, ei: 0 },
    darkwood:   { c: 0x6e4529, e: 0x000000, ei: 0 },
    darkbrown:  { c: 0x4c3020, e: 0x000000, ei: 0 },
    red:        { c: 0xd8303f, e: 0x6a0812, ei: 0.5 },
    lightred:   { c: 0xff6f6f, e: 0x7a1a1a, ei: 0.5 },
    black:      { c: 0x2a2633, e: 0x000000, ei: 0 },
    white:      { c: 0xf1ece0, e: 0x000000, ei: 0 },
    lightblue:  { c: 0x5fd0ff, e: 0x1a8cff, ei: 1.6 },    // gems glow -> bloom
    green:      { c: 0x45d985, e: 0x0e8a48, ei: 1.3 },
    blue:       { c: 0x3d7cff, e: 0x1a3cff, ei: 1.2 },
    purple:     { c: 0xa86bff, e: 0x5a1cff, ei: 1.2 }
  };
  function colorizeWeaponMat(mat) {
    if (!mat || mat.userData.wpColored) return;
    mat.userData.wpColored = true;
    const key = String(mat.name || '').toLowerCase().replace(/[^a-z]/g, '');
    const pal = WEAPON_PAL[key];
    const isWhite = mat.color && mat.color.r > 0.9 && mat.color.g > 0.9 && mat.color.b > 0.9 && !mat.map;
    if (!pal || !isWhite) return;
    mat.color.setHex(pal.c);
    // these GLBs are fully metallic with no env map -> render black; read as painted metal
    if (typeof mat.metalness === 'number') mat.metalness = Math.min(mat.metalness, 0.3);
    if (typeof mat.roughness === 'number') mat.roughness = Math.max(mat.roughness, 0.6);
    if (mat.emissive) { mat.emissive.setHex(pal.e); mat.emissiveIntensity = pal.ei; }
    mat.userData.origEmissive = mat.emissive ? mat.emissive.clone() : null;
    if (!PHONE && /steel|gold/.test(key) && mat.isMeshStandardMaterial) {
      const gold=key.includes('gold');
      mat.color.multiplyScalar(gold ? .74 : .86);
      // Broad highlights preserve the gold hue when the blade faces the sun.
      mat.metalness=gold ? .51 : .46;
      mat.roughness=key.startsWith('light') ? .49 : .54;
      mat.emissiveIntensity=0;
    }
    mat.userData.origEmissiveIntensity = mat.emissiveIntensity;
    mat.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // 6) Quality presets
  // ---------------------------------------------------------------------------
  const QUALITY = {
    low:    { label: 'Low',    pr: 0.75, prCap: 1.15, shadow: 512,  grass: 0.45, motes: 0.45, bloom: 0,    post: false },
    medium: { label: 'Medium', pr: 0.9,  prCap: 2.0,  shadow: 1024, grass: 0.85, motes: 0.85, bloom: 0.65, post: true  },
    high:   { label: 'High',   pr: 1.0,  prCap: 2.0,  shadow: 2048, grass: 1.0,  motes: 1.0,  bloom: 1.0,  post: true  }
  };
  const ORDER = ['low', 'medium', 'high'];
  function defaultQuality() {
    try { const s = localStorage.getItem('cr_gfx_quality_v2'); if (QUALITY[s]) return s; } catch (e) { /* storage blocked */ }
    if (new URLSearchParams(location.search).get('fx') === 'low') return 'low';
    if (window.CR_WEAK && CR_WEAK.on) return 'low';                        // weak device, Lite half (index.html head)
    // a device that was too slow last time starts where the automatic downgrade left it
    try { const a = localStorage.getItem('cr_gfx_auto_v1'); if (a === 'ultra') return 'low'; if (QUALITY[a]) return a; } catch (e) { /* storage blocked */ }
    // phones start on Low and step up once they show steady frames (watchFrameRate): a smooth first
    // fight matters more than sharper grass. Budget phones also start with the Ultra Low extras.
    if (isTouch) return 'low';
    return (navigator.hardwareConcurrency || 8) <= 4 ? 'medium' : 'high';
  }
  // budget phones (<=4 GB, or <=4 cores outside iOS)
  function weakPhone() {
    if (!isTouch) return false;
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return !!((navigator.deviceMemory && navigator.deviceMemory <= 4) || (!ios && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
  }
  // no quality chosen by the player and none measured on this device yet
  function noHistory() {
    try { return !localStorage.getItem('cr_gfx_quality_v2') && !localStorage.getItem('cr_gfx_auto_v1'); } catch (e) { return true; }
  }

  // ---------------------------------------------------------------------------
  // Game integration
  // ---------------------------------------------------------------------------
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { initMMOWorld: GP.initMMOWorld, updateMMOWorld: GP.updateMMOWorld, attachWeaponsToEntity: GP.attachWeaponsToEntity };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3();
  const _c = new THREE.Color();

  Object.assign(GP, {
    initMMOWorld() {
      orig.initMMOWorld.call(this);
      try { this.initPolish(); } catch (e) { console.warn('[Polish] init failed', e); }
    },

    installGradePass() {
      if (!this.composer || this.gradePass) return;
      // ---- post: anime grade after bloom + bloom retune ----
      if (this.composer && THREE.ShaderPass) {
        if (this.finalPass && this.finalPass.uniforms.uSat) this.finalPass.uniforms.uSat.value = 1.0;   // grading moved to its own pass
        this.gradePass = new THREE.ShaderPass(AnimeGradeShader);
        this.composer.addPass(this.gradePass);                  // after bloom + ACES final
        if (this.finalPass) this.finalPass.renderToScreen = false;
        this.gradePass.renderToScreen = true;
        // the photographic finish grades inside the final pass: this pass stays only as the place where zones set their values
        const F = this.finalPass && this.finalPass.uniforms, G = this.gradePass.uniforms;
        if (F && F.gSat) { F.gSat = G.uSat; F.gMid = G.uMidSat; F.gCon = G.uContrast; this.gradePass.enabled = false; }
      }
      if (this.bloomPass) {
        this.bloomPass.threshold = this.hdrPipeline ? 1.1 : 0.92;
        this.bloomPass.strength = 0.62;
        this.bloomPass.radius = 0.72;
        if (this.bloomPass.highPassUniforms && this.bloomPass.highPassUniforms.smoothWidth) {
          this.bloomPass.highPassUniforms.smoothWidth.value = 0.12;   // narrow soft knee: sunlit armour/steel stays crisp
        }
      }
    },

    initPolish() {
      // ---- the GPU dropped the game (out of memory on a phone): save, step down to Low and reload once,
      //      instead of leaving a frozen black screen ----
      if (this.renderer && this.renderer.domElement && !this._ctxLossHook) {
        this._ctxLossHook = true;
        this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          let tries = 0;
          try { tries = +sessionStorage.getItem('cr_ctx_lost') || 0; } catch (err) { /* storage blocked */ }
          if (tries >= 1) {
            if (!document.getElementById('cr-ctx-lost-ui')) {
              const ov = document.createElement('div');
              ov.id = 'cr-ctx-lost-ui';
              ov.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(7,9,15,.94);color:#F5F2EB;font-family:"Plus Jakarta Sans",sans-serif;text-align:center;padding:24px';
              ov.innerHTML = `<div style="max-width:340px;padding:22px;border:1px solid rgba(212,175,55,.45);background:rgba(14,17,26,.98);border-radius:4px">
                <div style="font:700 15px Cinzel,serif;color:#f5d88c;letter-spacing:.12em;margin-bottom:8px">GRAPHICS MEMORY LIMIT</div>
                <p style="font-size:13px;line-height:1.5;color:rgba(245,242,235,.82);margin:0 0 16px">Your device ran low on graphics memory. Tap below to reload in Ultra Low mode.</p>
                <button type="button" id="cr-ctx-reload" style="padding:10px 18px;border:1px solid #ffd56b;background:#261e10;color:#fff2c4;font:700 12px Cinzel,serif;letter-spacing:.14em;cursor:pointer">RELOAD (ULTRA LOW)</button>
              </div>`;
              document.body.appendChild(ov);
              const rb = document.getElementById('cr-ctx-reload');
              if (rb) rb.onclick = () => {
                try { localStorage.setItem('cr_gfx_quality_v2', 'low'); localStorage.setItem('cr_gfx_auto_v1', 'ultra'); } catch (err) {}
                location.reload();
              };
            }
            return;
          }
          try { sessionStorage.setItem('cr_ctx_lost', String(tries + 1)); localStorage.setItem('cr_gfx_quality_v2', 'low'); } catch (err) { /* storage blocked */ }
          try { if (this.saveMMOState) this.saveMMOState(); if (this.acctSaveNow) this.acctSaveNow(); } catch (err) { /* reload anyway */ }
          console.warn('[Polish] WebGL context lost: reloading at Low quality');
          setTimeout(() => location.reload(), 300);
        }, false);
      }
      // ---- shard pool ----
      const geo = new THREE.OctahedronGeometry(1, 0);
      geo.scale(0.34, 1.05, 0.26);
      const mat = new THREE.MeshPhongMaterial({
        color: 0xffffff,
        specular: 0xffffff,
        shininess: 110,
        flatShading: true
      });
      mat.userData.noOcclude = true;
      const prevShardCompile = mat.onBeforeCompile;
      mat.onBeforeCompile = function (shader, r) {
        if (prevShardCompile) prevShardCompile.call(this, shader, r);
        const OUT = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );';
        shader.fragmentShader = shader.fragmentShader.replace(OUT, `outgoingLight = outgoingLight * 0.9 + diffuseColor.rgb * 0.30;\n${OUT}`);
      };
      mat.customProgramCacheKey = () => 'cr-shard-phong1';
      const inst = new THREE.InstancedMesh(geo, mat, 320);
      inst.setColorAt(0, new THREE.Color(1, 1, 1));
      inst.count = 0;
      inst.frustumCulled = false;
      inst.castShadow = false;
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(inst);
      this._shardMesh = inst;
      this._shards = [];
      this._freeShards = [];
      this._shardWhite = new THREE.Color(0xffffff);
      this.installGradePass();
      // already-compiled programs pick up the new fog chunk
      this.scene.traverse((o) => {
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        ms.forEach((m) => { if (m.fog !== false) m.needsUpdate = true; });
      });
      // ---- grass: shuffle offsets once so any prefix is an even random subset ----
      if (this.grassMesh) {
        const a = this.grassMesh.geometry.attributes.aOffset;
        if (a && !a.userData) a.userData = {};
        if (a && !a.userData.shuffled) {
          const arr = a.array, n = arr.length / 3;
          const rng = (window.ChronoWorld && window.ChronoWorld.mulberry32) ? window.ChronoWorld.mulberry32(9917) : Math.random;
          for (let i = n - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            for (let k = 0; k < 3; k++) { const t = arr[i * 3 + k]; arr[i * 3 + k] = arr[j * 3 + k]; arr[j * 3 + k] = t; }
          }
          a.needsUpdate = true;
          a.userData.shuffled = true;
        }
      }
      const fresh = noHistory();
      this.setGraphicsQuality(defaultQuality(), true);
      try { if (!localStorage.getItem('cr_gfx_quality_v2') && localStorage.getItem('cr_gfx_auto_v1') === 'ultra') this.applyUltraLow(true); } catch (e) { /* storage blocked */ }
      if (fresh && weakPhone() && !this._ultraLow) this.applyUltraLow(true);
      // weak device, Lite half: the lightest settings from the first frame, unless the player picked a quality
      let manualQ = null; try { manualQ = localStorage.getItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ }
      if (window.CR_WEAK && CR_WEAK.on && !QUALITY[manualQ] && !this._ultraLow) this.applyUltraLow(true);
      this.buildQualityButton();
      this.colorizeAllWeapons();
    },

    // =====================================================================
    // 1) Crystal shatter death
    // =====================================================================
    spawnDeathShatter(mob, color) {
      if (!this._shardMesh) return false;
      const h = mob.desiredHeight || 1.8;
      const big = mob.isBoss ? 2.2 : (mob.isElite ? 1.4 : 1);
      const n = Math.round((mob.isBoss ? 36 : (mob.isElite ? 22 : 13)));
      const base = new THREE.Color(color);
      for (let i = 0; i < n; i++) {
        const s = (this._shards.length >= 320 ? this._shards.shift() : this._freeShards.pop())
            || { ax: new THREE.Vector3(), col: new THREE.Color() };
        const a = Math.random() * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
        const out = (2.6 + Math.random() * 3.4) * Math.sqrt(big);
        s.x = mob.pos.x + x * h * .18; s.z = mob.pos.z + z * h * .18;
        s.y = h * (.25 + Math.random() * .55);
        s.vx = x * out; s.vy = 3.2 + Math.random() * 4.2; s.vz = z * out;
        s.ax.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
        s.rot = Math.random() * 6.28; s.spin = (Math.random() - .5) * 18;
        s.size = (.06 + Math.random() * Math.random() * .17) * Math.min(2.2, .6 + h * .25) * big;
        s.t = 0; s.life = .85 + Math.random() * .45;
        s.col.copy(base).lerp(this._shardWhite, Math.random() * .2).multiplyScalar(.75 + Math.random() * .5);
        this._shards.push(s);
      }
      if ((mob.isBoss || mob.isElite) && this.spawnLightPillar) this.spawnLightPillar(mob.pos, color, mob.isBoss ? 1.6 : 0.9, mob.isBoss ? 1.2 : 0.6, mob.isBoss ? 22 : 12);
      this.spawnShockwaveRing(mob.pos, (mob.isBoss ? 5.5 : 2.4) * 0.8, color, 0.25);
      if (this.vfxFlash) {
        this.vfxFlash(new THREE.Vector3(mob.pos.x, h * 0.55, mob.pos.z), mob.isBoss ? 5.2 : (mob.isElite ? 3.0 : 1.9), color, 0xffffff, 0.24);
      }
      if (this.vfxSparks) {
        this.vfxSparks(new THREE.Vector3(mob.pos.x, h * 0.45, mob.pos.z), mob.isBoss ? 48 : (mob.isElite ? 26 : 14), {
          cols: [0xffffff, color, color],
          speed: [5, 14],
          life: [0.24, 0.56],
          grav: 10,
          width: 0.055,
          jitter: 0.35
        });
      }
      if ((mob.isBoss || mob.isElite) && this.vfxLight) {
        this.vfxLight(mob.pos, mob.isBoss ? 14 : 8, color, mob.isBoss ? 1.8 : 1.1, 0.5);
      }
      return true;
    },

    updateShards(dt) {
      const S = this._shards, mesh = this._shardMesh;
      if (!mesh) return;
      let n = 0;
      for (let i = S.length - 1; i >= 0; i--) {
        const s = S[i];
        s.t += dt;
        if (s.t >= s.life) { this._freeShards.push(s); S.splice(i, 1); continue; }
        s.vy -= 15 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.y < s.size * 0.6) { s.y = s.size * 0.6; s.vy = Math.abs(s.vy) * 0.32; s.vx *= 0.6; s.vz *= 0.6; s.spin *= 0.5; }
        s.rot += s.spin * dt;
        const k = s.t / s.life;
        let sc = s.size * (k < 0.08 ? k / 0.08 : (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1));
        _p.set(s.x, s.y, s.z);
        const cd = this.camera ? this.camera.position.distanceTo(_p) : 99; if (cd < 7) sc *= Math.max(0, (cd - 2.2) / 4.8);   // never a card across the lens
        _q.setFromAxisAngle(s.ax, s.rot);
        _s.set(sc, sc, sc);
        _m.compose(_p, _q, _s);
        mesh.setMatrixAt(n, _m);
        _c.copy(s.col).multiplyScalar(k > 0.5 ? 1 - (k - 0.5) * 0.9 : 1);
        mesh.setColorAt(n, _c);
        n++;
      }
      mesh.count = n;
      if (n) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },

    // =====================================================================
    // 2) Weapons
    // =====================================================================
    colorizeAllWeapons() {
      const mc = this.modelCache || {};
      Object.keys(mc).forEach((k) => {
        if (!k.startsWith('weapon_') || !mc[k]) return;
        mc[k].traverse((o) => {
          if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(colorizeWeaponMat);
        });
      });
    },

    attachWeaponsToEntity(entity) {
      const r = orig.attachWeaponsToEntity.apply(this, arguments);
      if (entity && entity.meshRoot) {
        entity.meshRoot.traverse((o) => {
          if (!o.userData || !o.userData.isAttachedWeapon) return;
          o.traverse((c) => { if (c.isMesh && c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(colorizeWeaponMat); });
        });
      }
      return r;
    },

    // =====================================================================
    // 6) Quality
    // =====================================================================
    setGraphicsQuality(level, silent) {
      const Q = QUALITY[level] || QUALITY.high;
      if (!silent) { this._coveAuto = null; this._raiseNext = false; }
      if (!silent && this._ultraLow) { this._ultraLow = false; if (this.sunLight) { this.sunLight.castShadow = true; this.sunLight.shadow.autoUpdate = true; } if (this._propNear) { this._propNear = 0; if (this.updatePropStreaming) this.updatePropStreaming(true); } }
      this.gfxQuality = level;
      this._bloomScale = Q.bloom || 0.5;
      if (!silent) {
        try { localStorage.setItem('cr_gfx_quality_v2', level); } catch (e) { /* storage blocked */ }
      }
      const r = this.renderer;
      // phones reporting 4 GB of memory or less: a smaller render target keeps them under the GPU memory limit
      const lowMem = isTouch && navigator.deviceMemory && navigator.deviceMemory <= 4;
      const dprCap = (isTouch && level === 'low') ? (weakPhone() ? 1.0 : 1.15) : (lowMem ? Math.min(1.5, Q.prCap) : Q.prCap);
      const pr = Math.min(dprCap, (window.devicePixelRatio || 1) * Q.pr);
      r.setPixelRatio(pr);
      r.setSize(window.innerWidth, window.innerHeight);
      // A drop the game makes by itself keeps drawing through the picture chain, only a bare one (thinPost). Taking the
      // chain away changes how every material ends its colours, so every shader on screen is built again in the middle
      // of the fight: on the slow computers this is meant to help, that stopped the game for up to half a minute.
      const thin = !!(silent && this._autoDrop && this.composer && (!Q.post || this._thinPost));
      if (this._thinPost && !thin && this.composer && this.disposeHDRPipeline) { this.disposeHDRPipeline(); this._thinPost = false; }
      if (!Q.post && this.composer && !thin && this.disposeHDRPipeline) {
        this.disposeHDRPipeline();
      } else if (Q.post && !this.composer && this.setupHDRPipeline) {
        this.setupHDRPipeline(true);
        this.installGradePass();
        if (this.composer && this.inCove && this.inCove() && this._cove.saved) {
          this._cove.saved.post = this.cvPostSave();
          this.cvPostApply();
        }
      }
      if (this.composer) {
        if (this.composer.setPixelRatio) this.composer.setPixelRatio(pr);
        this.composer.setSize(window.innerWidth, window.innerHeight);
        this.fxOn = Q.post !== false || thin;
        if (thin) this.thinPost();
        if (this.bloomPass) {
          this.bloomPass.enabled = Q.bloom > 0;
          if (Q.bloom > 0) this.bloomPass.setSize(window.innerWidth * 0.5 * Q.bloom, window.innerHeight * 0.5 * Q.bloom);
        }
      }
      // shadow map resolution
      const sun = this.sunLight;
      if (sun && sun.shadow.mapSize.x !== Q.shadow) {
        sun.shadow.mapSize.set(Q.shadow, Q.shadow);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      if (this.applyEnvShadowQuality) this.applyEnvShadowQuality(level);
      if (this.groundMesh) this.groundMesh.castShadow = level !== 'low';
      // grass density / ambient particles
      // phones: grass is one of the biggest triangle costs, so they draw 40% fewer tufts at every level
      if (this.grassMesh && this.grassCount) this.grassMesh.geometry.instanceCount = Math.max(500, Math.round(this.grassCount * (this._grassShare = Q.grass * (PHONE ? 0.6 : 1))));
      if (this.moteMesh && this.moteCount) this.moteMesh.geometry.setDrawRange(0, Math.round(this.moteCount * Q.motes));
      if (this._gfxBtn) this._gfxBtn.textContent = `✦ Graphics: ${Q.label}`;
      if (!silent && this.showLootToast) this.showLootToast(`✦ Graphics quality: ${Q.label}`);
    },

    // The picture chain at its cheapest: scene, tone curve, screen. No glow, sun rays, contact shadows or edge smoothing.
    thinPost() {
      const c = this.composer, t = c && (c.sceneTarget || c.renderTarget1);
      if (!c) return;
      this._thinPost = true;
      for (const p of [this.bloomPass, this.shaftPass, this.aoPass]) if (p) p.enabled = false;
      if (t && t.samples) { t.samples = 0; t.dispose(); }                   // made again without extra samples at the next frame
    },

    // ---- 7) frame-rate watch & automatic downgrade -------------------------------------------
    watchFrameRate() {
      const now = performance.now();
      const P = this._perf || (this._perf = { last: now, warm: 0, frames: 0, acc: 0, sumF: 0, sumT: 0, slow: 0, cool: 0, steps: 0, fps: 0 });
      const raw = (now - P.last) / 1000; P.last = now;
      const live = !this._lv && !this._cvPending && raw > 0 && raw < 1 && document.visibilityState === 'visible' && this.isInWorld && !this.cutsceneActive && !this.isAnyModalOpen;
      window.CR_TRACK_FRAME?.(this,raw,live);
      if (!live) return;
      if (P.warm < (PHONE ? 2.5 : 4)) { P.warm += raw; return; }                            // skip the first seconds in the world (shader compiles)
      P.sumF++; P.sumT += raw;                                                // the stats average keeps every frame
      // a one-off hitch (a model or texture being set up the first time it is seen) is not a slow computer: it said
      // nothing about steady speed, yet it used to trigger a graphics drop for ~9 in 10 new players, and every drop
      // freezes the game again while shaders rebuild. Hitches = frames over 3x the usual frame time (and over 0.1 s);
      // they are counted, but left out of the speed check. ?hitchdrop=1 = the old way.
      const hitch = !HITCH_OLD && P.ema && raw > Math.max(0.1, P.ema * 3);
      // the usual frame time follows every frame (a long one counts as 0.25 s at most), so a computer that is
      // steadily slow soon has a usual frame time to match and is not mistaken for one long string of hitches
      P.ema = P.ema ? P.ema + (Math.min(raw, 0.25) - P.ema) * 0.1 : raw;
      if (hitch) { P.hitches = (P.hitches || 0) + 1; return; }
      P.frames++; P.acc += raw;
      if (P.acc < 2) return;
      P.fps = P.frames / P.acc; P.frames = 0; P.acc = 0;
      window.CR_FPS = { now: Math.round(P.fps), avg: Math.round(P.sumF / P.sumT), steps: P.steps, hitch: P.hitches || 0 };
      if (P.cool > 0) { P.cool--; return; }                                  // let a change settle (it recompiles shaders)
      // step up once: a phone that started on Low and holds 45+ fps for ~20 s gets Medium (remembered for next time)
      if (P.fps >= 45 && !this.inCove?.()) {
        P.good = (P.good || 0) + 1;
        if (P.good >= 10 && !P.up && !P.steps && this.gfxQuality === 'low' && !this._ultraLow && this.autoRaiseQuality()) { P.up = true; P.cool = 3; }
      } else P.good = 0;
      if (P.fps >= 22) { P.slow = 0; return; }
      if (++P.slow < 2 && P.fps >= (PHONE ? 18 : 12)) return;              // two slow 2-second windows in a row (one if very slow)
      P.slow = 0;
      // A change of tone mapping or shadow mode would invalidate the warmed
      // beach shaders mid-fight. Scale pixels first and change preset under the veil.
      if (!isTouch && this.inCove?.() && !this._ultraLow) {
        let manual;
        try { manual = localStorage.getItem('cr_gfx_quality_v2'); } catch (_) {}
        if (QUALITY[manual]) return;
        const r = this.renderer, pr = r.getPixelRatio();
        if (pr <= .55) return;
        const next = Math.max(.55, Math.round(pr * (P.fps < 18 ? .75 : .86) * 100) / 100);
        this._coveAuto = this.gfxQuality;
        r.setPixelRatio(next);
        if (this.composer?.setPixelRatio) this.composer.setPixelRatio(next);
        P.steps++; P.cool = 2; window.CR_FPS.steps = P.steps;
        return;
      }
      // phones well under 18 fps: skip the in-between steps and go straight to Ultra Low (a slow first fight loses the player)
      if (PHONE && P.fps < 18 && !this._ultraLow && this.autoUltraNow()) { P.steps++; P.cool = 2; window.CR_FPS.steps = P.steps; return; }
      // computers well under 18 fps: skip Medium and go straight to Low (one step at a time took ~30 s, when new players gave up)
      if (!PHONE && P.fps < 18 && this.gfxQuality !== 'low' && !/[?&]fastdrop=0/.test(location.search) && this.autoLowNow()) { P.steps++; P.cool = 2; window.CR_FPS.steps = P.steps; return; }
      if (this.autoLowerQuality()) { P.steps++; P.cool = 3; window.CR_FPS.steps = P.steps; }
    },
    autoDropTo(level) {
      this._autoDrop = true;
      try { this.setGraphicsQuality(level, true); } finally { this._autoDrop = false; }
    },
    autoRaiseQuality() {
      let manual = null; try { manual = localStorage.getItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ }
      if (QUALITY[manual]) return false;                                    // the player chose a quality: leave it
      this._raiseNext = true;                                               // behind the next loading screen (mmo_loadveil.js): it builds every shader again
      try { localStorage.setItem('cr_gfx_auto_v1', 'medium'); } catch (e) { /* storage blocked */ }
      return true;
    },
    autoLowerQuality() {
      let manual = null; try { manual = localStorage.getItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ }
      if (QUALITY[manual]) return false;                                    // the player chose a quality: leave it
      const i = ORDER.indexOf(this.gfxQuality || 'high');
      if (i > 0) {
        const lv = ORDER[i - 1];
        this.autoDropTo(lv);
        try { localStorage.setItem('cr_gfx_auto_v1', lv); } catch (e) { /* storage blocked */ }
        return true;
      }
      // already Low: first the ultra-low extras (no shadows, sparse grass, no motes), then fewer pixels
      if (!this._ultraLow) { this.applyUltraLow(false); return true; }
      const r = this.renderer, pr = r.getPixelRatio();
      if (pr <= 0.55) return false;
      const npr = Math.max(0.5, Math.round(pr * 0.75 * 100) / 100);
      r.setPixelRatio(npr); r.setSize(window.innerWidth, window.innerHeight);
      if (this.composer) { if (this.composer.setPixelRatio) this.composer.setPixelRatio(npr); this.composer.setSize(window.innerWidth, window.innerHeight); }
      return true;
    },

    autoLowNow() {
      let manual = null; try { manual = localStorage.getItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ }
      if (QUALITY[manual]) return false;                                    // the player chose a quality: leave it
      this.autoDropTo('low');
      try { localStorage.setItem('cr_gfx_auto_v1', 'low'); } catch (e) { /* storage blocked */ }
      return true;
    },

    autoUltraNow() {
      let manual = null; try { manual = localStorage.getItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ }
      if (QUALITY[manual]) return false;                                    // the player chose a quality: leave it
      if (this.gfxQuality !== 'low') this.autoDropTo('low');
      this.applyUltraLow(false);
      return true;
    },

    // ultra-low: for devices that can't hold ~22 fps even on Low
    applyUltraLow(boot) {
      this._ultraLow = true;
      const sun = this.sunLight;
      if (sun && (boot || !sun.castShadow)) sun.castShadow = false;         // no shadow pass at all
      else if (sun) {
        // During play the light stays a shadow light, or every lit shader would be built again (29 s frozen on a slow
        // computer). The shadow picture is no longer drawn, and this matrix puts everything outside it: lit, no lookups.
        sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = false;
        sun.shadow.matrix.set(0, 0, 0, -5, 0, 0, 0, -5, 0, 0, 0, 0, 0, 0, 0, 1);
      }
      if (this.grassMesh && this.grassCount) this.grassMesh.geometry.instanceCount = Math.max(300, Math.round(this.grassCount * (this._grassShare = window.CR_WEAK && CR_WEAK.on ? 0.08 : PHONE ? 0.1 : 0.18)));   // Lite: sparser still
      if (this.moteMesh) this.moteMesh.geometry.setDrawRange(0, 0);
      this._propNear = 2;                                                   // trees and rocks: 2 chunks around the hero instead of 3
      if (this.updatePropStreaming && this.player) { try { this.updatePropStreaming(true); } catch (e) { /* world not ready */ } }
      const r = this.renderer, npr = Math.min(r.getPixelRatio(), 0.7);
      r.setPixelRatio(npr); r.setSize(window.innerWidth, window.innerHeight);
      if (this.composer) { if (this.composer.setPixelRatio) this.composer.setPixelRatio(npr); this.composer.setSize(window.innerWidth, window.innerHeight); }
      if (this._gfxBtn) this._gfxBtn.textContent = '✦ Graphics: Ultra Low';
      if (!boot) { try { localStorage.setItem('cr_gfx_auto_v1', 'ultra'); } catch (e) { /* storage blocked */ } }
    },

    cycleGraphicsQuality() {
      const i = ORDER.indexOf(this.gfxQuality || 'high');
      this.setGraphicsQuality(ORDER[(i + 1) % ORDER.length]);
    },

    buildQualityButton() {
      if (this._gfxBtn) return;
      const audioBtn = document.getElementById('btn-mute');
      const b = document.createElement('button');
      b.id = 'btn-gfx';
      b.className = 'mini-btn';
      b.title = 'Graphics quality: Low / Medium / High';
      b.onclick = () => this.cycleGraphicsQuality();
      b.textContent = this._ultraLow ? '✦ Graphics: Ultra Low' : `✦ Graphics: ${(QUALITY[this.gfxQuality] || QUALITY.high).label}`;
      if (audioBtn && audioBtn.parentNode) audioBtn.parentNode.insertBefore(b, audioBtn.nextSibling);
      else document.body.appendChild(b);
      this._gfxBtn = b;
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.watchFrameRate();
      this.updateShards(dt);
      this._wpColorTick = (this._wpColorTick || 0) + dt;
      if (this._wpColorTick > 2) { this._wpColorTick = 0; this.colorizeAllWeapons(); }   // late-loading weapon models
    }
  });
})();
